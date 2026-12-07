import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DELIVERY_ID, DeliveryError, deliveryProjectFolder, deliveryStore, getBoardProject, projectCodeRepository } from "./delivery-projects.ts";
import { atomicWrite, spawnAsync } from "./harness/tasks.ts";
import { laneTitle, taskLane } from "./card-lane.ts";

export type TaskVerdict = { at: string; exit: number; output: string; agent?: string; commit?: string; ms?: number };
export type BoardTask = {
  id: string; project: string; text: string; at: string;
  script?: string; reason?: string; verdict?: TaskVerdict; error?: string;
  /** Detail the owner added when the check writer asked for it; the writer reads it with the task's words. */
  details?: string;
  /** The check writer's one-line question when it could not guess what to measure. */
  question?: string;
  /** Every run of the check, newest last (time, exit code, duration, output). */
  runs?: TaskRun[];
  requirementCommit?: string;
  /** The GOALS.md check line this card's script came from (plan-cards.ts); the script follows that line while unchanged. */
  planCheck?: string;
  /** When the owner archived the card: kept, but out of the lanes, the check queue and the agent's board. */
  archived?: string;
  failures: { id: string; at: string; output: string }[];
};
export type TaskRun = { at: string; exit: number; ms?: number; output: string };
/** Runs kept per task. */
export const TASK_RUNS = 15;
const withRun = (task: BoardTask, verdict: TaskVerdict): TaskRun[] =>
  [...(task.runs ?? []), { at: verdict.at, exit: verdict.exit, ...(verdict.ms == null ? {} : { ms: verdict.ms }), output: verdict.output }].slice(-TASK_RUNS);

const dirFor = (root: string, ray: string, project: string) => path.join(deliveryProjectFolder(root, ray, project), "tasks");
const fileFor = (root: string, ray: string, project: string, id: string) => path.join(dirFor(root, ray, project), id + ".json");
function read<T>(file: string): T | undefined {
  try { return JSON.parse(readFileSync(file, "utf8")); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
}
export function boardTask(root: string, ray: string, project: string, id: string): BoardTask {
  getBoardProject(root, ray, project);
  const task = DELIVERY_ID.test(id) && read<BoardTask>(fileFor(root, ray, project, id));
  if (!task) throw new DeliveryError("Task not found.", 404);
  return task;
}
/** The project's tasks, oldest first; archived ones only when asked for (the board's Archived filter). */
export function boardTasks(root: string, ray: string, project: string, archived = false) {
  const dir = dirFor(root, ray, project);
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter(file => file.endsWith(".json") && DELIVERY_ID.test(file.slice(0, -5)))
    .flatMap(file => read<BoardTask>(path.join(dir, file)) ?? [])
    .filter(task => archived || !task.archived)
    .sort((a, b) => a.at.localeCompare(b.at));
}

/** Delete a card (owner 7 Dec): the task file holds its check and its run history, so both go with it. A check that is
 * running right now refuses the delete. */
export async function deleteBoardTask(root: string, ray: string, project: string, id: string) {
  return withTaskCheck(root, ray, project, id, async task => {
    rmSync(fileFor(root, ray, project, id), { force: true });
    return { id: task.id, deleted: true };
  });
}

/** Archive or restore a card (owner 7 Dec): the card and its check stay; it only leaves the lanes. */
export async function archiveBoardTask(root: string, ray: string, project: string, id: string, archived: boolean) {
  return withTaskCheck(root, ray, project, id, async task => {
    const next: BoardTask = { ...task, archived: archived ? new Date().toISOString() : undefined };
    atomicWrite(fileFor(root, ray, project, id), JSON.stringify(next));
    return next;
  });
}

/** A card named by its ID or by the start of its text (the agent's board_card tool); archived ones included. */
export function findBoardTask(root: string, ray: string, project: string, card: string) {
  const key = card.trim();
  if (!key) throw new DeliveryError("Name the card by its ID or the start of its text.");
  const tasks = boardTasks(root, ray, project, true);
  const byId = tasks.find(task => task.id === key);
  if (byId) return byId;
  const found = tasks.filter(task => task.text.startsWith(key));
  if (found.length !== 1) throw new DeliveryError(found.length ? "Several cards start with these words; give more of the text." : "No card starts with these words.", found.length ? 409 : 404);
  return found[0]!;
}
export function addBoardTask(root: string, ray: string, project: string, body: Record<string, unknown>) {
  getBoardProject(root, ray, project);
  const { id } = body, text = taskText(body.text);
  if (typeof id !== "string" || !DELIVERY_ID.test(id)) throw new DeliveryError("Invalid task ID.");
  const file = fileFor(root, ray, project, id), existing = read<BoardTask>(file);
  if (existing?.text === text) return existing;
  if (existing) throw new DeliveryError("This task ID already exists.", 409);
  const task: BoardTask = { id, project, text, at: new Date().toISOString(), failures: [] };
  mkdirSync(path.dirname(file), { recursive: true });
  try { writeFileSync(path.join(deliveryStore(path.join(root, ray)), ".gitignore"), "*\n", { flag: "wx" }); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
  atomicWrite(file, JSON.stringify(task));
  return task;
}

function taskText(value: unknown) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text || text.length > 4000 || text.includes("\0")) throw new DeliveryError("Enter a task of up to 4,000 characters.");
  return text;
}

