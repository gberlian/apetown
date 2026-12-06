import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { combine, drain, enqueue, pending } from "./inbox.ts";
import { Confined, executeTool } from "./tool-execution.ts";

function project() {
  const root = mkdtempSync(path.join(tmpdir(), "harness-")), ray = path.join(root, "alpha");
  mkdirSync(ray, { recursive: true }); writeFileSync(path.join(ray, "README.md"), "# alpha\n"); return root;
}

test("messages that arrive during a turn become one next message, the owner's first; scheduled ones wait", () => {
  const root = project(), now = Date.parse("2026-11-30T10:00:00Z");
  enqueue(root, "alpha", { at: "2026-11-30T09:59:00Z", kind: "handoff", text: "job-a landed", ref: "job-a" });
  enqueue(root, "alpha", { at: "2026-11-30T09:59:10Z", kind: "owner", text: "first" });
  enqueue(root, "alpha", { at: "2026-11-30T09:59:20Z", kind: "owner", text: "second" });
  enqueue(root, "alpha", { at: "2026-11-30T09:59:30Z", kind: "owner", text: "tomorrow", notBefore: "2026-12-01T00:00:00Z" });
  const items = drain(root, "alpha", now);
  assert.deepEqual(items.map((i) => i.text), ["job-a landed", "first", "second"]);
  const msg = combine(items);
  assert.ok(msg.indexOf("From the owner") < msg.indexOf("Since the last turn"));
  assert.ok((msg).includes("first")); assert.ok((msg).includes("second")); assert.ok((msg).includes("job-a landed"));
  assert.deepEqual(pending(root, "alpha", now), []);
  assert.deepEqual(pending(root, "alpha", Date.parse("2026-12-01T01:00:00Z")).map((i) => i.text), ["tomorrow"]);
});

test("tools stay inside the project and its repos", async () => {
  const root = project(), c = new Confined(root, "alpha");
  const call = (name: string, args: Record<string, unknown>) => executeTool(c, { id: "1", name, args } as any);
  assert.equal((await call("write_file", { path: "notes/a.txt", content: "hello" })).isError, undefined);
  assert.ok(((await call("read_file", { path: "notes/a.txt" })).content).includes("hello"));
  assert.equal((await call("read_file", { path: "../../etc/passwd" })).isError, true);
  assert.equal((await call("edit_file", { path: "notes/a.txt", old: "missing", new: "x" })).isError, true);
  assert.ok(((await call("edit_file", { path: "notes/a.txt", old: "hello", new: "bye" })).content).includes("edited"));
  assert.ok(((await call("read_file", { path: "notes/a.txt" })).content).includes("bye"));
  assert.match((await call("run", { command:"sleep 1", timeout_ms:100 })).content, /exit 124/);
  // Owner 6 Dec: the model picks the timeout in seconds; the result gives the elapsed time and names a timeout as one.
  const slow = await call("run", { command:"sleep 2", timeout_seconds:0.3 });
  assert.equal(slow.isError, true);
  assert.match(slow.content, /^exit 124 · timed out after \d+\.\d s: the command reached its 0\.3 s timeout/);
  assert.match((await call("run", { command:"echo hi", timeout_seconds:30 })).content, /^exit 0 · \d+\.\d s\nhi/);
  assert.match((await call("run", { command:"echo hi", timeout_seconds:3600 })).content, /timeout_seconds must be a positive number up to 1800/);
});

test("commands the harness runs do not inherit its jsx-ai settings", async () => {
  const root = project(), c = new Confined(root, "alpha");
  process.env.JSX_AI_PROMPT_CACHE = "1";
  const r = await executeTool(c, { id: "2", name: "run", args: { command: "echo cache=${JSX_AI_PROMPT_CACHE:-unset}" } } as any);
  delete process.env.JSX_AI_PROMPT_CACHE;
  assert.ok((r.content).includes("cache=unset"));
});
