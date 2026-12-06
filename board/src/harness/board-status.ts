/** Owner 6 Dec: asked for "current inbox", the project agent read a checkout file and scanned folders, because it had no
 * board tool and did not know where it was. board_status gives it the board as the owner sees it for one project:
 * the requirement inbox, failing and passing checks, and the decisions waiting for the owner. */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { boardTasks, taskColumn } from "../board-tasks.ts";
import { cardLane, cardLaneWord, laneTitle } from "../card-lane.ts";
import { CheckService, cardCheckStatus } from "../checks.ts";
import { installDir } from "../config.ts";
import { boardProjects, getBoardProject } from "../delivery-projects.ts";
import { readDecision } from "../decisions.ts";
import { parseRpm } from "../rpm.ts";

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

type Row = { lane: string; line: string };
/** A project made from a GOALS.md result keeps its plan cards there; they sit in the same lanes as on the board
 * (cardLane: a tick without a check is "Done · no check" in the Inbox). Cards whose check was written as a task are
 * listed once, as the task. */
function goalCardRows(root: string, ray: string, projectId: string, written: Set<string>, checks?: Pick<CheckService, "lightOf">): Row[] {
  let md: string;
  try { md = readFileSync(path.join(root, ray, "GOALS.md"), "utf8"); } catch { return []; }
  const result = parseRpm(md, ray).results.find(r => r.id === projectId);
  if (!result) return [];
  const service = checks ?? new CheckService(root, installDir());
  return result.steps.filter(step => step.mark !== "-" && !written.has(step.text)).map(step => {
    const card = { mark: step.mark, check: step.check, checkStatus: cardCheckStatus(service, ray, projectId, step) };
    const word = cardLaneWord(card);
    return { lane: laneTitle(cardLane(card)), line: `- plan card: ${firstLine(step.text)}${word ? " (" + word + ")" : ""}` };
  });
}

export function boardStatus(root: string, ray: string, projectId: string, checks?: Pick<CheckService, "lightOf">) {
  const project = getBoardProject(root, ray, projectId);
  const tasks = boardTasks(root, ray, projectId), archived = boardTasks(root, ray, projectId, true).filter(task => task.archived);
  const taskLine = (task: (typeof tasks)[number], detail = "") => `- ${task.id}: ${firstLine(task.text)}${detail}`;
  const rows: Row[] = [
    ...tasks.map(task => {
      const lane = taskColumn(task);
      const detail = lane === "Inbox" ? task.error ? " (validator: " + firstLine(task.error, 80) + ")" : task.script ? "" : " (validator being prepared)"
        : lane === "Failing" && task.verdict ? " — " + firstLine(task.verdict.output, 120) : "";
      return { lane, line: taskLine(task, detail) };
    }),
    ...goalCardRows(root, ray, projectId, new Set(tasks.map(task => task.text)), checks),
  ];
  const lines = (lane: string) => rows.filter(row => row.lane === lane).map(row => row.line).join("\n") || "None.";
  const decisions = pendingDecisions(root, ray);
  const mine = decisions.filter(d => d.project === projectId), unassigned = decisions.filter(d => !d.project);
  const others = boardProjects(root, ray).filter(p => p.id !== projectId);
  return [
    `Workspace: ${ray} · Project: ${project.title} (ID ${project.id})`,
    "## Inbox: requirements the board has not checked yet\n" + lines("Inbox"),
    "## Failing\n" + lines("Failing"),
    "## Passing (their check ran and passed)\n" + lines("Passing"),
    archived.length ? "## Archived (hidden from the lanes; board_card restore brings one back)\n" + archived.map(task => taskLine(task)).join("\n") : "",
    "## Decisions waiting for the owner\n" + ([...mine, ...unassigned].map(d => `- ${d.id}: ${d.title}${d.question ? " — " + firstLine(d.question, 120) : ""}${d.project ? "" : " (workspace)"}`).join("\n") || "None."),
    others.length ? "## Other projects in this workspace\n" + others.map(p => `- ${p.title} (ID ${p.id})`).join("\n") : "",
  ].filter(Boolean).join("\n\n");
}
