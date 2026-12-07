import { projectAgentBranch, projectAgentRepository, projectChatWatch, type ProjectChat } from "./project-chats.ts";
import { contextPrompt, type CallOptions, type ExtractedMessage, type FragmentNode, type ToolNode } from "jsx-ai";
import { jsx } from "jsx-ai/jsx-runtime";
import { callOptions, CLAUDE_CODE_LINE, type HarnessConfig } from "./provider.ts";
import { replyInstruction } from "./reply-language.ts";
import { DeliveryTools, HarnessTools } from "./tools.tsx";
import { deliveryContext, getBoardProject } from "../delivery-projects.ts";
import { watchedContext } from "../agent-watch.ts";

export const CHAT_BOARD_TOOLS = new Set(["card_list", "result_add", "card_add", "card_acceptance"]);
// Owner 6 Dec: the lean tool set is the only one. bash (run) covers reading, listing, writing and fetching files.
export const CHAT_TOOLS = new Set(["run", "skill_read", "view_image", "checkpoint", "board_card", ...CHAT_BOARD_TOOLS]);

export const DELIVERY_TOOLS = new Set(["run", "skill_read", "view_image", "merge", "publish_artifact", "serve_preview", "ask_decision", "decision_answer_read", "board_status", "board_card", "board_requirement_add", "check_save", "checkpoint"]);
export const WATCH_TOOLS = new Set([...DELIVERY_TOOLS, "project_checkout", "task_info", "task_check", "watched_document"]);

/** Owner 6 Dec: every chat sends the system text, the native tools and ONE user message: the chat's context file and
 * the new message. The current turn's own tool calls and results follow as ordinary provider messages. */
export function projectChatRequest(system: string, tools: FragmentNode, context: string, message: string, heading?: string, turn: readonly ExtractedMessage[] = []) {
  return contextPrompt({ system, tools, context, message, heading, turn });
}

/** checkpoint rewrites the agent's own context file: working memory, older turn records, and this turn's bulky output. */
export const checkpointTool = () => jsx("tool", {
  name:"checkpoint", description:"Rewrite parts of your context file, the Markdown document sent with every new message. Replace your working memory or move older turn records into the Earlier section. Edits take effect from your next turn; this turn keeps its opening context.",
  children:[
    jsx("param", { name:"memory", type:"string", children:"New text for the Working memory section: notes to carry forward. Up to 12,000 characters. Omit to keep it." }),
    jsx("param", { name:"keep_recent_turns", type:"number", children:"Keep this many newest turn records in full and move the older ones into Earlier." }),
    jsx("param", { name:"turns_summary", type:"string", children:"Your summary of the turns being moved. Without it each moved turn becomes one generated line." }),
    jsx("param", { name:"earlier", type:"string", children:"New text for the whole Earlier section. Up to 12,000 characters." }),
  ],
}) as ToolNode;

/** board_status: the project's board as the owner sees it (inbox, failing and passing checks, decisions waiting). */
export const boardStatusTool = () => jsx("tool", {
  name:"board_status", description:"Show the board for a project of this workspace as the owner sees it: the requirement inbox, failing and passing checks with their last output, and the decisions waiting for the owner. Use it when the owner asks about the inbox, cards, checks or decisions.",
  children:[jsx("param", { name:"project", type:"string", children:"Project ID (default: the active project)." })],
}) as ToolNode;

/** board_card (owner 7 Dec): the owner can ask in chat to delete, archive or restore a card, like the card's ⋯ menu. */
export const boardCardTool = () => jsx("tool", {
  name:"board_card", description:"Delete, archive, restore or regenerate the check of one card on the board, as the owner can from the card's menu. Delete removes the card with its check and run history; archive hides it from the lanes and keeps it; restore brings an archived card back; regenerate has the board write the card's check again. Only when the owner asks for it.",
  children:[
    jsx("param", { name:"project", type:"string", children:"Project ID, or the result number for a numbered project (default: the active project)." }),
    jsx("param", { name:"card", type:"string", required:true, children:"The card's ID from board_status, or the start of its text." }),
    jsx("param", { name:"action", type:"string", required:true, children:"delete, archive, restore, or regenerate (the board's check writer drafts a new check from the card's words and runs it, like the card's Regenerate button)" }),
  ],
}) as ToolNode;

