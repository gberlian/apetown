import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { projectCodeRepository, projectRepository, type DeliveryProject } from "../delivery-projects.ts";
import type { AgentWatch } from "../agent-watch.ts";
import { parseRpm } from "../rpm.ts";
import { CLAUDE_DEFAULT, CODEX_DEFAULT, readConfig } from "./provider.ts";
import { spawnAsync } from "./tasks.ts";
import { turnDetails, type RuntimeCapture } from "./turn-trace.ts";
import type { TurnRecord } from "./runner.tsx";

export const CHAT_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
type Card = { project: string; result: string; title: string; acceptance?: string };
export type ProjectChat = {
  id: string; title: string; createdAt: string; branch: string; base: string; card?: Card; model?: string;
  projectId?: string; paused?: boolean; started?: boolean; watch?: AgentWatch; harness?: "lean";
};
type Turn = { id: string; at: string; text: string; pid?: number; answer?: string; error?: string; model?: string; endedAt?: string; source?: "task" | "document" | "decision"; project?: string };
export type ChatTrace = Pick<TurnRecord, "provider" | "auth" | "model"> & {
  ms?: number; usage?: TurnRecord["usage"];
  harness?: ProjectChat["harness"];
  toolExecution?: "inside-codex-turn" | "after-runtime-response";
  steps: { index: number; ms?: number; responseText?: string; capture: RuntimeCapture }[];
};
export type ChatEvent =
  | { kind: "start"; id: string; at?: string; name: string; input: unknown; step?: number; title?: string }
  | { kind: "end"; id: string; at?: string; durationMs?: number; output: string; failed: boolean };

export class ChatError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function defaultProjectWatch(project: string): AgentWatch {
  return { role:"", system:"", projects:[project], documents:[], skills:[], board:true, react:true };
}

export function projectChatWatch(chat: ProjectChat) {
  return chat.watch ?? (chat.projectId ? defaultProjectWatch(chat.projectId) : undefined);
}

export function projectChatActiveProject(chat: ProjectChat, requested?: string) {
  const watch = projectChatWatch(chat);
  if (requested && watch?.projects.includes(requested)) return requested;
  return watch?.projects.length === 1 ? watch.projects[0] : chat.projectId;
}

const chatRoot = (root: string, ray: string) => path.join(root, ray, ".board", "harness", "chats");
const directory = (root: string, ray: string, id: string) => path.join(chatRoot(root, ray), id);
export const checkoutPath = (root: string, ray: string, id: string) => path.join(directory(root, ray, id), "checkout");
const turnFile = (dir: string, id: string) => path.join(dir, "turns", id + ".json");
const eventFile = (dir: string, id: string) => path.join(dir, "turns", id + ".jsonl");
const traceFile = (dir: string, id: string) => path.join(dir, "turns", id + ".trace.json");
const memoryFile = (root: string, ray: string, id: string) => path.join(directory(root, ray, id), "working-memory.json");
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

export function projectAgentCheckout(root: string, ray: string, chat: ProjectChat, project: string) {
  return CHAT_ID.test(project) && projectCodeRepository(root, ray, project) && chat.projectId !== project
    ? path.join(directory(root, ray, chat.id), "projects", project) : checkoutPath(root, ray, chat.id);
}

export async function prepareProjectCheckout(root: string, ray: string, chat: ProjectChat, project: string) {
  const repo = CHAT_ID.test(project) ? projectCodeRepository(root, ray, project) : undefined;
  const checkout = projectAgentCheckout(root, ray, chat, project);
  if (!repo) return checkout;
  const head = await git(repo, ["rev-parse", "HEAD"]);
  if (!existsSync(path.join(checkout, ".git"))) {
    mkdirSync(path.dirname(checkout), { recursive: true });
    const branch = chat.projectId === project ? chat.branch : chat.branch + "-" + project;
    await git(repo, ["worktree", "add", "-b", branch, checkout, head]);
  } else if (!(await git(checkout, ["status", "--porcelain"]))) {
    // The chat may already have its own commits. Keep them when it needs to rebase.
    await git(checkout, ["merge", "--ff-only", head]).catch(() => {});
  }
  return checkout;
}

