/** Who does a project's tasks (owner, 1 Dec: "assigns it to the dev role ... by default the opus-5.5 model itself").
 * .board/roles.json maps a role to its executor:
 *   { "dev": { "provider": "claude", "model": "claude-opus-5-5" }, "research": ["chatgpt"] }
 * An object with provider "claude" or "codex" is run by the board's built-in executor (executor.ts). An array of
 * worker ids (the older format) or { "provider": "chatgpt" } belongs to an external worker that polls the tasks. */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { atomicWrite } from "./tasks.ts";

export type RoleSpec = { provider: "claude" | "codex"; model: string } | { provider: "external"; workers: string[] };
export const DEFAULT_MODEL = "claude-opus-5-5";
export const DEFAULT_ROLES: Record<string, RoleSpec> = { dev: { provider: "claude", model: DEFAULT_MODEL } };
/** Projects made before roles.json existed sent their tasks to these roles, served by the ChatGPT worker. */
const LEGACY: Record<string, RoleSpec> = { coder: { provider: "external", workers: ["chatgpt"] }, research: { provider: "external", workers: ["chatgpt"] }, review: { provider: "external", workers: ["chatgpt"] } };

export const validRoleName = (r: unknown): r is string => typeof r === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/.test(r);
const validModel = (m: unknown): m is string => typeof m === "string" && /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,99}$/.test(m);
export const rolesFile = (projectDir: string) => path.join(projectDir, ".board", "roles.json");

function parse(name: string, v: unknown): RoleSpec {
  if (Array.isArray(v) && v.length && v.every((x) => typeof x === "string" && x)) return { provider: "external", workers: [...new Set(v as string[])] };
  const o = v as Record<string, unknown> | null;
  if (o && typeof o === "object") {
    if (o.provider === "claude" || o.provider === "codex") return { provider: o.provider, model: validModel(o.model) ? o.model : o.provider === "claude" ? DEFAULT_MODEL : "" };
    if (o.provider === "chatgpt") return { provider: "external", workers: ["chatgpt"] };
  }
  throw new Error(`invalid executor for role ${name}`);
}

/** The project's roles; a missing file means the defaults (dev on the built-in executor, plus the legacy ChatGPT roles). */
export function readRoles(projectDir: string): Record<string, RoleSpec> {
  const f = rolesFile(projectDir);
  if (!existsSync(f)) return { ...DEFAULT_ROLES, ...LEGACY };
  const raw = JSON.parse(readFileSync(f, "utf8"));
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("invalid roles.json");
  const out: Record<string, RoleSpec> = {};
  for (const [name, v] of Object.entries(raw)) if (validRoleName(name)) out[name] = parse(name, v);
  return out;
}

export const builtIn = (spec: RoleSpec | undefined): spec is { provider: "claude" | "codex"; model: string } => !!spec && spec.provider !== "external";

function serialize(spec: RoleSpec): unknown {
  return spec.provider === "external" ? (spec.workers.length === 1 && spec.workers[0] === "chatgpt" ? ["chatgpt"] : spec.workers) : { provider: spec.provider, model: spec.model };
}

/** Sets one role (null removes it). A model id from the relay catalog ("codex:gpt-5.6-sol") picks its provider. */
export function setRole(projectDir: string, role: string, choice: { provider?: string; model?: string } | null): Record<string, RoleSpec> {
  if (!validRoleName(role)) throw new Error("role: letters, digits, - and _ (up to 40)");
  const roles = readRoles(projectDir);
  if (choice === null) delete roles[role];
  else {
    let provider = choice.provider, model = String(choice.model ?? "");
    if (model.startsWith("codex:")) { provider = "codex"; model = model.slice(6); }
    else if (!provider && model.startsWith("claude-")) provider = "claude";
    if (provider === "chatgpt") roles[role] = { provider: "external", workers: ["chatgpt"] };
    else if (provider === "claude" || provider === "codex") {
      if (!validModel(model)) throw new Error("choose a model");
      roles[role] = { provider, model };
    } else throw new Error("provider must be claude, codex or chatgpt");
  }
  mkdirSync(path.dirname(rolesFile(projectDir)), { recursive: true });
  atomicWrite(rolesFile(projectDir), JSON.stringify(Object.fromEntries(Object.entries(roles).map(([k, v]) => [k, serialize(v)])), null, 2) + "\n");
  return roles;
}
