/** Embeds and editing for documents on the board (owner 6 Dec). A document quotes its sources as embeds on a line of
 * their own: `![[path#Heading]]`, `![[path#"exact phrase"]]`, `![[path#L10-L20]]`, `![[path]]` (md-aio's syntax; the
 * parsing is md-aio's own, vendored in vendor/md-embed.js). The board shows each embed with the live text of its
 * source, read when the document opens, and a click on it opens the source.
 *
 * Documents and sources are named by a source reference, never by a raw path:
 *   rays:<path under the workspaces root>   code:<path under the code root>   repo:<project id>/<path in its repository>
 * Only text files under those roots are read, never a dot-folder (.git, .env, .board) or a file over 2 MB.
 * An embed path is relative to the document, or `@<repo>/<path>` for a file in a repository of the workspace's projects
 * (by folder name, else under the code root): the same forms the public-document build resolves (doc-build.ts).
 * Saving a source under <workspace>/docs/projects/<repo>/ builds its finished copy into that repository and commits it.
 *
 *   GET  /api/rays/<ray>/embed?from=<ref>&ref=<embed>   one embed, resolved: {title, label, source, text, kind, lang} or {error}
 *   GET  /api/rays/<ray>/source?ref=<ref>               a document or source as text: {ref, title, text}
 *   POST /api/rays/<ray>/source {ref, text}             saves a Markdown document (owner only) */
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { extract, firstSourceHeading, hasExtension, isMarkdownPath, languageOf, parseRef } from "./vendor/md-embed.js";
import { atomicWrite } from "./harness/tasks.ts";
import { projectCodeRepository } from "./delivery-projects.ts";
import { publishSavedSource, workspaceRepositories } from "./doc-build.ts";

export type Roots = { rays: string; code?: string };
export class SourceError extends Error { status: number; constructor(message: string, status = 400) { super(message); this.status = status; } }
const MAX_BYTES = 2_000_000;
const posix = (p: string) => p.split(path.sep).join("/");
const same = (a: string, b: string) => process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
const within = (base: string, abs: string) => {
  const rel = path.relative(base, abs);
  return !!rel && !rel.startsWith("..") && !path.isAbsolute(rel) && !rel.split(/[\\/]/).some(part => part.startsWith("."));
};

/** The absolute file of a source reference, or a plain error. Symlinks must stay inside their root. */
export function sourceFile(roots: Roots, ray: string, ref: string): string {
  const m = /^(rays|code|repo):(.+)$/.exec(String(ref ?? ""));
  if (!m) throw new SourceError("Unknown source.");
  let base: string | undefined, rel = m[2]!;
  if (m[1] === "rays") base = roots.rays;
  else if (m[1] === "code") base = roots.code;
  else {
    const slash = rel.indexOf("/");
    if (slash < 1) throw new SourceError("Unknown source.");
    base = projectCodeRepository(roots.rays, ray, rel.slice(0, slash)) || undefined;
    rel = rel.slice(slash + 1);
  }
  if (!base || /\0/.test(rel) || /^[a-z]:|^[\\/]/i.test(rel)) throw new SourceError("Unknown source.");
  const abs = path.resolve(base, ...rel.split("/"));
  if (!within(path.resolve(base), abs)) throw new SourceError("That file is outside what the board may open.", 403);
  if (!existsSync(abs)) throw new SourceError("File not found.", 404);
  const real = realpathSync.native(abs), realBase = realpathSync.native(base);
  if (!within(realBase, real) && !same(real, abs)) throw new SourceError("That file is outside what the board may open.", 403);
  return abs;
}

/** The reference of an absolute file: under the workspaces root, else under the code root. */
export function sourceRef(roots: Roots, abs: string): string | undefined {
  for (const [kind, base] of [["rays", roots.rays], ["code", roots.code]] as const) {
    if (base && within(path.resolve(base), path.resolve(abs))) return kind + ":" + posix(path.relative(path.resolve(base), path.resolve(abs)));
  }
  return undefined;
}

function readText(file: string): string {
  const st = statSync(file);
  if (!st.isFile()) throw new SourceError("Not a file.");
  if (st.size > MAX_BYTES) throw new SourceError("The file is over 2 MB.");
  const buf = readFileSync(file);
  if (buf.subarray(0, 8192).includes(0)) throw new SourceError("Not a text file.");
  return buf.toString("utf8");
}

