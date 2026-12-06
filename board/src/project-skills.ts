/** Skills a project's agent uses, and the defaults new projects start with (owner, 2 Dec: tabs Chat, Skills, Docs,
 * Decisions, Workers; Settings holds "Defaults for new projects").
 *
 * - The skills folder (~/.claude/skills, or RAY_BOARD_SKILLS_DIR) lists what exists: each `<name>/SKILL.md` with a
 *   `name:` and `description:` in its frontmatter.
 * - The defaults live in the shared settings file (~/.ray/settings.json) as `skillDefaults: {name: on}` and
 *   `roleDefaults: {role: {provider, model}}`. Until the owner saves them, SEED_SKILLS are on.
 * - A project's own choices live in `<project>/.board/skills.json` as `{name: on}` and win over the defaults.
 *
 * `enabledSkills(projectDir)` is what the agent's prompt should load. */
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { readSettings, settingsFile } from "./settings.ts";
import { atomicWrite } from "./harness/tasks.ts";
import { DEFAULT_ROLES, type RoleSpec } from "./harness/roles.ts";

export type SkillInfo = { name: string; description: string };
export type ProjectSkill = SkillInfo & { on: boolean; source: "default" | "project"; missing?: boolean };
export type RoleDefault = { provider: "claude" | "codex" | "chatgpt"; model: string };

/** Until defaults are saved, every skill in the skills folder is on for new projects. */
export const SEED_SKILLS: readonly string[] = [];
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export function skillsDir(env = process.env): string {
  return env.RAY_BOARD_SKILLS_DIR ?? path.join(env.HOME ?? env.USERPROFILE ?? homedir(), ".claude", "skills");
}

function frontmatter(text: string): Record<string, string> {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  const out: Record<string, string> = {};
  if (!m) return out;
  for (const line of m[1]!.split(/\r?\n/)) {
    const kv = /^([A-Za-z_-]+):\s*(.*)$/.exec(line);
    if (kv) out[kv[1]!] = kv[2]!.trim().replace(/^["']|["']$/g, "");
  }
  return out;
}
/** One plain line: the first sentence of the description, at most 140 characters. */
export function oneLine(description: string): string {
  const s = description.replace(/\s+/g, " ").trim();
  const first = /^(.+?[.!?])(\s|$)/.exec(s)?.[1] ?? s;
  return first.length > 140 ? first.slice(0, 139).trimEnd() + "…" : first;
}

let folderCache: { dir: string; at: number; list: SkillInfo[] } | null = null;
/** After a skill is installed, archived or deleted. */
export function clearSkillCache() { folderCache = null; }
export function folderSkills(dir = skillsDir()): SkillInfo[] {
  if (folderCache && folderCache.dir === dir && Date.now() - folderCache.at < 60_000) return folderCache.list;
  let list: SkillInfo[] = [];
  try {
    list = readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const file = path.join(dir, e.name, "SKILL.md");
      if (!existsSync(file)) return [];
      try {
        const fm = frontmatter(readFileSync(file, "utf8"));
        const name = fm.name && NAME.test(fm.name) ? fm.name : e.name;
        return [{ name, description: oneLine(fm.description ?? "") }];
      } catch { return []; }
    }).sort((a, b) => a.name.localeCompare(b.name));
  } catch {}
  folderCache = { dir, at: Date.now(), list };
  return list;
}

const bools = (v: unknown): Record<string, boolean> => {
  const out: Record<string, boolean> = {};
  if (v && typeof v === "object" && !Array.isArray(v)) for (const [k, x] of Object.entries(v)) if (NAME.test(k) && typeof x === "boolean") out[k] = x;
  return out;
};

function workspaceSettingsEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const root = env.APETOWN_WORKSPACE_ROOT;
  return root ? { ...env, RAY_SETTINGS: path.join(root, ".board", "defaults.json") } : env;
}

export function skillDefaults(env = process.env): Record<string, boolean> {
  const s = readSettings(workspaceSettingsEnv(env)) as any;
  if (s && s.skillDefaults) return bools(s.skillDefaults);
  return Object.fromEntries([...SEED_SKILLS, ...folderSkills(skillsDir(env)).map((s) => s.name)].map((n) => [n, true]));
}
export function roleDefaults(env = process.env): Record<string, RoleDefault> {
  const s = readSettings(workspaceSettingsEnv(env)) as any, out: Record<string, RoleDefault> = {};
  const raw = s?.roleDefaults && typeof s.roleDefaults === "object" ? s.roleDefaults : null;
  if (raw) for (const [role, v] of Object.entries(raw as Record<string, any>)) {
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/.test(role) || !v) continue;
    if (v.provider === "chatgpt") out[role] = { provider: "chatgpt", model: "chatgpt" };
    else if ((v.provider === "claude" || v.provider === "codex") && typeof v.model === "string" && v.model) out[role] = { provider: v.provider, model: v.model };
  }
  if (Object.keys(out).length) return out;
  return Object.fromEntries(Object.entries(DEFAULT_ROLES).map(([r, s]) => [r, s.provider === "external" ? { provider: "chatgpt", model: "chatgpt" } : { provider: s.provider, model: s.model }]));
}
/** roles.json content for a new project, from the defaults. */
export function newProjectRoles(env = process.env): Record<string, RoleSpec | { provider: "chatgpt" }> {
  return Object.fromEntries(Object.entries(roleDefaults(env)).map(([r, d]) => [r, d.provider === "chatgpt" ? { provider: "chatgpt" as const } : { provider: d.provider, model: d.model.replace(/^codex:/, "") }]));
}
export function writeDefaults(patch: { skills?: unknown; roles?: unknown }, env = process.env): void {
  const file = settingsFile(workspaceSettingsEnv(env)), cur = (readSettings(workspaceSettingsEnv(env)) ?? {}) as any;
  const next = { ...cur };
  if (patch.skills !== undefined) next.skillDefaults = { ...skillDefaults(env), ...bools(patch.skills) };
  if (patch.roles !== undefined) {
    const roles: Record<string, RoleDefault> = { ...roleDefaults(env) };
    for (const [role, v] of Object.entries((patch.roles ?? {}) as Record<string, any>)) {
      if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/.test(role)) throw new Error("bad role name");
      if (v === null) { delete roles[role]; continue; }
      const provider = v?.provider ?? (v?.model === "chatgpt" ? "chatgpt" : String(v?.model ?? "").startsWith("codex:") ? "codex" : "claude");
      if (provider === "chatgpt") roles[role] = { provider, model: "chatgpt" };
      else if ((provider === "claude" || provider === "codex") && typeof v?.model === "string" && /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,99}$/.test(v.model)) roles[role] = { provider, model: v.model };
      else throw new Error("bad model for " + role);
    }
    next.roleDefaults = roles;
  }
  mkdirSync(path.dirname(file), { recursive: true });
  atomicWrite(file, JSON.stringify(next, null, 2) + "\n");
}

