/** The board chat for a harness project: turns.jsonl as chat turns, plus the inbox items still waiting. */
import { existsSync, readFileSync } from "node:fs";
import { costLine, turnUsd } from "./prices.ts";
import { inflight, pending } from "./inbox.ts";
import { isRunning, runningStarted, pausedFile, turnsFile } from "./runner.tsx";
import { readConfig } from "./provider.ts";
import path from "node:path";

type ChatTurn = { role: "owner" | "session" | "peer"; at: string; text: string; from?: string; source?: string;
  costLine?: string;
  tools?: { name: string; description: string; ok: boolean; input?: unknown; result?: string; status?: string; startedAt?: string; durationMs?: number | null }[] };

type ChatEvent = { kind: string; ref?: string; label: string };
/** Owner 1 Dec "still looks shit": the turn's input is shown as the owner's own words plus short event labels,
 * not the raw "## Since the last turn" text the model reads. */
export function splitMessage(message: string): { text: string; events: ChatEvent[] } {
  const owner: string[] = [], events: ChatEvent[] = [];
  const stamp = /^- \d{4}-\d{2}-\d{2} \d{2}:\d{2} owner: /;
  const sections = String(message ?? "").split(/^## /m).filter((s) => s.trim());
  for (const sec of sections) {
    const lines = sec.split(/\r?\n/), head = lines[0]!.trim(), body = lines.slice(1);
    if (head === "From the owner") {
      const filled = body.filter((l) => l.trim());
      owner.push(filled.length && filled.every((l) => stamp.test(l)) ? filled.map((l) => l.replace(stamp, "")).join("\n\n") : body.join("\n").trim());
    } else if (head === "Since the last turn") {
      for (const l of body) {
        const m = /^- \d{4}-\d{2}-\d{2} \d{2}:\d{2} ([\w-]+)(?: \(([^)]*)\))?: ?(.*)$/.exec(l); if (!m) continue;
        const [, kind, ref, text] = m;
        const label = kind === "wake" ? "Wake-up" : kind === "handoff" ? `Handoff ${ref ?? ""} ${/\bfailed\b/.test(text ?? "") ? "failed" : "landed"}`
          : kind === "decision" ? "Decision answered" : `${kind}${ref ? " " + ref : ""}`;
        events.push({ kind: kind!, ...(ref ? { ref } : {}), label: label.replace(/\s+/g, " ").trim() });
      }
    } else owner.push(("## " + sec).trim());
  }
  if (!sections.length && message) owner.push(message);
  return { text: owner.join("\n\n").trim(), events };
}

/** Owner 1 Dec "why dont we have title for tools": a short plain title for each tool call; the raw input opens on click. */
export function toolTitle(name: string, rawArgs: string): string {
  let a: any = {}; try { a = JSON.parse(rawArgs); } catch {}
  const base = (p: unknown) => String(p ?? "").split(/[\\/]/).filter(Boolean).pop() ?? "";
  const cmd = String(a.command ?? "").trim();
  const run = () => {
    if (/^(cd [^&;]+(&&|;)\s*)?git (status|log|diff|show|branch)/.test(cmd)) return "Check the repository";
    if (/git commit/.test(cmd)) return "Commit";
    if (/git push/.test(cmd)) return "Push";
    if (/\b(bun|npm|pnpm|yarn|node) (run )?test\b|\bpytest\b|validate\.ts/.test(cmd)) return "Run the tests";
    if (/^(cd [^&;]+(&&|;)\s*)?(grep|rg|findstr)\b/.test(cmd)) return "Search the files";
    if (/^(cd [^&;]+(&&|;)\s*)?(ls|dir|find|tree)\b/.test(cmd)) return "Look at the folder";
    if (/^(cd [^&;]+(&&|;)\s*)?(cat|head|tail|sed -n|type|wc)\b/.test(cmd)) return "Read a file";
    if (/\bcurl\b|Invoke-WebRequest/.test(cmd)) return "Call a web address";
    if (/\b(bun|npm) (install|add|i)\b/.test(cmd)) return "Install packages";
    if (/\b(bun|node|python|tsx)\b/.test(cmd)) return "Run a script";
    return "Run a command";
  };
  switch (name) {
    case "read_file": return "Read " + base(a.path);
    case "list_dir": return "Look at " + (base(a.path) || "the project folder");
    case "write_file": return "Write " + base(a.path);
    case "edit_file": return "Edit " + base(a.path);
    case "run": return run();
    case "plan_task": return "Send a task to the " + (a.role ?? "worker") + (a.title ? ": " + a.title : "");
    case "apply_task": return "Apply a worker's result";
    case "card_add": return "Add a card" + (a.text ? ": " + String(a.text).slice(0, 60) : "");
    case "card_mark": return "Mark a card " + (a.mark === "x" ? "done" : a.mark === "~" ? "running" : "open");
    case "card_list": return "Read the cards";
    case "result_now": return "Update a result's status";
    case "ask_decision": return "Ask you" + (a.title ? ": " + a.title : "");
    case "decision_answer_read": return "Read your answer";
    case "insight_write": return "Write an insight";
    case "status_write": return "Update the status";
    case "note_to_project": return "Message " + (a.to ?? "another project");
    case "web_fetch": return "Open a web page";
    case "screenshot": return "Take a screenshot";
    case "view_image": return "Look at " + (base(a.path) || "an image");
    case "run_background": return "Start a long job";
    case "job_status": return "Check a long job";
    default: return name.replace(/_/g, " ");
  }
}

