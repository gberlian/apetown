// Project library (owner, 26 Nov): INSIGHTS (short learned behaviours, permanent), DECISIONS (permanent) and
// DOCUMENTS (living Markdown, exportable to PDF). Insights live in <ray>/insights/YYYY-MM-DD-slug.md:
// a "# Title" line, then one paragraph.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { safeUnder, primeDocTitles } from "./docs-page.ts";
import { summarizeDoc } from "./doc-summary.ts";

export type LibraryItem = { title: string; text?: string; date: string; path: string; pdf?: string; bytes?: number; size?: number; mtime?: number };
export type Library = { insights: LibraryItem[]; decisions: LibraryItem[]; documents: LibraryItem[]; notes?: LibraryItem[]; plans?: LibraryItem[]; changes?: LibraryItem[] };

const DATE = /^(\d{4}-\d{2}-\d{2})/;
function read(abs: string) { try { return readFileSync(abs, "utf8"); } catch { return ""; } }
// 2 Dec: every library build re-read every insight, decision, note and plan of the project to summarise it (the
// largest part of a project page build). A file's summary and title are kept until its mtime changes.
const fileMemo = new Map<string, { mtime: number; value: unknown }>();
type Miss = { key: string; abs: string; mtime: number; derive: (text: string) => unknown };
let collecting: Miss[] | null = null;
function byMtime<T>(kind: string, abs: string, mtime: number, derive: (text: string) => T): T {
  const key = kind + "|" + abs, hit = fileMemo.get(key);
  if (hit && hit.mtime === mtime) return hit.value as T;
  if (collecting) { collecting.push({ key, abs, mtime, derive }); return derive(""); }
  const value = derive(read(abs));
  if (fileMemo.size > 20_000) fileMemo.clear();
  fileMemo.set(key, { mtime, value });
  return value;
}
/** 2 Dec: after a restart the first library build read every document of the project in one blocking turn (seconds
 * per project on a busy disk, so the chat send waited). This reads the files not yet summarised without blocking,
 * so the build that follows finds them all. */
