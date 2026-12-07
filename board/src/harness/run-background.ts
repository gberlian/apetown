/** Background programs a `run` command left behind (7 Dec, after fastsh). When a command starts a program with `&`,
 * `nohup` or a detached spawn and that program inherits stdout or stderr, the command's pipes stay open after bash
 * exits. The run tool now returns 150 ms after bash exits and names what is still running; those programs are ended
 * when the turn is stopped or its process exits, never in between (the agent may have started them on purpose). */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

export type Leftover = { pid: number; name: string };

function capture(cmd: string, args: string[], timeout = 5_000): Promise<string> {
  return new Promise(resolve => {
    let out = "";
    const child = spawn(cmd, args, { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
    const timer = setTimeout(() => { child.kill(); resolve(out); }, timeout);
    child.stdout.on("data", (b: Buffer) => { out += b.toString("utf8"); });
    child.once("error", () => { clearTimeout(timer); resolve(""); });
    child.once("close", () => { clearTimeout(timer); resolve(out); });
  });
}

/** Rows of the process table: pid, parent pid, creation time (ms since 1970, Windows only) and name. */
export type ProcessRow = { pid: number; parent: number; created: number; name: string };

/** Programs started by the command whose main process was `root` and began at `since` (ms since 1970). On Windows a
 * program whose parent shell already exited keeps that dead parent's pid, so descendants are followed through pids
 * that are no longer running, among programs created after the command began. */
export function descendants(rows: ProcessRow[], root: number, since: number, until = Infinity): Leftover[] {
  const running = new Set(rows.map(r => r.pid)), ours = new Set([root]);
  for (let grew = true; grew;) {
    grew = false;
    for (const r of rows) {
      if (ours.has(r.pid) || r.created < since || r.created > until || /^conhost\.exe$/i.test(r.name)) continue;
      if (ours.has(r.parent) || !running.has(r.parent)) { ours.add(r.pid); grew = true; }
    }
  }
  ours.delete(root);
  return rows.filter(r => ours.has(r.pid)).map(({ pid, name }) => ({ pid, name }));
}

/** Programs in the process group `group` other than its leader: Git Bash's own ps on Windows (the MSYS pid of the
 * command's bash, which a non-interactive bash's jobs keep as their group even after their subshell exits; fields
 * PID PPID PGID WINPID ... COMMAND), the system ps elsewhere (the command ran in its own group, spawnAsync detached). */
export function groupMembers(psOutput: string, group: number, msys: boolean): Leftover[] {
  return psOutput.split(/\r?\n/).map(l => l.trim().split(/\s+/)).filter(f => Number(f[msys ? 2 : 1]) === group && Number(f[0]) !== group)
    .map(f => msys ? { pid: Number(f[3]), name: path.basename(f.at(-1)!) } : { pid: Number(f[0]), name: f.slice(2).join(" ") });
}

/** What a command left running. `sure` ones are its own (same process group) and are ended when the turn ends; the
 * others are guessed from creation time and a dead parent (a detached native program such as node's), only named. */
export async function leftovers(root: number, since: number, msysPid?: number): Promise<{ sure: Leftover[]; likely: Leftover[] }> {
  if (process.platform !== "win32") return { sure: groupMembers(await capture("ps", ["-eo", "pid=,pgid=,comm="]), root, false), likely: [] };
  if (msysPid && existsSync(MSYS_PS)) {
    const sure = groupMembers(await capture(MSYS_PS, ["-l"]), msysPid, true);
    if (sure.length) return { sure, likely: [] };
  }
  const shell = await capture("where", ["pwsh"]).then(s => s.trim() ? "pwsh" : "powershell");
  const out = await capture(shell, ["-NoProfile", "-NonInteractive", "-Command",
    "Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,CreationDate,Name | ForEach-Object { '{0} {1} {2} {3}' -f $_.ProcessId,$_.ParentProcessId,$_.CreationDate.ToFileTimeUtc(),$_.Name }"]);
  const rows = out.split(/\r?\n/).map(l => l.trim().split(" ")).filter(f => f.length >= 4)
    .map(f => ({ pid: Number(f[0]), parent: Number(f[1]), created: Number(f[2]) / 10_000 - 11_644_473_600_000, name: f.slice(3).join(" ") }));
  return { sure: [], likely: descendants(rows, root, since - 50, Date.now()) };
}
const MSYS_PS = "C:/Program Files/Git/usr/bin/ps.exe";

const kept = new Set<number>();
const end = (pid: number) => { try { process.kill(pid, "SIGKILL"); } catch {} };
let hooked = false;
/** Keeps leftovers until the turn is stopped (signal) or its process exits. */
export function keepUntilTurnEnds(found: Leftover[], signal?: AbortSignal) {
  for (const { pid } of found) kept.add(pid);
  if (!hooked) { hooked = true; process.once("exit", () => { for (const pid of kept) end(pid); }); }
  signal?.addEventListener("abort", () => { for (const { pid } of found) { end(pid); kept.delete(pid); } }, { once: true });
}
