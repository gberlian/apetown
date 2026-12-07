// @jsxImportSource jsx-ai
import { configForModel } from "./model-catalog.ts";
import { CHARS_PER_TOKEN, midTurnFoldTokens, readWorkspaceSettings } from "../workspace-settings.ts";
import { contextPath } from "./chat-context.ts";
import path from "node:path";
import { readFileSync } from "node:fs";
import { extract, runAgent, type CanonicalToolCall } from "jsx-ai";
import { readConfig } from "./provider.ts";
import { checkoutPath, checkpointChatContext, getProjectChat, mergeChatProjects, prepareProjectCheckout, projectChatActiveProject, projectChatWatch, runProjectChatTurn, type ChatEvent, type ChatTrace, type ProjectChat } from "./project-chats.ts";
import { CHAT_BOARD_TOOLS, CHAT_TOOLS, DELIVERY_TOOLS, WATCH_TOOLS, projectChatOptions, projectChatPrompt, projectChatRequest } from "./project-chat-prompt.ts";
import { Confined, executeTool } from "./tool-execution.ts";
import { capturePayload, modelUsage, type RuntimeCapture } from "./turn-trace.ts";
import { deliveryProjectFolder, publishArtifact } from "../delivery-projects.ts";
import { ensurePort } from "../project-port.ts";
import { waitUp } from "./service-tools.ts";
import { atomicWrite } from "./tasks.ts";
import { readWatchedDocument } from "../agent-watch.ts";
import { deliverySkills, projectSkillsOn, readDeliverySkill, readInstalledSkill } from "./skills.ts";
import { applyBoardVerdict, boardTask, findBoardTask, runBoardValidation, saveBoardTask, withTaskCheck } from "../board-tasks.ts";
import { askDecision, decisionAnswerRead } from "./board-tools.ts";
import { readDecision } from "../decisions.ts";
import { boardStatus } from "./board-status.ts";
import { addRequirement, boardCardAction, saveTaskCheck, type CardAction } from "../card-actions.ts";
import { guardedModelFetch, modelErrorMessage } from "./model-fetch.ts";
import { checkoutFingerprint, LiveOutput, NoProgressGuard } from "./turn-progress.ts";

const RUNTIME_TOOLS: Record<string, string> = {
  commandExecution: "Codex shell", fileChange: "Codex file change", webSearch: "Codex web search",
  mcpToolCall: "Codex MCP tool", imageGeneration: "Codex image generation", imageView: "Codex image inspection",
};
// Calls sent in one step that may run side by side. Owner 7 Dec: bash (run) is the agent's main tool, so its commands from
// one step run in parallel too (the prompt asks for independent calls only); board writes, checkpoint and task_check
// still wait for everything before them.
const READ_TOOLS = new Set(["run", "read_file", "list_dir", "web_fetch", "view_image", "skill_read", "task_info", "watched_document", "decision_answer_read", "board_status"]);

export function scheduleTools<T>(execute: (call: CanonicalToolCall, step: number) => Promise<T>) {
  let write: Promise<unknown> = Promise.resolve();
  const reads = new Set<Promise<T>>();
  return (call: CanonicalToolCall, step: number) => {
    if (READ_TOOLS.has(call.name)) {
      const next = write.then(() => execute(call, step));
      reads.add(next);
      void next.finally(() => reads.delete(next)).catch(() => {});
      return next;
    }
    const next = Promise.allSettled([write, ...reads]).then(() => execute(call, step));
    write = next.catch(() => {});
    return next;
  };
}