export function readSource(roots: Roots, ray: string, ref: string) {
  const file = sourceFile(roots, ray, ref), text = readText(file);
  return { ref, title: (isMarkdownPath(file) ? firstSourceHeading(text) : "") || path.basename(file), text };
}

/** Saves a Markdown or text document the owner edited on the board. */
export function saveSource(roots: Roots, ray: string, ref: string, text: unknown) {
  if (typeof text !== "string" || text.length > MAX_BYTES || text.includes("\0")) throw new SourceError("Enter the document's text (up to 2 MB).");
  const file = sourceFile(roots, ray, ref);
  if (!/\.(md|markdown|txt)$/i.test(file)) throw new SourceError("Only Markdown and text documents can be edited here.");
  readText(file);
  atomicWrite(file, text);
  // A public document's source (<workspace>/docs/projects/<repo>/...) builds into its repository at once (owner 7 Dec).
  const built = publishSavedSource(path.join(roots.rays, ray), file, { codeRoot: roots.code });
  return { ...readSource(roots, ray, ref), ...(built ? { built } : {}) };
}

/** One embed of the document `from`, resolved against the live source. */
export function resolveEmbed(roots: Roots, ray: string, from: string, ref: string) {
  const parsed = parseRef(String(ref ?? ""));
  if (parsed.error) return { error: parsed.error };
  const fromFile = sourceFile(roots, ray, from);
  const typed = String(parsed.path).replace(/\\/g, "/");
  const tries = hasExtension(typed) ? [typed] : [typed + ".md", typed];
  let file: string | undefined, target: string | undefined;
  // @<repo>/<path>: a file in another repository of the workspace, under the code root (doc-build.ts, owner 7 Dec).
  const at = /^@([\w.-]+)\/(.+)$/.exec(typed);
  const repoBase = at && at[1] !== "." && at[1] !== ".." ? workspaceRepositories(path.join(roots.rays, ray)).get(process.platform === "win32" ? at[1]!.toLowerCase() : at[1]!)
    ?? (roots.code ? path.join(roots.code, at[1]!) : undefined) : undefined;
  if (at && !repoBase) return { error: "repository not found: " + at[1] };
  for (const t of at ? (hasExtension(at[2]!) ? [at[2]!] : [at[2]! + ".md", at[2]!]) : tries) {
    const abs = repoBase ? path.resolve(repoBase, ...t.split("/")) : path.resolve(path.dirname(fromFile), t);
    const candidate = sourceRef(roots, abs);
    if (!candidate) continue;
    try { file = sourceFile(roots, ray, candidate); target = candidate; break; } catch { /* next */ }
  }
  if (!file || !target) return { error: "file not found: " + typed };
  let text: string;
  try { text = readText(file); } catch (error) { return { error: (error as Error).message } }
  const md = isMarkdownPath(file);
  const span = extract(text, parsed, md);
  if (span.error) return { error: span.error };
  return { source: target, title: (md ? firstSourceHeading(text) : "") || path.basename(file), label: span.label || "",
    start: span.start, end: span.end, text: span.text, kind: md && parsed.kind !== "lines" ? "md" : "code", lang: languageOf(file) };
}

export async function handleDocSources(req: Request, roots: Roots, names: string[], trusted: boolean): Promise<Response | null> {
  const url = new URL(req.url), m = /^\/api\/rays\/([\w.-]+)\/(embed|source)$/.exec(url.pathname);
  if (!m) return null;
  const json = (d: unknown, status = 200) => Response.json(d, { status, headers: { "cache-control": "no-store" } });
  const [, ray, kind] = m;
  if (!names.includes(ray!)) return json({ error: "Workspace not found." }, 404);
  try {
    if (req.method === "GET" && kind === "embed") return json(resolveEmbed(roots, ray!, url.searchParams.get("from") ?? "", url.searchParams.get("ref") ?? ""));
    if (req.method === "GET") return json(readSource(roots, ray!, url.searchParams.get("ref") ?? ""));
    if (req.method !== "POST" || kind !== "source") return json({ error: "method not allowed" }, 405);
    if (!trusted) return json({ error: "Forbidden" }, 403);
    const body = await req.json().catch(() => null) as { ref?: unknown; text?: unknown } | null;
    return json(saveSource(roots, ray!, String(body?.ref ?? ""), body?.text));
  } catch (error) {
    if (error instanceof SourceError) return json({ error: error.message }, error.status);
    throw error;
  }
}
