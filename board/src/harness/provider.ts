import type { ReplyLanguage } from "./reply-language.ts";
/** Which login a project's turns use (SPEC "One project, one provider"). .board/harness.json:
 * { "provider": "claude" | "codex", "auth": "relay" | "oauth" | "apikey", "model": "..." }.
 * Claude: the Anthropic Messages API, signed with this machine's Claude Code login, straight to Anthropic when auth is
 * "oauth", or through a local relay when auth is "relay" and HARNESS_RELAY_URL names it. Codex: jsx-ai's Codex
 * runtime, which uses the Codex CLI's own ChatGPT login. */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export type HarnessConfig = { provider: "claude" | "codex"; auth: "relay" | "oauth" | "apikey"; model: string; wakeMinutes?: number; wakePrecheck?: "on" | "shadow" | "off"; replyLanguage?: ReplyLanguage; workflow?: "delivery" };
export type Connection = { ok: boolean; model: string; detail: string };

/** The relay for auth "relay": HARNESS_RELAY_URL, else the endpoint Claude Code itself is configured with
 * (ANTHROPIC_BASE_URL in the environment or in ~/.claude/settings.json "env"), so a machine whose Claude Code goes
 * through a relay sends the board's turns the same way without extra settings. */
function relayUrl(): string {
  if (process.env.HARNESS_RELAY_URL) return process.env.HARNESS_RELAY_URL;
  if (process.env.ANTHROPIC_BASE_URL) return process.env.ANTHROPIC_BASE_URL;
  try { const v = JSON.parse(readFileSync(path.join(process.env.CLAUDE_CONFIG_DIR || path.join(process.env.USERPROFILE || process.env.HOME || "", ".claude"), "settings.json"), "utf8"))?.env?.ANTHROPIC_BASE_URL; if (typeof v === "string") return v; } catch {}
  return "";
}
export const RELAY = relayUrl();
export const CLAUDE_DEFAULT = "claude-sonnet-5-5";
/** A ChatGPT login only accepts models in its account's catalog: 30 Nov e2e, through the app server, gpt-5-codex and
 * the CLI's own configured gpt-6.1-sol were refused (model_not_in_accessible_catalog); gpt-5.6-sol answered. */
export const CODEX_DEFAULT = process.env.HARNESS_CODEX_MODEL || "gpt-5.6-sol";
/** Anthropic accepts a Claude Code login only for requests that introduce themselves as Claude Code. */
export const CLAUDE_CODE_LINE = "You are Claude Code, Anthropic's official CLI for Claude.";

export function readConfig(raysRoot: string, ray: string): HarnessConfig | null {
  const f = path.join(raysRoot, ray, ".board", "harness.json");
  if (!existsSync(f)) return null;
  try { const c = JSON.parse(readFileSync(f, "utf8")); return c.provider === "claude" || c.provider === "codex" ? c : null; } catch { return null; }
}

/** Demo fleet 2 Dec: jsx-ai sends max_tokens 4000 by default; a worker writing a report in one write_file call was cut
 * off, the tool arrived with no arguments and the attempt wrote nothing. */
const MAX_OUT = 32_000;
/** Sets the process-wide jsx-ai settings for a Claude call and returns the call options. */
export function callOptions(cfg: HarnessConfig): Record<string, unknown> {
  if (cfg.provider === "codex") return { runtime: "codex", provider: "openai", model: cfg.model || CODEX_DEFAULT };
  process.env.JSX_AI_PROMPT_CACHE = "1";
  if (cfg.auth === "apikey") { delete process.env.JSX_AI_ANTHROPIC_AUTH; delete process.env.JSX_AI_ANTHROPIC_BASE_URL;
    return { model: cfg.model || CLAUDE_DEFAULT, apiKey: process.env.ANTHROPIC_API_KEY ?? "", maxTokens: MAX_OUT }; }
  process.env.JSX_AI_ANTHROPIC_AUTH = "claude-code";
  if (cfg.auth === "relay" && RELAY) process.env.JSX_AI_ANTHROPIC_BASE_URL = RELAY; else delete process.env.JSX_AI_ANTHROPIC_BASE_URL;
  return { model: cfg.model || CLAUDE_DEFAULT, apiKey: "claude-code-login", maxTokens: MAX_OUT };
}

export async function testConnection(cfg: HarnessConfig): Promise<Connection> {
  const { callLLM } = await import("jsx-ai");
  const { jsx } = await import("jsx-ai/jsx-runtime") as any;
  const opts = callOptions(cfg);
  try {
    const prompt = jsx("prompt", { children: [
      jsx("system", { children: `${cfg.provider === "claude" ? CLAUDE_CODE_LINE + " " : ""}Reply with the single word OK.` }),
      jsx("message", { role: "user", children: "Connection test." }),
    ] });
    const r: any = await (callLLM as any)(prompt, opts);
    const text = String(r?.text ?? "").trim();
    return { ok: !!text, model: String(opts.model), detail: text ? `answered "${text.slice(0, 40)}"` : "empty answer" };
  } catch (e) {
    return { ok: false, model: String(opts.model), detail: (e instanceof Error ? e.message : String(e)).slice(0, 300) };
  }
}
