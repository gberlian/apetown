#!/usr/bin/env bun
/** Stops a running agent turn without restarting the board (owner 7 Dec: a runaway turn could only be stopped by
 * killing its process).
 *
 *   bun C:/Code/arpe/board/src/stop-turn.ts <workspace> <chat|all> [--grace 15]
 *
 * <workspace> is a workspace name in the board's folder, or the workspace folder itself; <chat> is a chat id or its
 * first 8 characters, or "all" for every running turn of the workspace. The turn aborts its model call and running
 * commands, is recorded as stopped (with the steps that ran) and merges what it changed, exactly as Stop on the board.
 * A turn that does not answer the stop request within --grace seconds has its process tree killed and is recorded by
 * this command. Exit 0 when every named turn ended (or nothing ran), 1 on a usage error or a chat that was not found. */
import { existsSync } from "node:fs";
import path from "node:path";
import { settings } from "./config.ts";
import { CHAT_ID, listProjectChats, stopAllTurns, stopProjectChatTurn } from "./harness/project-chats.ts";

const args = Bun.argv.slice(2);
const graceAt = args.indexOf("--grace");
const grace = graceAt >= 0 ? Number(args.splice(graceAt, 2)[1]) : 15;
const [workspace, target] = args;
if (!workspace || !target || !Number.isFinite(grace) || grace < 0) {
  console.error("Usage: bun src/stop-turn.ts <workspace> <chat|all> [--grace seconds]");
  process.exit(1);
}

function locate(name: string): { root: string; ray: string } {
  if (/[\\/]/.test(name) || existsSync(path.join(name, ".board"))) {
    const dir = path.resolve(name);
    return { root: path.dirname(dir), ray: path.basename(dir) };
  }
  return { root: settings().root, ray: name };
}

const { root, ray } = locate(workspace);
if (!existsSync(path.join(root, ray, ".board"))) { console.error("No workspace at " + path.join(root, ray) + "."); process.exit(1); }
const options = { by: "owner", graceMs: grace * 1000 };
let results;
if (target === "all") results = await stopAllTurns(root, ray, options);
else {
  const ids = CHAT_ID.test(target) ? [target] : listProjectChats(root, ray).map(chat => chat.id).filter(id => id.startsWith(target));
  if (ids.length !== 1) { console.error(ids.length ? "More than one chat starts with " + target + "." : "No chat " + target + " in " + ray + "."); process.exit(1); }
  try { results = [await stopProjectChatTurn(root, ray, ids[0]!, options)]; }
  catch (error) { console.error((error as Error).message); process.exit(1); }
}
if (!results.length) console.log("Nothing is running in " + ray + ".");
for (const r of results) console.log(ray + "/" + r.chat.slice(0, 8) + ": " + (r.stopped ? (r.killed ? "killed and stopped. " : "stopped. ") : "") + r.line.split("\n")[0]);
process.exit(0);
