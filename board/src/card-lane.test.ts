// A card is Passing only when its check ran and passed (owner 7 Dec: GOALS.md cards ticked [x] with no check showed in
// Passing on the CNC workspace). Every place that sorts cards uses card-lane.ts; these tests pin the rule and its users.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { CARD_LANE_JS, cardLane, cardLaneWord, taskLane, taskWord } from "./card-lane.ts";
import { syncPlanCards } from "./plan-cards.ts";
import { boardTasks, saveBoardTask, taskColumn, type BoardTask } from "./board-tasks.ts";
import { cardCheckId } from "./checks.ts";
import { boardStatus } from "./harness/board-status.ts";
import { listProjects } from "./projects.ts";

const task = (extra: Partial<BoardTask>): BoardTask => ({ id: "t", project: "p", text: "A requirement", at: "2026-12-07T00:00:00Z", failures: [], ...extra });
const verdict = (exit: number) => ({ at: "2026-12-07T00:00:00Z", exit, output: exit ? "FAIL: no" : "PASS: yes" });

test("a task is Passing only when its check script ran and passed", () => {
  assert.equal(taskLane(task({})), "inbox");
  assert.equal(taskLane(task({ script: "x" })), "inbox", "a check that never ran");
  assert.equal(taskLane(task({ script: "x", verdict: verdict(0) })), "passing");
  assert.equal(taskLane(task({ script: "x", verdict: verdict(1) })), "failing");
  // The owner added detail: the script is cleared and written again, so the old pass no longer counts.
  assert.equal(taskLane(task({ verdict: verdict(0) })), "inbox");
  assert.equal(taskLane(task({ verdict: verdict(1) })), "failing", "the last check failed");
  assert.equal(taskColumn(task({ verdict: verdict(0) })), "Inbox");
  assert.equal(taskColumn(task({ script: "x", verdict: verdict(0) })), "Passing");
});

test("a GOALS.md card ticked done without a check stays in the Inbox as Done · no check", () => {
  assert.equal(cardLane({}), "inbox");
  assert.equal(cardLaneWord({ mark: "x" }), "Done · no check");
  assert.equal(cardLane({ check: "check: run bun t.ts", checkStatus: null }), "inbox", "a check that never ran");
  assert.equal(cardLaneWord({ mark: "x", check: "check: run bun t.ts", checkStatus: null }), "Done · check not run");
  assert.equal(cardLane({ check: "check: run bun t.ts", checkStatus: "pass" }), "passing");
  assert.equal(cardLane({ check: "check: run bun t.ts", checkStatus: "fail" }), "failing");
  assert.equal(cardLane({ checkStatus: "pass" }), "inbox", "a status without a check line is not a check");
  assert.equal(cardLaneWord({ mark: " " }), "");
  assert.equal(cardLaneWord({ mark: "x", check: "check: run bun t.ts", checkStatus: "pass" }), "");
});

test("the page scripts embed the same functions and they agree", () => {
  const page = new Function(CARD_LANE_JS + "\nreturn { taskLane, cardLane, cardLaneWord };")();
  const tasks = [task({}), task({ verdict: verdict(0) }), task({ script: "x", verdict: verdict(0) }), task({ script: "x", verdict: verdict(1) })];
  for (const t of tasks) assert.equal(page.taskLane(t), taskLane(t));
  const cards = [{ mark: "x" }, { mark: "x", check: "c", checkStatus: "pass" }, { mark: " ", check: "c", checkStatus: "fail" }, { mark: "x", check: "c" }];
  for (const c of cards) { assert.equal(page.cardLane(c), cardLane(c)); assert.equal(page.cardLaneWord(c), cardLaneWord(c)); }
});

test("plan lines become cards once; board_status and the projects list never count a tick as a pass", () => {
  const root = mkdtempSync(path.join(tmpdir(), "card-lane-"));
  const home = process.env.APETOWN_HOME;
  try {
    const ray = "cnc", dataDir = path.join(root, ".data");
    mkdirSync(path.join(root, ray), { recursive: true });
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(path.join(root, ray, "GOALS.md"), [
      "# cnc", "", "**Ultimate Vision:** a machine", "", "## 1. Report for the buyer", "- **Result:** the buyer has a report.",
      "- **Plan:**",
      "  - [x] Formulas render in the book",
      "  - [x] Parts checked against the model",
      "    check: run bun parts.ts",
      "  - [x] Presentation starts with one command",
      "    check: run bun present.ts",
      "  - [ ] Send the series",
      "- **Check:**", "  check: manual", "- **Now:** writing.", "",
    ].join("\n"));
    const record = (status: "pass" | "fail") => ({ at: new Date().toISOString(), status, source: "run", output: "", lastLine: "", durationMs: 1 });
    writeFileSync(path.join(dataDir, "checks-history.json"), JSON.stringify({ version: 1, attempts: {}, goals: {
      [ray + "/" + cardCheckId("1", "Parts checked against the model")]: [record("pass")],
      [ray + "/" + cardCheckId("1", "Presentation starts with one command")]: [record("fail")],
    } }));
    process.env.APETOWN_HOME = dataDir;
    // The plan lines are moved to cards once; board_status then lists them as cards, by their check, never their tick.
    assert.equal(syncPlanCards(root, ray), 4);
    assert.equal(syncPlanCards(root, ray), 0, "never twice");
    const status = boardStatus(root, ray, "1");
    const section = (name: string) => status.split("## ").find(part => part.startsWith(name)) ?? "";
    assert.match(section("Inbox"), /Formulas render in the book \(No check yet\)/);
    assert.match(section("Inbox"), /Send the series \(No check yet\)/);
    assert.match(section("Inbox"), /Parts checked against the model \(Check not run yet\)/);
    assert.doesNotMatch(section("Passing"), /Formulas/);
    assert.doesNotMatch(status, /plan card/);

    // The projects list counts the cards, by their own check: a tick alone never counts as passing.
    const parts = boardTasks(root, ray, "1").find(t => t.text.startsWith("Parts"))!;
    saveBoardTask(root, ray, { ...parts, verdict: { at: new Date().toISOString(), exit: 0, output: "ok" } });
    const rows = listProjects(root, [], {}, Date.now(), true);
    const result = rows.find(row => row.ray === ray)?.results[0];
    assert.equal(result?.passing, 1);
    assert.equal(result?.total, 4);
  } finally {
    if (home === undefined) delete process.env.APETOWN_HOME; else process.env.APETOWN_HOME = home;
    rmSync(root, { recursive: true, force: true });
  }
});

test("an Inbox card says where its check stands in plain words, never Queued", () => {
  assert.equal(taskWord(task({})), "No check yet");
  assert.equal(taskWord(task({ script: "x" })), "Check not run yet");
  assert.equal(taskWord(task({ script: "x", verdict: verdict(0) })), "");
  assert.equal(taskWord(task({ error: "model down" })), "Check failed to write");
  assert.equal(taskWord(task({ script: "x", error: "no verdict" })), "Check could not run");
  assert.equal(taskWord(task({ question: "Which page?", error: "Which page?" })), "Needs detail");
  const page = new Function(CARD_LANE_JS + "\nreturn { taskWord };")();
  assert.equal(page.taskWord(task({})), "No check yet");
});
