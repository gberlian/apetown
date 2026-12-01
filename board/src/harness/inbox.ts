/** The harness inbox (docs: coordinator/docs/goals/harness/SPEC.md "Inbox"): everything that should reach a project's
 * next turn (owner messages, landed handoffs, answered decisions, wake ticks) waits in .board/harness/inbox.jsonl and is
 * combined into ONE message when the current turn ends. */
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

export type InboxKind = "owner" | "handoff" | "decision" | "wake" | "note";
export type InboxItem = { at: string; kind: InboxKind; text?: string; ref?: string; notBefore?: string };

export const harnessDir = (raysRoot: string, ray: string) => path.join(raysRoot, ray, ".board", "harness");
const inboxFile = (raysRoot: string, ray: string) => path.join(harnessDir(raysRoot, ray), "inbox.jsonl");

export function enqueue(raysRoot: string, ray: string, item: InboxItem): void {
  if (!/^[\w-]+$/.test(ray)) throw new Error("bad project name");
  mkdirSync(harnessDir(raysRoot, ray), { recursive: true });
  appendFileSync(inboxFile(raysRoot, ray), JSON.stringify(item) + "\n");
}

export function pending(raysRoot: string, ray: string, now = Date.now()): InboxItem[] {
  const f = inboxFile(raysRoot, ray);
  if (!existsSync(f)) return [];
  return readFileSync(f, "utf8").split(/\r?\n/).filter(Boolean).flatMap((l) => { try { return [JSON.parse(l) as InboxItem]; } catch { return []; } })
    .filter((i) => !i.notBefore || Date.parse(i.notBefore) <= now);
}

/** Takes every due item out of the inbox (later-scheduled ones stay), oldest first. */
export function drain(raysRoot: string, ray: string, now = Date.now()): InboxItem[] {
  const f = inboxFile(raysRoot, ray);
  if (!existsSync(f)) return [];
  const all = readFileSync(f, "utf8").split(/\r?\n/).filter(Boolean).flatMap((l) => { try { return [JSON.parse(l) as InboxItem]; } catch { return []; } });
  const due = all.filter((i) => !i.notBefore || Date.parse(i.notBefore) <= now);
  const later = all.filter((i) => !due.includes(i));
  const tmp = f + ".tmp";
  writeFileSync(tmp, later.map((i) => JSON.stringify(i) + "\n").join(""));
  renameSync(tmp, f);
  return due.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** One message from many items: the owner's words first, then everything else that happened, in time order. */
export function combine(items: InboxItem[]): string {
  const owner = items.filter((i) => i.kind === "owner");
  const rest = items.filter((i) => i.kind !== "owner");
  const line = (i: InboxItem) => `- ${i.at.slice(0, 16).replace("T", " ")} ${i.kind}${i.ref ? ` (${i.ref})` : ""}: ${i.text ?? ""}`;
  const parts: string[] = [];
  if (owner.length) parts.push("## From the owner\n" + owner.map((i) => owner.length === 1 ? i.text ?? "" : line(i)).join("\n"));
  if (rest.length) parts.push("## Since the last turn\n" + rest.map(line).join("\n"));
  return parts.join("\n\n");
}
