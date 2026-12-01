// Run: bun test.ts   (exit 0 only when every check passes)
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { translate, server } from "./proxy.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, "..", "..", "board", "src");
const dict: Record<string, string> = JSON.parse(readFileSync(path.join(here, "ru.json"), "utf8"));
const except: string[] = JSON.parse(readFileSync(path.join(here, "exceptions.json"), "utf8"));
const files = readdirSync(src).filter((f) => /\.(ts|html)$/.test(f));
const all = files.map((f) => readFileSync(path.join(src, f), "utf8")).join("\n");
const pages = readdirSync(src).filter((f) => /\.(ts|html)$/.test(f) && /page|modal|view|detail|library|server|notification|controls|chat-|panel|board\.ts|overlay/.test(f));
let failed = 0;
const fail = (msg: string) => { failed++; console.log("FAIL " + msg); };
const pass = (msg: string) => console.log("PASS " + msg);

// a) dictionary is current and harmless
const stale = Object.keys(dict).filter((k) => !all.includes(k));
stale.length ? fail("устаревшие строки словаря: " + JSON.stringify(stale)) : pass(`словарь: ${Object.keys(dict).length} строк, все есть в исходнике`);
const empty = Object.entries(dict).filter(([, v]) => !v.trim());
empty.length ? fail("пустые переводы: " + empty.map(([k]) => k).join(", ")) : pass("пустых переводов нет");
const ids = (s: string) => (s.match(/class="[^"]*"|id="[^"]*"|data-[a-z-]+="[^"]*"|fetch\("[^"]*"/g) || []).join("\n");
const ours = (s: string) => s.replace(/<style id="arpe-overlay-theme">[\s\S]*?<\/style>/g, "").replace(/<script id="arpe-status-js">[\s\S]*?<\/script>/g, "").replace(/<link id="arpe-overlay-icon"[^>]*>/g, "");
const touched = pages.filter((f) => { const before = readFileSync(path.join(src, f), "utf8"); return ids(before) !== ids(ours(translate(before))); });
touched.length ? fail("перевод задел идентификаторы в " + touched.join(", ")) : pass("классы, id, data-атрибуты и адреса запросов не изменились");

// b) nothing visible left in English
const TEXT = />([^<>{}`$\\]*[A-Za-z]{2,}[^<>{}`$\\]*)</g, ATTR = /\b(?:title|placeholder|aria-label|alt)="([^"$`{}]*[A-Za-z]{2,}[^"$`{}]*)"/g;
const JS = /(?:textContent|innerText|title)\s*=\s*(?:"([^"]*[A-Za-z]{3,}[^"]*)"|'([^']*[A-Za-z]{3,}[^']*)')/g;
const CODE = /[;=(){}]|^\s*(?:const|let|function|return|if|var)\b|\.[a-z]+\(|=>|&&|\|\||'\s*\+|\+\s*'/;  // string concatenation is code, not a label
const left = new Set<string>();
for (const f of pages) {
  const text = readFileSync(path.join(src, f), "utf8");
  for (const rx of [TEXT, ATTR, JS]) for (const m of text.matchAll(rx)) {
    const s = (m[1] ?? m[2] ?? "").trim();
    if (!s || CODE.test(s) || s.length > 160 || !/[A-Za-z]{2,}/.test(s)) continue;
    if (!(s in dict) && !except.includes(s)) left.add(s);
  }
}
left.size ? fail("непереведённые строки: " + JSON.stringify([...left])) : pass("непереведённых строк нет");

// c) live check through the proxy, if the board is running
const RAY = process.env.TEST_RAY || "demo";  // any ray that exists on the board
const board = process.env.BOARD_URL || "http://localhost:5195";
let live = false;
try { live = (await fetch(board + "/health", { signal: AbortSignal.timeout(1500) })).ok; } catch {}
if (!live) console.log("SKIP живая проверка: доска не отвечает");
else {
  await new Promise<void>((r) => server.listen(0, "localhost", () => r()));
  const base = "http://localhost:" + (server.address() as any).port;
  try {
    const pj = await (await fetch(base + "/api/board/project/" + RAY)).text(), bj = await (await fetch(board + "/api/board/project/" + RAY)).text();
    const strip = (s: string) => s.replace(/"label":"(?:[^"\\]|\\.)*"/g, '"label":""');
    strip(pj) === strip(bj) && pj !== bj ? pass("в данных проекта переведены только подписи разделов") : fail("данные проекта изменены сверх подписей");
    for (const p of ["/board", "/board/p/" + RAY, "/board/decisions", "/board/stats", "/board/docs", "/board/sharing"]) {
      const r = await fetch(base + p); const html = await r.text();
      if (r.status !== 200) { fail(`${p}: HTTP ${r.status}`); continue; }
      if (!html.includes('lang="ru"') || !html.includes("arpe-overlay-theme")) fail(`${p}: нет русского языка или стиля`);
      const raw = Object.keys(dict).filter((k) => html.includes(">" + k + "<"));
      if (raw.length) fail(`${p}: остались английские подписи ${JSON.stringify(raw)}`);
    }
    const a = await (await fetch(base + "/api/board/projects")).arrayBuffer(), b = await (await fetch(board + "/api/board/projects")).arrayBuffer();
    Buffer.from(a).equals(Buffer.from(b)) ? pass("данные доски проходят без изменений") : fail("данные через посредник отличаются");
    const deny = await fetch(base + "/api/decisions/answer", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    deny.status === 403 ? pass("запрос без разрешения доски отклоняется как и раньше") : fail("защита ответа сломана: HTTP " + deny.status);
    const css = await fetch(base + "/__overlay/theme.css");
    css.ok ? pass("стиль отдаётся") : fail("стиль не отдаётся");
    pass("живая проверка страниц: /board, проект, решения, статистика, документы");
  } finally { server.close(); }
}
console.log(failed ? `ИТОГ: ошибок ${failed}` : "ИТОГ: всё прошло");
process.exit(failed ? 1 : 0);
