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

test("a project without its own summary page gets the board's starter: title, result, requirements, live site, files", async () => {
  const { createDeliveryProject } = await import("./delivery-projects.ts");
  const { addBoardTask } = await import("./board-tasks.ts");
  const { handleDeliveryProjects } = await import("./delivery-project-routes.ts");
  const { createNewProject } = await import("./new-project.ts");
  const { randomUUID } = await import("node:crypto");
  const { realpathSync } = await import("node:fs");
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "outcome-")));
  try {
    const ray = "starter";
    await createNewProject(root, { name: ray, mission: "Build a page", provider: "codex" }, { testConnection: async () => ({ ok: true, model: "test", detail: "" }) });
    const project = createDeliveryProject(root, ray, { id: randomUUID(), title: "Clock page", expectations: "Shows the time" });
    addBoardTask(root, ray, project.id, { id: randomUUID(), text: "Digits are large" });
    const list = await (await handleDeliveryProjects(new Request("http://127.0.0.1/api/rays/" + ray + "/projects"), root, [ray], false))!.json();
    const row = list.projects.find((p: { id: string }) => p.id === project.id);
    assert.equal(row.previews[0].name, OUTCOME_PAGE);
    assert.equal(row.previewKey, "repo:" + OUTCOME_PAGE);
    const page = (await handleDeliveryProjects(new Request("http://127.0.0.1/api/rays/" + ray + "/projects/" + project.id + "/preview/.apetown/index.html"), root, [ray], false))!;
    assert.equal(page.status, 200);
    assert.ok(page.headers.get("content-security-policy")!.includes("connect-src 'self' https://registry.npmjs.org https://api.github.com;"));
    const html = await page.text();
    for (const text of ["<h1>Clock page</h1>", "Shows the time", "No check yet", "requirements.cards"]) assert.ok(html.includes(text), text);
    // Owner 8 Dec: no written status; the requirements are drawn by the script from the live status.
    assert.ok(!html.includes("Digits are large"));
    // Its one script reads the project's live status from the board on load.
    assert.ok(html.includes('fetch("/api/rays/' + ray + '/projects/' + project.id + '/status"'));
  } finally { rmSync(root, { recursive: true, force: true }); }
});
