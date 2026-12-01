/** The board chat for a harness project: turns.jsonl as chat turns, plus the inbox items still waiting. */
import { existsSync, readFileSync } from "node:fs";
import { costLine } from "./prices.ts";
import { pending } from "./inbox.ts";
import { isRunning, runningStarted, pausedFile, turnsFile } from "./runner.tsx";
import { readConfig } from "./provider.ts";
import path from "node:path";

type ChatTurn = { role: "owner" | "session" | "peer"; at: string; text: string; from?: string; source?: string;
  costLine?: string;
  tools?: { name: string; description: string; ok: boolean; input?: unknown; result?: string; status?: string; startedAt?: string; durationMs?: number | null }[] };

export function harnessChat(raysRoot: string, ray: string, limit = 200) {
  const turns: ChatTurn[] = [];
  const f = turnsFile(raysRoot, ray);
  const rows = existsSync(f) ? readFileSync(f, "utf8").split(/\r?\n/).filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }) : [];
  for (const t of rows) {
    turns.push({ role: "owner", at: t.at, text: t.message, source: "harness" });
    let stepAt = Date.parse(t.at);
    const tools = (t.steps ?? []).flatMap((s: any) => { const at = new Date(stepAt).toISOString(); stepAt += s.ms ?? 0; return (s.tools ?? []).map((x: any) => ({ name: x.name, ok: !x.error,
      input: (() => { try { return JSON.parse(x.args); } catch { return x.args ?? null; } })(), startedAt: at, durationMs: x.ms ?? null,
      result: typeof x.out === "string" ? x.out : "(output not kept for turns before 1 Dec 17:45)", status: x.error ? "error" : "success",
      description: `${String(x.args ?? "").slice(0, 140)}${x.ms != null ? ` · ${x.ms} ms` : ""}${(s.tools ?? []).length > 1 ? ` · step ${s.index + 1}, ${(s.tools ?? []).length} at once` : ""}` })); });
    turns.push({ role: "session", at: new Date(Date.parse(t.at) + (t.ms ?? 0)).toISOString(), tools,
      text: t.error ? `The turn failed: ${t.error}` : (t.answer || `(no answer; stopped: ${t.reason})`), costLine: costLine(t) });
  }
  for (const i of pending(raysRoot, ray)) turns.push({ role: i.kind === "owner" ? "owner" : "peer", from: i.kind, at: i.at, text: i.text, source: "queued for the next turn" });
  const shown = turns.slice(-limit);
  const running = isRunning(ray);
  // Owner 1 Dec: the context figures and the wake-up countdown with Pause sit above the input for harness projects too.
  const last = rows.at(-1), u = last?.usage ?? {};
  const today = new Date().toISOString().slice(0, 10);
  const todayTokens = rows.filter((t) => String(t.at).startsWith(today)).reduce((a, t) => a + (t.usage?.inputTokens ?? 0) + (t.usage?.cacheReadTokens ?? 0) + (t.usage?.cacheWriteTokens ?? 0) + (t.usage?.outputTokens ?? 0), 0);
  const usage = last ? { contextTokens: (u.inputTokens ?? 0) + (u.cacheReadTokens ?? 0) + (u.cacheWriteTokens ?? 0), todayTokens } : null;
  const cfg = readConfig(raysRoot, ray), paused = existsSync(pausedFile(raysRoot, ray));
  let lastWake = 0; try { lastWake = JSON.parse(readFileSync(path.join(path.dirname(f), "seen.json"), "utf8")).lastWake ?? 0; } catch {}
  const wakeMs = (cfg?.wakeMinutes ?? 60) * 60_000, since = last ? new Date(Date.parse(last.at) + (last.ms ?? 0)).toISOString() : undefined;
  const started = runningStarted(ray);
  const activity = running ? { state: "running", text: "working on a turn", since: started ? new Date(started).toISOString() : undefined }
    : { state: "idle", paused, since, wakeAt: wakeMs > 0 && lastWake ? lastWake + wakeMs : undefined };
  return { ray, turns: shown, start: turns.length - shown.length, end: turns.length, total: turns.length, before: null,
    session: "harness", activity, usage, harness: true };
}
