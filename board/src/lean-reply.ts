// Lean replies (owner 29 Nov 15:10): a question typed on the board is answered by a short one-shot Claude call
// that carries only the project's board context, not the working session's whole history (150k-400k tokens a call).
// Orders still go to the working session. The context is built in a fixed order with no timestamps, so unchanged
// files give byte-identical prompts and the provider's prompt cache hits.
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const read = (p: string) => { try { return readFileSync(p, "utf8").replace(/\r\n/g, "\n"); } catch { return ""; } };
const newest = (dir: string, re: RegExp) => { try { return readdirSync(dir).filter(f => re.test(f)).sort().reverse(); } catch { return []; } };

function firstSentences(dir: string, max: number): string[] {
  return newest(dir, /^\d{4}-\d{2}-\d{2}.*\.md$/).slice(0, max).map(f => {
    const t = read(path.join(dir, f));
    const title = /^#\s+(.+)$/m.exec(t)?.[1]?.trim() ?? f.replace(/\.md$/, "");
    const body = t.split("\n").filter(l => l.trim() && !l.startsWith("#")).join(" ");
    const first = /^(.{0,300}?[.!?])(\s|$)/.exec(body)?.[1] ?? body.slice(0, 300);
    return `- ${title}: ${first}`;
  });
}
function section(md: string, heading: RegExp): string {
  const lines = md.split("\n"), i = lines.findIndex(l => /^#{1,3}\s/.test(l) && heading.test(l));
  if (i < 0) return "";
  const level = /^#+/.exec(lines[i])![0].length;
  const end = lines.findIndex((l, j) => j > i && new RegExp(`^#{1,${level}}\\s`).test(l));
  return lines.slice(i, end < 0 ? undefined : end).join("\n").trim();
}

/** Stable project context: GOALS.md, the newest resume note's head, README status, newest insights and decisions. */
export function buildContext(rayDir: string): { text: string; tokens: number } {
  const resume = newest(path.join(rayDir, "plans"), /^\d{4}-\d{2}-\d{2}-resume\.md$/)[0];
  const parts = [
    "# GOALS.md\n" + read(path.join(rayDir, "GOALS.md")).trim(),
    resume ? `# Newest resume note (${resume})\n` + read(path.join(rayDir, "plans", resume)).split("\n").slice(0, 120).join("\n").trim() : "",
    "# README status\n" + section(read(path.join(rayDir, "README.md")), /where things stand|status/i),
    "# Newest insights\n" + firstSentences(path.join(rayDir, "insights"), 20).join("\n"),
    "# Newest decisions\n" + firstSentences(path.join(rayDir, "decisions"), 20).join("\n"),
  ].filter(p => p.trim());
  const text = parts.join("\n\n") + "\n";
  return { text, tokens: Math.ceil(text.length / 4) };
}

const ORDER = /^(please\s+)?(make|build|fix|add|remove|delete|change|restart|start|stop|run|deploy|push|publish|write|create|rename|move|set|turn|switch|apply|merge|commit|update|open|close|send|queue|do|implement|redesign|clean|kill|install|pause|resume|let'?s|go)\b/i;
const ORDER_ANYWHERE = /\b(should|must|need to|needs to|has to|i want|we want|make sure|don'?t|never|always)\b/i;
const QUESTION = /\?\s*$|^(what|where|why|when|who|which|how|is|are|was|were|did|does|do we|do you|can|could|has|have|status)\b/i;

/** "question" is answered from the context; "order" goes to the working session (owner: questions are orders,
 * so "did we X?" / "why not X?" / "where is X?" about undone work count as orders). */
export function classify(message: string): "question" | "order" {
  const m = message.trim();
  if (!m || m.length > 600 || m.split("\n").length > 6) return "order";
  if (ORDER.test(m) || ORDER_ANYWHERE.test(m)) return "order";
  if (/^(did we|why (not|didn'?t|don'?t|isn'?t|aren'?t)|where (is|are|do i see)|can you|could you|will you|would you)\b/i.test(m)) return "order";
  return QUESTION.test(m) ? "question" : "order";
}

export type LeanAnswer = { text: string; inputTokens: number; cacheReadTokens: number; cacheWriteTokens: number; costUsd: number; contextTokens: number };
export type LeanOptions = { claudeExe?: string; model?: string; timeoutMs?: number; now?: () => Date };
const RULES = "You answer the owner's question about this project from the project context below only. " +
  "At most 5 short plain lines, no file paths, commit hashes or tool names. Name the result (goal) it concerns. " +
  "If the context does not hold the answer, say so in one line and say the working session will be asked.\n\n";

/** One-shot, tool-less Claude call in an empty folder: no hooks, CLAUDE.md files or session history. */
export async function answer(rayDir: string, message: string, opts: LeanOptions = {}): Promise<LeanAnswer> {
  const ctx = buildContext(rayDir);
  const work = mkdtempSync(path.join(tmpdir(), "lean-reply-"));
  try {
    const sys = path.join(work, "system.md");
    writeFileSync(sys, RULES + ctx.text);
    const proc = Bun.spawn([opts.claudeExe ?? "claude", "-p", message, "--output-format", "json", "--model", opts.model ?? "haiku",
      "--tools", "", "--setting-sources", "local", "--no-session-persistence", "--system-prompt-file", sys],
      { cwd: work, stdout: "pipe", stderr: "pipe", stdin: "ignore", windowsHide: true });
    const timer = setTimeout(() => proc.kill(), opts.timeoutMs ?? 150_000);
    const [out, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
    clearTimeout(timer);
    if (code !== 0) throw new Error(`claude exited ${code}`);
    const j = JSON.parse(out);
    if (j.is_error || typeof j.result !== "string" || !j.result.trim()) throw new Error("claude returned no answer");
    const u = j.usage ?? {};
    return { text: j.result.trim(), inputTokens: u.input_tokens ?? 0, cacheReadTokens: u.cache_read_input_tokens ?? 0,
      cacheWriteTokens: u.cache_creation_input_tokens ?? 0, costUsd: j.total_cost_usd ?? 0, contextTokens: ctx.tokens };
  } finally { rmSync(work, { recursive: true, force: true }); }
}

export function record(rayDir: string, row: Record<string, unknown>) {
  const dir = path.join(rayDir, ".board");
  mkdirSync(dir, { recursive: true });
  appendFileSync(path.join(dir, "lean-chat.jsonl"), JSON.stringify(row) + "\n");
}

/** Lean replies are on unless the project holds a `.no-lean-replies` file. */
export const leanEnabled = (rayDir: string) => !existsSync(path.join(rayDir, ".no-lean-replies"));
