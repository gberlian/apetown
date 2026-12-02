// Owner 2 Dec "when reloading page then it still takes 20 seconds to load the board": board and project data were
// built on the request path, so a cold start or an expired entry made the page (and the owner's chat send behind
// it) wait for every project's files to be read. Every cached GET is now answered from the last built answer at
// once, also right after a restart (the last answers are kept on disk), and rebuilt in the background.
//
// - fresh entry (younger than refreshMs): served from memory.
// - stale entry: served at once; one background rebuild replaces it.
// - after a write (invalidate): the next GET waits up to dirtyWaitMs for the rebuild, then gets the last answer, so
//   an edit shows at once when the rebuild is quick and never blocks the page when it is not.
// - no answer yet in memory: the disk copy from the previous run is served while the first build runs.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, renameSync } from "node:fs";
import path from "node:path";

export type Stored = { status: number; headers: [string, string][]; body: ArrayBuffer; at: number };
type Origin = { url: string; headers: [string, string][]; remote?: string };
type Entry = { last: Stored | null; building: Promise<Stored> | null; buildGen: number; dirty: boolean; origin: Origin; hit: number; savedAt: number };
type Build = (req: Request, remote?: string) => Promise<Response>;

const DROP_HEADERS = /^(?:cookie|authorization|content-length|connection|if-none-match|if-modified-since)$/i;

export class RouteCache {
  private entries = new Map<string, Entry>();
  private gen = 0;
  private dir: string;
  private build: Build;
  readonly refreshMs: number;
  readonly dirtyWaitMs: number;
  readonly saveEveryMs: number;
  constructor(opts: { dir: string; build: Build; refreshMs?: number; dirtyWaitMs?: number; saveEveryMs?: number }) {
    this.dir = opts.dir; this.build = opts.build;
    this.refreshMs = opts.refreshMs ?? 30_000; this.dirtyWaitMs = opts.dirtyWaitMs ?? 800; this.saveEveryMs = opts.saveEveryMs ?? 60_000;
  }

  /** Every entry is rebuilt before its next fresh answer; last answers stay as the fallback. */
  invalidate(): void { this.gen++; for (const e of this.entries.values()) e.dirty = true; }

  async get(key: string, req: Request, remote?: string): Promise<Response> {
    const now = Date.now();
    let entry = this.entries.get(key);
    if (!entry) {
      // savedAt = now: the first build after a start can be partial (the ledger still loading), so the disk copy from
      // the previous run is replaced only from a minute on.
      entry = { last: this.load(key), building: null, buildGen: 0, dirty: false, hit: now, savedAt: now,
        origin: { url: req.url, headers: [...req.headers].filter(([k]) => !DROP_HEADERS.test(k)) as [string, string][], remote } };
      this.entries.set(key, entry);
      if (this.entries.size > 300) for (const k of [...this.entries.keys()].slice(0, 100)) this.entries.delete(k);
    }
    entry.hit = now;
    if (!entry.last && !entry.building) entry.last = this.load(key);
    const last = entry.last;
    if (last && !entry.dirty && now - last.at < this.refreshMs) return this.reply(last);
    const dirty = entry.dirty;
    const building = this.refresh(key, entry, req, remote);
    if (!last) return this.reply(await building);
    if (dirty) {
      const fresh = await Promise.race([building, new Promise<null>((r) => setTimeout(() => r(null), this.dirtyWaitMs))]).catch(() => null);
      if (fresh) return this.reply(fresh);
    }
    return this.reply(last);
  }

