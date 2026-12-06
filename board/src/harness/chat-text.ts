/** Plain text helpers for chat turns. No imports: chat-context.ts loads them, and the board's Node install must not
 * reach the .tsx turn runner through them (6 Dec: the installed board stopped starting under Node). */

/** Owner 1 Dec "these stupid paragraphs should be in ui not in response": the footer lines are dropped from every
 * answer, old turns too; the board shows the same facts from the turn's tool calls (turnFacts). */
export function stripFooter(answer: string): string {
  return String(answer ?? "").split(/\r?\n/).filter((l) => !/^\s*(\*\*)?(Cards|Decisions for you)(\*\*)?\s*:/i.test(l)).join("\n").trim();
}

type ChatEvent = { kind: string; ref?: string; label: string };
/** Owner 1 Dec "still looks shit": the turn's input is shown as the owner's own words plus short event labels,
 * not the raw "## Since the last turn" text the model reads. */
export function splitMessage(message: string): { text: string; events: ChatEvent[] } {
  const owner: string[] = [], events: ChatEvent[] = [];
  const stamp = /^- \d{4}-\d{2}-\d{2} \d{2}:\d{2} owner: /;
  const sections = String(message ?? "").split(/^## /m).filter((s) => s.trim());
  for (const sec of sections) {
    const lines = sec.split(/\r?\n/), head = lines[0]!.trim(), body = lines.slice(1);
    if (head === "From the owner") {
      const filled = body.filter((l) => l.trim());
      if (filled.length && filled.every(l => stamp.test(l))) owner.push(...filled.map(l => l.replace(stamp, "")));
      else owner.push(body.join("\n").trim());
    } else if (head === "Since the last turn") {
      for (const l of body) {
        const m = /^- \d{4}-\d{2}-\d{2} \d{2}:\d{2} ([\w-]+)(?: \(([^)]*)\))?: ?(.*)$/.exec(l); if (!m) continue;
        const [, kind, ref, text] = m;
        const label = kind === "wake" ? "Wake-up" : kind === "handoff" ? `Handoff ${ref ?? ""} ${/\bfailed\b/.test(text ?? "") ? "failed" : "landed"}`
          : kind === "decision" ? "Decision answered" : `${kind}${ref ? " " + ref : ""}`;
        events.push({ kind: kind!, ...(ref ? { ref } : {}), label: label.replace(/\s+/g, " ").trim() });
      }
    } else owner.push(("## " + sec).trim());
  }
  if (!sections.length && message) owner.push(message);
  const startup = /^start: (?:the board is empty; its vision and purpose are set\. Add result 1 with one result_add call|read your README and GOALS\. GOALS holds only the owner’s vision|read your README and GOALS, then begin the \[~\] card)/;
  return {
    text: owner.filter(text => !startup.test(text)).join("\n\n").trim(),
    events: events.filter(event => event.kind !== "start"),
  };
}
