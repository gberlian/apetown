import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { historySearch, historyIndexPath, updateHistoryIndex } from "./history-search.ts";

const workspace = mkdtempSync(path.join(tmpdir(), "history-search-"));
afterAll(() => rmSync(workspace, { recursive: true, force: true }));
const chats = path.join(workspace, ".board", "harness", "chats");

function chat(id: string, title: string, projectId?: string) {
  mkdirSync(path.join(chats, id, "turns"), { recursive: true });
  writeFileSync(path.join(chats, id, "chat.json"), JSON.stringify({ id, title, projectId }));
}
function turn(chatId: string, id: string, at: string, text: string, answer: string, events: object[] = [], extra: object = {}) {
  const dir = path.join(chats, chatId, "turns");
  writeFileSync(path.join(dir, id + ".json"), JSON.stringify({ id, at, text, answer, endedAt: at.replace(":00.", ":30."), ...extra }));
  if (events.length) writeFileSync(path.join(dir, id + ".jsonl"), events.map(e => JSON.stringify(e)).join("\n") + "\n");
}

chat("c1", "jsx-ai", "2");
turn("c1", "t1", "2026-12-07T01:00:00.000Z", "Checks live on the board, never in GOALS.md cards", "Understood.", [
  { kind: "start", id: "a", step: 0, at: "2026-12-07T01:00:05.000Z", name: "run", input: { command: "bun test" } },
  { kind: "end", id: "a", at: "2026-12-07T01:00:07.000Z", durationMs: 2000, output: "Ran 217 tests across 38 files.", failed: false },
  { kind: "start", id: "m", at: "2026-12-07T01:00:20.000Z", name: "merge", input: { project: "2" } },
  { kind: "end", id: "m", at: "2026-12-07T01:00:21.000Z", durationMs: 900, output: "Merged into master", failed: false },
]);
turn("c1", "t2", "2026-12-07T02:00:00.000Z", "now fix the readme", "", [
  { kind: "start", id: "b", step: 1, at: "2026-12-07T02:00:05.000Z", name: "run", input: { command: "cat README.md" } },
  { kind: "end", id: "b", at: "2026-12-07T02:00:06.000Z", durationMs: 1000, output: "# jsx-ai", failed: true },
], { error: "Stopped: the owner pressed Stop" });
writeFileSync(path.join(chats, "c1", "turn-checks.json"), JSON.stringify({ checked: "t2", at: "2026-12-07T02:01:00.000Z", results: [{ name: "Card: nice readme", pass: false, line: "README has 1 problem(s)" }] }));
chat("c2", "other project", "3");
turn("c2", "u1", "2026-12-07T03:00:00.000Z", "where do checks live for project three?", "In its repository.");
const scope = { workspace, chatId: "c1", projectId: "2" };

test("text mode finds the owner's exact words with turn, time and speaker", () => {
  const out = historySearch(scope, { pattern: "checks live" });
  expect(out).toContain("1 match(es)");
  expect(out).toContain("[jsx-ai · turn 1 · 2026-12-07 01:00 UTC · owner]");
  expect(out).toContain("Checks live on the board, never in GOALS.md cards");
  expect(out).not.toContain("project three"); // other project's chat is out of scope by default
  const all = historySearch(scope, { pattern: "checks live", all_chats: true });
  expect(all).toContain("2 match(es)");
  expect(all).toContain("other project · turn 1");
});

test("text mode searches tool inputs and outputs, filters by kind, and reports no match", () => {
  expect(historySearch(scope, { pattern: "217 tests" })).toContain("tool result run output");
  expect(historySearch(scope, { pattern: "cat README" })).toContain("turn 2");
  expect(historySearch(scope, { pattern: "readme", kinds: "owner" })).toContain("now fix the readme");
  expect(historySearch(scope, { pattern: "readme", kinds: "owner" })).not.toContain("check");
  expect(historySearch(scope, { pattern: "zebra" })).toStartWith("No match");
  expect(() => historySearch(scope, { pattern: "(" })).toThrow(/Bad pattern/);
});

test("sql mode queries the derived index, scoped to the project by default", () => {
  const owner = historySearch(scope, { sql: "SELECT turn, kind, input FROM events WHERE kind='owner' ORDER BY at" });
  expect(owner).toContain("2 row(s)");
  expect(owner).toContain('"input":"Checks live on the board, never in GOALS.md cards"');
  const kinds = historySearch(scope, { sql: "SELECT kind, count(*) n FROM events GROUP BY kind ORDER BY kind" });
  for (const k of ["check", "merge", "owner", "reply", "stop", "tool_end", "tool_start"]) expect(kinds).toContain(`"kind":"${k}"`);
  const merge = historySearch(scope, { sql: "SELECT exit, ms, output FROM events WHERE kind='merge'" });
  expect(merge).toContain('{"exit":0,"ms":900,"output":"Merged into master"}');
  expect(historySearch(scope, { sql: "SELECT count(*) n FROM events WHERE chat='c2'" })).toContain('"n":0');
  expect(historySearch(scope, { sql: "SELECT count(*) n FROM events WHERE chat='c2'", all_chats: true })).toContain('"n":2');
});

test("the index is rebuilt incrementally: only a changed turn is read again", () => {
  updateHistoryIndex(workspace);
  expect(updateHistoryIndex(workspace).reindexed).toBe(0);
  appendFileSync(path.join(chats, "c1", "turns", "t2.jsonl"), JSON.stringify({ kind: "start", id: "z", step: 2, at: "2026-12-07T02:00:09.000Z", name: "run", input: { command: "echo zebra" } }) + "\n");
  expect(updateHistoryIndex(workspace).reindexed).toBe(1);
  expect(historySearch(scope, { sql: "SELECT count(*) n FROM events WHERE input LIKE '%zebra%'" })).toContain('"n":1');
});

test("sql mode is read-only", () => {
  for (const sql of ["DELETE FROM events", "DROP TABLE events", "INSERT INTO events(chat) VALUES ('x')", "UPDATE events SET kind='x'", "PRAGMA writable_schema=1", "ATTACH 'x.db' AS x"])
    expect(() => historySearch(scope, { sql })).toThrow(/Only one SELECT/);
  expect(() => historySearch(scope, { sql: "SELECT 1; DELETE FROM events" })).toThrow(/one statement/);
  // A WITH that tries to write is refused by SQLite itself (the connection is read-only and query_only).
  expect(() => historySearch(scope, { sql: "WITH x AS (SELECT 1) DELETE FROM main.events" })).toThrow(/SQL error/);
  expect(historySearch(scope, { sql: "SELECT count(*) n FROM main.events" })).not.toContain('"n":0');
  expect(historyIndexPath(workspace)).toEndWith("history.sqlite");
});

test("output is capped", () => {
  const big = historySearch(scope, { sql: "WITH RECURSIVE r(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM r WHERE i<1000) SELECT i, printf('%0500d', i) pad FROM r" });
  expect(big.length).toBeLessThanOrEqual(20_200);
  expect(big).toContain("More than 200");
});
