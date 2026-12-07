/** history_search: the agent searches its own raw, immutable chat logs instead of trusting folded summaries
 * (owner 7 Dec, after hatchery.build's "bitter lesson for agent memory").
 *
 * The source of truth is <workspace>/.board/harness/chats/<id>/turns/: <turn>.json (the owner's message, the reply,
 * an error), <turn>.jsonl (tool start and end events) and turn-checks.json. Text mode reads those files directly.
 * SQL mode queries a SQLite index derived from them (<workspace>/.board/harness/history.sqlite): a cache, rebuilt
 * incrementally per turn and safe to delete. */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const VERSION = 1;
/** Output stored per event in the index; text mode reads the raw files and sees everything the logs hold. */
const INDEX_OUTPUT = 4000;
export const MAX_RESULT_CHARS = 20_000;
const MAX_ROWS = 200;

export type HistoryKind = "owner" | "board" | "reply" | "tool_start" | "tool_end" | "check" | "merge" | "stop";
export type HistoryEvent = {
  chat: string; project: string | null; turn: number; turn_id: string; step: number | null; at: string;
  kind: HistoryKind; tool: string | null; input: string | null; output: string | null; exit: number | null; ms: number | null;
};

const chatsDir = (workspace: string) => path.join(workspace, ".board", "harness", "chats");
export const historyIndexPath = (workspace: string) => path.join(workspace, ".board", "harness", "history.sqlite");
const readJson = (file: string): any => { try { return JSON.parse(readFileSync(file, "utf8")); } catch { return undefined; } };
const mtime = (file: string) => { try { const s = statSync(file); return s.size + ":" + s.mtimeMs; } catch { return "-"; } };
const text = (v: unknown) => v == null ? null : typeof v === "string" ? v : JSON.stringify(v);

type ChatInfo = { id: string; title: string; project: string | null; dir: string };
function listChats(workspace: string): ChatInfo[] {
  const root = chatsDir(workspace);
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory()).flatMap(d => {
    const chat = readJson(path.join(root, d.name, "chat.json"));
    if (!chat) return [];
    return [{ id: d.name, title: String(chat.title ?? d.name), project: chat.projectId == null ? null : String(chat.projectId), dir: path.join(root, d.name) }];
  });
}

/** A chat's turns in time order, numbered from 1. */
function chatTurns(dir: string): { id: string; n: number; turn: any }[] {
  const turns = path.join(dir, "turns");
  if (!existsSync(turns)) return [];
  const rows = readdirSync(turns).filter(f => /^[^.]+\.json$/.test(f)).flatMap(f => {
    const turn = readJson(path.join(turns, f));
    return turn?.id ? [turn] : [];
  });
  rows.sort((a, b) => String(a.at ?? "").localeCompare(String(b.at ?? "")) || String(a.id).localeCompare(String(b.id)));
  return rows.map((turn, i) => ({ id: String(turn.id), n: i + 1, turn }));
}

