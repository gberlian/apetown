import { describe, expect, test } from "bun:test";
import { choseText, withDecisions } from "./chat-decisions.ts";
import type { Decision, InboxItem } from "./decisions.ts";

const colour: Decision = { id: "d-20261202T100000-abc", title: "Colour", question: "Which colour?", allowNote: true, createdAt: "2026-12-02T10:00:00Z",
  options: [{ key: "blue", label: "Blue" }, { key: "green", label: "Green" }] };
const other: Decision = { ...colour, id: "d-20261202T090000-old", title: "Old", createdAt: "2026-12-02T09:00:00Z" };

describe("chat decisions", () => {
  test("the answer reads as the owner's own words", () => {
    expect(choseText(colour, { key: "green", note: "", at: "x" })).toBe("You chose Green");
    expect(choseText(colour, { key: "blue", note: "darker", at: "x" })).toBe("You chose Blue: darker");
    expect(choseText({ ...colour, options: [{ key: "note", label: "Write a reply" }] }, { key: "note", note: "red", at: "x" })).toBe("You answered: red");
    expect(choseText({ ...colour, options: [], questions: [{ key: "a", question: "A?", options: [{ key: "y", label: "Yes" }] }, { key: "b", question: "B?", text: true }] },
      { answers: { a: { key: "y" }, b: { note: "soon" } }, at: "x" })).toBe("You answered: Yes; soon");
  });
  test("a turn's asked decision, its answer event and the waiting list", () => {
    const items: InboxItem[] = [
      { ray: "r", id: colour.id, state: "answered", folder: "pending", decision: colour, answer: { key: "green", note: "", at: "x" } },
      { ray: "r", id: other.id, state: "pending", folder: "pending", decision: other },
    ];
    const page = withDecisions({ turns: [
      { role: "session", facts: [{ kind: "decision", label: "Colour", ref: colour.id }] },
      { role: "owner", text: "", events: [{ kind: "decision", ref: colour.id + ".answer.json", label: "Decision answered" }] },
      { role: "peer", from: "decision", text: colour.id + ' answered: {"key":"green"}' },
    ] }, items);
    expect(page.decisions[colour.id]!.state).toBe("answered");
    expect(page.decisions[colour.id]!.chose).toBe("You chose Green");
    expect(page.turns[1]).toMatchObject({ text: "You chose Green", events: [] });
    expect(page.turns[2]).toMatchObject({ role: "owner", text: "You chose Green" });
    expect(page.waiting).toEqual([other.id]);
  });
});
