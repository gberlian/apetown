// Current session transcript only. Keep call metadata, never transcript text.
import { createHash } from "node:crypto";
import { requestPrice } from "./chat-requests.ts";
import { closeSync, openSync, readSync, statSync } from "node:fs";

const fields = ["input_tokens", "cache_read_input_tokens", "cache_creation_input_tokens", "output_tokens"] as const;
type Counts = (number | null)[];
type Call = { at: number; model: string | null; counts: Counts; keyed: boolean; split: { ephemeral_5m_input_tokens: number; ephemeral_1h_input_tokens: number } | null };
export type ChatUsage = { contextTokens: number | null; model: string | null; todayTokens: number | null };
const empty = (): ChatUsage => ({ contextTokens: null, model: null, todayTokens: null });
const sum = (counts: Counts): number | null => {
  if (counts.some(n => n === null)) return null;
  const total = counts.reduce<number>((acc, n) => acc + (n ?? 0), 0);
  return Number.isSafeInteger(total) ? total : null;
};

/** One logical API call per message ID, regardless of UUID or request ID. */
export class UsageAccumulator {
  private calls = new Map<string, Call>();
  private latest: Call | null = null;
  private unkeyed = 0;
  private incomplete = false;
  // A malformed or skipped record might have been an assistant call. Do not
  // advertise a complete total, or a stale context until another call is seen.
  markUnparsed() { this.incomplete = true; this.latest = null; }
  add(e: any) {
    if (e?.type !== "assistant") return;
    const m = e.message, u = m?.usage;
    // Claude Code's synthetic status/error messages are not API calls.
    if (m?.model === "<synthetic>") return;
    const keyed = typeof m?.id === "string" && m.id.length > 0;
    const id = keyed ? "id:" + m.id : "unknown:" + ++this.unkeyed;
    const at = typeof e.timestamp === "string" ? Date.parse(e.timestamp) : NaN;
    const hasUsage = u !== null && typeof u === "object" && !Array.isArray(u);
    const counts = fields.map((k, i) => {
      const n = hasUsage ? u[k] : null;
      if (Number.isSafeInteger(n) && n >= 0) return n as number;
      // Anthropic cache counters are optional/nullable when no cache is used.
      return hasUsage && (i === 1 || i === 2) && n == null ? 0 : null;
    });
    const rawSplit = u?.cache_creation;
    const split = rawSplit && (rawSplit.ephemeral_5m_input_tokens != null || rawSplit.ephemeral_1h_input_tokens != null) && [rawSplit.ephemeral_5m_input_tokens ?? 0, rawSplit.ephemeral_1h_input_tokens ?? 0].every(n => Number.isSafeInteger(n) && n >= 0)
      ? { ephemeral_5m_input_tokens: rawSplit.ephemeral_5m_input_tokens ?? 0, ephemeral_1h_input_tokens: rawSplit.ephemeral_1h_input_tokens ?? 0 } : null;
    const prior = this.calls.get(id);
    if (prior) {
      // Stream snapshots repeat input counts and can increase cumulative output.
      // Keep the largest reported count, never sum repeated snapshots.
      prior.counts = counts.map((n, i) => n === null ? prior.counts[i]! : Math.max(n, prior.counts[i] ?? 0));
      if (split) prior.split = prior.split ? {
        ephemeral_5m_input_tokens: Math.max(prior.split.ephemeral_5m_input_tokens, split.ephemeral_5m_input_tokens),
        ephemeral_1h_input_tokens: Math.max(prior.split.ephemeral_1h_input_tokens, split.ephemeral_1h_input_tokens),
      } : split;
      if (!Number.isFinite(prior.at)) prior.at = at;
      if (typeof m?.model === "string" && m.model) prior.model = m.model;
      // Repeated snapshots of an older call cannot replace the current context.
    } else {
      const call = { at, model: typeof m?.model === "string" && m.model ? m.model : null, counts, keyed, split };
      this.calls.set(id, call);
      // Include recorded sidechain usage in the total, but never use a sidechain
      // call as the main session's current context or model.
      if (!e.isSidechain) this.latest = call;
    }
  }
  summary(now = new Date()): ChatUsage {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    let total = 0, known = !this.incomplete, hasKnownCall = false;
    for (const call of this.calls.values()) {
      const tokens = sum(call.counts);
      if (!Number.isFinite(call.at)) { known = false; continue; }
      if (call.keyed && tokens !== null && call.at <= now.getTime()) hasKnownCall = true;
      if (call.at < start || call.at > now.getTime()) continue;
      // A missing ID makes a daily total unverifiable, even if this row's
      // individual input and output counts are known.
      if (!call.keyed || tokens === null) { known = false; continue; }
      total += tokens;
    }
    return {
      contextTokens: this.latest ? sum(this.latest.counts.slice(0, 3)) : null,
      model: this.latest?.model ?? null,
      todayTokens: known && hasKnownCall && Number.isSafeInteger(total) ? total : null,
    };
  }
  /** Estimate today's USD at the board's model rates, using the same deduplicated
   * calls as the token total. Do not invent a price for an incomplete transcript
   * or an unknown model. Dates use the board machine's local day. */
  todayCost(now = new Date(), usage = this.summary(now)): number | null {
    if (usage.todayTokens === null) return null;
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    let total = 0;
    for (const call of this.calls.values()) {
      if (call.at < start || call.at > now.getTime()) continue;
      const [input, read, write, output] = call.counts;
      if ([input, read, write, output].some(n => n === null)) return null;
      if (call.split && call.split.ephemeral_5m_input_tokens + call.split.ephemeral_1h_input_tokens !== write) return null;
      const result = requestPrice(call.model, input!, read!, write!, output!, { cache_creation: call.split });
      if (!result.priceKnown) return null;
      total += result.price;
    }
    return Number.isFinite(total) ? total : null;
  }
}

