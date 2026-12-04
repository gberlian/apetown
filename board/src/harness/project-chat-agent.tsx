// @jsxImportSource jsx-ai
import path from "node:path";
import { extract, runAgent, type CanonicalToolCall } from "jsx-ai";
import { readConfig } from "./provider.ts";
import { checkoutPath, getProjectChat, runProjectChatTurn, type ChatEvent, type ChatTrace } from "./project-chats.ts";
import { CHAT_BOARD_TOOLS, CHAT_TOOLS, projectChatOptions, projectChatPrompt } from "./project-chat-prompt.ts";
import { Confined, executeTool } from "./tool-execution.ts";
import { capturePayload, type RuntimeCapture } from "./turn-trace.ts";

const RUNTIME_TOOLS: Record<string, string> = {
  commandExecution: "Codex shell", fileChange: "Codex file change", webSearch: "Codex web search",
  mcpToolCall: "Codex MCP tool", imageGeneration: "Codex image generation", imageView: "Codex image inspection",
};

export function projectChatTools(root: string, ray: string, checkout: string, signal?: AbortSignal) {
  const files = new Confined(root, ray, undefined, [checkout]);
  const board = new Confined(root, ray, undefined, [path.join(root, ray)]);
  return async (call: CanonicalToolCall) => {
    if (!CHAT_TOOLS.has(call.name)) return { content: "Tool unavailable in this chat.", isError: true };
    return executeTool(CHAT_BOARD_TOOLS.has(call.name) ? board : files, call, signal);
  };
}

function recordCodexItems(raw: unknown, step: number, record: (event: ChatEvent) => void) {
  const items = (raw as { items?: unknown[] } | null)?.items;
  if (!Array.isArray(items)) return;
  for (const rawItem of items) {
    const item = rawItem as Record<string, unknown> | null;
    if (!item || typeof item.type !== "string" || !Object.hasOwn(RUNTIME_TOOLS, item.type)) continue;
    const id = `native:${step}:${item.id ?? items.indexOf(rawItem)}`;
    const { command, cwd, query, server, tool, arguments: args, changes, aggregatedOutput, result, error, exitCode, status } = item;
    const input = { command, cwd, query, server, tool, args, changes };
    const output = aggregatedOutput ?? result ?? error;
    const failed = status === "failed" || status === "declined" || typeof exitCode === "number" && exitCode !== 0 || !!error;
    record({ kind: "start", id, step, name: RUNTIME_TOOLS[item.type]!, input });
    record({ kind: "end", id, output: (typeof output === "string" ? output : JSON.stringify(output ?? "")).slice(0, 8000), failed });
  }
}

if (import.meta.main) {
  const [root, ray, id, turnId] = process.argv.slice(2) as [string, string, string, string];
  await runProjectChatTurn(root, ray, id, turnId, async ({ history, model, record, recordTrace }) => {
    const saved = readConfig(root, ray);
    if (!saved) throw Error("Connect an AI account for this workspace first.");
    const cfg = { ...saved, model: model || saved.model };
    const chat = getProjectChat(root, ray, id);
    const checkout = checkoutPath(root, ray, id);
    const { system, tools } = projectChatPrompt(ray, chat, checkout, cfg);
    const options = projectChatOptions(cfg, checkout);
    const trace: ChatTrace = { model: options.model || cfg.model, provider: cfg.provider, auth: cfg.auth, steps: [] };
    const started = Date.now();
    const signal = AbortSignal.timeout(20 * 60_000);
    const execute = projectChatTools(root, ray, checkout, signal);
    try {
      const result = await runAgent({
        history,
        signal,
        buildPrompt: (messages, { step }) => {
          const prompt = (
            <prompt>
              <system>{system}</system>
              {tools}
              {messages.map(m => (
                <message role={m.role} toolCalls={m.toolCalls} toolCallId={m.toolCallId} toolName={m.toolName} isError={m.isError} attachments={m.attachments}>
                  {m.content}
                </message>
              ))}
            </prompt>
          );
          const capture = (trace.steps[step] ??= { index: step, capture: {} }).capture;
          try { capturePayload(capture, "request", extract(prompt)); } catch { capture.requestOmitted = true; }
          return prompt;
        },
        executeTool: async call => {
          const result = await execute(call);
          return cfg.provider === "codex" ? result : { content: result.content, isError: result.isError };
        },
        onEvent: event => {
          const { step } = event.context;
          if (event.type === "tool_start") {
            const args = JSON.stringify(event.call.args ?? {});
            const description = event.call.args?.description;
            record({ kind: "start", id: event.call.id, step, at: new Date().toISOString(), name: event.call.name,
              title: typeof description === "string" ? description.slice(0, 120) : undefined,
              input: args.length > 8000 ? args.slice(0, 8000) + "…" : event.call.args });
          } else if (event.type === "tool_end") {
            const { content, isError } = event.result;
            record({ kind: "end", id: event.call.id, at: new Date().toISOString(), output: String(content).slice(0, 8000), failed: !!isError });
          } else if (event.type === "model_end") {
            const entry = trace.steps[step] ??= { index: step, capture: {} };
            const { response } = event;
            if (response.request?.body) {
              const request: RuntimeCapture = { runtimeRequest: true };
              capturePayload(request, "request", response.request.body);
              if (request.request !== undefined) entry.capture = request;
            }
            capturePayload(entry.capture, "response", response.raw ?? response);
            entry.responseText = response.text?.slice(0, 8000);
            if (cfg.provider === "codex") recordCodexItems(response.raw, step, record);
          }
        },
        callOptions: options,
        nativeToolExecution: cfg.provider === "codex",
        maxSteps: 24,
        maxDurationMs: 20 * 60_000,
      });
      trace.usage = result.usage;
      for (const step of result.steps) if (trace.steps[step.index]) trace.steps[step.index]!.ms = step.durationMs;
      const last = result.steps.at(-1)?.response;
      if (!last?.text?.trim() || !["no_tool_calls", "completed"].includes(result.reason)) {
        throw Error(`The chat ended before a final reply (${result.reason}). Its work is still in the checkout.`);
      }
      return last.text.trim();
    } finally {
      trace.ms = Date.now() - started;
      try { recordTrace(trace); } catch (error) { console.error("Could not save chat trace:", error); }
    }
  });
}
