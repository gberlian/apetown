// A project's outcome is its own page, .apetown/index.html in its repository (owner 6 Dec): it comes before the live
// site and the README; other dot folders stay closed.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { OUTCOME_PAGE, repositoryPreviews, selectProjectPreview } from "./delivery-projects.ts";

test("the outcome page comes first, then the live site, then README", () => {
  const repo = mkdtempSync(path.join(tmpdir(), "outcome-"));
  try {
    writeFileSync(path.join(repo, "README.md"), "# App\n");
    mkdirSync(path.join(repo, ".git"));
    writeFileSync(path.join(repo, ".git", "index.html"), "secret");
    const project = { id: "p", title: "App", expectations: [], createdAt: "" };
    let files = repositoryPreviews(repo);
    assert.deepEqual(files.map(f => f.name), ["README.md"]);
    assert.equal(selectProjectPreview(project, [], files, undefined, "https://app.example")?.key, "live");
    assert.equal(selectProjectPreview(project, [], files)?.key, "repo:README.md");

    mkdirSync(path.join(repo, ".apetown"));
    writeFileSync(path.join(repo, OUTCOME_PAGE), "<h1>App</h1>");
    files = repositoryPreviews(repo);
    assert.deepEqual(files.map(f => f.name), [OUTCOME_PAGE, "README.md"]);
    assert.equal(selectProjectPreview(project, [], files, undefined, "https://app.example")?.key, "repo:" + OUTCOME_PAGE);
    assert.equal(selectProjectPreview({ ...project, previewSource: "live" }, [], files, undefined, "https://app.example")?.key, "live");
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});
