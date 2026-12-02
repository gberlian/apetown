#!/usr/bin/env bun
/**
 * Acceptance test for the board: a brand-new project goes through the whole flow by itself.
 *
 *   bun scripts/e2e-new-project.ts [--keep] [--board http://localhost:5195] [--root ~/rays] [--timeout-min 30]
 *                                  [--auth oauth|relay|apikey] [--report-dir DIR] [--ray NAME --attach]
 *
 * It runs against a running board (it tests the running system). It creates a project with the vision "A simple clock
 * web app" and the purpose "show the current time", then only answers the agent's inline decisions with their first
 * option, through the same answer API the board's buttons use, and waits for:
 *   1 the first harness turn starts by itself
 *   2 that turn plans a task with a validate.ts for role "dev"
 *   3 the task's check failed once before any work (check-the-check)
 *   4 the built-in dev role takes it (running) and progress lines appear
 *   5 validation passes (done), or the task fails after 3 attempts
 *   6 the task's card is [x] in GOALS.md
 *   7 a new turn ran after the card moved and planned the next cards or declared the result done
 *   8 the app works: its page shows a time within 1 minute of now
 * It prints a PASS/FAIL table with times, writes it (with screenshots) as a Markdown report, hides the test project
 * (.board/hidden) unless --keep, and exits 0 only when all eight steps pass. --attach --ray NAME re-checks an existing
 * project instead of creating one (no new turn is forced; useful after a fix lands).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { findChrome } from "../board/src/check-lib.ts";

const argv = process.argv.slice(2);
const flag = (n: string) => argv.includes("--" + n);
const opt = (n: string, d: string) => { const i = argv.indexOf("--" + n); return i >= 0 && argv[i + 1] ? argv[i + 1]! : d; };
const BOARD = opt("board", "http://localhost:5195").replace(/\/$/, "");
const ROOT = opt("root", process.env.RAYS_ROOT || path.join(homedir(), "rays"));
const TIMEOUT_MS = Number(opt("timeout-min", "30")) * 60_000;
const AUTH = opt("auth", "oauth");
const REPORT_DIR = opt("report-dir", path.join(process.cwd(), "e2e-report"));
const CHROME = findChrome();
const LOOP = [127, 0, 0, 1].join(".");
const VISION = "A simple clock web app", PURPOSE = "show the current time";

const t0 = Date.now();
const stamp = new Date(t0).toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 13); // 20261202-1530
const RAY = flag("attach") ? opt("ray", "") : `e2e-clock-${stamp.slice(4).replace("-", "")}`;
const dir = path.join(ROOT, RAY);
const clock = () => new Date().toISOString().slice(11, 19);
let start = t0;   // attach mode: the project's first turn
const since = (at: number) => `${Math.round((at - start) / 1000)} s`;
const log = (s: string) => console.log(`[${clock()}] ${s}`);

type Step = { n: number; name: string; status: "PASS" | "FAIL" | "WAIT"; at?: number; evidence: string };
const steps: Step[] = [
  "first harness turn starts by itself",
  "a task with validate.ts is planned for role dev",
  "the check failed once before work (check-the-check)",
  "the dev role runs it and progress lines appear",
  "validation passes (done)",
  "the card is done in GOALS.md",
  "a new turn after the card moved plans the next cards or closes the result",
  "the app shows a time within 1 minute of now",
].map((name, i) => ({ n: i + 1, name, status: "WAIT" as const, evidence: "" }));
const pass = (n: number, evidence: string, at = Date.now()) => {
  const s = steps[n - 1]!; if (s.status === "PASS") return; s.status = "PASS"; s.at = at; s.evidence = evidence;
  log(`PASS ${n} ${s.name} (${since(at)}): ${evidence.split("\n")[0]!.slice(0, 160)}`);
};
const fail = (n: number, evidence: string) => {
  const s = steps[n - 1]!; if (s.status === "PASS") return; s.status = "FAIL"; s.at = Date.now(); s.evidence = evidence;
  log(`FAIL ${n} ${s.name}: ${evidence.split("\n")[0]!.slice(0, 200)}`);
};
const note = (n: number, evidence: string) => { const s = steps[n - 1]!; if (s.status === "WAIT") s.evidence = evidence; };

// ---------- board API ----------
let token = "";
async function getToken() {
  const html = await (await fetch(BOARD + "/board/projects", { cache: "no-store" } as any)).text();
  const m = /"x-decision-token":"([^"]+)"/.exec(html) ?? /DECISION_TOKEN = "([^"]+)"/.exec(html);
  if (!m) throw new Error("no page token on /board/projects");
  token = m[1]!;
}
async function post(p: string, body: unknown) {
  if (!token) await getToken();
  const send = () => fetch(BOARD + p, { method: "POST", body: JSON.stringify(body),
    headers: { "content-type": "application/json", "x-decision-token": token, origin: BOARD } });
  let r = await send();
  if (r.status === 403) { await getToken(); r = await send(); }
  const text = await r.text(); let out: any; try { out = JSON.parse(text); } catch { out = { raw: text.slice(0, 300) }; }
  if (!r.ok) throw new Error(`${p} ${r.status}: ${out.error ?? out.raw ?? text.slice(0, 200)}`);
  return out;
}
async function get(p: string): Promise<any> {
  try { const r = await fetch(BOARD + p, { cache: "no-store" } as any); if (!r.ok) return null; return await r.json(); } catch { return null; }
}
const readJson = (f: string) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };
const readText = (f: string) => { try { return readFileSync(f, "utf8"); } catch { return ""; } };
const turns = (): any[] => readText(path.join(dir, ".board", "harness", "turns.jsonl")).split(/\r?\n/).filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
const taskIds = (): string[] => { try { return readdirSync(path.join(dir, ".board", "tasks")).filter((x) => !x.startsWith(".")).sort(); } catch { return []; } };
const taskJson = (id: string) => readJson(path.join(dir, ".board", "tasks", id, "task.json"));
const progressLines = (id: string): any[] => readText(path.join(dir, ".board", "tasks", id, "progress.jsonl")).split(/\r?\n/).filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
const toolsOf = (turn: any): any[] => (turn.steps ?? []).flatMap((s: any) => s.tools ?? []);

// ---------- decisions: answer every pending one of this project with its first option ----------
const answered = new Map<string, string>();
async function answerDecisions() {
  const d = await get("/api/decisions");
  for (const item of (d?.items ?? []) as any[]) {
    if (item.ray !== RAY || item.state !== "pending" || !item.decision || answered.has(item.id)) continue;
    const dec = item.decision; let body: any, said: string;
    if (dec.questions?.length) {
      const answers: Record<string, any> = {};
      for (const q of dec.questions) answers[q.key] = q.options?.length ? { key: q.options[0].key } : { note: "Yes, go ahead with your default." };
      body = { ray: RAY, id: item.id, answers }; said = Object.entries(answers).map(([k, v]) => `${k}=${v.key ?? v.note}`).join(", ");
    } else {
      const key = dec.options?.[0]?.key ?? "ok";
      body = { ray: RAY, id: item.id, key, note: "" }; said = key;
    }
    try { await post("/api/decisions/answer", body); answered.set(item.id, `${dec.title}: ${said}`); log(`answered decision ${item.id} "${dec.title}" with ${said}`); }
    catch (e) { answered.set(item.id, `FAILED to answer ${dec.title}: ${(e as Error).message}`); log(`could not answer ${item.id}: ${(e as Error).message}`); }
  }
}

// ---------- screenshots and the app page ----------
let browser: any = null;
async function chrome() {
  if (browser) return browser;
  let puppeteer: any = null;
  for (const from of [path.join(import.meta.dir, "..", "board", "package.json"), path.join(process.cwd(), "package.json")]) { try { puppeteer = createRequire(from)("puppeteer-core"); break; } catch {} }
  if (!puppeteer) throw new Error("puppeteer-core is not installed: run `bun add puppeteer-core` in the board folder");
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-first-run", "--no-default-browser-check"] });
  return browser;
}
const shots: { label: string; file: string }[] = [];
const shotDir = path.join(REPORT_DIR, `${stamp}-clock`);
async function shoot(url: string, label: string, wait = 2500, click?: string): Promise<string> {
  try {
    const b = await chrome(); const page = await b.newPage();
    await page.setViewport({ width: 1280, height: 860 });
    await page.goto(url, { waitUntil: "networkidle2", timeout: 30_000 }).catch(() => {});
    await new Promise((r) => setTimeout(r, wait));
    if (click) await page.evaluate((text: string) => {
      const el = [...document.querySelectorAll("li, .card, [data-card], button, a, div")].reverse().find((e) => (e as HTMLElement).innerText?.trim().startsWith(text)) as HTMLElement | undefined;
      el?.click();
    }, click).catch(() => {});
    if (click) await new Promise((r) => setTimeout(r, 2500));
    const text: string = await page.evaluate(() => document.body?.innerText ?? "").catch(() => "");
    mkdirSync(shotDir, { recursive: true });
    const file = path.join(shotDir, label.replace(/[^a-z0-9]+/gi, "-").toLowerCase() + ".png");
    await page.screenshot({ path: file });
    shots.push({ label, file });
    await page.close();
    return text;
  } catch (e) { log(`screenshot ${label} failed: ${(e as Error).message}`); return ""; }
}

/** Times on the page (HH:MM or HH:MM:SS, 12 or 24 h) within 60 s of now, in local time or UTC. */
function timeWithinMinute(text: string, now = new Date()): string | null {
  const re = /\b([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?\s*([AaPp][Mm])?/g;
  for (const m of text.matchAll(re)) {
    let h = Number(m[1]); const min = Number(m[2]), sec = m[3] ? Number(m[3]) : null, ap = m[4]?.toLowerCase();
    if (ap === "pm" && h < 12) h += 12; if (ap === "am" && h === 12) h = 0;
    for (const base of [{ h: now.getHours(), m: now.getMinutes(), s: now.getSeconds() }, { h: now.getUTCHours(), m: now.getUTCMinutes(), s: now.getUTCSeconds() }]) {
      const a = h * 3600 + min * 60 + (sec ?? 0), b = base.h * 3600 + base.m * 60 + base.s;
      const diff = Math.min(Math.abs(a - b), 86400 - Math.abs(a - b));
      if (diff <= (sec === null ? 120 : 60)) return m[0]!;
    }
  }
  return null;
}

/** The project's URLs: the services API first (a process the board tracks for this project), then the URLs and ports
 * in its tasks' validate.ts. README URLs are not trusted: on 1 Dec a README's localhost:3000 was another app's page. */
async function appUrls(): Promise<{ url: string; from: string }[]> {
  const out: { url: string; from: string }[] = [];
  const add = (url: string, from: string) => { url = url.replace(/[)"'`,;.\]]+$/, ""); if (!out.some((o) => o.url === url)) out.push({ url, from }); };
  const svc = await get(`/api/rays/${RAY}/services`);
  for (const s of (svc?.services ?? svc?.rows ?? (Array.isArray(svc) ? svc : [])) as any[]) {
    for (const u of [s.url, ...(s.urls ?? [])].filter(Boolean)) add(String(u), `services API (${s.name ?? "?"})`);
    for (const p of [s.port, ...(s.ports ?? [])].filter(Boolean)) add(`http://${LOOP}:${typeof p === "object" ? p.port : p}/`, `services API port (${s.name ?? "?"})`);
  }
  for (const id of taskIds()) {
    const t = readText(path.join(dir, ".board", "tasks", id, "validate.ts")), from = `validate.ts of ${id}`;
    for (const m of t.matchAll(/https?:\/\/(?:127\.0\.0\.1|localhost):\d{2,5}[^\s"'`)]*/g)) add(m[0], from);
    for (const m of t.matchAll(/\bport\s*[:=]\s*(\d{2,5})\b/gi)) add(`http://${LOOP}:${m[1]}/`, from + " (port)");
  }
  return out.filter((o) => !o.url.startsWith(BOARD));
}

/** When no service runs the app, start it the way its check does (the spawn command in validate.ts, else the package
 * start script, else server.ts or index.ts), on a free port; the caller stops it. */
async function startLikeTheCheck(): Promise<{ url: string; how: string; stop: () => void } | null> {
  const port = 39000 + Math.floor(Math.random() * 900);
  let cmd: string[] | null = null, how = "";
  for (const id of taskIds()) {
    const m = /Bun\.spawn\(\s*\[([^\]]+)\]/.exec(readText(path.join(dir, ".board", "tasks", id, "validate.ts")));
    const parts = m ? [...m[1]!.matchAll(/["'`]([^"'`]+)["'`]/g)].map((x) => x[1]!) : [];
    if (parts.length) { cmd = parts; how = `the command in validate.ts of ${id}`; break; }
  }
  const pkg = readJson(path.join(dir, "package.json"));
  if (!cmd && pkg?.scripts?.start) { cmd = ["bun", "run", "start"]; how = "the package start script"; }
  if (!cmd) for (const f of ["server.ts", "index.ts", "server.js", "index.js"]) if (existsSync(path.join(dir, f))) { cmd = ["bun", f]; how = f; break; }
  if (!cmd) return null;
  if (cmd[0] === "bun") cmd[0] = process.execPath;
  const p = Bun.spawn(cmd, { cwd: dir, env: { ...process.env, PORT: String(port) }, stdout: "ignore", stderr: "ignore", windowsHide: true } as any);
  const url = `http://${LOOP}:${port}/`;
  for (let i = 0; i < 60; i++) { try { await fetch(url, { signal: AbortSignal.timeout(1000) }); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
  return { url, how: `${cmd.map((c) => path.basename(c)).join(" ")} (${how}) with PORT=${port}`, stop: () => { try { p.kill(); } catch {} } };
}

// ---------- the run ----------
async function create() {
  if (flag("attach")) { if (!RAY || !existsSync(dir)) throw new Error("--attach needs --ray NAME of an existing project"); log(`attached to ${RAY}`); return; }
  log(`creating project ${RAY} (provider claude, sign-in ${AUTH})`);
  await getToken();
  const out = await post("/api/projects/create", { name: RAY, mission: VISION, purpose: PURPOSE, provider: "claude", auth: AUTH });
  log(`created: ${JSON.stringify(out)}`);
}

let taskId = "", cardDoneAt = 0, runningShot = false, lastTurnCount = 0;
async function tick() {
  await answerDecisions();
  const chat = await get(`/api/rays/${RAY}/chat`);
  const all = turns();
  // 1. first turn starts by itself
  if (steps[0]!.status !== "PASS") {
    if (flag("attach") && all.length) start = Math.min(start, Date.parse(all[0].at));
    if (flag("attach") && all.length) pass(1, `first turn recorded at ${all[0].at} (${Math.round(all[0].ms / 1000)} s, ${all[0].reason})`, Date.parse(all[0].at));
    else if (chat?.activity?.state === "running") pass(1, `board shows the project working on a turn since ${chat.activity.since ?? "now"}`, chat.activity.since ? Date.parse(chat.activity.since) : Date.now());
    else if (all.length) pass(1, `turn recorded at ${all[0].at} (${Math.round(all[0].ms / 1000)} s, ${all[0].reason}${all[0].error ? ", error: " + all[0].error : ""})`, Date.parse(all[0].at));
  }
  if (all.length !== lastTurnCount) {
    for (const t of all.slice(lastTurnCount)) log(`turn ${t.at} ${Math.round(t.ms / 1000)} s ${t.reason}${t.error ? " ERROR " + t.error.slice(0, 200) : ""}; tools: ${toolsOf(t).map((x: any) => x.name).join(", ") || "none"}`);
    lastTurnCount = all.length;
  }
  // 2. a dev task with validate.ts
  if (!taskId) {
    // The first task the executor takes: the planner's order, then the oldest (as nextTask in executor.ts).
    const dev = taskIds().map((id) => ({ id, t: taskJson(id), v: readText(path.join(dir, ".board", "tasks", id, "validate.ts")) }))
      .filter((x) => x.t?.role === "dev" && x.v.trim())
      .sort((a, b) => (a.t.order ?? 1e9) - (b.t.order ?? 1e9) || String(a.t.createdAt).localeCompare(b.t.createdAt) || a.id.localeCompare(b.id));
    const taken = dev.filter((x) => x.t.status !== "planned").sort((a, b) => String(a.t.attempts?.[0]?.at ?? "").localeCompare(String(b.t.attempts?.[0]?.at ?? "")));
    // While the planning turn still runs, wait: it may yet plan the task with order 1.
    const first = taken[0] ?? (chat?.activity?.state === "running" ? undefined : dev[0]);
    if (first) { taskId = first.id; pass(2, `task ${first.id} "${first.t.title}" for role dev (order ${first.t.order ?? "-"}), card "${first.t.card}", validate.ts ${first.v.length} bytes; ${dev.length} dev task(s) planned`, Date.parse(first.t.createdAt)); }
    if (!taskId) {
      const ids = taskIds(); const planTools = all.flatMap(toolsOf).filter((x: any) => x.name === "plan_task");
      note(2, ids.length ? `tasks so far: ${ids.map((id) => `${id} role ${taskJson(id)?.role}`).join("; ")}` : planTools.length ? `plan_task called ${planTools.length}x, no task folder: ${planTools.map((x: any) => x.out ?? "").join(" | ").slice(0, 600)}` : `no task yet; ${all.length} turns recorded`);
      if (all.length && !all.some((t) => !t.error) && all.length >= 2) note(2, `every turn failed: ${all.at(-1).error}`);
    }
  }
  if (!taskId) return;
  const folder = path.join(dir, ".board", "tasks", taskId), t = taskJson(taskId), prog = progressLines(taskId);
  // 3. check-the-check
  if (steps[2]!.status !== "PASS") {
    const pre = t?.precheck ?? t?.checkBefore ?? t?.checkTheCheck;
    const preLine = prog.find((p) => /precheck|check-the-check|check the check|before (any |the )?work/i.test(p.text ?? ""));
    const zeroLog = ["0.log", "pre.log", "precheck.log"].map((f) => path.join(folder, "validation", f)).find(existsSync);
    const preFile = ["precheck.json", "precheck.log", "check-before.json"].map((f) => path.join(folder, f)).find(existsSync);
    const turnOut = all.flatMap(toolsOf).find((x: any) => x.name === "plan_task" && /fails before the work|exit [1-9]/.test(x.out ?? "") && (x.out ?? "").includes(taskId));
    if (pre) pass(3, `task.json records the check before work: ${JSON.stringify(pre).slice(0, 300)}`);
    else if (preFile) pass(3, `${path.basename(preFile)} in the task folder: ${readText(preFile).slice(0, 300)}`);
    else if (zeroLog) pass(3, `validation/${path.basename(zeroLog)}: ${readText(zeroLog).slice(0, 300)}`);
    else if (preLine) pass(3, `progress line ${preLine.at}: ${preLine.text}`, Date.parse(preLine.at));
    else if (turnOut) pass(3, `the planning tool ran validate.ts before work and it failed: ${(/precheck":"([^"]+)/.exec(turnOut.out)?.[1] ?? turnOut.out).slice(0, 300)} (recorded in the turn log, not in the task folder)`);
    else note(3, "no record of validate.ts failing before work: not in task.json, the task folder, progress.jsonl, nor the plan_task output of a finished turn");
  }
  // 4. running + progress
  const statusLine = (s: string) => prog.find((p) => p.kind === "status" && p.text === s);
  if (steps[3]!.status !== "PASS") {
    const api = await get(`/api/rays/${RAY}/tasks/${taskId}/progress?after=0`);
    const items = (api?.items ?? prog) as any[];
    const ran = statusLine("running") ?? (t && t.status !== "planned" ? { at: t.attempts?.[0]?.at } : null);
    const work = items.filter((p) => p.kind === "text" || p.kind === "tool" || p.kind === "tool_end");
    if (t?.status === "running" && !runningShot) { runningShot = true; void shoot(`${BOARD}/board/p/${RAY}`, "running card", 4000, t.card?.slice(0, 30)); }
    if (ran && work.length) pass(4, `worker ${t.worker ?? "?"} took it at ${ran.at}; ${items.length} progress lines via ${api ? "the progress API" : "progress.jsonl"}, e.g. "${String(work[0].text).slice(0, 120)}"`, Date.parse(ran.at ?? "") || Date.now());
    else note(4, `task status ${t?.status}; ${items.length} progress lines (${work.length} of agent work)`);
  }
  // 5. validation
  if (steps[4]!.status !== "PASS" && steps[4]!.status !== "FAIL") {
    const attempts = (t?.attempts ?? []).map((a: any, i: number) => `attempt ${i + 1}: exit ${a.validation?.exit ?? "?"}`).join("; ");
    if (t?.status === "done" || t?.status === "applied") {
      const n = t.attempts.length, lg = readText(path.join(folder, "validation", `${n}.log`));
      pass(5, `${t.status} after ${n} attempt(s) (${attempts}); last validation log: ${lg.trim().split(/\r?\n/).slice(-3).join(" / ").slice(0, 300)}`, Date.parse(t.doneAt ?? "") || Date.now());
    } else if (t?.status === "failed") {
      const logs = (t.attempts ?? []).map((_: any, i: number) => `--- validation/${i + 1}.log\n` + readText(path.join(folder, "validation", `${i + 1}.log`)).slice(-800)).join("\n");
      fail(5, `task failed after ${t.attempts.length} attempts (${attempts})\n${logs}`);
    } else note(5, `task status ${t?.status}; ${attempts || "no attempts yet"}`);
  }
  // 6. card done in GOALS.md
  if (steps[5]!.status !== "PASS" && t?.card) {
    const goals = readText(path.join(dir, "GOALS.md")), prefix = t.card.replace(/^\s*\*\s*/, "").trim().slice(0, 40).toLowerCase();
    const line = goals.split(/\r?\n/).find((l) => /^\s*- \[[x~ ]\]/i.test(l) && l.replace(/^\s*- \[.\]\s*\*?\s*/, "").toLowerCase().startsWith(prefix));
    if (line && /- \[x\]/i.test(line)) { cardDoneAt = Date.now(); const moved = prog.find((p) => /^card: /.test(p.text ?? "") && /done|\[x\]/i.test(p.text)); pass(6, `GOALS.md: ${line.trim().slice(0, 200)}${moved ? ` (executor: ${moved.text})` : ""}`, moved ? Date.parse(moved.at) : Date.now()); cardDoneAt = steps[5]!.at!; }
    else note(6, line ? `card is "${line.trim().slice(0, 160)}"` : `no card line starts with "${prefix}" in GOALS.md`);
  }
  // 7. a new turn after the card moved
  if (steps[5]!.status === "PASS" && steps[6]!.status !== "PASS") {
    const after = all.filter((x) => Date.parse(x.at) >= cardDoneAt - 1000);
    const good = after.find((x) => !x.error && toolsOf(x).some((y: any) => ["plan_task", "card_add", "card_mark", "result_now"].includes(y.name)));
    const newer = taskIds().filter((id) => id !== taskId && Date.parse(taskJson(id)?.createdAt ?? "") >= cardDoneAt - 1000);
    if (good) pass(7, `turn at ${good.at}: ${toolsOf(good).map((y: any) => y.name).filter((n: string) => ["plan_task", "card_add", "card_mark", "result_now"].includes(n)).join(", ")}; answer: ${String(good.answer ?? "").slice(0, 200)}`, Date.parse(good.at));
    else if (newer.length) pass(7, `new tasks planned after the card moved: ${newer.join(", ")}`, Date.parse(taskJson(newer[0]!).createdAt));
    else note(7, after.length ? `turns after the card moved: ${after.map((x) => `${x.at} ${x.reason}${x.error ? " error " + x.error.slice(0, 150) : ""} tools ${toolsOf(x).map((y: any) => y.name).join(",")}`).join(" | ")}` : `no turn after the card moved at ${new Date(cardDoneAt).toISOString()}${chat?.activity?.state === "running" ? " (one is running now)" : ""}`);
  }
  // 8. the app page: a running service of the project first; if none, the app started the way its check starts it.
  if (steps[4]!.status === "PASS" && steps[7]!.status !== "PASS") {
    const urls = await appUrls(); const tried: string[] = [];
    const visit = async (url: string, from: string) => {
      let status = 0; try { status = (await fetch(url, { signal: AbortSignal.timeout(5000) })).status; } catch (e) { tried.push(`${url} (${from}): ${(e as Error).message}`); return false; }
      const text = await shoot(url, "project page", 3000); const found = timeWithinMinute(text);
      if (status < 400 && found) { pass(8, `${url} (${from}) answers ${status} and shows "${found}"; this machine's time ${new Date().toLocaleTimeString("en-GB")}`); return true; }
      tried.push(`${url} (${from}): HTTP ${status}, page text "${text.replace(/\s+/g, " ").slice(0, 120)}"`); return false;
    };
    let ok = false;
    for (const u of urls) if ((ok = await visit(u.url, u.from))) break;
    if (!ok && Date.now() - (steps[4]!.at ?? 0) > 60_000) {
      // A minute after the task passed and still nothing serves it: start it like its check does.
      const run = await startLikeTheCheck();
      if (run) { try { ok = await visit(run.url, `no service runs the app; the test started it with ${run.how}`); } finally { run.stop(); } }
      else tried.push("no way to start the app found (no spawn in validate.ts, no start script, no server.ts/index.ts)");
    }
    if (!ok) note(8, urls.length || tried.length ? `no page shows the time yet: ${tried.join(" | ")}` : "no URL found yet: no services API row and no localhost URL or port in any validate.ts");
  }
}

function report(): string {
  const at = (s: Step) => s.at ? `${new Date(s.at).toISOString().slice(11, 19)} (+${since(s.at)})` : "";
  const ok = steps.every((s) => s.status === "PASS");
  const rel = (f: string) => path.relative(REPORT_DIR, f).split(path.sep).join("/");
  const goals = readText(path.join(dir, "GOALS.md"));
  return `# New project end-to-end: ${ok ? "all eight steps pass" : `${steps.filter((s) => s.status === "PASS").length} of 8 steps pass`}

**Summary.** A brand-new project named ${RAY} was created on the live board at ${new Date(t0).toISOString().slice(0, 16).replace("T", " ")} UTC with the vision "${VISION}" and the purpose "${PURPOSE}", and then left alone except for answering the agent's own questions with their first option. ${ok ? "It planned its first task, built and checked the clock page, moved its card, planned what comes next, and the page shows the current time." : "The table shows where it stopped and the evidence for each step."} The run took ${Math.round((Date.now() - t0) / 60000)} minutes.

| # | Step | Result | Time (UTC, since start) |
| --- | --- | --- | --- |
${steps.map((s) => `| ${s.n} | ${s.name} | ${s.status === "WAIT" ? "FAIL (timed out)" : s.status} | ${at(s)} |`).join("\n")}

## Evidence

${steps.map((s) => `**${s.n}. ${s.name}: ${s.status === "WAIT" ? "FAIL (timed out)" : s.status}.**\n\n\`\`\`\n${(s.evidence || "(nothing observed)").slice(0, 3000)}\n\`\`\``).join("\n\n")}

## Questions the agent asked, answered with the first option

${answered.size ? [...answered].map(([id, s]) => `- ${id}: ${s}`).join("\n") : "None."}

## Screenshots

${shots.length ? shots.map((s) => `${s.label}:\n\n![${s.label}](${rel(s.file)})`).join("\n\n") : "None taken."}

## Board at the end

\`\`\`
${goals.slice(0, 4000)}
\`\`\`

Project folder: ${dir}${flag("keep") ? " (kept on the board)" : " (hidden from the board)"}.
Re-run: \`bun scripts/e2e-new-project.ts\` from the Apetown folder.
`;
}

let exitCode = 1;
try {
  await create();
  while (Date.now() - t0 < TIMEOUT_MS) {
    try { await tick(); } catch (e) { log(`tick error: ${(e as Error).message}`); }
    if (steps.every((s) => s.status === "PASS")) break;
    if (steps[4]!.status === "FAIL") break;   // the task failed after its attempts: later steps cannot pass
    await new Promise((r) => setTimeout(r, 10_000));
  }
  for (const s of steps) if (s.status === "WAIT") { s.status = "FAIL"; s.evidence = `timed out after ${Math.round(TIMEOUT_MS / 60000)} min. Last seen: ${s.evidence || "nothing"}`; }
  if (!shots.some((s) => s.label === "running card")) await shoot(`${BOARD}/board/p/${RAY}`, "project board at the end", 4000);
  exitCode = steps.every((s) => s.status === "PASS") ? 0 : 1;
} catch (e) {
  log(`aborted: ${(e as Error).stack ?? e}`);
  for (const s of steps) if (s.status === "WAIT") { s.status = "FAIL"; s.evidence = `run aborted: ${(e as Error).message}`; }
} finally {
  try { await browser?.close(); } catch {}
  if (!flag("keep") && RAY && existsSync(dir)) { try { mkdirSync(path.join(dir, ".board"), { recursive: true }); writeFileSync(path.join(dir, ".board", "hidden"), `hidden by e2e-new-project ${new Date().toISOString()}\n`); log(`hid ${RAY}`); } catch {} }
  mkdirSync(REPORT_DIR, { recursive: true });
  const file = path.join(REPORT_DIR, `${stamp}-clock.md`);
  writeFileSync(file, report());
  console.log("\n" + steps.map((s) => `${s.status === "WAIT" ? "FAIL" : s.status}  ${s.n}. ${s.name}${s.at ? `  ${new Date(s.at).toISOString().slice(11, 19)} (+${since(s.at)})` : ""}`).join("\n"));
  console.log(`\nreport: ${file}`);
  process.exit(exitCode);
}
