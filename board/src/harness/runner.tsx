// @jsxImportSource jsx-ai
/** The harness loop (SPEC "One step at a time, many tools at once"): per project, one turn at a time; a turn starts
 * from the board state plus everything the inbox collected, combined into one message; the model may call several
 * tools in one step (run concurrently); every turn is recorded in .board/harness/turns.jsonl. */
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { runAgent, type CanonicalToolCall, type ExtractedMessage } from "jsx-ai";
import { boardContext } from "./context.ts";
import { combine, drain, enqueue, harnessDir, pending, recoverInflight, settle } from "./inbox.ts";
import { callOptions, CLAUDE_CODE_LINE, readConfig, type HarnessConfig } from "./provider.ts";
import { Confined, executeTool, HarnessTools } from "./tools.tsx";

import { handoffText, listTasks, orphanTasks, servedRoles, workersHome } from "./tasks.ts";

const running = new Set<string>();
export const isRunning = (ray: string) => running.has(ray);
const runningSince = new Map<string, number>();
export const runningStarted = (ray: string) => runningSince.get(ray) ?? null;
/** Owner 1 Dec: Pause on a harness project stops its wake ticks (Claude Code's .no-wake is separate). */
export const pausedFile = (raysRoot: string, ray: string) => path.join(raysRoot, ray, ".board", "harness-paused");

const INSTRUCTION_HEAD = `
You are the working session of one project on the owner's board. Every turn you get the board state (README, GOALS.md,
the newest resume note, decisions waiting, your last turns) and one message: the owner's words and/or what happened
since your last turn (a handoff landed, a decision was answered, a wake tick).
How you work:
- Work the plan in GOALS.md: take the card marked [~] (or the top open must, marked *), do it with your tools, and
  when it is verified mark it done with card_mark and its proof (test output, file, commit). A new order from the
  owner first becomes a card (card_add with mark running) under the result it serves. Change cards only with
  card_add and card_mark, a result's Now line only with result_now; they keep one [~] per result and report the
  RPM rule failures, which you fix. Edit GOALS.md by hand only for what they do not cover (a new result, the week line).
- Ask the owner only with ask_decision (never write decision files) and read answers with decision_answer_read.
  Record how something actually behaves with insight_write. Tell another project with note_to_project.
- Run a result's check (the "check: run ..." line under it) after changing what it measures.
- Use only the application tools for project reads, writes, edits and commands; never use a built-in shell or file editor. Execute requested changes with tools before reporting success.
- Your scratch folder is .board/scratch (git-ignored): drafts, downloads, logs and screenshots go there, freely.
- Look at what you build: screenshot a page at 1280 and 390 px; view_image shows you any PNG or JPEG. web_fetch
  reads a web page (there is no web search). Start anything that takes over a minute with run_background and check
  it with job_status, so the turn is not blocked.
- Use several tools in one step when they do not depend on each other.
- Commit in small steps with git, staging files by path, with a message that says what changed.
- Keep the newest plans/YYYY-MM-DD-resume.md current (Now, In flight, Next) when something meaningful changed.
- Write for the owner in plain words: no file paths, hashes or tool names in what you tell them.
`;
const DELEGATE_LINE = `- Hard work goes to role workers with plan_task, never done inline and never left undone: research, a chapter or
  document, code beyond a small fix, a computation or test run that takes long, and the retry of a failed handoff.
  Give the worker everything it needs (the full brief, the files as attachments) and a validate.ts that exits 0
  only for a correct result; when the task is done, check it and apply it with apply_task. While the project has
  open cards that do not wait on the owner, keep at least two tasks running. Never say you cannot send work out:
  plan_task is how work is sent.
`;
const SELF_LINE = `- Do the work yourself with your tools, in this turn and the next: code, pages, tests, documents and research
  (web_fetch). No task worker runs on this machine, so there is no one to send work to; split a big card into
  steps, finish and verify one step per turn, and never leave a card waiting for someone else.
`;
const INSTRUCTION_TAIL = `- Your memory between turns is the Status document (.board/status.md) and the project files; nothing else from
  earlier turns is shown to you. At the end of every turn rewrite it with status_write (under 40 lines): "## Now" (what
  is going on, 3-6 lines), "## Open with the owner" (each thing the owner asked that is not finished, with what you
  answered), "## Next" (the next 3 steps). The board keeps a "## Last exchange" section at its end for you.
- The owner's questions are orders ("can you X", "did we X" mean: do X). Do the safe, reversible part now, in this
  turn, and report what you did. Ask (ask_decision) only for what cannot be undone, money, secrets or a
  public post, and ask it once, not in the chat as well.
- A wake tick with nothing new: work the next open card. If every card waits on the owner or someone else, answer in
  one line; never repeat a status you already gave.
End every turn with a short answer to the owner (at most 5 lines, in short paragraphs, no bullet lists; name a decision by its id so the board links it), then a line "Cards:" (started, done, added) and
a line "Decisions for you:" (or "none").`;
/** 1 Dec: in the kit nothing runs worker tasks; without a live worker the model gets no plan_task and does the work. */
export const instructionFor = (delegate: boolean) => (INSTRUCTION_HEAD + (delegate ? DELEGATE_LINE : SELF_LINE) + INSTRUCTION_TAIL).trim();
export const INSTRUCTION = instructionFor(true);

