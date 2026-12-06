/** File-based harness event collection, independent of the model runtime. */
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { enqueue, harnessDir, pending } from "./inbox.ts";
import { readConfig } from "./provider.ts";
import { atomicWrite, listTasks, taskDir, type Task } from "./tasks.ts";
import { buildProposalDecision, buildResearchDecision, hasDecisionTitle, publishDecision, RESEARCH_TITLE } from "../onboarding-decisions.ts";
import { hasDeliveryProjects } from "../delivery-projects.ts";
import { admitWake, logWakeDecision, nextGateState, wakeMode, type WakeGateState } from "./wake-gate.ts";

/** Pause stops harness wake ticks (Claude Code's .no-wake is separate). */
export const pausedFile = (raysRoot: string, ray: string) => path.join(raysRoot, ray, ".board", "harness-paused");

type Seen = {
  answers: string[];
  lastWake: number;
  tasks?: Record<string, string>;
  onboarding?: { ids: string[]; mission: string; researchAsked?: boolean };
  lastProposalDay?: string;
  cards?: Record<string, string>;
  wakeGate?: WakeGateState;
};

const COL: Record<string, string> = { " ": "planned", "~": "running", x: "done" };
/** Each GOALS.md card's mark, keyed "N. card text" (null when GOALS.md is unreadable). */
export function cardMarks(raysRoot: string, ray: string): Record<string, string> | null {
  const goals = readGoals(raysRoot, ray); if (goals === null) return null;
  const out: Record<string, string> = {}; let result = "";
  for (const l of goals.split(/\r?\n/)) {
    const h = l.match(/^## (\d+)\./); if (h) { result = h[1]!; continue; }
    const m = l.match(/^\s*[-*+]\s+\[( |~|x|X)\]\s+(?:\*\s+)?(.*)$/); if (m && result) out[`${result}. ${m[2]!.trim().slice(0, 120)}`] = m[1]!.toLowerCase();
  }
  return out;
}

/** After a turn: the cards it moved itself are not news for the next one. */
export function snapshotCards(raysRoot: string, ray: string): void {
  const seenFile = path.join(harnessDir(raysRoot, ray), "seen.json");
  try { const seen = JSON.parse(readFileSync(seenFile, "utf8")); const cards = cardMarks(raysRoot, ray); if (cards) { seen.cards = cards; atomicWrite(seenFile, JSON.stringify(seen)); } } catch {}
}

function taskChange(raysRoot: string, ray: string, t: Task): string {
  const n = t.attempts.length;
  if (t.status === "running") return `Task "${t.title}" was taken by ${t.worker ?? "a worker"} (${t.role}) and is running.`;
  if (t.status === "failed") {
    let tail = ""; try { tail = readFileSync(path.join(taskDir(raysRoot, ray, t.id), "validation", `${n}.log`), "utf8").trim().split(/\r?\n/).slice(-6).join(" | ").slice(-400); } catch {}
    return `Task "${t.title}" failed validation after ${n} attempt${n === 1 ? "" : "s"}${tail ? `: ${tail}` : ""}. Plan a fix (a new task) or change the plan.`;
  }
  return `Task "${t.title}" passed validation on attempt ${n}; its work is already in the project files (applied in place). Review it, commit it and plan the next cards.`;
}

/** Inbox sources the board itself owns: answered decisions and wake ticks (landed handoffs come from the keeper). */
export function collectProjectEvents(raysRoot: string, ray: string, now = Date.now(), running = false): void {
  const cfg = readConfig(raysRoot, ray); if (!cfg || cfg.workflow === "delivery" || hasDeliveryProjects(raysRoot, ray)) return;
  const rayDir = path.join(raysRoot, ray);
  const seenFile = path.join(harnessDir(raysRoot, ray), "seen.json");
  let seen: Seen = { answers: [], lastWake: now };
  try { seen = { ...seen, ...JSON.parse(readFileSync(seenFile, "utf8")) }; }
  catch { // Existing projects with no state: do not replay old answers. New projects initialise it at creation.
    seen.answers = answers(raysRoot, ray);
    mkdirSync(harnessDir(raysRoot, ray), { recursive: true });
    atomicWrite(seenFile, JSON.stringify(seen)); return;
  }
  const at = new Date(now).toISOString();
  let changed = false;
  const files = answers(raysRoot, ray);
  for (const a of files) if (!seen.answers.some(old => path.basename(old) === path.basename(a))) {
    let text = a;
    try { const j = JSON.parse(readFileSync(a, "utf8")); text = `${path.basename(a).replace(/\.answer\.json$/, "")} answered: ${JSON.stringify(j.answers ?? { key: j.key, note: j.note })}`; } catch {}
    enqueue(raysRoot, ray, { at, kind: "decision", text, ref: path.basename(a) }); seen.answers.push(a); changed = true;
  }
  const onboarding = seen.onboarding;
  if (onboarding && !onboarding.researchAsked && onboarding.ids.length === 3 &&
    onboarding.ids.every(id => seen.answers.some(a => path.basename(a) === `${id}.answer.json`))) {
    if (!hasDecisionTitle(rayDir, RESEARCH_TITLE)) publishDecision(rayDir, buildResearchDecision(onboarding.mission));
    onboarding.researchAsked = true; changed = true;
  }
  // Owner 1 Dec: every task state change wakes the project ("each card move triggers a turn"): taken (running), passed
  // (done/applied) and failed. Steps inside a run (validating, fixing) and done -> applied are not new to the planner.
  const all = listTasks(raysRoot, ray);
  const tasks: Record<string, string> = Object.fromEntries(all.map((t) => [t.id, t.status]));
  let finished = false;
  if (seen.tasks) for (const t of all) {
    const before = seen.tasks[t.id], st = t.status;
    if (before === st || st === "planned" || st === "validating" || st === "fixing") continue;
    if (st === "running" && before && before !== "planned") continue;
    // Demo fleet 2 Dec: 14 of 35 turns only heard "task X was taken" while the planner already had the next task
    // queued; they found nothing to do. Taken wakes the planner only when nothing else is planned (time to plan ahead).
    if (st === "running" && all.some((o) => o.id !== t.id && o.status === "planned")) continue;
    if (st === "applied" && before === "done") continue;
    if (st === "applied" && !t.inPlace) continue;   // applied by the harness itself
    if (st !== "running") finished = true;
    if (st === "done" && !t.inPlace) {
      if (!pending(raysRoot, ray).some((i) => i.ref === t.id)) enqueue(raysRoot, ray, { at, kind: "handoff", text: `Task "${t.title}" passed validation; apply it with apply_task.`, ref: t.id });
      continue;
    }
    enqueue(raysRoot, ray, { at, kind: "task", ref: t.id, text: taskChange(raysRoot, ray, t) });
  }
  // A card that moved while no turn ran (the owner on the board, or an executor) wakes the project too.
  const cards = cardMarks(raysRoot, ray);
  if (!running && cards && seen.cards) {
    const moved = Object.entries(cards).filter(([k, m]) => seen.cards![k] !== undefined && seen.cards![k] !== m).map(([k, m]) => `"${k}" ${COL[seen.cards![k]!]} -> ${COL[m]}`);
    const added = Object.keys(cards).filter((k) => seen.cards![k] === undefined).map((k) => `"${k}" added`);
    if (moved.length || added.length) enqueue(raysRoot, ray, { at, kind: "note", text: `Board changed: ${[...moved, ...added].join("; ").slice(0, 1200)}` });
  }
  if (cards && JSON.stringify(cards) !== JSON.stringify(seen.cards)) { seen.cards = cards; changed = true; }
  if (JSON.stringify(seen.tasks) !== JSON.stringify(tasks)) { seen.tasks = tasks; changed = true; }
  const wakeMs = (cfg.wakeMinutes ?? 60) * 60_000;
  if (wakeMs > 0 && (finished || now - seen.lastWake >= wakeMs) && !existsSync(pausedFile(raysRoot, ray))) {
    if (!pending(raysRoot, ray).length && !running) {
      const goals = readGoals(raysRoot, ray);
      const cards = goals === null ? null : countCards(goals);
      // Demo fleet 2 Dec: finished projects woke every hour only to repeat "done, waiting on your Next direction answer"
      // (about 20k tokens each). With no open card and no task running, only the wake that asks the day's question runs;
      // the owner's answer wakes the project by itself.
      let idle = false, proposal = false;
      if (goals !== null && cards?.open === 0) {
        const day = at.slice(0, 10);
        if (seen.lastProposalDay !== day) {
          const draft = buildProposalDecision(goals, day);
          if (!hasDecisionTitle(rayDir, draft.title)) publishDecision(rayDir, draft);
          seen.lastProposalDay = day; proposal = true;
        } else idle = !Object.values(tasks).some((s) => ["planned", "running", "validating", "fixing"].includes(s));
      }
      // Wake filter (ray-board 5 Dec, on by default): 43 of 54 hourly turns in one day ended with no tool call. A tick
      // wakes only when the cards or tasks changed since the last wake, or a card can be worked on, and the same
      // unchanged state wakes less and less often. A finished task always wakes.
      const mode = wakeMode(cfg.wakePrecheck);
      if (!idle && mode !== "off" && !finished && !proposal) {
        const active = Object.values(tasks).filter((s) => ["planned", "running", "validating", "fixing"].includes(s)).length;
        const decision = admitWake({ actionable: cards?.actionable ?? 0, activeTasks: active, cards: cardMarks(raysRoot, ray), tasks }, seen.wakeGate ?? {}, now);
        logWakeDecision(harnessDir(raysRoot, ray), mode, decision, now);
        seen.wakeGate = nextGateState(seen.wakeGate ?? {}, decision, now);
        if (mode === "on" && !decision.admit) idle = true;
      }
      if (!idle) enqueue(raysRoot, ray, { at, kind: "wake", text: describeWake(tasks, cards) });
    }
    seen.lastWake = now; changed = true;
  }
  if (changed) atomicWrite(seenFile, JSON.stringify(seen));
}

function readGoals(raysRoot: string, ray: string): string | null {
  try { return readFileSync(path.join(raysRoot, ray, "GOALS.md"), "utf8"); } catch { return null; }
}

/** Count all unfinished cards separately from actionable ones: a card waiting for its owner is still open. */
function countCards(goals: string): { open: number; actionable: number } {
  let open = 0, actionable = 0;
  const lines = goals.split(/\r?\n/);
  lines.forEach((l, i) => {
    const m = l.match(/^\s*[-*+]\s+\[( |~)\]\s+(.*)$/); if (!m) return;
    open++;
    let waits = /\(owner\b/i.test(m[2]!);
    for (let j = i + 1; /^\s+(proof|decision):/i.test(lines[j] ?? ""); j++) {
      if (/^\s+decision:/i.test(lines[j]!)) waits = true;
    }
    if (!waits) actionable++;
  });
  return { open, actionable };
}

function describeWake(tasks: Record<string, string>, cards: ReturnType<typeof countCards> | null): string {
  const active = Object.values(tasks).filter((s) => ["planned", "running", "validating", "fixing"].includes(s)).length;
  const count = `You have ${active} worker task${active === 1 ? "" : "s"} running.`;
  if (cards === null) return `Wake tick: GOALS.md is unavailable; inspect it before planning. ${count}`;
  if (!cards.open) return `Wake tick: no open cards. ${count} The board handles the daily Next direction decision. Read its answer when available; do not duplicate the question or start unapproved work.`;
  let t = `Wake tick: continue the [~] card or the top open card. ${count}`;
  if (active < 2 && cards.actionable > 0) t += ` Plan tasks with plan_task now for the top open cards until two are running (${cards.actionable} open card${cards.actionable === 1 ? "" : "s"} do not wait on the owner).`;
  return t;
}

export function wakeText(raysRoot: string, ray: string, tasks: Record<string, string>): string {
  const goals = readGoals(raysRoot, ray);
  return describeWake(tasks, goals === null ? null : countCards(goals));
}

function answers(raysRoot: string, ray: string): string[] {
  const out: string[] = [];
  for (const sub of ["pending", "answered"]) { const d = path.join(raysRoot, ray, "decisions", sub);
    try { for (const f of readdirSync(d)) if (f.endsWith(".answer.json")) out.push(path.join(d, f)); } catch {} }
  return out;
}