export async function integrateProjectCommit(repo: string, commit: string) {
  if (await git(repo, ["status", "--porcelain"])) throw new ChatError("Commit the edits in the project repository before integrating this task.", 409);
  await git(repo, ["merge", "--ff-only", commit]).catch(() => {
    throw new ChatError("The project changed. Rebase your checkout onto main, verify the result, and rerun the check.", 409);
  });
  if (await git(repo, ["rev-parse", "HEAD"]) !== commit) {
    throw new ChatError("The project has a newer version. Update your checkout and validate again.", 409);
  }
}

/** Git prints long Windows paths (C:/Users/name); a workspace under the temp folder may be named by its 8.3 short form
 * (C:\Users\NAME~1). realpathSync keeps the short form, realpathSync.native expands it. */
export function samePath(a: string, b: string): boolean {
  const norm = (p: string) => { const r = realpathSync.native(p); return process.platform === "win32" ? r.toLowerCase() : r; };
  return norm(a) === norm(b);
}

export async function createProjectChat(root: string, ray: string, body: { title?: unknown; result?: unknown; index?: unknown; model?: string; watch?: AgentWatch }, project?: DeliveryProject) {
  if (!readConfig(root, ray)) throw new ChatError("Connect an AI account for this workspace first.", 409);
  const source = project && projectRepository(root, ray, project.id) || path.join(root, ray);
  let card: Card | undefined;
  if (body.result !== undefined || body.index !== undefined) {
    const rpm = parseRpm(readFileSync(path.join(source, "GOALS.md"), "utf8"), ray);
    const result = rpm.results.find(r => r.id === body.result);
    const step = result?.steps.find(s => s.index === body.index);
    if (!result || !step) throw new ChatError("This card is no longer on the board.", 404);
    card = { project: result.title, result: result.id, title: step.text, acceptance: step.acceptance };
  }
  const title = project?.title ?? (typeof body.title === "string" ? body.title.trim() : card?.title || "");
  if (!title || title.length > 160) throw new ChatError("Enter a chat name of up to 160 characters.");
  const top = await git(source, ["rev-parse", "--show-toplevel"]).catch(() => "");
  if (!top || !samePath(top, source)) {
    throw new ChatError("Agent chats need a Git repository in this workspace.", 409);
  }
  const base = await git(source, ["rev-parse", "--verify", "HEAD"]).catch(() => {
    throw new ChatError("Make the first Git commit in this workspace before starting an agent chat.", 409);
  });
  const id = project && CHAT_ID.test(project.id) ? project.id : randomUUID(), branch = "apetown-chat/" + id;
  const dir = directory(root, ray, id), checkout = checkoutPath(root, ray, id);
  mkdirSync(path.join(dir, "turns"), { recursive: true });
  try {
    try { writeFileSync(path.join(chatRoot(root, ray), ".gitignore"), "*\n", { flag: "wx" }); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
    await git(source, ["worktree", "add", "-b", branch, checkout, base]);
    const chat: ProjectChat = { id, title, createdAt: new Date().toISOString(), branch, base, card, model: body.model, projectId: project?.id, watch: body.watch };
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

export function setProjectChatHarness(root: string, ray: string, id: string, lean: boolean) {
  const chat = getProjectChat(root, ray, id);
  if (!projectChatWatch(chat)) throw new ChatError("Lean harness is available on project and watching chats.");
  const dir = directory(root, ray, id);
  if (getTurns(dir).some(busy)) throw new ChatError("Wait for the current reply before changing the harness.", 409);
  chat.harness = lean ? "lean" : undefined;
  save(path.join(dir, "chat.json"), chat);
  return { harness:chat.harness ?? "standard" };
}

export function readChatMemory(root: string, ray: string, id: string) {
  return read<{ text: string }>(memoryFile(root, ray, id))?.text ?? "";
}

export function writeChatMemory(root: string, ray: string, id: string, value: unknown) {
  if (typeof value !== "string" || value.length > 12000 || value.includes("\0")) throw new ChatError("Write up to 12,000 characters of memory.");
  const text = value.trim();
  save(memoryFile(root, ray, id), { text });
  return text;
}

const enabling = new Map<string, Promise<ProjectChat>>();
export function enableDeliveryAgent(root: string, ray: string, project: DeliveryProject, attach = false) {
  const dir = directory(root, ray, project.id);
  const pending = enabling.get(dir);
  if (pending) return pending;
  const enable = (async () => {
    const prior = CHAT_ID.test(project.id) ? undefined : listProjectChats(root, ray).find(chat => chat.projectId === project.id);
    const existing = prior ? getProjectChat(root, ray, prior.id) : read<ProjectChat>(path.join(dir, "chat.json"));
    const watch = defaultProjectWatch(project.id);
    const chat = existing ?? await createProjectChat(root, ray, attach ? { watch } : {}, project);
    if (chat.projectId !== project.id) throw new ChatError("This chat belongs to another project.", 409);
    const file = path.join(directory(root, ray, chat.id), "chat.json");
    if (attach && !chat.watch) {
      chat.watch = watch;
      save(file, chat);
    }
    if (chat.paused && !attach) {
      chat.paused = false;
      save(file, chat);
    }
    if (!attach && !chat.started) {
      queueProjectChat(root, ray, chat.id, { id:chat.id, text: "Start working on the project expectations." });
      chat.started = true;
      save(file, chat);
    }
    return chat;
  })();
  enabling.set(dir, enable);
  void enable.finally(() => enabling.delete(dir)).catch(() => {});
  return enable;
}

export function pauseDeliveryAgent(root: string, ray: string, id: string) {
  const chat = getProjectChat(root, ray, id);
  if (!chat.projectId) throw new ChatError("This chat has no project agent.", 404);
  const dir = directory(root, ray, id);
  if (getTurns(dir).some(busy)) throw new ChatError("Wait for the current reply before pausing the agent.", 409);
  chat.paused = true;
  save(path.join(dir, "chat.json"), chat);
  return chat;
}

export function resetDeliveryChat(root: string, ray: string, id: string) {
  const chat = getProjectChat(root, ray, id);
  if (!chat.projectId && !chat.watch) throw new ChatError("This chat has no project agent.", 404);
  const dir = directory(root, ray, id);
  if (getTurns(dir).some(busy)) throw new ChatError("Wait for the current reply before resetting the chat.", 409);
  const turns = path.join(dir, "turns");
  if (entries(turns).length) renameSync(turns, path.join(dir, "history-" + randomUUID()));
  mkdirSync(turns, { recursive: true });
  rmSync(memoryFile(root, ray, id), { force:true });
  return { ok: true };
}
export function pauseWatcher(root: string, ray: string, id: string, paused: boolean) {
  const chat = getProjectChat(root, ray, id);
  if (!projectChatWatch(chat)) throw new ChatError("This chat has no watch settings.", 404);
  chat.paused = paused;
  save(path.join(directory(root, ray, id), "chat.json"), chat);
  return chat;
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
    const watch = projectChatWatch(chat);
    return [{ id, title: chat.title, card: chat.card, projectId: chat.projectId, watching: !!watch,
      watchedProjects: watch?.react ? watch.projects : [], paused: chat.paused, busy: busy(last),
      running: !!last?.pid && busy(last), createdAt: chat.createdAt, updatedAt: last?.at ?? chat.createdAt }];
  }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function taskReaction(root: string, ray: string, agent: string, eventId: string) {
  if (!CHAT_ID.test(eventId)) return;
  const turn = readTurn(directory(root, ray, agent), eventId);
  if (turn?.source !== "task") return;
  return turn.error ? "Interrupted" : busy(turn) ? "Working" : "Replied";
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
    ...chat, watch:projectChatWatch(chat), provider:readConfig(root, ray)?.provider, checkout, head, busy:busy(turns.at(-1)),
    turns: turns.slice(-50).map(({ id, at, endedAt, text, answer, error, source }) => ({ id, at, endedAt, text, answer, error, source, events: readEvents(dir, id) })),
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
  const { projectChatPrompt, projectChatRequest } = await import("./project-chat-prompt.ts");
  const { extract } = await import("jsx-ai");
  const project = projectChatActiveProject(chat);
  const checkout = project ? projectAgentCheckout(root, ray, chat, project) : checkoutPath(root, ray, id);
  const { system, toolList, tools } = projectChatPrompt(ray, chat, checkout, cfg, root, project);
  const turns = getTurns(directory(root, ray, id));
  const history = turnHistory(turns);
  const memory = chat.harness === "lean" ? readChatMemory(root, ray, id) : "";
  const raw = { model:cfg.model, ...extract(projectChatRequest(system, tools, history, memory)) };
  return { model:cfg.model, harness:chat.harness, system, toolList, history, memory, raw, busy:busy(turns.at(-1)) };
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
      ms: end?.durationMs ?? (e.at && end?.at ? Date.parse(end.at) - Date.parse(e.at) : undefined) });
    steps.set(index, step);
  }
  const recorded = [...steps.values()].sort((a, b) => a.index - b.index);
  const details = turnDetails({ at: turn.at, model: trace?.model ?? turn.model ?? "", provider: trace?.provider ?? "", auth: trace?.auth,
    ms: trace?.ms, usage: trace?.usage, message: turn.text, answer: turn.answer ?? "", error: turn.error,
    steps: recorded.map(step => ({ ...step, ms: step.ms ?? 0 })) }, recorded.map(step => step.capture));
  return { ...details, harness:trace?.harness, toolExecution:trace?.toolExecution, busy:busy(turn) };
}

