/** Every model the connected providers offer (owner 7 Dec): Claude's catalog through the relay (or straight from
 * Anthropic with the Claude Code login), and the Codex app server's catalog for the ChatGPT login. A chat may pick a
 * model of either provider; configForModel gives its turn the matching provider settings. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { codexModels } from "./codex-models.ts";
import { CLAUDE_DEFAULT, CODEX_DEFAULT, RELAY, type HarnessConfig } from "./provider.ts";

export type CatalogModel = { id: string; name: string; provider: "claude" | "codex" };
const CLAUDE_BASE = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"];
const credentials = () => process.env.JSX_AI_CLAUDE_CREDENTIALS || `${process.env.USERPROFILE || process.env.HOME}/.claude/.credentials.json`;
type Listed = { id: string; name: string };
type CatalogCache = { claude?: { at: number; models: Listed[] }; codex?: { at: number; models: Listed[] } };
/** Owner 7 Dec: the providers' model lists are read once a day (Settings > Refresh models reads them now), kept on disk
 * in the workspace's .board so a restart does not read them again. An empty answer is retried after 30 s. */
export const CATALOG_TTL = 86_400_000;
const memory = new Map<string, CatalogCache>();
const failed = new Map<string, number>();
export const catalogFile = (root: string, ray: string) => path.join(root, ray, ".board", "model-catalog.json");
function readCache(file: string): CatalogCache {
  const held = memory.get(file);
  if (held) return held;
  let cache: CatalogCache = {};
  try { if (file) cache = JSON.parse(readFileSync(file, "utf8")); } catch {}
  memory.set(file, cache);
  return cache;
}
async function cachedList(file: string, kind: "claude" | "codex", refresh: boolean, load: () => Promise<Listed[]>): Promise<Listed[]> {
  const cache = readCache(file), held = cache[kind], key = file + "|" + kind;
  if (!refresh && held?.models.length && Date.now() - held.at < CATALOG_TTL) return held.models;
  if (!refresh && (failed.get(key) ?? 0) > Date.now()) return held?.models ?? [];
  const models = await load();
  if (!models.length) { failed.set(key, Date.now() + 30_000); return held?.models ?? []; }
  failed.delete(key);
  cache[kind] = { at: Date.now(), models };
  if (file) { try { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify(cache, null, 2) + "\n"); } catch {} }
  return models;
}

export const providerOfModel = (model: string): "claude" | "codex" => /^claude/i.test(model) ? "claude" : "codex";

/** Claude's model list (GET /v1/models), signed the way the board's own Claude turns are; empty when it cannot be read. */
export async function claudeModels(fetcher: typeof fetch = fetch): Promise<{ id: string; name: string }[]> {
  let models: { id: string; name: string }[] = [];
  try {
    // The Claude Code login's token, as jsx-ai signs Claude turns (its authHeaders); never logged.
    const token = JSON.parse(readFileSync(credentials(), "utf8"))?.claudeAiOauth?.accessToken;
    if (typeof token !== "string" || !token) throw Error("no Claude login");
    const headers = { "anthropic-version": "2023-06-01", Authorization: "Bearer " + token, "anthropic-beta": "claude-code-20250219,oauth-2025-04-20", "x-app": "cli" };
    const base = (RELAY || "https://api.anthropic.com").replace(/\/$/, "");
    const response = await fetcher(base + "/v1/models?limit=100", { headers, signal: AbortSignal.timeout(6000) });
    const data = response.ok ? (await response.json() as { data?: { id?: unknown; display_name?: unknown }[] }).data ?? [] : [];
    models = data.flatMap(m => typeof m.id === "string" ? [{ id: m.id, name: typeof m.display_name === "string" ? m.display_name : m.id }] : []);
  } catch {}
  return models;
}

/** All models of the connected providers, Claude first, each list in its provider's own order. `saved` stays listed
 * even when a catalog no longer offers it; RAY_BOARD_MODELS adds others (comma separated). */
export async function modelCatalog(cfg?: Pick<HarnessConfig, "provider"> | null, saved?: unknown, extra = process.env.RAY_BOARD_MODELS ?? "",
  cache: { file?: string; refresh?: boolean } = {}): Promise<CatalogModel[]> {
  const claudeOn = cfg?.provider === "claude" || !!RELAY || existsSync(credentials());
  const file = cache.file ?? "", refresh = !!cache.refresh;
  const [claude, codex] = await Promise.all([claudeOn ? cachedList(file, "claude", refresh, () => claudeModels()) : Promise.resolve([]),
    cachedList(file, "codex", refresh, () => codexModels(refresh))]);
  const entries = new Map<string, CatalogModel>();
  const add = (id: string, name = id) => { if (!entries.has(id)) entries.set(id, { id, name, provider: providerOfModel(id) }); };
  if (claudeOn) { for (const m of claude) add(m.id, m.name); if (!claude.length) CLAUDE_BASE.forEach(id => add(id)); }
  for (const m of codex) add(m.id, m.name);
  if (cfg?.provider === "codex" || codex.length) add(CODEX_DEFAULT);
  for (const id of extra.split(",").map(x => x.trim()).filter(Boolean)) add(id);
  if (typeof saved === "string" && saved && saved !== "default") add(saved);
  return [...entries.values()].sort((a, b) => (a.provider === "claude" ? 0 : 1) - (b.provider === "claude" ? 0 : 1));
}

/** The provider settings a turn with this model needs: the workspace's own when the model is of its provider, else the
 * other provider's sign-in (Claude through the relay when there is one, else the Claude Code login; Codex with the
 * ChatGPT login). */
export function configForModel<T extends HarnessConfig>(cfg: T, model?: string): T {
  const chosen = model || cfg.model || (cfg.provider === "codex" ? CODEX_DEFAULT : CLAUDE_DEFAULT);
  const provider = providerOfModel(chosen);
  if (provider === cfg.provider) return { ...cfg, model: chosen };
  return { ...cfg, model: chosen, provider, auth: provider === "claude" ? (RELAY ? "relay" : "oauth") : "oauth" };
}
