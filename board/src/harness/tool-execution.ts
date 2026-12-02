/** The harness tools (SPEC "Tools"): confined to the project folder and the repos its README lists. */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { CanonicalToolCall } from "jsx-ai";
import { createTask, applyTask, listTasks, readTask } from "./tasks.ts";
import { runValidation } from "./executor.ts";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";

/** Runs a planned validate.ts once in a throwaway folder at a task folder's depth, with an empty output folder. */
export async function precheck(raysRoot: string, ray: string, validate: string, timeout = 120_000) {
  const dir = path.join(raysRoot, ray, ".board", "tasks", ".precheck-" + randomUUID().slice(0, 8));
  mkdirSync(path.join(dir, "output", "0"), { recursive: true });
  const at = new Date().toISOString();
  try { writeFileSync(path.join(dir, "validate.ts"), validate); return { at, ...await runValidation(dir, path.join(dir, "output", "0"), timeout) }; }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
import { projectDirs } from "../repos-tab.ts";
import { askDecision, cardAdd, resultAdd, cardList, cardMark, decisionAnswerRead, insightWrite, noteToProject, resultNow, rpmReport, scratchDir, statusWrite } from "./board-tools.ts";
import { imageAttachment, jobStatus, pageTarget, runBackground, screenshot, webFetch } from "./extra-tools.ts";
import type { MessageAttachment } from "jsx-ai";
import { serviceAdd, serviceRestart, statusText } from "./service-tools.ts";
import { skillRead } from "./skills.ts";

const OUT_MAX = 8_000;
const tail = (s: string) => (s.length > OUT_MAX ? "…" + s.slice(-OUT_MAX) : s);

export class Confined {
  readonly roots: string[];
  readonly raysRoot: string;
  readonly ray: string;
  constructor(raysRoot: string, ray: string) { this.raysRoot = raysRoot; this.ray = ray; this.roots = projectDirs(raysRoot, ray); }
  resolve(p: string): string {
    const abs = path.resolve(path.isAbsolute(p) ? p : path.join(this.roots[0]!, p));
    const low = abs.toLowerCase();
    if (!this.roots.some((r) => low === r.toLowerCase() || low.startsWith(r.toLowerCase() + path.sep))) throw new Error(`outside the project: ${p}`);
    return abs;
  }
}

function runCommand(command: string, cwd: string, timeoutMs = 120_000): Promise<string> {
  return new Promise((resolve) => {
    const shell = process.platform === "win32" ? "C:/Program Files/Git/bin/bash.exe" : "bash";
    // The harness's own jsx-ai settings (relay, login, cache) must not leak into the commands it runs: the jsx-ai
    // project's tests failed 8 of 192 under them (30 Nov, found by the harness itself).
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("JSX_AI_")));
    const p = spawn(existsSync(shell) || process.platform !== "win32" ? shell : "bash", ["-lc", command], { cwd, windowsHide: true, env });
    let out = "";
    const add = (b: Buffer) => { out += b.toString("utf8"); if (out.length > OUT_MAX * 4) out = out.slice(-OUT_MAX * 2); };
    p.stdout.on("data", add); p.stderr.on("data", add);
    const timer = setTimeout(() => { p.kill(); out += "\n(timed out)"; }, timeoutMs);
    p.on("close", (code) => { clearTimeout(timer); resolve(`exit ${code}\n${tail(out)}`); });
    p.on("error", (e) => { clearTimeout(timer); resolve(`failed to start: ${e.message}`); });
  });
}

const isGoals = (root: string, f: string) => path.resolve(f).toLowerCase() === path.join(root, "GOALS.md").toLowerCase();
export type ToolOutput = { content: string; isError?: boolean; attachments?: MessageAttachment[] };
/** Decisions, insights and the status document have their own tools; hand edits got them wrong (1 Dec). GOALS.md stays
 * editable by hand for what the card tools do not cover (a new result, the week line), checked by the RPM rules. */
function guardBoardFile(root: string, f: string): void {
  const rel = path.relative(root, f).split(path.sep).join("/").toLowerCase();
  const tool = rel.startsWith("decisions/") ? "ask_decision" :
    rel.startsWith("insights/") ? "insight_write" : rel === ".board/status.md" ? "status_write" : "";
  if (tool) throw new Error(`${rel} is a board file: use ${tool} instead of editing it by hand`);
}

