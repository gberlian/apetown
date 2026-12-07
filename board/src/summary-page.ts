/** The owner edits a project's summary page from the board (owner 7 Dec). The page is .apetown/index.html in the
 * project's repository; until the agent writes one the board serves its starter, and the first Save writes that
 * starter's text (as edited) into the repository.
 *
 *   GET  /api/rays/<ray>/projects/<id>/summary          {text, exists}: the page's HTML source
 *   POST /api/rays/<ray>/projects/<id>/summary {text}   writes it, commits only that file, returns {commit}
 *
 * Saving commits at once with "Summary page edited by the owner", so the agent's end-of-turn merge never sees it as
 * uncommitted owner edits; other uncommitted files in the repository are left as they are. */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DeliveryError, getBoardProject, OUTCOME_PAGE, projectCodeRepository } from "./delivery-projects.ts";
import { gitQueued } from "./git-queue.ts";
import { atomicWrite } from "./harness/tasks.ts";
import { starterOutcomePage } from "./outcome-starter.ts";

export const SUMMARY_COMMIT = "Summary page edited by the owner";
const MAX_BYTES = 2_000_000;

function repository(root: string, ray: string, id: string) {
  getBoardProject(root, ray, id);
  const repo = projectCodeRepository(root, ray, id);
  if (!repo) throw new DeliveryError("This project has no repository.", 404);
  return repo;
}

export async function readSummaryPage(root: string, ray: string, id: string, host = "") {
  const file = path.join(repository(root, ray, id), ...OUTCOME_PAGE.split("/"));
  if (existsSync(file)) return { text: readFileSync(file, "utf8"), exists: true };
  return { text: await starterOutcomePage(root, ray, id, host).text(), exists: false };
}

export async function saveSummaryPage(root: string, ray: string, id: string, text: unknown) {
  if (typeof text !== "string" || !text.trim() || text.length > MAX_BYTES || text.includes("\0")) throw new DeliveryError("Enter the page's HTML (up to 2 MB).");
  const repo = repository(root, ray, id), file = path.join(repo, ...OUTCOME_PAGE.split("/"));
  mkdirSync(path.dirname(file), { recursive: true });
  atomicWrite(file, text);
  const git = async (args: string[]) => {
    const result = await gitQueued(repo, args);
    if (result.status) throw new DeliveryError("Saved, but the commit failed: " + (result.stderr || result.stdout).trim().split("\n")[0], 500);
    return result.stdout.trim();
  };
  await git(["add", "--", OUTCOME_PAGE]);
  // Nothing changed: nothing to commit.
  if (!(await git(["status", "--porcelain", "--", OUTCOME_PAGE]))) return { commit: "", changed: false };
  // Only this file, whatever else is staged or changed in the repository.
  await git(["commit", "-m", SUMMARY_COMMIT, "--only", "--", OUTCOME_PAGE]);
  return { commit: await git(["rev-parse", "--short", "HEAD"]), changed: true };
}
