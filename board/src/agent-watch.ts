import { createHash, randomUUID } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { boardProjects, DeliveryError, listArtifacts } from "./delivery-projects.ts";
import { DecisionService, type InboxItem } from "./decisions.ts";
import { boardTasks } from "./board-tasks.ts";
import { docsList } from "./docs-list.ts";
import { safeUnder } from "./docs-page.ts";
import { deliverySkills, enabledSkills, skillRead } from "./harness/skills.ts";
import { atomicWrite } from "./harness/tasks.ts";
import { checkoutPath, getProjectChat, listProjectChats, projectChatWatch, queueProjectChat, type ProjectChat } from "./harness/project-chats.ts";
import { projectNames } from "./projects.ts";
import { parseRpm } from "./rpm.ts";
import { ChangeGate, children, fingerprint, taskFolders } from "./change-gate.ts";

export type AgentWatch = {
  role: string; system: string; projects: string[]; documents: string[]; skills: string[];
  board: boolean; react: boolean;
};
type WatchEvent = { id: string; text: string; source: "task" | "document" | "decision"; project?: string };
type State = { seen: string[]; documents: Record<string, string>; pending: WatchEvent[] };

export function agentChoices(root: string, ray: string) {
  return {
    projects: boardProjects(root, ray).map(({ id, title }) => ({ id, title })),
    documents: docsList(root, ray).filter(doc => /\.md$/i.test(doc.path)).map(({ path, title }) => ({ id: path.slice(ray.length + 1), title })),
    skills: enabledSkills(path.join(root, ray)).map(skill => ({ id: skill.name, title: skill.name })),
  };
}
function selection(value: unknown, known: { id: string }[]) {
  const allowed = new Set(known.map(item => item.id));
  if (!Array.isArray(value) || value.length > 32 || value.some(id => typeof id !== "string" || !allowed.has(id))) {
    throw new DeliveryError("Choose items from this workspace.");
  }
  return [...new Set(value as string[])];
}
export function validateAgentWatch(root: string, ray: string, raw: unknown): AgentWatch {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new DeliveryError("Choose an agent's context.");
  const input = raw as Record<string, unknown>, choices = agentChoices(root, ray);
  const role = typeof input.role === "string" ? input.role.trim() : "";
  const system = typeof input.system === "string" ? input.system.trim() : "";
  if (role.length > 160 || system.length > 8000) throw new DeliveryError("The role or system prompt is too long.");
  return {
    role, system, projects: selection(input.projects, choices.projects), documents: selection(input.documents, choices.documents),
    skills: selection(input.skills, choices.skills), board: input.board === true, react: input.react === true,
  };
}
function documentPath(root: string, ray: string, name: string) {
  return safeUnder(path.join(root, ray), name);
}
export function readWatchedDocument(root: string, ray: string, name: string, offset = 0) {
  const file = documentPath(root, ray, name);
  if (!file || statSync(file).size > 2 * 1024 * 1024) return "This document is unavailable.";
  const text = readFileSync(file, "utf8"), slice = text.slice(offset, offset + 8000);
  return slice + (offset + slice.length < text.length ? "\n[More at offset " + (offset + slice.length) + "]" : "");
}
function revision(root: string, ray: string, name: string) {
  const file = documentPath(root, ray, name);
  if (!file) return "missing";
  try { const st = statSync(file); return st.mtimeMs + ":" + st.size; } catch { return "missing"; }
}
const stateFile = (root: string, ray: string, id: string) => path.join(path.dirname(checkoutPath(root, ray, id)), "watch.json");
export function watchedContext(root: string, ray: string, watch: AgentWatch) {
  const workspace = path.join(root, ray);
  const projects = boardProjects(root, ray);
  const board = watch.board ? (() => {
    const { vision, purpose } = parseRpm(readFileSync(path.join(workspace, "GOALS.md"), "utf8"), ray);
    return ["## Workspace board", vision, purpose, ...projects.map(project => project.id + " " + project.title)].filter(Boolean).join("\n");
  })() : "";
  const selected = projects.filter(project => watch.projects.includes(project.id)).map(project => [
    "## Project " + project.title + " (" + project.id + ")",
    ...(project.purpose ? ["Purpose: " + project.purpose] : []),
    ...project.expectations,
    ...deliverySkills(root, ray, project.id).map(skill => "- Skill: " + skill.name + " — " + skill.description),
    ...boardTasks(root, ray, project.id).slice(-24).map(task => "- " + (task.verdict?.exit === 0 ? "Passing" : task.verdict?.exit === 1 ? "Failing" : "Inbox") + " " + task.id + " " + task.text.slice(0, 700)),
    ...listArtifacts(root, ray, project.id).filter(note => note.kind === "note").slice(-6)
      .map(note => "Note: " + note.title + "\n" + note.text.slice(0, 1000)),
  ].join("\n"));
  const docs = watch.documents.map(doc => "## Document " + doc + "\n" + readWatchedDocument(root, ray, doc).slice(0, 3600));
  const skills = watch.skills.map(name => {
    try { return "## Skill " + name + "\n" + skillRead(workspace, name).slice(0, 5000); }
    catch { return "## Skill " + name + "\nUnavailable."; }
  });
  return [board, ...selected, ...docs, ...skills].filter(Boolean).join("\n\n");
}

