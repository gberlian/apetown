/** The Repos tab (owner 30 Nov: "where is Repos tab ... how do I see what repos we are working on and their commits"):
 * the project's own folder plus every repo its README lists, each with branch, uncommitted files and newest commits. */
import { execFile, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { loadConfig } from "./config.ts";
import { readmeRepoNames, readmeRepos } from "./git-reader.ts";

export type RepoCommit = { hash: string; at: string; subject: string };
export type RepoRow = { name: string; path: string; branch: string; dirty: number; commits: RepoCommit[]; error?: string };

const git = (dir: string, args: string[]) =>
  spawnSync("git", ["-C", dir, ...args], { encoding: "utf8", windowsHide: true, timeout: 10_000, maxBuffer: 1 << 22 });

export function repoRow(dir: string, limit = 8): RepoRow {
  const name = path.basename(dir);
  if (!existsSync(path.join(dir, ".git"))) return { name, path: dir, branch: "", dirty: 0, commits: [], error: "not a git repo" };
  const log = git(dir, ["log", `-${limit}`, "--format=%h%x09%cI%x09%s"]);
  const commits = (log.stdout || "").split(/\r?\n/).filter(Boolean).map((l) => {
    const [hash, at, ...rest] = l.split("\t");
    return { hash, at, subject: rest.join("\t") };
  });
  const branch = (git(dir, ["branch", "--show-current"]).stdout || "").trim();
  const dirty = (git(dir, ["status", "--porcelain"]).stdout || "").split(/\r?\n/).filter(Boolean).length;
  return { name, path: dir, branch, dirty, commits, ...(log.status ? { error: (log.stderr || "git log failed").trim().slice(0, 200) } : {}) };
}

// The project page refreshes often: git runs at most once a minute per project, off the event loop
// (1 Dec: synchronous git status/log over every repo froze the whole board for minutes). The first call
// for a project returns rows without git data; the background refresh fills them for the next call.
const cache = new Map<string, { at: number; rows: RepoRow[] }>();
const refreshing = new Set<string>();
const gitAsync = (dir: string, args: string[]) => new Promise<{ stdout: string; stderr: string; status: number }>((resolve) =>
  execFile("git", ["-C", dir, ...args], { encoding: "utf8", windowsHide: true, timeout: 10_000, maxBuffer: 1 << 22 },
    (error, stdout, stderr) => resolve({ stdout: String(stdout ?? ""), stderr: String(stderr ?? ""), status: error ? 1 : 0 })));
export async function repoRowAsync(dir: string, limit = 8): Promise<RepoRow> {
  const name = path.basename(dir);
  if (!existsSync(path.join(dir, ".git"))) return { name, path: dir, branch: "", dirty: 0, commits: [], error: "not a git repo" };
  const [log, br, st] = await Promise.all([gitAsync(dir, ["log", `-${limit}`, "--format=%h%x09%cI%x09%s"]), gitAsync(dir, ["branch", "--show-current"]), gitAsync(dir, ["status", "--porcelain"])]);
  const commits = log.stdout.split(/\r?\n/).filter(Boolean).map((l) => { const [hash, at, ...rest] = l.split("\t"); return { hash, at, subject: rest.join("\t") }; });
  return { name, path: dir, branch: br.stdout.trim(), dirty: st.stdout.split(/\r?\n/).filter(Boolean).length, commits, ...(log.status ? { error: (log.stderr || "git log failed").trim().slice(0, 200) } : {}) };
}
export function projectRepos(raysRoot: string, ray: string, codeRoot = loadConfig().codeRoot, now = Date.now()): RepoRow[] {
  if (!/^[\w-]+$/.test(ray)) return [];
  const key = raysRoot + "|" + ray, hit = cache.get(key);
  if (hit && now - hit.at < 60_000) return hit.rows;
  if (process.env.NODE_ENV === "test") { const rows = readRepos(raysRoot, ray, codeRoot); cache.set(key, { at: now, rows }); return rows; }
  if (!refreshing.has(key)) {
    refreshing.add(key);
    Promise.all(projectDirs(raysRoot, ray, codeRoot).map((d) => repoRowAsync(d)))
      .then((rows) => cache.set(key, { at: Date.now(), rows }), () => {}).finally(() => refreshing.delete(key));
  }
  return hit?.rows ?? projectDirs(raysRoot, ray, codeRoot).map((d) => ({ name: path.basename(d), path: d, branch: "", dirty: 0, commits: [] }));
}
function readRepos(raysRoot: string, ray: string, codeRoot: string): RepoRow[] {
  return projectDirs(raysRoot, ray, codeRoot).map((d) => repoRow(d));
}
/** The project's folder plus the repos its README lists (the Services tab uses the same list). */
export function projectDirs(raysRoot: string, ray: string, codeRoot = loadConfig().codeRoot): string[] {
  if (!/^[\w-]+$/.test(ray)) return [];
  const own = path.join(raysRoot, ray);
  let md = "";
  try { md = readFileSync(path.join(own, "README.md"), "utf8"); } catch {}
  const dirs = [own, ...readmeRepos(md), ...readmeRepoNames(md).map((n) => path.join(codeRoot, n))]
    .map((d) => path.resolve(d)).filter((d, i, all) => existsSync(d) && all.findIndex((x) => x.toLowerCase() === d.toLowerCase()) === i);
  return dirs;
}
