import { expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { answerByRevision, answerBySignature, clearAnswers, keepAnswer, keptAnswer } from "./conditional.ts";
import { headFromFiles } from "./harness/project-chats.ts";

const asking = (etag?: string) => new Request("http://x.test/", etag ? { headers: { "if-none-match": etag } } : {});

test("an unchanged revision is a 304 without building; a new one builds once", async () => {
  clearAnswers();
  let builds = 0;
  const build = () => ({ n: ++builds });
  const first = await answerByRevision(asking(), "k", "r1", build);
  const etag = first.headers.get("etag")!;
  expect(first.status).toBe(200); expect(await first.json()).toEqual({ n: 1 });
  const again = await answerByRevision(asking(etag), "k", "r1", build);
  expect(again.status).toBe(304); expect(await again.text()).toBe("");
  const otherTab = await answerByRevision(asking(), "k", "r1", build);
  expect(await otherTab.json()).toEqual({ n: 1 });
  const changed = await answerByRevision(asking(etag), "k", "r2", build);
  expect(changed.status).toBe(200); expect(await changed.json()).toEqual({ n: 2 });
  expect(builds).toBe(2);
});

test("a polled answer is shared by every tab for its time, 304 for a page holding it, and dropped on a write", async () => {
  clearAnswers();
  const now = 1_000_000;
  expect(keptAnswer(asking(), "/p", 1500, now)).toBeNull();
  const built = await keepAnswer(asking(), "/p", Response.json({ a: 1 }));
  const etag = built.headers.get("etag")!;
  expect(built.status).toBe(200);
  expect((await keptAnswer(asking(), "/p", 1500)!.json())).toEqual({ a: 1 });
  expect(keptAnswer(asking(etag), "/p", 1500)!.status).toBe(304);
  expect(keptAnswer(asking(), "/p", 1500, Date.now() + 2000)).toBeNull();
  // Built again with the same body: still a 304 for the page that holds it.
  expect((await keepAnswer(asking(etag), "/p", Response.json({ a: 1 }))).status).toBe(304);
  clearAnswers();
  expect(keptAnswer(asking(etag), "/p", 1500)).toBeNull();
  // Errors are not kept.
  const failed = await keepAnswer(asking(), "/q", Response.json({ error: "x" }, { status: 500 }));
  expect(failed.status).toBe(500); expect(keptAnswer(asking(), "/q", 1500)).toBeNull();
});

test("a checkout's HEAD is read from its git files: plain repo, worktree file, packed ref", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "head-"));
  try {
    const sha = "a".repeat(40), other = "b".repeat(40);
    const main = path.join(dir, "main"), git = path.join(main, ".git");
    mkdirSync(path.join(git, "refs", "heads"), { recursive: true });
    writeFileSync(path.join(git, "HEAD"), "ref: refs/heads/main\n");
    writeFileSync(path.join(git, "refs", "heads", "main"), sha + "\n");
    expect(headFromFiles(main)).toBe(sha);
    const wt = path.join(git, "worktrees", "co"), co = path.join(dir, "co");
    mkdirSync(wt, { recursive: true }); mkdirSync(co);
    writeFileSync(path.join(co, ".git"), "gitdir: " + wt + "\n");
    writeFileSync(path.join(wt, "HEAD"), "ref: refs/heads/chat\n");
    writeFileSync(path.join(wt, "commondir"), "../..\n");
    writeFileSync(path.join(git, "packed-refs"), "# pack-refs\n" + other + " refs/heads/chat\n");
    expect(headFromFiles(co)).toBe(other);
    writeFileSync(path.join(wt, "HEAD"), sha + "\n");
    expect(headFromFiles(co)).toBe(sha);
    expect(headFromFiles(path.join(dir, "missing"))).toBeNull();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a signature answer is built again only when its stamps change or it is too old, and a same body stays 304", async () => {
  clearAnswers();
  let builds = 0, body = "a";
  const build = () => { builds++; return { body }; };
  const first = await answerBySignature(asking(), "s", "sig1", 60_000, build);
  const etag = first.headers.get("etag")!;
  expect((await answerBySignature(asking(etag), "s", "sig1", 60_000, build)).status).toBe(304);
  expect(builds).toBe(1);
  // New stamps, same body: built again, still 304 for the page.
  expect((await answerBySignature(asking(etag), "s", "sig2", 60_000, build)).status).toBe(304);
  expect(builds).toBe(2);
  // Too old: built again whatever the stamps, and a changed body reaches the page.
  body = "b";
  const late = await answerBySignature(asking(etag), "s", "sig2", 0, build);
  expect(late.status).toBe(200); expect(await late.json()).toEqual({ body: "b" }); expect(builds).toBe(3);
  // A board write clears it.
  clearAnswers();
  await answerBySignature(asking(), "s", "sig2", 60_000, build);
  expect(builds).toBe(4);
});
