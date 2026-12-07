import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { mergeAgentBranch } from "./agent-merge.ts";
import { markOutsideSeen, outsideCommits, outsideCommitsSection, recordOwnCommits } from "./outside-commits.ts";

// Owner 7 Dec: each turn opens with the commits others made on the project's main branch since the agent's last turn;
// the agent's own merged commits never appear there, and the list is capped. A chat with no pointer yet looks back to
// its last turn by date (never "the latest 10"); a chat with no turns starts from the current head with nothing shown.
const git = (cwd: string, ...args: string[]) => execFileSync("git", ["-c", "core.autocrlf=false", ...args], { cwd, encoding: "utf8" }).trim();
const commitAs = (repo: string, who: string, file: string, subject: string, date?: string) => {
  writeFileSync(path.join(repo, file), subject + "\n");
  git(repo, "add", file);
  const env = date ? { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : process.env;
  execFileSync("git", ["-c", "core.autocrlf=false", "-c", "user.name=" + who, "-c", "user.email=" + who + "@t", "commit", "--quiet", "-m", subject], { cwd: repo, env });
};

test("first look: nothing for a new chat, since the last turn for an old one; then only others' new commits, capped at 30", async () => {
  const base = mkdtempSync(path.join(tmpdir(), "outside-commits-"));
  const repo = path.join(base, "repo"), checkout = path.join(base, "checkout"), chat = path.join(base, "chat"), old = path.join(base, "old");
  try {
    mkdirSync(repo); mkdirSync(chat); mkdirSync(old);
    git(repo, "init", "--quiet", "--initial-branch=master");
    git(repo, "config", "user.name", "t"); git(repo, "config", "user.email", "t@t");
    for (let i = 1; i <= 15; i++) commitAs(repo, "Alice", "a" + i + ".txt", "Alice change " + i, "2026-12-01T10:" + String(i).padStart(2, "0") + ":00Z");

    // A chat with no turns: starts from the head, nothing to show.
    const fresh = await outsideCommits(chat, repo);
    assert.ok(fresh);
    assert.equal(fresh.commits.length, 0);
    assert.equal(outsideCommitsSection(fresh), "");

    // A chat whose last turn ended at 10:12: the commits after it, nothing older, without what the agent's checkout holds.
    git(repo, "branch", "agent-old", "HEAD~1"); // pretend the agent's checkout holds Alice change 14
    const since = await outsideCommits(old, repo, undefined, { since: "2026-12-01T10:12:30Z", exclude: ["agent-old"] });
    assert.deepEqual(since!.commits.map(c => c.subject), ["Alice change 15"]);
    assert.equal(since!.since, "2026-12-01T10:12:30Z");
    const all = await outsideCommits(old, repo, undefined, { since: "2026-12-01T10:12:30Z" });
    assert.deepEqual(all!.commits.map(c => c.subject), ["Alice change 15", "Alice change 14", "Alice change 13"]);
    assert.match(outsideCommitsSection(all), /^## Commits by others since your last turn\n- [0-9a-f]{7} Alice 2026-12-01 10:15 Alice change 15 — a15.txt\n/);

    markOutsideSeen(chat, fresh.head);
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

    // A seen hash that no longer exists (history rewritten): no dump of old commits; nothing without a last turn.
    markOutsideSeen(chat, "0".repeat(40));
    assert.equal((await outsideCommits(chat, repo))!.commits.length, 0);
  } finally {
    try { git(repo, "worktree", "remove", "--force", checkout); } catch {}
    rmSync(base, { recursive: true, force: true });
  }
});
