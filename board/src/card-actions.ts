/** Delete, archive or restore one board card (owner 7 Dec: "how do i delete it?" about an Inbox card). A new project's
 * card is a task under .board (deleted with its check and run history); a numbered project's card is a GOALS.md plan
 * line (deleted by removing the line, archived as [-]). The board's card menu and the agent's board_card tool share it. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { archiveBoardTask, deleteBoardTask, findBoardTask } from "./board-tasks.ts";
import { DELIVERY_ID, DeliveryError, getBoardProject } from "./delivery-projects.ts";
import { atomicWrite } from "./harness/tasks.ts";
import { parseRpm, setStepMark, setStepText } from "./rpm.ts";

export type CardAction = "delete" | "archive" | "restore";
export const CARD_ACTIONS: readonly CardAction[] = ["delete", "archive", "restore"];

export async function boardCardAction(root: string, ray: string, project: string, card: string, action: CardAction): Promise<string> {
  if (!CARD_ACTIONS.includes(action)) throw new DeliveryError("Choose delete, archive or restore.");
  getBoardProject(root, ray, project);
  if (DELIVERY_ID.test(project)) {
    const task = findBoardTask(root, ray, project, card);
    if (action === "restore" && !task.archived) throw new DeliveryError("This card is not archived.", 409);
    if (action === "delete") await deleteBoardTask(root, ray, project, task.id);
    else await archiveBoardTask(root, ray, project, task.id, action === "archive");
    return (action === "delete" ? "Deleted" : action === "archive" ? "Archived" : "Restored") + " card " + task.id + ": " + task.text.slice(0, 160);
  }
  const file = path.join(root, ray, "GOALS.md"), md = readFileSync(file, "utf8");
  const steps = parseRpm(md, ray).results.find(result => result.id === project)?.steps ?? [];
  const key = card.trim();
  const found = key ? steps.filter(step => step.text.startsWith(key)) : [];
  if (found.length !== 1) throw new DeliveryError(found.length ? "Several cards start with these words; give more of the text." : "No card starts with these words.", found.length ? 409 : 404);
  const step = found[0]!;
  if (action === "restore" && step.mark !== "-") throw new DeliveryError("This card is not archived.", 409);
  const updated = action === "delete" ? setStepText(md, project, step.index, "") : setStepMark(md, project, step.index, action === "archive" ? "-" : " ");
  if (readFileSync(file, "utf8") !== md) throw new DeliveryError("GOALS.md changed while editing; try again.", 409);
  atomicWrite(file, updated);
  return (action === "delete" ? "Deleted" : action === "archive" ? "Archived" : "Restored") + " card: " + step.text.slice(0, 160);
}
