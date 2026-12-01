// @jsxImportSource jsx-ai
/** The harness loop (SPEC "One step at a time, many tools at once"): per project, one turn at a time; a turn starts
 * from the board state plus everything the inbox collected, combined into one message; the model may call several
 * tools in one step (run concurrently); every turn is recorded in .board/harness/turns.jsonl. */
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { runAgent, type CanonicalToolCall, type ExtractedMessage } from "jsx-ai";
import { boardContext } from "./context.ts";
import { combine, drain, enqueue, harnessDir, pending } from "./inbox.ts";
import { callOptions, CLAUDE_CODE_LINE, readConfig, type HarnessConfig } from "./provider.ts";
import { Confined, executeTool, HarnessTools } from "./tools.tsx";

import { handoffText } from "./tasks.ts";

const running = new Set<string>();
export const isRunning = (ray: string) => running.has(ray);
const runningSince = new Map<string, number>();
export const runningStarted = (ray: string) => runningSince.get(ray) ?? null;
/** Owner 1 Dec: Pause on a harness project stops its wake ticks (Claude Code's .no-wake is separate). */
export const pausedFile = (raysRoot: string, ray: string) => path.join(raysRoot, ray, ".board", "harness-paused");

const INSTRUCTION = `
You are the working session of one project on the owner's board. Every turn you get the board state (README, GOALS.md,
the newest resume note, decisions waiting, your last turns) and one message: the owner's words and/or what happened
since your last turn (a handoff landed, a decision was answered, a wake tick).
How you work:
- Work the plan in GOALS.md: take the card marked [~] (or the top open must, marked *), do it with your tools, and
  when it is verified mark it [x] with an indented "    proof:" line (test output, file, commit). Keep exactly one [~]
  per result. A new order from the owner first becomes a card under the result it serves, marked [~].
- Run a result's check (the "check: run ..." line under it) after changing what it measures.
- Use only the application tools for project reads, writes, edits and commands; never use a built-in shell or file editor. Execute requested changes with tools before reporting success.
- Use several tools in one step when they do not depend on each other.
- Commit in small steps with git, staging files by path, with a message that says what changed.
- Keep the newest plans/YYYY-MM-DD-resume.md current (Now, In flight, Next) when something meaningful changed.
- Write for the owner in plain words: no file paths, hashes or tool names in what you tell them.
End every turn with a short answer to the owner (at most 5 lines), then a line "Cards:" (started, done, added) and
a line "Decisions for you:" (or "none").`.trim();

function prompt(cfg: HarnessConfig, board: string, history: readonly ExtractedMessage[]) {
  return (
    <prompt>
      <system>{`${cfg.provider === "claude" ? CLAUDE_CODE_LINE + "\n\n" : ""}${INSTRUCTION}\n\n${board}`}</system>
      <HarnessTools />
      {history.map((m) => (
        <message role={m.role} toolCalls={m.toolCalls} toolCallId={m.toolCallId} toolName={m.toolName} isError={m.isError} attachments={m.attachments}>
          {m.content}
        </message>
      ))}
    </prompt>
  );
}

export type TurnRecord = {
  at: string; ms: number; message: string; answer: string; reason: string; provider: string; model: string;
  auth?: HarnessConfig["auth"];
  steps: { index: number; ms: number; tools: { name: string; args: string; ms?: number; error?: boolean; out?: string }[] }[];
  usage: { inputTokens: number; outputTokens: number; thinkingTokens: number; cacheReadTokens?: number; cacheWriteTokens?: number }; error?: string;
};

export async function runTurn(raysRoot: string, ray: string): Promise<TurnRecord | null> {
  const cfg = readConfig(raysRoot, ray);
  if (!cfg || running.has(ray)) return null;
  const items = drain(raysRoot, ray);
  if (!items.length) return null;
  running.add(ray); runningSince.set(ray, Date.now());
  const started = Date.now(), message = combine(items.map(i => { if (i.kind !== "handoff" || !i.ref) return i; try { return { ...i, text: handoffText(raysRoot, ray, i.ref) || i.text }; } catch { return i; } }));
  const rec: TurnRecord = { at: new Date(started).toISOString(), ms: 0, message, answer: "", reason: "", provider: cfg.provider, auth: cfg.auth, model: "",
    steps: [], usage: { inputTokens: 0, outputTokens: 0, thinkingTokens: 0 } };
  try {
    const opts = callOptions(cfg); rec.model = String(opts.model);
    const board = boardContext(raysRoot, ray);   // fixed for the whole turn, so every step hits the cache
    const confined = new Confined(raysRoot, ray);
    const toolMs = new Map<string, number>(), toolOut = new Map<string, string>();
    const result = await runAgent({
      history: [{ role: "user", content: message }],
      buildPrompt: (h) => prompt(cfg, board, h),
      executeTool: async (call: CanonicalToolCall) => {
        const t = Date.now(); const r = await executeTool(confined, call); toolMs.set(call.id, Date.now() - t);
        try { toolOut.set(call.id, (typeof r.content === "string" ? r.content : JSON.stringify(r.content)).slice(0, 8000)); } catch {}
        return { content: r.content, ...(r.isError ? { isError: true } : {}) };
      },
      // A Codex turn that runs tools often takes over a minute; jsx-ai defaults to 60 s.
      callOptions: { ...opts, timeoutMs: 10 * 60_000 } as any,
      parallelToolCalls: true,
      nativeToolExecution: cfg.provider === "codex",
      maxSteps: 24,
      maxDurationMs: 20 * 60_000,
    });
    rec.reason = result.reason; rec.usage = { ...result.usage };
    rec.steps = result.steps.map((s) => ({ index: s.index, ms: s.durationMs, tools: (s.response.toolCalls ?? []).map((c: CanonicalToolCall) => ({
      name: c.name, args: JSON.stringify(c.args).slice(0, 8000), ms: toolMs.get(c.id), out: toolOut.get(c.id),
      error: s.toolResults.some((r) => r.toolCallId === c.id && r.isError) || undefined })) }));
    rec.answer = [...result.steps].reverse().find((s) => s.response.text?.trim())?.response.text?.trim() ?? "";
  } catch (e) {
    rec.error = (e instanceof Error ? e.message : String(e)).slice(0, 1000); rec.reason = "error";
    // The owner's words must not be lost: put them back for the next turn.
    for (const i of items.filter((i) => i.kind === "owner")) enqueue(raysRoot, ray, i);
  } finally {
    rec.ms = Date.now() - started;
    mkdirSync(harnessDir(raysRoot, ray), { recursive: true });
    appendFileSync(path.join(harnessDir(raysRoot, ray), "turns.jsonl"), JSON.stringify(rec) + "\n");
    running.delete(ray); runningSince.delete(ray);
  }
  if (!rec.error && pending(raysRoot, ray).length) queueMicrotask(() => { void runTurn(raysRoot, ray); });
  return rec;
}

