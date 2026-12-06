/** Which lane a requirement card sits in (owner 7 Dec: GOALS.md cards ticked [x] without any check showed in Passing).
 * One rule for every place that sorts cards: the project board, the projects board and its counts, the summary page
 * starter and the agent's board_status tool.
 *  - Passing: the card's check ran and its last run passed.
 *  - Failing: the card's last check run failed.
 *  - Inbox: everything else (no check, a check that never ran). A card ticked done without a check stays in the Inbox
 *    with the state word "Done · no check", next to its Write check action.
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
export const CARD_LANE_JS = [taskLane, cardLane, cardLaneWord].map(String).join("\n");