/** Every event of one turn, read from its raw files (full text, as the logs hold it). */
export function turnEvents(chat: ChatInfo, n: number, turn: any): HistoryEvent[] {
  const base = { chat: chat.id, project: chat.project, turn: n, turn_id: String(turn.id) };
  const row = (e: Partial<HistoryEvent> & Pick<HistoryEvent, "kind" | "at">): HistoryEvent =>
    ({ ...base, step: null, tool: null, input: null, output: null, exit: null, ms: null, ...e });
  const out: HistoryEvent[] = [];
  if (String(turn.text ?? "").trim()) out.push(row({ kind: turn.source ? "board" : "owner", at: String(turn.at ?? ""), input: String(turn.text) }));
  const events: any[] = [];
  const jsonl = path.join(chat.dir, "turns", turn.id + ".jsonl");
  if (existsSync(jsonl)) for (const line of readFileSync(jsonl, "utf8").split(/\r?\n/)) {
    if (!line.trim()) continue;
    try { events.push(JSON.parse(line)); } catch {}
  }
  const starts = new Map<string, any>();
  for (const e of events) if (e.kind === "start") starts.set(String(e.id), e);
  for (const e of events) {
    const start = starts.get(String(e.id));
    const name = String(start?.name ?? e.name ?? "");
    const step = typeof start?.step === "number" ? start.step : null;
    if (name === "merge") {
      if (e.kind === "end") out.push(row({ kind: "merge", at: String(e.at ?? start?.at ?? ""), step, tool: "merge", input: text(start?.input), output: text(e.output), exit: e.failed ? 1 : 0, ms: num(e.durationMs) }));
      continue;
    }
    if (e.kind === "start") out.push(row({ kind: "tool_start", at: String(e.at ?? ""), step, tool: name, input: text(e.input) }));
    else if (e.kind === "end") out.push(row({ kind: "tool_end", at: String(e.at ?? ""), step, tool: name, input: text(start?.input), output: text(e.output), exit: e.failed ? 1 : 0, ms: num(e.durationMs) }));
  }
  const checks = readJson(path.join(chat.dir, "turn-checks.json"));
  if (checks?.checked === turn.id) for (const r of checks.results ?? [])
    out.push(row({ kind: "check", at: String(checks.at ?? ""), tool: String(r.name ?? ""), output: String(r.line ?? ""), exit: r.pass ? 0 : 1 }));
  const ended = String(turn.endedAt ?? turn.at ?? "");
  if (String(turn.answer ?? "").trim()) out.push(row({ kind: "reply", at: ended, output: String(turn.answer) }));
  if (turn.error || turn.stopped) out.push(row({ kind: "stop", at: String(turn.stopped?.at ?? ended), input: turn.stopped ? "stopped by " + turn.stopped.by : null, output: String(turn.error ?? "") }));
  return out;
}
const num = (v: unknown) => typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null;

// ---------- SQLite index (a cache) ----------

function open(file: string, readonly = false): any {
  const { Database } = require("bun:sqlite");
  const db = readonly ? new Database(file, { readonly: true }) : new Database(file, { create: true });
  db.exec("PRAGMA busy_timeout=5000;");
  return db;
}

const SCHEMA = `
  PRAGMA journal_mode=WAL;
  CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS indexed (chat TEXT NOT NULL, turn_id TEXT NOT NULL, turn INTEGER NOT NULL, sig TEXT NOT NULL, PRIMARY KEY (chat, turn_id));
  CREATE TABLE IF NOT EXISTS events (
    chat TEXT NOT NULL, project TEXT, turn INTEGER NOT NULL, turn_id TEXT NOT NULL, step INTEGER, at TEXT NOT NULL,
    kind TEXT NOT NULL, tool TEXT, input TEXT, output TEXT, exit INTEGER, ms INTEGER
  );
  CREATE INDEX IF NOT EXISTS events_turn ON events(chat, turn_id);
  CREATE INDEX IF NOT EXISTS events_at ON events(at);
`;

/** Brings the index up to date with the raw logs: only turns whose files changed are read again. */
export function updateHistoryIndex(workspace: string): { turns: number; reindexed: number } {
  const file = historyIndexPath(workspace);
  if (!existsSync(path.dirname(file))) return { turns: 0, reindexed: 0 };
  const db = open(file);
  try {
    db.exec(SCHEMA);
    const version = db.query("SELECT value FROM meta WHERE key='version'").get()?.value;
    if (version !== String(VERSION)) {
      db.exec("DELETE FROM events; DELETE FROM indexed;");
      db.query("INSERT OR REPLACE INTO meta VALUES ('version', ?)").run(String(VERSION));
    }
    const known = new Map<string, { turn: number; sig: string }>();
    for (const r of db.query("SELECT chat, turn_id, turn, sig FROM indexed").all() as any[]) known.set(r.chat + "/" + r.turn_id, r);
    const del = db.query("DELETE FROM events WHERE chat=? AND turn_id=?");
    const ins = db.query("INSERT INTO events VALUES (?,?,?,?,?,?,?,?,?,?,?,?)");
    const mark = db.query("INSERT OR REPLACE INTO indexed VALUES (?,?,?,?)");
    const seen = new Set<string>();
    let turns = 0, reindexed = 0;
    for (const chat of listChats(workspace)) {
      const checks = mtime(path.join(chat.dir, "turn-checks.json"));
      for (const { id, n, turn } of chatTurns(chat.dir)) {
        turns++;
        const key = chat.id + "/" + id;
        seen.add(key);
        const t = path.join(chat.dir, "turns", id);
        const sig = [mtime(t + ".json"), mtime(t + ".jsonl"), checks, chat.project ?? ""].join("|");
        const old = known.get(key);
        if (old && old.sig === sig && old.turn === n) continue;
        reindexed++;
        db.transaction(() => {
          del.run(chat.id, id);
          for (const e of turnEvents(chat, n, turn))
            ins.run(e.chat, e.project, e.turn, e.turn_id, e.step, e.at, e.kind, e.tool, e.input?.slice(0, INDEX_OUTPUT) ?? null,
              e.output == null ? null : e.output.length > INDEX_OUTPUT ? e.output.slice(0, INDEX_OUTPUT) + "…(truncated)" : e.output, e.exit, e.ms);
          mark.run(chat.id, id, n, sig);
        })();
      }
    }
    for (const key of known.keys()) if (!seen.has(key)) {
      const [chat, id] = key.split("/");
      db.query("DELETE FROM events WHERE chat=? AND turn_id=?").run(chat, id);
      db.query("DELETE FROM indexed WHERE chat=? AND turn_id=?").run(chat, id);
    }
    return { turns, reindexed };
  } finally { db.close(); }
}

