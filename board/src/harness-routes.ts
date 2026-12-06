/** Routes for projects that run on the built-in harness (.board/harness.json): chat, pause, model and the requests
 * behind a turn. A project without harness.json falls through to the board's note-based chat. */
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { codexModels } from "./harness/codex-models.ts";
import { CODEX_DEFAULT, CLAUDE_DEFAULT, readConfig } from "./harness/provider.ts";
import { hasDeliveryProjects } from "./delivery-projects.ts";

const ROUTE = /^\/api\/(?:rays|board\/project)\/([a-z0-9][a-z0-9-]{0,63})\/(chat|wake|model|requests|harness-context)$/;
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "cache-control": "no-store" } });
export const harnessFile = (root: string, ray: string) => path.join(root, ray, ".board", "harness.json");
export const isHarnessProject = (root: string, ray: string) => existsSync(harnessFile(root, ray));

/** Models a project may pick without a relay catalog; RAY_BOARD_MODELS lists others (comma separated). */
async function models(provider: string) {
  const extra = (process.env.RAY_BOARD_MODELS ?? "").split(",").map(x => x.trim()).filter(Boolean);
  const base = provider === "codex" ? [CODEX_DEFAULT] : ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"];
  const catalog = provider === "codex" ? await codexModels() : [];
  const entries = new Map([...base, ...extra].filter(id => provider === "codex" ? !/^claude/i.test(id) : /^claude/i.test(id)).map(id => [id, { id, name: id }]));
  for (const model of catalog) entries.set(model.id, model);
  return [...entries.values()];
}
export async function projectModelOptions(provider: string, saved: unknown) {
  const list = await models(provider);
  if (typeof saved === "string" && saved && !list.some(x => x.id === saved)) list.unshift({ id: saved, name: saved });
  return list;
}
function turns(root: string, ray: string): any[] {
  try { return readFileSync(path.join(root, ray, ".board", "harness", "turns.jsonl"), "utf8").split(/\r?\n/).flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } }); }
  catch { return []; }
}

