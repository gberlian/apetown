// Vendored from md-aio render/embed.js (github.com/7flash/md-aio, b813fa2): pure parsing of
// ![[path#Heading]], ![[path#L10-L20]], ![[path#"phrase"]] embeds; the board reads the files (doc-embeds.ts).
/**
 * Transclusion (documents embed their sources instead of copying quotes).
 *
 *   ![[../CLAUDE.md#Habits]]                     the section under that heading
 *   ![[../CLAUDE.md#"Ask only for money"]]       the paragraph or list item that contains the phrase
 *   ![[../../Code/x/src/a.ts#L104-L111]]         a line range of any text file (#L7 = one line)
 *   ![[notes.md]]                                the whole file
 *   ![[notes]]                                   a bare name: found anywhere in the vault, as Obsidian does
 *   ![[notes.md#^blockid]]                       the paragraph or list item ending with " ^blockid"
 *   ![[shot.png|300]]  ![[paper.pdf#page=3]]     an image (optional width or WxH), a PDF page
 *   [[notes#Heading|label]]                      a wiki link (render/index.js renders it inline)
 *
 * An embed of a note is a line of its own; an image embed may also sit inside a line. Pure functions only (no file access): the server, `md-aio check` and the
 * static resolver read the files and call these. Line numbers are 1-based and inclusive.
 */

export const MAX_EMBED_DEPTH = 3;
const EMBED_LINE = /^ {0,3}!\[\[([^\]\n]{1,500})\]\]\s*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;

/** Embeds in a Markdown text, outside fenced code: [{ref, line}]. */
export function findEmbeds(text) {
  const out = [];
  let fence = null;
  String(text ?? "").split(/\r?\n/).forEach((line, i) => {
    const f = FENCE.exec(line);
    if (f) {
      if (!fence) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
      return;
    }
    if (fence) return;
    const m = EMBED_LINE.exec(line);
    if (m) out.push({ ref: m[1].trim(), line: i + 1 });
  });
  return out;
}

/** "target|alias" -> {target, alias}: the first "|" outside a quoted phrase (Obsidian's alias and image size). */
export function splitAlias(ref) {
  const raw = String(ref ?? "");
  let quoted = false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c === '"' || c === "“" || c === "”") quoted = !quoted;
    else if (c === "|" && !quoted) return { target: raw.slice(0, i).trim(), alias: raw.slice(i + 1).trim() };
  }
  return { target: raw.trim(), alias: "" };
}

const IMAGE = /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i;
export const isImagePath = (path) => IMAGE.test(String(path ?? ""));
export const isPdfPath = (path) => /\.pdf$/i.test(String(path ?? ""));
/** Whether a typed name already has a file extension (Obsidian: a name without one means a .md note). */
export const hasExtension = (path) => /\.[a-z][a-z0-9]{0,7}$/i.test(String(path ?? "").split("/").pop() ?? "");

/**
 * "a/b.md#Heading" -> {path, kind:"heading", heading}; kinds: file | heading | phrase | lines | block | page.
 * Obsidian forms: "#^blockid" (block), "#page=3" (PDF page), "|alias" or "|300" / "|300x200" (image size).
 */
export function parseRef(ref) {
  const { target: raw, alias } = splitAlias(ref);
  const hash = raw.indexOf("#");
  const path = (hash < 0 ? raw : raw.slice(0, hash)).trim();
  const frag = hash < 0 ? "" : raw.slice(hash + 1).trim();
  if (!path || /[\u0000-\u001f]/.test(path)) return { error: "no file in the reference" };
  const extra = {};
  if (alias) {
    const size = /^(\d{1,5})(?:x(\d{1,5}))?$/i.exec(alias);
    if (size && isImagePath(path)) { extra.width = Number(size[1]); if (size[2]) extra.height = Number(size[2]); }
    else extra.alias = alias;
  }
  if (!frag) return { path, kind: "file", ...extra };
  let m;
  if ((m = /^L(\d{1,7})(?:-L?(\d{1,7}))?$/i.exec(frag))) {
    const start = Number(m[1]), end = Number(m[2] ?? m[1]);
    if (start < 1 || end < start) return { error: `bad line range ${frag}` };
    return { path, kind: "lines", start, end, ...extra };
  }
  if ((m = /^\^([A-Za-z0-9-]{1,64})$/.exec(frag))) return { path, kind: "block", block: m[1], ...extra };
  if ((m = /^page=(\d{1,6})$/i.exec(frag))) return { path, kind: "page", page: Math.max(1, Number(m[1])), ...extra };
  if ((m = /^["“](.+)["”]$/.exec(frag))) return { path, kind: "phrase", phrase: m[1], ...extra };
  return { path, kind: "heading", heading: frag, ...extra };
}

