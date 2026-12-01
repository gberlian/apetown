/** A compact, plain-text preview of a project Markdown document. */
export type DocSummary = { title: string; text: string };

function plainText(text: string, keepInlineCode = false): string {
  return text
    .replace(/!\[\[[\s\S]*?\]\]/g, "") // Obsidian embeds
    .replace(/!\[[^\]]*\]\((?:[^()\n]|\([^()\n]*\))*\)/g, "")
    .replace(/!\[[^\]]*\]\[[^\]]*\]/g, "")
    .replace(/(`+)([^\n]*?)\1/g, (_, _delimiter, code) => keepInlineCode ? code : "")
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target, label) => label ?? target)
    .replace(/\[([^\]]+)\]\((?:[^()\n]|\([^()\n]*\))*\)/g, "$1")
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, "$1")
    .replace(/<((?:https?:\/\/|mailto:)[^>]+)>/g, "$1")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/(\*{1,3}|_{1,3}|~~)(?=\S)(.+?)(?<=\S)\1/g, "$2")
    .replace(/\\([\\`*_{}\[\]()#+.!|>~-])/g, "$1")
    .replace(/\s+/g, " ").trim();
}

function tableDivider(line: string): boolean {
  const cells = line.trim().replace(/^\||\|$/g, "").split("|");
  return line.includes("|") && cells.every(cell => /^\s*:?-+:?\s*$/.test(cell));
}

/** The first H1 outside non-prose blocks, or the supplied filename, and up to two prose
 * paragraphs. Paragraph boundaries are retained; list items also count as paragraphs so
 * a list-only resume or order has a useful preview. No Markdown is rendered here. */
export function summarizeDoc(markdown: string, filename: string): DocSummary {
  const lines = markdown.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  // Only a closed front-matter block at the beginning is metadata (not a thematic break).
  if (/^---\s*$/.test(lines[0] ?? "")) {
    const end = lines.findIndex((line, i) => i > 0 && /^(?:---|\.\.\.)\s*$/.test(line));
    if (end > 0) lines.splice(0, end + 1);
  }
  let title = "", fence: { marker: string; length: number } | undefined;
  let inComment = false, inHtmlCode = false;
  const paragraphs: string[] = [];
  let pending: string[] = [];
  const flush = () => {
    const text = plainText(pending.join("\n"));
    if (text && paragraphs.length < 2) paragraphs.push(text);
    pending = [];
  };
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i]!;
    if (fence) {
      const close = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(line);
      if (close && close[1]![0] === fence.marker && close[1]!.length >= fence.length) fence = undefined;
      continue;
    }
    const open = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (open) { flush(); fence = { marker: open[1]![0]!, length: open[1]!.length }; continue; }
    if (inComment) {
      const end = line.indexOf("-->");
      if (end < 0) continue;
      inComment = false; line = line.slice(end + 3);
    }
    line = line.replace(/<!--.*?-->/g, "");
    const comment = line.indexOf("<!--");
    if (comment >= 0) { inComment = true; line = line.slice(0, comment); }
    if (inHtmlCode || /^\s*<(?:pre|code)(?:\s|>)/i.test(line)) {
      flush(); inHtmlCode = !/<\/(?:pre|code)>/i.test(line); continue;
    }
    if (/^(?: {4}|\t)/.test(line)) { flush(); continue; }
    if (line.includes("|") && tableDivider(lines[i + 1] ?? "")) {
      flush(); i++;
      while (i + 1 < lines.length && lines[i + 1]!.trim() && lines[i + 1]!.includes("|")) i++;
      continue;
    }
    const heading = /^ {0,3}(#{1,6})(?:\s+|$)(.*)$/.exec(line);
    if (heading) {
      flush();
      if (!title && heading[1] === "#") title = plainText(heading[2]!.replace(/\s+#+\s*$/, ""), true);
      continue;
    }
    if (!line.trim() || /^\s*(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/.test(line) || /^\s*\[[^\]]+\]:\s+/.test(line)) { flush(); continue; }
    line = line.replace(/^\s*(?:>\s*)+/, "");
    const item = /^\s*(?:[-+*]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(.*)$/.exec(line);
    if (item) { flush(); line = item[1]!; }
    pending.push(line);
  }
  flush();
  return { title: title || filename, text: paragraphs.join("\n\n") };
}
