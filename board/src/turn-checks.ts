/**
 * Checks after every turn (owner 6 Dec: "checks for all requirements are executed after each turn completed, and if any
 * fails the next turn starts"). A turn is the unit of work: when a project agent's turn ends with a reply, the board
 * runs every requirement of that project (the result's own check line, each card's check line, each card in the task
 * inbox that has a saved validator), records the results where the board shows them, and, if any fails, starts the
 * next turn with the failing checks and the tail of their output. All pass: nothing starts.
 *
 * Loop guard: after 3 automatic turns in a row that leave the same checks failing, no further turn starts and the owner
 * gets one decision (keep trying, or pause the agent). The owner's own chat message always wins: an automatic turn
 * still running is stopped for it (yieldToOwner), and an automatic turn is never started while another one runs.
 *
 * Every check runs as a child process or on the spawn worker thread; the watcher only stats folders on the event loop.
 */
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { applyBoardVerdict, boardTasks, runBoardValidation, saveBoardTask, withTaskCheck } from "./board-tasks.ts";
import { cardCheckId, parseCheckDeclaration, type CheckService, type CheckSpec } from "./checks.ts";
import { ask, wait } from "./decisions.ts";
import { projectCodeRepository } from "./delivery-projects.ts";
import { readRayGoals } from "./goals.ts";
import { atomicWrite } from "./harness/tasks.ts";
import { CHAT_ID, checkoutPath, getProjectChat, pauseWatcher, projectChatActiveProject, projectChatWatch, queueProjectChat } from "./harness/project-chats.ts";
import { projectNames } from "./projects.ts";
import { parseRpm } from "./rpm.ts";

export const LOOP_LIMIT = 3;
const OUTPUT_TAIL = 1500;

export type Requirement = { name: string; declaration: string; run: () => Promise<{ pass: boolean; output: string }> };
export type CheckOutcome = { name: string; declaration: string; pass: boolean; output: string };
export type TurnCheckState = {
  /** The last turn whose end was handled. */
  checked?: string;
  /** Turns this module started (newest last). */
  auto: string[];
  /** Automatic turns in a row that ended with the same failing set. */
  streak: number;
  signature: string;
  /** The open loop decision. */
  asked?: string;
  at?: string;
  results?: { name: string; pass: boolean; line: string }[];
};
type Turn = { id: string; at: string; pid?: number; answer?: string; error?: string; endedAt?: string };

const chatsDir = (root: string, ray: string) => path.join(root, ray, ".board", "harness", "chats");
const stateFile = (root: string, ray: string, id: string) => path.join(chatsDir(root, ray), id, "turn-checks.json");
const emptyState = (): TurnCheckState => ({ auto: [], streak: 0, signature: "" });
const tail = (text: string) => text.length > OUTPUT_TAIL ? "…" + text.slice(-OUTPUT_TAIL) : text;
const firstLine = (text: string) => text.trim().split(/\r?\n/)[0]?.slice(0, 120) ?? "";

function alive(pid: number) {
  try { process.kill(pid, 0); return true; }
  catch (error) { return (error as NodeJS.ErrnoException).code === "EPERM"; }
}
export function readTurnCheckState(root: string, ray: string, id: string): TurnCheckState | undefined {
  try { return { ...emptyState(), ...JSON.parse(readFileSync(stateFile(root, ray, id), "utf8")) }; }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined; return emptyState(); }
}
function writeState(root: string, ray: string, id: string, state: TurnCheckState) {
  atomicWrite(stateFile(root, ray, id), JSON.stringify(state));
}

/** The newest turn of a chat, found by file time so only one file is parsed. */
export function newestTurn(root: string, ray: string, id: string): Turn | undefined {
  const dir = path.join(chatsDir(root, ray), id, "turns");
  let best: { file: string; at: number } | undefined;
  let names: string[];
  try { names = readdirSync(dir); } catch { return undefined; }
  for (const name of names) {
    if (!name.endsWith(".json") || !CHAT_ID.test(name.slice(0, -5))) continue;
    try {
      const at = statSync(path.join(dir, name)).birthtimeMs || 0;
      if (!best || at > best.at) best = { file: name, at };
    } catch {}
  }
  if (!best) return undefined;
  try { return JSON.parse(readFileSync(path.join(dir, best.file), "utf8")); } catch { return undefined; }
}

