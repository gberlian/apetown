/** Owner 7 Dec: every agent's checkout belongs to its project's repository. Lists the chats whose checkout does not
 * (dry run), and with --apply backs up each chat's record and context file, sets the old checkout aside (renamed, its
 * branch and edits kept) and makes a new checkout from the project's repository.
 *   bun src/migrate-chat-checkouts.ts <rays root> <workspace> [--apply] */
import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import path from "node:path";
import { CHAT_ID, checkoutOfRepository, getProjectChat, prepareProjectCheckout, projectAgentCheckout, projectAgentRepository, projectChatActiveProject, samePath } from "./harness/project-chats.ts";

export async function migrateChatCheckouts(root: string, ray: string, apply: boolean) {
  const chats = path.join(root, ray, ".board", "harness", "chats");
  const out: { chat: string; project: string; repository: string; checkout: string; moved: boolean }[] = [];
  let ids: string[] = [];
  try { ids = readdirSync(chats).filter(id => CHAT_ID.test(id)); } catch {}
  const backup = path.join(root, ray, ".board", "harness", "backup", "checkouts-" + new Date().toISOString().replace(/[-:]/g, "").replace(/\..*/, ""));
  for (const id of ids) {
    let chat;
    try { chat = getProjectChat(root, ray, id); } catch { continue; }
    const project = projectChatActiveProject(chat);
    if (!project) continue;
    const repository = projectAgentRepository(root, ray, project);
    const checkout = projectAgentCheckout(root, ray, chat, project);
    if (!repository || !existsSync(checkout) || samePath(repository, checkout) || checkoutOfRepository(checkout, repository)) continue;
    if (apply) {
      mkdirSync(path.join(backup, id), { recursive: true });
      for (const file of ["chat.json", "context.md"]) {
        const from = path.join(chats, id, file);
        if (existsSync(from)) copyFileSync(from, path.join(backup, id, file));
      }
      await prepareProjectCheckout(root, ray, chat, project);
    }
    out.push({ chat: id, project, repository, checkout, moved: apply && checkoutOfRepository(checkout, repository) });
  }
  return out;
}

if (import.meta.main) {
  const [root, ray, flag] = process.argv.slice(2);
  if (!root || !ray) { console.error("usage: bun src/migrate-chat-checkouts.ts <rays root> <workspace> [--apply]"); process.exit(2); }
  for (const row of await migrateChatCheckouts(root, ray, flag === "--apply")) console.log(JSON.stringify(row));
}