export const skillsFile = (projectDir: string) => path.join(projectDir, ".board", "skills.json");
function projectChoices(projectDir: string): Record<string, boolean> {
  try { return bools(JSON.parse(readFileSync(skillsFile(projectDir), "utf8"))); } catch { return {}; }
}
/** The project's skills: every skill in the skills folder (plus any it chose that left the folder), alphabetical,
 * each on or off (owner, 2 Dec: one list with a switch per skill, no "add"). */
export function projectSkills(projectDir: string, env = process.env): { skills: ProjectSkill[] } {
  const folder = folderSkills(skillsDir(env)), byName = new Map(folder.map((s) => [s.name, s]));
  const defaults = skillDefaults(env), own = projectChoices(projectDir);
  const names = new Set([...folder.map((s) => s.name), ...Object.keys(defaults).filter((n) => defaults[n]), ...Object.keys(own)]);
  const skills = [...names].map((name) => ({
    name, description: byName.get(name)?.description ?? "", on: own[name] ?? defaults[name] ?? false,
    source: name in own ? "project" as const : "default" as const, ...(byName.has(name) ? {} : { missing: true }),
  })).sort((a, b) => a.name.localeCompare(b.name));
  return { skills };
}
export function enabledSkills(projectDir: string, env = process.env): string[] {
  return projectSkills(projectDir, env).skills.filter((s) => s.on && !s.missing).map((s) => s.name);
}
/** Merge {name: on} into the project's choices; `null` drops a choice back to the default. */
export function setProjectSkills(projectDir: string, patch: Record<string, boolean | null>): void {
  const cur = projectChoices(projectDir);
  for (const [k, v] of Object.entries(patch)) {
    if (!NAME.test(k)) throw new Error("bad skill name");
    if (v === null) delete cur[k]; else if (typeof v === "boolean") cur[k] = v; else throw new Error("on must be true or false");
  }
  mkdirSync(path.dirname(skillsFile(projectDir)), { recursive: true });
  atomicWrite(skillsFile(projectDir), JSON.stringify(cur, null, 2) + "\n");
}

/** GET/PUT /api/rays/<ray>/skills and GET/PUT /api/board/defaults. */
export async function handleSkillsApi(req: Request, root: string, owner: () => boolean, models: () => Promise<unknown[]>, env = process.env): Promise<Response | null> {
  const p = new URL(req.url).pathname;
  const json = (d: unknown, status = 200) => Response.json(d, { status, headers: { "cache-control": "no-store" } });
  const m = /^\/api\/rays\/([\w.-]+)\/skills$/.exec(p);
  if (!m && p !== "/api/board/defaults") return null;
  if (req.method !== "GET" && req.method !== "PUT" && req.method !== "POST") return json({ error: "method not allowed" }, 405);
  if (req.method !== "GET" && !owner()) return json({ error: "owner only" }, 403);
  try {
    if (m) {
      const dir = path.join(root, m[1]!);
      if (m[1]!.startsWith(".") || !existsSync(dir)) return json({ error: "no such project" }, 404);
      if (req.method !== "GET") {
        const b = await req.json().catch(() => null) as any;
        const patch = b && typeof b.name === "string" ? { [b.name]: b.on === undefined ? true : b.on } : b?.skills;
        if (!patch || typeof patch !== "object") return json({ error: "send {name, on} or {skills: {name: on}}" }, 400);
        setProjectSkills(dir, patch);
      }
      return json(projectSkills(dir, env));
    }
    if (req.method !== "GET") {
      const b = await req.json().catch(() => null) as any;
      if (!b || typeof b !== "object") return json({ error: "send {skills} and/or {roles}" }, 400);
      writeDefaults({ skills: b.skills, roles: b.roles }, env);
    }
    const defaults = skillDefaults(env);
    return json({ roles: roleDefaults(env), skills: folderSkills(skillsDir(env)).map((s) => ({ ...s, on: !!defaults[s.name] })), models: await models() });
  } catch (e) { return json({ error: e instanceof Error ? e.message : String(e) }, 400); }
}