export function collectAgentEvents(root: string, ray: string, chat: ProjectChat, decisions: InboxItem[] = new DecisionService(root).list([ray])): State {
  const watch = projectChatWatch(chat);
  if (!watch) throw new DeliveryError("This chat has no watch settings.");
  const file = stateFile(root, ray, chat.id);
  let state: State;
  try { state = JSON.parse(readFileSync(file, "utf8")); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    state = { seen: [], documents: Object.fromEntries(watch.documents.map(doc => [doc, revision(root, ray, doc)])), pending: [] };
    atomicWrite(file, JSON.stringify(state));
  }
  if (!watch.react) return state;
  const before = JSON.stringify(state);
  const seen = new Set(state.seen);
  const projects = boardProjects(root, ray).filter(project => watch.projects.includes(project.id));
  for (const project of projects) for (const task of boardTasks(root, ray, project.id)) {
    for (const event of task.failures) {
      const outstanding = chat.projectId === project.id && task.verdict?.exit === 1 && task.failures.at(-1)?.id === event.id;
      if (seen.has(event.id) || ((!chat.watch || event.at < chat.createdAt) && !outstanding)) continue;
      seen.add(event.id);
      state.pending.push({ id: event.id, source: "task", project: project.id, text: [
        'Task entered Failing in "' + project.title + '".',
        "Project ID " + project.id, "Task ID " + task.id, task.text,
        ...(task.requirementCommit ? ["Start by reviewing the requirement change with git show " + task.requirementCommit + " in this project's checkout."] : []),
        "Validation output: " + event.output.slice(-3200),
        "Respond according to your role. Use task_check to rerun the saved validator if you implement or verify a fix.",
      ].join("\n") });
    }
  }
  for (const doc of watch.documents) {
    const next = revision(root, ray, doc), previous = state.documents[doc];
    if (previous && next !== previous) state.pending.push({
      id: randomUUID(), source: "document", text: "Watched document " + doc + (next === "missing" ? " was removed." : " changed. Its latest text is in your context."),
    });
    state.documents[doc] = next;
  }
  for (const item of decisions) {
    const project = item.decision?.project;
    if (!item.answer || !project || !watch.projects.includes(project) || item.answer.at < chat.createdAt) continue;
    const key = createHash("sha256").update(item.id + JSON.stringify(item.answer)).digest("hex");
    const id = [key.slice(0,8), key.slice(8,12), key.slice(12,16), key.slice(16,20), key.slice(20,32)].join("-");
    if (seen.has(id)) continue;
    seen.add(id);
    state.pending.push({ id, project, source: "decision",
      text: 'The owner answered "' + item.decision!.title + '". Read decision ' + item.id + ' with decision_answer_read and continue as appropriate.' });
  }
  state.seen = [...seen];
  if (JSON.stringify(state) !== before) atomicWrite(file, JSON.stringify(state));
  return state;
}

export function startAgentWatches(root: string) {
  if (!process.versions.bun) return;
  const decisions = new DecisionService(root);
  // A project is re-read only when one of its task, decision or chat folders (or a watched document) changed, or
  // every rescan: a failed task, an answer or a finished turn is a rename in one of those folders.
  const gate = new ChangeGate(), documents = new Map<string, string[]>();
  const tick = () => {
    const now = Date.now();
    for (const ray of projectNames(root)) {
      const chats = path.join(root, ray, ".board", "harness", "chats"), ids = children(chats);
      if (!ids.length) continue;
      const sig = fingerprint([
        ...taskFolders(root, ray), chats, ...ids.flatMap(id => [path.join(chats, id), path.join(chats, id, "turns")]),
        ...["decisions", "decisions/pending", "decisions/answered"].map(dir => path.join(root, ray, dir)), ...documents.get(ray) ?? [],
      ]);
      if (!gate.changed(ray, sig, now)) continue;
      const watchers = listProjectChats(root, ray).filter(chat => chat.watching);
      documents.set(ray, []);
      if (!watchers.length) { gate.mark(ray, sig, now); continue; }
      const items = decisions.list([ray]), watched = new Set<string>();
      for (const summary of watchers) {
        const chat = getProjectChat(root, ray, summary.id);
        for (const doc of projectChatWatch(chat)?.documents ?? []) { const file = documentPath(root, ray, doc); if (file) watched.add(file); }
        const state = collectAgentEvents(root, ray, chat, items);
        if (summary.busy || chat.paused || !state.pending.length) continue;
        const [next, ...rest] = state.pending;
        try {
          queueProjectChat(root, ray, chat.id, next!);
          atomicWrite(stateFile(root, ray, chat.id), JSON.stringify({ ...state, pending: rest }));
        } catch (error) {
          if ((error as { status?: number }).status !== 409) throw error;
        }
      }
      documents.set(ray, [...watched]);
      gate.mark(ray, sig, now);
    }
  };
  const timer = setInterval(() => { try { tick(); } catch (error) { console.error("Agent watches:", error); } }, 1500);
  timer.unref?.();
}