// Obsidian block ids: " ^id" at the end of a block's last line, or "^id" on a line of its own after a table or list.
// An id needs a letter, so "x ^2" in prose stays.
const BLOCK_ID_TAIL = /[ \t]+\^([A-Za-z0-9-]*[A-Za-z][A-Za-z0-9-]*)[ \t]*$/;
const BLOCK_ID_LINE = /^[ \t]*\^([A-Za-z0-9-]*[A-Za-z][A-Za-z0-9-]*)[ \t]*$/;

/** The text with Obsidian block-id markers removed outside fenced code; the line count stays the same. */
export function stripBlockIds(text) {
  const src = String(text ?? "");
  if (!src.includes("^")) return src;
  let fence = null;
  return src.split("\n").map((line) => {
    const f = FENCE.exec(line);
    if (f) { if (!fence) fence = f[1][0]; else if (f[1][0] === fence) fence = null; return line; }
    if (fence || !line.includes("^")) return line;
    const cr = line.endsWith("\r") ? "\r" : "", l = cr ? line.slice(0, -1) : line;
    if (BLOCK_ID_LINE.test(l)) return cr;
    return l.replace(BLOCK_ID_TAIL, "") + cr;
  }).join("\n");
}

/**
 * Wiki links and inline embeds in a Markdown text, outside fenced and inline code:
 * [{ref, line, embed}] for every "[[ref]]" and every "![[ref]]" that is not a line of its own.
 */
