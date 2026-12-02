// @jsxImportSource jsx-ai
/** One attempt of the built-in executor: a jsx-ai agent with the project's file and command tools (confined to the
 * project folder and its repos) whose goal is to make the task's validate.ts exit 0. It streams what it says and
 * which tools it calls into the task's progress.jsonl. */
import path from "node:path";
import { runAgent, type CanonicalToolCall, type ExtractedMessage } from "jsx-ai";
import { callOptions, CLAUDE_CODE_LINE, readConfig, type HarnessConfig } from "./provider.ts";
import { Confined, executeTool } from "./tool-execution.ts";
import { HarnessTools } from "./tools.tsx";
import type { AttemptInput } from "./executor.ts";
import type { AttemptUsage } from "./tasks.ts";

/** The tools a role executor may use: work on files and commands, look at pages; no cards, decisions or new tasks. */
export const EXECUTOR_TOOLS = ["read_file", "list_dir", "write_file", "edit_file", "run", "run_background", "job_status", "screenshot", "view_image", "web_fetch", "service_add", "service_restart", "service_status", "skill_read"];

export const EXECUTOR_INSTRUCTION = `
You are a role executor on the owner's project board. You get one task: a title, a description and a validation
script (validate.ts). Your goal is to make validate.ts exit 0 by doing the work for real, in place, in the project
folder or its repos, with your tools. Never edit validate.ts and never fake what it checks.
- Work step by step; use several tools in one step when they do not depend on each other.
- You have at most 40 steps. Write the deliverable early (a first version by step 10, even rough), run the
  validation, then improve it: an attempt that ends without the file fails and all its work is lost. A source that
  does not answer after two tries is replaced by another one, not retried.
- Run the validation yourself before you finish: the run tool with command \`bun validate.ts OUTPUT\` and cwd set to the
  task folder (OUTPUT is given below). Fix and run it again until it exits 0.
- A server or other long-lived process must keep running after you finish: declare it with service_add (the board
  runs it on the project port, given as PORT, and keeps it alive), then check it answers with service_status.
- Commit nothing; the project session reviews and commits your work.
- Finish with a short plain answer: what you built, where, and the validation result.`.trim();

function tools() {
  const all = HarnessTools() as any;
  const kids = (all?.children ?? []) as any[];
  return { ...all, children: kids.filter((k) => EXECUTOR_TOOLS.includes(k?.name ?? k?.props?.name)) };
}

export async function agentAttempt(a: AttemptInput): Promise<{ text: string; usage: AttemptUsage }> {
  const harness = readConfig(a.root, a.ray);
  const cfg: HarnessConfig = a.role.provider === "codex"
    ? { provider: "codex", auth: "oauth", model: a.role.model }
    : { provider: "claude", auth: harness?.provider === "claude" ? harness.auth : "relay", model: a.role.model };
  const opts = callOptions(cfg);
  const confined = new Confined(a.root, a.ray);
  const output = path.join("output", String(a.n));
  const context = [
    `Project folder: ${confined.roots[0]}`, `Repos you may work in:\n${confined.roots.map((r) => "- " + r).join("\n")}`,
    `Task: ${a.task.title} (role ${a.task.role}, attempt ${a.n} of ${a.task.maxAttempts})`,
    `Task folder (validation cwd): ${a.folder}\nValidation command: bun validate.ts ${output.split(path.sep).join("/")}`,
    `validate.ts:\n\`\`\`ts\n${a.validate}\n\`\`\``,
  ].join("\n\n");
  const system = `${cfg.provider === "claude" ? CLAUDE_CODE_LINE + "\n\n" : ""}${EXECUTOR_INSTRUCTION}\n\n${context}`;
  let buffer = "", timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => { if (timer) clearTimeout(timer); timer = undefined; if (buffer) { a.progress({ kind: "text", text: buffer }); buffer = ""; } };
  const result = await runAgent({
    history: [{ role: "user", content: a.prompt }],
    buildPrompt: (h: readonly ExtractedMessage[]) => (
      <prompt>
        <system>{system}</system>
        {tools()}
        {h.map((m) => (
          <message role={m.role} toolCalls={m.toolCalls} toolCallId={m.toolCallId} toolName={m.toolName} isError={m.isError} attachments={m.attachments}>
            {m.content}
          </message>
        ))}
      </prompt>
    ),
    executeTool: async (call: CanonicalToolCall) => {
      if (!EXECUTOR_TOOLS.includes(call.name)) return { content: `tool ${call.name} is not available to a role executor`, isError: true };
      const r = await executeTool(confined, call);
      const images = r.attachments?.length && cfg.provider === "codex" ? { attachments: r.attachments } : {};
      return { content: r.content, ...(r.isError ? { isError: true } : {}), ...images };
    },
    onEvent: (e: any) => {
      if (e.type === "text_delta") { buffer += e.delta; if (buffer.length > 400) flush(); else timer ??= setTimeout(flush, 500); return; }
      if (e.type === "tool_start") { flush(); const args = JSON.stringify(e.call.args ?? {}); a.progress({ kind: "tool", text: `${e.call.name} ${args.length > 300 ? args.slice(0, 300) + "…" : args}` }); return; }
      if (e.type === "tool_end") { const c = typeof e.result?.content === "string" ? e.result.content : JSON.stringify(e.result?.content ?? ""); a.progress({ kind: "tool_end", text: `${e.call.name}${e.result?.isError ? " failed" : ""}: ${c.slice(0, 600)}` }); return; }
      if (e.type === "model_start") { flush(); return; }
    },
    callOptions: { ...opts, timeoutMs: 10 * 60_000 } as any,
    parallelToolCalls: true,
    nativeToolExecution: cfg.provider === "codex",
    maxSteps: 40,
    maxDurationMs: 25 * 60_000,
  } as any);
  flush();
  // 2 Dec demo fleet: executor tokens were not recorded anywhere, so a project's cost was unknown.
  const ctx = (u: any) => (u?.inputTokens ?? 0) + (u?.cacheReadTokens ?? 0) + (u?.cacheWriteTokens ?? 0);
  const u = (result as any).usage ?? {};
  const usage: AttemptUsage = { model: String(opts.model), steps: result.steps.length, input: u.inputTokens ?? 0, output: (u.outputTokens ?? 0) + (u.thinkingTokens ?? 0),
    cacheRead: u.cacheReadTokens ?? 0, cacheWrite: u.cacheWriteTokens ?? 0, ctxMax: Math.max(0, ...result.steps.map((s: any) => ctx(s.response?.usage))) };
  return { usage, text: [...result.steps].reverse().find((s) => s.response.text?.trim())?.response.text?.trim() ?? `(stopped: ${result.reason})` };
}
