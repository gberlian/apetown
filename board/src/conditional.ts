// 6 Dec idle CPU (13.7% of a core with the owner's tabs open): every open page asked for its chat, its projects and
// the shared worker list every 2-5 s, and the board rebuilt and re-sent each answer (up to 1 MB) though nothing had
// changed. Polled JSON answers now carry an ETag; a page that sends it back gets 304 and an empty body.
// - answerByRevision: the caller names a cheap revision (file stamps); an unchanged one answers 304 without building.
// - keptAnswer/keepAnswer: one build is shared for a second or two by every tab asking the same URL; 304 when the
//   body is the one the page holds.
// Any write to the board clears the shared answers (clearAnswers), so a page sees its own change at once.
import { createHash } from "node:crypto";

/** What a request needs here: its headers (a fetch Request, or a node request adapted). */
export type Asking = { headers: { get(name: string): string | null } };
const tag = (text: string) => `"${createHash("sha1").update(text).digest("base64url").slice(0, 22)}"`;
const matches = (header: string | null, etag: string) => !!header && header.split(",").some(v => v.trim().replace(/^W\//, "") === etag);
const json = (text: string, etag: string) => new Response(text, { headers: { "content-type": "application/json", etag } });
const unchanged = (etag: string) => new Response(null, { status: 304, headers: { etag } });

type Kept = { at: number; text: string; etag: string; revision?: string };
const kept = new Map<string, Kept>();
const building = new Map<string, Promise<Kept>>();
let generation = 0;

/** A board write happened: shared answers are built again on the next request. */
export function clearAnswers() { generation++; kept.clear(); building.clear(); }

async function keep(key: string, make: () => Promise<Kept> | Kept): Promise<Kept> {
  const running = building.get(key);
  if (running) return running;
  const gen = generation;
  const p = Promise.resolve().then(make).then(k => { if (gen === generation) kept.set(key, k); return k; }).finally(() => { if (building.get(key) === p) building.delete(key); });
  building.set(key, p);
  return p;
}

/** Answers `build()` as JSON unless `revision` is the one the page already holds (304, nothing built). */
export async function answerByRevision(req: Asking, key: string, revision: string, build: () => Promise<unknown> | unknown): Promise<Response> {
  const etag = tag(revision);
  if (matches(req.headers.get("if-none-match"), etag)) return unchanged(etag);
  const last = kept.get(key);
  if (last?.revision === revision) return json(last.text, etag);
  const k = await keep(key, async () => ({ at: Date.now(), text: JSON.stringify(await build()), etag, revision }));
  return json(k.text, k.etag);
}

/** Answers `build()` as JSON, built again only when `signature` (cheap file stamps) changed or the kept answer is older
 * than `maxAgeMs`, which catches what the stamps miss. The ETag is the body's, so a rebuild that changed nothing still
 * answers 304. */
export async function answerBySignature(req: Asking, key: string, signature: string, maxAgeMs: number, build: () => Promise<unknown> | unknown): Promise<Response> {
  const last = kept.get(key);
  const k = last?.revision === signature && Date.now() - last.at < maxAgeMs ? last
    : await keep(key, async () => { const text = JSON.stringify(await build()); return { at: Date.now(), text, etag: tag(text), revision: signature }; });
  return matches(req.headers.get("if-none-match"), k.etag) ? unchanged(k.etag) : json(k.text, k.etag);
}

/** A polled answer kept from the last ask within `ttlMs` (any tab), or null: the caller builds it then. */
export function keptAnswer(req: Asking, key: string, ttlMs: number, now = Date.now()): Response | null {
  const k = kept.get(key);
  if (!k || k.revision !== undefined || now - k.at >= ttlMs) return null;
  return matches(req.headers.get("if-none-match"), k.etag) ? unchanged(k.etag) : json(k.text, k.etag);
}

/** Keeps a freshly built polled answer for `keptAnswer` and gives it its ETag (304 when the page holds that body). */
export async function keepAnswer(req: Asking, key: string, response: Response): Promise<Response> {
  if (response.status !== 200 || !(response.headers.get("content-type") ?? "").includes("json")) return response;
  // An answer that already carries its ETag (answerByRevision) keeps it.
  const gen = generation, text = await response.text(), etag = response.headers.get("etag") ?? tag(text);
  if (gen === generation) kept.set(key, { at: Date.now(), text, etag });
  return matches(req.headers.get("if-none-match"), etag) ? unchanged(etag) : json(text, etag);
}

/** Wraps an answer already built: adds its ETag and answers 304 when the page holds the same body. */
export async function answerConditional(req: Asking, response: Response): Promise<Response> {
  if (response.status !== 200 || !(response.headers.get("content-type") ?? "").includes("json")) return response;
  const text = await response.text(), etag = tag(text);
  return matches(req.headers.get("if-none-match"), etag) ? unchanged(etag) : json(text, etag);
}
