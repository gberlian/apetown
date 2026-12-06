/** Shared browser-side chat Markdown renderer. `esc` must HTML-escape text. */
export const CHAT_MARKDOWN_JS = `function chatMd(text) {
  const inline = line => {
    const pieces = line.split(/(\`[^\`\\n]+\`|\\*\\*[^*\\n]+\\*\\*|\\[[^\\]\\n]+\\]\\((?:https?:\\/\\/|\\/)[^\\s()]+\\))/g);
    return pieces.map((piece, index) => {
      if (!(index % 2)) return esc(piece);
      if (piece.startsWith("\`")) return "<code>" + esc(piece.slice(1, -1)) + "</code>";
      if (piece.startsWith("**")) return "<strong>" + esc(piece.slice(2, -2)) + "</strong>";
      const boundary = piece.indexOf("](");
      const label = esc(piece.slice(1, boundary));
      const href = piece.slice(boundary + 2, -1);
      if (href.startsWith("/")) return '<code title="' + esc(href) + '">' + label + '</code>';
      return '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';
    }).join("");
  };
  return String(text).split(/\`\`\`[^\\n]*\\n?/).map((part, i) => i % 2 ? "<pre>" + esc(part) + "</pre>" :
    part.split(/\\n{2,}/).filter(p => p.trim()).map(p => "<p>" + p.split("\\n").map(inline).join("<br>") + "</p>").join("")).join("");
}
`;
