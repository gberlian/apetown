// Model switch (owner, 28 Nov): the relay supplies models, filtered to the project provider.
// A choice is saved in the provider's project-local settings for the next session.
import path from "node:path";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, statSync, writeFileSync, renameSync } from "node:fs";

export type ModelChoice = string;
export type ModelOption = { id: string; name: string; provider?: string };
const validId = (id: unknown): id is string => typeof id === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,199}$/.test(id);

/** Model names belong to the relay/providers, not a board-maintained list. */
export function parseModelCatalog(body: unknown): ModelOption[] {
  const b = body as { models?: unknown; data?: unknown } | null;
  const rows = b?.models ?? b?.data;
  if (!Array.isArray(rows)) throw new Error("Invalid model catalog");
  const seen = new Set<string>();
  return rows.flatMap((row: any) => {
    if (!validId(row?.id) || row.id === "default" || seen.has(row.id)) return [];
    seen.add(row.id);
    return [{ id: row.id, name: typeof (row.name ?? row.display_name) === "string" ? (row.name ?? row.display_name) : row.id,
      ...(typeof row.provider === "string" ? { provider: row.provider } : {}) }];
  });
}
export async function discoverModels(url: string, request: typeof fetch = fetch): Promise<ModelOption[]> {
  const response = await request(url, { signal: AbortSignal.timeout(25000), headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`Model catalog HTTP ${response.status}`);
  return parseModelCatalog(await response.json());
}

export type ProjectProvider = "claude" | "codex";
function providerName(value: string): ProjectProvider | null {
  const name = value.trim().replace(/^[`"']|[`"']$/g, "");
  if (/^(?:anthropic|claude(?:[ -]code)?|anthropic[ -]claude(?:[ -]code)?)$/i.test(name)) return "claude";
  if (/^(?:openai|(?:openai[ -])?codex(?:[ -]cli)?)$/i.test(name)) return "codex";
  return null;
}
export function projectProvider(rayDir: string): ProjectProvider {
  for (const name of ["config.json", "ray.json", ".ray.json", "ray-board.config.json", ".ray/config.json"]) {
    try {
      const c = JSON.parse(readFileSync(path.join(rayDir, name), "utf8"));
      for (const value of [c.provider, c.cli]) if (typeof value === "string") {
        const provider = providerName(value); if (provider) return provider;
      }
    } catch {}
  }
  try {
    const readme = readFileSync(path.join(rayDir, "README.md"), "utf8");
    const explicit = /^(?:\s*[-*]\s+)?\**(?:provider|cli|agent|agent provider)\**\s*:\s*\**([^\n*]+)/im.exec(readme);
    if (explicit) { const provider = providerName(explicit[1]!); if (provider) return provider; }
    if (/\bcodex\b/i.test(readme) && !/\bclaude(?: code)?\b/i.test(readme)) return "codex";
  } catch {}
  if (existsSync(path.join(rayDir, ".codex", "config.toml")) && !existsSync(path.join(rayDir, ".claude", "settings.local.json"))) return "codex";
  return "claude"; // existing board transport is Claude by default
}
export function modelProvider(model: ModelOption): ProjectProvider | null {
  const explicit = model.provider && providerName(model.provider);
  if (explicit) return explicit;
  const id = model.id.replace(/^(?:anthropic|openai)[/:]/i, "");
  if (/^claude(?:[-.]|$)/i.test(id)) return "claude";
  if (/^(?:gpt[-.]|codex(?:[-.]|$)|o[1-9](?:[-.]|$))/i.test(id)) return "codex";
  return null;
}
export function modelsForProject(rayDir: string, models: ModelOption[]): ModelOption[] {
  const provider = projectProvider(rayDir);
  return models.filter(m => modelProvider(m) === provider);
}

export function liveModel(transcript: string): string | null {
  try {
    const size = statSync(transcript).size, n = Math.min(size, 512 * 1024), fd = openSync(transcript, "r");
    let text = "";
    try { const b = Buffer.alloc(n); readSync(fd, b, 0, n, size - n); text = b.toString("utf8"); } finally { closeSync(fd); }
    const lines = text.split("\n");
    for (let i = lines.length - 1; i >= 0; i--) {
      if (!lines[i]!.includes('"model"')) continue;
      try { const e = JSON.parse(lines[i]!); const m = e?.message?.model; if (e.type === "assistant" && typeof m === "string" && !m.startsWith("<")) return m; } catch {}
    }
  } catch {}
  return null;
}

const settingsFile = (rayDir: string) => path.join(rayDir, ".claude", "settings.local.json");

export function savedModel(rayDir: string, provider = projectProvider(rayDir)): ModelChoice {
  if (provider === "codex") {
    try {
      const top = readFileSync(path.join(rayDir, ".codex", "config.toml"), "utf8").split(/^\s*\[/m)[0]!;
      const value = /^\s*model\s*=\s*["']([^"']+)["']/m.exec(top)?.[1];
      return validId(value) ? value : "default";
    } catch { return "default"; }
  }
  try { const m = JSON.parse(readFileSync(settingsFile(rayDir), "utf8")).model; return validId(m) ? m : "default"; }
  catch { return "default"; }
}

export function saveModel(rayDir: string, choice: ModelChoice, provider = projectProvider(rayDir)): void {
  if (provider === "codex") {
    const file = path.join(rayDir, ".codex", "config.toml");
    const content = existsSync(file) ? readFileSync(file, "utf8") : "";
    const section = content.search(/^\s*\[/m), split = section < 0 ? content.length : section;
    let top = content.slice(0, split);
    const modelLine = /^[ \t]*model[ \t]*=.*(?:\r?\n|$)/m;
    if (choice === "default") {
      if (!modelLine.test(top)) return;
      top = top.replace(modelLine, "");
    }
    else if (modelLine.test(top)) top = top.replace(modelLine, `model = ${JSON.stringify(choice)}\n`);
    else top = `model = ${JSON.stringify(choice)}\n` + top;
    mkdirSync(path.dirname(file), {recursive:true});
    writeFileSync(file + ".tmp", top + content.slice(split));
    renameSync(file + ".tmp", file);
    return;
  }
  const file = settingsFile(rayDir);
  let cur: Record<string, unknown> = {};
  if (existsSync(file)) cur = JSON.parse(readFileSync(file, "utf8"));
  if (choice === "default") delete cur.model; else cur.model = choice;
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file + ".tmp", JSON.stringify(cur, null, 2) + "\n");
  renameSync(file + ".tmp", file);
}
