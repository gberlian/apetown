import { projectChatWatch, type ProjectChat } from "./project-chats.ts";
import type { CallOptions, ExtractedMessage, FragmentNode, ToolNode } from "jsx-ai";
import { jsx } from "jsx-ai/jsx-runtime";
import { callOptions, CLAUDE_CODE_LINE, type HarnessConfig } from "./provider.ts";
import { replyInstruction } from "./reply-language.ts";
import { DeliveryTools, HarnessTools } from "./tools.tsx";
import { deliveryContext, getBoardProject } from "../delivery-projects.ts";
import { watchedContext } from "../agent-watch.ts";

export const CHAT_BOARD_TOOLS = new Set(["card_list", "result_add", "card_add", "card_acceptance"]);
export const CHAT_TOOLS = new Set(["read_file", "list_dir", "write_file", "edit_file", "run", "web_fetch", "skill_read", "view_image", ...CHAT_BOARD_TOOLS]);

export const DELIVERY_TOOLS = new Set(["read_file", "list_dir", "write_file", "edit_file", "run", "web_fetch", "skill_read", "view_image", "screenshot", "publish_artifact", "serve_preview", "ask_decision", "decision_answer_read"]);
export const WATCH_TOOLS = new Set([...DELIVERY_TOOLS, "project_checkout", "task_info", "task_check", "watched_document"]);
export const LEAN_TOOLS = new Set([
  "run", "project_checkout", "task_info", "task_check", "publish_artifact", "serve_preview",
  "ask_decision", "decision_answer_read", "watched_document", "skill_read", "view_image",
]);

export function projectChatRequest(
  system: string, tools: FragmentNode, messages: readonly ExtractedMessage[], memory = "",
) {
  return jsx("prompt", { children: [
    jsx("system", { children:system }),
    tools,
    ...(memory ? [jsx("message", { role:"user", children:"[Agent working memory]\n" + memory })] : []),
    ...messages.map(message => jsx("message", {
      role:message.role, toolCalls:message.toolCalls, toolCallId:message.toolCallId, toolName:message.toolName,
      isError:message.isError, attachments:message.attachments, children:message.content,
    })),
  ] });
}

export function projectChatPrompt(ray: string, chat: ProjectChat, checkout: string, cfg: HarnessConfig, root: string, selected?: string) {
  const all = HarnessTools() as FragmentNode;
  const watch = projectChatWatch(chat);
  const lean = watch && chat.harness === "lean";
  const allowed = lean ? LEAN_TOOLS : watch ? WATCH_TOOLS : CHAT_TOOLS;
  const children = all.children.filter((tool): tool is ToolNode => tool.type === "tool" && allowed.has(tool.props.name));
  if (watch) {
    children.push(...(DeliveryTools() as FragmentNode).children.filter((tool): tool is ToolNode => tool.type === "tool" && allowed.has(tool.props.name)));
    if (lean) children.push(jsx("tool", {
      name:"checkpoint", description:"Replace your working memory for this chat. Optionally replace bulky output from earlier tool steps with short completion records.",
      children:[
        jsx("param", { name:"memory", type:"string", required:true, children:"Working notes to carry forward. Up to 12,000 characters." }),
        jsx("param", { name:"compact_prior_results", type:"boolean", children:"Compact earlier tool results in this turn once your notes cover their evidence." }),
      ],
    }) as ToolNode);
    const active = selected || chat.projectId;
    const project = active ? getBoardProject(root, ray, active) : undefined;
    const system = [
      cfg.provider === "claude" ? CLAUDE_CODE_LINE : "",
      ...(lean ? [
        "You are an Apetown collaborator. The owner's messages and project requirements are your brief. Use bash from the active checkout and choose a timeout for each command if needed.",
        "The board controls verified status. Read a saved validator with task_info, and use task_check to verify and deliver a committed change. Board tools manage decisions, artifacts and previews. Use project_checkout if you need to work on another watched project.",
        "The runtime meter reports usage. Checkpoint saves working notes and can compact earlier tool output. A compacted result still records what ran and whether it succeeded.",
      ] : [
        "You are an independent Apetown agent. Work according to the owner's role and instructions. This chat may receive board task or document events, and other agents may receive the same events.",
        "Use the supplied tools for file edits, commands, and board actions. Work in your own checkout. Send independent reads together. Request dependent tools in later steps after the results you need.",
        "Each new project has its own Git repository. If work targets a different project than the active one, call project_checkout before using file or command tools. After switching, use the returned checkout as your working directory.",
        "The live project requirements below are authoritative. For a failing requirement, inspect its Git commit when supplied and read its saved validator with task_info. Requirements under .apetown/requirements are board records. Implement or review according to your role, commit the deliverable changes, and use task_check on your checkout. Only the saved validator determines the card's verdict.",
        "Use task_check to deliver the passing commit. Publish the primary Markdown or HTML file to identify what the board should render, or use serve_preview for an app that needs a server. Open project skills with skill_read using their listed names.",
        "If you need the owner's choice, use ask_decision for the active project and refer to the decision's title in chat. Publish project notes with publish_artifact using kind note.",
      ]),
      watch.role ? "Role: " + watch.role : "", watch.system,
      replyInstruction(cfg.replyLanguage),
      [project && "Active project: " + project.title + " (ID " + project.id + ")", "Use this checkout for file and shell tools: " + checkout].filter(Boolean).join("\n"),
      active ? deliveryContext(root, ray, active) : "",
      watchedContext(root, ray, chat.projectId ? { ...watch, board:false } : watch),
    ].filter(Boolean).join("\n\n");
    return { system, tools: { ...all, children }, toolList: children.map(({ props }) => ({ name: props.name, description: props.description })) };
  }
  const system = [
    ...(cfg.provider === "claude" ? [CLAUDE_CODE_LINE] : []),
    "You are an AI collaborator in an Apetown workspace. Follow the user's messages in this chat.",
    "For workspace projects and cards, use the live board tools supplied here. Read the current board with card_list, create projects with result_add, and add cards or acceptance criteria with card_add and card_acceptance. When asked to add tasks to the board, make the edits with these tools and verify them with card_list before replying. The workspace's board is shared and may differ from GOALS.md in this checkout.",
    "Use the supplied tools for files and commands. Keep code and document changes in this checkout. Other chats may be working in parallel.",
    "For completed code or document edits, run the relevant checks, commit only your changes on this chat's branch, and report what you verified. Leave integration and card status to the workspace.",
    `Workspace: ${ray}\nCheckout: ${checkout}\nBranch: ${chat.branch}`,
    ...(chat.card ? [`Project: ${chat.card.project}\nCard: ${chat.card.title}\nAcceptance criteria: ${chat.card.acceptance || "None specified"}`] : []),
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
