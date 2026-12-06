import { expect, test } from "bun:test";
import { CHAT_MARKDOWN_JS, chatMd } from "./session-chat-render.ts";

test("paragraphs, lists, bold and code render as blocks with gaps", () => {
  const reply = "I checked the board.\n\nWhat changed:\n- **Chat** polls less\n- the turn window\n\n1. Restart\n2. Verify\n\n## Next\nRun `bun test` and see [docs](https://x.test/a).\n\n```\na < b\n```";
  expect(chatMd(reply)).toBe("<p>I checked the board.</p><p>What changed:</p><ul><li><strong>Chat</strong> polls less</li><li>the turn window</li></ul>" +
    "<ol><li>Restart</li><li>Verify</li></ol><p><strong>Next</strong></p><p>Run <code>bun test</code> and see <a href=\"https://x.test/a\" target=\"_blank\" rel=\"noopener noreferrer\">docs</a>.</p><pre>a &lt; b\n</pre>");
  expect(chatMd("one\ntwo")).toBe("<p>one<br>two</p>");
  expect(chatMd("<script>")).toBe("<p>&lt;script&gt;</p>");
});

test("the page gets the same function as source", () => {
  const fn = new Function("return " + CHAT_MARKDOWN_JS)();
  expect(fn("a\n\n- b")).toBe("<p>a</p><ul><li>b</li></ul>");
});