/** Every requirement of one project: its result check, each card's own check line, each inbox card with a validator. */
export function projectRequirements(root: string, ray: string, project: string, checks: CheckService, agent?: { id: string; checkout: string }): Requirement[] {
  const out: Requirement[] = [];
  const workspace = path.join(root, ray);
  const record = (id: string, spec: CheckSpec) => async () => {
    const r = await checks.runSpec(ray, id, spec);
    return { pass: r.status === "pass", output: r.output };
  };
  if (/^\d{1,12}$/.test(project) && existsSync(path.join(workspace, "GOALS.md"))) {
    const goal = readRayGoals(root, ray).goals.find(g => g.id === project);
    if (goal?.off) return [];
    const declaration = (goal?.checkDeclarations ?? []).join("\n");
    const spec = parseCheckDeclaration(declaration);
    if (goal && spec && spec.kind !== "manual") out.push({ name: "Result: " + goal.title, declaration, run: record(goal.id, spec) });
    const result = parseRpm(readFileSync(path.join(workspace, "GOALS.md"), "utf8"), ray).results.find(r => r.id === project);
    for (const step of result?.steps ?? []) {
      const cardSpec = parseCheckDeclaration(step.check ?? "");
      if (!cardSpec || cardSpec.kind === "manual") continue;
      out.push({ name: "Card: " + step.text.replace(/^\*\s*/, "").slice(0, 120), declaration: step.check!, run: record(cardCheckId(project, step.text), cardSpec) });
    }
  }
  for (const task of boardTasks(root, ray, project)) {
    if (!task.script) continue;
    out.push({ name: "Card: " + firstLine(task.text), declaration: "the card's saved validator", run: async () => {
      const cwd = agent && existsSync(path.join(agent.checkout, ".git")) ? agent.checkout : projectCodeRepository(root, ray, project) || workspace;
      return withTaskCheck(root, ray, project, task.id, async current => {
        const verdict = await runBoardValidation(current.script!, cwd, agent && cwd === agent.checkout ? agent.id : undefined);
        saveBoardTask(root, ray, applyBoardVerdict(current, verdict));
        return { pass: verdict.exit === 0, output: verdict.output };
      });
    } });
  }
  return out;
}

export async function runRequirements(requirements: Requirement[], parallel = 3): Promise<CheckOutcome[]> {
  const out: CheckOutcome[] = new Array(requirements.length);
  let next = 0;
  const worker = async () => {
    while (next < requirements.length) {
      const i = next++, req = requirements[i]!;
      try { out[i] = { name: req.name, declaration: req.declaration, ...(await req.run()) }; }
      catch (error) { out[i] = { name: req.name, declaration: req.declaration, pass: false, output: "The check could not run: " + (error as Error).message }; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallel, requirements.length) }, worker));
  return out;
}

/** What follows a finished turn. Pure: the tests drive it directly. */
export function decideAfterTurn(prev: TurnCheckState, turnId: string, outcomes: CheckOutcome[]): { state: TurnCheckState; action: "none" | "queue" | "ask" } {
  const failing = outcomes.filter(o => !o.pass).map(o => o.name).sort();
  const signature = failing.join("\n"), automatic = prev.auto.includes(turnId);
  const results = outcomes.map(o => ({ name: o.name, pass: o.pass, line: o.output.trim().split(/\r?\n/).at(-1)?.slice(0, 200) ?? "" }));
  const base = { ...prev, checked: turnId, at: new Date().toISOString(), results };
  if (!failing.length) return { state: { ...base, streak: 0, signature: "", asked: undefined }, action: "none" };
  const streak = !automatic ? 0 : signature === prev.signature ? prev.streak + 1 : 1;
  const state = { ...base, streak, signature };
  if (streak >= LOOP_LIMIT) return { state, action: prev.asked && signature === prev.signature ? "none" : "ask" };
  return { state: { ...state, asked: undefined }, action: "queue" };
}

export function failureMessage(outcomes: CheckOutcome[]) {
  const failed = outcomes.filter(o => !o.pass);
  return [
    `The board ran this project's checks after your last turn: ${failed.length} of ${outcomes.length} failed.`,
    ...failed.map(o => `\n### ${o.name}\n${o.declaration}\n\`\`\`\n${tail(o.output.trim()) || "(no output)"}\n\`\`\``),
    "\nFix what they show and commit. The board runs every check again when this turn ends.",
  ].join("\n");
}

