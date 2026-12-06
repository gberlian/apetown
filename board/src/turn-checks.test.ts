import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { CheckService, cardCheckId } from "./checks.ts";
import { decideAfterTurn, failureMessage, LOOP_LIMIT, projectRequirements, runRequirements, type CheckOutcome, type TurnCheckState } from "./turn-checks.ts";

const fresh = (): TurnCheckState => ({ auto: [], streak: 0, signature: "" });
const fail = (name: string, output = "exit 1\nboom"): CheckOutcome => ({ name, declaration: "check: run x", pass: false, output });
const pass = (name: string): CheckOutcome => ({ name, declaration: "check: run x", pass: true, output: "exit 0" });

test("all checks pass: no next turn, streak cleared", () => {
  const { state, action } = decideAfterTurn({ ...fresh(), streak: 2, signature: "A", auto: ["t1"] }, "t1", [pass("A")]);
  assert.equal(action, "none");
  assert.equal(state.streak, 0);
  assert.equal(state.checked, "t1");
});

test("a failure after the owner's turn queues the next turn without counting it", () => {
  const { state, action } = decideAfterTurn(fresh(), "owner-turn", [pass("A"), fail("B")]);
  assert.equal(action, "queue");
  assert.equal(state.streak, 0);
  assert.equal(state.signature, "B");
});

test("three automatic turns with the same failures stop and ask the owner once", () => {
  let state = decideAfterTurn(fresh(), "owner", [fail("B")]).state;
  const actions: string[] = [];
  for (let i = 1; i <= LOOP_LIMIT + 1; i++) {
    state = { ...state, auto: [...state.auto, "a" + i] };
    const next = decideAfterTurn(state, "a" + i, [fail("B")]);
    actions.push(next.action);
    state = next.action === "ask" ? { ...next.state, asked: "d-1" } : next.state;
  }
  assert.deepEqual(actions, ["queue", "queue", "ask", "none"]);
});

test("progress (a different failing set) restarts the count", () => {
  const state = { ...fresh(), auto: ["a1", "a2"], streak: 2, signature: "B" };
  const next = decideAfterTurn(state, "a2", [fail("C")]);
  assert.equal(next.action, "queue");
  assert.equal(next.state.streak, 1);
});

test("the next turn's message names the failing checks and their output tail", () => {
  const text = failureMessage([pass("A"), fail("Card: build passes", "x".repeat(4000) + "\nTypeError at line 3")]);
  assert.match(text, /1 of 2 failed/);
  assert.match(text, /### Card: build passes/);
  assert.match(text, /TypeError at line 3/);
  assert.ok(text.length < 2500);
});

test("a project's requirements are its result check and each card's check, recorded where the board shows checks", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "turn-checks-")), ray = "alpha", dir = path.join(root, ray);
  mkdirSync(path.join(dir, "docs"), { recursive: true });
  writeFileSync(path.join(dir, "docs", "fresh.md"), "x");
  writeFileSync(path.join(dir, "GOALS.md"), [
    "# alpha", "", "## 1. Ship it", "- **Result:** it ships", "- **Plan:**",
    "  - [~] * Write the page (session, 1h)", "    check: file docs/fresh.md younger 1h",
    "  - [ ] Draw the logo (session, 1h)", "    check: file docs/logo.png younger 1h",
    "  - [ ] Ask the owner (owner, 5m)", "    check: manual",
    "- **Check:** it ships", "  check: file docs/fresh.md younger 1h", "- **Now:** started.", "",
  ].join("\n"));
  const checks = new CheckService(root, path.join(root, ".data"));
  const reqs = projectRequirements(root, ray, "1", checks);
  assert.deepEqual(reqs.map(r => r.name), ["Result: Ship it", "Card: Write the page", "Card: Draw the logo"]);
  const out = await runRequirements(reqs);
  assert.deepEqual(out.map(o => o.pass), [true, true, false]);
  assert.equal(checks.history(ray, "1").at(-1)?.status, "pass");
  assert.equal(checks.lightOf(ray, cardCheckId("1", "Draw the logo"), "check: file docs/logo.png younger 1h").state, "fail");
  assert.deepEqual(projectRequirements(root, ray, "2", checks), []);
});
