/** Every decision belongs to a project (owner 6 Dec: "no workspace questions view and no legacy code paths"). This
 * migration gives each decision without a project one: the project of the plan card it is linked to, else the
 * workspace's first project. It runs over every workspace under the root, backs up each workspace's decisions folder
 * before changing it (`<workspace>/.board/backups/decisions-<time>/`), and is safe to run again: a decision that
 * already names a project is left alone.
 *
 *   bun src/migrate-decisions.ts [root] [--dry]      root defaults to the board's workspaces root */
import { cpSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { boardProjects } from "./delivery-projects.ts";
import { parseRpm } from "./rpm.ts";
import { projectNames } from "./projects.ts";

export type MigrationReport = { ray: string; firstProject?: string; changed: string[]; skipped?: string; backup?: string };

const AREAS = ["pending", "answered", ""] as const;
const DECISION_FILE = /^d-[\w-]+\.json$/;

export function migrateDecisions(root: string, ray: string, { dry = false, now = new Date() } = {}): MigrationReport {
  const folder = path.join(root, ray), decisions = path.join(folder, "decisions");
  if (!existsSync(decisions)) return { ray, changed: [], skipped: "no decisions" };
  let projects: { id: string }[] = [];
  try { projects = boardProjects(root, ray); } catch { /* no GOALS.md */ }
  const cards = new Map<string, string>();
  try {
    for (const result of parseRpm(readFileSync(path.join(folder, "GOALS.md"), "utf8"), ray).results)
      for (const step of result.steps) if (step.decision && !cards.has(step.decision)) cards.set(step.decision, result.id);
  } catch {}
  const first = projects[0]?.id;
  const todo: { file: string; data: Record<string, unknown>; project: string }[] = [];
  let left = 0;
  for (const area of AREAS) {
    const dir = path.join(decisions, area);
    let names: string[] = [];
    try { names = readdirSync(dir).filter(name => DECISION_FILE.test(name) && !name.endsWith(".answer.json")); } catch { continue; }
    for (const name of names) {
      const file = path.join(dir, name);
      let data: Record<string, unknown>;
      try { if (!statSync(file).isFile()) continue; data = JSON.parse(readFileSync(file, "utf8")); } catch { continue; }
      if (!data || typeof data !== "object" || typeof data.project === "string") continue;
      const project = cards.get(String(data.id ?? name.slice(0, -5))) ?? first;
      if (project && /^[0-9a-f-]{1,36}$/.test(project)) todo.push({ file, data, project }); else left++;
    }
  }
  const skipped = left ? left + " left without a project: the workspace has no project" : undefined;
  if (!todo.length) return { ray, firstProject: first, changed: [], ...(skipped ? { skipped } : {}) };
  let backup: string | undefined;
  if (!dry) {
    backup = path.join(folder, ".board", "backups", "decisions-" + now.toISOString().replace(/[:.]/g, "-"));
    cpSync(decisions, backup, { recursive: true });
    for (const item of todo) writeFileSync(item.file, JSON.stringify({ ...item.data, project: item.project }, null, 2) + "\n");
  }
  return { ray, firstProject: first, changed: todo.map(item => path.basename(item.file, ".json") + " -> " + item.project), backup, ...(skipped ? { skipped } : {}) };
}

if (import.meta.main) {
  const args = process.argv.slice(2), dry = args.includes("--dry");
  const root = args.find(arg => !arg.startsWith("--")) ?? (await import("./settings.ts")).readSettings()?.raysRoot ?? "C:/Rays";
  let total = 0;
  for (const ray of projectNames(root)) {
    const report = migrateDecisions(root, ray, { dry });
    total += report.changed.length;
    if (report.changed.length || (report.skipped && report.skipped !== "no decisions")) {
      console.log(`${ray}: ${report.changed.length} decision(s) ${dry ? "would move" : "moved"} into project ${report.firstProject ?? "-"}` +
        (report.skipped ? ` (${report.skipped})` : "") + (report.backup ? `; backup ${report.backup}` : ""));
    }
  }
  console.log(`${total} decision(s) ${dry ? "would be" : "were"} given a project.`);
}