  /** Rebuild the entries asked for within the last `activeMs`, one at a time with a pause between, so the event
   * loop stays free for chat sends. */
  private warming = false;
  async warm(activeMs = 10 * 60_000, gapMs = 50): Promise<void> {
    if (this.warming) return;
    this.warming = true;
    try { await this.warmAll(activeMs, gapMs); } finally { this.warming = false; }
  }
  private async warmAll(activeMs: number, gapMs: number): Promise<void> {
    const now = Date.now();
    for (const [key, entry] of [...this.entries]) {
      if (now - entry.hit > activeMs) continue;
      if (entry.last && !entry.dirty && Date.now() - entry.last.at < this.refreshMs) continue;
      const req = new Request(entry.origin.url, { headers: entry.origin.headers });
      await this.refresh(key, entry, req, entry.origin.remote).catch(() => {});
      await new Promise((r) => setTimeout(r, gapMs));
    }
  }

  /** Entries kept on disk from the previous run: served at once when asked for, rebuilt only then (a rebuild of
   * every project at start kept the board busy for its first minute). */
  preload(): number {
    let n = 0;
    try {
      for (const f of readdirSync(this.dir)) {
        if (!f.endsWith(".meta.json")) continue;
        try {
          const meta = JSON.parse(readFileSync(path.join(this.dir, f), "utf8"));
          if (typeof meta.key !== "string" || this.entries.has(meta.key) || Date.now() - meta.at > 86_400_000) continue;
          this.entries.set(meta.key, { last: null, building: null, buildGen: 0, dirty: false, hit: 0, savedAt: Date.now(), origin: meta.origin });
          n++;
        } catch {}
      }
    } catch {}
    return n;
  }

  private refresh(key: string, entry: Entry, req: Request, remote?: string): Promise<Stored> {
    // A build started before the last write may hold old data: a newer one starts beside it and wins.
    if (entry.building && entry.buildGen === this.gen) return entry.building;
    if (!entry.last) entry.last = this.load(key);
    entry.dirty = false;
    const gen = this.gen;
    const started = Date.now();
    const building = this.build(req, remote).then(async (r) => ({ status: r.status, headers: [...r.headers] as [string, string][],
      body: await r.arrayBuffer(), at: started }));
    entry.building = building; entry.buildGen = gen;
    building.then((stored) => {
      if (this.entries.get(key) !== entry) return;
      if (gen < entry.buildGen && entry.last && entry.last.at > stored.at) return;
      if (stored.status < 400) {
        entry.last = stored;
        if (Date.now() - entry.savedAt >= this.saveEveryMs) { entry.savedAt = Date.now(); this.save(key, entry.origin, stored); }
      } else if (!entry.last) this.entries.delete(key);
    }, () => { if (!entry.last) this.entries.delete(key); }).finally(() => { if (entry.building === building) entry.building = null; });
    return building;
  }

  private reply(s: Stored): Response {
    const headers = new Headers(s.headers);
    headers.set("x-board-age", String(Math.max(0, Math.round((Date.now() - s.at) / 1000))));
    return new Response(s.body.slice(0), { status: s.status, headers });
  }

  private file(key: string) { return path.join(this.dir, createHash("sha1").update(key).digest("hex").slice(0, 24)); }
  private load(key: string): Stored | null {
    try {
      const base = this.file(key);
      const meta = JSON.parse(readFileSync(base + ".meta.json", "utf8"));
      if (meta.key !== key || Date.now() - meta.at > 86_400_000) return null;
      const body = readFileSync(base + ".body");
      return { status: meta.status, headers: meta.headers, at: meta.at, body: body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) as ArrayBuffer };
    } catch { return null; }
  }
  private save(key: string, origin: Origin, s: Stored): void {
    try {
      mkdirSync(this.dir, { recursive: true });
      const base = this.file(key), tmp = `${base}.${process.pid}.tmp`;
      writeFileSync(tmp, Buffer.from(s.body)); renameSync(tmp, base + ".body");
      writeFileSync(tmp, JSON.stringify({ key, origin, status: s.status, headers: s.headers, at: s.at })); renameSync(tmp, base + ".meta.json");
    } catch { try { rmSync(this.file(key) + `.${process.pid}.tmp`, { force: true }); } catch {} }
  }
}
