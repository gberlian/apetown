/** The Services tab (owner 30 Nov: "we should probably have a tab for them to track all processes relevant to this
 * project running with bgrun"): every bgrun process whose folder or command lies in the project's folder or its repos,
 * or whose name carries the project's name. */
import { execFile, spawnSync } from "node:child_process";
import { homedir } from "node:os";
import path from "node:path";
import { loadConfig } from "./config.ts";
import { projectDirs } from "./repos-tab.ts";

export type BgProc = { name: string; status: string; pid?: number; directory?: string; workdir?: string; command?: string; timestamp?: string };
export type ServiceRow = { name: string; status: string; pid: number | null; since: string | null; directory: string; command: string };

let listCache: { at: number; rows: BgProc[] } | null = null;
let listing = false;
/** bgrun --json, at most once every 30 s for the whole board, off the event loop (1 Dec: the blocking call froze the board 17 s). */
export function bgrunList(now = Date.now()): BgProc[] {
  if (listCache && now - listCache.at < 30_000) return listCache.rows;
  const exe = process.env.BGRUN_BIN || path.join(homedir(), ".bun", "bin", process.platform === "win32" ? "bgrun.exe" : "bgrun");
  if (process.env.NODE_ENV === "test") {
    const r = spawnSync(exe, ["--json"], { encoding: "utf8", windowsHide: true, timeout: 20_000, maxBuffer: 1 << 26 });
    let rows: BgProc[] = []; try { const j = JSON.parse(r.stdout || "[]"); if (Array.isArray(j)) rows = j; } catch {}
    listCache = { at: now, rows }; return rows;
  }
  if (!listing) {
    listing = true;
    execFile(exe, ["--json"], { encoding: "utf8", windowsHide: true, timeout: 20_000, maxBuffer: 1 << 26 }, (_e, out) => {
      listing = false; let rows: BgProc[] = listCache?.rows ?? [];
      try { const j = JSON.parse(String(out || "[]")); if (Array.isArray(j)) rows = j; } catch {}
      listCache = { at: Date.now(), rows };
    });
  }
  return listCache?.rows ?? [];
}

const norm = (p: string) => path.resolve(p).replace(/[\\/]+$/, "").toLowerCase();
const inside = (p: string, dir: string) => { const a = norm(p), b = norm(dir); return a === b || a.startsWith(b + path.sep) || a.startsWith(b + "/"); };

export function servicesFor(ray: string, dirs: string[], list: BgProc[]): ServiceRow[] {
  if (!/^[\w-]+$/.test(ray)) return [];
  // A ray name is letters, digits, _ and - only, so it needs no regex escaping.
  const word = new RegExp(`(^|[-_.])${ray}([-_.]|$)`, "i");
  const cmdHit = (c: string) => dirs.some((d) => c.toLowerCase().includes(d.toLowerCase()) || c.toLowerCase().includes(d.replaceAll("\\", "/").toLowerCase()));
  return list.filter((p) => {
    const dir = p.directory || p.workdir || "";
    return word.test(p.name) || (dir && dirs.some((d) => inside(dir, d))) || cmdHit(p.command || "");
  }).map((p) => ({ name: p.name, status: p.status, pid: p.pid || null, since: p.timestamp || null,
    directory: p.directory || p.workdir || "", command: (p.command || "").slice(0, 300) }))
    .sort((a, b) => (a.status === "running" ? 0 : 1) - (b.status === "running" ? 0 : 1) || a.name.localeCompare(b.name));
}

export function projectServices(raysRoot: string, ray: string, codeRoot = loadConfig().codeRoot): ServiceRow[] {
  return servicesFor(ray, projectDirs(raysRoot, ray, codeRoot), bgrunList());
}
