// Russian overlay for the local ARPE board. The upstream board code is never modified:
// this proxy translates visible UI text on the way out and adds our theme.
import { createServer, request as httpRequest } from "node:http";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const BOARD = new URL(process.env.BOARD_URL || "http://localhost:5195");
const PORT = Number(process.env.OVERLAY_PORT || 5196);
// Dictionary is re-read when the file changes, so new translations apply without restarting the overlay.
let dictCache: Record<string, string> = {}, dictStamp = -1;
const words = (): Record<string, string> => {
  const file = path.join(here, "ru.json"), stamp = statSync(file).mtimeMs;
  if (stamp !== dictStamp) { dictCache = JSON.parse(readFileSync(file, "utf8")); dictStamp = stamp; }
  return dictCache;
};
const theme = () => readFileSync(path.join(here, "theme.css"));
// Context-bound rules for text that pages assemble at run time: [regex, replacement].
// Read on every page (like theme.css), so new rules apply without restarting the overlay.
const fragmentRules = (): [RegExp, string][] => (JSON.parse(readFileSync(path.join(here, "ru-fragments.json"), "utf8")) as [string, string][])
  .map(([rx, to]) => [new RegExp(rx, "g"), to]);

const swap = (inner: string) => {
  const key = inner.trim();
  const ru = words()[key];
  return ru === undefined ? null : inner.replace(key, ru);
};

/** Translate only visible text: >text<, a few attributes, and textContent/title assignments. */
export function translate(src: string): string {
  let out = src.replace(/>([^<>{}`$\\]*[A-Za-z]{2,}[^<>{}`$\\]*)</g, (m, inner) => {
    const t = swap(inner);
    return t === null ? m : ">" + t + "<";
  });
  out = out.replace(/\b(title|placeholder|aria-label|alt)="([^"]*)"/g, (m, attr, inner) => {
    const t = swap(inner);
    return t === null ? m : attr + '="' + t + '"';
  });
  out = out.replace(/\b(textContent|innerText|title)(\s*=\s*)(["'])([^"'\n]*)\3/g, (m, prop, eq, q, inner) => {
    const t = swap(inner);
    return t === null ? m : prop + eq + q + t + q;
  });
  for (const [rx, to] of fragmentRules()) out = out.replace(rx, to);
  out = out.replace(/<html lang="en"/g, '<html lang="ru"');
  // Our style goes last, inline, so it wins over the page's own <style> and passes the pages' CSP.
  out = out.replace(/<html(?![^>]*\blang=)/, '<html lang="ru"');
  if (/<html\b/i.test(out) && !out.includes("arpe-overlay-icon")) {
    const icon = '<link id="arpe-overlay-icon" rel="icon" type="image/svg+xml" href="/__overlay/sun.svg">';
    out = /<head>/i.test(out) ? out.replace(/<head>/i, "<head>" + icon) : out.replace(/(<html\b[^>]*>)/i, "$1" + icon);
  }
  if (/<html\b/i.test(out) && !out.includes("arpe-overlay-theme")) {
    const style = '<style id="arpe-overlay-theme">' + theme().toString("utf8") + "</style>" + widget();
    out = /<\/body>/i.test(out) ? out.replace(/<\/body>(?![\s\S]*<\/body>)/i, style + "</body>") : out + style;
  }
  return out;
}

/** Our top bar (sun, back/forward arrows, the same sections on every page) and the status badge, from overlay.js.
 *  Read on every page, like theme.css, so changes apply without restarting the overlay. */
const widget = () => '<script id="arpe-status-js">' + readFileSync(path.join(here, "overlay.js"), "utf8").replace(/<\/script/gi, "<\\/script") + "</script>";

/** Health of the pieces around the board, for the badge. */
async function status(ray: string) {
  const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
  const pidAlive = (file: string) => { try { const n = Number(readFileSync(file, "utf8").trim()); return n > 0 && alive(n); } catch { return false; } };
  const reach = async (url: string) => { try { await fetch(url, { signal: AbortSignal.timeout(1500) }); return true; } catch { return false; } };
  const items: { ok: boolean; text: string }[] = [];
  items.push({ ok: true, text: "Русская версия и тема включены" });
  items.push((await reach(BOARD.origin + "/health")) ? { ok: true, text: "Доска работает" } : { ok: false, text: "Доска не отвечает" });
  // Optional local helpers, shown only when configured: GUARD_PID_FILE (a check runner's pid file), GATEWAY_URL (an agent gateway).
  if (process.env.GUARD_PID_FILE) items.push(pidAlive(process.env.GUARD_PID_FILE) ? { ok: true, text: "Сторож команд-проверок работает" }
    : { ok: false, text: "Сторож команд-проверок не запущен — перезапусти доску" });
  if (process.env.GATEWAY_URL) items.push((await reach(process.env.GATEWAY_URL)) ? { ok: true, text: "Шлюз для агентов доступен" } : { ok: false, text: "Шлюз для агентов не отвечает" });
  if (process.env.CLAUDE_SESSIONS_DIR && /^[a-z][a-z0-9-]{0,63}$/.test(ray)) {
    const dir = process.env.CLAUDE_SESSIONS_DIR || "";
    const cwd = path.join(RAYS, ray).toLowerCase();
    let live = false;
    try { for (const n of readdirSync(dir)) if (/^\d+\.json$/.test(n)) { const s = JSON.parse(readFileSync(path.join(dir, n), "utf8")); if (String(s.cwd).toLowerCase() === cwd && alive(s.pid)) live = true; } } catch {}
    items.push(live ? { ok: true, text: "Агент проекта подключён — чат доставляется сразу" }
      : { ok: false, text: "Агент проекта не подключён — сообщения из чата ждут его запуска" });
  }
  return { items };
}

