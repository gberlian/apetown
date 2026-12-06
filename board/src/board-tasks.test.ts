import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { addBoardTask, applyBoardVerdict, boardTask, taskColumn } from "./board-tasks.ts";
import { prepareBoardTask } from "./board-validator.ts";
import { collectAgentEvents, validateAgentWatch } from "./agent-watch.ts";
import { createDeliveryProject, projectRepository } from "./delivery-projects.ts";
import { createProjectChat, getProjectChat, prepareProjectCheckout } from "./harness/project-chats.ts";
import { createNewProject } from "./new-project.ts";
import { projectChatTools, scheduleTools } from "./harness/project-chat-agent.tsx";
import { handleDeliveryProjects } from "./delivery-project-routes.ts";
import { DecisionService } from "./decisions.ts";

test("a failing validator records its requirement and is no watch event; a document change goes only to its watcher", async () => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "apetown-watches-")));
  try {
    const ray = "watch-test";
    await createNewProject(root, { name: ray, mission: "Build a verified file", provider: "codex" }, {
      testConnection: async () => ({ ok: true, model: "test", detail: "" }),
    });
    const doc = path.join(root, ray, "docs", "brief.md");
    writeFileSync(doc, "# Brief\n");
    const project = createDeliveryProject(root, ray, { id: randomUUID(), title: "Brief" });
    const watch = validateAgentWatch(root, ray, { projects: [project.id], documents: [], skills: [], react: true, board: true });
    const dev = await createProjectChat(root, ray, { title: "Developer", watch });
    const review = await createProjectChat(root, ray, { title: "Reviewer", watch: { ...watch, documents: ["docs/brief.md"] } });
    collectAgentEvents(root, ray, dev);
    collectAgentEvents(root, ray, review);
    const task = addBoardTask(root, ray, project.id, { id: randomUUID(), text: "Create report.txt" });
    expect(taskColumn(task)).toBe("Inbox");
    const failing = await prepareBoardTask(root, ray, project.id, task.id, async () => ({
      reason: "Checks whether the requested report exists", script: 'if (await Bun.file("report.txt").exists()) { console.log("PASS: report exists"); } else { console.log("FAIL: report missing"); process.exit(1); }',
    }));
    expect(taskColumn(failing)).toBe("Failing");
    // A failing check is no watch event: the board runs the checks after each turn and starts the next one itself.
    expect(collectAgentEvents(root, ray, dev).pending).toHaveLength(0);
    expect(collectAgentEvents(root, ray, review).pending).toHaveLength(0);
    expect(failing.requirementCommit).toMatch(/^[0-9a-f]{40}$/);
    expect(execFileSync("git", ["show", failing.requirementCommit + ":.apetown/requirements/" + task.id + ".md"], {
      cwd:projectRepository(root, ray, project.id), encoding:"utf8",
    })).toContain(task.text);
    writeFileSync(doc, "# Brief with an update\n");
    expect(collectAgentEvents(root, ray, dev).pending).toHaveLength(0);
    expect(collectAgentEvents(root, ray, review).pending.map(item => item.source)).toEqual(["document"]);
    const pass = applyBoardVerdict(failing, { exit: 0, output: "PASS: report exists", at: new Date().toISOString(), agent: dev.id });
    expect(taskColumn(pass)).toBe("Passing");
    expect(applyBoardVerdict(pass, { exit: 1, output: "FAIL: report missing", at: pass.verdict!.at, agent: review.id })).toEqual(pass);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("a revised Inbox task validates and delivers from its own repository", async () => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "apetown-project-repos-")));
  try {
    const ray = "isolated";
    await createNewProject(root, { name: ray, mission: "Publish a guide and a site", provider: "codex" }, {
      testConnection: async () => ({ ok: true, model: "test", detail: "" }),
    });
    const workspaceReadme = path.join(root, ray, "README.md");
    const initialReadme = readFileSync(workspaceReadme, "utf8");
    const projectsUrl = "http://localhost/api/rays/" + ray + "/projects";
    const created = await handleDeliveryProjects(new Request(projectsUrl, {
      method: "POST", body: JSON.stringify({ id: randomUUID(), title: "Guide" }),
    }), root, [ray], true);
    expect(created.status).toBe(201);
    const project = await created.json();
    const agent = getProjectChat(root, ray, project.id);
    expect(agent.watch?.projects).toEqual([project.id]);
    const sibling = createDeliveryProject(root, ray, { id: randomUUID(), title: "Site" });
    const repo = projectRepository(root, ray, project.id)!;
    const watch = validateAgentWatch(root, ray, { projects: [project.id, sibling.id], documents: [], skills: [], react: true });
    const chat = await createProjectChat(root, ray, { title: "Writer", watch });
    const task = addBoardTask(root, ray, project.id, { id: randomUUID(), text: "Make it better" });
    await prepareBoardTask(root, ray, project.id, task.id, async () => { throw Error("Describe the deliverable."); });
    const base = "http://localhost/api/rays/" + ray + "/projects/" + project.id;
    const revise = (text: string) => handleDeliveryProjects(new Request(base + "/tasks/" + task.id, {
      method: "POST", body: JSON.stringify({ text }),
    }), root, [ray], true);
    expect((await revise("Write README.md with the welcome heading.")).status).toBe(200);
    expect(boardTask(root, ray, project.id, task.id).error).toBeUndefined();
    await prepareBoardTask(root, ray, project.id, task.id, async () => ({
      reason: "Checks the welcome heading", script: 'if ((await Bun.file("README.md").exists()) && (await Bun.file("README.md").text()).includes("# Welcome")) console.log("PASS: welcome heading"); else { console.log("FAIL: welcome heading missing"); process.exit(1); }',
    }));
    expect(collectAgentEvents(root, ray, chat).pending).toHaveLength(0);
    const checkout = await prepareProjectCheckout(root, ray, chat, project.id);
    const run = projectChatTools(root, ray, checkout, undefined, undefined, chat, project.id);
    writeFileSync(path.join(checkout, "README.md"), "# Welcome\n");
    const git = (args: string[]) => execFileSync("git", args, { cwd: checkout, encoding: "utf8" });
    git(["add", "README.md"]);
    git(["-c", "user.name=Writer", "-c", "user.email=writer@localhost", "commit", "-qm", "Write the guide"]);
    const checked = await run({ name: "task_check", id: "check", args: { project: project.id, task: task.id } });
    expect(checked.isError).toBe(false);
    expect(taskColumn(boardTask(root, ray, project.id, task.id))).toBe("Passing");
    // Owner 7 Dec: a passing check no longer delivers; the agent's merge (or the end of its turn) brings it into main.
    expect(existsSync(path.join(repo, "README.md"))).toBe(false);
    const merged = await run({ name: "merge", id: "merge", args: { project: project.id, message: "Write the guide" } });
    expect([merged.isError, String(merged.content)]).toEqual([false, expect.stringMatching(/^Merged 1 commit into main/)]);
    expect(existsSync(path.join(repo, "README.md"))).toBe(true);
    expect(existsSync(path.join(projectRepository(root, ray, sibling.id)!, "README.md"))).toBe(false);
    expect(readFileSync(workspaceReadme, "utf8")).toBe(initialReadme);
    // Owner 7 Dec: a title edits in place at any time; new words are a new requirement, so the old check and verdict go
    // and the run history stays.
    expect(boardTask(root, ray, project.id, task.id).runs?.at(-1)?.exit).toBe(0);
    expect((await revise("Change the title.")).status).toBe(200);
    const revised = boardTask(root, ray, project.id, task.id);
    expect([revised.text, revised.verdict, revised.script]).toEqual(["Change the title.", undefined, undefined]);
    expect(revised.runs?.length).toBeGreaterThan(0);
    const preview = await handleDeliveryProjects(new Request(base + "/preview/README.md"), root, [ray], false);
    expect(await preview.text()).toBe("# Welcome\n");
    expect((await handleDeliveryProjects(new Request(base + "/preview/%2egit/config"), root, [ray], false)).status).toBe(404);
    const question = await run({ name: "ask_decision", id: "ask", args: {
      title: "Choose a guide format", question: "Should the guide use a checklist?",
      options: '[{"key":"yes","label":"Use a checklist"},{"key":"no","label":"Keep prose"}]',
    } });
    expect(question.isError).toBeUndefined();
    const decisions = new DecisionService(root);
    const asked = decisions.list([ray]).find(item => item.decision?.project === project.id)!;
    expect(asked.decision?.title).toBe("Choose a guide format");
    decisions.answer(ray, asked.id, "yes", "");
    const items = decisions.list([ray]);
    expect(collectAgentEvents(root, ray, agent, items).pending.some(event => event.source === "decision" && event.project === project.id)).toBe(true);
    const notes = await handleDeliveryProjects(new Request(base + "/artifacts", {
      method: "POST", body: JSON.stringify({ title: "Outline", text: "Start with preparation." }),
    }), root, [ray], true);
    expect((await notes.json()).kind).toBe("note");
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("independent reads overlap while writes form a barrier between tool substeps", async () => {
  const started: string[] = [], release = new Map<string, () => void>();
  const schedule = scheduleTools(async tool => {
    started.push(tool.id);
    await new Promise<void>(resolve => release.set(tool.id, resolve));
  });
  const run = (id: string, name: string) => schedule({ id, name, args: {} }, 0);
  const yieldTick = () => new Promise<void>(resolve => setTimeout(resolve, 0));
  const first = run("first", "read_file"), second = run("second", "task_info"),
    write = run("write", "write_file"), last = run("last", "read_file");
  await yieldTick();
  expect(started).toEqual(["first", "second"]);
  release.get("first")!();
  await yieldTick();
  expect(started).toEqual(["first", "second"]);
  release.get("second")!();
  await yieldTick();
  expect(started).toEqual(["first", "second", "write"]);
  release.get("write")!();
  await yieldTick();
  expect(started).toEqual(["first", "second", "write", "last"]);
  release.get("last")!();
  await Promise.all([first, second, write, last]);
});

test("commands sent in one step run in parallel; a checkpoint waits for them (owner 7 Dec)", async () => {
  const started: string[] = [], release = new Map<string, () => void>();
  const schedule = scheduleTools(async tool => {
    started.push(tool.id);
    await new Promise<void>(resolve => release.set(tool.id, resolve));
  });
  const run = (id: string, name: string) => schedule({ id, name, args: {} }, 0);
  const yieldTick = () => new Promise<void>(resolve => setTimeout(resolve, 0));
  const a = run("a", "run"), b = run("b", "run"), c = run("c", "board_status"), save = run("save", "checkpoint");
  await yieldTick();
  expect(started).toEqual(["a", "b", "c"]);
  for (const id of ["a", "b", "c"]) release.get(id)!();
  await yieldTick();
  expect(started).toEqual(["a", "b", "c", "save"]);
  release.get("save")!();
  await Promise.all([a, b, c, save]);
});
