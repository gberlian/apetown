// Session chat: a readable view of a ray's live Claude Code transcript for the board's side panel.
import path from "node:path";
import { indexTranscript, indexedTurns, indexedTool, type ToolLocation } from "./chat-history-index.ts";
// The owner reads the board, not the terminal: what they asked, what the session answered, one
// line per tool call. Thinking is never shown; reminders, hook feedback and tool-result bodies are
// "system" turns or snippets the UI hides by default.
//
// Transcripts grow to tens of MB, so each file is parsed incrementally: a byte offset per file,
// and every poll reads only the bytes appended since (up to the last complete line).
import { closeSync, openSync, readSync, readFileSync, statSync, readdirSync } from "node:fs";

export type ChatTool = { id: string; name: string; description: string; ok: boolean | null; result?: string; input?: unknown; startedAt?: string | null; endedAt?: string | null; durationMs?: number; exitCode?: unknown; location?: ToolLocation & { session: string } };
export type ChatTurn = { role: "owner" | "session" | "peer" | "system"; at: string | null; text: string; from?: string; source?: "terminal" | "board"; tools: ChatTool[] };

type FileState = { file: string; offset: number; size: number; turns: ChatTurn[]; tools: Map<string, ChatTool> };

const MAX_TEXT = 20_000;
const MAX_RESULT = 400;
const MAX_TURNS = 5_000;
const CHUNK = 4 * 1024 * 1024;
const cache = new Map<string, FileState>();

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n) + "…" : s);

function toolDescription(name: string, input: any): string {
  if (!input || typeof input !== "object") return "";
  // 29 Nov (owner): a shell call sent without its description showed the whole script as its line.
  // Fall back to the command's first line, kept short; the full command stays in the tool's detail.
  if (typeof input.description !== "string" && typeof input.command === "string")
    return cut(input.command.trim().split(/\r?\n/, 1)[0]!.replace(/\s+/g, " "), 90);
  const pick = input.description ?? input.command ?? input.file_path ?? input.pattern ?? input.url ?? input.query ?? input.prompt ?? input.skill ?? "";
  return cut(String(pick).replace(/\s+/g, " ").trim(), 2000);
}

