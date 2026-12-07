/** A card's check is one bash command (owner 7 Dec), shown and edited with bash highlighting. The board has no code
 * highlighter of its own, so this small one marks the parts of a command with highlight.js class names: the command
 * each pipeline step runs, keywords, flags, strings, variables, numbers, comments and operators. It runs in the
 * browser too: the board's client script embeds it with Function.prototype.toString, so it must stay self-contained. */
export function highlightBashHtml(text: string): string {
  const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const span = (kind: string, s: string) => '<span class="hljs-' + kind + '">' + escape(s) + "</span>";
  const keywords = new Set(["if", "then", "else", "elif", "fi", "for", "while", "until", "do", "done", "case", "esac", "in", "function", "select", "time", "!"]);
  const token = /(#[^\n]*)|('[^']*'?)|("(?:\\[\s\S]|[^"\\])*"?)|(\$\(\(?|\$\{[^}\n]*\}?|\$[A-Za-z_]\w*|\$[0-9?#@*$!-])|(&&|\|\||;;|[|;&()]|\n)|([<>]+&?\d*)|(\s+)|([^\s'"|;&()<>$]+|.)/y;
  let html = "", command = true, at = 0;
  while (at < text.length) {
    token.lastIndex = at;
    const m = token.exec(text);
    if (!m) break;
    const [all, comment, single, double, variable, operator, redirect, space, word] = m;
    at += all.length;
    if (comment !== undefined && (at - all.length === 0 || /\s/.test(text[at - all.length - 1]!))) html += span("comment", comment);
    else if (comment !== undefined) { html += escape(all.slice(0, 1)); at -= all.length - 1; }
    else if (single !== undefined || double !== undefined) { html += span("string", all); command = false; }
    else if (variable !== undefined) { html += span("variable", all); command = all === "$("; }
    else if (operator !== undefined) { html += span("operator", all); command = operator !== ")"; }
    else if (redirect !== undefined) html += span("operator", all);
    else if (space !== undefined) html += escape(space);
    else if (word !== undefined) {
      if (keywords.has(word)) { html += span("keyword", word); command = !["in", "esac", "fi", "done"].includes(word); }
      else if (command && /^[A-Za-z_][\w]*=/.test(word)) html += span("variable", word);
      else if (command) { html += span("built_in", word); command = false; }
      else if (/^-{1,2}[\w-]/.test(word)) html += span("attr", word);
      else if (/^\d+(\.\d+)?$/.test(word)) html += span("number", word);
      else html += escape(word);
    }
  }
  return html;
}