export function startHarness(raysRoot: string, ray: string): Promise<TurnRecord | null> { return runTurn(raysRoot, ray); }

/** Inbox sources the board itself owns: answered decisions and wake ticks (landed handoffs come from the keeper). */
export function collectEvents(raysRoot: string, ray: string, now = Date.now()): void {
  const cfg = readConfig(raysRoot, ray); if (!cfg) return;
  const seenFile = path.join(harnessDir(raysRoot, ray), "seen.json");
  let seen: { answers: string[]; lastWake: number } = { answers: [], lastWake: now };
  try { seen = { ...seen, ...JSON.parse(readFileSync(seenFile, "utf8")) }; } catch { /* first run: nothing old is replayed */
    seen.answers = answers(raysRoot, ray); mkdirSync(harnessDir(raysRoot, ray), { recursive: true }); writeFileSync(seenFile, JSON.stringify(seen)); return; }
  let changed = false;
  for (const a of answers(raysRoot, ray)) if (!seen.answers.includes(a)) {
    let text = a; try { const j = JSON.parse(readFileSync(a, "utf8")); text = `${path.basename(a).replace(/\.answer\.json$/, "")} answered: ${JSON.stringify(j.answers ?? { key: j.key, note: j.note })}`; } catch {}
    enqueue(raysRoot, ray, { at: new Date(now).toISOString(), kind: "decision", text, ref: path.basename(a) }); seen.answers.push(a); changed = true;
  }
  const wakeMs = (cfg.wakeMinutes ?? 60) * 60_000;
  if (wakeMs > 0 && now - seen.lastWake >= wakeMs && !existsSync(pausedFile(raysRoot, ray))) {
    if (!pending(raysRoot, ray).length && !running.has(ray)) enqueue(raysRoot, ray, { at: new Date(now).toISOString(), kind: "wake", text: "Wake tick: continue the [~] card or the top open card." });
    seen.lastWake = now; changed = true;
  }
  if (changed) writeFileSync(seenFile, JSON.stringify(seen));
}
function answers(raysRoot: string, ray: string): string[] {
  const out: string[] = [];
  for (const sub of ["pending", "answered"]) { const d = path.join(raysRoot, ray, "decisions", sub);
    try { for (const f of readdirSync(d)) if (f.endsWith(".answer.json")) out.push(path.join(d, f)); } catch {} }
  return out;
}

/** Every 10 s: for each project with .board/harness.json, collect events and run a turn when its inbox has items. */
export function startHarnessLoop(raysRoot: string): void {
  const tick = () => {
    let names: string[] = [];
    try { names = readdirSync(raysRoot).filter((n) => /^[\w-]+$/.test(n) && existsSync(path.join(raysRoot, n, ".board", "harness.json"))); } catch {}
    for (const ray of names) {
      try { collectEvents(raysRoot, ray); if (!running.has(ray) && pending(raysRoot, ray).length) void runTurn(raysRoot, ray); }
      catch (e) { process.stdout.write(`harness ${ray}: ${String(e).slice(0, 200)}\n`); }
    }
  };
  const timed = () => { const t0 = Date.now(); tick(); const ms = Date.now() - t0; if (ms > 500) process.stdout.write(`slow timer harness tick ${ms} ms
`); };
  (setInterval(timed, 10_000) as any).unref?.(); timed();
}
export const turnsFile = (raysRoot: string, ray: string) => path.join(harnessDir(raysRoot, ray), "turns.jsonl");
export const turnsMtime = (raysRoot: string, ray: string) => { try { return statSync(turnsFile(raysRoot, ray)).mtimeMs; } catch { return 0; } };
