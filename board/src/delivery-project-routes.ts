import path from "node:path";
import { withWorkspaceSource } from "./doc-build.ts";
import { parseRepositoryChoice, provisionRepository } from "./project-repository.ts";
import { boardProjects, createDeliveryProject, DELIVERY_ID, DeliveryError, projectBrief, projectRepository, getBoardProject, getDeliveryProject, listArtifacts, openArtifact, openRepositoryPreview, projectCodeRepository, projectPreviewSettings, projectPreviewUrl, publishArtifact, repositoryPreviews, selectProjectPreview, updateDeliveryProject } from "./delivery-projects.ts";
import { ChatError, enableDeliveryAgent, getProjectChat, listProjectChats, pauseDeliveryAgent, projectAgentCheckout, queueProjectChat, recordProbe } from "./harness/project-chats.ts";
import { archiveSkill, deleteSkill, deliverySkills, installProjectSkill, projectSkillRows, readDeliverySkill, readInstalledSkill, setProjectSkill } from "./harness/skills.ts";
import { ask, DecisionError } from "./decisions.ts";
import { repoCommits, repoRowAsync } from "./repos-tab.ts";
import { gitQueued } from "./git-queue.ts";
import { readConfig } from "./harness/provider.ts";
import { addBoardTask, addTaskDetail, applyBoardVerdict, archiveBoardTask, boardTask, boardTasks, deleteBoardTask, isBoardTaskChecking, reviseInboxTask, runBoardValidation, saveBoardTask, withTaskCheck, type BoardTask } from "./board-tasks.ts";
import { boardQueue, checksBeingWritten, writeBoardCheck } from "./board-validator.ts";
import { answerBySignature } from "./conditional.ts";
import { children, fingerprint } from "./change-gate.ts";
import { lastTurnChecks } from "./turn-checks.ts";
import { existsSync } from "node:fs";
import { OUTCOME_PAGE } from "./delivery-projects.ts";
import { starterOutcomePage, starterVersion } from "./outcome-starter.ts";
import { readSummaryPage, saveSummaryPage } from "./summary-page.ts";

const projectRepositoryHas = (root: string, ray: string, id: string, file: string) => {
  const repo = projectCodeRepository(root, ray, id);
  return !!repo && existsSync(path.join(repo, file));
};

/** The skills a project's agent had before per-project switches existed: its own chat's selection (else its watchers'). */
export function skillSeed(root: string, ray: string, project: string): string[] {
  const chats = listProjectChats(root, ray);
  const primary = chats.find(chat => chat.projectId === project);
  const selected = primary ? [primary] : chats.filter(chat => chat.watchedProjects.includes(project));
  return [...new Set(selected.flatMap(chat => getProjectChat(root, ray, chat.id).watch?.skills ?? []))];
}

/** How long a kept project list may be served unchanged: what the folder stamps below miss shows within this time. */
export const LIST_MAX_AGE_MS = 10_000;
/** Stamps of what the project list is built from: the results, each project's folders, each agent chat's files and
 * the checks being written. Files are replaced by rename, which changes their folder's stamp. */
export function projectListSignature(root: string, ray: string) {
  const board = path.join(root, ray, ".board"), store = path.join(board, "projects"), chats = path.join(board, "harness", "chats");
  return fingerprint([
    path.join(root, ray, "GOALS.md"), path.join(board, "tasks"),
    ...["harness.json", "settings.json", "port", "project-previews.json", "project-repos.json"].map(file => path.join(board, file)),
    store, ...children(store).flatMap(id => [path.join(store, id), ...children(path.join(store, id)).map(name => path.join(store, id, name))]),
    chats, ...children(chats).flatMap(id => ["", "chat.json", "watch.json", "turn-checks.json", "turns"].map(name => path.join(chats, id, name))),
  ]) + "#" + checksBeingWritten(ray);
}

export const DELIVERY_ROUTE = /^\/api\/rays\/([a-z0-9-]+)\/projects(?:\/([a-z0-9-]+)\/(edit|chat|enable|pause|artifacts|tasks|preview|code|skills|decisions|summary)(?:\/(.+))?)?$/;

