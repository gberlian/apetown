/** Syntax highlighting for the board's diff view, by file language (ts, tsx, js, json, md, css, html; bash has its
 * own highlighter in bash-highlight.ts). A small tokenizer of the board's own instead of md-aio's 700 KB bundle, so
 * diff pages open fast. It marks parts with highlight.js class names, so the diff view's colours apply. A diff is
 * highlighted line by line: `state` carries an open block comment or template string from one line to the next.
 * It runs in the browser too: the diff page embeds it with Function.prototype.toString, so it must stay
 * self-contained. */
export function highlightCodeHtml(text: string, lang: string, state: { open?: string } = {}): string {
  const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const span = (kind: string, s: string) => (s ? '<span class="hljs-' + kind + '">' + escape(s) + "</span>" : "");
  let html = "", at = 0;
  // Continue a block comment or template string left open on an earlier line.
  const close = (end: string, kind: string) => {
    const i = text.indexOf(end, at);
    const stop = i < 0 ? text.length : i + end.length;
    html += span(kind, text.slice(at, stop));
    at = stop;
    state.open = i < 0 ? state.open : undefined;
  };
  if (lang === "js" || lang === "ts") {
    const keywords = new Set(("abstract as async await break case catch class const continue debugger declare default delete do else enum export " +
      "extends finally for from function get if implements import in instanceof interface keyof let namespace new of private protected public " +
      "readonly return satisfies set static super switch this throw try type typeof var void while with yield").split(" "));
    const literals = new Set(["true", "false", "null", "undefined", "NaN", "Infinity"]);
    const builtIns = new Set(["console", "process", "Promise", "Array", "Object", "String", "Number", "Boolean", "Map", "Set", "JSON", "Math",
      "Date", "Error", "RegExp", "Symbol", "Bun", "document", "window", "globalThis", "string", "number", "boolean", "any", "unknown", "never", "void"]);
    const token = /(\/\/.*)|(\/\*)|(`)|('(?:\\.|[^'\\])*'?|"(?:\\.|[^"\\])*"?)|(\b(?:0[xXbBoO][\da-fA-F_]+n?|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?n?)\b)|([A-Za-z_$][\w$]*)(\s*\()?|(\s+|[^\w$\s'"`\/]+|.)/y;
    if (state.open === "*/") close("*/", "comment");
    if (state.open === "`") close("`", "string");
    while (at < text.length) {
      token.lastIndex = at;
      const m = token.exec(text);
      if (!m) break;
      const [all, line, block, tick, str, num, word, call] = m;
      if (line !== undefined) { html += span("comment", line); at += all.length; }
      else if (block !== undefined) { const i = text.indexOf("*/", at + 2); const stop = i < 0 ? text.length : i + 2; html += span("comment", text.slice(at, stop)); state.open = i < 0 ? "*/" : undefined; at = stop; }
      else if (tick !== undefined) { const i = text.indexOf("`", at + 1); const stop = i < 0 ? text.length : i + 1; html += span("string", text.slice(at, stop)); state.open = i < 0 ? "`" : undefined; at = stop; }
      else if (str !== undefined) { html += span("string", str); at += all.length; }
      else if (num !== undefined) { html += span("number", num); at += all.length; }
      else if (word !== undefined) {
        at += word.length;
        if (keywords.has(word)) html += span("keyword", word);
        else if (literals.has(word)) html += span("literal", word);
        else if (builtIns.has(word)) html += span("built_in", word);
        else if (call !== undefined) html += span("title", word);
        else if (/^[A-Z]/.test(word)) html += span("type", word);
        else html += escape(word);
      }
      else { html += escape(all); at += all.length; }
    }
    return html;
  }
  if (lang === "json") {
    const token = /("(?:\\.|[^"\\])*"?)(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|(true|false|null)\b|(\/\/.*)|([\s\S])/y;
    while (at < text.length) {
      token.lastIndex = at;
      const m = token.exec(text)!;
      const [all, str, colon, num, lit, comment] = m;
      at += all.length;
      if (str !== undefined) html += span(colon !== undefined ? "attr" : "string", str) + escape(colon ?? "");
      else if (num !== undefined) html += span("number", num);
      else if (lit !== undefined) html += span("literal", lit);
      else if (comment !== undefined) html += span("comment", comment);
      else html += escape(all);
    }
    return html;
  }
  if (lang === "css") {
    const token = /(\/\*)|('(?:\\.|[^'\\])*'?|"(?:\\.|[^"\\])*"?)|(@[\w-]+)|(--[\w-]+|[a-z-]+)(\s*:(?!:))|(#[\da-fA-F]{3,8}\b|-?\d*\.?\d+(?:%|[a-z]+)?)|([.#]?[A-Za-z_][\w-]*)|(::?[\w-]+)|([\s\S])/y;
    if (state.open === "*/") close("*/", "comment");
    while (at < text.length) {
      token.lastIndex = at;
      const m = token.exec(text)!;
      const [all, block, str, at_, prop, colon, num, ident, pseudo] = m;
      if (block !== undefined) { const i = text.indexOf("*/", at + 2); const stop = i < 0 ? text.length : i + 2; html += span("comment", text.slice(at, stop)); state.open = i < 0 ? "*/" : undefined; at = stop; continue; }
      at += all.length;
      if (str !== undefined) html += span("string", str);
      else if (at_ !== undefined) html += span("keyword", at_);
      else if (prop !== undefined) html += span("attr", prop) + escape(colon!);
      else if (num !== undefined) html += span("number", num);
      else if (ident !== undefined) html += /^[.#]/.test(ident) ? span("selector-class", ident) : escape(ident);
      else if (pseudo !== undefined) html += span("selector-pseudo", pseudo);
      else html += escape(all);
    }
    return html;
  }
  if (lang === "html") {
    if (state.open === "-->") close("-->", "comment");
    const token = /(<!--)|(<\/?)([A-Za-z][\w:-]*)|(\/?>)|([\s\S])/y;
    let inTag = false;
    while (at < text.length) {
      if (inTag) {
        const attr = /(\s+)|([^\s=>\/"']+)|(=)|("[^"]*"?|'[^']*'?)|(\/?>)|([\s\S])/y;
        attr.lastIndex = at;
        const m = attr.exec(text)!;
        const [all, space, name, eq, value, end] = m;
        at += all.length;
        if (name !== undefined) html += span("attr", name);
        else if (value !== undefined) html += span("string", value);
        else if (end !== undefined) { html += escape(end); inTag = false; }
        else html += escape(space ?? eq ?? all);
        continue;
      }
      token.lastIndex = at;
      const m = token.exec(text)!;
      const [all, comment, open, name] = m;
      if (comment !== undefined) { const i = text.indexOf("-->", at + 4); const stop = i < 0 ? text.length : i + 3; html += span("comment", text.slice(at, stop)); state.open = i < 0 ? "-->" : undefined; at = stop; continue; }
      at += all.length;
      if (name !== undefined) { html += escape(open!) + span("name", name); inTag = true; }
      else html += escape(all);
    }
    return html;
  }
  if (lang === "md") {
    if (state.open === "```") { if (/^\s*(```|~~~)/.test(text)) state.open = undefined; return span("string", text); }
    if (/^\s*(```|~~~)/.test(text)) { state.open = "```"; return span("string", text); }
    if (/^#{1,6}\s/.test(text)) return span("section", text);
    const lead = /^(\s*(?:[-*+]|\d+[.)])\s+|\s*>\s?)/.exec(text);
    if (lead) { html += span("bullet", lead[1]!); at = lead[1]!.length; }
    const token = /(`[^`]*`?)|(\*\*[^*]+\*\*|__[^_]+__)|(!?\[[^\]]*\]\([^)]*\)|!?\[\[[^\]]*\]\])|(https?:\/\/[^\s)>]+)|([\s\S])/y;
    while (at < text.length) {
      token.lastIndex = at;
      const m = token.exec(text)!;
      const [all, code, strong, link, url] = m;
      at += all.length;
      if (code !== undefined) html += span("string", code);
      else if (strong !== undefined) html += span("strong", strong);
      else if (link !== undefined || url !== undefined) html += span("link", all);
      else html += escape(all);
    }
    return html;
  }
  return escape(text);
}

/** The language a file is highlighted as, from its extension; undefined means plain text. */
export function codeLanguageOf(path: string): string | undefined {
  const ext = (path.split(".").pop() || "").toLowerCase();
  const map: Record<string, string> = { ts: "ts", tsx: "ts", mts: "ts", cts: "ts", js: "js", jsx: "js", mjs: "js", cjs: "js",
    json: "json", jsonc: "json", md: "md", markdown: "md", css: "css", html: "html", htm: "html", svg: "html", xml: "html",
    sh: "bash", bash: "bash" };
  return map[ext];
}