/** Project data: only display labels of the document tree are translated. */
export function translateLabels(json: string): string {
  return json.replace(/"label":"([^"\\]*)"/g, (m, inner) => {
    const t = swap(inner);
    return t === null ? m : '"label":' + JSON.stringify(t);
  });
}

/** Board chat: the board drops hook-delivered messages (they are "meta" lines in the transcript), so the
 *  owner's own chat messages never appear. Add them back from the chat notes the board itself saved in
 *  the project (<ray>/plans/<date>-<hhmm>-from-board-chat-<id>.md), placed by time. Only notes inside the
 *  time span the chat already shows are added, so old history is not flooded in. */
const RAYS = process.env.ARPE_RAYS || path.resolve(here, "..", "rays");
const BOOT = /^\s*You are the ARPE agent of this project\b/;
const NOTE = /^(\d{4}-\d{2}-\d{2})-(\d{2})(\d{2})-from-board-chat-[0-9a-f]+\.md$/;
export function ownerTurns(json: string, ray: string): string {
  try {
    const d = JSON.parse(json);
    if (!Array.isArray(d?.turns) || !/^[a-z][a-z0-9-]{0,63}$/.test(ray)) return json;
    // The launcher's first instruction to the agent is technical English, not the owner's words: hide it.
    const before = d.turns.length;
    d.turns = d.turns.filter((t: any) => !(t?.role === "owner" && BOOT.test(String(t.text ?? ""))));
    const hid = d.turns.length !== before;
    const times = d.turns.map((t: any) => Date.parse(t?.at)).filter((x: number) => Number.isFinite(x));
    if (!times.length) return hid ? JSON.stringify(d) : json;
    const from = Math.min(...times) - 60_000, known = new Set(d.turns.filter((t: any) => t?.role === "owner").map((t: any) => String(t.text).trim()));
    const plans = path.join(RAYS, ray, "plans");
    const add: any[] = [];
    for (const name of existsSync(plans) ? readdirSync(plans) : []) {
      const m = NOTE.exec(name);
      if (!m) continue;
      const at = new Date(statSync(path.join(plans, name)).mtimeMs).toISOString(); // exact time the board saved it
      const text = readFileSync(path.join(plans, name), "utf8").trim();
      if (Date.parse(at) < from || !text || known.has(text)) continue;
      add.push({ role: "owner", at, text, tools: [] });
    }
    if (!add.length) return hid ? JSON.stringify(d) : json;
    // Insert after the last turn not later than the note.
    for (const n of add.sort((a, b) => a.at.localeCompare(b.at))) {
      const t = Date.parse(n.at);
      let i = d.turns.length;
      while (i > 0 && Date.parse(d.turns[i - 1]?.at) > t) i--;
      d.turns.splice(i, 0, n);
    }
    return JSON.stringify(d);
  } catch { return json; }
}

const boardHost = BOARD.host;
const server = createServer((req, res) => {
  if ((req.url || "").startsWith("/__overlay/status")) {
    const ray = new URL(req.url!, "http://x").searchParams.get("ray") || "";
    status(ray).then((s) => { res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }); res.end(JSON.stringify(s)); });
    return;
  }
  if (req.url === "/__overlay/sun.svg" || req.url === "/favicon.ico") {
    res.writeHead(200, { "content-type": "image/svg+xml", "cache-control": "max-age=3600" });
    res.end(readFileSync(path.join(here, "sun.svg")));
    return;
  }
  if (req.url === "/__overlay/theme.css") {
    res.writeHead(200, { "content-type": "text/css; charset=utf-8", "cache-control": "no-store" });
    res.end(theme());
    return;
  }
  const headers = { ...req.headers, host: boardHost } as Record<string, any>;
  if (headers.origin) headers.origin = BOARD.origin;
  if (headers.referer) headers.referer = BOARD.origin + "/";
  delete headers["accept-encoding"];
  const up = httpRequest({ host: BOARD.hostname, port: BOARD.port, method: req.method, path: req.url, headers }, (r) => {
    const type = String(r.headers["content-type"] || "");
    const text = /text\/html|javascript/.test(type);
    const chat = /application\/json/.test(type) && /^\/api\/(rays\/[^/]+|board\/project\/[^/]+)\/chat(\?|$)/.test(req.url || "");
    const labels = !chat && /application\/json/.test(type) && /^\/api\/board\/project\//.test(req.url || "");
    if (!text && !labels && !chat) {
      res.writeHead(r.statusCode || 502, r.headers);
      r.pipe(res);
      return;
    }
    const chunks: Buffer[] = [];
    r.on("data", (c) => chunks.push(c));
    r.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      const ray = /^\/api\/(?:rays|board\/project)\/([^/?]+)\/chat/.exec(req.url || "")?.[1] ?? "";
      const body = Buffer.from(text ? translate(raw) : chat ? ownerTurns(raw, ray) : translateLabels(raw), "utf8");
      const out: Record<string, any> = { ...r.headers, "content-length": String(body.length) };
      delete out["transfer-encoding"];
      res.writeHead(r.statusCode || 502, out);
      res.end(body);
    });
  });
  up.on("error", () => { if (!res.headersSent) res.writeHead(502, { "content-type": "text/plain; charset=utf-8" }); res.end("Доска ARPE не отвечает"); });
  req.pipe(up);
});

if (import.meta.main) {
  server.listen(PORT, "localhost", () => console.log(`ARPE по-русски: http://localhost:${PORT}/board`));
}
export { server };
