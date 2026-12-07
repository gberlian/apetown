/** Which lane a requirement card sits in (owner 7 Dec: GOALS.md cards ticked [x] without any check showed in Passing).
 * One rule for every place that sorts cards: the project board, the projects board and its counts, the summary page
 * starter and the agent's board_status tool.
 *  - Passing: the card's check ran and its last run passed.
 *  - Failing: the card's last check run failed.
 *  - Inbox: everything else (no check, a check that never ran); taskWord says which in plain words. The GOALS.md card
 *    functions serve only the old results view: the project board reads requirement cards (migrate-plan-cards.ts).
 *    A GOALS.md card ticked done without a check stays in the Inbox with the state word "Done · no check".
 * The functions are self-contained plain JavaScript once types are stripped: the board's page scripts embed their source
 * (`${taskLane}`), so the browser sorts with the same code the server uses. Keep them free of outside references. */

export type Lane = "inbox" | "failing" | "passing";
export const DONE_NO_CHECK = "Done · no check";

/** A board task: a check script plus its last real verdict (exit 0 passed, exit 1 failed). A verdict left over after the
 * script was cleared (the owner added detail, so the check is written again) does not count as a pass. */
export function taskLane(task: { verdict?: { exit: number } | null; script?: string | null }): Lane {
  if (task.verdict?.exit === 1) return "failing";
  if (task.verdict?.exit === 0 && task.script) return "passing";
  return "inbox";
}

/** Where an Inbox card's check stands, in plain words (owner 7 Dec: cards showed "Queued", left over from the worker
 * queue; nothing writes a check by itself any more, so a card without one says so next to its Write check action). */
export function taskWord(task: { script?: string | null; verdict?: { exit: number } | null; error?: string | null; question?: string | null }): string {
  if (task.question) return "Needs detail";
  if (task.error) return task.script ? "Check could not run" : "Check failed to write";
  if (!task.script) return "No check yet";
  return task.verdict ? "" : "Check not run yet";
}


/** A GOALS.md card: its own `check:` line and the status of that check's last run ("pass" or "fail", stale or not);
 * the [x] mark and any proof lines never make it Passing. */
export function cardLane(card: { check?: string | null; checkStatus?: string | null }): Lane {
  if (card.check && card.checkStatus === "fail") return "failing";
  if (card.check && card.checkStatus === "pass") return "passing";
  return "inbox";
}

/** The small state word an Inbox card shows: "Done · no check" for a card ticked done that has no check. */
export function cardLaneWord(card: { mark?: string; check?: string | null; checkStatus?: string | null }): string {
  if (card.mark !== "x") return "";
  if (!card.check) return "Done · no check";
  return card.checkStatus ? "" : "Done · check not run";
}

/** The lane as the agent and the starter page name it. */
export const laneTitle = (lane: Lane) => lane === "passing" ? "Passing" : lane === "failing" ? "Failing" : "Inbox";

/** The functions above as page-script source. */
export const CARD_LANE_JS = [taskLane, taskWord, cardLane, cardLaneWord].map(String).join("\n");