/** scripts/verify-chat.ts sends a probe through the real page ("verify-chat probe <time> <6 hex>"). It travels the
 * whole send path but is recorded in the workspace's probes.jsonl instead, so it never creates an agent or starts a
 * turn (each probe cost a turn). Returns true when the text was a probe. */
export function recordProbe(root: string, ray: string, text: unknown): boolean {
  if (typeof text !== "string" || !/^verify-chat probe \S+ [0-9a-f]{6}$/.test(text.trim())) return false;
  const dir = path.join(root, ray, ".board", "harness");
  mkdirSync(dir, { recursive: true });
  appendFileSync(path.join(dir, "probes.jsonl"), JSON.stringify({ at: new Date().toISOString(), text: text.trim() }) + "\n");
  return true;
}

export function queueProjectChat(root: string, ray: string, id: string, input: { id?: unknown; text?: unknown; source?: Turn["source"]; project?: string }) {
  if (!input.source && recordProbe(root, ray, input.text)) return { id: typeof input.id === "string" ? input.id : "probe", probe: true };
  const chat = getProjectChat(root, ray, id);
  if (chat.paused && (!projectChatWatch(chat) || input.source)) throw new ChatError("Resume the agent before delivering this message.", 409);
  const cfg = chatConfig(root, ray, chat);
  if (typeof input.id !== "string" || !CHAT_ID.test(input.id)) throw new ChatError("Invalid message ID.");
  const text = typeof input.text === "string" ? input.text.trim() : "";
  if (!text || text.length > 16_000) throw new ChatError("Enter a message of up to 16,000 characters.");
  const dir = directory(root, ray, id);
  const existing = read<Turn>(turnFile(dir, input.id));
  if (existing?.text === text) return { id: existing.id };
  if (existing) throw new ChatError("This message ID belongs to another message.", 409);
  if (getTurns(dir).some(busy)) throw new ChatError("This chat is still working. You can send a message in another chat.", 409);
  const at = new Date().toISOString(), turn: Turn = { id: input.id, text, at, model: cfg.model, source: input.source, project: input.project };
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
  reply: (input: { history: ReturnType<typeof turnHistory>; model?: string; project?: string; record: (event: ChatEvent) => void; recordTrace: (trace: ChatTrace) => void }) => Promise<string>,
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
    const answer = await reply({ history, model: turn.model, project: turn.project,
      record: event => appendFileSync(eventFile(dir, turnId), JSON.stringify(event) + "\n"),
      recordTrace: trace => save(traceFile(dir, turnId), trace) });
    save(file, { ...turn, answer, endedAt: new Date().toISOString() });
  } catch (error) {
    save(file, { ...turn, error: (error as Error).message || "The chat ended before it replied.", endedAt: new Date().toISOString() });
  }
}
