/** Owner 29 Nov: "when we click on timestamp we should see there every request that was sent and its size".
 * Each assistant message in a Claude Code transcript is one request to the model; its usage block says how
 * many tokens went in (fresh, read from cache, written to cache) and came out. Tool calls are listed by name. */
import { closeSync, openSync, readSync, statSync } from "node:fs";

import { PRICES } from "./harness/prices.ts";

export function requestPrice(model: string | null, input: number, cacheRead: number, cacheWrite: number, output: number, usage: any) {
  const key = (model ?? "").replace(/-\d{8}$/, "").replace(/-latest$/, "");
  const rates = Object.hasOwn(PRICES, key) ? PRICES[key] : undefined;
  if (!rates) return { price: 0, priceKnown: false };
  const split = usage.cache_creation;
  const n = (v: unknown) => Number.isSafeInteger(v) && (v as number) >= 0 ? v as number : 0;
  const hasSplit = split?.ephemeral_5m_input_tokens != null || split?.ephemeral_1h_input_tokens != null;
  const five = hasSplit ? n(split.ephemeral_5m_input_tokens) : cacheWrite;
  const hour = hasSplit ? n(split.ephemeral_1h_input_tokens) : 0;
  const multiplier = key === "claude-haiku-5-5" && input + cacheRead + cacheWrite > 100_000 ? 5 : 1;
  return { price: (input * rates[0] + cacheRead * rates[1] + five * rates[2] + hour * rates[3] + output * rates[4]) * multiplier / 1_000_000, priceKnown: true };
}

function toolSummary(input: any): string {
  for (const key of ["description", "command", "file_path", "pattern", "url"]) {
    const value = input?.[key];
    if (typeof value !== "string" || !value.trim()) continue;
    const line = key === "command" ? value.split(/\r?\n/, 1)[0] : value.replace(/\s+/g, " ");
    if (line.trim()) return line.trim().slice(0, 200);
  }
  return "";
}

export type ModelRequest = { id: string; at: string; model: string | null; input: number; cacheRead: number; cacheWrite: number; output: number; total: number; tools: string[]; text: boolean; price: number; priceKnown: boolean; reply: string; toolInputs: { name: string; summary: string }[] };

const cache = new Map<string, { size: number; byId: Map<string, ModelRequest>; requests: ModelRequest[] }>();

export function transcriptRequests(file: string): ModelRequest[] {
  let size = 0;
  try { size = statSync(file).size; } catch { return []; }
  let hit = cache.get(file);
  if (hit && hit.size === size) return hit.requests;
  // Read only what was appended since the last call (the live session's log grows by a line at a time).
  if (!hit || size < hit.size) hit = { size: 0, byId: new Map(), requests: [] };
  const fd = openSync(file, "r"), buf = Buffer.alloc(size - hit.size);
  try { readSync(fd, buf, 0, buf.length, hit.size); } finally { closeSync(fd); }
  const text = buf.toString("utf8"), lastNl = text.lastIndexOf("\n");
  const consumed = lastNl < 0 ? 0 : Buffer.byteLength(text.slice(0, lastNl + 1));
  const byId = hit.byId;
  for (const line of text.slice(0, lastNl + 1).split("\n")) {
    if (!line.includes('"assistant"')) continue;
    let e: any; try { e = JSON.parse(line); } catch { continue; }
    if (e?.type !== "assistant" || e.isSidechain || typeof e.timestamp !== "string") continue;
    const m = e.message ?? {}, id = String(m.id ?? e.uuid ?? "");
    if (!id) continue;
    let r = byId.get(id);
    if (!r) {
      const u = m.usage ?? {};
      const n = (v: unknown) => Number.isSafeInteger(v) && (v as number) >= 0 ? v as number : 0;
      const input = n(u.input_tokens), cacheRead = n(u.cache_read_input_tokens), cacheWrite = n(u.cache_creation_input_tokens);
      const model = typeof m.model === "string" ? m.model : null, output = n(u.output_tokens);
      r = { id, at: e.timestamp, model, input, cacheRead, cacheWrite, output, total: input + cacheRead + cacheWrite, tools: [], text: false, ...requestPrice(model, input, cacheRead, cacheWrite, output, u), reply: "", toolInputs: [] };
      byId.set(id, r);
    }
    for (const b of Array.isArray(m.content) ? m.content : []) {
      if (b?.type === "tool_use") {
        const name = String(b.name ?? "tool");
        r.tools.push(name);
        r.toolInputs.push({ name, summary: toolSummary(b.input) });
      } else if (b?.type === "text" && String(b.text ?? "").trim()) {
        r.text = true;
        r.reply = (r.reply + (r.reply ? "\n" : "") + String(b.text)).slice(0, 4000);
      }
    }
  }
  const requests = [...byId.values()].sort((a, b) => a.at.localeCompare(b.at));
  cache.set(file, { size: hit.size + consumed, byId, requests });
  if (cache.size > 8) cache.delete(cache.keys().next().value!);
  return requests;
}

/** Requests made from `from` up to (not including) `to`. */
export function requestsBetween(file: string, from: string, to: string | null): ModelRequest[] {
  const a = Date.parse(from), b = to ? Date.parse(to) : Infinity;
  if (!Number.isFinite(a)) return [];
  return transcriptRequests(file).filter((r) => { const t = Date.parse(r.at); return t >= a && t < b; });
}

/** Session usage counts repeated prompt tokens; context is the last request's prompt size.
 * Unknown prices contribute zero to the known-price subtotal and mark priceKnown false. */
export function sessionTotals(file: string) {
  const requests = transcriptRequests(file);
  const session = { input: 0, cacheRead: 0, cacheWrite: 0, output: 0, total: 0, tokens: 0, price: 0, priceKnown: true };
  for (const r of requests) {
    session.input += r.input;
    session.cacheRead += r.cacheRead;
    session.cacheWrite += r.cacheWrite;
    session.output += r.output;
    session.total += r.total;
    session.tokens += r.total + r.output;
    session.price += r.price;
    session.priceKnown &&= r.priceKnown;
  }
  const last = requests.at(-1);
  return { session, context: last?.total ?? 0, contextPrice: last?.price ?? 0, contextPriceKnown: last?.priceKnown ?? true };
}
