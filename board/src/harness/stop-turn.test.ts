// Owner 7 Dec: a runaway turn could only be stopped by killing its process. Stop ends the turn cleanly: the turn aborts,
// is recorded as stopped by the owner with what ran, and the chat takes the next message; a turn that does not answer
// has its whole process tree killed.
import { expect, test } from "bun:test";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createProjectChat, listProjectChats, prepareProjectCheckout, resumeInterruptedTurns, runningTurns, runProjectChatTurn, stopAllTurns, stopProjectChatTurn } from "./project-chats.ts";
import { killProcessTree, spawnAsync } from "./tasks.ts";

function workspace() {
  const root = mkdtempSync(path.join(tmpdir(), "apetown-stop-"));
  const dir = path.join(root, "museum");
  mkdirSync(path.join(dir, ".board", "harness"), { recursive: true });
  writeFileSync(path.join(dir, ".board", "harness.json"), JSON.stringify({ provider: "claude", auth: "relay", model: "claude-sonnet-5-5" }));
  writeFileSync(path.join(dir, "GOALS.md"), "# Museum\n");
  for (const args of [["init", "-q"], ["config", "user.name", "T"], ["config", "user.email", "t@localhost"], ["add", "."], ["commit", "-qm", "start"]])
    execFileSync("git", args, { cwd: dir, stdio: "pipe" });
  return { root, dir, turns: (id: string) => path.join(dir, ".board", "harness", "chats", id, "turns") };
}
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch (error) { return (error as NodeJS.ErrnoException).code === "EPERM"; } };
const watch = { role: "", system: "", projects: [], documents: [], skills: [], board: false, react: false };

