import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { drain, enqueue, pending, recoverInflight, settle } from "./inbox.ts";
import { extract } from "jsx-ai";
import { boardContext } from "./context.ts";
import { collectEvents, prompt, wakeText } from "./runner.tsx";
import { createTask, liveRoles, orphanTasks, servedRoles, updateTask } from "./tasks.ts";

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
/** A home folder with one task worker serving "coder" whose heartbeat is from `at`. */
function workerHome(at: number) {
  const home = mkdtempSync(path.join(tmpdir(), "harness-home-"));
  mkdirSync(path.join(home, ".board-workers"));
  writeFileSync(path.join(home, ".board-workers", "w.json"), JSON.stringify({ worker: "w", roles: ["coder"], at: new Date(at).toISOString() }));
  return home;
}
const toolNames = (work: { delegate: boolean; apply: boolean }) =>
  extract(prompt({ provider: "claude", auth: "relay", model: "m" } as any, "board", [{ role: "user", content: "build it" }], work)).tools.map((t: any) => t.name);
const plan = { title: "Do work", role: "coder", card: "Build", message: "m", files: [], validate: "process.exit(0)" };

test("the wake tick states the running task count and, under two, orders plan_task for open cards", () => {
  const root = project(GOALS);
  const t = wakeText(root, "alpha", {}, ["coder"]);
  assert.match(t, /You have 0 worker tasks running\. Plan tasks with plan_task now for the top open cards until two are running \(2 open cards/);
  assert.doesNotMatch(wakeText(root, "alpha", { a: "running", b: "validating" }, ["coder"]), /plan_task/);
  assert.match(wakeText(root, "alpha", { a: "running", b: "applied" }, ["coder"]), /You have 1 worker task running\. Plan tasks/);
});

test("an hourly wake carries that text; a task that finishes or fails wakes the project at once", () => {
  const root = project(GOALS), seen = path.join(root, "alpha", ".board", "harness", "seen.json"), t0 = Date.parse("2026-12-01T10:00:00Z");
  const home = workerHome(t0 + 61 * 60_000);
  collectEvents(root, "alpha", t0, home);                      // first run: records the state, replays nothing
  collectEvents(root, "alpha", t0 + 61 * 60_000, home);
  const wake = pending(root, "alpha").find((i) => i.kind === "wake");
  assert.match(wake?.text ?? "", /You have 0 worker tasks running\. Plan tasks with plan_task now/);
  drain(root, "alpha"); settle(root, "alpha");
  const task = createTask(root, "alpha", plan);
  collectEvents(root, "alpha", t0 + 62 * 60_000, home);
  assert.equal(pending(root, "alpha").length, 0, "a planned task alone wakes nothing");
  updateTask(root, "alpha", task.id, { status: "running" });
  updateTask(root, "alpha", task.id, { status: "validating", attempts: [{ at: "x", sent: "x", validation: { exit: 0, ms: 1 } }] });
  updateTask(root, "alpha", task.id, { status: "done" });
  collectEvents(root, "alpha", t0 + 63 * 60_000, home);       // 2 minutes after the last wake: woken because the task finished
  const items = pending(root, "alpha");
  assert.ok(items.some((i) => i.kind === "handoff" && i.ref === task.id), JSON.stringify(items));
  assert.equal(JSON.parse(readFileSync(seen, "utf8")).tasks[task.id], "done");
  collectEvents(root, "alpha", t0 + 64 * 60_000, home);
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

test("with no live worker the agent is not offered plan_task and is told to do the work itself", () => {
  const root = project(GOALS), now = Date.parse("2026-12-01T10:00:00Z");
  const empty = mkdtempSync(path.join(tmpdir(), "harness-home-"));
  assert.deepEqual(liveRoles(empty, now), []);
  assert.deepEqual(liveRoles(workerHome(now - 11 * 60_000), now), [], "a heartbeat older than 10 minutes is not alive");
  const none = toolNames({ delegate: false, apply: false });
  assert.ok(!none.includes("plan_task") && !none.includes("apply_task"), none.join());
  assert.ok(none.includes("card_mark") && none.includes("write_file"), none.join());
  const sys = extract(prompt({ provider: "claude", auth: "relay", model: "m" } as any, "board", [], { delegate: false, apply: false })).system ?? "";
  assert.match(String(sys), /Do the work yourself with your tools/);
  assert.doesNotMatch(String(sys), /plan_task|keep at least two tasks|role workers/);
  const wake = wakeText(root, "alpha", {}, liveRoles(empty, now), now);
  assert.match(wake, /do it yourself with your tools/);
  assert.doesNotMatch(wake, /plan_task|two are running/);
  assert.match(boardContext(root, "alpha", [], now), /No task worker runs on this machine/);
  // A task planned earlier with no worker: after 10 minutes the board context hands the card back to the agent.
  const task = createTask(root, "alpha", plan, new Date(now - 11 * 60_000));
  createTask(root, "alpha", { ...plan, title: "Fresh one" }, new Date(now - 60_000));
  assert.deepEqual(orphanTasks(root, "alpha", [], now).map((t) => t.id), [task.id]);
  const ctx = boardContext(root, "alpha", [], now);
  assert.ok(ctx.includes(`over 10 minutes; do their cards yourself now:\n- ${task.id}: Do work (card: Build)`), ctx);
  assert.doesNotMatch(ctx, /Fresh one \(card/);
  assert.match(wakeText(root, "alpha", {}, [], now), /1 planned task has waited over 10 minutes with no worker; do its card yourself/);
});

test("with a live worker the agent keeps plan_task, apply_task and the two-tasks rule", () => {
  const root = project(GOALS), now = Date.parse("2026-12-01T10:00:00Z");
  const roles = liveRoles(workerHome(now - 60_000), now);
  assert.deepEqual(roles, ["coder"]);
  const names = toolNames({ delegate: true, apply: true });
  assert.ok(names.includes("plan_task") && names.includes("apply_task"), names.join());
  const sys = String(extract(prompt({ provider: "claude", auth: "relay", model: "m" } as any, "board", [], { delegate: true, apply: true })).system ?? "");
  assert.match(sys, /Hard work goes to role workers with plan_task/);
  assert.match(wakeText(root, "alpha", {}, roles, now), /Plan tasks with plan_task now/);
  createTask(root, "alpha", plan, new Date(now - 30 * 60_000));
  assert.equal(orphanTasks(root, "alpha", roles, now).length, 0, "a served role's planned task is not handed back");
  assert.match(boardContext(root, "alpha", roles, now), /Roles a worker picks up now: coder\. Use plan_task/);
});

test("a role the project gives to a built-in local worker keeps delegation on without any heartbeat", () => {
  const root = project(GOALS), now = Date.parse("2026-12-01T10:00:00Z");
  const empty = mkdtempSync(path.join(tmpdir(), "harness-home-"));
  assert.deepEqual(servedRoles(root, "alpha", empty, now), [], "no roles file: the default ChatGPT roles need a live worker");
  writeFileSync(path.join(root, "alpha", ".board", "roles.json"), JSON.stringify({ dev: ["claude-opus-5-5"], research: ["chatgpt"] }));
  assert.deepEqual(servedRoles(root, "alpha", empty, now), ["dev"]);
  assert.deepEqual(servedRoles(root, "alpha", workerHome(now), now), ["coder", "dev"]);
  assert.match(wakeText(root, "alpha", {}, servedRoles(root, "alpha", empty, now), now), /plan_task/);
});
