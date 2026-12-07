/** Delete, archive or restore one board card (owner 7 Dec: "how do i delete it?" about an Inbox card). A new project's
 * card is a task under .board, deleted with its check and run history (a numbered project's GOALS.md plan lines were
 * moved to such cards once). The board's card menu and the agent's board_card tool share it. */
import { randomUUID } from "node:crypto";
import path from "node:path";
import { addBoardTask, applyBoardVerdict, archiveBoardTask, boardTask, deleteBoardTask, findBoardTask, runBoardValidation, saveBoardTask, withTaskCheck } from "./board-tasks.ts";
import { withExplanation, writeBoardCheck } from "./board-validator.ts";
import { DeliveryError, getBoardProject, projectCodeRepository } from "./delivery-projects.ts";

export type CardAction = "delete" | "archive" | "restore" | "regenerate";
export const CARD_ACTIONS: readonly CardAction[] = ["delete", "archive", "restore", "regenerate"];

/** Edit check (owner 6 Dec): a script written by hand replaces the card's check and runs at once on the project's
 * repository; the run joins the card's history. The card's Edit check button and the agent's check_save share it.
 * An explanation, when given, becomes the script's leading comment block (the one place a check explains itself). */
export async function saveTaskCheck(root: string, ray: string, project: string, id: string, script: string, explanation = "") {
  const body = script.trim(), text = explanation.trim() ? withExplanation(body, explanation, true) : body;
  if (!body || text.length > 24_000) throw new DeliveryError("Enter a check script of up to 24,000 characters.");
  const cwd = projectCodeRepository(root, ray, project) || path.join(root, ray);
  return withTaskCheck(root, ray, project, id, async task =>
    saveBoardTask(root, ray, applyBoardVerdict({ ...task, script: text, reason: undefined, question: undefined, verdict: undefined, error: undefined }, await runBoardValidation(text, cwd))));
}

/** Regenerate (owner 6 Dec): the check writer drafts a new check from the card's words and runs it; returns at once. */
export async function regenerateTaskCheck(root: string, ray: string, project: string, id: string) {
  await withTaskCheck(root, ray, project, id, async task =>
    saveBoardTask(root, ray, { ...task, script: undefined, reason: undefined, question: undefined, verdict: undefined, error: undefined }));
  writeBoardCheck(root, ray, project, id);
  return { ...boardTask(root, ray, project, id), checking: true };
}

/** New requirement (the board's "Describe a requirement…" box, owner 7 Dec for the agent): a card in the project's
 * Inbox. Without a check it says "No check yet" until one is written; with one, it is saved and run at once. */
export async function addRequirement(root: string, ray: string, project: string, text: string, check?: { script: string; explanation?: string }) {
  const task = addBoardTask(root, ray, project, { id: randomUUID(), text });
  return check?.script?.trim() ? saveTaskCheck(root, ray, project, task.id, check.script, check.explanation) : task;
}

export async function boardCardAction(root: string, ray: string, project: string, card: string, action: CardAction): Promise<string> {
  if (!CARD_ACTIONS.includes(action)) throw new DeliveryError("Choose delete, archive, restore or regenerate.");
  getBoardProject(root, ray, project);
  // Every requirement is a card (a numbered project's plan lines were moved to cards, migrate-plan-cards.ts).
  const task = findBoardTask(root, ray, project, card);
  if (action === "regenerate") {
    const next = await regenerateTaskCheck(root, ray, project, task.id);
    return "Writing a new check for card " + next.id + ": " + next.text.slice(0, 160) + ". It runs once written; read the result with board_status.";
  }
  if (action === "restore" && !task.archived) throw new DeliveryError("This card is not archived.", 409);
  if (action === "delete") await deleteBoardTask(root, ray, project, task.id);
  else await archiveBoardTask(root, ray, project, task.id, action === "archive");
  return (action === "delete" ? "Deleted" : action === "archive" ? "Archived" : "Restored") + " card " + task.id + ": " + task.text.slice(0, 160);
}