// A complete injected envelope may precede or follow genuine owner text in the
// same content block. Match tag pairs, not just prefixes. Code spans are opaque:
// a user pasting the literal spelling of a tag must not lose that text.
const TAGS = "system-reminder|task-notification|command-name|command-message|command-args|local-command-stdout|local-command-caveat|user-prompt-submit-hook|bash-input|bash-stdout|bash-stderr|stop-hook";
const SYSTEM_TOKEN = new RegExp("(`{3,}|~{3,})[\\s\\S]*?\\1|(`+)[^\\r\\n]*?\\2|<(\\/?)(" + TAGS + ")(?=[\\s>])[^>]*>|&lt;(\\/?)(" + TAGS + ")(?=\\s|&gt;)[\\s\\S]*?&gt;", "g");
const HOOK = /^\s*(?:Stop hook (?:feedback|error|blocking(?: error)?)\s*:|\[Stop hook\b|<stop-hook\b|(?:SessionStart|UserPromptSubmit|PreToolUse|PostToolUse|PostToolUseFailure|SubagentStop|Notification|SessionEnd|PreCompact) hook (?:additional context|success|error|blocking|feedback)\s*:)/i;
const BOARD_PREFIX = /^(?:The (?:owner|user|human)|Owner|User) typed on the dashboard's \/chat page for this session\./;
type Envelope = { tag: string; start: number; body: number; close: number; end: number };
function envelopes(text: string): Envelope[] {
  const open = new Map<string, {start:number; body:number}[]>(), complete: Envelope[] = [];
  for (const m of text.matchAll(SYSTEM_TOKEN)) {
    if (m[1] || m[2]) continue; // a fenced or inline code span
    const tag = m[4] ?? m[6]!, closing = m[3] ?? m[5], at = m.index!;
    let stack = open.get(tag); if (!stack) open.set(tag, stack = []);
    if (!closing) stack.push({ start: at, body: at + m[0].length });
    else {
      const start = stack.pop();
      if (start) complete.push({ tag, ...start, close: at, end: at + m[0].length });
    }
  }
  // Keep the outer envelope of nested tags, not a partial removal of its body.
  complete.sort((a,b) => a.start - b.start || b.end - a.end);
  const outer: Envelope[] = [];
  for (const range of complete) {
    const last = outer[outer.length - 1];
    if (!last || range.start >= last.end) outer.push(range);
    else if (range.end > last.end) { last.end = range.end; last.close = range.close; }
  }
  return outer;
}
function outside(text: string, ranges: Envelope[]): string {
  let start = 0, result = "";
  for (const range of ranges) { result += text.slice(start, range.start); start = range.end; }
  return (result + text.slice(start)).trim();
}

/** Classify complete transport envelopes and explicit injection metadata. Unmarked
 * text that exactly imitates a hook message cannot be distinguished from one. */
export function classifyUserText(raw: string, injected = false): { role: ChatTurn["role"]; text: string; from?: string; source?: ChatTurn["source"] } {
  const text = raw.trim(), hook = HOOK.test(text);
  const payload = text.replace(/^Stop hook feedback:\s*/i, "");
  const ranges = envelopes(payload), remainder = outside(payload, ranges);
  // A pure hook/meta block may contain several independent reminders. Unwrap
  // each independently so a board message cannot absorb the next reminder.
  const candidates = injected || hook || !remainder
    ? ranges.filter(r => r.tag === "system-reminder" || r.tag === "stop-hook").map(r => payload.slice(r.body, r.close).trim())
    : [];
  candidates.push(payload);
  for (const candidate of candidates) {
    const peer = candidate.match(/^(?:Another Claude session sent a message:\s*)?<cross-session-message\b[^>]*?from-name="([^"]*)"[^>]*>([\s\S]*?)<\/cross-session-message>\s*$/);
    if (peer) return peer[1] === "ray-board"
      ? { role: "owner", source: "board", text: peer[2]!.trim() }
      : { role: "peer", from: peer[1] || "another session", text: peer[2]!.trim() };
    // Board inbox delivery is Stop-hook feedback, not a terminal message.
    if (candidate !== payload || injected || hook || BOARD_PREFIX.test(candidate)) {
      const board = candidate.match(/(?:^|\n)[^\n]*typed on the dashboard's \/chat page for this session\. Treat it as their next message:\s*([\s\S]*)$/);
      if (board && board[1]!.trim()) return { role: "owner", source: "board", text: board[1]!.trim() };
    }
  }
  if (injected || hook || /^\[Request interrupted by user(?: for tool use)?\]$/.test(text)) return { role: "system", text };
  if (!remainder) return { role: "system", text };
  return { role: "owner", source: "terminal", text: remainder };
}

function push(st: FileState, turn: ChatTurn) {
  turn.text = cut(turn.text, MAX_TEXT);
  // Owner 29 Nov: "why is it sending each message twice": a message typed while the session works is logged both as a
  // queue entry and as its delivered copy. Show it once: skip a repeat of the same owner text within ten minutes.
  if (turn.role === "owner" && turn.text) {
    const t = Date.parse(turn.at ?? "");
    for (let k = st.turns.length - 1; k >= 0 && k >= st.turns.length - 40; k--) {
      const prev = st.turns[k]!;
      if (prev.role !== "owner" || prev.text !== turn.text) continue;
      const dt = Math.abs(t - Date.parse(prev.at ?? ""));
      if (!Number.isFinite(dt) || dt < 600_000) return;
    }
  }
  st.turns.push(turn);
  if (st.turns.length > MAX_TURNS) st.turns.splice(0, st.turns.length - MAX_TURNS);
}

/** Apply one transcript event to the state. Exported for tests. */
export function applyEvent(st: FileState, e: any) {
  if (!e || typeof e !== "object" || e.isSidechain) return;
  const at = typeof e.timestamp === "string" ? e.timestamp : typeof e.attachment?.timestamp === "string" ? e.attachment.timestamp : null;
  const content = e.message?.content;
  if (e.type === "queue-operation" || e.type === "queued_command" || e.type === "attachment") {
    const a = e.attachment ?? e;
    if (e.type === "queue-operation" && e.operation !== "enqueue") return;
    if (e.type === "attachment" && !["queued_command", "queued_user_message"].includes(a.type)) return;
    const raw = a.prompt ?? a.content ?? a.message?.content ?? a.message ?? a.text;
    const text = typeof raw === "string" ? raw : Array.isArray(raw) ? raw.filter(b => b?.type === "text").map(b => b.text).join("\n") : "";
    if (text.trim()) { const c = classifyUserText(text, e.isMeta === true || a.isMeta === true); push(st, { ...c, at, tools: [] }); }
    return;
  }
  if (e.type === "user") {
    // Compact summaries and meta text are injected, not owner input. A board or
    // peer envelope is the exception; tool results still update their tool line.
    const injected = e.isMeta === true || e.isCompactSummary === true;
    const blocks: any[] = typeof content === "string" ? [{ type: "text", text: content }] : Array.isArray(content) ? content : [];
    for (const b of blocks) {
      if (b?.type === "tool_result") {
        const t = st.tools.get(String(b.tool_use_id));
        if (t) {
          t.ok = b.is_error !== true;
          const body = typeof b.content === "string" ? b.content : Array.isArray(b.content) ? b.content.map((x: any) => x?.text ?? "").join("\n") : "";
          t.result = body;
          t.endedAt = at;
          if (t.startedAt && at) { const duration = Date.parse(at) - Date.parse(t.startedAt); if (Number.isFinite(duration) && duration >= 0) t.durationMs = duration; }
          t.exitCode = b.exit_code ?? e.toolUseResult?.exitCode;
          st.tools.delete(t.id);
        }
      } else if (b?.type === "text" && typeof b.text === "string" && b.text.trim()) {
        const c = classifyUserText(b.text, injected);
        push(st, { ...c, at, tools: [] });
      }
    }
    return;
  }
  if (e.type === "assistant" && Array.isArray(content)) {
    for (const b of content) {
      if (b?.type === "text" && typeof b.text === "string" && b.text.trim()) {
        push(st, { role: "session", at, text: b.text.trim(), tools: [] });
      } else if (b?.type === "tool_use") {
        const tool: ChatTool = { id: String(b.id ?? ""), name: String(b.name ?? "tool"), description: toolDescription(b.name, b.input), ok: null, input: b.input, startedAt: at };
        let last = st.turns[st.turns.length - 1];
        if (last?.role !== "session") { last = { role: "session", at, text: "", tools: [] }; st.turns.push(last); }
        last.tools.push(tool);
        if (tool.id) st.tools.set(tool.id, tool);
      }
      // thinking blocks are never shown
    }
  }
}

export const newState = (file: string): FileState => ({ file, offset: 0, size: 0, turns: [], tools: new Map() });

/** Read whatever was appended to `file` since the last call and return all turns parsed so far. */
export function readChat(file: string): ChatTurn[] {
  let st = cache.get(file);
  let size = 0;
  try { size = statSync(file).size; } catch { cache.delete(file); return []; }
  if (!st || size < st.offset) { st = newState(file); cache.set(file, st); }
  if (size === st.offset) return st.turns;
  const fd = openSync(file, "r");
  try {
    let carry = Buffer.alloc(0);
    while (st.offset + carry.length < size) {
      const want = Math.min(CHUNK, size - st.offset - carry.length);
      const buf = Buffer.alloc(want);
      const got = readSync(fd, buf, 0, want, st.offset + carry.length);
      if (got <= 0) break;
      const data = carry.length ? Buffer.concat([carry, buf.subarray(0, got)]) : buf.subarray(0, got);
      const nl = data.lastIndexOf(0x0a);
      if (nl < 0) { carry = data; continue; }
      for (const line of data.subarray(0, nl).toString("utf8").split("\n")) {
        if (!line.trim()) continue;
        try { applyEvent(st, JSON.parse(line)); } catch { /* a corrupt line is skipped */ }
      }
      st.offset += nl + 1;
      carry = data.subarray(nl + 1);
    }
  } finally { closeSync(fd); }
  st.size = size;
  return st.turns;
}

/** Page newest-last: `before` is a turn index (exclusive) from an earlier page; null = newest. */
export function chatPage(turns: ChatTurn[], before: number | null, limit: number) {
  const end = before == null ? turns.length : Math.max(0, Math.min(before, turns.length));
  const n = Math.max(1, Math.min(200, Math.floor(limit) || 50));
  const start = Math.max(0, end - n);
  return { turns: turns.slice(start, end), start, end, total: turns.length, before: start > 0 ? start : null };
}

export const validRay = (ray: string) => /^[a-z0-9][a-z0-9_-]{0,40}$/i.test(ray);

/** Page all top-level sessions without retaining transcript contents in memory. */
export function readChatHistory(currentFile: string, directory: string, before: number | null = null, limit = 200, onlyCurrent = false) {
  const dir = path.dirname(currentFile);
  const files = onlyCurrent ? [currentFile] : readdirSync(dir, {withFileTypes:true}).filter(n => n.isFile() && n.name.endsWith(".jsonl")).map(n => path.join(dir,n.name));
  const sessions = files.map(file => indexTranscript(file,directory)).filter(s => s.count).sort((a,b) => (a.first ?? statSync(a.file).birthtimeMs)-(b.first ?? statSync(b.file).birthtimeMs) || a.file.localeCompare(b.file));
  let total=0;
  const ranges=sessions.map((s,i) => { const start=total; total+=s.count+(i?1:0); return {s,start,end:total,break:!!i}; });
  const end=before == null || !Number.isFinite(before) ? total : Math.max(0,Math.min(Math.floor(before),total));
  const start=Math.max(0,end-Math.max(1,Math.min(200,Math.floor(limit)||200)));
  const turns: ChatTurn[]=[];
  for(const r of ranges) {
    if(r.end<=start || r.start>=end) continue;
    if(r.break && r.start>=start) turns.push({role:"break",at:r.s.first!==null?new Date(r.s.first).toISOString():null,text:"new session",tools:[]} as unknown as ChatTurn);
    const base=r.start+Number(r.break), lo=Math.max(0,start-base), hi=Math.min(r.s.count,end-base);
    if(hi>lo) turns.push(...indexedTurns(r.s,lo,hi));
  }
  // A message typed while the session works is logged twice (queued, then delivered): the repeat becomes a hidden
  // placeholder so positions stay stable.
  const seen = new Map<string, number>();
  for (let k = 0; k < turns.length; k++) {
    const t = turns[k]!; if (t.role !== "owner" || !t.text) continue;
    const at = Date.parse(t.at ?? ""), prev = seen.get(t.text);
    if (prev !== undefined && Number.isFinite(at) && Math.abs(at - prev) < 600_000) { turns[k] = { role: "system", at: t.at, text: "", tools: t.tools }; continue; }
    if (Number.isFinite(at)) seen.set(t.text, at);
  }
  return {turns,start,end,total,before:start>0?start:null};
}

/** Resolve a tool only within the requested ray's transcript directory. */
export function readChatTool(currentFile: string, directory: string, session: string, location: ToolLocation, onlyCurrent = false) {
  if (!/^[A-Za-z0-9_-]+$/.test(session) || ![location.offset,location.ordinal,location.tool].every(v => Number.isSafeInteger(v) && v >= 0)) return null;
  const file = path.join(path.dirname(currentFile), session + ".jsonl");
  if (onlyCurrent && path.resolve(file) !== path.resolve(currentFile)) return null;
  try { if (!statSync(file).isFile()) return null; } catch { return null; }
  return indexedTool(indexTranscript(file,directory),location);
}

/** What the session is doing right now, for the status line under the chat (owner, 28 Nov: "show timer until wakeup
 * trigger when its not doing anything and otherwise like status line if its thinking now or what task its working on
 * or preparing looking for tasks"). Reads only the last 256 KB of the transcript. */
export type Activity = { state: "thinking" | "running" | "looking" | "idle"; text: string; since: string | null; wakeAt: number | null; paused?: boolean };
export function sessionActivity(file: string, rayDir: string, now = Date.now()): Activity {
  let wakeAt: number | null = null;
  try {
    const w = JSON.parse(readFileSync(path.join(rayDir, ".board-wake.json"), "utf8"));
    if (Number.isFinite(w.nextAt)) wakeAt = Number(w.nextAt);
  } catch {}
  let lines: string[] = [];
  try {
    const size = statSync(file).size, n = Math.min(size, 256 * 1024), fd = openSync(file, "r");
    try { const buf = Buffer.alloc(n); readSync(fd, buf, 0, n, size - n); lines = buf.toString("utf8").split("\n"); }
    finally { closeSync(fd); }
    if (n < size) lines.shift();
  } catch { return { state: "idle", text: "", since: null, wakeAt }; }
  for (let i = lines.length - 1; i >= 0; i--) {
    let e: any; try { e = JSON.parse(lines[i]!); } catch { continue; }
    if (e.isSidechain) continue;
    const at: string | null = e.timestamp ?? null;
    if (e.type === "assistant") {
      const parts: any[] = Array.isArray(e.message?.content) ? e.message.content : [];
      const tool = [...parts].reverse().find((c) => c?.type === "tool_use");
      if (tool) return { state: "running", text: [tool.name, toolDescription(tool.name, tool.input)].filter(Boolean).join(": "), since: at, wakeAt };
      if (parts.some((c) => c?.type === "text" && String(c.text ?? "").trim()) && e.message?.stop_reason !== "tool_use")
        return { state: "idle", text: "", since: at, wakeAt };
      return { state: "thinking", text: "", since: at, wakeAt };
    }
    if (e.type === "user") {
      const c = e.message?.content;
      const text = typeof c === "string" ? c : Array.isArray(c) ? c.filter((x: any) => x?.type === "text").map((x: any) => x.text).join(" ") : "";
      if (/Board loop:|Stop hook|keeper logs|QUEUE EMPTY|IDLE:/.test(text)) return { state: "looking", text: "", since: at, wakeAt };
      return { state: "thinking", text: "", since: at, wakeAt };
    }
  }
  return { state: "idle", text: "", since: null, wakeAt };
}
