import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createDeliveryProject, deliveryContext, deliveryProjectFolder, listArtifacts, openArtifact, publishArtifact, readDeliveryPreviews } from "./delivery-projects.ts";
import { createNewProject } from "./new-project.ts";
import { checkoutPath, createProjectChat, projectChatContext, readChatMemory, resetDeliveryChat, setProjectChatHarness, writeChatMemory } from "./harness/project-chats.ts";
import { handleDeliveryProjects } from "./delivery-project-routes.ts";
import { applyEdit } from "./projects-api.ts";
import { parseRpm } from "./rpm.ts";
import { addBoardTask } from "./board-tasks.ts";
import { prepareBoardTask } from "./board-validator.ts";
import { collectAgentEvents } from "./agent-watch.ts";

test("manual projects keep their expectations and delivered snapshots when the project chat resets", async () => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "apetown-deliveries-")));
  try {
    const ray = "demo";
    await createNewProject(root, { name: ray, mission: "Publish a club guide", provider: "codex" }, {
      testConnection: async () => ({ ok: true, model: "test", detail: "" }),
    });
    const id = randomUUID();
    const brief = { id, title: "Club guide", expectations: " Write the guide \n\n Show that the links work " };
    const project = createDeliveryProject(root, ray, brief);
    expect(project.expectations).toEqual(["Write the guide", "Show that the links work"]);
    expect(createDeliveryProject(root, ray, brief)).toEqual(project);
    expect(() => createDeliveryProject(root, ray, { ...brief, title: "Different" })).toThrow("already exists");

    const chat = await createProjectChat(root, ray, {}, project);
    const checkout = checkoutPath(root, ray, chat.id);
    writeFileSync(path.join(checkout, "guide.md"), "# Club guide\n");
    const file = publishArtifact(root, ray, id, checkout, { title: "Guide", expectation: 1, kind: "file", value: "guide.md" });
    publishArtifact(root, ray, id, checkout, { title: "Link check", expectation: 2, kind: "note", value: "All links returned HTTP 200." });
    expect(() => publishArtifact(root, ray, id, checkout, { title: "Wrong", expectation: 3, kind: "file", value: "guide.md" })).toThrow("expectation");
    expect(() => publishArtifact(root, ray, id, checkout, { title: "Other file", expectation: 1, kind: "file", value: "../chat.json" })).toThrow("inside");
    writeFileSync(path.join(checkout, "guide.md"), "next draft");
    expect(await openArtifact(root, ray, id, file.id).text()).toBe("# Club guide\n");

    const turn = { id: randomUUID(), at: new Date().toISOString(), text: "A previous message", answer: "The reply" };
    const turnDir = path.join(checkout, "..", "turns");
    writeFileSync(path.join(turnDir, turn.id + ".json"), JSON.stringify(turn));
    expect((await projectChatContext(root, ray, id)).history).toHaveLength(2);
    resetDeliveryChat(root, ray, id);
    const context = await projectChatContext(root, ray, id);
    expect(context.history).toEqual([]);
    expect(context.system).toContain(deliveryContext(root, ray, id));
    expect(context.raw.system).toBe(context.system);
    expect(context.raw.tools.find(tool => tool.name === "task_info")?.parameters.required).toContain("project");
    expect(context.system).toContain("Link check");
    expect(context.toolList.map(tool => tool.name)).toContain("publish_artifact");
    expect(context.toolList.map(tool => tool.name)).not.toContain("plan_task");
    expect(listArtifacts(root, ray, id)).toHaveLength(2);
    expect(readFileSync(path.join(checkout, "guide.md"), "utf8")).toBe("next draft");

    const update = await handleDeliveryProjects(new Request("http://localhost/api/rays/demo/projects/" + id + "/edit", {
      method: "POST", body: JSON.stringify({
        title:"A better club guide", expectations:"Orient new members", purpose:"Make their first visit easier.", previewSource:"file:" + file.id,
      }),
    }), root, [ray], true);
    expect(update.status).toBe(200);
    expect(await update.json()).toMatchObject({ id, title:"A better club guide", purpose:"Make their first visit easier.", previewSource:"file:" + file.id });
    expect(listArtifacts(root, ray, id)).toHaveLength(2);
    expect((await projectChatContext(root, ray, id)).system).toContain("Orient new members");

    const task = addBoardTask(root, ray, id, { id:randomUUID(), text:"Include the club opening time" });
    await prepareBoardTask(root, ray, id, task.id, async () => ({
      reason:"Check the opening time", script:'console.log("FAIL: opening time is missing"); process.exit(1);',
    }));
    const liveContext = await projectChatContext(root, ray, chat.id);
    expect(liveContext.system).toContain("Failing " + task.id + " Include the club opening time");
    expect(liveContext.toolList.map(tool => tool.name)).toContain("task_check");
    const event = collectAgentEvents(root, ray, chat).pending[0];
    expect(event).toMatchObject({ source:"task", project:id });
    expect(event?.text).toContain("opening time is missing");
    expect(collectAgentEvents(root, ray, chat).pending).toHaveLength(1);

    writeFileSync(path.join(deliveryProjectFolder(root, ray, id), "preview.json"), JSON.stringify({ port:47758, microphone:true }));
    expect(readDeliveryPreviews(path.join(root, ray))).toEqual([]);
    const listed = await handleDeliveryProjects(new Request("http://localhost/api/rays/demo/projects"), root, [ray], true);
    expect((await listed.json()).projects[0]).toMatchObject({ previewPort:47758, previewMicrophone:true });
    await handleDeliveryProjects(new Request("http://localhost/api/rays/demo/projects/" + id + "/edit", {
      method:"POST", body:JSON.stringify({ previewSource:"live" }),
    }), root, [ray], true);
    expect((await projectChatContext(root, ray, id)).system).toContain("Current preview: Live service on port 47758");

    expect(setProjectChatHarness(root, ray, id, true)).toEqual({ harness:"lean" });
    writeChatMemory(root, ray, id, "The guide uses the main entrance.");
    const lean = await projectChatContext(root, ray, id);
    expect(lean.toolList.map(tool => tool.name)).toContain("checkpoint");
    expect(lean.toolList.map(tool => tool.name)).not.toContain("read_file");
    expect(lean.raw.messages[0]?.content).toContain("The guide uses the main entrance.");
    expect(lean.raw.tools.find(tool => tool.name === "run")?.parameters.properties?.timeout_ms?.type).toBe("number");
    expect(lean.raw.tools.some(tool => tool.name === "task_check")).toBe(true);
    resetDeliveryChat(root, ray, id);
    expect(readChatMemory(root, ray, id)).toBe("");
    expect(setProjectChatHarness(root, ray, id, false)).toEqual({ harness:"standard" });

    const response = await handleDeliveryProjects(new Request("http://localhost/api/rays/demo/projects", {
      method: "POST", body: JSON.stringify({ ...brief, id: randomUUID() }),
    }), root, [ray], false);
    expect(response.status).toBe(403);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("workspace and older project briefs edit only their own fields", () => {
  const raw = "# Workspace\n\n**Ultimate Vision:** Original\n**Ultimate Purpose:** Original purpose\n\n## 1. Project\n\n- **Result:** Original goal\n- **Purpose:** Original project purpose\n- **Plan:**\n  - [ ] A card\n";
  const workspace = applyEdit(raw, { op:"workspace-brief", title:"Renamed workspace", vision:"New vision", purpose:"New purpose" });
  const project = applyEdit(workspace, { op:"project-brief", id:"1", title:"Renamed project", expectations:"New objective", purpose:"New project purpose" });
  const parsed = parseRpm(project, "demo");
  expect(parsed).toMatchObject({ name:"Renamed workspace", vision:"New vision", purpose:"New purpose" });
  expect(parsed.results[0]).toMatchObject({ id:"1", title:"Renamed project", result:"New objective", purpose:"New project purpose", steps:[{ text:"A card" }] });
});