export function harnessChat(raysRoot: string, ray: string, limit = 200) {
  const turns: ChatTurn[] = [];
  const f = turnsFile(raysRoot, ray);
  const rows = existsSync(f) ? readFileSync(f, "utf8").split(/\r?\n/).filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }) : [];
  for (const t of rows) {
    const input = splitMessage(t.message);
    turns.push({ role: "owner", at: t.at, text: input.text, events: input.events } as any);
    let stepAt = Date.parse(t.at);
    const tools = (t.steps ?? []).flatMap((s: any) => { const at = new Date(stepAt).toISOString(); stepAt += s.ms ?? 0; return (s.tools ?? []).map((x: any) => ({ name: toolTitle(x.name, String(x.args ?? "")), tool: x.name, ok: !x.error,
      input: (() => { try { return JSON.parse(x.args); } catch { return x.args ?? null; } })(), startedAt: at, durationMs: x.ms ?? null,
      result: typeof x.out === "string" ? x.out : "(output not kept for turns before 1 Dec 17:45)", status: x.error ? "error" : "success",
      description: `${x.ms != null ? ` · ${x.ms} ms` : ""}${(s.tools ?? []).length > 1 ? ` · step ${s.index + 1}, ${(s.tools ?? []).length} at once` : ""}` })); });
    turns.push({ role: "session", at: new Date(Date.parse(t.at) + (t.ms ?? 0)).toISOString(), tools,
      text: t.error ? `The turn failed: ${t.error}` : (t.answer || `(no answer; stopped: ${t.reason})`), costLine: costLine(t) });
  }
  // The owner's words stay in view while the turn that took them runs (a stranger lost sight of their message, 1 Dec).
  for (const i of inflight(raysRoot, ray)) if (i.kind === "owner") turns.push({ role: "owner", from: i.kind, at: i.at, text: i.text, source: "the agent is working on it" });
  for (const i of pending(raysRoot, ray)) turns.push({ role: i.kind === "owner" ? "owner" : "peer", from: i.kind, at: i.at, text: i.text, source: "queued for the next turn" });
  const shown = turns.slice(-limit);
  const running = isRunning(ray);
  // Owner 1 Dec: the context figures and the wake-up countdown with Pause sit above the input for harness projects too.
  const last = rows.at(-1), u = last?.usage ?? {};
  const today = new Date().toISOString().slice(0, 10);
  const todayTokens = rows.filter((t) => String(t.at).startsWith(today)).reduce((a, t) => a + (t.usage?.inputTokens ?? 0) + (t.usage?.cacheReadTokens ?? 0) + (t.usage?.cacheWriteTokens ?? 0) + (t.usage?.outputTokens ?? 0), 0);
  const lastCtx = [...(last?.steps ?? [])].reverse().find((st: any) => st.ctx)?.ctx;
  const priced = rows.filter((t) => String(t.at).startsWith(today)).map((t) => turnUsd({ ...t, provider: t.provider ?? readConfig(raysRoot, ray)?.provider }));
  const todayUsd = priced.length && priced.every((x) => x !== null) ? priced.reduce((a: number, x) => a + (x ?? 0), 0) : priced.length ? null : 0;
  const usage = last ? { todayUsd, subscription: readConfig(raysRoot, ray)?.auth !== "apikey", contextTokens: lastCtx ?? Math.round(((u.inputTokens ?? 0) + (u.cacheReadTokens ?? 0) + (u.cacheWriteTokens ?? 0)) / Math.max(1, (last.steps ?? []).length)), todayTokens } : null;
  const cfg = readConfig(raysRoot, ray), paused = existsSync(pausedFile(raysRoot, ray));
  let lastWake = 0; try { lastWake = JSON.parse(readFileSync(path.join(path.dirname(f), "seen.json"), "utf8")).lastWake ?? 0; } catch {}
  const wakeMs = (cfg?.wakeMinutes ?? 60) * 60_000, since = last ? new Date(Date.parse(last.at) + (last.ms ?? 0)).toISOString() : undefined;
  const started = runningStarted(ray);
  const activity = running ? { state: "running", text: "working on a turn", since: started ? new Date(started).toISOString() : undefined }
    : { state: "idle", paused, since, wakeAt: wakeMs > 0 && lastWake ? lastWake + wakeMs : undefined };
  return { ray, turns: shown, start: turns.length - shown.length, end: turns.length, total: turns.length, before: null,
    session: "harness", activity, usage, harness: true };
}
