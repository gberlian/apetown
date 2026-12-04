import { randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseRpm } from "../rpm.ts";
import { CLAUDE_DEFAULT, CODEX_DEFAULT, readConfig } from "./provider.ts";
import { spawnAsync } from "./tasks.ts";
import { turnDetails, type RuntimeCapture } from "./turn-trace.ts";
import type { TurnRecord } from "./runner.tsx";

export const CHAT_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
type Card = { project: string; result: string; title: string; acceptance?: string };
export type ProjectChat = { id: string; title: string; createdAt: string; branch: string; base: string; card?: Card; model?: string };
type Turn = { id: string; at: string; text: string; pid?: number; answer?: string; error?: string; model?: string; endedAt?: string };
export type ChatTrace = Pick<TurnRecord, "provider" | "auth" | "model"> & {
  ms?: number; usage?: TurnRecord["usage"];
  steps: { index: number; ms?: number; responseText?: string; capture: RuntimeCapture }[];
};
export type ChatEvent =
  | { kind: "start"; id: string; at?: string; name: string; input: unknown; step?: number; title?: string }
  | { kind: "end"; id: string; at?: string; output: string; failed: boolean };

export class ChatError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const chatRoot = (root: string, ray: string) => path.join(root, ray, ".board", "harness", "chats");
const directory = (root: string, ray: string, id: string) => path.join(chatRoot(root, ray), id);
export const checkoutPath = (root: string, ray: string, id: string) => path.join(directory(root, ray, id), "checkout");
const turnFile = (dir: string, id: string) => path.join(dir, "turns", id + ".json");
const eventFile = (dir: string, id: string) => path.join(dir, "turns", id + ".jsonl");
const traceFile = (dir: string, id: string) => path.join(dir, "turns", id + ".trace.json");
function read<T>(file: string): T | undefined {
  try { return JSON.parse(readFileSync(file, "utf8")); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
}
function save(file: string, data: unknown) {
  const temp = file + "." + randomUUID() + ".tmp";
  try { writeFileSync(temp, JSON.stringify(data), { flag: "wx", mode: 0o600 }); renameSync(temp, file); }
  finally { rmSync(temp, { force: true }); }
}
function entries(dir: string): string[] {
  try { return readdirSync(dir); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return []; throw error; }
}
async function git(dir: string, args: string[]) {
  const r = await spawnAsync("git", args, { cwd: dir, timeout: 30_000, max: 3000 });
  if (r.status !== 0) throw new ChatError(r.error?.message || r.stderr.trim() || "Git command failed", 409);
  return r.stdout.trim();
}

export async function createProjectChat(root: string, ray: string, body: { title?: unknown; result?: unknown; index?: unknown; model?: string }) {
  if (!readConfig(root, ray)) throw new ChatError("Connect an AI account for this workspace first.", 409);
  const source = path.join(root, ray);
  let card: Card | undefined;
  if (body.result !== undefined || body.index !== undefined) {
    const rpm = parseRpm(readFileSync(path.join(source, "GOALS.md"), "utf8"), ray);
    const result = rpm.results.find(r => r.id === body.result);
    const step = result?.steps.find(s => s.index === body.index);
    if (!result || !step) throw new ChatError("This card is no longer on the board.", 404);
    card = { project: result.title, result: result.id, title: step.text, acceptance: step.acceptance };
  }
  const title = typeof body.title === "string" ? body.title.trim() : card?.title || "";
  if (!title || title.length > 160) throw new ChatError("Enter a chat name of up to 160 characters.");
  const top = await git(source, ["rev-parse", "--show-toplevel"]).catch(() => "");
  if (!top || realpathSync(top) !== realpathSync(source)) {
    throw new ChatError("Parallel chats need a Git repository in this workspace.", 409);
  }
  const base = await git(source, ["rev-parse", "--verify", "HEAD"]).catch(() => {
    throw new ChatError("Make the first Git commit in this workspace before starting a parallel chat.", 409);
  });
  const id = randomUUID(), branch = "apetown-chat/" + id;
  const dir = directory(root, ray, id), checkout = checkoutPath(root, ray, id);
  mkdirSync(path.join(dir, "turns"), { recursive: true });
  try {
    try { writeFileSync(path.join(chatRoot(root, ray), ".gitignore"), "*\n", { flag: "wx" }); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
    await git(source, ["worktree", "add", "-b", branch, checkout, base]);
    const chat: ProjectChat = { id, title, createdAt: new Date().toISOString(), branch, base, card, model: body.model };
    save(path.join(dir, "chat.json"), chat);
    return chat;
  } catch (error) {
    await git(source, ["worktree", "remove", "--force", checkout]).catch(() => {});
    await git(source, ["branch", "-D", branch]).catch(() => {});
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
}

export function getProjectChat(root: string, ray: string, id: string): ProjectChat {
  const chat = CHAT_ID.test(id) && read<ProjectChat>(path.join(directory(root, ray, id), "chat.json"));
  if (!chat) throw new ChatError("Chat not found.", 404);
  return chat;
}
export function updateProjectChatModel(root: string, ray: string, id: string, model: string) {
  const chat = { ...getProjectChat(root, ray, id), model };
  save(path.join(directory(root, ray, id), "chat.json"), chat);
  return { model };
}
function chatConfig(root: string, ray: string, chat: ProjectChat) {
  const cfg = readConfig(root, ray);
  if (!cfg) throw new ChatError("Connect an AI account for this workspace first.", 409);
  const model = chat.model && chat.model !== "default" ? chat.model
    : cfg.model || (cfg.provider === "codex" ? CODEX_DEFAULT : CLAUDE_DEFAULT);
  return { ...cfg, model };
}

function isAlive(pid: number) {
  try { process.kill(pid, 0); return true; }
  catch (error) { return (error as NodeJS.ErrnoException).code === "EPERM"; }
}
function readTurn(dir: string, id: string): Turn | undefined {
  const turn = read<Turn>(turnFile(dir, id));
  if (!turn || turn.answer !== undefined || turn.error) return turn;
  // The parent records the child PID immediately after spawning. A queued entry can also survive a board crash.
  if (turn.pid ? !isAlive(turn.pid) : Date.now() - Date.parse(turn.at) > 5000) {
    return { ...turn, error: "This run stopped before it replied. You can send another message to continue." };
  }
  return turn;
}
function getTurns(dir: string) {
  return entries(path.join(dir, "turns"))
    .filter(file => file.endsWith(".json") && CHAT_ID.test(file.slice(0, -5)))
    .flatMap(file => readTurn(dir, file.slice(0, -5)) ?? [])
    .sort((a, b) => a.at.localeCompare(b.at));
}
const busy = (turn: Turn | undefined) => !!turn && turn.answer === undefined && !turn.error;
export function listProjectChats(root: string, ray: string) {
  return entries(chatRoot(root, ray)).filter(id => CHAT_ID.test(id)).flatMap(id => {
    const dir = directory(root, ray, id);
    const chat = read<ProjectChat>(path.join(dir, "chat.json"));
    if (!chat) return [];
    const last = getTurns(dir).at(-1);
    return [{ id, title: chat.title, card: chat.card, busy: busy(last), running: !!last?.pid && busy(last), updatedAt: last?.at ?? chat.createdAt }];
  }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
function readEvents(dir: string, id: string): ChatEvent[] {
  try {
    return readFileSync(eventFile(dir, id), "utf8").split("\n").flatMap(line => {
      try { return [JSON.parse(line)]; } catch { return []; }
    });
  } catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return []; throw error; }
}
export async function projectChatView(root: string, ray: string, id: string) {
  const chat = getProjectChat(root, ray, id);
  const dir = directory(root, ray, id), checkout = checkoutPath(root, ray, id);
  const turns = getTurns(dir);
  const head = await git(checkout, ["rev-parse", "--verify", "HEAD"]).catch(() => null);
  return {
    ...chat, checkout, head, busy: busy(turns.at(-1)),
    turns: turns.slice(-50).map(({ id, at, endedAt, text, answer, error }) => ({ id, at, endedAt, text, answer, error, events: readEvents(dir, id) })),
  };
}

function turnHistory(turns: Turn[]) {
  return turns.flatMap(t => [
    { role: "user" as const, content: t.text },
    ...(t.answer ? [{ role: "assistant" as const, content: t.answer }] : []),
  ]);
}

export async function projectChatContext(root: string, ray: string, id: string) {
  const chat = getProjectChat(root, ray, id);
  const cfg = chatConfig(root, ray, chat);
  const { projectChatPrompt } = await import("./project-chat-prompt.ts");
  const { system, toolList } = projectChatPrompt(ray, chat, checkoutPath(root, ray, id), cfg);
  const turns = getTurns(directory(root, ray, id));
  return { model: cfg.model, system, toolList, history: turnHistory(turns), busy: busy(turns.at(-1)) };
}

export function projectChatTurnDetails(root: string, ray: string, id: string, turnId: string) {
  getProjectChat(root, ray, id);
  const dir = directory(root, ray, id);
  const turn = CHAT_ID.test(turnId) && readTurn(dir, turnId);
  if (!turn) throw new ChatError("Turn not found.", 404);
  const trace = read<ChatTrace>(traceFile(dir, turnId));
  const events = readEvents(dir, turnId);
  const ends = new Map(events.filter(e => e.kind === "end").map(e => [e.id, e]));
  const steps = new Map((trace?.steps ?? []).map(step => [step.index, { ...step, tools: [] as TurnRecord["steps"][number]["tools"] }]));
  for (const e of events) {
    if (e.kind !== "start") continue;
    const index = e.step ?? 0;
    const step = steps.get(index) ?? { index, capture: {}, tools: [] };
    const end = ends.get(e.id);
    step.tools.push({ name: e.name, title: e.title, args: typeof e.input === "string" ? e.input : JSON.stringify(e.input, null, 2),
      out: end?.output, error: end?.failed,
      startedMs: e.at ? Date.parse(e.at) - Date.parse(turn.at) : undefined,
      ms: e.at && end?.at ? Date.parse(end.at) - Date.parse(e.at) : undefined });
    steps.set(index, step);
  }
  const recorded = [...steps.values()].sort((a, b) => a.index - b.index);
  const details = turnDetails({ at: turn.at, model: trace?.model ?? turn.model ?? "", provider: trace?.provider ?? "", auth: trace?.auth,
    ms: trace?.ms, usage: trace?.usage, message: turn.text, answer: turn.answer ?? "", error: turn.error,
    steps: recorded.map(step => ({ ...step, ms: step.ms ?? 0 })) }, recorded.map(step => step.capture));
  return { ...details, busy: busy(turn) };
}

export function queueProjectChat(root: string, ray: string, id: string, input: { id?: unknown; text?: unknown }) {
  const chat = getProjectChat(root, ray, id);
  const cfg = chatConfig(root, ray, chat);
  if (typeof input.id !== "string" || !CHAT_ID.test(input.id)) throw new ChatError("Invalid message ID.");
  const text = typeof input.text === "string" ? input.text.trim() : "";
  if (!text || text.length > 16_000) throw new ChatError("Enter a message of up to 16,000 characters.");
  const dir = directory(root, ray, id);
  const existing = read<Turn>(turnFile(dir, input.id));
  if (existing?.text === text) return { id: existing.id };
  if (existing) throw new ChatError("This message ID belongs to another message.", 409);
  if (getTurns(dir).some(busy)) throw new ChatError("This chat is still working. You can send a message in another chat.", 409);
  const at = new Date().toISOString(), turn: Turn = { id: input.id, text, at, model: cfg.model };
  const file = turnFile(dir, turn.id);
  save(file, turn);
  try {
    const child = Bun.spawn([process.execPath, fileURLToPath(new URL("./project-chat-agent.tsx", import.meta.url)), root, ray, id, turn.id], {
      cwd: checkoutPath(root, ray, id), stdin: "ignore", stdout: "ignore", stderr: "inherit",
    });
    save(file, { ...turn, pid: child.pid });
    child.unref();
  } catch (error) {
    save(file, { ...turn, error: "Could not start the chat. " + (error as Error).message });
  }
  return { id: turn.id };
}

export async function runProjectChatTurn(
  root: string, ray: string, id: string, turnId: string,
  reply: (input: { history: ReturnType<typeof turnHistory>; model?: string; record: (event: ChatEvent) => void; recordTrace: (trace: ChatTrace) => void }) => Promise<string>,
) {
  const dir = directory(root, ray, id), file = turnFile(dir, turnId);
  let turn = read<Turn>(file);
  // Do not finish a very fast turn before the board has saved the running process information.
  for (let i = 0; turn && !turn.pid && !turn.error && i < 50; i++) {
    await Bun.sleep(20);
    turn = read<Turn>(file);
  }
  if (turn?.pid !== process.pid || !busy(turn)) return;
  const history = turnHistory(getTurns(dir));
  try {
    const answer = await reply({ history, model: turn.model,
      record: event => appendFileSync(eventFile(dir, turnId), JSON.stringify(event) + "\n"),
      recordTrace: trace => save(traceFile(dir, turnId), trace) });
    save(file, { ...turn, answer, endedAt: new Date().toISOString() });
  } catch (error) {
    save(file, { ...turn, error: (error as Error).message || "The chat ended before it replied.", endedAt: new Date().toISOString() });
  }
}