/** Owner 7 Dec: asked for more checks, the agent said it "can't edit it from here". A check is real behaviour, run. */
const REAL_CHECK = "A check must test real behaviour: run the code or its tests, build it, or request the URL, and judge the output. Never grep the source for keywords. It runs as JavaScript (bun --eval) in the project's repository and must finish within 40 seconds; print a first line starting PASS: or FAIL: with one finding per line after it, and exit 0 for pass, 1 for fail, 2 if it cannot be checked.";

/** board_requirement_add: the board's New requirement box, for the agent (owner 7 Dec). */
export const requirementAddTool = () => jsx("tool", {
  name:"board_requirement_add", description:"Add a new requirement card to a project's board, as the owner can with the board's requirement box: one sentence saying what must be true. With a check script it is saved and run at once (like check_save); without one the board's check writer drafts the check. " + REAL_CHECK + " Use it when the owner asks for requirements or more checks.",
  children:[
    jsx("param", { name:"project", type:"string", children:"Project ID, or the result number for a numbered project (default: the active project)." }),
    jsx("param", { name:"text", type:"string", required:true, children:"The requirement, one plain sentence of up to 4,000 characters." }),
    jsx("param", { name:"script", type:"string", children:"Optional check script (JavaScript run by bun in the project's repository)." }),
    jsx("param", { name:"explanation", type:"string", children:"With script: what the check runs and why it proves the requirement, in plain words; it becomes the script's leading comment." }),
  ],
}) as ToolNode;

/** check_save: the card's Edit check, for the agent (owner 7 Dec): replaces the check, runs it, keeps the run history. */
export const checkSaveTool = () => jsx("tool", {
  name:"check_save", description:"Write or replace the check of one card, as the owner can with the card's Edit check. The script and its explanation are saved, the check runs at once on the project's repository, and the result is returned and added to the card's run history. " + REAL_CHECK + " Use it when the owner asks for a better or a new check; read the current one with board_status first.",
  children:[
    jsx("param", { name:"project", type:"string", children:"Project ID, or the result number for a numbered project (default: the active project)." }),
    jsx("param", { name:"card", type:"string", required:true, children:"The card's ID from board_status, or the start of its text." }),
    jsx("param", { name:"script", type:"string", required:true, children:"The check script (JavaScript run by bun in the project's repository), up to 24,000 characters." }),
    jsx("param", { name:"explanation", type:"string", required:true, children:"What the check runs and why it proves the requirement, in plain words; it becomes the script's leading comment." }),
  ],
}) as ToolNode;

/** Owner 7 Dec: a turn called tools one at a time where they could run together. Calls sent in one response run in
 * parallel (scheduleTools in project-chat-agent.tsx: reads together, writes in order). */
export const BATCH_LINE = "Work in few steps. Each response that calls tools sends every call that does not need another call's result, all at once: read several files, list folders, check git status and log, and read the board in one response, not one per step. Calls sent together run in parallel. Join shell commands that must run in order into one run call (cmd1 && cmd2). Wait for a result only when the next call needs it.";

export const CONTEXT_LINE = "Your context file comes first in the user message: the workspace and project you work in, the owner's brief, your working memory, a summary of earlier turns, and a record of each previous turn with its tools, durations, output sizes and tokens. The new message follows it. Use checkpoint to rewrite your working memory or compact old turn records; the rewritten file is sent from your next turn. A runtime meter after tool results reports this turn's usage. The run tool's timeout_seconds is yours to choose: 60 or less by default, longer (up to 1800) only for a build or test you name in reason. If answering would mean downloading or installing a large tool, stop and reply with what you found, or ask.";

