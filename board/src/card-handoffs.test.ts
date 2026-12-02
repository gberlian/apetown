import { describe, expect, test, afterEach } from "bun:test";
import { mkdtempSync, rmSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cardChip, handoffsForCard, parseCardRef, readHandoffs, recordHandoff, resolveCard, type HandoffRecord } from "./card-handoffs.ts";

const GOALS = `# P

## 1. First
- **Plan:**
  - [x] * Alpha thing (session, 1h)
  - [ ] Beta thing one (session, 1h)
  - [~] Beta thing two (session, 1h)
  - [ ] Delta with id #AB12 (dev, 2h)

## 2. Second
- **Plan:**
  - [ ] Gamma (owner, 1h)
`;

describe("parseCardRef", () => {
  test("id forms", () => {
    expect(parseCardRef("id:ABC123")).toEqual({ kind: "id", id: "ABC123" });
    expect(parseCardRef("#ABC123")).toEqual({ kind: "id", id: "ABC123" });
  });
  test("prefix and empty", () => {
    expect(parseCardRef("Gamma")).toEqual({ kind: "prefix", text: "Gamma" });
    expect(parseCardRef("")).toBeNull();
    expect(parseCardRef("   ")).toBeNull();
  });
});

describe("resolveCard", () => {
  test("unique prefix, case-insensitive", () => {
    const r = resolveCard(GOALS, "gamma");
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.resultNo).toBe(2); expect(r.cardText.startsWith("Gamma")).toBe(true); expect(r.line).toBe(12); }
  });
  test("must marker is ignored", () => {
    const r = resolveCard(GOALS, "alpha");
    expect(r.ok && r.resultNo === 1 && r.cardText.startsWith("Alpha")).toBe(true);
  });
  test("ambiguous", () => expect(resolveCard(GOALS, "Beta")).toEqual({ ok: false, reason: "ambiguous" }));
  test("longer prefix disambiguates", () => {
    const r = resolveCard(GOALS, "beta thing two");
    expect(r.ok && r.line === 7).toBe(true);
  });
  test("not found", () => expect(resolveCard(GOALS, "Zeta")).toEqual({ ok: false, reason: "not-found" }));
  test("bad ref", () => expect(resolveCard(GOALS, "")).toEqual({ ok: false, reason: "bad-ref" }));
  test("id ref", () => {
    const r = resolveCard(GOALS, "id:AB12");
    expect(r.ok && r.resultNo === 1 && r.cardText.startsWith("Delta")).toBe(true);
    expect(resolveCard(GOALS, "#NOPE")).toEqual({ ok: false, reason: "not-found" });
  });
});

describe("record store", () => {
  let base = "";
  afterEach(() => { if (base) rmSync(base, { recursive: true, force: true }); base = ""; });
  const rec = (o: Partial<HandoffRecord>): HandoffRecord => ({ job: "j", card: "Gamma", project: "p", sentAt: "2026-12-02T11:00:00Z", status: "waiting", ...o });

  test("creates folders, appends, replaces by job id", () => {
    base = mkdtempSync(join(tmpdir(), "cht-"));
    const file = join(base, "a", "b", "handoffs.jsonl");
    recordHandoff(file, rec({ job: "j1" }));
    recordHandoff(file, rec({ job: "j2" }));
    recordHandoff(file, rec({ job: "j1", status: "replied", repliedAt: "2026-12-02T11:30:00Z" }));
    const lines = readFileSync(file, "utf8").trim().split("\n");
    expect(lines.length).toBe(2);
    const recs = readHandoffs(file);
    expect(recs.length).toBe(2);
    expect(recs.find((r) => r.job === "j1")!.status).toBe("replied");
    expect(recs.find((r) => r.job === "j1")!.repliedAt).toBe("2026-12-02T11:30:00Z");
  });

  test("readHandoffs skips broken lines and missing file", () => {
    base = mkdtempSync(join(tmpdir(), "cht-"));
    expect(readHandoffs(join(base, "none.jsonl"))).toEqual([]);
    const file = join(base, "h.jsonl");
    mkdirSync(base, { recursive: true });
    writeFileSync(file, `${JSON.stringify(rec({ job: "a" }))}\n{broken\n\n${JSON.stringify({ foo: 1 })}\n${JSON.stringify(rec({ job: "b" }))}\n`);
    expect(readHandoffs(file).map((r) => r.job)).toEqual(["a", "b"]);
    recordHandoff(file, rec({ job: "a", status: "applied" }));
    expect(readHandoffs(file).find((r) => r.job === "a")!.status).toBe("applied");
  });
});

describe("handoffsForCard", () => {
  const recs: HandoffRecord[] = [
    { job: "1", card: "Gamma", project: "p", sentAt: "", status: "waiting" },
    { job: "2", card: "Beta thing", project: "p", sentAt: "", status: "waiting" },
    { job: "3", card: "beta thing two", project: "p", sentAt: "", status: "replied" },
  ];
  test("matches by prefix against card text", () => {
    expect(handoffsForCard(recs, "Gamma (owner, 1h)").map((r) => r.job)).toEqual(["1"]);
    expect(handoffsForCard(recs, "* Beta thing two (session, 1h)").map((r) => r.job)).toEqual(["2", "3"]);
    expect(handoffsForCard(recs, "Beta thing one").map((r) => r.job)).toEqual(["2"]);
    expect(handoffsForCard(recs, "Zeta")).toEqual([]);
  });
});

describe("cardChip", () => {
  const now = Date.parse("2026-12-02T12:00:00Z");
  const r = (job: string, status: HandoffRecord["status"], sentAt = "2026-12-02T11:00:00Z"): HandoffRecord => ({ job, card: "Gamma", project: "p", sentAt, status });
  test("empty", () => expect(cardChip([], now)).toEqual({ label: "", waiting: false }));
  test("waiting", () => expect(cardChip([r("a", "waiting"), r("b", "waiting")], now)).toEqual({ label: "waiting on 2 handoffs", waiting: true }));
  test("overdue by age", () => {
    const c = cardChip([r("a", "waiting"), r("b", "waiting", "2026-12-02T01:00:00Z")], now);
    expect(c.waiting).toBe(true);
    expect(c.label).toMatch(/overdue/);
    expect(cardChip([r("a", "waiting", "2026-12-02T01:00:00Z")], now, 24).label).toBe("waiting on 1 handoff");
  });
  test("replied / applied / lost", () => {
    expect(cardChip([r("a", "replied")], now)).toEqual({ label: "reply received", waiting: false });
    expect(cardChip([r("a", "applied")], now)).toEqual({ label: "applied", waiting: false });
    expect(cardChip([r("a", "lost"), r("b", "applied")], now)).toEqual({ label: "lost: 1", waiting: true });
  });
});
