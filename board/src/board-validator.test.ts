import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { addBoardTask, boardTask, taskColumn, type BoardTask } from "./board-tasks.ts";
import { boardQueue, NeedsDetail, oneLineQuestion, prepareBoardTask, startBoardValidator, withExplanation, writeBoardCheck } from "./board-validator.ts";
import { createDeliveryProject } from "./delivery-projects.ts";
import { handleDeliveryProjects } from "./delivery-project-routes.ts";
import { createNewProject } from "./new-project.ts";

const passing = { reason: "Checks nothing real", script: 'console.log("PASS: ok")' };
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
async function workspace(root: string, ray: string) {
  await createNewProject(root, { name: ray, mission: "Build a verified file", provider: "codex" }, {
    testConnection: async () => ({ ok: true, model: "test", detail: "" }),
  });
  return createDeliveryProject(root, ray, { id: randomUUID(), title: "Brief" });
}

test("a draft that never answers fails with a plain error, and Retry (force) writes the check", async () => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "apetown-validator-")));
  try {
    const ray = "hang-test", project = await workspace(root, ray);
    const task = addBoardTask(root, ray, project.id, { id: randomUUID(), text: "Print ok" });
    const hung = await prepareBoardTask(root, ray, project.id, task.id, () => new Promise(() => {}), { timeoutMs: 50 });
    expect(hung.error).toContain("took longer");
    expect(boardTask(root, ray, project.id, task.id).error).toContain("took longer");
    // Without force a failed task stays put; with force (the Retry button) it is drafted again.
    expect((await prepareBoardTask(root, ray, project.id, task.id, async () => passing)).verdict).toBeUndefined();
    const done = await prepareBoardTask(root, ray, project.id, task.id, async () => passing, { force: true });
    expect(taskColumn(done)).toBe("Passing");
    expect(done.error).toBeUndefined();
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("the queue says how many tasks are ahead and why the line is not moving", async () => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "apetown-validator-")));
  try {
    const ray = "queue-test", project = await workspace(root, ray);
    const tasks: BoardTask[] = [];
    for (const text of ["First", "Second", "Third"]) {
      tasks.push(addBoardTask(root, ray, project.id, { id: randomUUID(), text }));
      await sleep(5);
    }
    const notes = boardQueue(root, ray, tasks);
    expect(notes.get(tasks[0]!.id)?.note).toBe("Next to be checked");
    expect(notes.get(tasks[2]!.id)).toEqual({ ahead: 2, note: "Waiting, 2 ahead" });
    // A draft failure in this space is named on every waiting card.
    await prepareBoardTask(root, ray, project.id, tasks[0]!.id, async () => { throw Error("Model unavailable"); });
    const after = boardQueue(root, ray, [boardTask(root, ray, project.id, tasks[0]!.id), tasks[1]!, tasks[2]!]);
    expect(after.has(tasks[0]!.id)).toBe(false);
    expect(after.get(tasks[1]!.id)?.note).toBe("Next to be checked. Last draft here failed: Model unavailable");
    // The projects list carries the note to the board.
    const list = await (await handleDeliveryProjects(new Request("http://localhost/api/rays/" + ray + "/projects"), root, [ray], false)).json();
    const listed = list.projects.find((item: { id: string }) => item.id === project.id).tasks;
    expect(listed.find((item: BoardTask) => item.id === tasks[2]!.id).queue.note).toContain("Waiting, 1 ahead");
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("Write check starts a task's check at once; a plan card becomes one task", async () => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "apetown-validator-")));
  try {
    const ray = "write-test", project = await workspace(root, ray);
    const task = addBoardTask(root, ray, project.id, { id: randomUUID(), text: "Print ok" });
    writeBoardCheck(root, ray, project.id, task.id, async () => passing);
    for (let i = 0; i < 100 && !boardTask(root, ray, project.id, task.id).verdict; i++) await sleep(50);
    expect(taskColumn(boardTask(root, ray, project.id, task.id))).toBe("Passing");
    // The route, with no AI account (the real draft fails at once, no model call): a plan card's text twice gives the
    // same task, the failure is saved as its error, and a checked task refuses another Write check.
    rmSync(path.join(root, ray, ".board", "harness.json"));
    const base = "http://localhost/api/rays/" + ray + "/projects/" + project.id + "/tasks";
    const post = (url: string, body: object) => handleDeliveryProjects(new Request(url, { method: "POST", body: JSON.stringify(body) }), root, [ray], true);
    const card = await post(base, { id: randomUUID(), text: "A plan card", prepare: true });
    expect(card.status).toBe(202);
    const first = await card.json();
    expect(first.checking).toBe(true);
    for (let i = 0; i < 100 && !boardTask(root, ray, project.id, first.id).error; i++) await sleep(50);
    expect(boardTask(root, ray, project.id, first.id).error).toContain("Connect an AI account");
    const again = await (await post(base, { id: randomUUID(), text: "A plan card", prepare: true })).json();
    expect(again.id).toBe(first.id);
    expect((await post(base + "/" + task.id, { prepare: true })).status).toBe(409);
  } finally { rmSync(root, { recursive: true, force: true }); }
}, 60_000);

