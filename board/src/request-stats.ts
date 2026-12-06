// 6 Dec: the board used 13.7% of a core at rest with the owner's tabs open, and nothing said which requests did it.
// Every request is counted here by route (ids folded), with its time and how many were answered 304 (unchanged);
// GET /api/board/request-stats (loopback only) shows the last minutes next to the process CPU.

type Row = { n: number; ms: number; s304: number; bytes: number };
const WINDOW_MS = 10 * 60_000;
let since = Date.now(), cpu0 = process.cpuUsage();
let rows = new Map<string, Row>();

/** "/api/rays/x/chats/<uuid>" -> "/api/rays/x/chats/:id", so one chat polled from many tabs is one row. */
export const routeKey = (method: string, pathname: string) =>
  method + " " + pathname.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ":id");

export function noteRequest(method: string, pathname: string, ms: number, status: number, bytes = 0, now = Date.now()) {
  if (now - since > WINDOW_MS) resetRequestStats(now);
  const key = routeKey(method, pathname), row = rows.get(key) ?? { n: 0, ms: 0, s304: 0, bytes: 0 };
  row.n++; row.ms += ms; row.bytes += bytes; if (status === 304) row.s304++;
  rows.set(key, row);
}

export function resetRequestStats(now = Date.now()) { since = now; cpu0 = process.cpuUsage(); rows = new Map(); }

export function requestStats(now = Date.now()) {
  const seconds = Math.max(1, (now - since) / 1000), used = process.cpuUsage(cpu0);
  return {
    seconds: Math.round(seconds), cpuPercent: Math.round((used.user + used.system) / 1000 / seconds / 10 * 10) / 10,
    routes: [...rows].map(([route, r]) => ({ route, perMinute: Math.round(r.n / seconds * 600) / 10, n: r.n, msEach: Math.round(r.ms / r.n * 10) / 10,
      msPerMinute: Math.round(r.ms / seconds * 60), unchanged: r.s304, kb: Math.round(r.bytes / 1024) }))
      .sort((a, b) => b.msPerMinute - a.msPerMinute),
  };
}