export function projectChatTools(root: string, ray: string, checkout: string, signal?: AbortSignal, projectId?: string, chat?: ProjectChat, activeProject?: string) {
  let workingDirectory = checkout;
  let files = new Confined(root, ray, undefined, [workingDirectory]);
  async function switchProject(project: string) {
    if (activeProject !== project) {
      workingDirectory = await prepareProjectCheckout(root, ray, chat!, project);
      files = new Confined(root, ray, undefined, [workingDirectory]);
      activeProject = project;
    }
    return workingDirectory;
  }
  const board = new Confined(root, ray, undefined, [path.join(root, ray)]);
  return async (call: CanonicalToolCall, onOutput?: (chunk: string) => void) => {
    const watch = chat && projectChatWatch(chat);
    const allowed = watch ? WATCH_TOOLS : projectId ? DELIVERY_TOOLS : CHAT_TOOLS;
    if (!allowed.has(call.name)) return { content: "Tool unavailable in this chat.", isError: true };
    if (call.name === "ask_decision" || call.name === "decision_answer_read") {
      const active = projectId || activeProject;
      if (!active) return { content: "Select a project checkout first.", isError: true };
      const workspace = path.join(root, ray);
      if (call.name === "ask_decision") return { content: askDecision(workspace, call.args as Parameters<typeof askDecision>[1], active) };
      const id = String(call.args.id ?? "");
      if (readDecision(workspace, id).project !== active) return { content: "This decision is outside the active project.", isError: true };
      return { content: decisionAnswerRead(workspace, id) };
    }
    if (call.name === "board_card" || call.name === "board_requirement_add" || call.name === "check_save") {
      // Owner 7 Dec: the owner asks in chat to delete, archive, restore or regenerate a card, add a requirement or write
      // a check; the same functions as the board's buttons. A watcher only for its own projects.
      const named = call.args.project == null ? "" : String(call.args.project).trim();
      const project = named || projectId || activeProject;
      if (!project) return { content: "Name the project (its ID or result number).", isError: true };
      if (watch && project !== projectId && !watch.projects.includes(project)) return { content: "Choose a project this agent watches.", isError: true };
      const script = typeof call.args.script === "string" ? call.args.script : "", explanation = typeof call.args.explanation === "string" ? call.args.explanation : "";
      try {
        if (call.name === "board_card") return { content: await boardCardAction(root, ray, project, String(call.args.card ?? ""), String(call.args.action ?? "") as CardAction) };
        const task = call.name === "check_save"
          ? await saveTaskCheck(root, ray, project, findBoardTask(root, ray, project, String(call.args.card ?? "")).id, script, explanation)
          : await addRequirement(root, ray, project, String(call.args.text ?? ""), script.trim() ? { script, explanation } : undefined);
        const head = (call.name === "check_save" ? "Saved the check of card " : "Added card ") + task.id + ": " + task.text.slice(0, 160);
        if (!task.verdict && !task.error) return { content: head + ". The board's check writer drafts its check next." };
        const run = task.runs?.at(-1);
        const state = task.error ? "could not be checked (exit 2)" : task.verdict!.exit === 0 ? "PASS" : "FAIL";
        return { content: head + ".\nRan it: " + state + (run?.ms == null ? "" : " in " + Math.round(run.ms / 1000) + " s") + "; " + (task.runs?.length ?? 0) + " runs in the card's history.\n" + (run?.output ?? task.error ?? ""), isError: !!task.error };
      } catch (error) { return { content: (error as Error).message, isError: true }; }
    }
    if (call.name === "merge") {
      // Owner 7 Dec: the agent merges its own branch whenever it wants; the board also merges at the end of every turn.
      const project = typeof call.args.project === "string" && call.args.project.trim() ? call.args.project.trim() : activeProject || projectId;
      if (!chat || !project) return { content: "Select a project checkout first.", isError: true };
      if (watch && project !== projectId && !watch.projects.includes(project)) return { content: "Choose a project this agent watches.", isError: true };
      const message = typeof call.args.message === "string" && call.args.message.trim() ? call.args.message : String(call.args.description ?? "Agent changes");
      const [result] = await mergeChatProjects(root, ray, chat.id, message, project);
      if (!result) return { content: "This project has no separate checkout to merge; your edits are already in its folder." };
      return { content: result.line || "Nothing to merge: " + (result.main ?? "main") + " already has your work.", isError: result.status !== "merged" && result.status !== "nothing" };
    }
    if (watch) {
      const selected = typeof call.args.project === "string" && watch.projects.includes(call.args.project) ? call.args.project : "";
      if (["project_checkout", "task_info", "task_check", "publish_artifact", "serve_preview"].includes(call.name) && !selected) {
        return { content: "Choose a project this agent watches.", isError: true };
      }
      if (call.name === "project_checkout") return { content: await switchProject(selected) };
      if (call.name === "board_status") {
        const project = typeof call.args.project === "string" && call.args.project ? call.args.project : projectId || activeProject;
        if (!project || !watch.projects.includes(project) && project !== projectId) return { content: "Choose a project this agent watches.", isError: true };
        return { content: boardStatus(root, ray, project) };
      }
      if (call.name === "watched_document") {
        const doc = String(call.args.path ?? "");
        if (!watch.documents.includes(doc)) return { content: "This document is outside your selected context.", isError: true };
        return { content: readWatchedDocument(root, ray, doc, Math.max(0, Number(call.args.offset) || 0)) };
      }
      if (call.name === "skill_read") {
        const skill = String(call.args.name ?? "");
        const project = projectId || activeProject;
        if (project && watch.projects.includes(project) && deliverySkills(root, ray, project).some(item => item.name === skill)) {
          return { content: readDeliverySkill(root, ray, project, skill) };
        }
        // Only skills switched on for the agent's project (Skills tab, owner 6 Dec); a watcher of several projects sees
        // the skills switched on for any of them.
        const projects = project ? [project] : watch.projects;
        if (!projects.some(item => projectSkillsOn(root, ray, item, watch.skills).includes(skill))) {
          return { content: "Skill " + skill + " is switched off for this project (Skills tab).", isError: true };
        }
        return { content: readInstalledSkill(skill, call.args.file ? String(call.args.file) : undefined) };
      }
      if (call.name === "task_info" || call.name === "task_check") {
        const taskId = String(call.args.task ?? "");
        if (call.name === "task_info") return { content: JSON.stringify(boardTask(root, ray, selected, taskId)) };
        return withTaskCheck(root, ray, selected, taskId, async task => {
          if (!task.script || !task.verdict) return { content: "The board is still preparing this validator.", isError: true };
          const cwd = await switchProject(selected);
          // Owner 7 Dec: task_check only runs the check and records it; the work reaches main through merge.
          const verdict = await runBoardValidation(task.script, cwd, chat!.id);
          saveBoardTask(root, ray, applyBoardVerdict(task, verdict));
          return { content: JSON.stringify(verdict), isError: verdict.exit !== 0 };
        });
      }
    }
    const target = projectId || (watch ? String(call.args.project ?? "") : "");
    if (target && (call.name === "publish_artifact" || call.name === "serve_preview")) {
      try {
        const cwd = watch ? await switchProject(target) : workingDirectory;
        if (call.name === "publish_artifact") {
          const artifact = publishArtifact(root, ray, target, cwd, call.args);
          return { content: `Delivered "${artifact.title}" for expectation ${artifact.expectation}.` };
        }
        const command = call.args.command;
        if (typeof command !== "string" || !command.trim()) return { content: "Provide a start command.", isError: true };
        const dir = deliveryProjectFolder(root, ray, target);
        const port = ensurePort(dir), name = "preview-" + target;
        atomicWrite(path.join(dir, "preview.json"), JSON.stringify({ name, command, cwd, env: { PORT: String(port) } }));
        return { content: await waitUp(path.join(root, ray), name) };
      } catch (error) {
        return { content: (error as Error).message, isError: true };
      }
    }
    return executeTool(CHAT_BOARD_TOOLS.has(call.name) ? board : files, call, signal, onOutput);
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
    const text = typeof output === "string" ? output : JSON.stringify(output ?? "");
    record({ kind: "end", id, output: text.slice(0, 8000), size: text.length, failed });
  }
}

