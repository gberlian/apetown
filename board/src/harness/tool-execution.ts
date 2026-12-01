/** The harness tools (SPEC "Tools"): confined to the project folder and the repos its README lists. */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { CanonicalToolCall } from "jsx-ai";
import { createTask, applyTask } from "./tasks.ts";
import { projectDirs } from "../repos-tab.ts";

const OUT_MAX = 8_000;
const tail = (s: string) => (s.length > OUT_MAX ? "…" + s.slice(-OUT_MAX) : s);

export class Confined {
  readonly roots: string[];
  constructor(readonly raysRoot: string, readonly ray: string) { this.roots = projectDirs(raysRoot, ray); }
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

export async function executeTool(c: Confined, call: CanonicalToolCall): Promise<{ content: string; isError?: boolean }> {
  const a = call.args as Record<string, unknown>;
  try {
    switch (call.name) {
      case "plan_task": return {content: JSON.stringify(createTask(c.raysRoot,c.ray,{title:a.title,role:a.role,card:a.card,message:a.message,files:typeof a.files === "string" ? JSON.parse(a.files) : a.files,validate:a.validate} as any))};
      case "apply_task": return {content: JSON.stringify(applyTask(c.raysRoot,c.ray,String(a.id)))};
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
        const f = c.resolve(String(a.path ?? ""));
        mkdirSync(path.dirname(f), { recursive: true });
        writeFileSync(f, String(a.content ?? ""));
        return { content: `wrote ${f}` };
      }
      case "edit_file": {
        const f = c.resolve(String(a.path ?? "")), text = readFileSync(f, "utf8"), old = String(a.old ?? "");
        const n = old ? text.split(old).length - 1 : 0;
        if (n !== 1) return { content: `the old text occurs ${n} times; it must occur exactly once`, isError: true };
        writeFileSync(f, text.replace(old, () => String(a.new ?? "")));
        return { content: `edited ${f}` };
      }
      case "run": {
        const cwd = c.resolve(String(a.cwd ?? c.roots[0]));
        return { content: await runCommand(String(a.command ?? ""), cwd) };
      }
      default: return { content: `unknown tool ${call.name}`, isError: true };
    }
  } catch (e) { return { content: e instanceof Error ? e.message : String(e), isError: true }; }
}
