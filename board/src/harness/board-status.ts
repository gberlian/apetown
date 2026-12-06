/** Owner 6 Dec: asked for "current inbox", the project agent read a checkout file and scanned folders, because it had no
 * board tool and did not know where it was. board_status gives it the board as the owner sees it for one project:
 * the requirement inbox, failing and passing checks, and the decisions waiting for the owner. */
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { boardTasks, taskColumn } from "../board-tasks.ts";
import { boardProjects, getBoardProject } from "../delivery-projects.ts";
import { readDecision } from "../decisions.ts";

const firstLine = (text: string, max = 160) => {
  const line = (text.split("\n").map(s => s.trim()).find(Boolean) ?? "").replace(/\s+/g, " ");
  return line.length > max ? line.slice(0, max - 1) + "…" : line;
};

export function pendingDecisions(root: string, ray: string) {
  const dir = path.join(root, ray, "decisions", "pending");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter(file => file.endsWith(".json") && !file.endsWith(".answer.json")).flatMap(file => {
    try { return [readDecision(path.join(root, ray), file.slice(0, -5))]; } catch { return []; }
  });
}

export function boardStatus(root: string, ray: string, projectId: string) {
  const project = getBoardProject(root, ray, projectId);
  const tasks = boardTasks(root, ray, projectId), archived = boardTasks(root, ray, projectId, true).filter(task => task.archived);
  const column = (name: string) => tasks.filter(task => taskColumn(task) === name);
  const lines = (list: typeof tasks, detail?: (task: (typeof tasks)[number]) => string) =>
    list.length ? list.map(task => `- ${task.id}: ${firstLine(task.text)}${detail ? detail(task) : ""}`).join("\n") : "None.";
  const decisions = pendingDecisions(root, ray);
  const mine = decisions.filter(d => d.project === projectId), unassigned = decisions.filter(d => !d.project);
  const others = boardProjects(root, ray).filter(p => p.id !== projectId);
  return [
    `Workspace: ${ray} · Project: ${project.title} (ID ${project.id})`,
    "## Inbox: requirements the board has not checked yet\n" + lines(column("Inbox"), task => task.error ? " (validator: " + firstLine(task.error, 80) + ")" : task.script ? "" : " (validator being prepared)"),
    "## Failing\n" + lines(column("Failing"), task => task.verdict ? " — " + firstLine(task.verdict.output, 120) : ""),
    "## Passing\n" + lines(column("Passing")),
    archived.length ? "## Archived (hidden from the lanes; board_card restore brings one back)\n" + lines(archived) : "",
    "## Decisions waiting for the owner\n" + ([...mine, ...unassigned].map(d => `- ${d.id}: ${d.title}${d.question ? " — " + firstLine(d.question, 120) : ""}${d.project ? "" : " (workspace)"}`).join("\n") || "None."),
    others.length ? "## Other projects in this workspace\n" + others.map(p => `- ${p.title} (ID ${p.id})`).join("\n") : "",
  ].filter(Boolean).join("\n\n");
}