/** A turn may run one long command (run takes up to 30 minutes) and still reply. */
const TURN_MS = 45 * 60_000;
/** Mid-turn fold threshold for a 200k-token window at the default 90%. The live threshold is the workspace's setting
 * (Settings > Board, a share of the model's window; workspace-settings.ts), estimated from the previous request's size
 * at 4 characters per token. */
export const OVERFLOW_FOLD_TOKENS = 180_000;
/** The line a mid-turn fold leaves in the turn's steps, in plain words (owner 7 Dec). */
export const foldNote = (tokens: number) =>
  `Context was getting full (${tokens.toLocaleString("en")} tokens); earlier tool output in this turn was shortened to one-line records`;

if (import.meta.main) {
  const [root, ray, id, turnId] = process.argv.slice(2) as [string, string, string, string];
  await runProjectChatTurn(root, ray, id, turnId, async ({ context: opening, message, heading, history, model, project, record, recordTrace, live, stop }) => {
    const saved = readConfig(root, ray);
    if (!saved) throw Error("Connect an AI account for this workspace first.");
    // The chat's model may be of the other connected provider (owner 7 Dec): its turn uses that provider.
    const cfg = configForModel(saved, model || saved.model);
    const chat = getProjectChat(root, ray, id);
    const watch = projectChatWatch(chat);
    const selected = projectChatActiveProject(chat, project);
    const checkout = selected ? await prepareProjectCheckout(root, ray, chat, selected) : checkoutPath(root, ray, id);
    if (stop.aborted) throw stop.reason;
    const { system, tools } = projectChatPrompt(ray, chat, checkout, cfg, root, selected);
    const options = projectChatOptions(cfg, checkout);
    // 6 Dec: a 429 with a long retry-after held a turn 20 min at 0 tokens. Claude calls go streamed with a first-byte
    // limit and one retry; jsx-ai's own retries are off so the guard is the only policy.
    if (cfg.provider === "claude") { globalThis.fetch = guardedModelFetch(globalThis.fetch); (options as any).retries = 0; }
    const insideCodexTurn = cfg.provider === "codex" && !watch;
    const trace: ChatTrace = { model: options.model || cfg.model, provider: cfg.provider, auth: cfg.auth, steps: [],
      toolExecution:insideCodexTurn ? "inside-codex-turn" : "after-runtime-response" };
    const started = Date.now();
    // The turn ends at its time limit or when the owner stops it (Stop on the board, stop-turn.ts): the model call,
    // running commands and the Codex turn all listen to this signal.
    const signal = AbortSignal.any([AbortSignal.timeout(TURN_MS), stop]);
    // Steps per turn are the workspace's own setting (Settings > Board, default 100; owner 6 Dec).
    const settings = readWorkspaceSettings(path.join(root, ray)), maxSteps = settings.maxSteps;
    const foldAt = midTurnFoldTokens(settings, cfg.provider, options.model || cfg.model);
    const execute = projectChatTools(root, ray, checkout, signal, chat.projectId, chat, selected);
    // The opening message (context file + new message) stays fixed for the whole turn, so the provider can cache the
    // request prefix (owner 6 Dec): a checkpoint rewrites the file now and takes effect from the next turn. One
    // exception: when the next request would come near the model's context window, the board folds mid-turn as a last
    // resort (earlier tool output of this turn shrinks to one line each, the current file replaces the opening) and
    // logs it in the turn's events and trace.
    let context = opening;
    let stepBoundary = history.length, compactThrough = history.length, previousPromptBytes = 0;
    // Owner 7 Dec: a running command shows its last output lines in the turn while it runs.
    const liveOutput = new LiveOutput(live);
    const executeWithContext = async (call: CanonicalToolCall) => {
      if (call.name === "run") {
        try { return await execute(call, liveOutput.sink(call.id)); } finally { liveOutput.end(call.id); }
      }
      if (call.name !== "checkpoint") return execute(call);
      try {
        const { summary } = checkpointChatContext(root, ray, id, call.args as Record<string, unknown>);
        return { content:summary + " It takes effect from your next turn; this turn keeps its opening context." };
      } catch (error) {
        return { content:(error as Error).message, isError:true };
      }
    };
    const overflowFold = (before: number, step: number) => {
      const estimate = Math.ceil(previousPromptBytes / CHARS_PER_TOKEN);
      if (estimate < foldAt || compactThrough >= before) return;
      // Everything before the last step's results shrinks; the results the model has not seen yet stay whole.
      compactThrough = before;
      try { context = readFileSync(contextPath(path.join(root, ray, ".board", "harness", "chats", id)), "utf8"); } catch {}
      const note = foldNote(estimate);
      console.error("Project chat " + ray + "/" + id + ": " + note + " (step " + (step + 1) + ")");
      (trace as ChatTrace & { folds?: { step: number; tokens: number; at: string }[] }).folds = [
        ...((trace as ChatTrace & { folds?: { step: number; tokens: number; at: string }[] }).folds ?? []), { step, tokens: estimate, at: new Date().toISOString() }];
      record({ kind: "start", id: "fold-" + step, step, at: new Date().toISOString(), name: "context_fold", title: note, input: { tokens: estimate } });
      record({ kind: "end", id: "fold-" + step, at: new Date().toISOString(), durationMs: 0, output: note, size: note.length, failed: false });
    };
    // Owner 7 Dec: after N steps without a file change in the checkout, the next model call carries one line asking
    // for a reply (once per turn; Settings > Board). It stays on that tool result for the rest of the turn.
    const guard = new NoProgressGuard(settings.noProgressSteps, () => checkoutFingerprint(checkout));
    let nudgeIndex = -1, nudgeLine = "";
    const nudge = (messages: readonly unknown[], step: number) => {
      const line = guard.observe(step);
      if (!line || !messages.length) return;
      nudgeIndex = messages.length - 1; nudgeLine = line;
      const title = "No file changed in " + guard.fired!.steps + " steps: asked the agent to reply";
      console.error("Project chat " + ray + "/" + id + ": " + title + " (step " + (step + 1) + ")");
      (trace as ChatTrace & { nudge?: { step: number; steps: number; at: string } }).nudge = { ...guard.fired!, at: new Date().toISOString() };
      record({ kind: "start", id: "nudge-" + step, step, at: new Date().toISOString(), name: "no_progress", title, input: { steps: guard.fired!.steps } });
      record({ kind: "end", id: "nudge-" + step, at: new Date().toISOString(), durationMs: 0, output: line, size: line.length, failed: false });
    };
    const toolStarts = new Map<string, number>();
    const runTool = async (call: CanonicalToolCall, step: number) => {
      const args = JSON.stringify(call.args ?? {});
      const description = call.args.description;
      const start = performance.now();
      record({ kind: "start", id: call.id, step, at: new Date().toISOString(), name: call.name,
        title: typeof description === "string" ? description.slice(0, 120) : undefined,
        input: args.length > 8000 ? args.slice(0, 8000) + "…" : call.args });
      const result = await executeWithContext(call).catch(error => ({ content: (error as Error).message, isError: true }));
      const output = String(result.content);
      record({ kind:"end", id:call.id, at:new Date().toISOString(), durationMs:performance.now()-start,
        output:output.slice(0, 8000), size:output.length, failed:!!result.isError });
      return result;
    };
    const runScheduled = scheduleTools(runTool);
    const meteredSteps = new Set<number>();
    try {
      const result = await runAgent({
        history,
        signal,
        buildPrompt: (messages, { step }) => {
          const before = stepBoundary;
          stepBoundary = messages.length;
          overflowFold(before, step);
          if (nudgeIndex < 0) nudge(messages, step);
          const turn = messages.slice(history.length).map((message, offset) => {
            const index = history.length + offset;
            const shown = index < compactThrough && message.role === "tool"
              ? { ...message, attachments:undefined, content:message.isError
                ? "Tool returned an error. Its original output is saved in the turn trace."
                : "Tool completed successfully. Its original output is saved in the turn trace." }
              : message;
            return index === nudgeIndex && typeof shown.content === "string" ? { ...shown, content:shown.content + "\n\n" + nudgeLine } : shown;
          });
          const prompt = projectChatRequest(system, tools, context, message, heading, turn);
          const capture = (trace.steps[step] ??= { index: step, capture: {} }).capture;
          try {
            const extracted = extract(prompt);
            previousPromptBytes = Buffer.byteLength(JSON.stringify(extracted));
            capturePayload(capture, "request", extracted);
          } catch { capture.requestOmitted = true; }
          return prompt;
        },
        executeTool: async (call, context) => {
          // Keep the meter in the canonical tool result so an ordinary Codex step can continue its thread.
          const includeMeter = !meteredSteps.has(context.step);
          if (includeMeter) meteredSteps.add(context.step);
          const result = await (watch ? runScheduled(call, context.step) : executeWithContext(call));
          const output = cfg.provider === "codex" ? result : { content:result.content, isError:result.isError };
          if (includeMeter) {
            const usage = modelUsage({ model:trace.model, provider:trace.provider, usage:context.usage });
            const cost = usage.estimate?.map(value => "$" + value.toFixed(4)).join("–") ?? "unavailable";
            const meter = `[Runtime meter] Step ${context.step + 1} of ${maxSteps} · prompt ${previousPromptBytes} bytes · cumulative ${usage.input?.total ?? 0} input (${usage.input?.cached ?? 0} cached) / ${usage.output ?? 0} output tokens · API estimate ${cost} · elapsed ${Math.floor((Date.now() - started) / 1000)} s of ${TURN_MS / 60_000} min.`;
            return { ...output, content:output.content + "\n\n" + meter };
          }
          return output;
        },
        onEvent: event => {
          const { step } = event.context;
          if (event.type === "tool_start" && !watch) {
            const args = JSON.stringify(event.call.args ?? {});
            const description = event.call.args?.description;
            toolStarts.set(event.call.id, performance.now());
            record({ kind: "start", id: event.call.id, step, at: new Date().toISOString(), name: event.call.name,
              title: typeof description === "string" ? description.slice(0, 120) : undefined,
              input: args.length > 8000 ? args.slice(0, 8000) + "…" : event.call.args });
          } else if (event.type === "tool_end" && !watch) {
            const { content, isError } = event.result;
            const start = toolStarts.get(event.call.id);
            toolStarts.delete(event.call.id);
            const output = String(content);
            record({ kind:"end", id:event.call.id, at:new Date().toISOString(),
              durationMs:start == null ? undefined : performance.now()-start,
              output:output.slice(0, 8000), size:output.length, failed:!!isError });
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
            if (response.usage) entry.modelTokens = { thinkingTokens: 0, ...response.usage };
            if (cfg.provider === "codex") recordCodexItems(response.raw, step, record);
          }
        },
        callOptions: options,
        parallelToolCalls: true,
        nativeToolExecution: insideCodexTurn,
        maxSteps,
        maxDurationMs: TURN_MS,
      }).catch(error => { const plain = modelErrorMessage(error); throw plain ? Error(plain) : error; });
      trace.usage = result.usage;
      for (const step of result.steps) if (trace.steps[step.index]) trace.steps[step.index]!.ms = step.durationMs;
      const last = result.steps.at(-1)?.response;
      if (!last?.text?.trim() || !["no_tool_calls", "completed"].includes(result.reason)) {
        // Owner 6 Dec: say plainly why it stopped; the board offers Continue under the message.
        const why = result.reason === "max_duration" ? "It ran out of time before replying."
          : result.reason === "aborted" ? "It was stopped before it replied."
          : /^max_/.test(result.reason) ? "It reached its limit for one turn before replying." : "It stopped before replying.";
        throw Error(why + " What it changed so far is kept.");
      }
      return last.text.trim();
    } finally {
      trace.ms = Date.now() - started;
      try { recordTrace(trace); } catch (error) { console.error("Could not save chat trace:", error); }
    }
  });
}
