/** Skills the harness agent may open (owner, 2 Dec). Which are on comes from the Skills tab (project-skills.ts: the
 * project's .board/skills.json over the defaults for new projects); the context lists the enabled ones with their
 * descriptions, and skill_read returns one SKILL.md and the names of its other files. */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { enabledSkills as enabledNamesFor, skillsDir } from "../project-skills.ts";
import path from "node:path";

export type Skill = { name: string; description: string; dir: string };
export const skillsRoot = () => skillsDir();

function frontmatter(text: string): Record<string, string> {
  const m = text.match(/^﻿?---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return {};
  const out: Record<string, string> = {};
  let key = "";
  for (const line of m[1]!.split(/\r?\n/)) {
    const kv = line.match(/^([\w-]+):\s*(.*)$/);
    if (kv) { key = kv[1]!; out[key] = kv[2]!.replace(/^["']|["']$/g, "").replace(/^[>|]-?$/, ""); }
    else if (key && /^\s+\S/.test(line)) out[key] = (out[key] ? out[key] + " " : "") + line.trim();
  }
  return out;
}

export function allSkills(root = skillsRoot()): Skill[] {
  let names: string[] = [];
  try { names = readdirSync(root); } catch { return []; }
  return names.sort().flatMap((name) => {
    const dir = path.join(root, name), f = path.join(dir, "SKILL.md");
    try { if (!statSync(dir).isDirectory() || !existsSync(f)) return []; } catch { return []; }
    const fm = frontmatter(readFileSync(f, "utf8"));
    return [{ name: fm.name && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(fm.name) ? fm.name : name, description: (fm.description ?? "").replace(/\s+/g, " ").trim(), dir }];
  });
}

export function enabledSkills(projectDir: string, root = skillsRoot()): Skill[] {
  const on = new Set(enabledNamesFor(projectDir));
  return allSkills(root).filter((s) => on.has(s.name));
}

export function skillsContext(projectDir: string, root = skillsRoot()): string {
  const list = enabledSkills(projectDir, root);
  if (!list.length) return "none enabled";
  return list.map((s) => `- ${s.name}: ${s.description.length > 300 ? s.description.slice(0, 300) + "…" : s.description || "(no description)"}`).join("\n");
}

function files(dir: string, base = dir, out: string[] = []): string[] {
  for (const n of readdirSync(dir).sort()) {
    if (n === "node_modules" || n.startsWith(".git")) continue;
    const f = path.join(dir, n);
    if (statSync(f).isDirectory()) files(f, base, out); else out.push(path.relative(base, f).split(path.sep).join("/"));
    if (out.length > 200) break;
  }
  return out;
}

/** SKILL.md of one enabled skill, and its other files (absolute folder given, so read_file can open them). */
export function skillRead(projectDir: string, name: string, root = skillsRoot(), file?: string): string {
  const n = String(name ?? "").trim();
  if (!/^[\w.:-]+$/.test(n)) throw new Error("give a skill name from the Skills list");
  const s = allSkills(root).find((x) => x.name === n);
  if (!s) throw new Error(`no skill ${n}; the enabled skills are: ${enabledSkills(projectDir, root).map((x) => x.name).join(", ") || "none"}`);
  if (!enabledSkills(projectDir, root).some((x) => x.name === n)) throw new Error(`skill ${n} is switched off for this project (Skills tab)`);
  const others = files(s.dir).filter((f) => f !== "SKILL.md");
  if (file && file !== "SKILL.md") {
    const rel = String(file).split("\\").join("/");
    if (!others.includes(rel)) throw new Error(`skill ${n} has no file ${file}; its files: ${others.join(", ") || "none"}`);
    const t = readFileSync(path.join(s.dir, rel), "utf8");
    return t.length > 60_000 ? t.slice(0, 60_000) + "\n…(cut)" : t;
  }
  const text = readFileSync(path.join(s.dir, "SKILL.md"), "utf8");
  return `${text.length > 60_000 ? text.slice(0, 60_000) + "\n…(cut)" : text}\n\n---\nSkill folder: ${s.dir.split(path.sep).join("/")}\nOther files (open one with skill_read and file): ${others.length ? others.join(", ") : "none"}`;
}
