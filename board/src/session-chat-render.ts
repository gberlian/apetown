/** Chat Markdown for the board page: paragraphs, bullet and numbered lists, headings, code blocks, inline code, bold
 * and links. Written as a plain function (no types) so the page gets its source and the tests run the same code.
 * Owner 7 Dec: a blank line between paragraphs and lists must show as a gap, and lists must be lists. */
export function chatMd(text, escape) {
  const esc = escape || (s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]));
  const tick = String.fromCharCode(96), fence = tick + tick + tick;
  const inline = line => {
    const pieces = line.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|\[[^\]\n]+\]\((?:https?:\/\/|\/)[^\s()]+\))/g);
    return pieces.map((piece, index) => {
      if (!(index % 2)) return esc(piece);
      if (piece.startsWith(tick)) return "<code>" + esc(piece.slice(1, -1)) + "</code>";
      if (piece.startsWith("**")) return "<strong>" + esc(piece.slice(2, -2)) + "</strong>";
      const boundary = piece.indexOf("](");
      const label = esc(piece.slice(1, boundary)), href = piece.slice(boundary + 2, -1);
      if (href.startsWith("/")) return '<code title="' + esc(href) + '">' + label + "</code>";
      return '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + label + "</a>";
    }).join("");
  };
  const bullet = /^\s*[-*+]\s+(.*)$/, numbered = /^\s*\d+[.)]\s+(.*)$/, heading = /^\s{0,3}#{1,6}\s+(.*)$/;
  const block = part => {
    const out = [];
    let list = null, para = [];
    const flushPara = () => { if (para.length) out.push("<p>" + para.map(inline).join("<br>") + "</p>"); para = []; };
    const flushList = () => { if (list) out.push("<" + list.tag + ">" + list.items.map(item => "<li>" + inline(item) + "</li>").join("") + "</" + list.tag + ">"); list = null; };
    for (const line of part.split("\n")) {
      const b = bullet.exec(line), n = b ? null : numbered.exec(line), h = heading.exec(line);
      if (b || n) {
        flushPara();
        const tag = b ? "ul" : "ol";
        if (list && list.tag !== tag) flushList();
        (list ??= { tag, items: [] }).items.push((b || n)[1]);
      } else if (h) { flushPara(); flushList(); out.push("<p><strong>" + inline(h[1]) + "</strong></p>"); }
      else if (list && /^\s{2,}\S/.test(line)) list.items[list.items.length - 1] += " " + line.trim();
      else { flushList(); para.push(line); }
    }
    flushPara(); flushList();
    return out.join("");
  };
  return String(text ?? "").replace(/\r\n?/g, "\n").split(new RegExp(fence + "[^\\n]*\\n?")).map((part, i) => i % 2 ? "<pre>" + esc(part) + "</pre>" :
    part.split(/\n\s*\n/).filter(p => p.trim()).map(block).join("")).join("");
}

export const CHAT_MARKDOWN_JS = chatMd.toString();