export function prompt(cfg: HarnessConfig, board: string, history: readonly ExtractedMessage[], work: { delegate: boolean; apply: boolean } = { delegate: true, apply: true }) {
  return (
    <prompt>
      <system>{`${cfg.provider === "claude" ? CLAUDE_CODE_LINE + "\n\n" : ""}${instructionFor(work.delegate)}\n\n${board}`}</system>
      <HarnessTools delegate={work.delegate} apply={work.apply} />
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
  steps: { index: number; ms: number; ctx?: number; tools: { name: string; args: string; ms?: number; error?: boolean; out?: string }[] }[];
  usage: { inputTokens: number; outputTokens: number; thinkingTokens: number; cacheReadTokens?: number; cacheWriteTokens?: number }; error?: string;
};

/** 1 Dec: a turn in the board's own process froze the board for 94 s (apply_task's git and npm test run synchronously),
 * and the owner's chat messages were lost meanwhile. So every turn runs in its own Bun process (turn-cli.ts --child),
 * which keeps the same files: it drains the inbox and writes turns.jsonl and status.md; the board only waits for it. */
const TURN_CLI = path.join(import.meta.dir, "turn-cli.ts");
/** Whether the installed jsx-ai serializes image attachments for the Anthropic API (it refused them before 1 Dec). */
let imagesOk: boolean | undefined;
const anthropicImages = () => imagesOk ??= (() => { try { return readFileSync(path.join(path.dirname(path.dirname(import.meta.dir)), "node_modules", "jsx-ai", "dist", "providers", "anthropic.js"), "utf8").includes("imageBlocks"); } catch { return false; } })();
const lastTurn = (raysRoot: string, ray: string, from: number): TurnRecord | null => {
  try { const b = readFileSync(turnsFile(raysRoot, ray)); if (b.length <= from) return null; return JSON.parse(b.subarray(from).toString("utf8").trim().split(/\r?\n/).at(-1)!); } catch { return null; }
};
export async function runTurn(raysRoot: string, ray: string): Promise<TurnRecord | null> {
  if (process.env.HARNESS_TURN_CHILD === "1" || process.env.HARNESS_INLINE === "1") return runTurnHere(raysRoot, ray);
  if (!readConfig(raysRoot, ray) || running.has(ray)) return null;
  recoverInflight(raysRoot, ray);
  if (!pending(raysRoot, ray).length) return null;
  running.add(ray); runningSince.set(ray, Date.now());
  let size = 0; try { size = statSync(turnsFile(raysRoot, ray)).size; } catch {}
  let err = "";
  try {
    const env = { ...process.env, HARNESS_TURN_CHILD: "1", RAYS_ROOT: raysRoot };
    const p = Bun.spawn([process.execPath, TURN_CLI, "--child", ray], { cwd: path.dirname(path.dirname(import.meta.dir)), env, stdout: "ignore", stderr: "pipe", windowsHide: true } as any);
    const timer = setTimeout(() => { err = "turn process killed after 25 min"; p.kill(); }, 25 * 60_000);
    const errText = await new Response(p.stderr as ReadableStream).text().catch(() => "");
    const code = await p.exited; clearTimeout(timer);
    if (code !== 0) err ||= `turn process exit ${code}: ${errText.slice(-500)}`;
  } catch (e) { err = e instanceof Error ? e.message : String(e); }
  finally { running.delete(ray); runningSince.delete(ray); }
  const rec = lastTurn(raysRoot, ray, size);
  if (err) process.stdout.write(`harness ${ray}: ${err.replace(/\s+/g, " ").slice(0, 300)}\n`);
  if (rec && !rec.error && pending(raysRoot, ray).length) queueMicrotask(() => { void runTurn(raysRoot, ray); });
  return rec;
}

async function runTurnHere(raysRoot: string, ray: string): Promise<TurnRecord | null> {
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
    const roles = servedRoles(raysRoot, ray);   // live workers or a built-in role: only then can a planned task be picked up
    const work = { delegate: roles.length > 0, apply: roles.length > 0 || listTasks(raysRoot, ray).some((t) => t.status === "done") };
    const board = boardContext(raysRoot, ray, roles);   // fixed for the whole turn, so every step hits the cache
    const confined = new Confined(raysRoot, ray);
    const toolMs = new Map<string, number>(), toolOut = new Map<string, string>();
    const result = await runAgent({
      history: [{ role: "user", content: message }],
      buildPrompt: (h) => prompt(cfg, board, h, work),
      executeTool: async (call: CanonicalToolCall) => {
        const t = Date.now(); const r = await executeTool(confined, call); toolMs.set(call.id, Date.now() - t);
        try { toolOut.set(call.id, (typeof r.content === "string" ? r.content : JSON.stringify(r.content)).slice(0, 8000)); } catch {}
        // Images reach the model when its runtime takes them (Codex always; the Anthropic API once jsx-ai sends them).
        const images = r.attachments?.length && (cfg.provider === "codex" || anthropicImages()) ? { attachments: r.attachments } : {};
        const note = r.attachments?.length && !("attachments" in images) ? "\n(this provider cannot show you images yet; the file is saved)" : "";
        return { content: r.content + note, ...(r.isError ? { isError: true } : {}), ...images };
      },
      // A Codex turn that runs tools often takes over a minute; jsx-ai defaults to 60 s.
      callOptions: { ...opts, timeoutMs: 10 * 60_000 } as any,
      parallelToolCalls: true,
      nativeToolExecution: cfg.provider === "codex",
      maxSteps: 24,
      maxDurationMs: 20 * 60_000,
    });
    rec.reason = result.reason; rec.usage = { ...result.usage };
    // Owner 1 Dec "how is context 560k": keep each request's own size; the turn total is a sum over steps.
    rec.steps = result.steps.map((s) => ({ index: s.index, ms: s.durationMs, ctx: ((u) => (u?.inputTokens ?? 0) + (u?.cacheReadTokens ?? 0) + (u?.cacheWriteTokens ?? 0))((s.response as any).usage), tools: (s.response.toolCalls ?? []).map((c: CanonicalToolCall) => ({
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
    settle(raysRoot, ray);
    // Owner 1 Dec: the status document always ends with the last exchange, so a short reply ("huh") is understood.
    try {
      const sf = path.join(raysRoot, ray, ".board", "status.md");
      const NL = String.fromCharCode(10);
      let doc = ""; try { doc = readFileSync(sf, "utf8"); } catch {}
      const cut = doc.indexOf(NL + "## Last exchange"); if (cut >= 0) doc = doc.slice(0, cut); else if (doc.startsWith("## Last exchange")) doc = "";
      const said = String(message).replace(/^## (From the owner|Since the last turn)\s*/gm, "").trim().slice(0, 600);
      const answer = String(rec.error ? "The turn failed: " + rec.error : rec.answer).trim().slice(0, 1500);
      writeFileSync(sf, (doc.trimEnd() ? doc.trimEnd() + NL + NL : "") + "## Last exchange (" + rec.at.slice(0, 16).replace("T", " ") + " UTC)" + NL + "Asked: " + said + NL + NL + "Answered: " + answer + NL);
    } catch {}
    running.delete(ray); runningSince.delete(ray);
  }
  if (process.env.HARNESS_TURN_CHILD !== "1" && !rec.error && pending(raysRoot, ray).length) queueMicrotask(() => { void runTurn(raysRoot, ray); });
  return rec;
}

export function startHarness(raysRoot: string, ray: string): Promise<TurnRecord | null> { return runTurn(raysRoot, ray); }

/** Inbox sources the board itself owns: answered decisions and wake ticks (landed handoffs come from the keeper). */
export function collectEvents(raysRoot: string, ray: string, now = Date.now(), home = workersHome()): void {
  const cfg = readConfig(raysRoot, ray); if (!cfg) return;
  const seenFile = path.join(harnessDir(raysRoot, ray), "seen.json");
  let seen: { answers: string[]; lastWake: number; tasks?: Record<string, string> } = { answers: [], lastWake: now };
  try { seen = { ...seen, ...JSON.parse(readFileSync(seenFile, "utf8")) }; } catch { /* first run: nothing old is replayed */
    seen.answers = answers(raysRoot, ray); mkdirSync(harnessDir(raysRoot, ray), { recursive: true }); writeFileSync(seenFile, JSON.stringify(seen)); return; }
  let changed = false;
  for (const a of answers(raysRoot, ray)) if (!seen.answers.includes(a)) {
    let text = a; try { const j = JSON.parse(readFileSync(a, "utf8")); text = `${path.basename(a).replace(/\.answer\.json$/, "")} answered: ${JSON.stringify(j.answers ?? { key: j.key, note: j.note })}`; } catch {}
    enqueue(raysRoot, ray, { at: new Date(now).toISOString(), kind: "decision", text, ref: path.basename(a) }); seen.answers.push(a); changed = true;
  }
  // 1 Dec: a task that finishes or fails wakes the project at once, so it applies it and plans the next one.
  const tasks: Record<string, string> = Object.fromEntries(listTasks(raysRoot, ray).map((t) => [t.id, t.status]));
  let finished = false;
  if (seen.tasks) for (const [id, st] of Object.entries(tasks)) if ((st === "done" || st === "failed") && seen.tasks[id] !== st) {
    finished = true;
    if (st === "failed" || !pending(raysRoot, ray).some((i) => i.ref === id))
      enqueue(raysRoot, ray, { at: new Date(now).toISOString(), kind: st === "done" ? "handoff" : "wake", text: `Worker task ${id} ${st}.`, ...(st === "done" ? { ref: id } : {}) });
  }
  if (JSON.stringify(seen.tasks) !== JSON.stringify(tasks)) { seen.tasks = tasks; changed = true; }
  const wakeMs = (cfg.wakeMinutes ?? 60) * 60_000;
  if (wakeMs > 0 && (finished || now - seen.lastWake >= wakeMs) && !existsSync(pausedFile(raysRoot, ray))) {
    if (!pending(raysRoot, ray).length && !running.has(ray)) enqueue(raysRoot, ray, { at: new Date(now).toISOString(), kind: "wake", text: wakeText(raysRoot, ray, tasks, servedRoles(raysRoot, ray, home, now), now) });
    seen.lastWake = now; changed = true;
  }
  if (changed) writeFileSync(seenFile, JSON.stringify(seen));
}
/** 1 Dec: the owner saw 0 worker tasks fleet-wide; the wake says how many run and, under two, to plan more now. */
export function wakeText(raysRoot: string, ray: string, tasks: Record<string, string>, roles: readonly string[] = servedRoles(raysRoot, ray), now = Date.now()): string {
  if (!roles.length) {
    // 1 Dec: no worker runs here, so no task would ever start: the session does the cards itself.
    const orphans = orphanTasks(raysRoot, ray, roles, now).length;
    return "Wake tick: continue the [~] card or the top open card and do it yourself with your tools." +
      (orphans ? ` ${orphans} planned task${orphans === 1 ? " has" : "s have"} waited over 10 minutes with no worker; do ${orphans === 1 ? "its card" : "their cards"} yourself.` : "");
  }
  const active = Object.values(tasks).filter((s) => ["planned", "running", "validating", "fixing"].includes(s)).length;
  let open = 0;
  try {
    const lines = readFileSync(path.join(raysRoot, ray, "GOALS.md"), "utf8").split(/\r?\n/);
    lines.forEach((l, i) => {
      const m = l.match(/^\s*- \[( |~)\] (.*)$/); if (!m) return;
      const waits = /\(owner\b/i.test(m[2]!) || /^\s+decision:/.test(lines[i + 1] ?? "") || /^\s+decision:/.test(lines[i + 2] ?? "");
      if (!waits) open++;
    });
  } catch {}
  let t = `Wake tick: continue the [~] card or the top open card. You have ${active} worker task${active === 1 ? "" : "s"} running.`;
  if (active < 2 && open > 0) t += ` Plan tasks with plan_task now for the top open cards until two are running (${open} open card${open === 1 ? "" : "s"} do not wait on the owner).`;
  return t;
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
      try { collectEvents(raysRoot, ray); if (!running.has(ray)) recoverInflight(raysRoot, ray); if (!running.has(ray) && pending(raysRoot, ray).length) void runTurn(raysRoot, ray); }
      catch (e) { process.stdout.write(`harness ${ray}: ${String(e).slice(0, 200)}\n`); }
    }
  };
  const timed = () => { const t0 = Date.now(); tick(); const ms = Date.now() - t0; if (ms > 500) process.stdout.write(`slow timer harness tick ${ms} ms
`); };
  (setInterval(timed, 10_000) as any).unref?.(); timed();
}
export const turnsFile = (raysRoot: string, ray: string) => path.join(harnessDir(raysRoot, ray), "turns.jsonl");
export const turnsMtime = (raysRoot: string, ray: string) => { try { return statSync(turnsFile(raysRoot, ray)).mtimeMs; } catch { return 0; } };
