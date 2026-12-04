/** Harness tools a Claude Code session has and the harness lacked: fetching a web page, looking at an image,
 * and screenshotting a page. Screenshots go to .board/scratch. */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, statSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { MessageAttachment } from "jsx-ai";
import { scratchDir } from "./board-tools.ts";

const fail = (m: string): never => { throw new Error(m); };
const IMAGE: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg" };
const stamp = () => new Date().toISOString().replace(/[-:]/g, "").replace(/\..*/, "").replace("T", "-");

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };
/** HTML to readable text: drops scripts, styles and navigation chrome, keeps headings, list items and links. */
export function htmlToText(html: string): string {
  let s = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|noscript|svg|template|iframe)\b[\s\S]*?<\/\1>/gi, "");
  const title = s.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim();
  const main = s.match(/<(main|article)\b[\s\S]*<\/\1>/i)?.[0];
  if (main && main.length > 500) s = main;
  s = s.replace(/<a\b[^>]*href="([^"#][^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href, t) => { const x = t.replace(/<[^>]+>/g, "").trim(); return x ? `${x} (${href})` : ""; })
    .replace(/<h([1-6])[^>]*>/gi, (_, n) => "\n\n" + "#".repeat(Number(n)) + " ").replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<(br|\/p|\/div|\/h[1-6]|\/tr|\/li|\/section|\/header|\/footer|p|div|tr|table)\b[^>]*>/gi, "\n").replace(/<\/t[dh]>/gi, " | ")
    .replace(/<[^>]+>/g, "").replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => e[0] === "#" ? String.fromCodePoint(e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e.toLowerCase()] ?? m)
    .replace(/[ \t\r\f\v]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return (title && !s.startsWith(title) ? `# ${title}\n\n` : "") + s;
}

/** GET a URL; returns readable text, capped. */
export async function webFetch(a: { url: unknown; max_chars?: unknown; offset?: unknown }, timeoutMs = 20_000): Promise<string> {
  const url = String(a.url ?? "");
  if (!/^https?:\/\//i.test(url)) fail("url must start with http:// or https://");
  const max = Math.min(Math.max(Number(a.max_chars ?? 20_000) || 20_000, 1000), 60_000), offset = Math.max(0, Number(a.offset ?? 0) || 0);
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), redirect: "follow",
    headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", accept: "text/html,application/json,text/plain;q=0.9,*/*;q=0.5" } });
  const type = res.headers.get("content-type") ?? "";
  if (/^(image|audio|video)\/|application\/(pdf|zip|octet-stream)/i.test(type)) return `HTTP ${res.status} ${type}: not text (${res.headers.get("content-length") ?? "?"} bytes); download it with run (curl -o .board/scratch/...) if needed`;
  const reader = res.body?.getReader(), chunks: Uint8Array[] = []; let size = 0;
  while (reader) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); size += value.length; if (size > 3_000_000) { await reader.cancel(); break; } }
  const raw = Buffer.concat(chunks).toString("utf8");
  const text = /html|xml/i.test(type) || /^\s*</.test(raw) ? htmlToText(raw) : raw;
  const part = text.slice(offset, offset + max);
  return `HTTP ${res.status} ${res.url} (${type || "unknown type"}, ${text.length} chars${offset ? `, from ${offset}` : ""})\n\n${part}${offset + max < text.length ? `\n\n…(cut; call again with offset ${offset + max})` : ""}`;
}

/** An image file as an attachment the model sees. */
export function imageAttachment(file: string): { content: string; attachments: MessageAttachment[] } {
  const mime = IMAGE[path.extname(file).toLowerCase()] ?? fail("view_image takes .png or .jpg files");
  const st = statSync(file);
  if (!st.isFile()) fail("not a file");
  if (st.size > 5 * 1024 * 1024) fail("image over 5 MB; screenshot a smaller area or resize it");
  return { content: `image ${path.basename(file)} (${Math.round(st.size / 1024)} KB) attached`, attachments: [{ type: "image", path: file, mimeType: mime }] };
}

/** A Chrome, Chromium or Edge on this machine (HARNESS_CHROME wins), or null. */
export function findChrome(): string | null {
  const env = process.env.HARNESS_CHROME;
  if (env) return existsSync(env) ? env : null;
  const pf = [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA].filter(Boolean) as string[];
  const candidates = process.platform === "win32"
    ? pf.flatMap((d) => [path.join(d, "Google", "Chrome", "Application", "chrome.exe"), path.join(d, "Chromium", "Application", "chrome.exe"), path.join(d, "Microsoft", "Edge", "Application", "msedge.exe")])
    : process.platform === "darwin"
      ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"]
      : ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/snap/bin/chromium", "/usr/bin/microsoft-edge"];
  return candidates.find((c) => existsSync(c)) ?? null;
}
/** Screenshot a page (URL, or an HTML file inside the project) at a width into scratch, with the browser's own
 * headless screenshot (no extra package). Without a Chrome-family browser the tool says so and does nothing. */
export async function screenshot(root: string, target: string, a: { width?: unknown; height?: unknown; full_page?: unknown; wait_ms?: unknown }): Promise<string> {
  const chrome = findChrome();
  if (!chrome) fail("screenshot needs Google Chrome, Chromium or Microsoft Edge, and none was found on this machine; install one or set HARNESS_CHROME to its path. Check the page another way (run its tests, web_fetch its text).");
  const width = Math.min(Math.max(Number(a.width ?? 1280) || 1280, 240), 2560), height = a.full_page === true || a.full_page === "true" ? 4000 : Math.min(Math.max(Number(a.height ?? 900) || 900, 240), 4000);
  const dir = path.join(scratchDir(root), "shots"); mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${stamp()}-w${width}.png`);
  const wait = Math.min(Math.max(Number(a.wait_ms ?? 300) || 0, 0), 10_000);
  const profile = path.join(scratchDir(root), "chrome-profile");
  const args = ["--headless=new", "--disable-gpu", "--no-first-run", "--hide-scrollbars", `--user-data-dir=${profile}`,
    `--window-size=${width},${height}`, `--virtual-time-budget=${1000 + wait}`, `--screenshot=${file}`, target];
  await new Promise<void>((resolve, reject) => {
    const p = spawn(chrome!, args, { windowsHide: true, stdio: "ignore" });
    const timer = setTimeout(() => { p.kill(); reject(new Error("the browser did not finish the screenshot in 45 s")); }, 45_000);
    p.on("error", (e) => { clearTimeout(timer); reject(e); });
    p.on("close", () => { clearTimeout(timer); resolve(); });
  });
  if (!existsSync(file)) fail("the browser made no screenshot of " + target);
  return file;
}
export const pageTarget = (url: string, resolve: (p: string) => string) =>
  /^https?:\/\//i.test(url) ? url : /^file:/i.test(url) ? fail("give the file as a project path, not a file: URL") : pathToFileURL(resolve(url)).href;
