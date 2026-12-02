import { expect, test } from "bun:test";
import { providerStatus } from "./new-project.ts";

test("provider status: Claude falls back from the relay to the login; a silent provider times out", async () => {
  const calls: string[] = [];
  const out = await providerStatus(async (cfg) => {
    calls.push(cfg.provider + ":" + cfg.auth);
    if (cfg.provider === "codex") return new Promise(() => {});
    return cfg.auth === "oauth" ? { ok: true, model: "claude-x", detail: "answered" } : { ok: false, model: "claude-x", detail: "relay down" };
  }, 50);
  expect(calls).toEqual(["claude:relay", "codex:oauth", "claude:oauth"]);
  expect(out).toEqual([
    { provider: "claude", auth: "oauth", ok: true, model: "claude-x", detail: "answered" },
    { provider: "codex", auth: "oauth", ok: false, model: "", detail: "no answer in 0 s" },
  ]);
});
