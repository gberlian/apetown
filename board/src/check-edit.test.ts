import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createDeliveryProject } from "./delivery-projects.ts";
import { createNewProject } from "./new-project.ts";
import { handleDeliveryProjects } from "./delivery-project-routes.ts";
import { addBoardTask, boardTask, saveBoardTask } from "./board-tasks.ts";

// A card's check (owner 6 Dec): Edit saves the owner's script and runs it at once; Regenerate drops the old script and
// starts the drafter, which writes a new one from the card's text.
test("Edit saves and reruns a card's check; Regenerate clears it and starts a new draft", async () => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "check-edit-")));
  try {
    const ray = "demo";
    await createNewProject(root, { name: ray, mission: "Publish a club guide", provider: "codex" }, {
      testConnection: async () => ({ ok: true, model: "test", detail: "" }),
    });
    const id = randomUUID();
    createDeliveryProject(root, ray, { id, title: "Club guide", expectations: "Write the guide" });
    const task = addBoardTask(root, ray, id, { id: randomUUID(), text: "The guide names the opening time" });
    saveBoardTask(root, ray, { ...task, script: "console.log('PASS: old'); process.exit(0)", verdict: { at: new Date().toISOString(), exit: 0, output: "PASS: old" } });
    const post = (body: unknown) => handleDeliveryProjects(new Request("http://localhost/api/rays/demo/projects/" + id + "/tasks/" + task.id, {
      method: "POST", body: JSON.stringify(body),
    }), root, [ray], true);

    const edited = await (await post({ script: "console.log('FAIL: no opening time'); process.exit(1)" })).json();
    expect(edited.script).toContain("no opening time");
    expect(edited.verdict.exit).toBe(1);
    expect(edited.verdict.output).toContain("FAIL: no opening time");
    expect(boardTask(root, ray, id, task.id).verdict?.exit).toBe(1);

    expect((await post({ script: "   " })).status).toBe(400);

    // No AI account: the drafter ends at once with a plain error instead of calling a model from the test.
    rmSync(path.join(root, ray, ".board", "harness.json"), { force: true });
    const regenerated = await post({ regenerate: true });
    expect(regenerated.status).toBe(202);
    const body = await regenerated.json();
    expect(body.checking).toBe(true);
    expect(body.verdict).toBeUndefined();
    expect(body.script).toBeUndefined();
    await new Promise(r => setTimeout(r, 300));
    expect(boardTask(root, ray, id, task.id).error).toContain("Connect an AI account");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
