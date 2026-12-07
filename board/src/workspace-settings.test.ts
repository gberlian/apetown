import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { appendTurnRecord, parseContextFile, renderContextFile } from "jsx-ai";
import { autoCompact } from "./harness/chat-context.ts";
import { DEFAULT_FOLD_TOKENS, DEFAULT_KEEP_TURNS, estimateTokens, handleWorkspaceSettings, midTurnFoldTokens, modelContextWindow, readWorkspaceSettings, workspaceDisplayName, writeWorkspaceSettings, workspaceSettingsFile } from "./workspace-settings.ts";

test("defaults: fold past 20k tokens, keep 8 turns, no display name", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ws-settings-"));
  try {
    assert.deepEqual(readWorkspaceSettings(dir), { foldTokens: 20_000, keepTurns: 8, maxSteps: 100, foldPercent: 90, noProgressSteps: 15 });
    assert.equal(DEFAULT_FOLD_TOKENS, 20_000);
    assert.equal(DEFAULT_KEEP_TURNS, 8);
    assert.equal(estimateTokens("x".repeat(4001)), 1001);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("display name and limits are stored in the workspace's .board settings; bad values are refused", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ws-settings-"));
  try {
    writeWorkspaceSettings(dir, { displayName: "  Apetown ", foldTokens: 30_000, keepTurns: 5 });
    assert.equal(workspaceDisplayName(dir), "Apetown");
    assert.deepEqual(JSON.parse(readFileSync(workspaceSettingsFile(dir), "utf8")), { displayName: "Apetown", foldTokens: 30_000, keepTurns: 5 });
    assert.throws(() => writeWorkspaceSettings(dir, { foldTokens: 10 }), /fold limit/);
    assert.throws(() => writeWorkspaceSettings(dir, { keepTurns: 0 }), /kept in full/);
    assert.throws(() => writeWorkspaceSettings(dir, { maxSteps: 0 }), /Steps per turn/);
    assert.equal(writeWorkspaceSettings(dir, { maxSteps: 60 }).maxSteps, 60);
    assert.throws(() => writeWorkspaceSettings(dir, { displayName: "<b>" }), /name/);
    writeWorkspaceSettings(dir, { displayName: "" });
    assert.equal(workspaceDisplayName(dir), undefined);
    assert.equal(readWorkspaceSettings(dir).foldTokens, 30_000);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the settings route reads for anyone and saves only for the owner", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "ws-settings-"));
  try {
    const url = "http://localhost/api/rays/alpha/settings";
    const put = (owner: boolean, body: unknown) => handleWorkspaceSettings(new Request(url, { method: "PUT", body: JSON.stringify(body) }), root, ["alpha"], () => owner);
    assert.equal((await put(false, { keepTurns: 3 }))!.status, 403);
    assert.equal((await (await put(true, { keepTurns: 3 }))!.json()).keepTurns, 3);
    assert.equal((await put(true, { keepTurns: "many" }))!.status, 400);
    assert.equal((await (await handleWorkspaceSettings(new Request(url), root, ["alpha"], () => false))!.json()).keepTurns, 3);
    assert.equal((await handleWorkspaceSettings(new Request("http://localhost/api/rays/beta/settings"), root, ["alpha"], () => true))!.status, 404);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("a chat context folds by the workspace's token limit and keeps its number of turns", () => {
  let text = renderContextFile({ brief: "Chat: test", memory: "", earlier: "" });
  for (let i = 0; i < 12; i++) text = appendTurnRecord(text, { at: new Date(Date.UTC(2026, 11, 6, 10, i)).toISOString(), message: "question " + i, from: "Owner", reply: "answer " + i + " " + "z".repeat(4000), tools: [] });
  assert.ok(estimateTokens(text) > 12_000 && estimateTokens(text) < 20_000);
  // Under the default 20k tokens: nothing folds.
  assert.equal(parseContextFile(autoCompact(text)).turns.length, 12);
  // A lower limit folds all but the kept turns.
  assert.equal(parseContextFile(autoCompact(text, { foldTokens: 5_000, keepTurns: 3 })).turns.length, 3);
  assert.equal(parseContextFile(autoCompact(text, { foldTokens: 5_000, keepTurns: 8 })).turns.length, 8);
});

test("the mid-turn fold is a share of the model's window, default 90%", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ws-settings-"));
  try {
    assert.equal(modelContextWindow("claude", "claude-sonnet-4-5"), 200_000);
    assert.equal(modelContextWindow("codex", "gpt-5-codex"), 272_000);
    assert.equal(midTurnFoldTokens(readWorkspaceSettings(dir), "claude", "claude-sonnet-4-5"), 180_000);
    assert.equal(writeWorkspaceSettings(dir, { foldPercent: 80 }).foldPercent, 80);
    assert.equal(midTurnFoldTokens(readWorkspaceSettings(dir), "claude", "claude-opus"), 160_000);
    assert.throws(() => writeWorkspaceSettings(dir, { foldPercent: 100 }), /mid-turn fold/);
    assert.throws(() => writeWorkspaceSettings(dir, { foldPercent: 10 }), /mid-turn fold/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