// ---------- the tool ----------

export type HistorySearchArgs = {
  pattern?: unknown; sql?: unknown; all_chats?: unknown; kinds?: unknown; case_sensitive?: unknown; max_results?: unknown; context?: unknown;
};
export type HistoryScope = { workspace: string; chatId?: string; projectId?: string };

const truthy = (v: unknown) => v === true || v === "true";
const cap = (s: string) => s.length > MAX_RESULT_CHARS ? s.slice(0, MAX_RESULT_CHARS) + `\n…(output capped at ${MAX_RESULT_CHARS.toLocaleString("en")} characters; narrow the search)` : s;
const when = (at: string) => at ? at.slice(0, 16).replace("T", " ") + " UTC" : "?";
const WHO: Record<string, string> = { owner: "owner", board: "board event", reply: "agent reply", tool_start: "tool call", tool_end: "tool result", check: "check", merge: "merge", stop: "stopped" };

/** The chats in scope: this project's agent chats (or this chat alone when it has no project), or all of them. */
function scopeChats(scope: HistoryScope, all: boolean): ChatInfo[] {
  const chats = listChats(scope.workspace);
  if (all) return chats;
  if (scope.projectId) return chats.filter(c => c.project === scope.projectId);
  return chats.filter(c => c.id === scope.chatId);
}

/** Text mode: a regex over the raw logs, with the turn, time and speaker of every match and a little context. */
export function historyText(scope: HistoryScope, a: HistorySearchArgs): string {
  const source = String(a.pattern ?? "");
  if (!source.trim()) throw new Error("Give a pattern (a regular expression) or an sql query.");
  // Smart case, like ripgrep: case-insensitive unless the pattern has a capital letter or case_sensitive is set.
  const sensitive = a.case_sensitive == null ? /[A-Z]/.test(source.replace(/\\[A-Za-z]/g, "")) : truthy(a.case_sensitive);
  let re: RegExp;
  try { re = new RegExp(source, sensitive ? "g" : "gi"); } catch (e) { throw new Error("Bad pattern: " + (e as Error).message); }
  const kinds = new Set((Array.isArray(a.kinds) ? a.kinds : typeof a.kinds === "string" && a.kinds ? a.kinds.split(/[,\s]+/) : []).map(String));
  const max = Math.min(Math.max(Number(a.max_results ?? 20) || 20, 1), 100);
  const around = Math.min(Math.max(Number(a.context ?? 160) || 160, 20), 1000);
  const chats = scopeChats(scope, truthy(a.all_chats));
  const hits: string[] = [];
  let total = 0;
  for (const chat of chats) for (const { n, turn } of chatTurns(chat.dir)) for (const e of turnEvents(chat, n, turn)) {
    if (kinds.size && !kinds.has(e.kind)) continue;
    if (e.kind === "tool_start" && (!kinds.size || !kinds.has("tool_start"))) continue; // its input is repeated on tool_end
    const fields = [["input", e.input], ["output", e.output]] as const;
    for (const [field, value] of fields) {
      if (!value) continue;
      re.lastIndex = 0;
      const m = re.exec(value);
      if (!m) continue;
      let count = 1;
      while (re.exec(value)) { count++; if (re.lastIndex === m.index) re.lastIndex++; if (count > 999) break; }
      total++;
      const from = Math.max(0, m.index - around), to = Math.min(value.length, m.index + m[0].length + around);
      const snippet = (from ? "…" : "") + value.slice(from, to) + (to < value.length ? "…" : "");
      const head = `[${chat.title} · turn ${n} · ${when(e.at)} · ${WHO[e.kind]}${e.tool ? " " + e.tool : ""}${e.kind === "tool_end" || e.kind === "merge" ? " " + field : ""}${count > 1 ? ` · ${count} matches` : ""}]`;
      hits.push(head + "\n" + snippet.trim());
    }
  }
  const scopeLine = truthy(a.all_chats) ? `all ${chats.length} chats of the workspace` : scope.projectId ? `this project's ${chats.length} chat(s)` : "this chat";
  if (!hits.length) return `No match for /${source}/${sensitive ? "" : "i"} in ${scopeLine}.`;
  const shown = hits.slice(-max);
  return cap(`${total} match(es) for /${source}/${sensitive ? "" : "i"} in ${scopeLine}${total > shown.length ? `; the newest ${shown.length} shown` : ""}, oldest first:\n\n` + shown.join("\n\n"));
}

