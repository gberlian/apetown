/** Deterministic, model-free questions for the owner. Publication uses the normal decision API. */
import { readdirSync } from "node:fs";
import path from "node:path";
import { ask, readDecision, type Decision, type DecisionOption } from "./decisions.ts";
import { parseRpm } from "./rpm.ts";

export type DecisionDraft = { title: string; question: string; options: DecisionOption[] };
export const RESEARCH_TITLE = "Onboarding 4: Research priorities";

function compact(text: string, max: number): string {
  const clean = text.replace(/[\x00-\x1f\x7f]/g, " ").replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : clean.slice(0, max - 1).trimEnd() + "…";
}
const other: DecisionOption = { key: "other", label: "Other", detail: "Describe your preferred choice in the note." };
const option = (key: string, label: string, detail: string): DecisionOption => ({ key, label, detail });

/** The three initial questions, in owner-requested order. Each offers a real trade-off, not just yes/no. */
export function buildOnboardingDecisions(mission: string): DecisionDraft[] {
  const full = compact(mission, 500) || "the project mission";
  const short = compact(full, 68);
  return [
    {
      title: "Onboarding 1: Vision",
      question: `Mission: ${full}\nWhat should the project ultimately become?`,
      options: [
        option("focused", `A focused first version: ${short}`, `Deliver a narrow, complete version of this mission (${full}) that can be demonstrated and judged end to end.`),
        option("durable", `A dependable, lasting solution: ${short}`, `Make the outcome of ${full} reliable, maintainable and ready for repeated use, even if the first delivery is slower.`),
        option("broad", `A broader, extensible solution: ${short}`, `Start from ${full} and create a foundation that can serve related needs or audiences later.`),
        { ...other },
      ],
    },
    {
      title: "Onboarding 2: Purpose",
      question: `Mission: ${full}\nWhat benefit should guide trade-offs and define success?`,
      options: [
        option("usefulness", `Practical usefulness: ${short}`, `Prioritize a measurable benefit for the people who will use the outcome of ${full}.`),
        option("learning", `Evidence and learning: ${short}`, `Reduce uncertainty about ${full} with experiments and documented findings before committing to a larger delivery.`),
        option("efficiency", `Less effort and rework: ${short}`, `Prioritize a simpler, repeatable way of achieving ${full}, with time or effort saved as evidence.`),
        option("quality", `Quality and trust: ${short}`, `Prioritize correctness, accessibility where relevant, and independently verifiable results for ${full}.`),
        { ...other },
      ],
    },
    {
      title: "Onboarding 3: Roles",
      question: `Mission: ${full}\nWhich responsibilities should the project organize around?`,
      options: [
        option("builder-reviewer", "Builder + independent reviewer", `A builder delivers ${full}; a reviewer tests the result against the owner's acceptance criteria.`),
        option("research-builder-reviewer", "Field researcher + builder + reviewer", `A researcher investigates existing approaches to ${full}; a builder implements the chosen approach and a reviewer verifies it.`),
        option("owner-designer-builder", "Owner as product lead + designer + builder", `The owner sets priorities for ${full}; a designer shapes the outcome around its intended audience and a builder delivers and checks it.`),
        option("generalist", "One project generalist + owner as reviewer", `One generalist researches, delivers and documents ${full}; the owner approves the important choices and final evidence.`),
        { ...other },
      ],
    },
  ];
}

/** Only publish after all three initial questions have an answer. The selected question guides field research. */
export function buildResearchDecision(mission: string): DecisionDraft {
  const full = compact(mission, 500) || "the project mission";
  return {
    title: RESEARCH_TITLE,
    question: `Mission: ${full}\nWith vision, purpose and roles decided, which question about this field should we research first?`,
    options: [
      option("existing-approaches", "What approaches already work in this field?", `Compare existing solutions, methods and credible sources relevant to ${full}; identify useful gaps.`),
      option("audience-needs", "Who needs this, and what is their biggest unmet need?", `Identify the intended audience for ${full}, its current alternatives and evidence of actual needs.`),
      option("feasibility", "What is feasible, and what should we test first?", `Identify the main constraints, dependencies and risks of ${full}; propose a small experiment with a measurable result.`),
      option("success-measures", "How do successful projects in this field measure results?", `Find relevant benchmarks and acceptance criteria for ${full}, and explain how to verify progress.`),
      { ...other },
    ],
  };
}

export function publishDecision(rayDir: string, draft: DecisionDraft): Decision {
  return ask(rayDir, draft.title, draft.question, draft.options, true);
}

/** Use the current RPM vision and result, not the initial mission, to suggest the next direction. */
export function buildProposalDecision(goals: string, day: string): DecisionDraft {
  const rpm = parseRpm(goals, "project");
  const latest = rpm.results.at(-1);
  const vision = compact(rpm.vision || rpm.name || "the project", 500);
  const purpose = compact(rpm.purpose, 300);
  const result = compact(latest?.result || latest?.title || vision, 400);
  const short = compact(result, 65);
  const completed = rpm.results.flatMap(r => r.steps.filter(s => s.mark === "x").map(s => s.text)).slice(-3).map(s => compact(s, 100));
  return {
    title: `Next direction — ${day}`,
    question: [
      `There are no open cards. Which direction should we pursue next?`,
      `Vision: ${vision}`,
      purpose && `Purpose: ${purpose}`,
      `Current result: ${result}`,
      completed.length && `Recently completed in the plan: ${completed.join("; ")}`,
      "Your choice will guide a new result or card, rather than starting unapproved work.",
    ].filter(Boolean).join("\n"),
    options: [
      option("new-idea", `Extend to a second use case: ${short}`, `Choose one adjacent audience or use case for ${result}, build a small demonstration that advances ${vision}, and verify it against an acceptance test.`),
      option("improvement", `Remove the biggest friction in: ${short}`, `Audit ${result} for usability, reliability or workflow friction, fix the highest-impact issue, and record before/after evidence.`),
      option("research", `Compare alternative approaches to: ${compact(vision, 65)}`, `Compare three existing or emerging approaches relevant to ${vision}, with evidence, trade-offs and a recommendation for the next experiment.`),
      option("verification", `Validate real-world results for: ${short}`, `Measure whether ${result} delivers its intended benefit, record reproducible checks, and document any remaining gaps.`),
      { ...other },
    ],
  };
}

/** Recovery guard: a decision may have been published just before the event state was saved.
 * Look in both areas because the decision and its answer can be archived together. */
export function hasDecisionTitle(rayDir: string, title: string): boolean {
  for (const area of ["pending", "answered"]) {
    let names: string[];
    try { names = readdirSync(path.join(rayDir, "decisions", area)); }
    catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") continue; throw e; }
    for (const name of names) {
      if (!name.endsWith(".json") || name.endsWith(".answer.json")) continue;
      try { if (readDecision(rayDir, name.slice(0, -5)).title === title) return true; }
      catch { /* an unrelated malformed decision must not prevent the board from asking */ }
    }
  }
  return false;
}
