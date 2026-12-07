// Owner 7 Dec: "when i answered decision it didnt trigger a message". A decision asked from a project chat remembers the
// chat; the owner's answer becomes that chat's next owner message, at once or after the running turn.
import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { askDecision } from "./board-tools.ts";
import { createProjectChat, runProjectChatTurn } from "./project-chats.ts";
import { readDecision, wakeAskingChat } from "../decisions.ts";
import { answerMessage } from "../chat-decisions.ts";

function workspace() {
  const root = mkdtempSync(path.join(tmpdir(), "apetown-wake-"));
  const dir = path.join(root, "museum");
  mkdirSync(path.join(dir, ".board", "harness"), { recursive: true });
  writeFileSync(path.join(dir, ".board", "harness.json"), JSON.stringify({ provider: "claude", auth: "relay", model: "claude-sonnet-5-5" }));
  writeFileSync(path.join(dir, "GOALS.md"), "# Museum\n");
  for (const args of [["init", "-q"], ["config", "user.name", "T"], ["config", "user.email", "t@localhost"], ["add", "."], ["commit", "-qm", "start"]])
    execFileSync("git", args, { cwd: dir, stdio: "pipe" });
  return { root, dir };
}
const opts = JSON.stringify([{ key: "go", label: "Commit, push and publish" }, { key: "wait", label: "Not yet" }]);

test("answering a decision asked in a chat starts a turn there with the owner's answer", async () => {
  const { root, dir } = workspace();
  try {
    const chat = await createProjectChat(root, "museum", { title: "Release" });
    const id = /\b(d-\S+?)[ )]/.exec(askDecision(dir, { title: "Publish 1.2.3?", question: "Ship it?", options: opts }, undefined, chat.id))![1]!;
    expect(readDecision(dir, id).chat).toBe(chat.id);
    const started: { text: string }[] = [];
    const start = (_r: string, _w: string, c: string, input: { id?: unknown; text?: unknown }) => { expect(c).toBe(chat.id); started.push({ text: String(input.text) }); return { id: String(input.id) }; };
    expect(await wakeAskingChat(root, "museum", id, { key: "go", note: "after tests", at: new Date().toISOString() }, start)).toBe("started");
    expect(started).toEqual([{ text: "The owner answered your decision 'Publish 1.2.3?': Commit, push and publish, after tests" }]);
    // A decision asked outside a chat starts nothing.
    const plain = /\b(d-\S+?)[ )]/.exec(askDecision(dir, { title: "Other", question: "?", options: opts }))![1]!;
    expect(await wakeAskingChat(root, "museum", plain, { key: "wait", note: "", at: new Date().toISOString() }, start)).toBeNull();
    expect(started.length).toBe(1);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("an answer that arrives while a turn runs waits and becomes the next turn when it ends", async () => {
  const { root, dir } = workspace();
  try {
    const chat = await createProjectChat(root, "museum", { title: "Release" });
    const turns = path.join(dir, ".board", "harness", "chats", chat.id, "turns");
    const turnId = crypto.randomUUID();
    writeFileSync(path.join(turns, turnId + ".json"), JSON.stringify({ id: turnId, at: new Date().toISOString(), text: "Check the build", pid: process.pid }));
    const id = /\b(d-\S+?)[ )]/.exec(askDecision(dir, { title: "Publish?", question: "?", options: opts }, undefined, chat.id))![1]!;
    expect(await wakeAskingChat(root, "museum", id, { key: "wait", note: "", at: new Date().toISOString() }, () => { throw Error("must wait"); })).toBe("queued");
    expect(readdirSync(path.join(dir, ".board", "harness", "chats", chat.id, "queued")).length).toBe(1);
    // The running turn ends: the waiting answer starts the next turn (a real agent process; it fails fast without an account).
    await runProjectChatTurn(root, "museum", chat.id, turnId, async () => "Build is green.");
    const next = readdirSync(turns).filter((f) => /^[0-9a-f-]{36}\.json$/.test(f) && f !== turnId + ".json");
    expect(next.length).toBe(1);
    const turn = JSON.parse(require("node:fs").readFileSync(path.join(turns, next[0]!), "utf8"));
    expect(turn.text).toBe("The owner answered your decision 'Publish?': Not yet");
    expect(turn.source).toBeUndefined();
    expect(readdirSync(path.join(dir, ".board", "harness", "chats", chat.id, "queued")).length).toBe(0);
    if (turn.pid) { try { process.kill(turn.pid); } catch {} }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("questionnaire and dismissed answers read plainly", () => {
  const d = { id: "d-1", title: "Plan", question: "", options: [], allowNote: true, createdAt: "2026-12-07T00:00:00Z",
    questions: [{ key: "a", question: "A?", options: [{ key: "y", label: "Yes" }] }, { key: "b", question: "B?", text: true }] };
  expect(answerMessage(d, { answers: { a: { key: "y" }, b: { note: "soon" } }, at: "x" })).toBe("The owner answered your decision 'Plan': \n- A? Yes\n- B? soon");
  expect(answerMessage({ ...d, questions: undefined, options: [{ key: "go", label: "Go" }] }, { key: "dismissed", note: "", at: "x" })).toBe("The owner answered your decision 'Plan': dismissed");
});

test("one decision holds several questions with any number of options; the turn lists each question with its choice", async () => {
  const { root, dir } = workspace();
  try {
    const chat = await createProjectChat(root, "museum", { title: "Launch" });
    const many = Array.from({ length: 12 }, (_, i) => ({ key: "v" + i, label: "Wording " + i, detail: "Post text " + i }));
    const questions = JSON.stringify([{ key: "post", question: "Which post wording?", options: many },
      { key: "look", question: "Which look?", options: [{ key: "dark", label: "Dark", images: [] }, { key: "light", label: "Light" }] }]);
    const id = /\b(d-\S+?)[ )]/.exec(askDecision(dir, { title: "Launch post", questions }, undefined, chat.id))![1]!;
    expect(readDecision(dir, id).questions?.[0]?.options?.length).toBe(12);
    const started: string[] = [];
    await wakeAskingChat(root, "museum", id, { answers: { post: { key: "v11", note: "drop the emoji" }, look: { key: "light" } }, at: new Date().toISOString() },
      (_r, _w, _c, input) => { started.push(String(input.text)); return { id: String(input.id) }; });
    expect(started).toEqual(["The owner answered your decision 'Launch post': \n- Which post wording? Wording 11, drop the emoji\n- Which look? Light"]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