const READ_ONLY = /^\s*(select|with)\b/i;
/** SQL mode: one read-only SELECT over the events index, scoped through a temporary view named events. */
export function historySql(scope: HistoryScope, a: HistorySearchArgs): string {
  const sql = String(a.sql ?? "").trim().replace(/;\s*$/, "");
  if (!READ_ONLY.test(sql)) throw new Error("Only one SELECT (or WITH … SELECT) query is allowed.");
  if (sql.includes(";")) throw new Error("Only one statement is allowed.");
  updateHistoryIndex(scope.workspace);
  const file = historyIndexPath(scope.workspace);
  if (!existsSync(file)) return "No chat history yet.";
  const all = truthy(a.all_chats);
  const chats = scopeChats(scope, all).map(c => c.id);
  const db = open(file, true);
  try {
    // The view in the temp schema shadows main.events for unqualified names; scope is a default, not a boundary.
    db.exec(`CREATE TEMP VIEW events AS SELECT * FROM main.events${all ? "" : ` WHERE chat IN (${chats.map(c => "'" + c.replace(/'/g, "''") + "'").join(",") || "''"})`}`);
    db.exec("PRAGMA query_only=ON;");
    let stmt: any;
    try { stmt = db.query(sql); } catch (e) { throw new Error("SQL error: " + (e as Error).message); }
    const rows: any[] = [];
    try { for (const r of stmt.iterate()) { rows.push(r); if (rows.length > MAX_ROWS) break; } }
    catch (e) { throw new Error("SQL error: " + (e as Error).message); }
    if (!rows.length) return "No rows.";
    const more = rows.length > MAX_ROWS;
    const shown = rows.slice(0, MAX_ROWS).map(r => JSON.stringify(r));
    return cap(`${more ? `More than ${MAX_ROWS}` : shown.length} row(s)${more ? `; the first ${MAX_ROWS} shown, add LIMIT or a WHERE` : ""}:\n` + shown.join("\n"));
  } finally { db.close(); }
}

export function historySearch(scope: HistoryScope, a: HistorySearchArgs): string {
  return a.sql != null && String(a.sql).trim() ? historySql(scope, a) : historyText(scope, a);
}

export const HISTORY_SEARCH_DESCRIPTION = "Search this chat's full raw history: the owner's exact messages, your replies, every tool call's input and output, checks, merges and stops, kept unchanged on disk (the context file only holds summaries). " +
  "Text mode: pattern is a regular expression (smart case), matched against messages, replies and tool inputs and outputs; each match shows the chat, turn number, time, who said it and the text around it. " +
  "SQL mode: sql is one read-only SELECT over the table events(chat, project, turn, turn_id, step, at, kind, tool, input, output, exit, ms); kind is owner, board, reply, tool_start, tool_end, check, merge or stop; " +
  "owner and board text is in input, a reply's text and a tool's result in output (cut to 4,000 characters), exit 0 or 1, ms the duration. " +
  "By default only this project's chats; all_chats searches every chat in the workspace. Results are capped at 20,000 characters.";

/** One line in the Earlier section of every context file, so the agent knows its summaries are not the whole record. */
export const HISTORY_NOTE = "The full raw history of this chat (the owner's exact words, every reply, tool input and output) is kept and searchable with history_search; the summaries here are shortened.";