/** Stop a running automatic turn so the owner's message can start at once (the owner always has priority). */
export async function yieldToOwner(root: string, ray: string, id: string) {
  const state = readTurnCheckState(root, ray, id), turn = newestTurn(root, ray, id);
  if (!state || !turn?.pid || turn.answer !== undefined || turn.error || !state.auto.includes(turn.id)) return false;
  if (!alive(turn.pid)) return false;
  await new Promise<void>(resolve => {
    const kill = process.platform === "win32"
      ? spawn("taskkill", ["/PID", String(turn.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" })
      : (process.kill(turn.pid!, "SIGTERM"), undefined);
    if (!kill) return resolve();
    kill.on("exit", () => resolve()); kill.on("error", () => resolve());
  });
  for (let i = 0; i < 40; i++) {
    if (!alive(turn.pid)) return true;
    await new Promise(r => setTimeout(r, 50));
  }
  return true;
}

export function startTurnChecks(root: string, checks: CheckService, intervalMs = 2000) {
  if (!process.versions.bun) return;
  const seen = new Map<string, number>(), running = new Set<string>(), asking = new Set<string>();
  const handle = async (ray: string, id: string, turn: Turn, prev: TurnCheckState) => {
    const chat = getProjectChat(root, ray, id), project = projectChatActiveProject(chat);
    if (!project || chat.paused) { writeState(root, ray, id, { ...prev, checked: turn.id }); return; }
    const requirements = projectRequirements(root, ray, project, checks, { id, checkout: checkoutPath(root, ray, id) });
    const outcomes = await runRequirements(requirements);
    const { state, action } = decideAfterTurn(prev, turn.id, outcomes);
    // A newer turn (the owner's message) began while the checks ran: it has priority, and its own end re-runs them.
    const latest = newestTurn(root, ray, id);
    if (latest && latest.id !== turn.id) { writeState(root, ray, id, state); return; }
    if (action === "queue") {
      const next = randomUUID();
      try {
        queueProjectChat(root, ray, id, { id: next, text: failureMessage(outcomes), source: "task", project });
        state.auto = [...state.auto, next].slice(-20);
      } catch (error) { if ((error as { status?: number }).status !== 409) throw error; }
    }
    if (action === "ask") {
      const failing = outcomes.filter(o => !o.pass).map(o => o.name);
      const decision = ask(path.join(root, ray), "Checks still failing: " + chat.title,
        `The agent took ${LOOP_LIMIT} turns in a row and the same checks still fail: ${failing.join("; ")}. Keep trying, or pause the agent?`,
        [{ key: "keep", label: "Keep trying" }, { key: "pause", label: "Pause the agent" }], true, undefined, undefined, undefined, undefined, project);
      state.asked = decision.id;
    }
    writeState(root, ray, id, state);
  };
  const answer = (ray: string, id: string, state: TurnCheckState) => {
    let reply;
    try { reply = wait(path.join(root, ray), state.asked!); } catch { reply = null; }
    if (!reply) return;
    // "pause" pauses the agent; "keep" clears the streak, and the decision's answer reaches the agent as its next turn.
    if (reply.key === "pause") pauseWatcher(root, ray, id, true);
    writeState(root, ray, id, { ...state, asked: undefined, streak: reply.key === "pause" ? state.streak : 0 });
  };
  const tick = () => {
    for (const ray of projectNames(root)) {
      let ids: string[];
      try { ids = readdirSync(chatsDir(root, ray)).filter(id => CHAT_ID.test(id)); } catch { continue; }
      for (const id of ids) {
        const key = ray + "/" + id;
        if (running.has(key)) continue;
        if (asking.has(key)) {
          const open = readTurnCheckState(root, ray, id);
          if (open?.asked) answer(ray, id, open); else asking.delete(key);
        }
        let mtime: number;
        try { mtime = statSync(path.join(chatsDir(root, ray), id, "turns")).mtimeMs; } catch { continue; }
        if (seen.get(key) === mtime) continue;
        const state = readTurnCheckState(root, ray, id);
        if (state?.asked) asking.add(key);
        const turn = newestTurn(root, ray, id);
        if (!state) {
          // First sight (board start or a new chat): earlier turns are history, not work to check.
          seen.set(key, mtime);
          writeState(root, ray, id, { ...emptyState(), checked: turn?.answer !== undefined || turn?.error ? turn.id : undefined });
          continue;
        }
        if (!turn || turn.id === state.checked) { seen.set(key, mtime); continue; }
        if (turn.answer === undefined) {
          // Still running, or stopped without a reply: a turn that never replied is not checked.
          if (turn.error || (turn.pid && !alive(turn.pid))) { seen.set(key, mtime); writeState(root, ray, id, { ...state, checked: turn.id }); }
          continue;
        }
        let chat;
        try { chat = getProjectChat(root, ray, id); } catch { seen.set(key, mtime); continue; }
        if (!projectChatWatch(chat)) { seen.set(key, mtime); continue; }
        running.add(key);
        void handle(ray, id, turn, state)
          .catch(error => console.error("Turn checks:", ray, id, error))
          .finally(() => { running.delete(key); seen.delete(key); });
      }
    }
  };
  const timer = setInterval(() => { try { tick(); } catch (error) { console.error("Turn checks:", error); } }, intervalMs);
  timer.unref?.();
  return { tick };
}