export async function primeLibrary(root: string, ray: string): Promise<void> {
  const misses: Miss[] = [];
  collecting = misses;
  try { projectLibrary(root, ray); } finally { collecting = null; }
  for (const m of misses) {
    let text = "";
    try { text = await readFile(m.abs, "utf8"); } catch {}
    if (fileMemo.size > 20_000) fileMemo.clear();
    fileMemo.set(m.key, { mtime: m.mtime, value: m.derive(text) });
  }
}
function titleOf(text: string, fallback: string) {
  const h = /^#\s+(.+)$/m.exec(text)?.[1]?.trim();
  return (h || fallback.replace(/\.md$/i, "").replace(DATE, "").replace(/^[-_]+/, "").replace(/[-_]+/g, " ")).slice(0, 160);
}
function mdIn(abs: string): string[] {
  try { return readdirSync(abs, { withFileTypes: true }).filter(e => e.isFile() && /\.md$/i.test(e.name)).map(e => e.name); }
  catch { return []; }
}
function walk(abs: string, rel: string, skip: Set<string>, out: { rel: string; mtime: number }[], depth = 0) {
  if (depth > 4) return;
  let entries; try { entries = readdirSync(abs, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (e.name.startsWith(".") || skip.has(`${rel}/${e.name}`)) continue;
    const childAbs = path.join(abs, e.name), childRel = `${rel}/${e.name}`;
    if (e.isDirectory()) walk(childAbs, childRel, skip, out, depth + 1);
    else if (e.isFile() && /\.md$/i.test(e.name) && !/^README/i.test(e.name)) {
      try { out.push({ rel: childRel, mtime: statSync(childAbs).mtimeMs }); } catch {}
    }
  }
}

/** The prepared PDF of a document or book, ray-relative (owner 26 Nov: the PDF link printed raw Markdown). */
export function builtPdf(base: string, rel: string): string | null {
  const abs = path.join(base, rel), stem = rel.replace(/\.md$/i, "");
  const dirs = /\.md$/i.test(rel) ? [path.dirname(rel), path.dirname(rel) + "/build"] : [rel + "/build", rel];
  const want = path.basename(stem).toLowerCase();
  let best: { rel: string; mtime: number } | null = null;
  for (const d of dirs) {
    try {
      for (const e of readdirSync(path.join(base, d), { withFileTypes: true })) {
        if (!e.isFile() || !/\.pdf$/i.test(e.name)) continue;
        if (/\.md$/i.test(rel) && e.name.replace(/\.pdf$/i, "").toLowerCase() !== want) continue;
        const candidate = path.posix.join(d, e.name);
        const safe = safeUnder(base, candidate); if (!safe) continue;
        const m = statSync(safe).mtimeMs;
        if (!best || m > best.mtime) best = { rel: candidate, mtime: m };
      }
    } catch {}
  }
  void abs; return best?.rel ?? null;
}
function sizeOf(abs: string): number {
  try { const st = statSync(abs); if (st.isFile()) return st.size;
    let n = 0; for (const e of readdirSync(abs, { withFileTypes: true, recursive: true } as any) as any[])
      if (e.isFile?.() && /\.md$/i.test(e.name)) try { n += statSync(path.join(e.parentPath ?? e.path, e.name)).size; } catch {}
    return n; } catch { return 0; }
}
export function projectLibrary(root: string, ray: string): Library {
  const base = safeUnder(root, ray);
  if (!base || !/^[A-Za-z0-9][\w.-]*$/.test(ray)) return { insights: [], decisions: [], documents: [] };
  // Prefer a date (and optional HHMM) in the filename; undated documents use mtime.
  // The folder is resolved inside the project once; mdIn lists plain files only (links are not files there).
  const summaries = (folders: string[]): LibraryItem[] => folders.flatMap(folder => {
    const dir = safeUnder(base, folder);
    return dir ? mdIn(dir).map(name => ({ name, folder, dir })) : [];
  }).flatMap(({ name, folder, dir }) => {
      const relative = `${folder}/${name}`, abs = path.join(dir, name);
      let mtime: number;
      try { mtime = statSync(abs).mtimeMs; } catch { return []; }
      const stamp = /^(\d{4}-\d{2}-\d{2})(?:-(\d{2})(\d{2})(?=-|\.md$))?/.exec(name);
      const datedAt = stamp ? Date.parse(`${stamp[1]}T${stamp[2] ?? "00"}:${stamp[3] ?? "00"}:00Z`) : NaN;
      const at = Number.isFinite(datedAt) ? datedAt : mtime;
      return [{ ...byMtime("sum", abs, mtime, (text) => summarizeDoc(text, name)), date: new Date(at).toISOString().slice(0, 10),
        path: `${ray}/${relative}`, at }];
    }).sort((a, b) => b.at - a.at || b.path.localeCompare(a.path))
    .map(({ at, ...item }) => item);
  const docs: { rel: string; mtime: number }[] = [];
  walk(path.join(base, "docs"), "docs", new Set(["docs/changes", "docs/reference", "docs/internal"]), docs);
  // A book's chapters show as one document: its chapters folder.
  const books = new Map<string, number>(), singles: { rel: string; mtime: number }[] = [];
  for (const d of docs) {
    const m = /^(.*\/books\/[^/]+)\//.exec(d.rel);
    if (m) books.set(m[1], Math.max(books.get(m[1]) ?? 0, d.mtime)); else singles.push(d);
  }
  const documents = [
    ...[...books].map(([rel, mtime]) => ({ title: rel.split("/").at(-1)!.replace(/[-_]+/g, " "), rel, mtime })),
    ...singles.map((d) => ({ title: byMtime("title", path.join(base, d.rel), d.mtime, (text) => titleOf(text, d.rel.split("/").at(-1)!)), rel: d.rel, mtime: d.mtime })),
  ].sort((a, b) => b.mtime - a.mtime)
    .map((d) => {
      const size = sizeOf(path.join(base, d.rel)), pdf = builtPdf(base, d.rel);
      return { title: d.title, date: new Date(d.mtime).toISOString().slice(0, 10), path: `${ray}/${d.rel}`, mtime: d.mtime,
        bytes: size, size, ...(pdf ? { pdf } : {}) };
    });
  // Owner-facing change notes are Notes; all resume notes and incoming orders are Plans.
  // Retain exported chat notes and the changes API alias for existing consumers.
  const notes = summaries(["docs/changes", "docs/changes/chat"]);
  return { insights: summaries(["insights"]), decisions: summaries(["decisions"]), documents,
    notes, plans: summaries(["plans"]), changes: notes };
}

const primedAt = new Map<string, number>();
/** Library summaries and document titles read ahead without blocking, at most every 15 s per project. */
export async function primeProjectFiles(root: string, ray: string): Promise<void> {
  if (process.env.NODE_ENV === "test") return;
  const key = root + "|" + ray, now = Date.now();
  if (now - (primedAt.get(key) ?? 0) < 15_000) return;
  primedAt.set(key, now);
  try { await primeLibrary(root, ray); await primeDocTitles(root, ray); } catch {}
}