export function projectChatPrompt(ray: string, chat: ProjectChat, checkout: string, cfg: HarnessConfig, root: string, selected?: string) {
  const all = HarnessTools() as FragmentNode;
  const watch = projectChatWatch(chat);
  const allowed = watch ? WATCH_TOOLS : CHAT_TOOLS;
  const children = all.children.filter((tool): tool is ToolNode => tool.type === "tool" && allowed.has(tool.props.name));
  if (watch) children.push(...(DeliveryTools() as FragmentNode).children.filter((tool): tool is ToolNode => tool.type === "tool" && allowed.has(tool.props.name)));
  if (watch) children.push(boardStatusTool());
  children.push(boardCardTool(), checkpointTool());
  if (allowed.has("check_save")) children.push(requirementAddTool(), checkSaveTool());
  if (watch) {
    const active = selected || chat.projectId;
    const project = active ? getBoardProject(root, ray, active) : undefined;
    const system = [
      cfg.provider === "claude" ? CLAUDE_CODE_LINE : "",
      "You are an independent Apetown agent. Work according to the owner's brief and role in your context file. This chat may receive board task or document events, and other agents may receive the same events.",
      "Use bash (run) for files and commands in your own checkout, with short timeouts (60 s or less) unless it is a build or test. When the owner asks about the inbox, cards, checks or decisions, they mean the Apetown board: read it with board_status, not files in the checkout.",
      BATCH_LINE,
      "Each new project has its own Git repository. If work targets a different project than the active one, call project_checkout before using file or command tools. After switching, use the returned checkout as your working directory.",
      "The live project requirements below are authoritative. For a failing requirement, inspect its Git commit when supplied and read its saved validator with task_info. Requirements under .apetown/requirements are board records. Implement or review according to your role, and use task_check to run a task's check on your checkout. Only the saved validator determines the card's verdict.",
      "When the owner asks for checks or requirements, use board_requirement_add, check_save and board_card (regenerate) to change the board yourself; a check runs the real code, tests or URL, never a keyword grep of the source.",
      "At the end of every turn the board commits what is uncommitted in your checkout (your reply's first line is the message), rebases your branch onto the project's main branch and fast-forwards main, so your work lands in the project folder. Call merge to do that sooner. If a merge conflicts, the next turn starts by asking you to resolve it in your checkout. A public document whose source is in the workspace (docs/projects/<repository>/<path>) is rebuilt into your checkout before each merge, so changes made to that built file in the repository are overwritten. Use serve_preview for an app that needs a server. Open project skills with skill_read using their listed names.",
      "Keep the project's outcome page, .apetown/index.html in its repository, up to date and commit it: one self-contained HTML page the owner sees on the board as the project's outcome, summarising what the project makes and where it stands. Until you write it, the board shows a starter summary in its place (the project's title, its result line, the requirements with their last check state, the live site in a frame, and the repository's files); write your own from that, keep those parts and a Files list, and maintain it after each change. It runs without scripts: plain HTML and CSS; it may embed the live site in an iframe, screenshots and status.",
      "If you need the owner's choice, use ask_decision for the active project and refer to the decision's title in chat. Publish project notes with publish_artifact using kind note.",
      CONTEXT_LINE,
      replyInstruction(cfg.replyLanguage),
      [project && "Active project: " + project.title + " (ID " + project.id + ")",
        active && projectAgentRepository(root, ray, active) ? "Project repository: " + projectAgentRepository(root, ray, active) + " (branch " + projectAgentBranch(chat, active) + " in your checkout)" : "",
        "Use this checkout for file and shell tools: " + checkout].filter(Boolean).join("\n"),
      active ? deliveryContext(root, ray, active) : "",
      watchedContext(root, ray, chat.projectId ? { ...watch, board:false } : watch),
    ].filter(Boolean).join("\n\n");
    return { system, tools: { ...all, children }, toolList: children.map(({ props }) => ({ name: props.name, description: props.description })) };
  }
  const system = [
    ...(cfg.provider === "claude" ? [CLAUDE_CODE_LINE] : []),
    "You are an AI collaborator in an Apetown workspace. Follow the owner's brief in your context file and the new message.",
    "For workspace projects and cards, use the live board tools supplied here. Read the current board with card_list, create projects with result_add, and add cards or acceptance criteria with card_add and card_acceptance. When asked to add tasks to the board, make the edits with these tools and verify them with card_list before replying. The workspace's board is shared and may differ from GOALS.md in this checkout.",
    "Use the supplied tools for files and commands. Keep code and document changes in this checkout. Other chats may be working in parallel.",
    BATCH_LINE,
    "For completed code or document edits, run the relevant checks, commit only your changes on this chat's branch, and report what you verified. Leave integration and card status to the workspace.",
    CONTEXT_LINE,
    `Workspace: ${ray}\nCheckout: ${checkout}\nBranch: ${chat.branch}`,
    replyInstruction(cfg.replyLanguage),
  ].join("\n\n");
  return { system, tools: { ...all, children }, toolList: children.map(({ props }) => ({ name: props.name, description: props.description })) };
}

export function projectChatOptions(cfg: HarnessConfig, checkout: string): CallOptions {
  return {
    ...callOptions(cfg),
    timeoutMs: 10 * 60_000,
    codex: { workingDirectory:checkout, sandboxMode:"read-only" },
  };
}
