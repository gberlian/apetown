import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { addBoardTask, boardTask, runBoardValidation, taskColumn, type BoardTask } from "./board-tasks.ts";
import { NeedsDetail, WRITERS, checkWriterModel, isCheckBeingWritten, oneLineQuestion, prepareBoardTask, writeBoardCheck, writeMissingBoardChecks } from "./board-validator.ts";
import { createDeliveryProject } from "./delivery-projects.ts";
import { handleDeliveryProjects } from "./delivery-project-routes.ts";
import { createNewProject } from "./new-project.ts";

const passing = { script: "echo ok" };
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

test("Write check starts a task's check at once; a new card has no check until one is written", async () => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "apetown-validator-")));
  try {
    const ray = "write-test", project = await workspace(root, ray);
    const task = addBoardTask(root, ray, project.id, { id: randomUUID(), text: "Print ok" });
    writeBoardCheck(root, ray, project.id, task.id, async () => passing);
    for (let i = 0; i < 100 && !boardTask(root, ray, project.id, task.id).verdict; i++) await sleep(50);
    expect(taskColumn(boardTask(root, ray, project.id, task.id))).toBe("Passing");
    // The route, with no AI account (the real draft fails at once, no model call): a new card waits with no check and
    // nothing drafts one by itself; its Write check saves the failure as its error; a checked task refuses another.
    rmSync(path.join(root, ray, ".board", "harness.json"));
    const base = "http://localhost/api/rays/" + ray + "/projects/" + project.id + "/tasks";
    const post = (url: string, body: object) => handleDeliveryProjects(new Request(url, { method: "POST", body: JSON.stringify(body) }), root, [ray], true);
    const card = await post(base, { id: randomUUID(), text: "A new card" });
    expect(card.status).toBe(201);
    const first = await card.json();
    await sleep(300);
    expect(boardTask(root, ray, project.id, first.id).script).toBeUndefined();
    expect(boardTask(root, ray, project.id, first.id).error).toBeUndefined();
    expect((await post(base + "/" + first.id, { prepare: true })).status).toBe(202);
    for (let i = 0; i < 100 && !boardTask(root, ray, project.id, first.id).error; i++) await sleep(50);
    expect(boardTask(root, ray, project.id, first.id).error).toContain("Connect an AI account");
    expect((await post(base + "/" + task.id, { prepare: true })).status).toBe(409);
  } finally { rmSync(root, { recursive: true, force: true }); }
}, 60_000);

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

test("a check is a bash command: exit 0 passes, any other exit fails, and its output is kept as is", async () => {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), "apetown-bash-check-")));
  try {
    const pass = await runBoardValidation('echo "$((2 + 3)) tests" && test -d .', dir);
    expect([pass.exit, pass.output]).toEqual([0, "5 tests"]);
    const fail = await runBoardValidation("echo checking; echo missing >&2; exit 3", dir);
    expect([fail.exit, fail.output]).toEqual([1, "checking\nmissing"]);
    expect((await runBoardValidation("no-such-command-here", dir)).exit).toBe(1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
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
    expect([done.script, done.runs![0]!.output]).toEqual(["echo ok", "ok"]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("Write missing checks runs the board's check writer for every card without a check, a few at a time", async () => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "apetown-validator-")));
  try {
    const ray = "missing-test", project = await workspace(root, ray);
    const ids = Array.from({ length: 5 }, (_, i) => addBoardTask(root, ray, project.id, { id: randomUUID(), text: "Card " + i }).id);
    let now = 0, most = 0;
    const draft = async (_root: string, _ray: string, task: BoardTask) => {
      now++; most = Math.max(most, now);
      await sleep(80);
      now--;
      return { script: task.text.endsWith("0") ? "echo ok" : "echo no; exit 1" };
    };
    expect(writeMissingBoardChecks(root, ray, project.id, draft)).toBe(5);
    // Every card counts as being written at once (the board shows "Writing check…"), and a second press starts nothing.
    expect(ids.every(id => isCheckBeingWritten(ray, id))).toBe(true);
    expect(writeMissingBoardChecks(root, ray, project.id, draft)).toBe(0);
    for (let i = 0; i < 200 && ids.some(id => isCheckBeingWritten(ray, id)); i++) await sleep(25);
    expect(most).toBeLessThanOrEqual(WRITERS);
    expect(ids.map(id => taskColumn(boardTask(root, ray, project.id, id)))).toEqual(["Passing", "Failing", "Failing", "Failing", "Failing"]);
    expect(writeMissingBoardChecks(root, ray, project.id, draft)).toBe(0);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("the check writer uses a cheap fast model on a Claude account", () => {
  expect(checkWriterModel({ provider: "claude", model: "claude-opus-5-5" }, "claude-opus-5-5")).toBe("claude-haiku-5-5");
  expect(checkWriterModel({ provider: "codex" }, "gpt-5.6-sol")).toBe("gpt-5.6-sol");
});
