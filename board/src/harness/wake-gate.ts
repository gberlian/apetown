/** Wake filter for the hourly wake tick: deterministic, no model, no network.
 * A project wakes on the hour only when something changed since the wake before or a card can be worked on, and a
 * project whose state stays the same is woken less and less often (after 2 h, 4 h, then every 8 h) instead of repeating
 * "nothing to do" every hour. Owner messages, answered decisions and finished tasks are never filtered: they reach the
 * inbox through their own paths. `.board/harness.json` "wakePrecheck": "on" (default when unset), "shadow" (log only,
 * always wake) or "off". */
import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync } from "node:fs";
import path from "node:path";

export type WakeMode = "off" | "shadow" | "on";
/** An unset or unknown value means "on": the filter ships switched on. */
export const wakeMode = (mode: unknown): WakeMode => mode === "off" || mode === "shadow" || mode === "on" ? mode : "on";

export type WakeGateState = { signature?: string; streak?: number; lastAdmitted?: number };
export type WakeInputs = { actionable: number; activeTasks: number; cards: Record<string, string> | null; tasks: Record<string, string> };
export type WakeDecision = { admit: boolean; reason: "unknown" | "changed" | "actionable" | "idle" | "backoff"; signature: string; nextEligibleAt?: number };

const HOUR = 3_600_000;
export const wakeSignature = (i: WakeInputs): string =>
  createHash("sha256").update(JSON.stringify([i.cards ? Object.entries(i.cards).sort() : null, Object.entries(i.tasks).sort()])).digest("hex");

/** Same state as the last admitted wake: wait 2 h, then 4 h, then 8 h between wakes. A changed state wakes at once. */
export function admitWake(inputs: WakeInputs, state: WakeGateState, now: number): WakeDecision {
  const signature = wakeSignature(inputs);
  if (inputs.cards === null) return { admit: true, reason: "unknown", signature };
  if (state.signature !== undefined && state.signature !== signature) return { admit: true, reason: "changed", signature };
  if (!inputs.actionable && !inputs.activeTasks) return { admit: false, reason: "idle", signature };
  if (state.signature === signature && state.lastAdmitted !== undefined) {
    const next = state.lastAdmitted + HOUR * 2 ** Math.min(3, (state.streak ?? 0) + 1);
    if (now < next) return { admit: false, reason: "backoff", signature, nextEligibleAt: next };
  }
  return { admit: true, reason: "actionable", signature };
}

/** The state to keep after a decision: an admitted wake with the same state lengthens the next wait. */
export function nextGateState(state: WakeGateState, d: WakeDecision, now: number): WakeGateState {
  if (!d.admit) return state.signature === undefined ? { ...state, signature: d.signature } : state;
  const same = state.signature === d.signature;
  return { signature: d.signature, streak: same ? (state.streak ?? 0) + 1 : 0, lastAdmitted: now };
}

export function logWakeDecision(dir: string, mode: WakeMode, d: WakeDecision, now: number): void {
  try {
    mkdirSync(dir, { recursive: true });
    appendFileSync(path.join(dir, "wake-gate.jsonl"), JSON.stringify({ at: new Date(now).toISOString(), mode, admit: d.admit, reason: d.reason,
      ...(d.nextEligibleAt ? { nextEligibleAt: new Date(d.nextEligibleAt).toISOString() } : {}) }) + "\n");
  } catch {}
}
