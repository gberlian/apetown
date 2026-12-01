import { listTasks, orphanTasks, servedRoles } from "./tasks.ts";
/** The board state every turn starts from (SPEC "Every message starts from the board"): deterministic text, so the
 * same board gives byte-identical context and the provider's prompt cache hits. */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { projectDirs } from "../repos-tab.ts";
import { harnessDir } from "./inbox.ts";

const read = (f: string, max = 40_000) => { try { const t = readFileSync(f, "utf8"); return t.length > max ? t.slice(0, max) + "\n…(cut)" : t; } catch { return ""; } };

function newest(dir: string, re: RegExp): string | null {
  try { const f = readdirSync(dir).filter((n) => re.test(n)).sort().at(-1); return f ? path.join(dir, f) : null; } catch { return null; }
}

function pendingDecisions(root: string): string {
  const dir = path.join(root, "decisions", "pending");
  if (!existsSync(dir)) return "none";
  const rows = readdirSync(dir).filter((f) => f.endsWith(".json") && !f.endsWith(".answer.json")).sort().map((f) => {
    try { const d = JSON.parse(readFileSync(path.join(dir, f), "utf8")); return `- ${d.id ?? f}: ${d.title ?? ""}`; } catch { return `- ${f}`; }
  });
  return rows.length ? rows.join("\n") : "none";
}

/** Owner 1 Dec: the harness remembers through one status document it rewrites every turn, not a window of past turns. */
export const statusFile = (raysRoot: string, ray: string) => path.join(raysRoot, ray, ".board", "status.md");

function lastTurns(raysRoot: string, ray: string, n = 5): string {
  const f = path.join(harnessDir(raysRoot, ray), "turns.jsonl");
  if (!existsSync(f)) return "none yet";
  const rows = readFileSync(f, "utf8").split(/\r?\n/).filter(Boolean).slice(-n).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
  return rows.map((t) => `- ${String(t.at).slice(0, 16).replace("T", " ")}: ${String(t.message).replace(/\s+/g, " ").slice(0, 160)} -> ${String(t.answer).replace(/\s+/g, " ").slice(0, 200)}`).join("\n") || "none yet";
}

export function boardContext(raysRoot: string, ray: string, roles: readonly string[] = servedRoles(raysRoot, ray), now = Date.now()): string {
  const root = path.join(raysRoot, ray);
  const orphans = orphanTasks(raysRoot, ray, roles, now);
  const planning = roles.length
    ? `## Task planning\nRoles a worker picks up now: ${roles.join(", ")}. Use plan_task for delegated cards in any turn; supply role, card prefix, full message, attachments and validate.ts. Validation must exit 0 only when output is right. Apply done tasks with apply_task.`
    : `## Task planning\nNo task worker runs on this machine, so nothing would pick up a planned task: do every card yourself with your own tools.`;
  const waiting = orphans.length ? `\n\nNo worker has taken these planned tasks for over 10 minutes; do their cards yourself now:\n${orphans.map(t => `- ${t.id}: ${t.title} (card: ${t.card})`).join("\n")}` : "";
  const resume = newest(path.join(root, "plans"), /^\d{4}-\d\d-\d\d-resume\.md$/);
  const repos = projectDirs(raysRoot, ray).map((d) => `- ${d}`).join("\n");
  return [
    `# Project ${ray}`,
    `Folder: ${root}\nRepos you may work in:\n${repos}`,
    `## README.md\n${read(path.join(root, "README.md"), 12_000)}`,
    `## GOALS.md\n${read(path.join(root, "GOALS.md"))}`,
    resume ? `## Newest resume note (${path.basename(resume)})\n${read(resume, 12_000)}` : "## Resume note\nnone yet",
    `## Decisions waiting for the owner\n${pendingDecisions(root)}`,
    `## Worker tasks\n${listTasks(raysRoot,ray).map(t=>`${t.id}: ${t.title} (${t.role}, ${t.status})`).join("\n") || "none"}`,
    planning + waiting,
    `## Status (.board/status.md; you rewrite it at the end of every turn)\n${read(statusFile(raysRoot, ray), 12_000) || "none yet: write it this turn"}`,
  ].join("\n\n");
}
