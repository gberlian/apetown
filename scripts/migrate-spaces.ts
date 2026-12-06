#!/usr/bin/env bun
/** Brings workspaces made by the older board (ray-board) onto this board. Safe to run again: a space that already
 * matches is left alone and gets no new backup.
 *
 *   bun scripts/migrate-spaces.ts ROOT [--backup DIR] [--dry-run]
 *
 * What changes, per space with .board/harness.json:
 * - "workflow": "delivery": a project has exactly one agent, its own chat. The space-wide agent that woke every hour and
 *   planned worker tasks stops; its conversation, inbox and tasks stay on disk, unchanged.
 * - Claude spaces whose "auth" is unset or "oauth" get "auth": "relay" when this machine has a relay (HARNESS_RELAY_URL,
 *   or the ANTHROPIC_BASE_URL Claude Code is configured with). The older board ignored "auth" and sent every turn
 *   through that endpoint; this board goes straight to Anthropic unless "auth" is "relay".
 * Before a space is changed its .board/ folder is copied to BACKUP/<stamp>/<space>/.board, without links or junctions,
 * worker scratch folders and agent checkouts (git worktrees: their commits live in the repository).
 * Also listed: worker tasks still planned or running in a space being moved; they no longer run (one agent per project). */
import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { RELAY } from "../board/src/harness/provider.ts";

const args = process.argv.slice(2);
const root = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--backup");
if (!root || !existsSync(root)) { console.error("usage: bun scripts/migrate-spaces.ts ROOT [--backup DIR] [--dry-run]"); process.exit(2); }
const dry = args.includes("--dry-run");
const backupRoot = args.includes("--backup") ? args[args.indexOf("--backup") + 1]! : path.join(process.env.USERPROFILE || process.env.HOME || ".", ".arpe", "backups");
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);

let changed = 0;
for (const ray of readdirSync(root).sort()) {
  const board = path.join(root, ray, ".board"), file = path.join(board, "harness.json");
  if (!/^[\w-]+$/.test(ray) || !existsSync(file)) continue;
  let cfg: Record<string, unknown>;
  try { cfg = JSON.parse(readFileSync(file, "utf8")); } catch { console.log(`${ray}: harness.json unreadable, skipped`); continue; }
  const notes: string[] = [];
  const next = { ...cfg };
  if (cfg.workflow !== "delivery") { next.workflow = "delivery"; notes.push("one agent per project (workflow delivery)"); }
  if (cfg.provider === "claude" && (cfg.auth === undefined || cfg.auth === "oauth") && RELAY) { next.auth = "relay"; notes.push(`auth ${cfg.auth ?? "unset"} -> relay`); }
  const open = openWorkerTasks(path.join(board, "tasks"));
  if (open.length && cfg.workflow !== "delivery") console.log(`${ray}: ${open.length} worker task(s) still ${[...new Set(open)].join("/")}${existsSync(path.join(board, "harness-paused")) ? " (paused)" : existsSync(path.join(board, "hidden")) ? " (hidden)" : ""}; they will not run (one agent per project)`);
  if (!notes.length) continue;
  changed++;
  console.log(`${ray}: ${notes.join("; ")}${dry ? " (dry run)" : ""}`);
  if (dry) continue;
  const dest = path.join(backupRoot, stamp, ray, ".board");
  mkdirSync(path.dirname(dest), { recursive: true });
  cpSync(board, dest, { recursive: true, filter: (src) => keep(board, src) });
  writeFileSync(file, JSON.stringify(next) + "\n");
}
console.log(`${changed} space(s) ${dry ? "to change" : "changed"}${changed && !dry ? `; backups in ${path.join(backupRoot, stamp)}` : ""}`);

function openWorkerTasks(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const id of readdirSync(dir)) {
    try { const s = JSON.parse(readFileSync(path.join(dir, id, "task.json"), "utf8")).status; if (["planned", "running", "validating", "fixing"].includes(s)) out.push(s); } catch {}
  }
  return out;
}

function keep(board: string, src: string): boolean {
  try { if (lstatSync(src).isSymbolicLink()) return false; } catch { return false; }
  const rel = path.relative(board, src).split(path.sep);
  return rel[0] !== "scratch" && !(rel[0] === "harness" && rel[1] === "chats" && rel[3] === "checkout");
}
