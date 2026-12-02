// Handoff-on-card records (docs/design/handoff-on-card.md, build step 2).
// Standalone library: card reference parsing/resolution against GOALS.md,
// a small .jsonl store of handoff records, and the card chip summary.
// Not wired into the server or UI yet.
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export type CardRef = { kind: "id"; id: string } | { kind: "prefix"; text: string };

export type ResolveResult =
  | { ok: true; resultNo: number; cardText: string; line: number }
  | { ok: false; reason: "not-found" | "ambiguous" | "bad-ref" };

export type HandoffStatus = "waiting" | "replied" | "applied" | "lost" | "overdue";

export type HandoffRecord = {
  job: string;
  card: string;
  project: string;
  sentAt: string;
  status: HandoffStatus;
  repliedAt?: string;
  person?: string;
};

/** 'id:ABC123' or '#ABC123' is an id; other non-empty text is a prefix; empty is null. */
export function parseCardRef(ref: string): CardRef | null {
  const t = (ref ?? "").trim();
  if (!t) return null;
  const m = /^(?:id:|#)\s*(\S+)$/i.exec(t);
  if (m) return { kind: "id", id: m[1]! };
  return { kind: "prefix", text: t };
}

type ParsedCard = { resultNo: number; text: string; raw: string; line: number };

/** Strips the optional '*' must marker and the trailing '(who, duration)'. */
export function normalizeCardText(text: string): string {
  let t = text.trim();
  t = t.replace(/^\*\s*/, "");
  t = t.replace(/\s*\([^()]*\)\s*$/, "");
  return t.trim();
}

/** Parses '## N. Title' results and '- [ ]', '- [~]', '- [x]' cards. Line numbers are 1-based. */
export function parseCards(goalsMd: string): ParsedCard[] {
  const cards: ParsedCard[] = [];
  let resultNo = 0;
  const lines = goalsMd.split(/\r?\n/);
  lines.forEach((ln, i) => {
    const h = /^##\s+(\d+)\.\s+/.exec(ln);
    if (h) { resultNo = Number(h[1]); return; }
    if (!resultNo) return;
    const c = /^\s+-\s+\[[ xX~]\]\s+(.*)$/.exec(ln);
    if (c) {
      const raw = c[1]!.trim();
      cards.push({ resultNo, text: normalizeCardText(raw), raw: raw.replace(/^\*\s*/, ""), line: i + 1 });
    }
  });
  return cards;
}

function cardHasId(raw: string, id: string): boolean {
  const esc = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[\\s({\\[])(?:id:|#)${esc}(?=$|[\\s)}\\],.;])`, "i").test(raw);
}

/** Resolves a card reference against GOALS.md; rejects ambiguous or missing matches. */
export function resolveCard(goalsMd: string, ref: string): ResolveResult {
  const parsed = parseCardRef(ref);
  if (!parsed) return { ok: false, reason: "bad-ref" };
  const cards = parseCards(goalsMd ?? "");
  let matches: ParsedCard[];
  if (parsed.kind === "id") {
    matches = cards.filter((c) => cardHasId(c.raw, parsed.id));
  } else {
    const p = normalizeCardText(parsed.text).toLowerCase() || parsed.text.toLowerCase();
    matches = cards.filter((c) => c.text.toLowerCase().startsWith(p));
  }
  if (matches.length === 0) return { ok: false, reason: "not-found" };
  if (matches.length > 1) return { ok: false, reason: "ambiguous" };
  const c = matches[0]!;
  return { ok: true, resultNo: c.resultNo, cardText: c.raw, line: c.line };
}

function isRecord(x: any): x is HandoffRecord {
  return !!x && typeof x === "object" && typeof x.job === "string" && x.job !== "" &&
    typeof x.card === "string" && typeof x.status === "string";
}

/** Reads all records; broken lines are skipped. A later line with the same job id wins. */
export function readHandoffs(file: string): HandoffRecord[] {
  if (!existsSync(file)) return [];
  let text = "";
  try { text = readFileSync(file, "utf8"); } catch { return []; }
  const byJob = new Map<string, HandoffRecord>();
  for (const ln of text.split(/\r?\n/)) {
    if (!ln.trim()) continue;
    try {
      const r = JSON.parse(ln);
      if (isRecord(r)) { byJob.delete(r.job); byJob.set(r.job, r); }
    } catch { /* skip broken line */ }
  }
  return [...byJob.values()];
}

/** Appends a record; if the job id already exists, rewrites the file (temp + rename) with it replaced. */
export function recordHandoff(file: string, rec: HandoffRecord): void {
  if (!isRecord(rec)) throw new Error("recordHandoff: invalid record");
  mkdirSync(dirname(file), { recursive: true });
  const line = JSON.stringify(rec) + "\n";
  if (!existsSync(file)) { appendFileSync(file, line); return; }
  const raw = readFileSync(file, "utf8");
  let found = false;
  const kept: string[] = [];
  for (const ln of raw.split(/\r?\n/)) {
    if (!ln.trim()) continue;
    try {
      const r = JSON.parse(ln);
      if (r && r.job === rec.job) {
        if (!found) kept.push(JSON.stringify(rec));
        found = true;
        continue;
      }
    } catch { /* keep broken lines untouched */ }
    kept.push(ln);
  }
  if (!found) { appendFileSync(file, line); return; }
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, kept.join("\n") + "\n");
  renameSync(tmp, file);
}

/** Records whose card prefix matches the given card text (marker and '(who, duration)' ignored). */
export function handoffsForCard(records: HandoffRecord[], cardText: string): HandoffRecord[] {
  const t = normalizeCardText(cardText ?? "").toLowerCase();
  if (!t) return [];
  return (records ?? []).filter((r) => {
    const p = normalizeCardText(r.card ?? "").toLowerCase();
    return p !== "" && t.startsWith(p);
  });
}

function plural(n: number, w: string): string { return `${n} ${w}${n === 1 ? "" : "s"}`; }

/** Summary chip for a card's handoffs. A waiting record older than overdueHours counts as overdue. */
export function cardChip(records: HandoffRecord[], now: number, overdueHours = 6): { label: string; waiting: boolean } {
  const recs = records ?? [];
  if (recs.length === 0) return { label: "", waiting: false };
  const limit = overdueHours * 3600_000;
  let waiting = 0, overdue = 0, lost = 0, replied = 0, applied = 0;
  for (const r of recs) {
    if (r.status === "waiting") {
      const t = Date.parse(r.sentAt);
      if (Number.isFinite(t) && now - t > limit) overdue++; else waiting++;
    } else if (r.status === "overdue") overdue++;
    else if (r.status === "lost") lost++;
    else if (r.status === "replied") replied++;
    else if (r.status === "applied") applied++;
  }
  const active = waiting + overdue;
  if (active > 0) {
    let label = overdue > 0 && waiting === 0
      ? `overdue: ${overdue}`
      : `waiting on ${plural(active, "handoff")}` + (overdue > 0 ? ` (${overdue} overdue)` : "");
    if (lost > 0) label += `, lost: ${lost}`;
    return { label, waiting: true };
  }
  if (lost > 0) return { label: `lost: ${lost}`, waiting: true };
  if (replied > 0) return { label: "reply received", waiting: false };
  if (applied > 0) return { label: "applied", waiting: false };
  return { label: "", waiting: false };
}
