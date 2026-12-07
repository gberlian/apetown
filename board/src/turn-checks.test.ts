import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { CheckService } from "./checks.ts";
import { boardTasks } from "./board-tasks.ts";
import { migratePlanCards } from "./migrate-plan-cards.ts";
import { projectRequirements, recordOutcomes, runRequirements, type CheckOutcome } from "./turn-checks.ts";

const fail = (name: string, output = "exit 1\nboom"): CheckOutcome => ({ name, declaration: "check: run x", pass: false, output });
const pass = (name: string): CheckOutcome => ({ name, declaration: "check: run x", pass: true, output: "exit 0" });

test("a turn's checks are recorded with each one's last output line, and nothing else follows", () => {
  const state = recordOutcomes({}, "t1", [pass("A"), fail("B", "x\nTypeError at line 3")]);
  assert.equal(state.checked, "t1");
  assert.deepEqual(state.results, [{ name: "A", pass: true, line: "exit 0" }, { name: "B", pass: false, line: "TypeError at line 3" }]);
  assert.ok(state.at);
  // The automatic next turn, the loop count and the owner question are gone (owner 6 Dec).
  assert.equal(Object.keys(state).sort().join(","), "at,checked,results");
});

test("the board never queues a turn on failure: the module exports no queue or decision path", async () => {
  const mod = await import("./turn-checks.ts") as Record<string, unknown>;
  for (const name of ["decideAfterTurn", "failureMessage", "yieldToOwner", "LOOP_LIMIT"]) assert.equal(mod[name], undefined, name);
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
  // A plan line's check line moved into its card's script (once); the cards run as cards.
  assert.equal(migratePlanCards(root, ray), 3);
  const reqs = projectRequirements(root, ray, "1", checks);
  assert.deepEqual(reqs.map(r => r.name), ["Result: Ship it", "Card: Write the page", "Card: Draw the logo"]);
  const out = await runRequirements(reqs);
  assert.deepEqual(out.map(o => o.pass), [true, true, false]);
  assert.equal(checks.history(ray, "1").at(-1)?.status, "pass");
  assert.equal(boardTasks(root, ray, "1").find(task => task.text === "Draw the logo")?.verdict?.exit, 1);
  assert.deepEqual(projectRequirements(root, ray, "2", checks), []);
});
