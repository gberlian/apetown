import { expect, test } from "bun:test";
import { highlightBashHtml } from "./bash-highlight.ts";

const plain = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

test("a bash check is highlighted without changing its text", () => {
  const checks = [
    "bun test",
    "bun test test/context-request.test.ts",
    "curl -sf https://apetown.space/ >/dev/null",
    `test "$(jq -r .version package.json)" = "$(npm view jsx-ai version)"`,
    "cd C:/Code/x && bun test # all of them\nfor f in a b; do echo $f; done",
    "echo a#b 'it''s' \"un\\\"closed",
  ];
  for (const check of checks) expect(plain(highlightBashHtml(check))).toBe(check);
});

test("commands, flags, strings, variables, operators and comments get their own colour", () => {
  expect(highlightBashHtml("bun test")).toBe('<span class="hljs-built_in">bun</span> test');
  expect(highlightBashHtml("curl -sf https://a.b/ >/dev/null && echo ok")).toBe(
    '<span class="hljs-built_in">curl</span> <span class="hljs-attr">-sf</span> https://a.b/ <span class="hljs-operator">&gt;</span>/dev/null ' +
    '<span class="hljs-operator">&amp;&amp;</span> <span class="hljs-built_in">echo</span> ok');
  const html = highlightBashHtml(`v=$(node -p 1); test "$v" = 2 # same`);
  expect(html).toContain('<span class="hljs-variable">v=</span>');
  expect(html).toContain('<span class="hljs-variable">$(</span><span class="hljs-built_in">node</span>');
  expect(html).toContain('<span class="hljs-string">&quot;$v&quot;</span>'.replace(/&quot;/g, '"'));
  expect(html).toContain('<span class="hljs-comment"># same</span>');
  expect(highlightBashHtml("<b>")).not.toContain("<b>");
});
