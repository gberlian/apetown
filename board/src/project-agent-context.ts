import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { boardProjects, listArtifacts } from "./delivery-projects.ts";
import { boardTasks, taskColumn } from "./board-tasks.ts";
import { safeUnder } from "./docs-page.ts";
import { projectSkillRows } from "./harness/skills.ts";

/** One agent per project (owner 7 Dec): what its system text carries about its own project, read fresh for every
 * request: purpose, expectations, the skills switched on for it (Skills tab; skill_read opens one), its newest board
 * tasks and notes. Nothing here starts a turn: a turn starts only when the owner sends a message. */
export function projectAgentContext(root: string, ray: string, projectId: string) {
  const project = boardProjects(root, ray).find(item => item.id === projectId);
  if (!project) return "";
  return [
    "## Project " + project.title + " (" + project.id + ")",
    ...(project.purpose ? ["Purpose: " + project.purpose] : []),
    ...project.expectations,
    ...projectSkillRows(root, ray, project.id).filter(skill => skill.on).map(skill => "- Skill: " + skill.name + " — " + skill.description.slice(0, 300)),
    ...boardTasks(root, ray, project.id).slice(-24).map(task => "- " + taskColumn(task) + " " + task.id + " " + task.text.slice(0, 700)),
    ...listArtifacts(root, ray, project.id).filter(note => note.kind === "note").slice(-6)
      .map(note => "Note: " + note.title + "\n" + note.text.slice(0, 1000)),
  ].join("\n");
}

/** The document_read tool: the latest text of one Markdown document of the workspace, 8,000 characters at a time.
 * Hidden folders (.board, .docs, .git) stay out of reach. */
export function readWorkspaceDocument(root: string, ray: string, name: string, offset = 0) {
  const rel = name.split("\\").join("/");
  const file = /\.md$/i.test(rel) && !rel.split("/").some(part => part.startsWith(".")) ? safeUnder(path.join(root, ray), rel) : null;
  let size = -1;
  try { if (file) size = statSync(file).size; } catch {}
  if (!file || size < 0 || size > 2 * 1024 * 1024) return "This document is unavailable.";
  const text = readFileSync(file, "utf8"), slice = text.slice(offset, offset + 8000);
  return slice + (offset + slice.length < text.length ? "\n[More at offset " + (offset + slice.length) + "]" : "");
}
