import type { ProjectChat } from "./project-chats.ts";
import type { CallOptions } from "jsx-ai";
import { callOptions, CLAUDE_CODE_LINE, type HarnessConfig } from "./provider.ts";
import { replyInstruction } from "./reply-language.ts";
import { HarnessTools } from "./tools.tsx";

export const CHAT_BOARD_TOOLS = new Set(["card_list", "result_add", "card_add", "card_acceptance"]);
export const CHAT_TOOLS = new Set(["read_file", "list_dir", "write_file", "edit_file", "run", "web_fetch", "skill_read", "view_image", ...CHAT_BOARD_TOOLS]);

type ToolNode = { props: { name: string; description: string } };
export function projectChatPrompt(ray: string, chat: ProjectChat, checkout: string, cfg: HarnessConfig) {
  const all = HarnessTools() as unknown as { children: ToolNode[] };
  const children = all.children.filter(tool => CHAT_TOOLS.has(tool.props.name));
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
  return { ...callOptions(cfg), timeoutMs: 10 * 60_000, codex: { workingDirectory: checkout } };
}