test("the background validator writes checks for different workspaces in parallel", async () => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "apetown-validator-")));
  let stop: (() => void) | undefined;
  try {
    const rays = ["alpha", "beta"], ids: [string, string, string][] = [];
    for (const ray of rays) {
      const project = await workspace(root, ray);
      ids.push([ray, project.id, addBoardTask(root, ray, project.id, { id: randomUUID(), text: "Print ok" }).id]);
    }
    let live = 0, peak = 0;
    stop = startBoardValidator(root, async () => {
      peak = Math.max(peak, ++live);
      await sleep(1200);
      live--;
      return passing;
    });
    for (let i = 0; i < 120 && ids.some(([ray, project, id]) => !boardTask(root, ray, project, id).verdict); i++) await sleep(100);
    expect(ids.every(([ray, project, id]) => taskColumn(boardTask(root, ray, project, id)) === "Passing")).toBe(true);
    expect(peak).toBe(2);
  } finally { stop?.(); rmSync(root, { recursive: true, force: true }); }
}, 30_000);

test("a refusal becomes one short question; an added detail is kept and the check is written again", async () => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "apetown-validator-")));
  try {
    const ray = "detail-test", project = await workspace(root, ray);
    const task = addBoardTask(root, ray, project.id, { id: randomUUID(), text: "Docs updated after each kit change" });
    const long = "The task is too vague to check. It does not say which kit or which docs are meant. What is the kit and where do its docs live? Without that a check would be a guess.";
    const refused = await prepareBoardTask(root, ray, project.id, task.id, async () => { throw new NeedsDetail(oneLineQuestion(long)); });
    expect(refused.question).toBe("What is the kit and where do its docs live?");
    expect(taskColumn(refused)).toBe("Inbox");
    const url = "http://localhost/api/rays/" + ray + "/projects/" + project.id + "/tasks/" + task.id;
    const answered = await handleDeliveryProjects(new Request(url, { method: "POST", body: JSON.stringify({ detail: "The kit is the board; its docs are docs/*.md." }) }), root, [ray], true);
    expect(answered.status).toBe(202);
    const saved = boardTask(root, ray, project.id, task.id);
    expect([saved.details, saved.question, saved.error]).toEqual(["The kit is the board; its docs are docs/*.md.", undefined, undefined]);
    expect(saved.text).toBe("Docs updated after each kit change");
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("an explanation returned apart from the script becomes the script's leading comment", () => {
  expect(withExplanation('console.log("PASS: ok")', "Checks ok.\nAssumes the page.")).toBe('// Checks ok.\n// Assumes the page.\nconsole.log("PASS: ok")');
  expect(withExplanation("// Own comment\nconsole.log(1)", "ignored")).toBe("// Own comment\nconsole.log(1)");
});

test("every check run is kept with its exit code and duration", async () => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "apetown-validator-")));
  try {
    const ray = "runs-test", project = await workspace(root, ray);
    const task = addBoardTask(root, ray, project.id, { id: randomUUID(), text: "Print ok" });
    const done = await prepareBoardTask(root, ray, project.id, task.id, async () => passing);
    expect(done.runs).toHaveLength(1);
    expect(done.runs![0]!.exit).toBe(0);
    expect(typeof done.runs![0]!.ms).toBe("number");
    expect(done.script!.startsWith("// Checks nothing real")).toBe(true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