type Scan = { identity: string; size: number; mtime: number; offset: number; fingerprint: string; usage: UsageAccumulator };
const cache = new Map<string, Scan>();
const CHUNK = 256 * 1024;
const MAX_LINE = 16 * 1024 * 1024;
const MAX_FILES = 64;
const fresh = (identity: string): Scan => ({ identity, size: -1, mtime: 0, offset: 0, fingerprint: "", usage: new UsageAccumulator() });

// Like chat-history-index, sample the indexed prefix to detect a file rewritten
// in place between polls, even if the replacement is larger than its old size.
function fingerprint(fd: number, offset: number): string {
  const hash = createHash("sha256"), n = Math.min(offset, 4096);
  if (n) for (const start of [0, offset - n]) {
    const buf = Buffer.allocUnsafe(n);
    let read = 0;
    while (read < n) {
      const got = readSync(fd, buf, read, n - read, start + read);
      if (!got) throw Error("Transcript changed while reading");
      read += got;
    }
    hash.update(buf);
  }
  return hash.digest("hex");
}

function scan(fd: number, size: number, s: Scan) {
  const buf = Buffer.allocUnsafe(CHUNK);
  let pos = s.offset, length = 0, parts: Buffer[] = [], oversized = false;
  while (pos < size) {
    const n = readSync(fd, buf, 0, Math.min(CHUNK, size - pos), pos);
    if (!n) throw Error("Transcript changed while reading");
    const chunk = buf.subarray(0, n);
    for (let i = 0; i < n;) {
      const nl = chunk.indexOf(10, i), end = nl < 0 ? n : nl;
      length += end - i;
      if (length > MAX_LINE) { oversized = true; parts = []; }
      if (!oversized && end > i) parts.push(Buffer.from(chunk.subarray(i, end)));
      if (nl < 0) break;
      if (oversized) s.usage.markUnparsed();
      else {
        const line = Buffer.concat(parts, length).toString("utf8");
        if (line.trim()) {
          try { s.usage.add(JSON.parse(line)); } catch { s.usage.markUnparsed(); }
        }
      }
      // Commit only complete lines; reread an unfinished last line next poll.
      s.offset = pos + nl + 1;
      length = 0; parts = []; oversized = false; i = nl + 1;
    }
    pos += n;
  }
}

/** The first poll scans the transcript; later polls read only appended bytes. */
function readAccumulator(file: string): UsageAccumulator | null {
  try {
    const stat = statSync(file), identity = `${stat.dev}:${stat.ino}:${stat.birthtimeMs}`;
    let s = cache.get(file);
    if (!s || s.identity !== identity || stat.size < s.size || (stat.size === s.size && stat.mtimeMs !== s.mtime)) s = fresh(identity);
    if (s.size !== stat.size || s.mtime !== stat.mtimeMs) {
      const fd = openSync(file, "r");
      try {
        if (s.offset && s.fingerprint !== fingerprint(fd, s.offset)) s = fresh(identity);
        scan(fd, stat.size, s);
        s.fingerprint = fingerprint(fd, s.offset);
      } finally { closeSync(fd); }
      s.size = stat.size; s.mtime = stat.mtimeMs;
    }
    // Keep recent sessions only; long-running board processes need not retain
    // metadata for every session ever viewed.
    cache.delete(file); cache.set(file, s);
    if (cache.size > MAX_FILES) cache.delete(cache.keys().next().value!);
    return s.usage;
  } catch { cache.delete(file); return null; }
}
export function readChatUsage(file: string, now = new Date()): ChatUsage {
  return readAccumulator(file)?.summary(now) ?? empty();
}
export function readChatUsageWithCost(file: string, now = new Date()): ChatUsage & { costToday: number | null } {
  const accumulator = readAccumulator(file), usage = accumulator?.summary(now) ?? empty();
  return { ...usage, costToday: accumulator?.todayCost(now, usage) ?? null };
}