export function findWikiLinks(text) {
  const out = [];
  let fence = null;
  String(text ?? "").split(/\r?\n/).forEach((line, i) => {
    const f = FENCE.exec(line);
    if (f) { if (!fence) fence = f[1][0]; else if (f[1][0] === fence) fence = null; return; }
    if (fence || !line.includes("[[") || EMBED_LINE.test(line)) return;
    for (const m of line.replace(/`[^`]*`/g, (s) => " ".repeat(s.length)).matchAll(/(!?)\[\[([^\[\]\n]{1,500})\]\]/g))
      out.push({ ref: m[2].trim(), line: i + 1, embed: m[1] === "!" });
  });
  return out;
}

/**
 * Obsidian's name lookup: the vault file a typed name means. `files` are vault-relative paths ("a/b.md");
 * `from` is the vault-relative path of the linking file. Exact path first, then any file whose path ends with
 * the name (a bare "note" finds "x/y/note.md"); among several, the one nearest to `from`, then the shortest.
 */
export function vaultMatch(name, files, from = "") {
  const typed = String(name ?? "").replace(/\\/g, "/").replace(/^(\.\/)+/, "").replace(/^\/+/, "").toLowerCase();
  if (!typed || typed.split("/").includes("..")) return null;
  const wants = hasExtension(typed) ? [typed, typed + ".md"] : [typed + ".md", typed];
  const lower = files.map((f) => f.replace(/\\/g, "/"));
  const fromDir = String(from ?? "").replace(/\\/g, "/").toLowerCase().split("/").slice(0, -1);
  const shared = (f) => { const d = f.toLowerCase().split("/").slice(0, -1); let n = 0; while (n < d.length && d[n] === fromDir[n]) n++; return n; };
  for (const want of wants) {
    const exact = lower.find((f) => f.toLowerCase() === want);
    if (exact) return exact;
    const hits = lower.filter((f) => f.toLowerCase().endsWith("/" + want));
    if (hits.length) return hits.sort((a, b) => shared(b) - shared(a) || a.length - b.length || a.localeCompare(b))[0];
  }
  return null;
}

const isHeading = (line) => /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
/** Heading text as shown: trailing/inline HTML comments (provenance notes) removed. */
const headingText = (s) => s.replace(/<!--[\s\S]*?-->/g, "").replace(/\s+#+\s*$/, "").trim();
/** Tolerant heading key: no comments or emphasis marks, any dash or quote variant the same, spaces collapsed. */
const norm = (s) => headingText(s).replace(/[*_`]/g, "").replace(/[‐-―−]/g, "-")
  .replace(/[‘’‚′]/g, "'").replace(/[“”„″]/g, '"')
  .replace(/\s*-\s*/g, " - ").replace(/\s+/g, " ").trim().toLowerCase();

/** Lines of the text with a flag for "inside fenced code". */
function scan(lines) {
  let fence = null;
  return lines.map((line) => {
    const f = FENCE.exec(line);
    if (f) {
      const inside = true;
      if (!fence) fence = f[1][0]; else if (f[1][0] === fence) fence = null;
      return inside;
    }
    return !!fence;
  });
}

/** First visible Markdown heading, not a heading in a fenced code example. */
export function firstSourceHeading(text) {
  const lines = String(text ?? "").replace(/^\uFEFF/, "").replace(/<!--[\s\S]*?-->/g, comment => comment.replace(/[^\r\n]/g, "")).split(/\r?\n/);
  const inCode = scan(lines);
  for (let i = 0; i < lines.length; i++) {
    if (inCode[i]) continue;
    const atx = isHeading(lines[i]);
    if (atx) return headingText(atx[2]);
    if (i > 0 && !inCode[i - 1] && /^ {0,3}(?:=+|-+)\s*$/.test(lines[i]) &&
        /^ {0,3}\S/.test(lines[i - 1]) && !/^\s*(?:[-*+]\s|>\s|\d+[.)]\s)/.test(lines[i - 1]))
      return headingText(lines[i - 1]);
  }
  return "";
}

/**
 * The span a parsed reference points at: {text, start, end, label} or {error}. `markdown` says whether
 * headings and phrases apply (Markdown files) or only line ranges and whole files (code).
 */
export function extract(text, parsed, markdown = true) {
  if (parsed.error) return { error: parsed.error };
  const lines = String(text ?? "").replace(/\r\n/g, "\n").split("\n");
  if (lines.length && lines[lines.length - 1] === "") lines.pop();
  const span = (start, end, label) => ({ text: lines.slice(start - 1, end).join("\n"), start, end, label });
  if (parsed.kind === "file") return span(1, Math.max(1, lines.length), "");
  if (parsed.kind === "lines") {
    if (parsed.start > lines.length) return { error: `line ${parsed.start} is past the end (${lines.length} lines)` };
    const end = Math.min(parsed.end, lines.length);
    return span(parsed.start, end, parsed.start === end ? `L${parsed.start}` : `L${parsed.start}-L${end}`);
  }
  if (parsed.kind === "page") return { error: "#page= works for PDF files only" };
  if (!markdown) return { error: "headings, phrases and block ids work in Markdown files only; use #L10-L20" };
  const inCode = scan(lines);
  if (parsed.kind === "block") {
    // The block whose last line ends with " ^id" (a paragraph or one list item), or, for "^id" on a line of its
    // own, the block right above it (a table, quote or whole list). The marker itself is never shown.
    const at = lines.findIndex((l, i) => !inCode[i] && (BLOCK_ID_TAIL.exec(l)?.[1] === parsed.block || BLOCK_ID_LINE.exec(l)?.[1] === parsed.block));
    if (at < 0) return { error: `block ^${parsed.block} not found` };
    const stop = (i) => i < 0 || inCode[i] || !lines[i].trim() || isHeading(lines[i]);
    let end = at, start;
    if (BLOCK_ID_LINE.test(lines[at])) {
      end = at - 1;
      while (end >= 0 && !lines[end].trim()) end--;
      if (end < 0) return { error: `block ^${parsed.block} marks nothing` };
      start = end;
      while (!stop(start - 1)) start--;
    } else {
      start = at;
      const item = /^\s*(?:[-*+]|\d+[.)])\s+/;
      // A list item: back to its own first line; a paragraph: back to the blank line or heading above.
      while (!stop(start - 1) && !item.test(lines[start])) start--;
    }
    const indent = /^\s*/.exec(lines[start])[0].length;
    const body = lines.slice(start, end + 1).map((l) => l.slice(Math.min(indent, /^\s*/.exec(l)[0].length)));
    return { text: stripBlockIds(body.join("\n")), start: start + 1, end: end + 1, label: `^${parsed.block}` };
  }
  if (parsed.kind === "heading") {
    // Obsidian's nested heading path "Chapter#Section" means the last heading named.
    const want = norm(parsed.heading.includes("#") ? parsed.heading.split("#").filter((x) => x.trim()).pop() ?? "" : parsed.heading);
    const heads = [];
    for (let i = 0; i < lines.length; i++) { const h = !inCode[i] && isHeading(lines[i]); if (h) heads.push([i, h]); }
    let hit = heads.find(([, h]) => norm(h[2]) === want);
    // A renamed heading: accept the one heading that starts with the wanted text (or that the wanted text starts with).
    if (!hit && want.length >= 6) {
      const pre = (a, b) => a.startsWith(b) && /^($|[\s:.,;(-])/.test(a.slice(b.length));
      const near = heads.filter(([, h]) => { const k = norm(h[2]); return pre(k, want) || (k.length >= 6 && pre(want, k)); });
      if (near.length === 1) hit = near[0];
    }
    for (const [i, h0] of hit ? [hit] : []) {
      const h = [h0[0], h0[1], headingText(h0[2])];
      const level = h[1].length;
      let end = lines.length;
      for (let j = i + 1; j < lines.length; j++) {
        const k = !inCode[j] && isHeading(lines[j]);
        if (k && k[1].length <= level) { end = j; break; }
      }
      let start = i + 1; // 0-based index of the first body line
      while (start < end && !lines[start].trim()) start++;
      while (end > start && !lines[end - 1].trim()) end--;
      if (end <= start) return { text: "", start: i + 1, end: i + 1, label: h[2] };
      return span(start + 1, end, h[2]);
    }
    return { error: `heading "${parsed.heading}" not found` };
  }
  // phrase: the paragraph or list item containing it
  const want = norm(parsed.phrase);
  const blocks = [];
  let cur = null;
  const item = /^(\s*)([-*+]|\d+[.)])\s+/;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (inCode[i] || !line.trim() || isHeading(line)) { if (cur) blocks.push(cur); cur = null; continue; }
    const m = item.exec(line);
    // Every list item is its own block, nested ones too: an item means its own lines, not its children.
    if (m && cur) { blocks.push(cur); cur = null; }
    if (!cur) cur = { start: i + 1, end: i + 1, item: !!m, indent: m ? m[1].length : 0 };
    else cur.end = i + 1;
  }
  if (cur) blocks.push(cur);
  // Smallest block first: a list item beats the paragraph around a nested list.
  const hits = blocks.filter((b) => norm(lines.slice(b.start - 1, b.end).join(" ")).includes(want))
    .sort((a, b) => (a.end - a.start) - (b.end - b.start));
  if (!hits.length) return { error: `phrase "${parsed.phrase}" not found` };
  const b = hits[0];
  return span(b.start, b.end, `"${parsed.phrase}"`);
}