export async function executeTool(c: Confined, call: CanonicalToolCall): Promise<ToolOutput> {
  const a = call.args as Record<string, unknown>;
  const root = c.roots[0]!;
  try {
    switch (call.name) {
      case "card_add": return { content: await cardAdd(root, a as any) };
      case "result_add": return { content: await resultAdd(root, a as any) };
      case "card_mark": return { content: await cardMark(root, a as any) };
      case "card_list": return { content: cardList(root, a.result) };
      case "result_now": return { content: await resultNow(root, a as any) };
      case "ask_decision": return { content: askDecision(root, a as any) };
      case "decision_answer_read": return { content: decisionAnswerRead(root, a.id) };
      case "insight_write": return { content: insightWrite(root, a as any) };
      case "status_write": return { content: statusWrite(root, a.body) };
      case "note_to_project": return { content: await noteToProject(c.raysRoot, c.ray, a as any) };
      case "web_fetch": return { content: await webFetch(a) };
      case "view_image": return imageAttachment(c.resolve(String(a.path ?? "")));
      case "screenshot": {
        const file = await screenshot(root, pageTarget(String(a.url ?? ""), (p) => c.resolve(p)), a);
        const img = imageAttachment(file);
        return { ...img, content: `saved ${path.relative(root, file).split(path.sep).join("/")}; ${img.content}` };
      }
      case "service_add": return { content: await serviceAdd(c.raysRoot, c.ray, a) };
      case "service_restart": return { content: await serviceRestart(c.raysRoot, c.ray, a.name) };
      case "service_status": return { content: await statusText(root, a.name ? String(a.name) : undefined, Math.min(Math.max(Number(a.lines ?? 20) || 20, 1), 200)) };
      case "skill_read": return { content: skillRead(root, String(a.name ?? ""), undefined, a.file ? String(a.file) : undefined) };
      case "run_background": return { content: runBackground(root, String(a.command ?? ""), c.resolve(String(a.cwd ?? root))) };
      case "job_status": return { content: jobStatus(root, a.id, a.lines) };
      case "plan_task": {
        // Demo fleet 2 Dec: a planner planned the same task twice (one turn apart) and the role built it twice.
        const norm = (s: unknown) => String(s ?? "").trim().toLowerCase();
        const twin = listTasks(c.raysRoot, c.ray).find((t) => ["planned", "running", "validating", "fixing"].includes(t.status) && norm(t.title) === norm(a.title));
        if (twin) return { content: `not planned: task ${twin.id} "${twin.title}" is already ${twin.status}; it wakes you when it passes or fails`, isError: true };
        // Owner 1 Dec "check the check": validate.ts must fail before any work, or the task or the check is wrong.
        if (typeof a.validate === "string" && a.validate.trim()) {
          const pre = await precheck(c.raysRoot, c.ray, a.validate);
          if (pre.exit === 0) return { content: `not planned: the check already passes, so the task or the check is wrong. validate.ts exited 0 before any work was done:
${pre.output.slice(-2000)}`, isError: true };
          const t = createTask(c.raysRoot,c.ray,{title:a.title,role:a.role,card:a.card,message:a.message,files:typeof a.files === "string" ? JSON.parse(a.files) : a.files,validate:a.validate,precheck:{at:pre.at,exit:pre.exit,ms:pre.ms,output:pre.output},...(a.order !== undefined && a.order !== "" ? {order:Number(a.order)} : {})} as any);
          return { content: JSON.stringify({ ...t, precheck: `validate.ts fails before the work, as it should (exit ${pre.exit})` }) };
        }
        return {content: JSON.stringify(createTask(c.raysRoot,c.ray,{title:a.title,role:a.role,card:a.card,message:a.message,files:typeof a.files === "string" ? JSON.parse(a.files) : a.files,validate:a.validate} as any))};
      }
      case "apply_task": {
        // 1 Dec: a wake turn applied four tasks still running; a task that is not done is refused without side effects.
        const status = readTask(c.raysRoot, c.ray, String(a.id)).status;
        if (status === "applied") return { content: `not applied again: task ${a.id} is already applied` };
        if (status !== "done") return { content: `not applied: task ${a.id} is ${status}, not done; its handoff event wakes you when it is done` };
        return {content: JSON.stringify(await applyTask(c.raysRoot,c.ray,String(a.id)))};
      }
      case "read_file": {
        const f = c.resolve(String(a.path ?? ""));
        const lines = readFileSync(f, "utf8").split(/\r?\n/);
        const from = Math.max(1, Number(a.offset ?? 1)), n = Number(a.limit ?? 400);
        return { content: tail(lines.slice(from - 1, from - 1 + n).map((l, i) => `${from + i}\t${l}`).join("\n")) };
      }
      case "list_dir": {
        const d = c.resolve(String(a.path ?? "."));
        return { content: readdirSync(d).map((n) => (statSync(path.join(d, n)).isDirectory() ? n + "/" : n)).join("\n") };
      }
      case "write_file": {
        if (!String(a.path ?? "").trim() || a.content === undefined) return { content: "not written: the call arrived without a path or content (it was probably cut off for length). Write the file in smaller parts: write_file with the first part, then edit_file to add the rest.", isError: true };
        const f = c.resolve(String(a.path ?? ""));
        guardBoardFile(root, f);
        if (f.toLowerCase().startsWith(path.join(root, ".board", "scratch").toLowerCase())) scratchDir(root);
        mkdirSync(path.dirname(f), { recursive: true });
        const before = isGoals(root, f) && existsSync(f) ? readFileSync(f, "utf8") : "";
        writeFileSync(f, String(a.content ?? ""));
        return { content: `wrote ${f}${isGoals(root, f) ? await rpmReport(before, String(a.content ?? "")) : ""}` };
      }
      case "edit_file": {
        const f = c.resolve(String(a.path ?? "")), text = readFileSync(f, "utf8"), old = String(a.old ?? "");
        guardBoardFile(root, f);
        const n = old ? text.split(old).length - 1 : 0;
        if (n !== 1) return { content: `the old text occurs ${n} times; it must occur exactly once`, isError: true };
        writeFileSync(f, text.replace(old, () => String(a.new ?? "")));
        return { content: `edited ${f}${isGoals(root, f) ? await rpmReport(text, readFileSync(f, "utf8")) : ""}` };
      }
      case "run": {
        const cwd = c.resolve(String(a.cwd ?? c.roots[0]));
        return { content: await runCommand(String(a.command ?? ""), cwd) };
      }
      default: return { content: `unknown tool ${call.name}`, isError: true };
    }
  } catch (e) { return { content: e instanceof Error ? e.message : String(e), isError: true }; }
}