export async function handleDeliveryProjects(req: Request, root: string, names: string[], trusted: boolean) {
  const [, ray, id, action, artifact] = DELIVERY_ROUTE.exec(new URL(req.url).pathname)!;
  if (!names.includes(ray!)) return Response.json({ error: "Workspace not found." }, { status: 404 });
  if (req.method !== "GET" && req.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "GET, POST" } });
  if (req.method === "POST" && !trusted) return Response.json({ error: "Forbidden" }, { status: 403 });
  try {
    if (req.method === "GET") {
      if (id && action === "artifacts" && artifact) return openArtifact(root, ray!, id, artifact);
      if (id && action === "code" && artifact === "commits") {
        // Load more on the Repo tab (owner 7 Dec): the next 50 commits after the ones shown.
        getBoardProject(root, ray!, id);
        const dir = projectCodeRepository(root, ray!, id);
        return Response.json(dir ? await repoCommits(dir, Number(new URL(req.url).searchParams.get("skip")) || 0) : { commits: [], more: false });
      }
      if (id && action === "code" && !artifact) {
        getBoardProject(root, ray!, id);
        const dir = projectCodeRepository(root, ray!, id);
        // The Repo tab: where the repository is, its remote, branch, last commit and uncommitted changes (owner 6 Dec).
        const remote = dir ? (await gitQueued(dir, ["remote", "get-url", "origin"])).stdout.trim() : "";
        if (!dir) return Response.json({ repo: null });
        const [row, page] = await Promise.all([repoRowAsync(dir, 1), repoCommits(dir)]);
        return Response.json({ repo: { ...row, ...page, remote } });
      }
      if (id && action === "skills") {
        getBoardProject(root, ray!, id);
        // Every installed skill with this project's switch (owner 6 Dec), then the project's own local skills.
        if (!artifact) return Response.json({ skills: projectSkillRows(root, ray!, id, skillSeed(root, ray!, id)) });
        const name = decodeURIComponent(artifact);
        return Response.json({ text: deliverySkills(root, ray!, id).some(item => item.name === name)
          ? readDeliverySkill(root, ray!, id, name)
          : readInstalledSkill(name) });
      }
      // The summary page's HTML source, for the owner's Edit (owner 7 Dec).
      if (id && action === "summary" && !artifact) return Response.json(await readSummaryPage(root, ray!, id, new URL(req.url).hostname), { headers: { "cache-control": "no-store" } });
      if (id && action === "preview" && artifact) {
        let file: string;
        try { file = decodeURIComponent(artifact); } catch { throw new DeliveryError("Invalid preview path."); }
        // No outcome page of its own yet: the board's starter summary stands in (owner 7 Dec).
        if (file === OUTCOME_PAGE && !projectRepositoryHas(root, ray!, id, OUTCOME_PAGE)) return starterOutcomePage(root, ray!, id, new URL(req.url).hostname);
        return openRepositoryPreview(root, ray!, id, file);
      }
      if (!id) return await answerBySignature(req, "projects:" + ray + ":" + new URL(req.url).hostname, projectListSignature(root, ray!), LIST_MAX_AGE_MS, () => {
        const chats = listProjectChats(root, ray!), projects = boardProjects(root, ray!);
        const tasks = new Map(projects.map(project => [project.id, boardTasks(root, ray!, project.id, true).map(task =>
          ({ ...task, checking: isBoardTaskChecking(root, ray!, project.id, task.id) }))]));
        const queue = boardQueue(root, ray!, [...tasks.values()].flat().filter(task => !task.archived));
        return { connected: !!readConfig(root, ray!), projects: projects.map(project => {
          const watchers = chats.filter(chat => chat.watchedProjects.includes(project.id))
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
          const repository = projectCodeRepository(root, ray!, project.id);
          const artifacts = listArtifacts(root, ray!, project.id);
          const files = repository ? repositoryPreviews(repository, artifacts.flatMap(item => item.kind === "file" ? [item.source] : []))
            .map(file => withWorkspaceSource(root, ray!, repository, file)) : [];
          // Every project has a summary page: its own, else the board's starter (versioned by what it shows).
          const previews = files.some(file => file.name === OUTCOME_PAGE) ? files
            : [{ name:OUTCOME_PAGE, version:starterVersion(root, ray!, project.id, new URL(req.url).hostname) }, ...files];
          const settings = projectPreviewSettings(root, ray!, project.id), previewUrl = projectPreviewUrl(root, ray!, project.id);
          return {
            ...project, agent: chats.find(chat => chat.projectId === project.id), legacy: !DELIVERY_ID.test(project.id),
            repository, previews,
            previewPort:settings.port, previewMicrophone:settings.microphone, previewUrl,
            previewKey:selectProjectPreview(project, artifacts, previews, settings.port, previewUrl)?.key,
            lastChecks: lastTurnChecks(root, ray!, project.id),
            watchers: watchers.map(({ id, title, paused, createdAt }) => ({ id, title, paused, createdAt })),
            tasks: tasks.get(project.id)!.map(task => ({ ...task, queue: queue.get(task.id) })),
            artifacts,
          };
        }) };
      });
    } else if (!id) {
      const body = await req.json().catch(() => null);
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new DeliveryError("Invalid request.");
      // One project, one repository (owner 6 Dec): a new one, an existing folder, or a GitHub clone, never shared.
      const choice = parseRepositoryChoice(body.repository);
      projectBrief(body);
      if (typeof body.id !== "string" || !DELIVERY_ID.test(body.id)) throw new DeliveryError("Invalid project ID.");
      const existing = choice.kind === "new" ? undefined : projectRepository(root, ray!, body.id);
      const repository = existing ?? await provisionRepository(root, ray!, body.id, String(body.title ?? ""), choice);
      const project = createDeliveryProject(root, ray!, body, repository);
      if (readConfig(root, ray!)) await enableDeliveryAgent(root, ray!, project, true).catch(error => {
        console.error("Project agent:", error);
      });
      return Response.json(project, { status: 201 });
    } else if (!artifact && action === "summary") {
      const body = await req.json().catch(() => null) as { text?: unknown } | null;
      return Response.json(await saveSummaryPage(root, ray!, id, body?.text));
    } else if (!artifact && (action === "edit" || action === "chat")) {
      const body = await req.json().catch(() => null);
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new DeliveryError("Invalid request.");
      if (action === "edit") return Response.json(updateDeliveryProject(root, ray!, id, body));
      if (typeof body.text !== "string" || !body.text.trim() || body.text.length > 16_000 || typeof body.id !== "string" || !DELIVERY_ID.test(body.id)) {
        throw new DeliveryError("Enter a message of up to 16,000 characters.");
      }
      const project = getBoardProject(root, ray!, id);
      if (recordProbe(root, ray!, body.text)) return Response.json({ id:"probe", probe:true }, { status:202 });
      const chat = await enableDeliveryAgent(root, ray!, project, true);
      queueProjectChat(root, ray!, chat.id, body);
      return Response.json({ id:chat.id }, { status:202 });
    } else if (!artifact && (action === "skills" || action === "decisions")) {
      getBoardProject(root, ray!, id);
      const body = await req.json().catch(() => null);
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new DeliveryError("Invalid request.");
      if (action === "skills") {
        const seed = skillSeed(root, ray!, id), name = typeof body.name === "string" ? body.name : "";
        if (typeof body.on === "boolean") { setProjectSkill(root, ray!, id, name, body.on, seed); return Response.json({ name, on: body.on }); }
        if (body.archive === true) return Response.json(archiveSkill(root, ray!, id, name));
        if (body.delete === true) return Response.json(deleteSkill(root, ray!, id, name));
        return Response.json(installProjectSkill(root, ray!, id, body, seed), { status:201 });
      }
      const { title, question, choices } = body;
      if (typeof title !== "string" || typeof question !== "string" || typeof choices !== "string") throw new DeliveryError("Enter a title, question, and choices.");
      const options = choices.split(/\r?\n/).map(label => label.trim()).filter(Boolean).map((label, index) => ({ key:"choice-" + (index + 1), label }));
      return Response.json(ask(path.join(root, ray!), title.trim(), question.trim(), options, true, undefined, undefined, undefined, undefined, id), { status:201 });
    } else if (action === "tasks") {
      if (!artifact) {
        const body = await req.json().catch(() => null);
        if (!body || typeof body !== "object" || Array.isArray(body)) throw new DeliveryError("Invalid request.");
        // Write check on a plan card: the card becomes a task (the same one on a second press) and its check starts now.
        const existing = body.prepare === true && typeof body.text === "string"
          ? boardTasks(root, ray!, id).find(task => task.text === body.text.trim()) : undefined;
        const task = existing ?? addBoardTask(root, ray!, id, body);
        if (body.prepare === true) {
          if (!task.verdict) writeBoardCheck(root, ray!, id, task.id);
          return Response.json({ ...boardTask(root, ray!, id, task.id), checking: !task.verdict }, { status: 202 });
        }
        if (readConfig(root, ray!)) {
          void enableDeliveryAgent(root, ray!, getBoardProject(root, ray!, id), true).catch(error => console.error("Project agent:", error));
        }
        return Response.json(task, { status: 201 });
      }
      const input = await req.json().catch(() => ({}));
      // The card's ⋯ menu (owner 7 Dec): Delete removes the card with its check and runs; Archive hides it, Restore brings it back.
      if (input?.delete === true) return Response.json(await deleteBoardTask(root, ray!, id, artifact));
      if (typeof input?.archive === "boolean") return Response.json(await archiveBoardTask(root, ray!, id, artifact, input.archive));
      // Edit: the owner's own script replaces the check and runs at once. Regenerate: the drafter writes a new one from
      // the card's text and runs it (owner 6 Dec).
      if (typeof input?.script === "string") {
        const script = input.script.trim();
        if (!script || script.length > 24_000) throw new DeliveryError("Enter a check script of up to 24,000 characters.");
        const cwd = projectCodeRepository(root, ray!, id) || path.join(root, ray!);
        return Response.json(await withTaskCheck(root, ray!, id, artifact, async task =>
          saveBoardTask(root, ray!, applyBoardVerdict({ ...task, script, reason: undefined, question: undefined, verdict: undefined, error: undefined }, await runBoardValidation(script, cwd)))));
      }
      // The owner's answer to the check writer's question: kept with the task, and the check is written again.
      if (input && Object.hasOwn(input, "detail")) {
        await withTaskCheck(root, ray!, id, artifact, async task => saveBoardTask(root, ray!, addTaskDetail(task, input.detail)));
        writeBoardCheck(root, ray!, id, artifact);
        return Response.json({ ...boardTask(root, ray!, id, artifact), checking: true }, { status: 202 });
      }
      if (input?.regenerate === true) {
        await withTaskCheck(root, ray!, id, artifact, async task =>
          saveBoardTask(root, ray!, { ...task, script: undefined, reason: undefined, question: undefined, verdict: undefined, error: undefined }));
        writeBoardCheck(root, ray!, id, artifact);
        return Response.json({ ...boardTask(root, ray!, id, artifact), checking: true }, { status: 202 });
      }
      if (input?.prepare === true) {
        if (boardTask(root, ray!, id, artifact).verdict) throw new DeliveryError("This task already has a check result.", 409);
        writeBoardCheck(root, ray!, id, artifact);
        return Response.json({ ...boardTask(root, ray!, id, artifact), checking: true }, { status: 202 });
      }
      const updated = await withTaskCheck(root, ray!, id, artifact, async task => {
        if (input && Object.hasOwn(input, "text")) {
          const revised = reviseInboxTask(task, input.text);
          saveBoardTask(root, ray!, revised);
          return revised;
        }
        let next: BoardTask = { ...task, error: undefined };
        if (task.verdict && task.script) {
          const agent = task.verdict.agent;
          const cwd = agent ? projectAgentCheckout(root, ray!, getProjectChat(root, ray!, agent), id)
            : projectCodeRepository(root, ray!, id) || path.join(root, ray!);
          next = applyBoardVerdict(task, await runBoardValidation(task.script, cwd, agent));
        }
        return saveBoardTask(root, ray!, next);
      });
      return Response.json(updated);
    } else if (!artifact && action === "artifacts") {
      const input = await req.json().catch(() => null);
      if (!input || typeof input !== "object") throw new DeliveryError("Enter a note.");
      return Response.json(publishArtifact(root, ray!, id, path.join(root, ray!), {
        kind: "note", expectation: 1, title: input.title, value: input.text,
      }), { status: 201 });
    } else if (!artifact && (action === "enable" || action === "pause")) {
      const project = getDeliveryProject(root, ray!, id);
      const input = await req.json().catch(() => null);
      const chat = action === "enable" ? await enableDeliveryAgent(root, ray!, project, input?.attach === true) : pauseDeliveryAgent(root, ray!, id);
      return Response.json({ id: chat.id, title: chat.title, paused: !!chat.paused });
    }
    return Response.json({ error: "Not found." }, { status: 404 });
  } catch (error) {
    if (error instanceof DeliveryError || error instanceof ChatError || error instanceof DecisionError) return Response.json({ error: error.message }, { status: error.status });
    console.error("Workspace projects:", error);
    return Response.json({ error: "Could not load or save this project." }, { status: 500 });
  }
}