/** Highlight.js language name for a file extension, or "" for plain text. */
export function languageOf(path) {
  const ext = (/\.([a-z0-9]+)$/i.exec(path)?.[1] ?? "").toLowerCase();
  return ({ ts: "typescript", tsx: "typescript", mts: "typescript", js: "javascript", mjs: "javascript", jsx: "javascript",
    py: "python", rs: "rust", go: "go", json: "json", toml: "ini", ini: "ini", yaml: "yaml", yml: "yaml", sh: "bash",
    ps1: "powershell", ahk: "autohotkey", css: "css", html: "xml", xml: "xml", sql: "sql", c: "c", h: "c", cpp: "cpp",
    java: "java", kt: "kotlin", cs: "csharp", md: "markdown", markdown: "markdown", keymap: "c", dtsi: "c", tla: "" })[ext] ?? "";
}

export const isMarkdownPath = (path) => /\.(md|markdown)$/i.test(path);

/** Static text for Telegram and the PDF: the embedded span as a quote block with its source line. */
export function staticEmbed(node) {
  if (node.error) return `> **not found:** \`${node.ref}\` (${node.error})`;
  const where = `${node.path}${node.label ? ` · ${node.label}` : ""}`;
  if (node.kind === "image") return `![${node.alt || ""}](<${node.href}>)`;
  if (node.kind === "pdf") return `> [${where}](<${node.href}>)`;
  const body = node.kind === "code"
    ? "```" + (node.lang || "") + "\n" + node.text + "\n```"
    : stripBlockIds(node.text);
  return `> ${where}\n>\n` + body.split("\n").map((l) => (l ? `> ${l}` : ">")).join("\n");
}