/** A task's title is edited in place (owner 7 Dec). New words mean a new requirement: the check written for the old
 * words and its verdict go, and the board writes and runs a check for the new ones. Earlier failures stay. */
export function reviseInboxTask(task: BoardTask, value: unknown): BoardTask {
  const text = taskText(value);
  if (text === task.text) return task;
  return { ...task, text, error: undefined, question: undefined, script: undefined, reason: undefined, verdict: undefined };
}

/** The owner's answer to the check writer's question: appended to the task's details, and the check is written again. */
export function addTaskDetail(task: BoardTask, value: unknown): BoardTask {
  const detail = typeof value === "string" ? value.trim() : "";
  if (!detail || detail.length > 2000 || detail.includes("\0")) throw new DeliveryError("Enter a detail of up to 2,000 characters.");
  const details = [task.details, detail].filter(Boolean).join("\n");
  if (details.length > 8000) throw new DeliveryError("This task has too much detail; edit its title instead.");
  return { ...task, details, error: undefined, question: undefined, script: undefined, reason: undefined };
}

export function taskColumn(task: BoardTask) {
  return laneTitle(taskLane(task));
}

function alive(pid: number) {
  try { process.kill(pid, 0); return true; }
  catch (error) { return (error as NodeJS.ErrnoException).code === "EPERM"; }
}
export function isBoardTaskChecking(root: string, ray: string, project: string, id: string) {
  try {
    const pid = Number(readFileSync(fileFor(root, ray, project, id) + ".lock", "utf8"));
    return Number.isInteger(pid) && pid > 0 && alive(pid);
  } catch { return false; }
}
export async function withTaskCheck<T>(root: string, ray: string, project: string, id: string, action: (task: BoardTask) => Promise<T>) {
  const task = boardTask(root, ray, project, id);
  const file = fileFor(root, ray, project, id), lock = file + ".lock";
  // The exclusive file covers checks started by different chat processes.
  const take = () => writeFileSync(lock, String(process.pid), { flag: "wx" });
  try { take(); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    let owner = 0;
    try { owner = Number(readFileSync(lock, "utf8")); }
    catch (readError) { if ((readError as NodeJS.ErrnoException).code !== "ENOENT") throw readError; }
    if (owner && alive(owner)) throw new DeliveryError("This task's check is already running.", 409);
    rmSync(lock, { force: true });
    take();
  }
  try { return await action(read<BoardTask>(file) ?? task); }
  finally { rmSync(lock, { force: true }); }
}

