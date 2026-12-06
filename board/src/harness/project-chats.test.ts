import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { handleProjectChats } from "../project-chat-routes.ts";
import { checkoutPath, createProjectChat, listProjectChats, projectChatView } from "./project-chats.ts";
import { projectChatTools } from "./project-chat-agent.tsx";
import { projectChatPrompt } from "./project-chat-prompt.ts";

test("parallel chats branch from the same commit, retain their own edits, and stay in their workspace", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "apetown-parallel-chats-"));
  const workspace = path.join(root, "museum");
  const git = (dir: string, ...args: string[]) => execFileSync("git", args, { cwd: dir, stdio: "pipe" }).toString().trim();
  try {
    mkdirSync(path.join(workspace, ".board"), { recursive: true });
    writeFileSync(path.join(workspace, ".board", "harness.json"), JSON.stringify({ provider: "codex", auth: "oauth" }));
    writeFileSync(path.join(workspace, "GOALS.md"), "# Museum\n\n## 1. Open the museum\n- **Plan:**\n  - [ ] Draft a welcome sign\n    acceptance: Include hours.\n");
    writeFileSync(path.join(workspace, "sign.txt"), "Original sign");
    git(workspace, "init", "-q");
    git(workspace, "config", "user.name", "Chat Test");
    git(workspace, "config", "user.email", "test@localhost");
    git(workspace, "add", ".");
    git(workspace, "commit", "-qm", "Start workspace");
    const [first, second] = await Promise.all([
      createProjectChat(root, "museum", { title: "Welcome", result: "1", index: 0 }),
      createProjectChat(root, "museum", { title: "Hours" }),
    ]);
    expect(first.card?.acceptance).toBe("Include hours.");
    expect(first.base).toBe(second.base);
    expect(first.branch).not.toBe(second.branch);
    for (const chat of [first, second]) {
      const checkout = checkoutPath(root, "museum", chat.id);
      writeFileSync(path.join(checkout, "sign.txt"), chat.title);
      git(checkout, "commit", "-qam", chat.title);
    }
    const views = await Promise.all([first, second].map(chat => projectChatView(root, "museum", chat.id)));
    expect(views.map(view => readFileSync(path.join(view.checkout, "sign.txt"), "utf8"))).toEqual(["Welcome", "Hours"]);
    expect(views[0]!.head).not.toBe(views[1]!.head);
    expect(readFileSync(path.join(workspace, "sign.txt"), "utf8")).toBe("Original sign");
    expect(git(workspace, "status", "--short")).toBe("");
    expect(listProjectChats(root, "other")).toEqual([]);

    const detail = (ray: string) => new Request("http://localhost/api/rays/" + ray + "/chats/" + first.id);
    expect((await handleProjectChats(detail("other"), root, ["museum", "other"], false)).status).toBe(404);
    const untrusted = new Request(detail("museum"), { method: "POST", body: "{}" });
    expect((await handleProjectChats(untrusted, root, ["museum"], false)).status).toBe(403);

    const checkout = checkoutPath(root, "museum", first.id);
    const execute = projectChatTools(root, "museum", checkout);
    const { toolList } = projectChatPrompt("museum", first, checkout, { provider: "codex", auth: "oauth", model: "test" }, root);
    expect(toolList.map(tool => tool.name)).toContain("card_add");
    const add = await execute({ id: "add", name: "card_add", args: { result: 1, text: "Plan the audio guide", duration: "30m" } });
    expect(add.isError).toBeUndefined();
    const shared = await execute({ id: "list", name: "card_list", args: {} });
    expect(shared.content).toContain("Plan the audio guide");
    // Owner 6 Dec: bash covers files; read_file and write_file are gone from chats.
    expect((await execute({ id: "old", name: "read_file", args: { path: "GOALS.md" } })).isError).toBe(true);
    const file = await execute({ id: "read", name: "run", args: { command: "cat GOALS.md" } });
    expect(file.content).toContain("Museum");
    expect(file.content).not.toContain("Plan the audio guide");
    const privateWrite = await execute({ id: "write", name: "run", args: { command: "printf 'Audio guide draft' > notes.md" } });
    expect(privateWrite.isError).toBeUndefined();
    expect(readFileSync(path.join(checkout, "notes.md"), "utf8")).toBe("Audio guide draft");
    expect(() => readFileSync(path.join(workspace, "notes.md"))).toThrow();
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
