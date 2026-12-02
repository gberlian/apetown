import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleCardHandoffsApi } from "./card-handoffs-api.ts";
import type { BoardConfig } from "./config.ts";

const GOALS = `# P

## 1. First
- **Plan:**
  - [x] * Alpha thing (session, 1h)
  - [ ] Beta thing one (session, 1h)
  - [~] Beta thing two (session, 1h)

## 2. Second
- **Plan:**
  - [ ] Gamma (owner, 1h)
`;

const ORIGIN = "http://" + [127, 0, 0, 1].join(".") + ":4000";
let root = "";
let config: BoardConfig;
let savedDemo: string | undefined;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "card-handoffs-api-"));
  mkdirSync(join(root, "demo-ray"), { recursive: true });
  writeFileSync(join(root, "demo-ray", "GOALS.md"), GOALS);
  writeFileSync(join(root, "rays.txt"), "demo-ray\n");
  config = {
    raysRoot: root, codeRoot: root, claudeProjectsDir: root, dataDir: root, port: 0, host: [127, 0, 0, 1].join("."),
    integrations: {} as BoardConfig["integrations"], actions: true,
  };
  savedDemo = process.env.RAY_BOARD_DEMO;
  delete process.env.RAY_BOARD_DEMO;
});
afterEach(() => {
  if (savedDemo === undefined) delete process.env.RAY_BOARD_DEMO; else process.env.RAY_BOARD_DEMO = savedDemo;
  rmSync(root, { recursive: true, force: true });
});

const get = (ray = "demo-ray") => handleCardHandoffsApi(new Request(`${ORIGIN}/api/board/rays/${ray}/card-handoffs`), config);
const post = (body: unknown, ray = "demo-ray", headers: Record<string, string> = {}) =>
  handleCardHandoffsApi(new Request(`${ORIGIN}/api/board/rays/${ray}/card-handoffs`, {
    method: "POST", headers: { "content-type": "application/json", origin: ORIGIN, ...headers }, body: JSON.stringify(body),
  }), config);

describe("handleCardHandoffsApi", () => {
  test("ignores other paths", async () => {
    expect(await handleCardHandoffsApi(new Request(`${ORIGIN}/api/board/rays/demo-ray/goals`), config)).toBeNull();
  });

  test("GET with no records returns empty cards, no-store", async () => {
    const r = (await get())!;
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(await r.json()).toEqual({ cards: [] });
  });

  test("POST then GET shows a waiting chip", async () => {
    const r = (await post({ job: "job-1", card: "gamma", person: "ann" }))!;
    expect(r.status).toBe(201);
    const rec = await r.json();
    expect(rec).toMatchObject({ job: "job-1", card: "Gamma", project: "demo-ray", status: "waiting", person: "ann" });
    expect(typeof rec.sentAt).toBe("string");
    const store = readFileSync(join(root, "demo-ray", ".board", "card-handoffs.jsonl"), "utf8");
    expect(store).toContain("job-1");
    const body = await (await get())!.json();
    expect(body.cards).toHaveLength(1);
    expect(body.cards[0]).toMatchObject({ card: "Gamma", resultNo: 2, chip: "waiting on 1 handoff", waiting: true });
    expect(body.cards[0].handoffs[0].job).toBe("job-1");
  });

  test("second POST for the same job updates status to replied", async () => {
    await post({ job: "job-2", card: "Alpha" });
    const r = (await post({ job: "job-2", card: "Alpha", status: "replied" }))!;
    expect(r.status).toBe(200);
    const rec = await r.json();
    expect(rec.status).toBe("replied");
    expect(typeof rec.repliedAt).toBe("string");
    const body = await (await get())!.json();
    expect(body.cards).toHaveLength(1);
    expect(body.cards[0]).toMatchObject({ card: "Alpha thing", resultNo: 1, chip: "reply received", waiting: false });
    expect(body.cards[0].handoffs).toHaveLength(1);
  });

  test("ambiguous card is 409", async () => {
    const r = (await post({ job: "job-3", card: "Beta" }))!;
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ error: "ambiguous" });
  });

  test("unknown card is 404", async () => {
    const r = (await post({ job: "job-4", card: "Zeta" }))!;
    expect(r.status).toBe(404);
    expect(await r.json()).toEqual({ error: "not-found" });
  });

  test("empty card ref is 400 bad-ref", async () => {
    const r = (await post({ job: "job-5", card: "  " }))!;
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: "bad-ref" });
  });

  test("unknown ray is 404", async () => {
    expect((await get("nope"))!.status).toBe(404);
    expect((await post({ job: "j", card: "Gamma" }, "nope"))!.status).toBe(404);
  });

  test("bad ray name is 400", async () => {
    const r = (await get(encodeURIComponent("..bad")))!;
    expect(r.status).toBe(400);
    expect((await get("%E0%A4%A"))!.status).toBe(400);
  });

  test("cross-origin POST is refused and records nothing", async () => {
    const r = (await post({ job: "job-6", card: "Gamma" }, "demo-ray", { origin: "http://evil.example" }))!;
    expect(r.status).toBe(403);
    const r2 = (await post({ job: "job-6", card: "Gamma" }, "demo-ray", { "sec-fetch-site": "cross-site", origin: "" }))!;
    expect(r2.status).toBe(403);
    expect((await (await get())!.json()).cards).toEqual([]);
  });

  test("writes refused when actions are off or in demo mode", async () => {
    config.actions = false;
    expect((await post({ job: "job-7", card: "Gamma" }))!.status).toBe(403);
    config.actions = true;
    process.env.RAY_BOARD_DEMO = "1";
    expect((await post({ job: "job-7", card: "Gamma" }))!.status).toBe(403);
  });

  test("invalid status and non-JSON bodies are rejected", async () => {
    expect((await post({ job: "job-8", card: "Gamma", status: "bogus" }))!.status).toBe(400);
    const r = (await handleCardHandoffsApi(new Request(`${ORIGIN}/api/board/rays/demo-ray/card-handoffs`, {
      method: "POST", headers: { "content-type": "text/plain", origin: ORIGIN }, body: "x",
    }), config))!;
    expect(r.status).toBe(415);
  });
});
