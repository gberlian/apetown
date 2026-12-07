import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { mergeAgentBranch } from "./agent-merge.ts";
import { markOutsideSeen, outsideCommits, outsideCommitsSection, recordOwnCommits } from "./outside-commits.ts";

// Owner 7 Dec: each turn opens with the commits others made on the project's main branch since the agent's last turn;
// the agent's own merged commits never appear there, and the list is capped.
const git = (cwd: string, ...args: string[]) => execFileSync("git", ["-c", "core.autocrlf=false", ...args], { cwd, encoding: "utf8" }).trim();
const commitAs = (repo: string, who: string, file: string, subject: string) => {
  writeFileSync(path.join(repo, file), subject + "\n");
  git(repo, "add", file);
  git(repo, "-c", "user.name=" + who, "-c", "user.email=" + who + "@t", "commit", "--quiet", "-m", subject);
};

test("first look shows the last 10; then only others' new commits, own merged commits left out, capped at 30", async () => {
  const base = mkdtempSync(path.join(tmpdir(), "outside-commits-"));
  const repo = path.join(base, "repo"), checkout = path.join(base, "checkout"), chat = path.join(base, "chat");
  try {
    mkdirSync(repo); mkdirSync(chat);
    git(repo, "init", "--quiet", "--initial-branch=master");
    git(repo, "config", "user.name", "t"); git(repo, "config", "user.email", "t@t");
    for (let i = 1; i <= 15; i++) commitAs(repo, "Alice", "a" + i + ".txt", "Alice change " + i);

    const first = await outsideCommits(chat, repo);
    assert.ok(first);
    assert.equal(first.first, true);
    assert.equal(first.commits.length, 10);
    assert.equal(first.commits[0]!.subject, "Alice change 15");
    assert.deepEqual(first.commits[0]!.files, ["a15.txt"]);
    assert.match(outsideCommitsSection(first), /^## Commits by others since your last turn \(first look: the latest 10 on main\)\n- [0-9a-f]{7} Alice \d{4}-\d\d-\d\d \d\d:\d\d Alice change 15 — a15.txt\n/);
    assert.match(outsideCommitsSection(first), /and 5 more/);
    markOutsideSeen(chat, first.head);
    assert.equal(outsideCommitsSection(await outsideCommits(chat, repo)), "", "nothing new: no section");

    // The agent commits on its branch and the board merges it; Bob commits on main afterwards.
    git(repo, "worktree", "add", "--quiet", "-b", "apetown-chat/x", checkout);
    git(checkout, "config", "user.name", "agent"); git(checkout, "config", "user.email", "agent@t");
    writeFileSync(path.join(checkout, "agent.txt"), "agent work\n");
    const merged = await mergeAgentBranch({ repo, checkout, summary: "Agent work", project: "x" });
    assert.equal(merged.status, "merged");
    await recordOwnCommits(chat, repo, merged.from!, merged.to!);
    commitAs(repo, "Bob", "bob.txt", "Bob adds login");
    const next = await outsideCommits(chat, repo);
    assert.equal(next!.first, false);
    assert.deepEqual(next!.commits.map(c => c.subject), ["Bob adds login"]);
    assert.match(outsideCommitsSection(next), /^## Commits by others since your last turn\n- \w+ Bob .* Bob adds login — bob.txt\n\n$/);
    markOutsideSeen(chat, next!.head);

    // 35 new commits: 30 listed, then "and 5 more".
    for (let i = 1; i <= 35; i++) commitAs(repo, "Carol", "c" + i + ".txt", "Carol change " + i);
    const many = await outsideCommits(chat, repo);
    assert.equal(many!.commits.length, 30);
    assert.equal(many!.more, 5);
    const section = outsideCommitsSection(many);
    assert.equal(section.split("\n").filter(l => l.startsWith("- ")).length, 31);
    assert.match(section, /- and 5 more\n/);

    // A seen hash that no longer exists (history rewritten) falls back to the first look.
    markOutsideSeen(chat, "0".repeat(40));
    assert.equal((await outsideCommits(chat, repo))!.first, true);
  } finally {
    try { git(repo, "worktree", "remove", checkout); } catch {}
    rmSync(base, { recursive: true, force: true });
  }
});
