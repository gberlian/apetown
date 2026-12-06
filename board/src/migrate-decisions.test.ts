import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { migrateDecisions } from "./migrate-decisions.ts";

test("decisions without a project move into the card's project, else the first project; backed up; rerunnable", () => {
  const root = mkdtempSync(path.join(tmpdir(), "migrate-decisions-")), ws = path.join(root, "ws");
  try {
    mkdirSync(path.join(ws, "decisions", "pending"), { recursive: true });
    mkdirSync(path.join(ws, "decisions", "answered"), { recursive: true });
    writeFileSync(path.join(ws, "GOALS.md"), [
      "# ws", "", "## 1. Board", "- **Result:** fast", "- **Plan:**", "  - [~] * Faster (session, 1h)", "",
      "## 2. Relay", "- **Result:** cheap", "- **Plan:**", "  - [~] * Cheaper (session, 1h)", "    decision: d-20261201T000000-bbbbbbbbbb", "",
    ].join("\n"));
    const d = (id: string, extra = {}) => JSON.stringify({ id, title: "Q", question: "?", options: [{ key: "a", label: "A" }], allowNote: true, createdAt: "2026-12-01T00:00:00Z", ...extra });
    writeFileSync(path.join(ws, "decisions", "pending", "d-20261201T000000-aaaaaaaaaa.json"), d("d-20261201T000000-aaaaaaaaaa"));
    writeFileSync(path.join(ws, "decisions", "pending", "d-20261201T000000-bbbbbbbbbb.json"), d("d-20261201T000000-bbbbbbbbbb"));
    writeFileSync(path.join(ws, "decisions", "answered", "d-20261201T000000-cccccccccc.json"), d("d-20261201T000000-cccccccccc", { project: "2" }));
    writeFileSync(path.join(ws, "decisions", "answered", "d-20261201T000000-cccccccccc.answer.json"), "{}");
    const dry = migrateDecisions(root, "ws", { dry: true });
    assert.equal(dry.changed.length, 2);
    assert.equal(dry.backup, undefined);
    const report = migrateDecisions(root, "ws");
    const read = (area: string, id: string) => JSON.parse(readFileSync(path.join(ws, "decisions", area, id + ".json"), "utf8"));
    assert.equal(read("pending", "d-20261201T000000-aaaaaaaaaa").project, "1");
    assert.ok(existsSync(path.join(report.backup!, "pending", "d-20261201T000000-aaaaaaaaaa.json")));
    assert.equal(read("pending", "d-20261201T000000-bbbbbbbbbb").project, "2");
    assert.equal(read("answered", "d-20261201T000000-cccccccccc").project, "2");
    assert.deepEqual(migrateDecisions(root, "ws").changed, []);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
