import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { drain, enqueue, pending, recoverInflight, settle } from "./inbox.ts";
import { collectEvents, wakeText } from "./runner.tsx";
import { createTask, updateTask } from "./tasks.ts";

function project(goals: string) {
  const root = mkdtempSync(path.join(tmpdir(), "harness-wake-")), dir = path.join(root, "alpha");
  mkdirSync(path.join(dir, ".board"), { recursive: true });
  writeFileSync(path.join(dir, "README.md"), "# alpha\n");
  writeFileSync(path.join(dir, "GOALS.md"), goals);
  writeFileSync(path.join(dir, ".board", "harness.json"), JSON.stringify({ provider: "claude", auth: "relay", model: "m", wakeMinutes: 60 }));
  return root;
}
const GOALS = ["## 1. R", "- **Plan:**", "  - [~] Build it (session, 1h)", "  - [ ] Ask the owner (owner, 10m)",
  "  - [ ] Ship (session, 20m)", "    decision: d-1", "  - [ ] Write docs (session, 30m)", "  - [x] Done one (session, 5m)", ""].join("\n");
const plan = { title: "Do work", role: "coder", card: "Build", message: "m", files: [], validate: "process.exit(0)" };

test("the wake tick states the running task count and, under two, orders plan_task for open cards", () => {
  const root = project(GOALS);
  const t = wakeText(root, "alpha", {});
  assert.match(t, /You have 0 worker tasks running\. Plan tasks with plan_task now for the top open cards until two are running \(2 open cards/);
  assert.doesNotMatch(wakeText(root, "alpha", { a: "running", b: "validating" }), /plan_task/);
  assert.match(wakeText(root, "alpha", { a: "running", b: "applied" }), /You have 1 worker task running\. Plan tasks/);
});

test("an hourly wake carries that text; a task that finishes or fails wakes the project at once", () => {
  const root = project(GOALS), seen = path.join(root, "alpha", ".board", "harness", "seen.json"), t0 = Date.parse("2026-12-01T10:00:00Z");
  collectEvents(root, "alpha", t0);                      // first run: records the state, replays nothing
  collectEvents(root, "alpha", t0 + 61 * 60_000);
  const wake = pending(root, "alpha").find((i) => i.kind === "wake");
  assert.match(wake?.text ?? "", /You have 0 worker tasks running\. Plan tasks with plan_task now/);
  drain(root, "alpha"); settle(root, "alpha");
  const task = createTask(root, "alpha", plan);
  collectEvents(root, "alpha", t0 + 62 * 60_000);
  assert.equal(pending(root, "alpha").length, 0, "a planned task alone wakes nothing");
  updateTask(root, "alpha", task.id, { status: "running" });
  updateTask(root, "alpha", task.id, { status: "validating", attempts: [{ at: "x", sent: "x", validation: { exit: 0, ms: 1 } }] });
  updateTask(root, "alpha", task.id, { status: "done" });
  collectEvents(root, "alpha", t0 + 63 * 60_000);       // 2 minutes after the last wake: woken because the task finished
  const items = pending(root, "alpha");
  assert.ok(items.some((i) => i.kind === "handoff" && i.ref === task.id), JSON.stringify(items));
  assert.equal(JSON.parse(readFileSync(seen, "utf8")).tasks[task.id], "done");
  collectEvents(root, "alpha", t0 + 64 * 60_000);
  assert.equal(pending(root, "alpha").filter((i) => i.ref === task.id).length, 1, "only once");
});

test("items a lost turn drained come back; a turn that wrote its record settles them", () => {
  const root = project(GOALS);
  enqueue(root, "alpha", { at: "2026-12-01T10:00:00Z", kind: "decision", text: "d-1 answered: yes", ref: "d-1.answer.json" });
  enqueue(root, "alpha", { at: "2026-12-01T10:00:01Z", kind: "owner", text: "hello" });
  assert.equal(drain(root, "alpha").length, 2);
  assert.equal(pending(root, "alpha").length, 0);
  assert.equal(recoverInflight(root, "alpha", () => true), 0, "the process that took them still runs: wait");
  assert.equal(recoverInflight(root, "alpha", () => false), 2, "board restarted mid-turn: put back");
  assert.deepEqual(pending(root, "alpha").map((i) => i.kind), ["decision", "owner"]);
  drain(root, "alpha"); settle(root, "alpha");
  assert.equal(recoverInflight(root, "alpha", () => false), 0, "settled: nothing comes back");
  assert.equal(pending(root, "alpha").length, 0);
});

test("a finished project (no open card, no task) wakes once a day for the Next direction question, not every hour", () => {
  const root = project(["## 1. R", "- **Plan:**", "  - [x] Done one (session, 5m)", ""].join("\n")), t0 = Date.parse("2026-12-01T10:00:00Z");
  collectEvents(root, "alpha", t0);
  collectEvents(root, "alpha", t0 + 61 * 60_000);
  assert.equal(pending(root, "alpha").filter((i) => i.kind === "wake").length, 1, "the first wake of the day runs (it asks the question)");
  drain(root, "alpha"); settle(root, "alpha");
  collectEvents(root, "alpha", t0 + 122 * 60_000);
  collectEvents(root, "alpha", t0 + 183 * 60_000);
  assert.equal(pending(root, "alpha").filter((i) => i.kind === "wake").length, 0, "later hourly wakes that day are skipped");
});

test("wake filter is on when harness.json leaves it unset: an unchanged project wakes again after 2 h, then 4 h, then 8 h", () => {
  const root = project(GOALS), t0 = Date.parse("2026-12-01T10:00:00Z"), H = 60 * 60_000;
  const wakes = (at: number) => { collectEvents(root, "alpha", at); const n = pending(root, "alpha").filter((i) => i.kind === "wake").length; drain(root, "alpha"); settle(root, "alpha"); return n; };
  collectEvents(root, "alpha", t0);
  assert.deepEqual([1, 2, 3, 4, 5, 7, 8, 11, 15, 19].map((h) => wakes(t0 + h * H + 60_000)), [1, 0, 1, 0, 0, 1, 0, 0, 1, 0]);
  const log = readFileSync(path.join(root, "alpha", ".board", "harness", "wake-gate.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.ok(log.some((l) => l.reason === "backoff" && l.mode === "on"));
});

test("a changed card wakes at once even inside the wait; wakePrecheck off wakes every hour", () => {
  const root = project(GOALS), t0 = Date.parse("2026-12-01T10:00:00Z"), H = 60 * 60_000, goals = path.join(root, "alpha", "GOALS.md");
  const wakes = (at: number) => { collectEvents(root, "alpha", at); const n = pending(root, "alpha").filter((i) => i.kind === "wake").length; drain(root, "alpha"); settle(root, "alpha"); return n; };
  collectEvents(root, "alpha", t0);
  assert.equal(wakes(t0 + H + 60_000), 1);
  writeFileSync(goals, GOALS.replace("[ ] Write docs", "[x] Write docs"));
  collectEvents(root, "alpha", t0 + 90 * 60_000);
  assert.ok(pending(root, "alpha").some((i) => i.kind === "note"), "a moved card wakes the project at once");
  drain(root, "alpha"); settle(root, "alpha");
  assert.equal(wakes(t0 + 2 * H + 120_000), 1, "changed since the last wake: no wait");
  const off = project(GOALS);
  writeFileSync(path.join(off, "alpha", ".board", "harness.json"), JSON.stringify({ provider: "claude", auth: "relay", model: "m", wakeMinutes: 60, wakePrecheck: "off" }));
  const wakesOff = (at: number) => { collectEvents(off, "alpha", at); const n = pending(off, "alpha").filter((i) => i.kind === "wake").length; drain(off, "alpha"); settle(off, "alpha"); return n; };
  collectEvents(off, "alpha", t0);
  assert.deepEqual([1, 2, 3].map((h) => wakesOff(t0 + h * H + 60_000)), [1, 1, 1]);
});

test("open cards that all wait on the owner, with no task running, do not wake the project every hour", () => {
  const root = project(["## 1. R", "- **Plan:**", "  - [ ] Approve the plan (owner, 10m)", ""].join("\n")), t0 = Date.parse("2026-12-01T10:00:00Z");
  collectEvents(root, "alpha", t0);
  for (const h of [1, 2, 3]) collectEvents(root, "alpha", t0 + h * 61 * 60_000);
  assert.equal(pending(root, "alpha").filter((i) => i.kind === "wake").length, 0);
});