export function saveBoardTask(root: string, ray: string, task: BoardTask) {
  const repo = task.verdict?.exit === 1 && !task.requirementCommit ? projectCodeRepository(root, ray, task.project) : undefined;
  const next = repo ? { ...task, requirementCommit: commitRequirement(repo, task) } : task;
  atomicWrite(fileFor(root, ray, task.project, task.id), JSON.stringify(next));
  return next;
}

function commitRequirement(repo: string, task: BoardTask) {
  const relative = ".apetown/requirements/" + task.id + ".md";
  const file = path.join(repo, relative);
  const command = (...args: string[]) => {
    const result = spawnSync("git", args, { cwd:repo, encoding:"utf8", timeout:5000 });
    if (result.status !== 0) throw new DeliveryError(result.stderr?.trim() || "Could not commit the requirement.", 409);
    return result.stdout.trim();
  };
  for (const dir of [".apetown", ".apetown/requirements"]) {
    const folder = path.join(repo, dir);
    mkdirSync(folder, { recursive:true });
    if (realpathSync(folder) !== path.join(realpathSync(repo), dir)) throw new DeliveryError("The requirements folder must be inside this repository.");
  }
  const content = "# Requirement\n\n" + task.text + "\n";
  const previous = command("log", "-1", "--format=%H", "--", relative);
  if (previous && command("show", previous + ":" + relative) === content.trim()) return previous;
  atomicWrite(file, content);
  command("add", "-f", "--", relative);
  command("-c", "user.name=Apetown", "-c", "user.email=apetown@localhost", "commit", "--only", "-m", "Record requirement", "--", relative);
  return command("rev-parse", "HEAD");
}

export async function runBoardValidation(script: string, cwd: string, agent?: string): Promise<TaskVerdict> {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(JSX_AI_|.*(?:_API_KEY|_TOKEN|_SECRET)$)/i.test(key)));
  const started = Date.now();
  const result = await spawnAsync(process.execPath, ["--eval", script], { cwd, timeout: 40_000, env, max: 12_000 });
  const ms = Date.now() - started;
  const output = (result.stdout + result.stderr + (result.error?.message ?? "")).trim().slice(-8000);
  // Code 2 represents a broken or unavailable check. The board leaves its last real verdict in place.
  const expected = result.status === 0 ? /^PASS:/m : /^FAIL:/m;
  const exit = result.error || !expected.test(output) ? 2 : result.status ?? 2;
  if (exit === 0 && agent) {
    const status = await spawnAsync("git", ["status", "--porcelain"], { cwd, timeout: 4000, max: 2000 });
    if (status.status !== 0 || status.stdout.trim()) {
      return { at: new Date().toISOString(), exit: 2, output: "The check passed. Commit the verified checkout changes and rerun it.", agent, ms };
    }
  }
  const git = exit === 0
    ? await spawnAsync("git", ["rev-parse", "HEAD"], { cwd, timeout: 4000, max: 1000 })
    : undefined;
  return { at: new Date().toISOString(), exit, output, agent, ms, commit: git?.status === 0 ? git.stdout.trim() : undefined };
}

export function applyBoardVerdict(task: BoardTask, verdict: TaskVerdict): BoardTask {
  // A failing run from another checkout (another agent, or the board's own run) cannot revoke a verified commit.
  if (task.verdict?.exit === 0 && verdict.agent !== task.verdict.agent && verdict.exit !== 0) return task;
  const runs = withRun(task, verdict);
  if (![0, 1].includes(verdict.exit)) {
    return { ...task, runs, error: verdict.output || "Validation did not report a verdict. Retry the check." };
  }
  const failures = verdict.exit === 1 && task.verdict?.exit !== 1
    ? [...task.failures, { id: randomUUID(), at: verdict.at, output: verdict.output }]
    : task.failures;
  return { ...task, verdict, failures, runs, error: undefined, question: undefined };
}
