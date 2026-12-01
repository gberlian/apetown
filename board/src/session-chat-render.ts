/** Shared browser-side chat Markdown renderer. `esc` must HTML-escape text. */
export const CHAT_MARKDOWN_JS = `function chatMd(text) {
  return String(text).split(/\`\`\`[^\\n]*\\n?/).map((part, i) => i % 2 ? "<pre>" + esc(part) + "</pre>" :
    esc(part).split(/\\n{2,}/).filter((x) => x.trim()).map((p) => "<p>" + p.replace(/\`([^\`\\n]+)\`/g, "<code>$1</code>")
      .replace(/\\*\\*([^*\\n]+)\\*\\*/g, "<strong>$1</strong>").replace(/\\n/g, "<br>") + "</p>").join("")).join("");
}
`;
