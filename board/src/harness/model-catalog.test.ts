import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { claudeModels, configForModel, providerOfModel } from "./model-catalog.ts";

test("a chat's model picks its provider: the workspace's own settings, or the other connected provider's (owner 7 Dec)", () => {
  const claude = { provider: "claude" as const, auth: "oauth" as const, model: "" };
  expect(configForModel(claude, "claude-opus-5-5")).toEqual({ ...claude, model: "claude-opus-5-5" });
  expect(configForModel(claude, "gpt-5.6-sol")).toMatchObject({ provider: "codex", auth: "oauth", model: "gpt-5.6-sol" });
  const codex = { provider: "codex" as const, auth: "oauth" as const, model: "gpt-5.6-sol" };
  expect(configForModel(codex).model).toBe("gpt-5.6-sol");
  expect(configForModel(codex, "claude-sonnet-5-5").provider).toBe("claude");
  expect(providerOfModel("Claude-haiku-5-5")).toBe("claude");
});

test("Claude's catalog is read with the Claude Code login and keeps the provider's order", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "apetown-models-"));
  const before = process.env.JSX_AI_CLAUDE_CREDENTIALS;
  try {
    process.env.JSX_AI_CLAUDE_CREDENTIALS = path.join(dir, "c.json");
    writeFileSync(process.env.JSX_AI_CLAUDE_CREDENTIALS, JSON.stringify({ claudeAiOauth: { accessToken: "t" } }));
    let auth = "";
    const fake = (async (_url: string, init: RequestInit) => {
      auth = (init.headers as Record<string, string>).Authorization!;
      return Response.json({ data: [{ id: "claude-opus-5-5", display_name: "Claude Opus 5.5" }, { id: "claude-haiku-5-5" }] });
    }) as unknown as typeof fetch;
    expect(await claudeModels(fake)).toEqual([{ id: "claude-opus-5-5", name: "Claude Opus 5.5" }, { id: "claude-haiku-5-5", name: "claude-haiku-5-5" }]);
    expect(auth).toBe("Bearer t");
  } finally {
    if (before === undefined) delete process.env.JSX_AI_CLAUDE_CREDENTIALS; else process.env.JSX_AI_CLAUDE_CREDENTIALS = before;
    rmSync(dir, { recursive: true, force: true });
  }
});
