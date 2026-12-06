/** Every project shows a summary page from day one (owner 7 Dec). Until the project's agent writes its own
 * .apetown/index.html, the board serves this starter in its place: the project's title, its result line, the
 * requirement cards with their last check state, the live preview in a frame when one is set, and the repository's
 * files. It is generated on each request, so it always shows the current states, and nothing is written into the
 * repository (an untracked file there would stop the agent's work from being integrated).
 *
 * Summary pages run without scripts (OUTCOME_POLICY), so the board can show them as its own origin: a framed site that
 * only allows the board as its parent (frame-ancestors), such as apetown.space, then loads inside them. */
import { createHash } from "node:crypto";
import { boardTasks, taskColumn, type BoardTask } from "./board-tasks.ts";
import { OUTCOME_PAGE, OUTCOME_POLICY, getBoardProject, projectCodeRepository, projectPreviewSettings, projectPreviewUrl, repositoryPreviews } from "./delivery-projects.ts";


const esc = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function state(task: BoardTask & { checking?: boolean }) {
  if (task.verdict) return taskColumn(task) === "Passing" ? "Passing" : "Failing";
  if (task.question) return "Needs detail";
  if (task.error) return "Check failed to write";
  return "Waiting for a check";
}
function when(iso: string | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  return isNaN(+d) ? "" : d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** What the starter shows; its hash is the page's version, so the board reloads the frame only when this changes. */
function starterModel(root: string, ray: string, id: string, host: string) {
  const project = getBoardProject(root, ray, id);
  const tasks = boardTasks(root, ray, id);
  const named = projectPreviewUrl(root, ray, id), port = projectPreviewSettings(root, ray, id).port;
  let live = named;
  if (named) {
    // A local address follows the host the board is opened on, as the board's own preview does.
    const url = new URL(named);
    if (["127.0.0.1", "localhost"].includes(url.hostname) && host) { url.hostname = host; live = url.href; }
  } else if (port && host) live = "http://" + host + ":" + port + "/";
  const repo = projectCodeRepository(root, ray, id);
  const files = repo ? repositoryPreviews(repo).map(file => file.name).filter(name => name !== OUTCOME_PAGE) : [];
  return {
    title: project.title, result: project.expectations?.[0] ?? "", purpose: project.purpose ?? "",
    cards: tasks.map(task => ({ text: task.text, state: state(task), at: (task.runs?.at(-1) ?? task.verdict)?.at })),
    live, files,
  };
}

export function starterVersion(root: string, ray: string, id: string, host = "") {
  return "s" + createHash("sha1").update(JSON.stringify(starterModel(root, ray, id, host))).digest("hex").slice(0, 12);
}

export function starterOutcomePage(root: string, ray: string, id: string, host = "") {
  const m = starterModel(root, ray, id, host);
  const base = "/api/rays/" + encodeURIComponent(ray) + "/projects/" + encodeURIComponent(id) + "/preview/";
  const cls = (s: string) => s === "Passing" ? "pass" : s === "Failing" ? "fail" : "wait";
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(m.title)}</title>
<style>
:root { color-scheme: light dark; --text:#1b1b1b; --mute:#6b6b6b; --rule:#e2e2e2; --pass:#1f7a3d; --fail:#b3261e; }
@media (prefers-color-scheme: dark) { :root { --text:#e8e8e8; --mute:#9a9a9a; --rule:#333; --pass:#6cc58a; --fail:#ff8a80; } }
body { margin:0; padding:20px clamp(14px,3vw,28px) 32px; font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif; color:var(--text); background:transparent; }
h1 { font-size:22px; line-height:1.25; margin:0 0 6px; }
h2 { font-size:15px; margin:22px 0 6px; }
p { margin:0 0 4px; max-width:72ch; }
.mute { color:var(--mute); }
ul { list-style:none; margin:0; padding:0; border-top:1px solid var(--rule); }
li { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:4px 14px; padding:8px 0; border-bottom:1px solid var(--rule); }
li small { color:var(--mute); font-variant-numeric:tabular-nums; }
.pass { color:var(--pass); } .fail { color:var(--fail); } .wait { color:var(--mute); }
.live { width:100%; height:min(62vh,560px); border:1px solid var(--rule); border-radius:6px; background:#fff; }
a { color:inherit; text-underline-offset:3px; }
</style></head><body>
<h1>${esc(m.title)}</h1>
${m.result ? `<p>${esc(m.result)}</p>` : ""}${m.purpose ? `<p class="mute">${esc(m.purpose)}</p>` : ""}
${m.cards.length ? `<h2>Requirements</h2><ul>${m.cards.map(card =>
    `<li><span>${esc(card.text)}</span><span class="${cls(card.state)}">${esc(card.state)}${card.at ? ` <small>${esc(when(card.at))}</small>` : ""}</span></li>`).join("")}</ul>` : ""}
${m.live ? `<h2><a href="${esc(m.live)}" target="_blank" rel="noopener noreferrer">${esc(new URL(m.live).host)}</a></h2>
<iframe class="live" title="${esc(m.title)}" src="${esc(m.live)}"></iframe>` : ""}
${m.files.length ? `<h2>Files</h2><ul>${m.files.map(name =>
    `<li><a href="${esc(base + name.split("/").map(encodeURIComponent).join("/"))}" target="_blank" rel="noopener">${esc(name)}</a></li>`).join("")}</ul>` : ""}
</body></html>
`;
  return new Response(html, { headers: {
    "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": OUTCOME_POLICY, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store",
  } });
}
