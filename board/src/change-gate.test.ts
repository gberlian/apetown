import { test, expect } from "bun:test";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os"; import path from "node:path";
import { ChangeGate, fingerprint, taskFolders } from "./change-gate.ts";

test("a task replaced by rename changes the project's fingerprint; the gate rescans after its time", () => {
  const root = mkdtempSync(path.join(tmpdir(), "gate-"));
  try {
    const tasks = path.join(root, "p", ".board", "projects", "1", "tasks");
    mkdirSync(tasks, { recursive: true }); writeFileSync(path.join(root, "p", "GOALS.md"), "# p\n");
    const gate = new ChangeGate(1000), before = fingerprint(taskFolders(root, "p"));
    expect(gate.changed("p", before, 0)).toBe(true);
    gate.mark("p", before, 0);
    expect(gate.changed("p", before, 500)).toBe(false);
    expect(gate.changed("p", before, 1000)).toBe(true);
    writeFileSync(path.join(tasks, "a.tmp"), "{}"); renameSync(path.join(tasks, "a.tmp"), path.join(tasks, "a.json"));
    expect(gate.changed("p", fingerprint(taskFolders(root, "p")), 500)).toBe(true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
