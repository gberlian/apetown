/** Every project shows a result page from day one (owner 7 Dec; "Result", not "Summary", owner 8 Dec). Until the project's agent writes its own
 * .apetown/index.html, the board serves this starter in its place: the project's title, its result line, the
 * requirement cards with their last check state, the live preview in a frame when one is set, and the repository's
 * files. It is generated on each request, so it always shows the current states, and nothing is written into the
 * repository (an untracked file there would stop the agent's work from being integrated).
 *
 * The board shows summary pages as its own origin (OUTCOME_POLICY): a framed site that only allows the board as its
 * parent (frame-ancestors), such as apetown.space, then loads inside them. The starter's status line is filled on load
 * from the project's status endpoint (project-status.ts), the same way a project's own page can do it. */
import { createHash } from "node:crypto";
import { boardTasks, taskColumn, type BoardTask } from "./board-tasks.ts";
import { taskWord } from "./card-lane.ts";
import { OUTCOME_PAGE, OUTCOME_POLICY, getBoardProject, projectCodeRepository, projectPreviewSettings, projectPreviewUrl, repositoryPreviews } from "./delivery-projects.ts";


const esc = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function state(task: BoardTask & { checking?: boolean }) {
  const lane = taskColumn(task);
  if (lane !== "Inbox") return lane;
  return taskWord(task) || "Inbox";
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
  const statusUrl = "/api/rays/" + encodeURIComponent(ray) + "/projects/" + encodeURIComponent(id) + "/status";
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
dl#status { display:grid; grid-template-columns:max-content minmax(0,1fr); gap:3px 14px; margin:14px 0 0; }
dl#status:empty { display:none; } dl#status dt { color:var(--mute); } dl#status dd { margin:0; min-width:0; overflow-wrap:anywhere; }
</style></head><body>
<h1>${esc(m.title)}</h1>
${m.result ? `<p>${esc(m.result)}</p>` : ""}${m.purpose ? `<p class="mute">${esc(m.purpose)}</p>` : ""}
<dl id="status"></dl>
<h2 id="req-head" hidden>Requirements</h2><ul id="requirements"></ul>
<script>
// Owner 8 Dec: the result page is live parts, not written prose. Status and requirements come from the board on load
// (GET ${esc(statusUrl)}) and every 30 s after.
const n = x => x.toLocaleString("en-GB");
const day = iso => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const el = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
function render(s) {
  const rows = [];
  if (s.package?.version) rows.push(["Version", (s.package.name ? s.package.name + " " : "") + s.package.version +
    (s.package.published ? " · npm " + (s.package.published.version || (s.package.published.checkedAt ? "not published" : "checking")) : "")]);
  if (s.commit) rows.push(["Latest commit", (s.commit.subject.length > 110 ? s.commit.subject.slice(0, 109) + "…" : s.commit.subject) + " · " + day(s.commit.at)]);
  if (s.documents) rows.push(["Documents", n(s.documents.count) + " · " + n(s.documents.words) + " words"]);
  for (const x of s.services) rows.push([new URL(x.url).host, x.status === null ? (x.checkedAt ? "down" : "checking") : x.status + (x.ok ? " up" : "")]);
  if (s.requirements.total) rows.push(["Checks", s.requirements.passing + " passing · " + s.requirements.failing + " failing · " + s.requirements.inbox + " not checked"]);
  document.getElementById("status").replaceChildren(...rows.flatMap(([k, v]) => [el("dt", k), el("dd", v)]));
  const word = { passing: ["Passing", "pass"], failing: ["Failing", "fail"], inbox: ["No check yet", "wait"] };
  document.getElementById("req-head").hidden = !s.requirements.cards.length;
  document.getElementById("requirements").replaceChildren(...s.requirements.cards.map(c => {
    const [w, cls] = word[c.lane] || word.inbox, li = el("li", ""), state = el("span", w, cls);
    if (c.at) state.append(" ", el("small", day(c.at)));
    li.append(el("span", c.text), state); return li;
  }));
}
const load = () => fetch(${JSON.stringify(statusUrl)}, { cache: "no-store" }).then(r => r.json()).then(render).catch(() => {});
load(); setInterval(load, 30_000);
</script>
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
