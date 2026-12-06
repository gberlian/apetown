import assert from "node:assert/strict";
import { expect, test } from "bun:test";
import { toolTitle, commandTitle } from "./chat-view.ts";
import { callTitle } from "./runner.tsx";
import { HarnessTools } from "./tools.tsx";

test("every harness tool asks the model for a short description", () => {
  const tools = ((HarnessTools() as any).children ?? []) as any[];
  expect(tools.length).toBeGreaterThan(20);
  for (const t of tools) {
    const params = ([] as any[]).concat(t.children ?? t.props?.children ?? []);
    const d = params.find((p) => (p?.name ?? p?.props?.name) === "description");
    expect({ tool: t.name ?? t.props?.name, has: !!d }).toEqual({ tool: t.name ?? t.props?.name, has: true });
  }
});

test("the model's own description is the step title", () => {
  expect(callTitle({ command: "bun test", description: "  run the clock\n tests " })).toEqual({ title: "run the clock tests" });
  expect(callTitle({ command: "bun test" })).toEqual({});
  expect(toolTitle("run", '{"command":"x"}', "run the clock tests")).toBe("Run the clock tests");
  expect(toolTitle("run", '{"command":"x","description":"Check the board answers"}')).toBe("Check the board answers");
  // args cut at 8000 characters no longer parse; the description still comes through
  expect(toolTitle("write_file", '{"path":"D:/a/notes.md","description":"Write the change note","content":"abc')).toBe("Write the change note");
  expect(toolTitle("write_file", '{"path":"D:/a/notes.md","content":"abc')).toBe("Write notes.md");
});

test("old turns get a specific title from their input", () => {
  expect(commandTitle("cd D:/src/clock && bun test test/clock.test.ts")).toBe("Run the clock tests");
  expect(commandTitle("git -C D:/src/ray-board log --oneline -8")).toBe("Check the ray-board history");
  expect(commandTitle('git commit -m "Serve the timer page"')).toBe("Commit: Serve the timer page");
  expect(commandTitle('grep -rn "Run a command" src/')).toBe('Search for "Run a command"');
  expect(commandTitle("sed -n 1,40p D:/projects/x/GOALS.md")).toBe("Read GOALS.md");
  expect(commandTitle("curl -s http://localhost:5195/board/api/x | head")).toBe("Call localhost:5195/board/api/x");
  expect(toolTitle("status_write", '{"body":"x"}')).toBe("Rewrite the status doc");
  expect(toolTitle("card_mark", '{"result":3,"card":"Serve the page","mark":"done"}')).toBe("Mark done: Serve the page");
  expect(toolTitle("read_file", '{"path":"D:/projects/x/GOALS.md","offset":40,"limit":20}')).toBe("Read GOALS.md lines 40-59");
  expect(toolTitle("plan_task", '{"role":"dev","title":"serve the timer page"}')).toBe("Plan task for dev: serve the timer page");
});


test("project startup is hidden while owner text remains visible", async () => {
  const { splitMessage } = await import("./chat-view.ts");
  const oldStart = "start: the board is empty; its vision and purpose are set. Add result 1 with one result_add call.";
  assert.deepEqual(splitMessage("## From the owner\n" + oldStart), { text: "", events: [] });
  assert.deepEqual(splitMessage("## Since the last turn\n- 2026-12-04 10:00 start (new-project): "), { text: "", events: [] });
  assert.equal(splitMessage("## From the owner\n- 2026-12-04 10:00 owner: " + oldStart + "\n- 2026-12-04 10:01 owner: Please run the check").text, "Please run the check");
});

test("earlier workspace conversation: the owner's messages and the agent's replies, read-only, without failed or empty turns", async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const path = await import("node:path");
  const { earlierConversation } = await import("./chat-view.ts");
  const root = mkdtempSync(path.join(tmpdir(), "earlier-"));
  try {
    mkdirSync(path.join(root, "space", ".board", "harness"), { recursive: true });
    const rows = [
      { at: "2026-12-01T08:00:00.000Z", message: "## From the owner\nhello", answer: "Hi.\nCards: none" },
      { at: "2026-12-01T09:00:00.000Z", message: "## Since the last turn\n- 2026-12-01 09:00 wake: hourly", answer: "Checked the board." },
      { at: "2026-12-01T10:00:00.000Z", message: "(turn process)", answer: "", reason: "error", error: "boom" },
      { at: "2026-12-01T11:00:00.000Z", message: "(turn stopped)", answer: "" },
    ];
    writeFileSync(path.join(root, "space", ".board", "harness", "turns.jsonl"), rows.map(r => JSON.stringify(r)).join("\n") + "\n");
    const out = earlierConversation(root, "space");
    expect(out.total).toBe(2);
    expect(out.turns).toEqual([
      { at: "2026-12-01T08:00:00.000Z", owner: "hello", answer: "Hi." },
      { at: "2026-12-01T09:00:00.000Z", owner: "", answer: "Checked the board." },
    ]);
    expect(earlierConversation(root, "missing").turns).toEqual([]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
