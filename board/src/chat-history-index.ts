// A rebuildable, offset-only SQLite index per JSONL transcript. No transcript text is
// persisted here or retained between requests. SQLite commits the offsets and scan
// checkpoint together, so an interrupted scan cannot publish an incomplete page.
import { closeSync, mkdirSync, openSync, readSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import path from "node:path";
import { applyEvent, newState, type ChatTurn, type ChatTool } from "./session-chat.ts";

const require = createRequire(import.meta.url);
const CHUNK = 256 * 1024;
const MAX_LINE = 16 * 1024 * 1024;
const VERSION = 3;
// One connection at a time, no persistent connection or statement cache per session.
function database(file: string): any {
  const db = process.versions.bun
    ? new (require("bun:sqlite").Database)(file)
    : new (require("node:sqlite").DatabaseSync)(file);
  db.exec(`PRAGMA cache_size=-1024; PRAGMA busy_timeout=5000;`);
  return db;
}
const statement = (db: any, sql: string) => process.versions.bun ? db.query(sql) : db.prepare(sql);
const schema = `
  CREATE TABLE IF NOT EXISTS checkpoint (
    id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL,
    identity TEXT NOT NULL, size INTEGER NOT NULL, mtime REAL NOT NULL,
    offset INTEGER NOT NULL, count INTEGER NOT NULL, first REAL,
    fingerprint TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS turns (
    n INTEGER PRIMARY KEY, offset INTEGER NOT NULL, length INTEGER NOT NULL,
    ordinal INTEGER NOT NULL, at TEXT
  );
  CREATE TABLE IF NOT EXISTS results (
    id TEXT PRIMARY KEY, offset INTEGER NOT NULL, length INTEGER NOT NULL, ok INTEGER NOT NULL, at TEXT
  ) WITHOUT ROWID;
  CREATE INDEX IF NOT EXISTS turns_location ON turns(offset,ordinal);
  CREATE TABLE IF NOT EXISTS seen (
    id TEXT PRIMARY KEY
  ) WITHOUT ROWID;
`;
export type Indexed = { file: string; index: string; count: number; offset: number; first: number | null };
export type ToolLocation = { offset: number; ordinal: number; tool: number };
const parse = (line: Buffer): any => { try { return JSON.parse(line.toString("utf8")); } catch { return null; } };
function eventTurns(event: any): ChatTurn[] {
  const st = newState("");
  applyEvent(st, event);
  return st.turns.filter(t => t.text.trim() || t.tools.length);
}
function bytes(fd: number, offset: number, length: number): Buffer {
  const out = Buffer.allocUnsafe(length);
  let pos = 0;
  while (pos < length) {
    const n = readSync(fd, out, pos, length - pos, offset + pos);
    if (!n) throw new Error("Transcript changed while reading");
    pos += n;
  }
  return out;
}
// Catch replacement/truncation, even when a writer recreates a larger file at the
// same path between polls. Only tiny samples are checked, not the full prefix.
function fingerprint(fd: number, offset: number): string {
  const h = createHash("sha256");
  const size = Math.min(offset, 4096);
  if (size) {
    h.update(bytes(fd, 0, size));
    h.update(bytes(fd, offset - size, size));
  }
  return h.digest("hex");
}
function sourceId(e: any): string | null {
  if (!e || typeof e !== "object") return null;
  const a = e.attachment ?? e;
  // A queued command may be logged twice, with the same explicit source UUID.
  // Never deduplicate by text: the owner can intentionally repeat a command.
  const id = a.source_uuid ?? a.sourceUuid ?? a.message_uuid ?? a.messageUuid ?? e.uuid;
  return typeof id === "string" && id ? id : null;
}
// Unchanged transcripts skip the index database entirely: reopening 24 SQLite files per chat request took 6 s on Windows.
const known = new Map<string, { size: number; mtime: number; result: Indexed }>();
export function indexTranscript(file: string, directory: string): Indexed {
  const key = path.resolve(file) + "|" + path.resolve(directory);
  try {
    const st = statSync(file), hit = known.get(key);
    if (hit && hit.size === st.size && hit.mtime === st.mtimeMs) return hit.result;
    const result = indexTranscriptUncached(file, directory);
    known.set(key, { size: st.size, mtime: st.mtimeMs, result });
    return result;
  } catch (e) { known.delete(key); throw e; }
}
function indexTranscriptUncached(file: string, directory: string): Indexed {
  mkdirSync(directory, { recursive: true });
  const index = path.join(directory, createHash("sha256").update(path.resolve(file)).digest("hex") + ".sqlite");
  const s = statSync(file);
  const identity = `${s.dev}:${s.ino}:${s.birthtimeMs}`;
  const db = database(index);
  let fd: number | undefined;
  try {
    db.exec(schema);
    db.exec("BEGIN IMMEDIATE");
    try {
      fd = openSync(file, "r");
      const old = statement(db, "SELECT * FROM checkpoint WHERE id=1").get();
      const valid = old && old.version === VERSION && old.identity === identity && old.size <= s.size &&
        old.offset <= s.size && (old.size !== s.size || old.mtime === s.mtimeMs) &&
        old.fingerprint === fingerprint(fd, old.offset);
      let offset: number = valid ? old.offset : 0;
      let count: number = valid ? old.count : 0;
      let first: number | null = valid ? old.first : null;
      if (valid && old.size === s.size && old.mtime === s.mtimeMs) {
        db.exec("COMMIT");
        return { file, index, count, offset, first };
      }
      if (!valid) db.exec("DELETE FROM turns; DELETE FROM results; DELETE FROM seen; DELETE FROM checkpoint;");
      const turnStmt = statement(db, "INSERT INTO turns(n,offset,length,ordinal,at) VALUES(?,?,?,?,?)");
      const resultStmt = statement(db, "INSERT OR REPLACE INTO results(id,offset,length,ok,at) VALUES(?,?,?,?,?)");
      const seenStmt = statement(db, "INSERT OR IGNORE INTO seen(id) VALUES(?)");
      const hasSeen = statement(db, "SELECT 1 FROM seen WHERE id=?");
      const buffer = Buffer.allocUnsafe(CHUNK);
      let pos = offset, start = offset, length = 0, parts: Buffer[] = [], oversized = false;
      // Hold at most one bounded JSONL record. A partial record is not committed;
      // the next append restarts at the preceding newline, even on process restart.
      while (pos < s.size) {
        const n = readSync(fd, buffer, 0, Math.min(CHUNK, s.size - pos), pos);
        if (!n) break;
        const chunk = buffer.subarray(0, n);
        for (let i = 0; i < n;) {
          const nl = chunk.indexOf(10, i), end = nl < 0 ? n : nl;
          length += end - i;
          if (length > MAX_LINE) { oversized = true; parts = []; }
          if (!oversized && end > i) parts.push(Buffer.from(chunk.subarray(i, end)));
          if (nl < 0) break;
          if (!oversized) {
            const e = parse(Buffer.concat(parts, length));
            let turns = eventTurns(e);
            if (e?.type === "user" && !e.isSidechain && Array.isArray(e.message?.content)) {
              for (const b of e.message.content) if (b?.type === "tool_result" && b.tool_use_id) {
                resultStmt.run(String(b.tool_use_id), start, length, b.is_error === true ? 0 : 1, typeof e.timestamp === "string" ? e.timestamp : null);
              }
            }
            if (turns.some(t => t.role === "owner")) {
              const id = sourceId(e);
              if (id) {
                if (hasSeen.get(id)) turns = [];
                else seenStmt.run(id);
              }
            }
            for (let ordinal = 0; ordinal < turns.length; ordinal++) {
              const at = turns[ordinal]!.at;
              const timestamp = Date.parse(at ?? "");
              if (first === null && Number.isFinite(timestamp)) first = timestamp;
              turnStmt.run(count++, start, length, ordinal, at);
            }
          }
          offset = pos + nl + 1;
          start = offset; length = 0; parts = []; oversized = false; i = nl + 1;
        }
        pos += n;
      }
      statement(db, `INSERT OR REPLACE INTO checkpoint
        (id,version,identity,size,mtime,offset,count,first,fingerprint) VALUES(1,?,?,?,?,?,?,?,?)`)
        .run(VERSION, identity, s.size, s.mtimeMs, offset, count, first, fingerprint(fd, offset));
      db.exec("COMMIT");
      return { file, index, count, offset, first };
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  } finally { if (fd !== undefined) closeSync(fd); db.close(); }
}

/** Read at most the selected page's turn records. Tool bodies are resolved from the
 * original transcript only when their Read button is clicked. */
export function indexedTurns(s: Indexed, start: number, end: number): ChatTurn[] {
  const db = database(s.index), fd = openSync(s.file, "r");
  try {
    const rows = statement(db, "SELECT offset,length,ordinal FROM turns WHERE n>=? AND n<? ORDER BY n").all(start, end);
    const result = statement(db, "SELECT ok,at FROM results WHERE id=?");
    const out: ChatTurn[] = [];
    let last = -1, turns: ChatTurn[] = [];
    for (const row of rows) {
      if (row.offset !== last) {
        turns = eventTurns(parse(bytes(fd, row.offset, row.length)));
        last = row.offset;
      }
      const turn = turns[row.ordinal];
      if (!turn) throw new Error("Transcript index no longer matches source");
      // No large tool input or output in an ordinary chat poll. The presence of a
      // result is enough to invalidate the client's signature on completion.
      const tools = turn.tools.map((tool, i) => {
        const done = result.get(tool.id);
        const duration = done?.at && tool.startedAt ? Date.parse(done.at) - Date.parse(tool.startedAt) : NaN;
        return {
          id: tool.id, name: tool.name, description: tool.description,
          ok: done ? !!done.ok : null, startedAt: tool.startedAt, endedAt: done?.at ?? null,
          ...(Number.isFinite(duration) && duration >= 0 ? {durationMs: duration} : {}),
          location: { session: path.basename(s.file, ".jsonl"), offset: row.offset, ordinal: row.ordinal, tool: i },
        } satisfies ChatTool;
      });
      out.push({ ...turn, tools });
    }
    return out;
  } finally { closeSync(fd); db.close(); }
}

/** Full tool detail is fetched separately rather than embedded in 200-turn pages. */
export function indexedTool(s: Indexed, location: ToolLocation): ChatTool | null {
  const db = database(s.index), fd = openSync(s.file, "r");
  try {
    const row = statement(db, "SELECT length FROM turns WHERE offset=? AND ordinal=? LIMIT 1").get(location.offset, location.ordinal);
    if (!row) return null;
    const tool = eventTurns(parse(bytes(fd, location.offset, row.length)))[location.ordinal]?.tools[location.tool];
    if (!tool) return null;
    const result = statement(db, "SELECT offset,length FROM results WHERE id=?").get(tool.id);
    if (result && result.offset >= location.offset && result.offset + result.length < s.offset) {
      const st = newState(s.file);
      st.tools.set(tool.id, tool);
      applyEvent(st, parse(bytes(fd, result.offset, result.length)));
    }
    return tool;
  } finally { closeSync(fd); db.close(); }
}
