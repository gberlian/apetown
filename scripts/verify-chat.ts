#!/usr/bin/env bun
/**
 * Checks the most basic thing a user does on the board: open a project page, type a message, press Send, and see it
 * arrive. It drives the real page in headless Chrome: waits for the message box, types a unique probe, clicks Send,
 * waits for the status line, then checks the board recorded the probe in the project's probes.jsonl. Probes never
 * reach the agent, so no turn starts. The probe line is removed afterwards.
 *
 *   bun scripts/verify-chat.ts --ray my-project [--base http://localhost:5195] [--root ~/rays] [--ready-ms 3000]
 *                              [--log verify-chat.log] [--shots verify-chat-shots] [--no-cards]
 *
 * Needs Chrome, Chromium or Edge (or HARNESS_CHROME) and puppeteer-core (`bun add puppeteer-core` in the board folder).
 * Fails when the result cards take longer than --ready-ms to show, or a send takes over 10 s.
 * Exit 0 = the check passed.
 */
import { createRequire } from "node:module";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { findChrome } from "../board/src/check-lib.ts";

const argv = process.argv.slice(2);
const opt = (n: string, d: string) => { const i = argv.indexOf("--" + n); return i >= 0 && argv[i + 1] ? argv[i + 1]! : d; };
const RAY = opt("ray", "");
if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(RAY)) { console.error("usage: bun scripts/verify-chat.ts --ray <project> [--base URL] [--root DIR]"); process.exit(2); }
const ROOT = opt("root", process.env.RAYS_ROOT || path.join(homedir(), "rays"));
const BASE = opt("base", "http://localhost:5195").replace(/\/+$/, "");
const READY_MS = Number(opt("ready-ms", "3000"));
const LOG = opt("log", "");
const SHOTS = opt("shots", "");
const probes = path.join(ROOT, RAY, ".board", "harness", "probes.jsonl");

type Result = { ok: boolean; boxMs: number | null; readyMs: number | null; sendMs: number | null; status: string; landed: boolean; error?: string; shot?: string };

function removeProbe(probe: string) {
  try { if (!existsSync(probes)) return; const keep = readFileSync(probes, "utf8").split(/\r?\n/).filter((l) => l && !l.includes(probe)); writeFileSync(probes, keep.map((l) => l + "\n").join("")); } catch {}
}

async function puppeteer(): Promise<any> {
  try { return (await import("puppeteer-core")).default; } catch {}
  for (const from of [path.join(import.meta.dir, "..", "board", "package.json"), path.join(process.cwd(), "package.json")]) {
    try { return createRequire(from)("puppeteer-core"); } catch {}
  }
  console.error("puppeteer-core is not installed: run `bun add puppeteer-core` in the board folder"); process.exit(2);
}

async function check(): Promise<Result> {
  const pp = await puppeteer();
  const browser = await pp.launch({ executablePath: findChrome(), headless: true, args: ["--no-first-run", "--no-default-browser-check"] });
  const probe = `verify-chat probe ${new Date().toISOString()} ${Math.random().toString(16).slice(2, 8).padEnd(6, "0")}`;
  const r: Result = { ok: false, boxMs: null, readyMs: null, sendMs: null, status: "", landed: false };
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 1280, height: 860 });
    const t0 = Date.now();
    await page.goto(`${BASE}/board/p/${RAY}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.waitForSelector("#chat-text", { visible: true, timeout: 30_000 });
    r.boxMs = Date.now() - t0;
    // Page ready = the project board (its task lanes) or an older board's result cards are on screen (--no-cards: none yet).
    if (argv.includes("--no-cards")) r.readyMs = r.boxMs;
    else try { await page.waitForSelector(".task-lanes, details.result", { timeout: 30_000 }); r.readyMs = Date.now() - t0; } catch {}
    await page.type("#chat-text", probe);
    // The composer stays disabled while the project's chat is still loading; the owner waits for it, so the check does too.
    await page.waitForFunction(() => !(document.getElementById("chat-send") as HTMLButtonElement | null)?.disabled, { timeout: 30_000, polling: 100 });
    const t1 = Date.now();
    await page.click("#chat-send");
    await page.waitForFunction(() => { const s = document.getElementById("chat-status")?.textContent || ""; return s && !/Submitting|Sending…/.test(s); }, { timeout: 70_000, polling: 200 });
    r.sendMs = Date.now() - t1;
    r.status = await page.$eval("#chat-status", (e: Element) => e.textContent || "");
    for (let i = 0; i < 20 && !r.landed; i++) { r.landed = existsSync(probes) && readFileSync(probes, "utf8").includes(probe); if (!r.landed) await Bun.sleep(250); }
    const ready = r.readyMs !== null && r.readyMs <= READY_MS;
    r.ok = r.landed && !/Not sent|failed|error|denied|only/i.test(r.status) && r.sendMs < 10_000 && ready;
    if (!r.ok) r.error = !r.landed ? "message never reached the project" : r.sendMs! >= 10_000 ? `send took ${Math.round(r.sendMs! / 1000)} s` :
      !ready ? (r.readyMs === null ? "cards never showed" : `cards took ${(r.readyMs / 1000).toFixed(1)} s`) : `status: ${r.status}`;
  } catch (e) {
    r.error = String(e instanceof Error ? e.message : e).slice(0, 200);
  } finally {
    if (!r.ok && SHOTS) { try { mkdirSync(SHOTS, { recursive: true }); r.shot = path.join(SHOTS, `fail-${Date.now()}.png`); await page.screenshot({ path: r.shot }); } catch {} }
    removeProbe(probe);
    await browser.close();
  }
  return r;
}

const r = await check();
const line = `${new Date().toISOString()} ${r.ok ? "PASS" : "FAIL"} ${RAY} box=${r.boxMs ?? "-"}ms ready=${r.readyMs ?? "-"}ms send=${r.sendMs ?? "-"}ms landed=${r.landed}${r.error ? " err=" + JSON.stringify(r.error) : ""}${r.shot ? " shot=" + r.shot : ""}`;
if (LOG) { mkdirSync(path.dirname(path.resolve(LOG)), { recursive: true }); appendFileSync(LOG, line + "\n"); }
console.log(line);
process.exit(r.ok ? 0 : 1);