/** `trusted` is true when a POST came from a page this board served with a valid page token. */
export async function handleHarnessRoutes(req: Request, root: string, names: string[], trusted: boolean, decisions?: { list(rays?: string[]): any[] }): Promise<Response | null> {
  const url = new URL(req.url), m = ROUTE.exec(url.pathname);
  if (!m) return null;
  const ray = m[1]!, route = m[2]!;
  if (!names.includes(ray)) return json({ error: "not found" }, 404);
  const harness = isHarnessProject(root, ray);
  if (req.method === "POST" && !trusted && (harness || route !== "chat")) return json({ error: "Forbidden" }, 403);
  if (route === "wake") {
    if (req.method !== "POST") return json({ error: "POST required" }, 405);
    const body = await req.json().catch(() => null);
    if (typeof body?.paused !== "boolean") return json({ error: "paused must be true or false" }, 400);
    const flag = harness ? path.join(root, ray, ".board", "harness-paused") : path.join(root, ray, ".no-wake");
    try { if (body.paused) writeFileSync(flag, "paused from the board " + new Date().toISOString() + "\n"); else rmSync(flag, { force: true }); }
    catch { return json({ error: "could not save" }, 500); }
    return json({ paused: body.paused });
  }
  if (route === "model") {
    if (!harness) return req.method === "GET" ? json({ live: null, saved: "default", models: [] }) : json({ error: "This project has no harness" }, 409);
    let cfg: any = {};
    try { cfg = JSON.parse(readFileSync(harnessFile(root, ray), "utf8")); } catch {}
    const list = await projectModelOptions(cfg.provider === "codex" ? "codex" : "claude", cfg.model);
    if (req.method === "POST") {
      const choice = (await req.json().catch(() => null))?.model;
      if (choice !== "default" && !list.some(x => x.id === choice)) return json({ error: "Unknown model" }, 400);
      if (choice === "default") delete cfg.model; else cfg.model = choice;
      try { writeFileSync(harnessFile(root, ray), JSON.stringify(cfg, null, 2) + "\n"); } catch { return json({ error: "could not save" }, 500); }
    }
    const last = turns(root, ray).reverse().find(t => typeof t.model === "string" && t.model)?.model ?? null;
    return json({ live: last, defaultModel: cfg.provider === "codex" ? CODEX_DEFAULT : CLAUDE_DEFAULT, saved: typeof cfg.model === "string" && cfg.model ? cfg.model : "default", models: list, harness: true });
  }
  if (route === "harness-context") {
    // Exactly what the project's model reads on its next turn, section by section.
    if (req.method !== "GET") return json({ error: "GET required" }, 405);
    if (!harness) return json({ error: "not a harness project" }, 404);
    const { INSTRUCTION } = await import("./harness/runner.tsx");
    const { boardContext } = await import("./harness/context.ts");
    const { pending, combine } = await import("./harness/inbox.ts");
    const { HarnessTools } = await import("./harness/tools.tsx");
    const tools = (HarnessTools() as unknown as { children: Array<{ props: { name: string; description: string } }> }).children;
    const sections = [
      { title: "Instructions", text: INSTRUCTION },
      { title: "Planner tools", text: tools.map(({ props }) => props.name + " — " + props.description).join("\n") },
    ];
    for (const part of boardContext(root, ray).split(/^## (?=Workspace overview$|README\.md$|GOALS\.md$|Newest resume note|Resume note$|Decisions waiting|Worker tasks$|Roles$|Task planning$|Checks, port and services$|Skills |Status )/m)) {
      if (!part.trim()) continue;
      const nl = part.indexOf("\n");
      sections.push(nl < 0 ? { title: part.trim(), text: "" } : { title: part.slice(0, nl).trim(), text: part.slice(nl + 1).trim() });
    }
    const next = pending(root, ray);
    sections.push({ title: "Next message", text: next.length ? combine(next) : "(nothing waiting; your next chat message goes here)" });
    return json({ ray, chars: sections.reduce((a, x) => a + x.title.length + x.text.length, 0), sections });
  }
  if (route === "requests") {
    if (req.method === "POST") {
      if (!harness) return json({ error: "No harness trace" }, 404);
      const body = await req.json().catch(() => null);
      const turn = turns(root, ray).find(t => t.at === body?.turnId);
      if (!turn) return json({ error: "Turn unavailable" }, 404);
      const { inspectTurn } = await import("./harness/turn-trace.ts");
      return json({ turn: inspectTurn(root, ray, turn) });
    }
    if (req.method !== "GET") return json({ error: "GET required" }, 405);
    if (!harness) return json({ requests: [] });
    const from = url.searchParams.get("from") ?? "", to = url.searchParams.get("to");
    if (!Number.isFinite(Date.parse(from)) || (to && !Number.isFinite(Date.parse(to)))) return json({ error: "from and to must be times" }, 400);
    const { requestPrice } = await import("./chat-requests.ts");
    const a = Date.parse(from), b = to ? Date.parse(to) : Infinity, requests: any[] = [];
    for (const t of turns(root, ray)) {
      const s = Date.parse(t.at), e = s + (t.ms ?? 0);
      if (!((a >= s - 1000 && a <= e + 1000) || (s >= a && s < b))) continue;
      const u = t.usage ?? {}, cacheRead = u.cacheReadTokens ?? 0, cacheWrite = u.cacheWriteTokens ?? 0, output = (u.outputTokens ?? 0) + (t.provider === "codex" ? 0 : u.thinkingTokens ?? 0);
      const input = t.provider === "codex" ? Math.max(0, (u.inputTokens ?? 0) - cacheRead - cacheWrite) : u.inputTokens ?? 0;
      requests.push({ id: t.at, at: new Date(e).toISOString(), model: t.model ?? null, input, cacheRead, cacheWrite, output, total: input + cacheRead + cacheWrite,
        tools: (t.steps ?? []).flatMap((x: any) => (x.tools ?? []).map((y: any) => y.name)), text: !!t.answer, reply: String(t.answer ?? "").slice(0, 600),
        ...requestPrice(t.model ?? null, input, cacheRead, cacheWrite, output, {}),
        toolInputs: (t.steps ?? []).flatMap((x: any) => (x.tools ?? []).map((y: any) => ({ name: y.name, summary: String(y.args ?? "").slice(0, 160) }))) });
    }
    return json({ requests, harness: true });
  }
  // chat
  if (!harness || url.searchParams.get("legacy") === "1") return null;
  if (req.method === "GET") {
    if (url.searchParams.has("earlier")) { const { earlierConversation } = await import("./harness/chat-view.ts"); return json(earlierConversation(root, ray)); }
    const { harnessChat } = await import("./harness/chat-view.ts");
    const { withDecisions } = await import("./chat-decisions.ts");
    return json(withDecisions(harnessChat(root, ray), decisions?.list([ray]) ?? []));
  }
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
  if (readConfig(root, ray)?.workflow === "delivery" || hasDeliveryProjects(root, ray)) return json({ error: "Open a project agent's chat to send a message." }, 409);
  const text = (await req.json().catch(() => null))?.text;
  if (typeof text !== "string" || !text.trim() || text.length > 16000 || text.includes("\0")) return json({ error: "invalid message" }, 400);
  // scripts/verify-chat.ts sends a probe through the real page. It travels the whole send path but is recorded in
  // probes.jsonl instead of the inbox, so it never starts an agent turn.
  if (/^verify-chat probe \S+ [0-9a-f]{6}$/.test(text.trim())) {
    const { harnessDir } = await import("./harness/inbox.ts");
    const { appendFileSync, mkdirSync } = await import("node:fs");
    mkdirSync(harnessDir(root, ray), { recursive: true });
    appendFileSync(path.join(harnessDir(root, ray), "probes.jsonl"), JSON.stringify({ at: new Date().toISOString(), text: text.trim() }) + "\n");
    return json({ ok: true, mode: "harness", message: "Sent · probe recorded" }, 202);
  }
  const { enqueue, pending } = await import("./harness/inbox.ts");
  enqueue(root, ray, { at: new Date().toISOString(), kind: "owner", text });
  let busy = false;
  try {
    const { runTurn, isRunning } = await import("./harness/runner.tsx");
    busy = isRunning(ray); if (!busy) void runTurn(root, ray);
  } catch { return json({ ok: true, mode: "harness", message: "Queued · the harness needs Bun to run" }, 202); }
  return json({ ok: true, mode: "harness", message: busy ? `Queued · joins the next turn (${pending(root, ray).length} waiting)` : "Sent · the harness is working on it" }, 202);
}

/** Every 10 s, run a turn for each harness project with something in its inbox (Bun only: the harness is JSX). */
export function startHarness(root: string): void {
  if (!(globalThis as any).Bun) return;
  void import("./harness/runner.tsx").then(h => h.startHarnessLoop(root)).catch(e => console.error("harness loop failed:", e));
}