test("Stop aborts a running turn, records it as stopped by the owner with what ran, and frees the chat", async () => {
  const { root, turns } = workspace();
  try {
    const chat = await createProjectChat(root, "museum", { title: "Sign", watch });
    const turnId = crypto.randomUUID();
    writeFileSync(path.join(turns(chat.id), turnId + ".json"), JSON.stringify({ id: turnId, at: new Date().toISOString(), text: "Paint the sign\nin red", pid: process.pid }));
    let aborted = false;
    const running = runProjectChatTurn(root, "museum", chat.id, turnId, async ({ record, stop }) => {
      record({ kind: "start", id: "t1", step: 0, name: "run", title: "Run the long build", input: {} });
      // A model call or command that would run for an hour unless the signal ends it.
      await new Promise<void>((_, reject) => stop.addEventListener("abort", () => { aborted = true; reject(stop.reason); }));
      return "never";
    });
    expect(runningTurns(root, "museum").map(t => t.chat)).toEqual([chat.id]);
    const result = await stopProjectChatTurn(root, "museum", chat.id, { poll: 50 });
    await running;
    expect(aborted).toBe(true);
    expect(result).toMatchObject({ stopped: true, killed: false });
    const turn = JSON.parse(readFileSync(path.join(turns(chat.id), turnId + ".json"), "utf8"));
    expect(turn.error).toStartWith("Stopped by the owner after 1 step.");
    expect(turn.stopped).toMatchObject({ by: "owner", ran: ["Run the long build"] });
    expect(turn.answer).toBeUndefined();
    expect(JSON.parse(readFileSync(path.join(turns(chat.id), turnId + ".stop.json"), "utf8")).ack).toBeString();
    // The chat is free for the next message, wait-idle sees nothing running, and a restart does not resume it.
    expect(runningTurns(root, "museum")).toEqual([]);
    expect(listProjectChats(root, "museum")[0]).toMatchObject({ busy: false, running: false });
    expect(resumeInterruptedTurns(root, "museum", { queue: () => { throw Error("resumed a stopped turn"); } })).toEqual([]);
    // The context file carries the stopped turn for the next one.
    expect(readFileSync(path.join(turns(chat.id), "..", "context.md"), "utf8")).toContain("Stopped by the owner");
    // Nothing left to stop.
    expect(await stopProjectChatTurn(root, "museum", chat.id)).toMatchObject({ stopped: false });
    expect(await stopAllTurns(root, "museum")).toEqual([]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("a stopped turn still merges what it committed into the project's main branch", async () => {
  const { root, dir, turns } = workspace();
  const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, stdio: "pipe" }).toString().trim();
  try {
    const site = path.join(root, "site");
    mkdirSync(site);
    writeFileSync(path.join(site, "index.html"), "old");
    for (const args of [["init", "-q"], ["config", "user.name", "T"], ["config", "user.email", "t@localhost"], ["add", "."], ["commit", "-qm", "start"]]) git(site, ...args);
    writeFileSync(path.join(dir, ".board", "project-repos.json"), JSON.stringify({ "5": site }));
    const made = await createProjectChat(root, "museum", { title: "Site" });
    const chat = { ...made, projectId: "5" };
    writeFileSync(path.join(turns(made.id), "..", "chat.json"), JSON.stringify(chat));
    const checkout = await prepareProjectCheckout(root, "museum", chat, "5");
    const turnId = crypto.randomUUID();
    writeFileSync(path.join(turns(made.id), turnId + ".json"), JSON.stringify({ id: turnId, at: new Date().toISOString(), text: "Rework the page", pid: process.pid }));
    const running = runProjectChatTurn(root, "museum", made.id, turnId, async ({ record, stop }) => {
      record({ kind: "start", id: "t1", step: 0, name: "write_file", title: "Write the page", input: {} });
      writeFileSync(path.join(checkout, "index.html"), "new");
      git(checkout, "commit", "-qam", "New page");
      await new Promise<void>((_, reject) => stop.addEventListener("abort", () => reject(stop.reason)));
      return "never";
    });
    await Bun.sleep(200);
    const result = await stopProjectChatTurn(root, "museum", made.id, { poll: 50 });
    await running;
    expect(result).toMatchObject({ stopped: true });
    expect(git(site, "log", "-1", "--format=%s")).toBe("New page");
    expect(readFileSync(path.join(site, "index.html"), "utf8")).toBe("new");
    const events = readFileSync(path.join(turns(made.id), turnId + ".jsonl"), "utf8");
    expect(events).toContain("\"name\":\"merge\"");
    const turn = JSON.parse(readFileSync(path.join(turns(made.id), turnId + ".json"), "utf8"));
    expect(turn.stopped.ran).toEqual(["Write the page"]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("a turn whose process does not answer the stop is killed with everything it started, and recorded by the board", async () => {
  const { root, dir, turns } = workspace();
  const pidFile = path.join(dir, "grandchild.pid");
  // A stuck turn process that started a long command of its own and never reads the stop request.
  const script = `const c = require("node:child_process").spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
require("node:fs").writeFileSync(${JSON.stringify(pidFile)}, String(c.pid)); setInterval(() => {}, 1000);`;
  const stuck = spawn(process.execPath, ["-e", script], { stdio: "ignore", windowsHide: true });
  try {
    for (let i = 0; i < 100 && !existsSync(pidFile); i++) await Bun.sleep(50);
    const grandchild = Number(readFileSync(pidFile, "utf8"));
    expect(alive(grandchild)).toBe(true);
    const chat = await createProjectChat(root, "museum", { title: "Stuck", watch });
    const turnId = crypto.randomUUID();
    writeFileSync(path.join(turns(chat.id), turnId + ".json"), JSON.stringify({ id: turnId, at: new Date().toISOString(), text: "Loop forever", pid: stuck.pid }));
    writeFileSync(path.join(turns(chat.id), turnId + ".jsonl"), JSON.stringify({ kind: "start", id: "a", name: "run", title: "Watch the logs", input: {} }) + "\n");
    const [result] = await stopAllTurns(root, "museum", { graceMs: 300, poll: 50 });
    expect(result).toMatchObject({ chat: chat.id, stopped: true, killed: true });
    for (let i = 0; i < 40 && (alive(stuck.pid!) || alive(grandchild)); i++) await Bun.sleep(50);
    expect(alive(stuck.pid!)).toBe(false);
    expect(alive(grandchild)).toBe(false);
    const turn = JSON.parse(readFileSync(path.join(turns(chat.id), turnId + ".json"), "utf8"));
    expect(turn.error).toStartWith("Stopped by the owner after 1 step.");
    expect(turn.stopped).toMatchObject({ by: "owner", ran: ["Watch the logs"], killed: true });
    expect(runningTurns(root, "museum")).toEqual([]);
  } finally {
    await killProcessTree(stuck.pid!);
    rmSync(root, { recursive: true, force: true });
  }
});

test("an aborted command ends with the programs it started", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "apetown-stop-cmd-"));
  const pidFile = path.join(dir, "pid");
  try {
    const stop = new AbortController();
    const script = `const c = require("node:child_process").spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
require("node:fs").writeFileSync(${JSON.stringify(pidFile)}, String(c.pid)); setInterval(() => {}, 1000);`;
    const running = spawnAsync(process.execPath, ["-e", script], { timeout: 60_000, signal: stop.signal });
    for (let i = 0; i < 100 && !existsSync(pidFile); i++) await Bun.sleep(50);
    const grandchild = Number(readFileSync(pidFile, "utf8"));
    stop.abort();
    const result = await running;
    expect(result.error?.message).toEndWith("cancelled");
    for (let i = 0; i < 40 && alive(grandchild); i++) await Bun.sleep(50);
    expect(alive(grandchild)).toBe(false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
