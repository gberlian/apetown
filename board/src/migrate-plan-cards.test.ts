import { expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { boardTasks, runBoardValidation } from "./board-tasks.ts";
import { MIGRATED_MARK, migratePlanCards } from "./migrate-plan-cards.ts";

test("plan lines become cards once, with a backup; a plan check line becomes the card's script and still runs", async () => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "plan-cards-")));
  try {
    const ray = "ws";
    mkdirSync(path.join(root, ray), { recursive: true });
    writeFileSync(path.join(root, ray, "hello.txt"), "hi");
    const goals = [
      "# ws", "", "## 1. Report", "- **Result:** a report.", "- **Plan:**",
      "  - [x] Formulas render",
      "  - [ ] * Prints ok",
      "    check: run bun -e \"console.log('ok')\"",
      "  - [-] Old idea",
      "- **Check:**", "  check: manual", "- **Now:** writing.", "",
      "## 2. Second", "- **Result:** more.", "- **Plan:**", "  - [~] Hello file is fresh", "    check: file hello.txt younger 1h",
      "- **Check:**", "  check: manual", "- **Now:** x.", "",
    ].join("\n");
    writeFileSync(path.join(root, ray, "GOALS.md"), goals);
    expect(migratePlanCards(root, ray, "t")).toBe(4);
    expect(readFileSync(path.join(root, ray, "GOALS.md"), "utf8")).toBe(goals);
    expect(readFileSync(path.join(root, ray, ".board", "projects", "backup", "plan-cards-t", "GOALS.md"), "utf8")).toBe(goals);
    expect(existsSync(path.join(root, ray, ".board", "projects", MIGRATED_MARK))).toBe(true);
    const one = boardTasks(root, ray, "1", true);
    expect(one.map(task => task.text)).toEqual(["Formulas render", "Prints ok", "Old idea"]);
    expect(one[0]!.script).toBeUndefined();
    expect(one[2]!.archived).toBeTruthy();
    expect((await runBoardValidation(one[1]!.script!, root)).exit).toBe(0);
    const two = boardTasks(root, ray, "2");
    expect((await runBoardValidation(two[0]!.script!, root)).exit).toBe(0);
    // Once: nothing more is made, even after the marker's in-memory cache is cold.
    expect(migratePlanCards(root, ray)).toBe(0);
    expect(readdirSync(path.join(root, ray, ".board", "projects", "1", "tasks")).length).toBe(3);
  } finally { rmSync(root, { recursive: true, force: true }); }
}, 30_000);
