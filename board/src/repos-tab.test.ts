import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { projectRepos } from "./repos-tab.ts";

const g = (dir: string, ...a: string[]) => spawnSync("git", ["-C", dir, ...a], { encoding: "utf8" });
test("Repos tab lists the project folder and its README repos with commits and uncommitted files", () => {
  const root = mkdtempSync(path.join(tmpdir(), "repos-tab-")), rays = path.join(root, "rays"), code = path.join(root, "code");
  const ray = path.join(rays, "alpha"), repo = path.join(code, "lib");
  for (const d of [ray, repo]) { mkdirSync(d, { recursive: true }); g(d, "init", "-q"); g(d, "config", "user.email", "t@t"); g(d, "config", "user.name", "t"); }
  writeFileSync(path.join(ray, "README.md"), `# alpha\n\n## Repos\n\n| Repo | What |\n|---|---|\n| \`${repo}\` | library |\n`);
  g(ray, "add", "README.md"); g(ray, "commit", "-qm", "first");
  writeFileSync(path.join(repo, "a.txt"), "1"); g(repo, "add", "a.txt"); g(repo, "commit", "-qm", "lib commit");
  writeFileSync(path.join(repo, "b.txt"), "dirty");
  const rows = projectRepos(rays, "alpha", code);
  expect(rows.map(r => r.name)).toEqual(["alpha", "lib"]);
  expect(rows[0].commits[0].subject).toBe("first");
  expect(rows[1].commits[0].subject).toBe("lib commit");
  expect(rows[1].dirty).toBe(1);
  expect(projectRepos(rays, "../x", code)).toEqual([]);
});
