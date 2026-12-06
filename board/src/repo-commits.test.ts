import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { repoCommits } from "./repos-tab.ts";

test("the Repo tab pages through the whole history, 50 commits at a time", async () => {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), "apetown-commits-")));
  try {
    const git = (...args: string[]) => spawnSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@localhost", ...args], { encoding: "utf8" });
    git("init", "-q");
    for (let i = 1; i <= 120; i++) git("commit", "-q", "--allow-empty", "-m", "Commit " + i);
    const first = await repoCommits(dir);
    expect(first.commits.length).toBe(50);
    expect(first.commits[0]!.subject).toBe("Commit 120");
    expect(first.more).toBe(true);
    const second = await repoCommits(dir, 50);
    expect(second.commits[0]!.subject).toBe("Commit 70");
    const last = await repoCommits(dir, 100);
    expect(last.commits.length).toBe(20);
    expect(last.commits.at(-1)!.subject).toBe("Commit 1");
    expect(last.more).toBe(false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}, 60_000);
