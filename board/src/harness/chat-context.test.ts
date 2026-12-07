import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseContextFile } from "jsx-ai";
import { dropSetupHeader, oldConversation, oldTurnRecord, storedTurnRecord } from "./chat-context.ts";
import { createProjectChat, projectChatFolder, readChatContext, runProjectChatTurn } from "./project-chats.ts";
import { migrateChatContexts } from "./migrate-chat-context.ts";

function workspace() {
  const root = mkdtempSync(path.join(tmpdir(), "apetown-context-"));
  const dir = path.join(root, "museum");
  const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, stdio: "pipe" });
  mkdirSync(path.join(dir, ".board", "harness"), { recursive: true });
  writeFileSync(path.join(dir, ".board", "harness.json"), JSON.stringify({ provider: "claude", auth: "relay", model: "claude-sonnet-5-5" }));
  writeFileSync(path.join(dir, "GOALS.md"), "# Museum\n");
  git("init", "-q"); git("config", "user.name", "T"); git("config", "user.email", "t@localhost"); git("add", "."); git("commit", "-qm", "start");
  return { root, dir };
}

const oldRows = (n: number) => Array.from({ length: n }, (_, i) => JSON.stringify({
  at: new Date(Date.UTC(2026, 11, 1, 8, i)).toISOString(), ms: 2000,
  message: i % 5 === 0 ? "## From the owner\nOwner order " + i : "## Since the last turn\n- 2026-12-01 08:00 wake: hourly",
  answer: "Reply " + i + "\nCards: none", provider: "claude", model: "claude-sonnet-5-5",
  usage: { inputTokens: 100, outputTokens: 20, cacheReadTokens: 900, cacheWriteTokens: 0 },
  steps: [{ tools: [{ name: "run", args: "{\"command\":\"git status\"}", ms: 120, out: "x".repeat(5000) }, { name: "goals", title: "List cards", ms: 3, out: "boom\nmore", error: true }] }],
})).join("\n") + "\n";

test("old workspace turns compact to the newest in full and a short code-written Earlier section", () => {
  const { root, dir } = workspace();
  try {
    const file = path.join(dir, ".board", "harness", "turns.jsonl");
    writeFileSync(file, oldRows(30) + "not json\n");
    const old = oldConversation(file, 4)!;
    expect(old.turns.map(t => t.reply)).toEqual(["Reply 26", "Reply 27", "Reply 28", "Reply 29"]);
    expect(old.earlier).toStartWith("The workspace's earlier conversation (one agent for the whole workspace): 26 turns from 2026-12-01 08:00 UTC to 2026-12-01 08:25 UTC, 6 from the owner and 20 board wake-ups.");
    expect(old.earlier).toContain("- 2026-12-01 08:25 UTC: Owner order 25 → Reply 25");
    const record = oldTurnRecord(JSON.parse(oldRows(1)));
    expect(record).toMatchObject({ from: "Owner", message: "Owner order 0", reply: "Reply 0", tokens: { input: 1000, cached: 900, output: 20 } });
    expect(record.tools).toEqual([
      { name: "run", input: "git status", ok: true, outcome: "ok", ms: 120, outputChars: 5000 },
      { name: "goals", input: "List cards", ok: false, outcome: "error: boom", ms: 3, outputChars: 9 },
    ]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("a chat turn sends one message and folds its record into the context file; the migration is safe to rerun", async () => {
  const { root, dir } = workspace();
  try {
    writeFileSync(path.join(dir, ".board", "harness", "turns.jsonl"), oldRows(3));
    const chat = await createProjectChat(root, "museum", { title: "Welcome sign" });
    const folder = projectChatFolder(root, "museum", chat.id);
    const first = readChatContext(root, "museum", chat.id);
    expect(parseContextFile(first).brief).toBe("");
    expect(first).toStartWith("# Working memory");
    expect(parseContextFile(first).turns).toHaveLength(3);

    const turnId = crypto.randomUUID();
    writeFileSync(path.join(folder, "turns", turnId + ".json"), JSON.stringify({ id: turnId, at: new Date().toISOString(), text: "Draft the sign", pid: process.pid }));
    let seen: unknown;
    await runProjectChatTurn(root, "museum", chat.id, turnId, async ({ history, context, record, recordTrace }) => {
      seen = { history, context };
      record({ kind: "start", id: "t1", step: 0, name: "run", input: { command: "bun test", timeout_seconds: 600 } });
      record({ kind: "end", id: "t1", durationMs: 4200, output: "exit 1 · 4.2 s\nfail", size: 12000, failed: true });
      recordTrace({ model: "claude-sonnet-5-5", provider: "claude", steps: [], ms: 9000, usage: { inputTokens: 300, outputTokens: 50, thinkingTokens: 0, cacheReadTokens: 4000, cacheWriteTokens: 700 } });
      return "Drafted.";
    });
    const { history, context } = seen as { history: { role: string; content: string }[]; context: string };
    expect(history).toHaveLength(1);
    expect(history[0]!.content).toBe(context.trim() + "\n\n# New message from the owner\n\nDraft the sign");
    const after = parseContextFile(readFileSync(path.join(folder, "context.md"), "utf8"));
    expect(after.turns).toHaveLength(4);
    expect(after.turns[3]).toContain("## Turn 4 · ");
    expect(after.turns[3]).toContain("9.0 s · 5.0k in (4.0k cached), 50 out · claude-sonnet-5-5");
    expect(after.turns[3]).toContain("- run `bun test` · error: exit 1 · 4.2 s · 12k chars");
    expect(after.turns[3]).toContain("**Reply:**\n> Drafted.");

    // Rerun: kept as is. Rebuild: backed up first, then written again from the stored turns.
    expect(migrateChatContexts(root, { stamp: "a" }).map(row => row.action)).toEqual(["kept"]);
    const rows = migrateChatContexts(root, { stamp: "b", rebuild: () => true });
    expect(rows[0]).toMatchObject({ action: "rebuilt", turns: 4 });
    const backup = path.join(dir, ".board", "harness", "context-backup", "b", chat.id);
    expect(readdirSync(backup).sort()).toEqual(["chat.json", "context.md", "context.replaced.md"]);
    expect(readFileSync(path.join(folder, "context.md"), "utf8")).toContain("- run `bun test` · error: exit 1 · 4.2 s · 12k chars");
    expect(existsSync(path.join(folder, "working-memory.json"))).toBe(false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("an old file's setup header and Chat-only Brief are dropped; the owner's own brief lines stay", () => {
  const old = "Workspace: coordinator · Project: jsx-ai (ID 2)\nRepository: C:/x · Branch: b · Checkout: C:/y\n\n# Brief\n\nChat: jsx-ai\n\n# Working memory\n\nUses bun.\n\n# Earlier\n\n# Previous turns\n";
  const lean = dropSetupHeader(old);
  expect(lean).toStartWith("# Working memory\n\nUses bun.");
  expect(dropSetupHeader(lean)).toBe(lean);
  const own = old.replace("Chat: jsx-ai", "Chat: jsx-ai\n\nAnswer in one paragraph.");
  expect(parseContextFile(dropSetupHeader(own)).brief).toBe("Answer in one paragraph.");
});
