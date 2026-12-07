import { expect, test } from "bun:test";
import { codeLanguageOf, highlightCodeHtml } from "./code-highlight.ts";
import { parseUnifiedDiff, renderDiffHtml } from "./diff-view.ts";

const plain = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

test("every language keeps its text exactly", () => {
  const samples: [string, string][] = [
    ["ts", `export async function f<T>(a: Map<string, T>): Promise<void> { const s = \`x \${a.size}\`; return /* c */ g("a\\"b", 'c', 0x1f, 2.5e3); } // end`],
    ["js", "if (a < b && c > d) console.log(a / b, `open"],
    ["json", `{ "name": "board", "n": -1.5e2, "ok": true, "x": null, "s": "a\\"b" }`],
    ["css", `.card:hover > a[href] { color: var(--hot); margin: 0 4px 1.5em; background: #fff; } @media (max-width: 600px) { }`],
    ["html", `<!doctype html><a href="/x" data-k='y' hidden>a & b</a><!-- note -->`],
    ["md", "## Title with `code`"],
    ["md", "- **bold** [link](http://a.b) and ![[path#L1-L2]] <b>"],
  ];
  for (const [lang, text] of samples) expect(plain(highlightCodeHtml(text, lang))).toBe(text);
});

test("parts get highlight.js class names", () => {
  const ts = highlightCodeHtml(`const x: Foo = run("a", 1); // why`, "ts");
  expect(ts).toContain('<span class="hljs-keyword">const</span>');
  expect(ts).toContain('<span class="hljs-type">Foo</span>');
  expect(ts).toContain('<span class="hljs-title">run</span>');
  expect(ts).toContain('<span class="hljs-string">"a"</span>');
  expect(ts).toContain('<span class="hljs-number">1</span>');
  expect(ts).toContain('<span class="hljs-comment">// why</span>');
  expect(highlightCodeHtml(`"k": "v"`, "json")).toBe('<span class="hljs-attr">"k"</span>: <span class="hljs-string">"v"</span>');
  expect(highlightCodeHtml("color: red;", "css")).toContain('<span class="hljs-attr">color</span>:');
  expect(highlightCodeHtml(`<a href="x">`, "html")).toBe('&lt;<span class="hljs-name">a</span> <span class="hljs-attr">href</span>=<span class="hljs-string">"x"</span>&gt;');
  expect(highlightCodeHtml("# Head", "md")).toBe('<span class="hljs-section"># Head</span>');
  expect(highlightCodeHtml("<script>", "ts")).not.toContain("<script>");
});

test("a block comment or template string carries over to the next line", () => {
  const state = {};
  highlightCodeHtml("a(); /* starts", "ts", state);
  expect(highlightCodeHtml("still comment */ b", "ts", state)).toBe('<span class="hljs-comment">still comment */</span> b');
  const md = {};
  highlightCodeHtml("```ts", "md", md);
  expect(highlightCodeHtml("# not a heading", "md", md)).toBe('<span class="hljs-string"># not a heading</span>');
});

test("files map to their language", () => {
  expect([".ts", ".tsx", ".js", ".json", ".md", ".css", ".html", ".sh", ".rs"].map((e) => codeLanguageOf("a/b" + e)))
    .toEqual(["ts", "ts", "js", "json", "md", "css", "html", "bash", undefined]);
});

test("the diff page embeds the highlighters and needs no md-aio bundle", () => {
  const files = parseUnifiedDiff("diff --git a/x.ts b/x.ts\n--- a/x.ts\n+++ b/x.ts\n@@ -1 +1 @@\n-const a = 1;\n+const a = 2;\n");
  const html = renderDiffHtml({ title: "t", meta: [], files });
  expect(html).not.toContain("libs.js");
  expect(html).toContain("function highlightCodeHtml(");
  expect(html).toContain("function highlightBashHtml(");
  expect(html).toContain("function codeLanguageOf(");
});
