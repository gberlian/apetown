import { CHAT_MARKDOWN_JS } from "./session-chat-render.ts";
import { DOC_STYLE, DOC_RENDER_JS } from "./docs-page.ts";
import { NOTIFICATION_TAG } from "./decision-notifications.ts";
/** HTML for /board/projects and /board/p/<ray>. Same palette and type as /board: dense, few words. */
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

const HEAD = (title: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Barlow+Semi+Condensed:wght@400;500;600&family=Source+Serif+4:opsz,wght@8..60,400;8..60,600&display=swap" rel="stylesheet">
<style>::-webkit-scrollbar{width:10px;height:10px}::-webkit-scrollbar-track{background:transparent}::-webkit-scrollbar-thumb{background:var(--scrollbar);border-radius:8px;border:2px solid transparent;background-clip:padding-box}::-webkit-scrollbar-thumb:hover{background:var(--scrollbar-hover);background-clip:padding-box}*{scrollbar-width:thin;scrollbar-color:var(--scrollbar) transparent}${CSS}${DOC_STYLE}</style></head>`;

const CSS = `

* { box-sizing:border-box; }
[hidden] { display:none !important; }
html, body { margin:0; background:var(--ink); color:var(--text); font:400 calc(14px * var(--font-scale))/1.35 var(--font); font-variant-numeric:tabular-nums; }
a { color:inherit; }
button { font:inherit; color:var(--soft); background:transparent; border:1px solid var(--rule); border-radius:4px; padding:2px 9px; cursor:pointer; }
button:hover { background:var(--row); color:var(--text); }
nav.top { display:flex; gap:14px; align-items:center; padding:10px 18px; border-bottom:1px solid var(--rule); background:var(--row); }
nav.top a { color:var(--soft); text-decoration:none; } nav.top a:hover { color:var(--text); }
nav.top > a { display:inline-block; } nav.top > a::first-letter { text-transform:uppercase; } /* all, docs, stats sat lowercase beside Projects and Sessions */
nav.top .grow { flex:1; }
nav.top .tabs { display:inline-flex; align-items:center; gap:6px; color:var(--mute); font-size:calc(13px * var(--font-scale)); }
nav.top .tabs b { color:var(--text); font-weight:600; min-width:2ch; text-align:right; }
nav.top .tabs button { width:22px; height:22px; padding:0; border:1px solid var(--rule); border-radius:4px; background:transparent; color:var(--soft); cursor:pointer; font:inherit; line-height:1; }
nav.top .tabs button:hover { color:var(--text); border-color:var(--dim); }
nav.top .tabs i { font-style:normal; color:var(--mute); min-width:1ch; }
.dot { display:inline-block; width:8px; height:8px; border-radius:50%; background:var(--dim); vertical-align:1px; }
.dot.idle { background:var(--done); } .dot.running { background:var(--busy); }
@media (prefers-reduced-motion:no-preference) { .dot.running { animation:beat 1.4s ease-in-out infinite; } }
@keyframes beat { 50% { opacity:.25; } }
.bars { display:flex; gap:3px; align-items:center; }
.bar { width:34px; height:6px; border-radius:3px; background:var(--rule); overflow:hidden; }
.bar i { display:block; height:100%; background:var(--done); }
/* list */
.list { max-width:1400px; margin:0 auto; }
.prow { display:grid; grid-template-columns:20px 130px minmax(0,1fr) auto 64px; gap:12px; align-items:center; padding:9px 18px;
  border-bottom:1px solid var(--rule); background:var(--row); cursor:pointer; }
.prow:hover { background:var(--hover); }
.prow .name { font-size:calc(17px * var(--font-scale)); font-weight:500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.prow.stopped .name { color:var(--mute); }
.prow .vision { color:var(--soft); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-size:calc(15px * var(--font-scale)); line-height:1.35; margin:0; }
.prow .ago { color:var(--mute); text-align:right; font-size:calc(13px * var(--font-scale)); }
.prow .caret { border:0; padding:0; color:var(--dim); width:20px; }
.pmore { display:none; padding:4px 18px 10px 182px; background:var(--row); border-bottom:1px solid var(--rule); color:var(--soft); }
.pmore.open { display:block; } .pmore div { display:flex; gap:8px; align-items:center; padding:1px 0; }
.pmore .n { color:var(--mute); width:44px; text-align:right; }
dialog { background:var(--row); color:var(--text); border:1px solid var(--rule); border-radius:6px; width:min(460px, calc(100vw - 32px)); }
dialog::backdrop { background:var(--backdrop); }
dialog label { display:block; color:var(--mute); font-size:calc(13px * var(--font-scale)); margin:8px 0 2px; }
dialog input, dialog textarea, dialog select { width:100%; background:var(--ink); color:var(--text); border:1px solid var(--rule); border-radius:4px; padding:6px 8px; font:inherit; }
dialog#dlg { width:min(560px, calc(100vw - 32px)); } dialog#dlg textarea { resize:vertical; line-height:1.45; } dialog .seg { display:inline-flex; border:1px solid var(--rule); border-radius:6px; overflow:hidden; } dialog .seg label { display:inline-flex; align-items:center; gap:6px; margin:0; padding:6px 14px; color:var(--text); cursor:pointer; } dialog .seg label:has(input:checked) { background:var(--card); } dialog .seg input { width:auto; margin:0; accent-color:var(--busy); } dialog #test-connection { margin-top:10px; }
dialog button:disabled { opacity:.45; cursor:default; }
dialog .row { display:flex; gap:8px; justify-content:flex-end; margin-top:12px; align-items:center; }
.err { color:var(--hot); font-size:calc(13px * var(--font-scale)); flex:1; }
/* Owner 2 Dec: one screen to start a project: what to build, why, which model answers, Create. */
.onb { max-width:560px; margin:12vh auto 0; padding:0 16px; }
dialog#dlg { width:min(560px, calc(100vw - 32px)); padding:20px 22px; } dialog#dlg .onb { margin:0; padding:0; max-width:none; }
.onb h1 { font-size:calc(24px * var(--font-scale)); font-weight:600; margin:0 0 14px; }
.onb textarea, .onb input { display:block; width:100%; box-sizing:border-box; background:var(--ink); color:var(--text); border:1px solid var(--rule); border-radius:6px; padding:9px 12px; font:inherit; }
.onb textarea { font-size:calc(17px * var(--font-scale)); resize:vertical; min-height:3.2em; }
.onb input[name=purpose] { margin-top:8px; }
.onb-meta { display:flex; flex-wrap:wrap; align-items:center; gap:8px 16px; margin-top:12px; color:var(--mute); font-size:calc(13px * var(--font-scale)); }
.onb .onb-name { display:flex; align-items:center; gap:6px; margin:0; color:var(--mute); }
.onb .onb-name input { width:200px; padding:3px 8px; font-size:calc(13px * var(--font-scale)); }
.onb-prov { display:flex; gap:14px; flex:1; } .onb-prov span { white-space:nowrap; cursor:default; color:var(--mute); } .onb-prov i { font-style:normal; margin-left:4px; }
.onb-prov .ok i { color:var(--done); } .onb-prov .no { color:var(--dim); } .onb-prov .no i { color:var(--hot); }
.onb-prov span[data-pick] { cursor:pointer; } .onb-prov span[data-pick]:hover { color:var(--soft); } .onb-prov span.sel { color:var(--text); font-weight:600; }
.onb-fix { color:var(--hot); }
.onb .row { display:flex; gap:8px; justify-content:flex-end; margin-top:16px; align-items:center; }
.onb #create { background:var(--done); color:var(--ink); border:0; border-radius:6px; padding:7px 20px; font-weight:600; display:inline-flex; align-items:center; gap:8px; }
.onb #create:disabled { opacity:.45; }
.onb .spin { display:none; width:12px; height:12px; border:2px solid currentColor; border-right-color:transparent; border-radius:50%; animation:onbspin .8s linear infinite; }
.onb.busy .spin { display:inline-block; }
@keyframes onbspin { to { transform:rotate(360deg); } }
.onb:not(.in-dlg) #cancel { display:none; }
/* project */
.tabs { display:flex; gap:2px; overflow-x:auto; padding:0 12px; border-bottom:1px solid var(--rule); background:var(--row); scrollbar-width:thin; }
.tabs a { padding:8px 10px; color:var(--mute); text-decoration:none; white-space:nowrap; border-bottom:2px solid transparent; }
.tabs a:hover { color:var(--text); } .tabs a.on { color:var(--text); border-bottom-color:var(--busy); }
.tabs a .dot { margin-right:5px; width:6px; height:6px; }
.proj { display:grid; grid-template-columns:minmax(0,1fr) var(--chatw,420px); height:calc(100vh - 48px); }
.rpm { overflow-y:auto; padding:14px 22px 60px; }
.chat { border-left:1px solid var(--rule); display:flex; flex-direction:column; min-height:0; min-width:0; background:var(--row); position:relative; }
html, body { overflow-x:hidden; }
.chat-resize { position:absolute; left:-4px; top:0; bottom:0; width:8px; cursor:col-resize; z-index:5; } .chat-resize:hover, .chat-resize.on { background:var(--rule); }
@media (max-width: 900px) { .chat-resize { display:none; } }
.chat header { display:flex; gap:10px; align-items:center; padding:8px 12px; border-bottom:1px solid var(--rule); color:var(--mute); font-size:calc(13px * var(--font-scale)); }
.chat header .grow { flex:1; }
.side-tabs { display:flex; flex-wrap:wrap; gap:2px; min-width:0; } .side-tabs button { white-space:nowrap; background:none; border:0; border-bottom:2px solid transparent; color:var(--mute); font:inherit; font-size:calc(13px * var(--font-scale)); padding:4px 8px; cursor:pointer; } .side-tabs button[aria-current] { color:var(--text); border-bottom-color:var(--done); } .side-tabs i { font-style:normal; color:var(--dim); }
/* The project's state dot already sits beside its name in the top bar; a second one floated between the tab rows. */
.chat header #sdot { display:none; } .side-tabs { row-gap:0; } .side-tabs button { padding:3px 7px; }
.chat header label { white-space:nowrap; } .chat.lib-on header label, .chat.lib-on #older { display:none; }
.doc-sort { display:flex; gap:4px; margin:0 0 8px; } .doc-sort button[aria-pressed="true"] { color:var(--text); border-color:var(--done); }
.side-lib { overflow-y:auto; padding:8px 12px; flex:1; min-height:0; }
/* Owner 2 Dec: the shared places (Settings, Skills, Workers, Code, Services) sit top left, styled like the side tabs. */
.proj[hidden], main.shared[hidden] { display:none !important; }
nav.top .places { position:relative; display:flex; align-items:center; }
nav.top .places-btn { display:none; background:transparent; border:0; color:var(--mute); font-size:calc(17px * var(--font-scale)); cursor:pointer; padding:2px 6px; } nav.top .places-btn:hover { color:var(--text); }
nav.top .places-btn span { font-size:calc(14px * var(--font-scale)); color:var(--text); margin-left:8px; } nav.top .places-btn span:empty { display:none; }
nav.top .places-list { display:flex; gap:2px; align-items:center; }
nav.top .places-list a, nav.top .places-list button { white-space:nowrap; background:none; border:0; border-bottom:2px solid transparent; border-radius:0; color:var(--mute); font:inherit; font-size:calc(13px * var(--font-scale)); padding:4px 8px; cursor:pointer; text-decoration:none; }
nav.top .places-list a:hover, nav.top .places-list button:hover { color:var(--text); } nav.top .places-list a[aria-current] { color:var(--text); border-bottom-color:var(--done); }
nav.top .places-list i { font-style:normal; color:var(--hot); }
main.shared { height:calc(100vh - 48px); }
.shared-list { max-width:880px; margin:0 auto; padding:10px 18px 48px; height:100%; overflow-y:auto; box-sizing:border-box; }
.shared-list h3.ray-h { margin:22px 0 4px; font-size:calc(14px * var(--font-scale)); font-weight:600; } .shared-list h3.ray-h:first-child { margin-top:6px; } .shared-list h3.ray-h a { color:var(--text); text-decoration:none; } .shared-list h3.ray-h a:hover { text-decoration:underline; }
.shared-list .lrow .t small.used { color:var(--mute); } .shared-list .lrow .t small.used:empty { display:none; }
.shared-list select { background:var(--ink); color:var(--text); border:1px solid var(--rule); border-radius:4px; font:inherit; padding:3px 6px; max-width:60%; }
.skills-for { display:block; margin:6px 0 10px; } .skills-for select { max-width:100%; }
.role-add { display:flex; gap:6px; margin-top:22px; } .role-add input { flex:1; min-width:0; background:var(--ink); color:var(--text); border:1px solid var(--rule); border-radius:4px; font:inherit; padding:3px 6px; }
.shared-list .repo { margin:8px 0 12px; } .shared-list .repo > b { color:var(--soft); font-weight:500; } .shared-list .srow { cursor:pointer; } .shared-list .more { margin-top:8px; }
@media (max-width:600px) {
  nav.top .places-btn { display:inline-block; }
  nav.top .places-list { display:none; position:absolute; top:calc(100% + 6px); left:0; z-index:20; min-width:200px; flex-direction:column; align-items:stretch; background:var(--card); border:1px solid var(--rule); border-radius:6px; padding:4px; box-shadow:0 10px 30px var(--shadow); }
  nav.top .places-list.open { display:flex; }
  nav.top .places-list a, nav.top .places-list button { text-align:left; padding:8px 10px; border-bottom:0; border-radius:4px; font-size:calc(15px * var(--font-scale)); }
  nav.top .places-list a[aria-current] { background:var(--row); }
  main.shared { height:auto; } .shared-list { height:auto; padding:8px 16px 40px; }
}
.chat-log { overflow-y:auto; padding:8px 12px; flex:1; min-height:0; }
.lean-reply { padding:8px 12px; border-top:1px solid var(--rule); max-height:30%; overflow-y:auto; }
.lean-reply p { margin:0 0 6px; white-space:pre-wrap; }
.lean-reply .q { opacity:.65; }
.ex { padding:10px 0 12px; border-bottom:1px solid var(--rule); }
.ex .turn { border-bottom:0; padding:0; }
.ex .turn.owner, .ex .turn.peer { margin-bottom:6px; }
.ex .turn.owner .msg, .ex .turn.peer .msg { color:var(--busy); font-size:calc(13px * var(--font-scale)); }
.ex .turn.owner .tm, .ex .turn.peer .tm { display:none; }
.ex .turn.session .tm { float:right; margin:0 0 0 10px; }
.ex .turn.owner .msg h1, .ex .turn.owner .msg h2, .ex .turn.owner .msg h3 { font-size:inherit; margin:0; }
.ex .ev { display:flex; flex-wrap:wrap; gap:4px 12px; color:var(--mute); font-size:calc(12px * var(--font-scale)); margin-bottom:2px; }
.ex .ev span::before { content:"↳ "; color:var(--dim); }
.ex .ev span.bad { color:var(--fail, #e5484d); }
.ex:not(.open) .turn.owner .msg, .ex:not(.open) .turn.peer .msg { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.ex:not(.open) .turn.owner .msg > *, .ex:not(.open) .turn.peer .msg > * { display:inline; margin:0; }
.ex:not(.open) .turn.session .msg { display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; line-clamp:2; overflow:hidden; color:var(--soft); }
.ex:not(.open) .turn.session .msg > * { display:inline; margin:0; }
.ex:not(.open) .turn.session .msg > * + *::before { content:" "; }
.ex:not(.open) .turn .tool { display:none; }
.ctx-rows details { border-top:1px solid var(--rule); } .ctx-rows summary { display:flex; align-items:center; gap:8px; padding:7px 0; cursor:pointer; list-style:none; }
.ctx-rows summary::-webkit-details-marker { display:none; } .ctx-rows .sw { width:10px; height:10px; border-radius:2px; flex:none; }
.ctx-rows .n { margin-left:auto; color:var(--mute); font-variant-numeric:tabular-nums; } .ctx-rows pre { max-height:50vh; overflow:auto; margin:0 0 10px; }
.ex:not(.open) { cursor:pointer; } .ex:not(.open):hover { background:var(--row); }
.ex.open:not(.last) .turn.owner, .ex.open:not(.last) .turn.peer { cursor:pointer; }
.ex .msg a.dec { color:var(--done); }
.turn { padding:6px 0; border-bottom:1px solid var(--rule); } .turn .tm { color:var(--dim); font-size:calc(11px * var(--font-scale)); margin-right:6px; white-space:nowrap; } .turn > .msg > :first-child { margin-top:0; }
.turn.owner .msg { color:var(--busy); } .turn .msg p { margin:3px 0; } .turn pre { white-space:pre-wrap; font-size:calc(12px * var(--font-scale)); color:var(--soft); }
.turn .tm[data-ref] { cursor:pointer; } .turn .tm[data-ref]:hover { color:var(--text); text-decoration:underline; } .turn .tm.copied::after { content:' copied'; color:var(--done); }
.turn .tool { color:var(--mute); font-size:calc(12px * var(--font-scale)); white-space:pre-wrap; overflow-wrap:anywhere; }
.turn .tool[data-read-tool] { cursor:pointer; border-radius:4px; } .turn .tool[data-read-tool]:hover { color:var(--text); } .turn .tool[data-read-tool]:focus-visible { outline:2px solid var(--done); outline-offset:1px; }
.turn .tool.bad { color:var(--fail, #e5484d); } .turn .res { display:none; }
.turn .tree { margin-top:4px; font-size:calc(12px * var(--font-scale)); color:var(--mute); }
.turn .tree summary, .turn .tstep summary { cursor:pointer; list-style:none; width:fit-content; } .turn .tree summary::-webkit-details-marker, .turn .tstep summary::-webkit-details-marker { display:none; }
.turn .tree summary::before, .turn .tstep summary::before { content:"▸"; display:inline-block; width:12px; color:var(--dim); } .turn .tree[open] > summary::before, .turn .tstep[open] > summary::before { content:"▾"; }
.turn .tree summary:hover, .turn .tstep summary:hover { color:var(--text); } .turn .tree .bad { color:var(--fail, #e5484d); }
.turn .tsteps { margin:2px 0 0 5px; padding-left:10px; border-left:1px solid var(--rule); } .turn .tstep .trow { margin-left:12px; }
.turn .trow { display:flex; gap:10px; padding:1px 0 1px 12px; white-space:nowrap; } .turn .tstep { padding:1px 0; }
.turn .trow .tt { overflow:hidden; text-overflow:ellipsis; color:var(--text); flex:0 1 auto; } .turn .trow.bad .tt { color:var(--fail, #e5484d); }
.turn .trow .tg { overflow:hidden; text-overflow:ellipsis; color:var(--dim); flex:1 1 0; min-width:0; }
@media (max-width: 600px) { .turn .trow { flex-wrap:wrap; row-gap:0; } .turn .trow .tt { flex:1 1 auto; max-width:calc(100% - 56px); } .turn .trow .tg { order:3; flex-basis:100%; } } .turn .trow .tm2 { margin-left:auto; color:var(--dim); font-variant-numeric:tabular-nums; flex:none; }
.turn .facts { display:flex; flex-wrap:wrap; gap:2px 14px; margin-top:4px; font-size:calc(12px * var(--font-scale)); color:var(--soft); }
.turn .facts i { font-style:normal; color:var(--dim); } .turn .facts a { color:var(--soft); text-decoration:none; } .turn .facts a:hover { color:var(--text); text-decoration:underline; } .turn .facts .ok { color:var(--done); }
.chat-log:not(.sys) .turn:not(.break):not(:has(.msg)):not(:has(.ev)):not(:has(.tree)):not(:has(.dq)) { display:none; }
/* Owner 2 Dec: a decision the session asks sits right under its answer, answerable there. */
.dq { margin:8px 0 2px; padding:10px 12px; border:1px solid var(--rule); border-radius:8px; background:var(--ink); font-size:calc(13px * var(--font-scale)); }
.dq b { display:block; font-weight:600; color:var(--text); }
.dq p { margin:3px 0 0; color:var(--soft); white-space:pre-wrap; overflow-wrap:anywhere; }
.dq .dq-opts { display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; }
.dq .dq-opts button { border:1px solid var(--rule); border-radius:6px; background:transparent; color:var(--text); padding:5px 12px; font:inherit; cursor:pointer; text-align:left; }
.dq .dq-opts button:hover:not(:disabled) { border-color:var(--done); }
.dq .dq-opts button small { display:block; color:var(--mute); font-size:calc(11px * var(--font-scale)); }
.dq .dq-opts button:disabled { cursor:default; color:var(--dim); }
.dq .dq-opts button.on { border-color:var(--done); color:var(--text); background:color-mix(in srgb, var(--done) 12%, transparent); }
.dq textarea { display:block; width:100%; box-sizing:border-box; margin-top:8px; resize:vertical; background:var(--row); color:var(--text); border:1px solid var(--rule); border-radius:6px; padding:6px 10px; font:inherit; }
.dq .dq-bar { display:flex; align-items:center; gap:10px; margin-top:8px; } .dq .dq-bar output { flex:1; color:var(--hot); } .dq .dq-bar output:empty { display:none; }
.dq .dq-bar button { border:0; border-radius:6px; padding:5px 14px; background:var(--done); color:var(--ink); font-weight:600; cursor:pointer; margin-left:auto; }
.dq .dq-bar button:disabled { opacity:.5; }
.dq fieldset { border:0; padding:0; margin:8px 0 0; min-width:0; } .dq legend { padding:0; color:var(--text); }
.dq .question-option { display:flex; gap:8px; align-items:flex-start; padding:5px 10px; margin:4px 0; border:1px solid var(--rule); border-radius:6px; color:var(--soft); cursor:pointer; }
.dq .question-option:has(input:checked) { border-color:var(--done); color:var(--text); }
.dq .question-option input { accent-color:var(--done); margin:3px 0 0; } .dq .question-option small { display:block; color:var(--mute); }
.dq.answered { padding:6px 12px; } .dq.answered > p:not(.dq-chose) { display:none; } .dq .dq-chose { color:var(--busy); }
.ex:not(.open) .dq.answered { display:none; }
.dq.flash { border-color:var(--busy); }
.chat-opts #dq-wait { display:block; width:100%; margin:6px 0 2px; padding:6px; color:var(--busy); border:1px solid var(--rule); border-radius:4px; background:transparent; cursor:pointer; font:inherit; }
.chat-opts #dq-wait:hover { color:var(--text); } .chat-opts #dq-wait[hidden] { display:none; }
.turn.break { display:flex; align-items:center; gap:10px; color:var(--dim); font-size:calc(12px * var(--font-scale)); margin:14px 0; border:0; }
.turn.break::before, .turn.break::after { content:""; flex:1; border-top:1px solid var(--rule); }
.chat-log:not(.sys) .turn.system, .chat-log:not(.sys) .turn .tool { display:none; }
.chat-log.sys .turn .res { display:block; white-space:pre-wrap; color:var(--dim); }
h1 { font-size:calc(26px * var(--font-scale)); font-weight:600; margin:0 0 4px; }
.vision { font-size:calc(19px * var(--font-scale)); line-height:1.3; color:var(--text); margin:2px 0 6px; }
.meta { color:var(--soft); margin:2px 0; } .meta b { color:var(--mute); font-weight:500; margin-right:6px; }
.week { color:var(--soft); font-size:calc(13px * var(--font-scale)); margin:8px 0; }\n.limit { display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin:8px 0; color:var(--soft); }\n.limit input { width:64px; background:var(--ink); border:1px solid var(--rule); color:var(--text); padding:3px; border-radius:4px; font:inherit; }\n.proof-warning { color:var(--hot); } .proof { margin:10px 0; overflow-wrap:anywhere; } .proof a { color:var(--done); } .job pre { overflow-wrap:anywhere; } .job iframe { width:100%; height:360px; border:1px solid var(--rule); margin:6px 0; } .job .child { margin-left:12px; }
.docs { display:flex; flex-wrap:wrap; gap:4px 28px; margin:10px 0 4px; padding-left:22px; font-size:calc(13px * var(--font-scale)); }
.docs a { color:var(--done); text-decoration:none; } .docs a:hover { text-decoration:underline; }
.result { margin-top:18px; padding:12px 14px 14px; background:var(--row); border:1px solid var(--rule); border-radius:6px; }

.hidden-items { margin:8px 0; color:var(--soft); } .hidden-items div { margin:4px 0; } .rhead .ray-sw { margin-left:8px; } .ray-off { padding:8px 0; color:var(--soft); } .ray-off .num { color:var(--mute); margin-right:6px; }
.result.dragging { opacity:.4; } .result.drop { border-color:var(--busy); }
.rhead { display:flex; gap:10px; align-items:baseline; }
.rhead .num { color:var(--busy); font-weight:600; white-space:nowrap;  }
.rhead .title { font-size:calc(18px * var(--font-scale)); font-weight:500; flex:1; }
.rhead .count { color:var(--mute); font-size:calc(13px * var(--font-scale)); white-space:nowrap; }
.rtext { font-size:calc(15px * var(--font-scale)); margin:4px 0 2px; color:var(--text); }
.rpurp { color:var(--mute); margin:0 0 8px; }
.rnow { color:var(--soft); font-size:calc(13px * var(--font-scale)); margin:6px 0 0; border-top:1px solid var(--rule); padding-top:8px; }
.kanban { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:10px; margin-top:6px; }
.col { min-height:40px; border-radius:4px; padding:4px; }
.col.drop { background:var(--drop); outline:1px dashed var(--busy); }
.col h3 { margin:0 0 4px; font-size:calc(12px * var(--font-scale)); font-weight:500; color:var(--dim); display:flex; justify-content:space-between; }
.col.running h3 { color:var(--busy); } .col.done h3 { color:var(--done); }
.card { background:var(--card); border:1px solid var(--rule); border-radius:4px; padding:6px 8px; margin-bottom:5px; cursor:pointer; }
.card:hover { border-color:var(--mute); }

.col.done .card .t { color:var(--soft); }
.card .t { display:block; }
@media (max-width:600px) { .rhead { flex-wrap:wrap; row-gap:2px; } .rhead .title { flex-basis:100%; order:9; } .rhead .count { margin-left:auto; } }
.card .m { display:flex; gap:6px; color:var(--mute); font-size:calc(12px * var(--font-scale)); margin-top:2px; }
.card .must { color:var(--busy); margin-right:4px; }
.rhead .check-light { display:inline-block; width:9px; height:9px; flex:none; border-radius:50%; background:var(--mute); align-self:center; }
.rhead .check-light.pass { background:var(--pass); } .rhead .check-light.fail { background:var(--fail); }
.card .j { margin-left:auto; color:var(--soft); }
.chat-now { display:flex; align-items:baseline; gap:10px; margin:6px 12px 0; font-size:calc(13px * var(--font-scale)); color:var(--mute); min-height:18px; }
.chat-now > #chat-now { flex:1; min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.chat-now b { color:var(--text); font-weight:600; }
/* Owner 1 Dec: the context figure looks like the Pause control beside it; both are the top bar's quiet buttons. */
.chat-now { align-items:center; gap:6px; }
#wake-pause { border:1px solid var(--rule); border-radius:4px; background:transparent; color:var(--soft); font:inherit; font-size:calc(12px * var(--font-scale)); line-height:1.4; padding:1px 8px; cursor:pointer; white-space:nowrap; font-variant-numeric:tabular-nums; }
#wake-pause:hover, #wake-pause:focus-visible { color:var(--text); border-color:var(--mute); }
/* Owner 1 Dec: the figures are information, not a second button beside Pause: plain text, a link on hover. */
.chat-usage { border:0; background:transparent; color:var(--mute); font:inherit; font-size:calc(12px * var(--font-scale)); padding:1px 2px; cursor:pointer; white-space:nowrap; }
.chat-usage:hover, .chat-usage:focus-visible { color:var(--text); text-decoration:underline; }
.chat-usage[hidden], .chat.lib-on .chat-usage, .chat.lib-on #wake-pause { display:none; }
.chat-compose { flex-shrink:0; margin:8px 12px 12px; border:1px solid var(--rule); border-radius:8px; background:var(--ink); }
.chat-compose:focus-within { border-color:var(--mute); }
.chat-compose textarea { display:block; width:100%; box-sizing:border-box; resize:none; font:inherit; font-size:calc(15px * var(--font-scale)); background:transparent; color:var(--text); border:0; outline:0; padding:10px 12px 4px; min-height:56px; max-height:40vh; }
.compose-bar { display:flex; align-items:center; gap:4px; padding:4px 8px 8px; }
.compose-bar output#chat-status { flex:1; min-width:0; font-size:12px; color:var(--muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; text-align:right; padding:0 6px; }
.compose-bar output#chat-status.err { color:var(--warn, #e0a050); }
.compose-bar output { flex:1; min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-size:calc(12px * var(--font-scale)); color:var(--mute); padding:0 6px; }
.compose-bar button#chat-send { border:0; border-radius:6px; padding:5px 14px; background:var(--done); color:var(--ink); font:inherit; font-weight:600; cursor:pointer; }
.compose-bar button#chat-send:disabled { opacity:.5; }
.chip-switch { position:relative; display:inline-flex; align-items:center; cursor:pointer; font-size:calc(12px * var(--font-scale)); }
.chip-switch input { position:absolute; opacity:0; pointer-events:none; }
.chip-switch span, .chip-select select { border:0; border-radius:5px; padding:4px 8px; color:var(--mute); background:transparent; }
.chip-switch:hover span, .chip-select select:hover { color:var(--text); background:var(--row); }
.chip-switch input:checked + span { color:var(--text); }
.chip-switch input:focus-visible + span, .chip-select select:focus-visible { outline:2px solid var(--done); outline-offset:1px; }
.chip-select { flex:0 1 auto; min-width:0; }
.chip-select select { appearance:auto; color:var(--soft); border:1px solid var(--rule); border-radius:4px; padding:2px 6px; background:transparent; font:inherit; font-size:calc(12px * var(--font-scale)); cursor:pointer; max-width:min(180px, 100%); text-overflow:ellipsis; }
.chip-select option { background:var(--ink); color:var(--text); }
.req-table { width:100%; border-collapse:collapse; font-variant-numeric:tabular-nums; font-size:calc(13px * var(--font-scale)); } .req-table th, .req-table td { text-align:right; padding:4px 8px; border-bottom:1px solid var(--rule); white-space:nowrap; } .req-table th:first-child, .req-table td:first-child, .req-table th:last-child, .req-table td:last-child { text-align:left; } .req-table td:last-child { white-space:normal; color:var(--soft); } .reqs { overflow-x:auto; } .req-table tr.req-detail td { text-align:left; white-space:pre-wrap; color:var(--soft); font-size:calc(12px * var(--font-scale)); padding:2px 8px 10px; } .req-reply { color:var(--text); margin-bottom:4px; max-height:12em; overflow:auto; }
.docs-sidebar { display:none !important; } .proj.docs-open { grid-template-columns:unset; }
.pick { position:relative; } .pick > button { display:flex; align-items:center; gap:7px; background:transparent; border:0; color:var(--text); font:inherit; font-size:calc(15px * var(--font-scale)); cursor:pointer; padding:2px 4px; }
.pick > button b { font-weight:600; } .pick > button i { font-style:normal; color:var(--mute); font-size:calc(11px * var(--font-scale)); }
.pick-menu { position:absolute; top:calc(100% + 6px); left:0; z-index:20; min-width:220px; max-height:70vh; overflow:auto; background:var(--card); border:1px solid var(--rule); border-radius:6px; padding:4px; box-shadow:0 10px 30px var(--shadow); }
.pick-menu a { display:flex; align-items:center; gap:8px; padding:6px 10px; border-radius:4px; color:var(--soft); text-decoration:none; }
.pick-menu a:hover, .pick-menu a.on { background:var(--row); color:var(--text); } .pick-menu hr { border:0; border-top:1px solid var(--rule); margin:4px 0; }
nav.top .navbtn, .quiet { display:inline-block; text-decoration:none; background:transparent; border:1px solid var(--rule); color:var(--soft); font:inherit; font-size:calc(13px * var(--font-scale)); border-radius:4px; padding:2px 9px; cursor:pointer; } nav.top .navbtn:hover, .quiet:hover { color:var(--text); }
.usage table { border-collapse:collapse; width:100%; font-size:calc(13px * var(--font-scale)); } .usage td, .usage th { text-align:left; padding:3px 8px 3px 0; border-bottom:1px solid var(--rule); white-space:nowrap; } .usage th { color:var(--mute); font-weight:500; } .usage .big { font-size:calc(26px * var(--font-scale)); font-weight:600; } .usage .ctxbar { display:flex; width:100%; height:14px; border-radius:3px; overflow:hidden; margin:6px 0 2px; background:var(--rule); } .usage .ctxbar i { display:block; height:100%; } .usage .miss { color:var(--hot); } .usage p { color:var(--soft); }
dialog#settings { min-width:320px; } dialog#settings label { display:flex; justify-content:space-between; align-items:center; gap:16px; margin:10px 0; color:var(--soft); }
dialog#settings input { width:72px; } dialog#settings input[type=text] { width:180px; } dialog#settings .counts { color:var(--mute); font-size:calc(13px * var(--font-scale)); }
details.result > summary, details.lib > summary { list-style:none; cursor:pointer; } details.result > summary::-webkit-details-marker, details.lib > summary::-webkit-details-marker { display:none; }
details.result:not([open]) .rhead .count::after { content:' ▸'; } details.result[open] .rhead .count::after { content:' ▾'; }
details.lib { margin:18px 0; border-top:1px solid var(--rule); padding-top:10px; } details.lib > summary { font-size:calc(17px * var(--font-scale)); font-weight:600; color:var(--text); }
details.lib > summary span { color:var(--mute); font-weight:400; font-size:calc(13px * var(--font-scale)); margin-left:6px; }
.insight { margin:12px 0; } .insight b, .insight > a { display:block; color:var(--text); font-weight:600; overflow-wrap:anywhere; } .insight > a { text-decoration:underline; text-underline-offset:2px; } .insight p { overflow-wrap:anywhere; } .lib-heading { margin:4px 0 10px; } .lib-heading h2 { margin:0; font-size:calc(15px * var(--font-scale)); } .lib-heading p { margin:3px 0 0; color:var(--mute); } .insight p { margin:3px 0 0; color:var(--soft); line-height:1.45; } .insight time, .lrow time { color:var(--dim); font-size:calc(12px * var(--font-scale)); }
.repo { margin:14px 0; } .repo > b { color:var(--text); } .repo > small { color:var(--dim); }
.lrow { display:flex; gap:12px; align-items:baseline; padding:5px 0; border-bottom:1px solid var(--rule); } .lrow a.t { flex:1; color:var(--soft); text-decoration:none; } .lrow a.t:hover { color:var(--text); } .lrow a.pdf { color:var(--mute); font-size:calc(12px * var(--font-scale)); text-decoration:none; }
.lib .empty { color:var(--dim); }
.pcard h2 { font-size:calc(19px * var(--font-scale)); line-height:1.3; margin:0 0 4px; } .pcard .ctx { color:var(--mute); font-size:calc(13px * var(--font-scale)); margin-bottom:14px; }
.pcard .plinks { list-style:none; padding:0; margin:6px 0 14px; } .pcard .plinks li { padding:4px 0; border-bottom:1px solid var(--rule); } .pcard .plinks a { color:var(--done); text-decoration:none; }
.pcard .flist { list-style:none; padding:0; margin:4px 0 12px; font-size:calc(13px * var(--font-scale)); } .pcard .flist li { padding:4px 0; border-bottom:1px solid var(--rule); overflow-wrap:anywhere; } .pcard .flist a { color:var(--done); text-decoration:none; } .pcard .flist .thumb { display:block; margin-top:6px; } .pcard .flist .thumb img { max-width:100%; max-height:220px; border:1px solid var(--rule); border-radius:4px; }
.turn .msg.clamp { display:-webkit-box; -webkit-line-clamp:5; -webkit-box-orient:vertical; overflow:hidden; } .turn .more { display:inline-block; margin-top:2px; font-size:calc(12px * var(--font-scale)); color:var(--done); } .turn .msg.clamp + .tool { } .turn:has(.msg.clamp) .more { }
.pcard .pview { display:block; width:100%; margin:8px 0 14px; border:1px solid var(--rule); border-radius:4px; background:var(--paper); } .pcard img.pview, .pcard a.pview img { max-width:100%; display:block; } .pcard a.pview { border:0; background:none; } .pcard iframe.pview.pdf { height:70vh; } .pcard iframe.pview.doc { height:55vh; }
.pcard h3 { font-size:calc(13px * var(--font-scale)); color:var(--mute); font-weight:500; margin:16px 0 4px; }
.card.failed { border-color:var(--hot); }
.card .fail { color:var(--hot); font-size:calc(12px * var(--font-scale)); margin-top:3px; display:block; }
.pg { font-size:calc(13px * var(--font-scale)); line-height:1.5; max-height:62vh; overflow:auto; }
.pg p { margin:6px 0; white-space:pre-wrap; overflow-wrap:anywhere; }
.pg .tool { color:var(--busy); font-family:ui-monospace,monospace; font-size:calc(12px * var(--font-scale)); overflow-wrap:anywhere; margin:4px 0 0; }
.pg .out { color:var(--mute); font-family:ui-monospace,monospace; font-size:calc(11px * var(--font-scale)); white-space:pre-wrap; overflow-wrap:anywhere; max-height:5.5em; overflow:hidden; margin:0 0 4px 12px; }
.pg .st { color:var(--soft); font-size:calc(12px * var(--font-scale)); margin:8px 0 2px; }
.pg pre { white-space:pre-wrap; overflow-wrap:anywhere; border-left:2px solid var(--rule); padding-left:8px; }
.pg pre.pass { border-color:var(--done); } .pg pre.fail, .pg .err { border-color:var(--hot); color:var(--hot); }
.roles .lrow select { background:var(--ink); color:var(--text); border:1px solid var(--rule); border-radius:4px; font:inherit; padding:3px 6px; max-width:60%; }
.roles form { display:flex; gap:6px; margin-top:10px; } .roles form input { flex:1; min-width:0; background:var(--ink); color:var(--text); border:1px solid var(--rule); border-radius:4px; font:inherit; padding:3px 6px; }
.card .fail b { font-weight:500; background:var(--hot); color:var(--ink); border-radius:3px; padding:0 4px; margin-right:4px; }
.job .fr { color:var(--hot); font-size:calc(13px * var(--font-scale)); }
.card .j.live::before { content:""; display:inline-block; width:6px; height:6px; border-radius:50%; background:var(--busy); margin-right:4px; vertical-align:1px; }
.add { width:100%; border-style:dashed; color:var(--dim); }
[contenteditable="true"] { outline:1px solid var(--busy); border-radius:3px; background:var(--ink); padding:0 3px; }
.editable:hover { outline:1px dashed var(--dim); border-radius:3px; cursor:text; }
.newres { margin-top:14px; }
aside.panel.card-modal { width:min(1040px, calc(100vw - 32px)); }
.card-tabs { display:flex; gap:2px; overflow-x:auto; margin:0 34px 12px 0; border-bottom:1px solid var(--rule); scrollbar-width:thin; position:sticky; top:0; z-index:2; background:var(--row); }
.card-tabs button { flex:none; white-space:nowrap; max-width:240px; overflow:hidden; text-overflow:ellipsis; border:0; border-radius:0; border-bottom:2px solid transparent; padding:7px 10px; }
.card-tabs button[aria-selected="true"] { color:var(--text); border-bottom-color:var(--done); }
.panel.card-modal .close { position:sticky; top:0; z-index:3; background:var(--row); }
.card-files { display:flex; flex-wrap:wrap; gap:6px 14px; margin:10px 0; } .card-files a, .card-files span { color:var(--soft); }
/* Focus follows the selected tab, whose underline already shows it; the ring boxed the first tab on every open. */
.card-tabs button:focus-visible { outline:none; color:var(--text); }
.card-proof,.check-output { white-space:pre-wrap; overflow-wrap:anywhere; background:var(--ink); padding:8px; margin:4px 0 12px; font-size:calc(12px * var(--font-scale)); }
.check-state.pass { color:var(--done); } .check-state.fail { color:var(--hot); } .card-proof-text { white-space:pre-wrap; overflow-wrap:anywhere; color:var(--soft); margin:4px 0 8px; }
.pcard details.fold > summary { cursor:pointer; color:var(--soft); overflow-wrap:anywhere; } .pcard details.fold[open] > summary { color:var(--mute); }
@media(max-width:480px) { aside.panel.card-modal { top:2vh; width:calc(100vw - 12px); max-height:96vh; padding:10px; } .card-tabs button { max-width:180px; padding:7px 8px; } }
aside.panel.wide { width:min(1040px, calc(100vw - 32px)); }
aside.panel { position:fixed; top:5vh; left:50%; transform:translateX(-50%); width:min(760px, calc(100vw - 32px)); max-height:90vh; background:var(--row); border:1px solid var(--rule);
  overflow-y:auto; padding:12px 16px 24px; z-index:30; box-shadow:0 20px 60px var(--panel-heavy-shadow); }
aside.panel[hidden], #pveil[hidden] { display:none; }
#pveil { position:fixed; inset:0; background:var(--panel-veil); z-index:29; }
.flag { display:inline-block; min-width:16px; padding:0 4px; margin-left:6px; font-size:calc(12px * var(--font-scale)); font-weight:700; line-height:16px; text-align:center; cursor:help; }
.pcard .mdoc { background:transparent; border:1px solid var(--rule); padding:12px 18px; max-height:60vh; overflow:auto; } .flag.decision-wait { color:var(--busy); }
.card .flag { float:right; margin:1px 0 0 6px; }
.side-tabs button, .tabs a { border-radius:0; }
.chat-opts { padding:0 12px; }
.side-lib h3 { margin:14px 0 4px; font-size:calc(12px * var(--font-scale)); font-weight:600; color:var(--mute); } .side-lib h3:first-child, .side-lib .roles h3:first-child { margin-top:4px; }
.lrow .t small { display:block; color:var(--dim); font-size:calc(12px * var(--font-scale)); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; } .lrow .t { flex:1; min-width:0; overflow:hidden; } .lrow time { white-space:nowrap; }
.roles .lrow .t small, .trow .t small, .hrow .t small { display:inline; }
.srow .hs { font-size:calc(12px * var(--font-scale)); white-space:nowrap; } .srow.up .hs { color:var(--done); } .srow.bad .hs { color:var(--hot); } .srow a.addr { color:var(--mute); font-size:calc(12px * var(--font-scale)); text-decoration:none; } .srow a.addr:hover { color:var(--text); }
.fold { display:grid; grid-template-columns:1fr auto; column-gap:12px; padding:7px 0; border-bottom:1px solid var(--rule); color:var(--soft); text-decoration:none; } .fold:hover .ft { color:var(--text); }
.fold .ft { color:var(--text); font-weight:500; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; } .fold .ft i { font-style:normal; color:var(--dim); font-weight:400; font-size:calc(12px * var(--font-scale)); margin-left:8px; }
.fold time { color:var(--dim); font-size:calc(12px * var(--font-scale)); white-space:nowrap; } .fold p { grid-column:1 / -1; margin:2px 0 0; color:var(--mute); font-size:calc(13px * var(--font-scale)); display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; overflow-wrap:anywhere; }
.side-lib .more { margin-top:10px; } #settings-board label[hidden] { display:none; } #settings-provider .hs.ok { color:var(--done); } #settings-provider .hs.no { color:var(--hot); } #settings-provider .row { justify-content:flex-start; margin-top:8px; } #settings-board .theme-controls > h3 { display:none; } p.err:empty { display:none; }
.trow { cursor:pointer; } .trow .hs { color:var(--mute); font-size:calc(12px * var(--font-scale)); white-space:nowrap; } .trow.bad .hs, .lrow.bad .hs { color:var(--hot); } .trow.live .hs { color:var(--done); }
.sk { cursor:pointer; align-items:center; } .sk input { appearance:none; flex:none; width:30px; height:16px; border-radius:8px; background:var(--rule); position:relative; cursor:pointer; margin:0; } .sk input::after { content:""; position:absolute; top:2px; left:2px; width:12px; height:12px; border-radius:50%; background:var(--soft); transition:left .15s; } .sk input:checked { background:var(--done); } .sk input:checked::after { left:16px; background:var(--ink); } .sk input:disabled { opacity:.5; cursor:default; }
dialog#settings { max-height:88vh; overflow-y:auto; } dialog#settings h3 { margin:18px 0 4px; } dialog#settings h4 { margin:10px 0 2px; color:var(--mute); font-weight:600; font-size:calc(12px * var(--font-scale)); } dialog#settings .set-list label.lrow { margin:0; }
dialog#settings .set-list select { background:var(--ink); color:var(--text); border:1px solid var(--rule); border-radius:4px; font:inherit; padding:3px 6px; max-width:60%; } dialog#settings .set-list input:not([type=checkbox]) { width:auto; } dialog#settings .sk input { width:30px; }
.hrow { cursor:pointer; } .hrow .hs { color:var(--mute); font-size:calc(12px * var(--font-scale)); white-space:nowrap; } .hrow.bad .hs { color:var(--hot); } .hrow.ok .hs { color:var(--done); }
.chat-opts #older { display:block; width:100%; margin:6px 0 2px; padding:6px; color:var(--soft); border:1px solid var(--rule); border-radius:4px; background:transparent; }
.chat-opts #older:hover { background:var(--row); color:var(--text); }
.chat-opts #older[hidden] { display:none; }
#settings .switch { display:flex; justify-content:space-between; align-items:center; gap:12px; }
#settings .switch input { appearance:none; width:34px; height:18px; border-radius:9px; background:var(--rule); position:relative; cursor:pointer; margin:0; }
#settings .switch input::after { content:""; position:absolute; top:2px; left:2px; width:14px; height:14px; border-radius:50%; background:var(--soft); transition:left .15s; }
#settings .switch input:checked { background:var(--done); }
#settings .switch input:checked::after { left:18px; background:var(--ink); }
.chat-opts[hidden] { display:none; }
aside.panel .close { float:right; }
aside.panel h2 { font-size:calc(18px * var(--font-scale)); font-weight:500; margin:2px 40px 8px 0; }
.marks { display:flex; gap:6px; margin:4px 0 10px; } .marks button.on { border-color:var(--busy); color:var(--text); }
.job { border-top:1px solid var(--rule); padding:8px 0; }
.job .jn { font-weight:500; } .job .js { color:var(--mute); font-size:calc(13px * var(--font-scale)); }
.job .links { display:flex; flex-wrap:wrap; gap:4px 12px; margin:4px 0; font-size:calc(13px * var(--font-scale)); }
.job .links a { color:var(--done); }
.codeblock { white-space:pre-wrap; overflow-wrap:anywhere; background:var(--ink); border:1px solid var(--rule); padding:8px 10px; border-radius:4px; font:calc(12px * var(--font-scale))/1.5 ui-monospace,Consolas,monospace; color:var(--text); max-height:50vh; overflow:auto; margin:4px 0 10px; } .codekey { margin:8px 0 2px; font-size:calc(12px * var(--font-scale)); color:var(--soft); font-weight:600; }
.job pre { white-space:pre-wrap; background:var(--ink); padding:6px 8px; border-radius:4px; font-size:calc(12px * var(--font-scale)); color:var(--soft); max-height:260px; overflow:auto; margin:4px 0; }
.job .lbl { color:var(--dim); font-size:calc(12px * var(--font-scale)); margin-top:6px; }
.imgs { display:grid; grid-template-columns:repeat(auto-fill, minmax(120px,1fr)); gap:6px; margin-top:6px; }
.imgs img { width:100%; border-radius:4px; border:1px solid var(--rule); }
.main-pane { min-width:0; min-height:0; overflow:auto; }
.main-pane .rpm { overflow:visible; }
.proj.docs-open { grid-template-columns:220px minmax(0,1fr) var(--chatw,420px); }
.docs-sidebar { min-width:0; overflow:auto; border-right:1px solid var(--rule); background:var(--row); padding:10px; }
.docs-sidebar header { display:flex; align-items:center; justify-content:space-between; }
.docs-sidebar input { width:100%; background:var(--ink); color:var(--text); border:1px solid var(--rule); border-radius:4px; padding:7px; font:inherit; margin:8px 0; }
.docs-sidebar ul { list-style:none; padding-left:12px; margin:3px 0; }
.docs-sidebar a, .docs-sidebar summary { display:block; padding:4px; color:var(--soft); overflow-wrap:anywhere; cursor:pointer; }
.docs-sidebar a:hover, .docs-sidebar a[aria-current] { color:var(--done); }
.pdoc .board-document { overflow-wrap:anywhere; padding:12px 4px 40px; } .msgdoc .board-document { font-size:calc(15px * var(--font-scale)); line-height:1.55; }
.card .decision-wait { color:var(--busy); }
.card .decision-answer, .card-decision .decision-answer { color:var(--done); overflow-wrap:anywhere; }
.decision-chosen { margin:8px 0 0; } .decision-chosen dt { color:var(--mute); font-size:calc(13px * var(--font-scale)); margin-top:10px; overflow-wrap:anywhere; } .decision-chosen dd { margin:2px 0 0; color:var(--text); overflow-wrap:anywhere; }
/* Owner 1 Dec "looks terrible": the decision reads like a short form; no nested boxes, one question after another. */
.card-decision { margin:4px 0 0; overflow-wrap:anywhere; color:var(--text); }
.card-decision h3 { font-size:calc(19px * var(--font-scale)); font-weight:600; color:var(--text); margin:0 40px 6px 0; line-height:1.3; }
.card-decision > p { white-space:pre-wrap; color:var(--soft); margin:0 0 14px; }
.card-decision fieldset { border:0; padding:0; margin:18px 0 0; min-width:0; }
.card-decision legend { padding:0; margin:0 0 8px; font-weight:500; line-height:1.45; color:var(--text); white-space:normal; }
.card-decision .question-option { display:flex; gap:10px; align-items:flex-start; padding:9px 12px; margin:6px 0; border:1px solid var(--rule); border-radius:8px; cursor:pointer; color:var(--soft); }
.card-decision .question-option:hover { border-color:var(--mute); color:var(--text); }
.card-decision .question-option:has(input:checked) { border-color:var(--done); color:var(--text); background:color-mix(in srgb, var(--done) 10%, transparent); }
.card-decision .question-option input { accent-color:var(--done); margin:3px 0 0; flex:none; }
.card-decision .question-option small { display:block; color:var(--mute); margin-top:2px; }
.card-decision fieldset[disabled] .question-option { cursor:default; }
.card-decision textarea { display:block; width:100%; min-height:0; resize:vertical; background:var(--ink); color:var(--text); border:1px solid var(--rule); border-radius:8px; padding:8px 12px; font:inherit; margin:6px 0 0; }
.card-decision img { width:min(100%,240px); display:block; margin:6px 0; }
.card-decision .dec-bar { display:flex; align-items:center; gap:12px; margin-top:20px; position:sticky; bottom:-16px; padding:10px 0; background:var(--row); }
.card-decision .dec-bar output { flex:1; color:var(--hot); }
.card-decision .dec-bar button[type=submit] { border:0; border-radius:6px; padding:7px 18px; background:var(--done); color:var(--ink); font-weight:600; }
.card-decision .dec-bar button[type=submit]:disabled { opacity:.5; }
.card-decision .dec-bar .dismiss { border:0; color:var(--mute); padding:7px 0; }
.dec-links { margin-top:14px; font-size:calc(12px * var(--font-scale)); color:var(--mute); } .dec-links .ctx { margin:0; }
@media (max-width: 900px) {
  .proj, .proj.docs-open { grid-template-columns:minmax(0,1fr); height:auto; }
  .docs-sidebar { position:fixed; top:0; bottom:0; left:0; width:min(320px, 90vw); z-index:11; box-shadow:8px 0 30px var(--shadow); }
  nav.top { flex-wrap:wrap; }
  .rpm { overflow:visible; padding:12px 16px 30px; }
  .chat { border-left:0; border-top:1px solid var(--rule); height:75vh; }
  .kanban { grid-template-columns:1fr; }
  .prow { padding:9px 16px; }
  .prow { grid-template-columns:20px minmax(0,1fr) 44px; }
  .prow .vision { grid-column:2 / -1; grid-row:2; white-space:normal; font-size:calc(13px * var(--font-scale)); display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; line-clamp:2; }
  .prow .bars { grid-column:2 / -1; grid-row:3; } .prow .bars .bar { flex:1; min-width:4px; max-width:34px; }
  .pmore { padding-left:52px; }
  nav.top { padding:10px 16px; }
}`;

const SHARED_JS = `
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const ago = (ms) => { if (!ms) return ""; const s = Math.max(0, (Date.now() - ms) / 1000);
  return s < 60 ? "now" : s < 3600 ? Math.round(s / 200) + "m" : s < 86400 ? Math.round(s / 3600) + "h" : Math.round(s / 86400) + "d"; };
const bars = (results) => '<span class="bars">' + results.map((r) =>
  '<span class="bar" title="Ray #' + esc(r.id) + ' ' + esc(r.title) + ' ' + r.done + '/' + r.total + '"><i style="width:' + (r.total ? Math.round(100 * r.done / r.total) : 0) + '%"></i></span>').join("") + '</span>';
async function post(url, body) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(out.error || ("HTTP " + r.status));
  return out;
}`;

export function projectsPage(token = ""): string {
  return `${HEAD("Projects")}<body>
<nav class="top"><a href="/board/projects">Projects</a><a href="/board/all">all</a><a href="/board/docs">docs</a><a href="/board/decisions">decisions</a><a href="/board/sharing">sharing</a><a href="/board/stats">stats</a><span class="grow"></span><button id="new" hidden>New project</button></nav>
<main class="list" id="list"></main>
<section style="padding:12px 18px"><a class="quiet" href="/board/sharing">Share / connect a company</a><div id="connected-companies"></div></section>
<dialog id="dlg"></dialog>
<section class="onb" id="onb" hidden><form id="form" autocomplete="off">
<h1>What do you want to build?</h1>
<textarea name="mission" id="onb-mission" rows="2" maxlength="500" required aria-label="What do you want to build?" placeholder="One sentence"></textarea>
<input name="purpose" maxlength="500" aria-label="Why" placeholder="Why (optional)">
<div class="onb-meta"><label class="onb-name">Name <input name="name" required pattern="[a-z0-9][a-z0-9\\-]*" maxlength="64" spellcheck="false"></label>
<span class="onb-prov" id="onb-prov" aria-live="polite"></span><a class="onb-fix" id="onb-fix" href="/board/connect" target="_blank" rel="noopener" hidden>Fix</a></div>
<div class="row"><span class="err" id="err" aria-live="polite"></span><button type="button" id="cancel">Cancel</button><button type="submit" id="create" disabled><span class="spin" aria-hidden="true"></span>Create</button></div>
</form></section>
<script>${SHARED_JS}
const list = document.getElementById("list"), open = new Set();
async function load() {
  const d = await (await fetch("/api/board/projects", { cache: "no-store" })).json();
  document.getElementById("new").hidden = !d.editEnabled;
  taken = new Set(d.projects.map((p) => p.ray));
  // Owner 2 Dec: a board with no projects opens on the new-project screen itself.
  if (!d.projects.length && d.editEnabled) { list.innerHTML = ""; if (onb.hidden || onb.classList.contains("in-dlg")) showOnboard(false); return; }
  if (!onb.classList.contains("in-dlg") && !onb.hidden) { onb.hidden = true; }
  list.innerHTML = d.projects.map((p) => '<div class="prow ' + p.session + (p.running ? "" : " stopped") + '" data-ray="' + esc(p.ray) + '">' +
    '<button class="caret" data-more="' + esc(p.ray) + '" aria-label="expand">' + (open.has(p.ray) ? "▾" : "▸") + '</button>' +
    '<span class="name"><span class="dot ' + p.session + '"></span> ' + esc(p.ray) + '</span>' +
    '<span class="vision" title="' + esc(p.vision) + '">' + esc(p.vision) + '</span>' + bars(p.results) +
    '<span class="ago">' + ago(p.lastActivity) + '</span></div>' +
    '<div class="pmore' + (open.has(p.ray) ? " open" : "") + '">' + p.results.map((r) => '<div><span class="n">' + r.done + '/' + r.total +
    '</span><span class="bar"><i style="width:' + (r.total ? Math.round(100 * r.done / r.total) : 0) + '%"></i></span>Ray #' + esc(r.id) + ' ' + esc(r.title) + '</div>').join("") + '</div>').join("");
}
list.addEventListener("click", (e) => {
  const more = e.target.closest(".caret");
  if (more) { const r = more.dataset.more; open.has(r) ? open.delete(r) : open.add(r); load(); return; }
  const row = e.target.closest(".prow");
  if (row) location.href = "/board/p/" + encodeURIComponent(row.dataset.ray);
});
const dlg = document.getElementById("dlg"), form = document.getElementById("form"), onb = document.getElementById("onb");
const create = document.getElementById("create"), err = document.getElementById("err"), provEl = document.getElementById("onb-prov"), fixEl = document.getElementById("onb-fix");
const missionEl = form.elements.mission, nameEl = form.elements.name;
let providers = null, pick = null, creating = false, nameTouched = false, taken = new Set(), probing = false;
const STOP = new Set("a an the to for of and or in on at with my our your we i me that this which build make create want app tool".split(" "));
// The folder name comes from the sentence: its first few meaningful words, lowercase, joined by dashes.
function slug(text) {
  const words = String(text).toLowerCase().replace(/[^a-z0-9\\s-]/g, " ").split(/\\s+/).filter(Boolean);
  const keep = words.filter((w) => !STOP.has(w)); const pickW = (keep.length ? keep : words).slice(0, 3);
  let base = pickW.join("-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "";
  if (!base) return ""; let name = base, n = 2; while (taken.has(name)) name = base + "-" + n++; return name;
}
function ready() { create.disabled = creating || !pick || !missionEl.value.trim() || !nameEl.value || !nameEl.checkValidity(); }
missionEl.addEventListener("input", () => { if (!nameTouched) nameEl.value = slug(missionEl.value); err.textContent = ""; ready(); });
missionEl.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (!create.disabled) form.requestSubmit(); } });
nameEl.addEventListener("input", () => { nameTouched = !!nameEl.value; err.textContent = ""; ready(); });
form.addEventListener("input", ready);
function drawProviders() {
  if (!providers) { provEl.innerHTML = '<span>Claude<i>…</i></span><span>Codex<i>…</i></span>'; fixEl.hidden = true; return; }
  const shown = providers.length ? providers : [{ provider: "claude", ok: false, detail: err.textContent }, { provider: "codex", ok: false, detail: err.textContent }];
  provEl.innerHTML = shown.map((p, i) => '<span' + (p.ok ? ' data-pick="' + i + '"' : "") + ' class="' + (p.ok ? "ok" : "no") + (pick === p ? " sel" : "") + '" title="' + esc(p.ok ? p.model : p.detail) + '">' + (p.provider === "claude" ? "Claude" : "Codex") + '<i>' + (p.ok ? "✓" : probing ? "…" : "✗") + '</i></span>').join("");
  fixEl.hidden = providers.some((p) => p.ok);
}
provEl.addEventListener("click", (e) => { const s = e.target.closest("[data-pick]"); if (!s) return; pick = providers[Number(s.dataset.pick)]; drawProviders(); ready(); });
async function probe() {
  if (probing) return; probing = true; providers = null; pick = null; drawProviders(); ready();
  try { const out = await projectPost("/api/projects/providers", {}); providers = out.providers || []; pick = providers.find((p) => p.ok) || null; }
  catch (e) { providers = []; err.textContent = e.message; } finally { probing = false; drawProviders(); ready(); }
}
fixEl.addEventListener("click", () => setTimeout(() => { addEventListener("focus", () => probe(), { once: true }); }, 0));
async function projectPost(url, body) {
  const r = await fetch(url, {method:"POST", headers:{"content-type":"application/json", "x-decision-token":${JSON.stringify(token)}}, body:JSON.stringify(body)});
  const out = await r.json(); if (!r.ok) throw Error(out.error || "Request failed"); return out;
}
function showOnboard(inDialog) {
  onb.hidden = false; onb.classList.toggle("in-dlg", inDialog);
  if (inDialog) { dlg.append(onb); if (!dlg.open) dlg.showModal(); } else { list.after(onb); }
  if (!providers && !probing) probe(); ready(); missionEl.focus();
}
document.getElementById("new").onclick = () => showOnboard(true);
document.getElementById("cancel").onclick = () => { if (!creating) dlg.close(); };
dlg.addEventListener("cancel", e => { if (creating) e.preventDefault(); });
form.addEventListener("submit", async (e) => {
  e.preventDefault(); if (creating || create.disabled) return;
  const body = { name: nameEl.value, mission: missionEl.value.replace(/\\s+/g, " ").trim(), purpose: form.elements.purpose.value.replace(/\\s+/g, " ").trim(), provider: pick.provider, auth: pick.auth };
  creating = true; onb.classList.add("busy"); ready(); err.textContent = "";
  for (const el of form.elements) el.disabled = true;
  try { const out = await projectPost("/api/projects/create", body); location.href = out.href; }
  catch (e2) { for (const el of form.elements) el.disabled = false; creating = false; onb.classList.remove("busy"); ready(); err.textContent = e2.message; }
});
async function loadConnections(){try{const r=await fetch('/api/companies/connections',{cache:'no-store'});if(!r.ok)return;const d=await r.json();const parent=document.getElementById('connected-companies');parent.replaceChildren();for(const c of d.cards){const row=document.createElement('div');row.className='result';const a=document.createElement('a');a.href='/api/companies/connections/'+encodeURIComponent(c.id)+'/open';a.textContent=c.name+' · connected';row.append(a);const p=document.createElement('p');p.textContent=c.error||c.vision;row.append(p);parent.append(row)}}catch{}}loadConnections();setInterval(loadConnections,30000);
load().then(() => { if (new URLSearchParams(location.search).get("new") && !document.getElementById("new").hidden) document.getElementById("new").click(); }); setInterval(() => { if (document.visibilityState !== "hidden") load(); }, 15000);
</script>${NOTIFICATION_TAG}</body></html>`;
}

export function projectPage(ray: string, decisionToken = "", place = ""): string {
  const q = "?p=" + encodeURIComponent(ray);
  // Owner 2 Dec: the places shared by every project sit top left; at phone width they fold into one menu.
  const places = `<div class="places" id="places"><button type="button" class="places-btn" id="places-btn" aria-haspopup="true" aria-expanded="false" aria-label="Menu" title="Menu">☰<span id="place-now"></span></button><div class="places-list" id="places-list">`
    + `<button type="button" id="settings-btn">Settings</button>` + ["skills", "workers", "code", "services"].map((k) => `<a href="/board/${k}${q}" data-place="${k}">${k[0]!.toUpperCase() + k.slice(1)}${k === "workers" ? ' <i id="workers-count"></i>' : ""}</a>`).join("") + `</div></div>`;
  return `${HEAD((place ? place[0]!.toUpperCase() + place.slice(1) : ray) + " · board")}<body>
<nav class="top">${places}<div class="pick"><button id="pick-btn" aria-haspopup="true" aria-expanded="false"><span class="dot" id="pick-dot"></span><b id="pick-name"></b><i>▾</i></button><div class="pick-menu" id="pick-menu" hidden></div></div><span class="grow"></span><button id="docs-toggle" hidden></button></nav>
<dialog id="settings"><form id="floor-form" method="dialog"><h2>Settings</h2><h3>Provider</h3><div class="set-list" id="settings-provider"></div><h3>Defaults for new projects</h3><div class="set-list" id="settings-defaults"></div><h3>Board</h3><div class="set-list" id="settings-board"><label>ChatGPT chats at once, all projects <input type="number" name="fleet" min="1" max="40"></label><label>New projects go in <input type="text" name="raysRoot" spellcheck="false"></label><label>New repos go in <input type="text" name="codeRoot" spellcheck="false"></label><label class="switch">Show the steps the session ran <input type="checkbox" id="sys"></label><label class="switch">Steps show the command itself, not its title <input type="checkbox" id="raw-cmd"></label></div><div class="row"><button type="button" id="settings-close">Close</button></div><output></output></form></dialog>
<div class="proj" id="project-layout"><aside id="docs-sidebar" class="docs-sidebar" hidden>
<header><strong>Documents</strong><button id="docs-close" aria-label="Close documents">×</button></header>
<input type="search" id="docs-search" placeholder="Search documents" aria-label="Search documents">
<div id="docs-sort"></div><div id="docs-tree"></div></aside><div class="main-pane"><div class="rpm" id="rpm"></div>
</div>
<section class="chat"><div class="chat-resize" id="chat-resize" title="Drag to resize"></div><header><span class="dot" id="sdot"></span><nav class="side-tabs" id="side-tabs"><button type="button" data-tab="chat" aria-current="true">Chat</button><button type="button" data-tab="docs">Docs</button><button type="button" data-tab="decisions">Decisions <i></i></button></nav></header><div class="chat-opts" id="chat-opts"><button id="dq-wait" type="button" hidden></button><button id="older" type="button" hidden>Load older messages</button></div><div class="chat-log" id="log"></div><div class="side-lib" id="side-lib" hidden></div><div class="lean-reply" id="lean-reply" hidden></div><div class="chat-now"><span id="chat-now" aria-live="polite"></span><button type="button" id="wake-pause" hidden></button><button type="button" class="chat-usage" id="chat-usage" hidden></button></div><form class="chat-compose" id="chat-compose"><textarea id="chat-text" aria-label="Message to session" rows="3" maxlength="16000" required placeholder="Message"></textarea><div class="compose-bar"><label class="chip-select"><select id="model" aria-label="Model"><option value="default">Model…</option></select></label><output id="chat-status" aria-live="polite"></output><button id="chat-send" type="submit">Send</button></div></form></section></div>
<main class="shared" id="shared" hidden><div class="shared-list" id="shared-list"></div></main>
<div id="pveil" hidden></div><aside class="panel" id="panel" role="dialog" aria-modal="true" aria-label="Details" hidden><button class="close" id="pclose" aria-label="Close">×</button><div id="pbody"></div></aside>
<script>const RAY = ${JSON.stringify(ray).replace(/</g, "\\u003c")};
var VIEW = ${JSON.stringify(place || "project")};
${SHARED_JS}
const DECISION_TOKEN = ${JSON.stringify(decisionToken).replace(/</g, "\\u003c")};
${DOC_RENDER_JS}
${PROJECT_JS}</script>${NOTIFICATION_TAG}</body></html>`;
}

const PROJECT_JS = `
let P = null, panelCard = null;
let initialCard = typeof location !== "undefined" ? cardHash() : null;
let initialDecision = typeof location !== "undefined" ? new URLSearchParams(location.search).get("decision") : null;
const API = "/api/board/project/" + encodeURIComponent(RAY);
const rpm = document.getElementById("rpm");
const editing = () => document.activeElement && document.activeElement.isContentEditable;
let loading = false;
function ed(op, extra, text, cls, tag) {
  const attrs = P.editEnabled ? ' data-edit="' + esc(JSON.stringify(Object.assign({ op }, extra))) + '"' : "";
  return '<' + (tag || "div") + ' class="' + cls + (P.editEnabled ? " editable" : "") + '"' + attrs + '>' + esc(text) + '</' + (tag || "div") + '>';
}
function answerText(item) {
  const a = item.answer;
  if (!a) return "";
  if (a.answers) return item.decision.questions.map(q => { const v = a.answers[q.key]; return v ? q.question + ": " + [q.options?.find(o => o.key === v.key)?.label || v.key, v.note].filter(Boolean).join(" · ") : ""; }).filter(Boolean).join(" · ");
  return [a.key ? item.decision?.options.find(o => o.key === a.key)?.label || a.key : "", a.note].filter(Boolean).join(" · ");
}
// Save incomplete questionnaires locally, independently of server-side answer validation.
function questionnaireDraftKey(ray, id) {
  return "board-questionnaire-draft-v1:" + JSON.stringify([ray, id]);
}
function readQuestionnaireDraft(ray, id) {
  try { return JSON.parse(localStorage.getItem(questionnaireDraftKey(ray, id)) || "null"); } catch { return null; }
}
function saveQuestionnaireDraft(ray, id, d, form) {
  const data = new FormData(form);
  const answers = Object.fromEntries(d.questions.map(q => [q.key, {
    key: data.get("key-" + q.key) || "", note: data.get("note-" + q.key) || ""
  }]));
  try { localStorage.setItem(questionnaireDraftKey(ray, id), JSON.stringify(answers)); } catch {}
  return answers;
}
function clearQuestionnaireDraft(ray, id) {
  try { localStorage.removeItem(questionnaireDraftKey(ray, id)); } catch {}
}
function questionnaireHtml(d, answer, ray, disabled, imageBase) {
  return d.questions.map(q => {
    const a = answer?.answers?.[q.key] || {};
    const name = esc(q.key), required = q.required ? ' required' : '';
    // Owner 1 Dec "looks terrible": options are plain rows, the chosen one marked; no "No option" row (click a
    // chosen option again to clear it) and no "Answer" label (the note box says what it is).
    const opts = (q.options || []).map(o => '<label class="question-option"><input type="radio" name="key-' + name + '" value="' + esc(o.key) + '"' + (a.key === o.key ? ' checked' : '') + (q.text ? '' : required) + (disabled ? ' disabled' : '') + '><span>' + esc(o.label) + (o.detail ? '<small>' + esc(o.detail) + '</small>' : '') + (o.images || []).map(img => '<img loading="lazy" alt="' + esc(o.label) + '" src="' + imageBase + encodeURIComponent(img) + '">').join('') + '</span></label>').join('');
    const note = q.text ? '<textarea name="note-' + name + '" maxlength="12000" rows="2" aria-label="Note" placeholder="' + (q.options?.length ? 'Note' : 'Your answer') + '"' + (!q.options?.length ? required : '') + (disabled ? ' disabled' : '') + '>' + esc(a.note || '') + '</textarea>' : '';
    return '<fieldset class="questionnaire-question" data-question="' + name + '"' + (disabled ? ' disabled' : '') + '><legend>' + esc(q.question) + '</legend>' + opts + note + '</fieldset>';
  }).join('');
}
function questionnaireAnswers(d, form) {
  const data = new FormData(form);
  return Object.fromEntries(d.questions.flatMap(q => {
    const key = data.get('key-' + q.key), note = data.get('note-' + q.key);
    if (q.required && !key && !note?.trim()) throw Error('Answer required: ' + q.question);
    return key || note?.trim() ? [[q.key, {...(key ? {key} : {}), ...(note?.trim() ? {note} : {})}]] : [];
  }));
}
function decisionHtml(c) {
  if (!c.decision) return "";
  const x = c.decisionItem, d = x?.decision;
  if (!d || x.state === "error") return '<div class="card-decision">Decision unavailable: ' + esc(x?.error || c.decision) + '</div>';
  // Owner 2 Dec ("all choices already made there I don't see button to confirm"): an answered decision is read-only
  // text, each question with the answer chosen, never a form that looks unanswered.
  if (x.answer) {
    const when = x.answer.at ? " · " + new Date(x.answer.at).toLocaleString([], { month: "short", day: "numeric" }) : "";
    const rows = d.questions ? d.questions.map(q => { const v = x.answer.answers?.[q.key]; return '<dt>' + esc(q.question) + '</dt><dd>' + (v ? esc([q.options?.find(o => o.key === v.key)?.label || v.key, v.note].filter(Boolean).join(" · ")) : "No answer") + '</dd>'; }).join("")
      : '<dd>' + esc(x.answer.key === "dismissed" ? "Dismissed" : answerText(x)) + '</dd>';
    return '<section class="card-decision answered"><h3>' + esc(d.title) + '</h3>' + (d.question ? '<p>' + esc(d.question) + '</p>' : "") +
      '<p class="decision-answer">Answered' + esc(when) + '</p><dl class="decision-chosen">' + rows + '</dl></section>';
  }
  if (d.questions) {
    const disabled = (typeof P !== "undefined" && P?.decisionEnabled === false);
    const ray = c.decisionRay || RAY;
    const body = questionnaireHtml(d, x.answer || {answers:readQuestionnaireDraft(ray, c.decision)}, ray, disabled, '/api/board/project/' + encodeURIComponent(ray) + '/decision-image?path=');
    const retry = x.applicationPending && !readOnly ? '<form id="card-decision-form" data-questionnaire="1" data-retry="1"><button type="submit">Retry saved answers</button><output aria-live="polite"></output></form>' : '';
    const next = x.answer && !x.applicationPending && d.id === "project-onboarding-v1" ? '<p><a href="/board/p/' + encodeURIComponent(ray) + '?decision=domain-discovery-v1">Continue to domain discovery</a></p>' : '';
    const done = x.answer && !x.applicationPending && d.id === "domain-discovery-v1" ? '<p>Plan saved, not started. To open an installed agent explicitly, run <code>arpe open ' + esc(ray) + '</code> in a terminal.</p><p><a href="/board/p/' + encodeURIComponent(ray) + '">View project plan</a></p>' : '';
    return '<section class="card-decision"><h3>' + esc(d.title) + '</h3>' + (d.question ? '<p>' + esc(d.question) + '</p>' : '') + (x.answer ? '<p class="decision-answer">' + (x.applicationPending ? 'Answers saved; application incomplete.' : 'Answered') + '</p>' : '') + (disabled ? body + retry + next + done : '<form id="card-decision-form" data-questionnaire="1">' + body + '<div class="dec-bar"><output aria-live="polite"></output><button type="submit">Submit</button></div></form>') + '</section>';
  }
  return '<section class="card-decision"><h3>' + esc(d.title) + '</h3>' + (d.question ? '<p>' + esc(d.question) + '</p>' : '') +
    (x.answer ? '<p class="decision-answer">Answered: ' + esc(answerText(x)) + '</p>' :
    (typeof P !== "undefined" && P?.decisionEnabled === false) ? d.options.map(o => '<p>' + esc(o.label) + (o.detail ? ' · ' + esc(o.detail) : '') + (o.images || []).map(img => '<img loading="lazy" alt="' + esc(o.label) + '" src="' + "/api/board/project/" + encodeURIComponent(c.decisionRay || RAY) + '/decision-image?path=' + encodeURIComponent(img) + '">').join("") + '</p>').join("") :
    // One "write it in the note" option is not a choice: show only a text field (owner 26 Nov).
    (d.options.length === 1 && d.allowNote && /note|reply/i.test(d.options[0].key + " " + d.options[0].label)) ?
      '<form id="card-decision-form"><input type="hidden" name="key" value="' + esc(d.options[0].key) + '"><textarea name="note" maxlength="500" rows="3" required aria-label="Your answer" placeholder="Your answer"></textarea>' +
      '<div class="dec-bar"><button type="button" class="dismiss" data-dismiss="1">Dismiss</button><output aria-live="polite"></output><button type="submit">Answer</button></div></form>' :
      '<form id="card-decision-form"><fieldset class="questionnaire-question">' + d.options.map(o =>
        '<label class="question-option"><input type="radio" name="key" value="' + esc(o.key) + '"><span>' + esc(o.label) +
        (o.detail ? '<small>' + esc(o.detail) + '</small>' : "") + (o.images || []).map(img =>
          '<img loading="lazy" alt="' + esc(o.label) + '" src="/api/decisions/image?ray=' + encodeURIComponent(c.decisionRay || RAY) + '&amp;path=' + encodeURIComponent(img) + '">').join("") + '</span></label>').join("") +
      (d.allowNote ? '<textarea name="note" maxlength="500" rows="2" aria-label="Note" placeholder="Note"></textarea>' : "") + '</fieldset>' +
      '<div class="dec-bar"><button type="button" class="dismiss" data-dismiss="1">Dismiss</button><output aria-live="polite"></output><button type="submit">Answer</button></div></form>') + '</section>';
}
function linkedTask(c) { return ((typeof P !== "undefined" && P?.tasks) || []).filter(t => t.card && c.text.startsWith(t.card)).sort((a,b) => b.card.length-a.card.length)[0]; }
// A card follows its task: running while a worker has it, done once it passed (GOALS.md catches up a moment later).
function colOf(c) {
  const t = linkedTask(c); if (!t) return c.column;
  if (["running", "validating", "fixing"].includes(t.status)) return "running";
  if ((t.status === "done" || t.status === "applied") && c.column === "running") return "done";
  return c.column;
}
function cardHtml(r, c) {
  const failed = c.cause && c.cause.kind === "failed";
  // Owner 2 Dec ("why do we see again files in bottom right corner of tasks and cards"): the card face is the sentence
  // only. Files, commits, handoffs and the worker's state live in the card window.
  return '<div class="card' + (failed ? " failed" : "") + '" data-id="' + esc(r.id) + '" data-i="' + c.index + '">' +
    (c.decisionItem?.state === "pending" ? '<span class="flag decision-wait" title="Waiting on your decision">?</span>' : "") +
    '<span class="t">' + esc(c.text) + '</span>' +
    (failed ? '<span class="fail" title="' + esc(c.cause.reason || "") + '">failed · retry</span>' : "") + '</div>';
}
function checkLight(r) {
  const state = r.checkState === "pass" || r.checkState === "fail" ? r.checkState : "stale";
  const at = r.checkResult?.at;
  const tip = state.toUpperCase() + " · Last run: " + (at || "never") +
    (!at && r.checkResult?.state === "manual" ? " (awaiting manual report)" : "");
  return '<span class="check-light ' + state + '" role="img" aria-label="' + esc(tip) + '" title="' + esc(tip) + '"></span>';
}
// Owner 29 Nov: any result or insight can be hidden; stored per project like collapsed results.
let hiddenItems = new Set(); try { hiddenItems = new Set(JSON.parse(localStorage.getItem("board-hidden-" + RAY) || "[]")); } catch {}
function itemKey(kind, id) { return kind + ":" + id; }
// Owner 1 Dec: a result switched off is saved in GOALS.md ("- **Off:** yes"), so every browser sees it.
function isHidden(kind, id) { return kind === "result" ? !!(P.results.find(r => r.id === id) || {}).off : hiddenItems.has(itemKey(kind, id)); }
function hideButton(kind, id, restore = false) {
  return '<button type="button" class="quiet hide-item" data-hide-key="' + esc(itemKey(kind, id)) + '" data-restore="' + (restore ? '1' : '0') + '">' + (restore ? 'Show' : 'Hide') + '</button>';
}
function raySwitch(id, on) {
  return '<label class="sk ray-sw" data-hide-key="' + esc(itemKey("result", id)) + '" data-restore="' + (on ? '0' : '1') + '"><input type="checkbox"' + (on ? ' checked' : '') + (P.editEnabled ? '' : ' disabled') + ' aria-label="' + (on ? 'On' : 'Off') + '"></label>';
}
function hiddenRows(kind, items, id) {
  const hidden = items.filter(x => isHidden(kind, id(x)));
  return hidden.length ? '<div class="hidden-items">Hidden (' + hidden.length + ')' + hidden.map(x => '<div>' + (kind === 'insight' ? '<a data-doc="' + esc(x.path) + '" href="' + esc(docLink(x)) + '">' + esc(x.title) + '</a>' : esc(x.title)) + ' ' + hideButton(kind, id(x), true) + '</div>').join('') + '</div>' : '';
}
function changeVisibility(e) {
  const b = e.target.closest("[data-hide-key]"); if (!b) return false;
  e.preventDefault(); e.stopPropagation();
  const rid = /^result:(\\d+)$/.exec(b.dataset.hideKey);
  if (rid) {
    // The default is prevented (the switch sits in a <summary>), so flip it by hand at once; the saved state re-renders it.
    const inp = b.querySelector("input"), on = b.dataset.restore === "1";
    if (inp) setTimeout(() => { inp.checked = on; });
    edit({ op: "result", id: rid[1], key: "off", text: on ? "" : "yes" }); return true;
  }
  if (b.dataset.restore === "1") hiddenItems.delete(b.dataset.hideKey); else hiddenItems.add(b.dataset.hideKey);
  try { localStorage.setItem("board-hidden-" + RAY, JSON.stringify([...hiddenItems])); } catch {}
  render(); return true;
}
let closedResults = new Set(); try { closedResults = new Set(JSON.parse(localStorage.getItem("board-closed-" + RAY) || "[]")); } catch {}
const pdfLink = (x) => API + "/artifact?path=" + encodeURIComponent(x.pdf);
const docUrl = (relative) => API + "/doc?path=" + encodeURIComponent(relative);
const docLink = (x) => docUrl(x.path) + "&view=1";
const docPdf = (x) => x.pdf ? pdfLink(x) : docUrl(x.path) + "&pdf=1";
const modalLinks = (view, pdf) => '<div class="ctx"><a href="' + esc(view) + '" target="_blank" rel="noopener">Open in new tab</a> · <a href="' + esc(pdf) + '" target="_blank" rel="noopener">PDF</a></div>';
function decisionLinks(ray, id) {
  const url = "/api/board/project/" + encodeURIComponent(ray) + "/decision?id=" + encodeURIComponent(id);
  return modalLinks(url, url + "&print=1");
}
function sortDocuments(items, key) {
  const name = (a,b) => (a.title || a.label).localeCompare(b.title || b.label) || (a.path || "").localeCompare(b.path || "");
  return [...items].sort((a,b) => (key === "date" ? (b.mtime ?? -1) - (a.mtime ?? -1) : key === "size" ? (b.size ?? b.bytes ?? -1) - (a.size ?? a.bytes ?? -1) : 0) || name(a,b));
}
function sortControls() {
  return '<div class="doc-sort" role="group" aria-label="Sort documents">' + ["name", "date", "size"].map(key => '<button type="button" data-sort="' + key + '" aria-pressed="' + (key === docSort) + '">' + key + '</button>').join("") + '</div>';
}
function render() {
  const pendingOnboarding = (P.decisionInbox || []).find(x => (x.id === "project-onboarding-v1" || x.id === "domain-discovery-v1") && (x.state === "pending" || x.applicationPending));
  const onboardingLink = pendingOnboarding ? '<p><a href="/board/p/' + encodeURIComponent(RAY) + '?decision=' + encodeURIComponent(pendingOnboarding.id) + '">' + esc(pendingOnboarding.applicationPending ? "Finish saved questionnaire" : pendingOnboarding.decision.title) + '</a></p>' : '';
  const head = '<h1>' + esc(P.name) + '</h1>' + onboardingLink + ed("header", { key: "vision" }, P.vision, "vision") +
    (P.purpose || P.editEnabled ? '<div class="meta"><b>purpose</b>' + ed("header", { key: "purpose" }, P.purpose, "", "span") + '</div>' : "") +
    "";
  const cols = [["planned", " "], ["running", "~"], ["done", "x"]];
  // Owner 29 Nov: newest card date first; retain the result IDs from GOALS.md.
  const ordered = P.resultOrder ? P.resultOrder.map(id => P.results.find(r => r.id === id)).filter(Boolean) : [...P.results].reverse();
  // Owner 2 Dec ("Hidden (8) ... Show Show Show — against all our design rules"): a ray is on/off with ONE switch, and
  // an off ray stays in its place as a single row with its switch off, so flipping never moves the list.
  const results = ordered.map((r) => {
    if (isHidden("result", r.id)) return '<div class="lrow sk ray-off"><span class="t"><span class="num">Ray #' + esc(r.id) + '</span> ' + esc(r.title) + '</span>' + raySwitch(r.id, false) + '</div>';
    const done = r.cards.filter((c) => c.column === "done").length;
    const missing = r.cards.filter(c => c.missingProof).length;
    return '<details class="result" data-id="' + esc(r.id) + '"' + (closedResults.has(r.id) ? "" : " open") + '><summary class="rhead"><span class="num">Ray #' + esc(r.id) + '</span>' +
      '<span class="title">' + esc(r.title) + '</span>' + checkLight(r) +
      '<span class="count">' + done + '/' + r.cards.length + '</span>' + raySwitch(r.id, true) + '</summary>' +
      ed("result", { id: r.id, key: "result" }, r.result, "rtext") + ed("result", { id: r.id, key: "purpose" }, r.purpose, "rpurp") +
      '<div class="kanban">' + cols.map(([k, m]) => {
        const cards = r.cards.filter((c) => colOf(c) === k);
        return '<div class="col ' + k + '" data-id="' + esc(r.id) + '"><h3><span>' + k + '</span><span>' + cards.length + '</span></h3>' +
          cards.map((c) => cardHtml(r, c)).join("") + '</div>';
      }).join("") + '</div>' + (r.now ? '<div class="rnow"><b>Now:</b> ' + esc(r.now) + '</div>' : "") + '</details>';
  }).join("");
  rpm.innerHTML = head + results;
  renderSideTabs();
  for (const d of rpm.querySelectorAll("details.result, details.lib")) d.ontoggle = () => {
    const key = d.dataset.id || d.dataset.lib; d.open ? closedResults.delete(key) : closedResults.add(key);
    try { localStorage.setItem("board-closed-" + RAY, JSON.stringify([...closedResults])); } catch {}
  };
  updateDocTree();
  document.getElementById("sdot").className = "dot " + P.session.session;

}
async function load(force) {
  if (loading || panelCard || (!force && (editing() || document.activeElement?.closest("#floor-form")))) return;
  loading = true;
  try {
    const next = await (await fetch(API, { cache: "no-store" })).json();
    const getRows = async (url,key) => { try { const r=await fetch(url,{cache:"no-store"}); return r.ok ? (await r.json())[key] : null; } catch { return null; } };
    [next.tasks,next.workers,next.cardHandoffs] = await Promise.all([getRows("/api/rays/"+encodeURIComponent(RAY)+"/tasks","tasks"),getRows("/api/workers","workers"),getRows("/api/board/rays/"+encodeURIComponent(RAY)+"/card-handoffs","cards")]);
    if (panelCard || editing() || (!force && document.activeElement?.closest("#floor-form"))) return;
    P = next; document.getElementById("chat-compose").hidden = !P.editEnabled; render(); if (P.editEnabled && typeof ensureModel === "function") setTimeout(ensureModel, 1500);
    if (initialCard) {
      const wanted = initialCard; initialCard = null;
      if (P.results.some(r => r.id === wanted.id && r.cards.some(c => c.index === wanted.i))) {
        if (typeof history !== "undefined") history.replaceState({...history.state, boardModal:false}, "", location.pathname + location.search);
        openCard(wanted.id, wanted.i); return;
      }
    }
    const initialJob = new URLSearchParams(location.search).get("job");
    if (initialJob) { history.replaceState({...history.state}, "", location.pathname + location.hash); openJob(initialJob); return; }
    if (initialDecision) {
      const wanted = initialDecision; initialDecision = null;
      // A decision link opens the decision itself (its card may carry a worker task, whose window hid the question).
      openDecision(RAY, wanted);
    }
  } catch {} finally { loading = false; }
}
async function edit(body) {
  try { await post(API + "/edit", body); } catch (e) { alert(e.message); }
  await load(true);
}
const pickBtn = document.getElementById("pick-btn"), pickMenu = document.getElementById("pick-menu");
document.getElementById("pick-name").textContent = RAY;
async function tabs() {
  const d = await (await fetch("/api/board/projects", { cache: "no-store" })).json();
  const me = d.projects.find((p) => p.ray === RAY); if (me) document.getElementById("pick-dot").className = "dot " + me.session;
  pickMenu.innerHTML = [...d.projects].sort((a, b) => (Number(b.lastActivity) || 0) - (Number(a.lastActivity) || 0)).map((p) => '<a href="/board/p/' + encodeURIComponent(p.ray) + '"' + (p.ray === RAY ? ' class="on"' : "") + '><span class="dot ' + p.session + '"></span>' + esc(p.ray) + '</a>').join("") +
    '<hr><a href="/board/projects">All projects</a>' + (d.editEnabled ? '<a href="/board/projects?new=1">+ New project</a>' : "");
}
pickBtn.onclick = (e) => { e.stopPropagation(); pickMenu.hidden = !pickMenu.hidden; pickBtn.setAttribute("aria-expanded", String(!pickMenu.hidden)); };
document.addEventListener("click", (e) => { if (!pickMenu.hidden && !e.target.closest(".pick")) { pickMenu.hidden = true; pickBtn.setAttribute("aria-expanded", "false"); } });
// Inline editing: click, type, Enter or leaving the field saves; Escape cancels.
rpm.addEventListener("click", (e) => {
  if (changeVisibility(e)) return;
  const t = e.target.closest("[data-edit]");
  if (t && !t.isContentEditable) {
    t.dataset.was = t.textContent; t.contentEditable = "true"; t.focus();
    const sel = getSelection(); sel.selectAllChildren(t); sel.collapseToEnd(); return;
  }
  const card = e.target.closest(".card");
  if (card) openCard(card.dataset.id, Number(card.dataset.i));
});
rpm.addEventListener("keydown", (e) => {
  const t = e.target.closest("[data-edit]");
  if (!t) return;
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); t.blur(); }
  if (e.key === "Escape") { t.textContent = t.dataset.was; t.blur(); }
});
rpm.addEventListener("focusout", (e) => {
  const t = e.target.closest("[data-edit]");
  if (!t || !t.isContentEditable) return;
  t.contentEditable = "false";
  const text = t.textContent.trim();
  if (text === (t.dataset.was || "").trim()) return;
  edit(Object.assign(JSON.parse(t.dataset.edit), { text }));
});
// Floor is a scheduler control, not an execution-card edit.
const settings = document.getElementById("settings"), floorForm = document.getElementById("floor-form");
document.getElementById("settings-btn").onclick = async () => {
  // Owner 27 Nov: the dialog froze ~3 s waiting for three requests; open first, fill as answers arrive.
  floorForm.querySelector("output").textContent = ""; if (!settings.open) settings.showModal();
  // Board section: language and theme controls are added by their own scripts; keep them first in Board.
  const board = document.getElementById("settings-board");
  for (const el of [floorForm.querySelector(".theme-controls"), floorForm.querySelector("[data-language]")]) if (el && el.parentElement !== board) board.prepend(el);
  const get = (u) => fetch(u, { cache: "no-store" }).then(r => r.json());
  // Rows for optional parts (the ChatGPT fleet, movable folders) show only when this board has them.
  const row = (name, on) => { const l = floorForm.elements[name]?.closest("label"); if (l) l.hidden = !on; };
  row("fleet", false); row("raysRoot", false); row("codeRoot", false);
  get("/api/board/projects").then(d => { floorForm.elements.fleet.value = d.fleetLimit ?? ""; row("fleet", d.fleetLimit != null); }).catch(() => {});
  get("/api/board/folders").then(f => { if (!f?.raysRoot) return; floorForm.elements.raysRoot.value = f.raysRoot; floorForm.elements.codeRoot.value = f.codeRoot; row("raysRoot", true); row("codeRoot", true); }).catch(() => {});
  const edit = !!P?.editEnabled; for (const el of floorForm.elements) if (el.name) el.disabled = !edit;
  loadDefaults(); if (!PROVIDERS) checkProviders();
};
document.getElementById("settings-close").onclick = () => settings.close();
settings.addEventListener("click", (e) => { if (e.target === settings) settings.close(); });
floorForm.addEventListener("submit", (e) => e.preventDefault());
floorForm.addEventListener("change", async (e) => {
  const input = e.target;
  if (!input.name || input.disabled) return;
  let output = input.parentElement.querySelector("output");
  if (!output) { output = document.createElement("output"); output.setAttribute("aria-live", "polite"); input.parentElement.append(output); }
  if (!input.reportValidity()) return;
  input.disabled = true; output.textContent = "Saving…";
  try {
    if (input.name === "floor") { const floor = Number(input.value); await post(API + "/floor", { floor }); P.floor = floor; }
    else if (input.name === "fleet") await post("/api/board/fleet/jobs", { limit: Number(input.value) });
    else if (input.name === "raysRoot" || input.name === "codeRoot") await post("/api/board/folders", { [input.name]: input.value.trim() });
    output.textContent = "✓ Saved";
  } catch (err) { output.textContent = "Save failed: " + err.message; }
  finally { input.disabled = false; }
});
// Owner 2 Dec: Settings has three sections: Provider (sign-in and its check), Defaults for new projects (role models;
// the default skills live on the shared Skills page), Board. Switches flip in place: no re-render, no re-order; a failed save flips back with the error.
var DEFAULTS = null;
async function loadDefaults() {
  const box = document.getElementById("settings-defaults");
  try {
    const r = await fetch("/api/board/defaults", { cache: "no-store" });
    const d = await r.json(); if (!r.ok) throw Error(d.error || "Defaults unavailable");
    DEFAULTS = d;
  } catch (e) { if (!DEFAULTS) { box.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; return; } }
  const edit = !!P?.editEnabled;
  box.innerHTML = '<h4>Roles</h4>' + Object.entries(DEFAULTS.roles || {}).map(([role, r]) => '<div class="lrow"><span class="t">' + esc(role) + '</span><select data-def-role="' + esc(role) + '" aria-label="Default model for ' + esc(role) + '"' + (edit ? '' : ' disabled') + '>' +
    modelOptions(DEFAULTS.models, r.provider === "chatgpt" ? "chatgpt" : r.provider === "codex" && !String(r.model).startsWith("codex:") ? "codex:" + r.model : r.model) + '</select></div>').join("") +
    '<p class="err" id="defaults-err"></p>';
}
async function saveDefaults(patch, control, undo) {
  const err = document.getElementById("defaults-err"); if (err) err.textContent = "";
  try {
    const r = await fetch("/api/board/defaults", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(patch) });
    const d = await r.json(); if (!r.ok) throw Error(d.error || "Not saved");
    DEFAULTS = d; delete SHARED.skills;
  } catch (e) { undo(); if (err) err.textContent = e.message; }
}
settings.addEventListener("change", (e) => {
  const r = e.target.closest && e.target.closest("select[data-def-role]");
  if (r) { const before = DEFAULTS?.roles?.[r.dataset.defRole]; saveDefaults({ roles: { [r.dataset.defRole]: { model: r.value } } }, r, () => { if (before) r.value = before.provider === "chatgpt" ? "chatgpt" : before.model; }); return; }
});
// Provider: which model services this board can use, checked live; sign-in opens the connect page.
var PROVIDERS = null, providersBusy = false;
function drawProvidersSettings() {
  const box = document.getElementById("settings-provider"); if (!box) return;
  const rows = PROVIDERS == null ? [{ provider: "claude", wait: true }, { provider: "codex", wait: true }] : PROVIDERS;
  box.innerHTML = rows.map(p => '<div class="lrow"><span class="t">' + (p.provider === "claude" ? "Claude" : "Codex") + (p.wait ? '' : '<small>' + esc(p.ok ? p.model : p.detail || "") + '</small>') + '</span>' +
    '<span class="hs' + (p.wait ? '' : p.ok ? ' ok' : ' no') + '">' + (p.wait ? 'checking…' : p.ok ? 'ready' : 'not connected') + '</span></div>').join("") +
    '<div class="row"><button type="button" class="quiet" id="provider-check"' + (providersBusy ? ' disabled' : '') + '>Check</button><a class="quiet" href="/board/connect" target="_blank" rel="noopener">Sign in</a></div>';
}
async function checkProviders() {
  if (providersBusy) return; providersBusy = true; PROVIDERS = null; drawProvidersSettings();
  try {
    const r = await fetch("/api/projects/providers", { method: "POST", headers: { "content-type": "application/json", "x-decision-token": DECISION_TOKEN }, body: "{}" });
    const d = await r.json(); if (!r.ok) throw Error(d.error || "Check failed");
    PROVIDERS = d.providers || [];
  } catch (e) { PROVIDERS = [{ provider: "claude", ok: false, detail: e.message }, { provider: "codex", ok: false, detail: e.message }]; }
  finally { providersBusy = false; drawProvidersSettings(); }
}
settings.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("#provider-check")) checkProviders(); });
// Open panels are snapshots. Polling is paused while open; chat polling is independent.
const panel = document.getElementById("panel"), pbody = document.getElementById("pbody");
const scopedProofHref = (href) => {
  if (href.startsWith("/board/doc?") || href.startsWith("/board/doc-asset?")) {
    const asset = href.startsWith("/board/doc-asset?");
    const relative = new URLSearchParams(href.split("?")[1]).get("path");
    if (relative?.startsWith(RAY + "/")) return asset ? API + "/doc-asset?path=" + encodeURIComponent(relative) : docLink({path:relative});
  }
  return href;
};
const linkHtml = (l) => '<a href="' + esc(scopedProofHref(l.href)) + '" target="_blank" rel="noopener">' + esc(l.label) + '</a>';
const diffFrame = (url) => '<a class="difflink" href="' + esc(url) + '" target="_blank" rel="noopener">Open the change</a>';
/** Proof shown in the modal itself (owner 26 Nov: "cant we just embed it there in modal"). */
function fileLabel(l) {
  if (l.label.startsWith("commit ")) return "change " + l.label.slice(7, 14);
  const p = l.path || decodeURIComponent(l.href.split("path=")[1] || l.label);
  return p.split("/").pop() || l.label;
}
// The card window's address: #card=<result>.<index>, so a reload or Back reopens the same card.
function cardHash() {
  const params = new URLSearchParams((location.hash || "").slice(1));
  const m = /^(\\d+)\\.(\\d+)$/.exec(params.get("card") || "");
  return m ? { id: m[1], i: Number(m[2]) } : null;
}
// Owner 1 Dec: the running card shows the executor at work: what it says as it streams, each tool it calls, every
// validation run and the final verdict. Polls the task's progress lines every 1.5 s while the window is open.
function taskHead(t, attempts) {
  const last = (attempts || []).filter(a => a.validation).at(-1);
  return esc(t.role) + ' · ' + esc(t.status) + (t.attempts.length ? ' · attempt ' + t.attempts.length + '/' + t.maxAttempts : '') +
    (last ? ' · validation exit ' + esc(last.validation.exit) + ' in ' + Math.round(last.validation.ms / 100) / 10 + ' s' : '');
}
function progressItem(x) {
  if (x.kind === "text") return '<p>' + esc(x.text) + '</p>';
  if (x.kind === "tool") return '<div class="tool">› ' + esc(x.text) + '</div>';
  if (x.kind === "tool_end") return '<div class="out">' + esc(x.text) + '</div>';
  if (x.kind === "validation") return '<pre class="' + (/^exit 0 /.test(x.text) ? "pass" : "fail") + '">' + esc(x.text) + '</pre>';
  if (x.kind === "error") return '<p class="err">' + esc(x.text) + '</p>';
  return '<div class="st">' + (x.n ? 'Attempt ' + x.n + ' · ' : '') + esc(x.text) + ' · ' + esc(new Date(x.at).toLocaleTimeString()) + '</div>';
}
function startProgress(session, el) {
  el.innerHTML = '<div class="pg" aria-live="polite"></div>';
  const box = el.querySelector(".pg"); let from = 0, last = "";
  const tick = async () => {
    if (panelCard !== session) return;
    let d; try { const r = await fetch(session.taskUrl + "/progress?from=" + from, { cache: "no-store" }); if (!r.ok) throw Error(); d = await r.json(); } catch { setTimeout(tick, 3000); return; }
    if (panelCard !== session) return;
    const near = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    // Consecutive text lines join into one growing paragraph, the way the model streams them.
    for (const x of d.items) {
      const prev = box.lastElementChild;
      if (x.kind === "text" && prev && prev.tagName === "P" && !prev.classList.contains("err")) prev.textContent += x.text;
      else box.insertAdjacentHTML("beforeend", progressItem(x));
    }
    from = d.next;
    if (!box.children.length) box.innerHTML = '<div class="st">' + esc(d.task.status === "planned" ? "Waiting for the " + d.task.role + " role" : d.task.status) + '</div>';
    if (near) box.scrollTop = box.scrollHeight;
    const head = document.getElementById("task-ctx"); if (head) head.innerHTML = taskHead(d.task, d.attempts);
    const ended = ["done", "applied", "failed"].includes(d.task.status);
    if (!ended || last !== d.task.status) { last = d.task.status; setTimeout(tick, 1500); }
  };
  tick();
}
// Owner 2 Dec ("when i open it are old again why there are many tabs with handoffs etc"): the card window has no
// tabs. It shows the sentence, its state and its proof (files, pictures, commits); a worker's brief, live progress
// and check when a worker task is on it; the question with its buttons when it waits on the owner. Nothing else.
const foldPre = (text) => {
  const t = String(text || "").trim(), first = t.split(String.fromCharCode(10)).find(l => l.trim()) || "";
  return '<details class="fold"><summary>' + esc(first.slice(0, 160)) + (t.length > Math.min(first.length, 160) ? "…" : "") + '</summary><pre class="card-proof">' + esc(t) + '</pre></details>';
};
function taskSectionsHtml(task) {
  return '<h3>Worker</h3><div class="ctx" id="task-ctx">' + taskHead(task) + '</div>' +
    '<h3>Brief</h3><div data-task-brief><p class="mute">Loading…</p></div>' +
    '<h3>Progress</h3><div data-task-progress></div>' +
    '<h3>Check</h3><div data-task-check><p class="mute">Loading…</p></div>';
}
async function fillTask(session) {
  const progress = pbody.querySelector("[data-task-progress]"); if (progress) startProgress(session, progress);
  try {
    const res = await fetch(session.taskUrl, { cache: "no-store" }); if (!res.ok) throw Error("Task unavailable");
    const d = await res.json(); if (panelCard !== session) return;
    const brief = pbody.querySelector("[data-task-brief]"); if (brief) brief.innerHTML = d.input ? foldPre(d.input) : '<p class="mute">No brief.</p>';
    const last = (d.attempts || []).filter(a => a.validation).at(-1);
    const verdict = last ? '<p class="check-state ' + (last.validation.exit === 0 ? "pass" : "fail") + '">' + (last.validation.exit === 0 ? "Passed" : "Failed") + ' · attempt ' + esc(last.n) + '</p>' : '<p class="mute">Not run yet.</p>';
    const check = pbody.querySelector("[data-task-check]");
    if (check) check.innerHTML = '<pre class="check-output">' + esc(d.validate || "No check") + '</pre>' + verdict + (last && last.log ? foldPre(last.log) : "");
  } catch (err) { const b = pbody.querySelector("[data-task-brief]"); if (b && panelCard === session) b.textContent = err.message; }
}
function openTaskCard(id, i, task, _tab, ray) {
  const session = { id, i, taskUrl: "/api/rays/" + encodeURIComponent(ray || RAY) + "/tasks/" + encodeURIComponent(task.id) };
  beginPanel(session);
  panel.classList.toggle("card-modal", true);
  pbody.innerHTML = '<div class="pcard"><h2>' + esc(task.title) + '</h2>' + taskSectionsHtml(task) + '</div>';
  showPanel(); void fillTask(session);
}
// Proof: the files, pictures, commits and pages the card's proof names, plus each applied handoff's commit.
function cardProofHtml(c) {
  const tabs = (c.modalTabs || (c.proofLinks || []).map(l => ({ ...l, kind: l.label.startsWith("commit ") ? "diff" : "file", label: fileLabel(l) })))
    .filter(t => t.kind !== "card" && t.kind !== "check");
  for (const j of c.jobs || []) if (j.appliedCommit) {
    const href = "/board/diff?ray=" + encodeURIComponent(RAY) + "&hash=" + encodeURIComponent(j.appliedCommit);
    if (!tabs.some(t => t.kind === "diff" && t.href.includes(j.appliedCommit.slice(0, 7)))) { tabs.push({ kind: "diff", label: "Diff " + j.appliedCommit.slice(0, 7), href }); }
  }
  const pictures = tabs.filter(t => t.kind === "file" && t.preview === "image" && t.href);
  const links = tabs.filter(t => !pictures.includes(t)).map(t => {
    const label = t.kind === "diff" ? t.label.replace(/^Diff/, "Change") : t.label;
    return t.href ? '<a href="' + esc(scopedProofHref(t.href)) + '" target="_blank" rel="noopener" title="' + esc(t.path || t.href) + '">' + esc(label) + '</a>' : '<span title="' + esc(t.path || "") + '">' + esc(label) + '</span>';
  }).join("");
  const text = c.proof || (c.proofs || []).join(String.fromCharCode(10));
  return (text ? '<p class="card-proof-text">' + esc(text) + '</p>' : "") +
    (links ? '<div class="card-files">' + links + '</div>' : "") +
    pictures.map(t => '<a class="pview" href="' + esc(scopedProofHref(t.href)) + '" target="_blank" rel="noopener"><img loading="lazy" src="' + esc(scopedProofHref(t.href)) + '" alt="' + esc(t.label) + '"></a>').join("");
}
function openCard(id, i) {
  const r = P?.results.find(x => x.id === id), c = r && r.cards.find(x => x.index === i);
  if (!c) return;
  const task = linkedTask(c), state = colOf(c);
  const session = { id, i, c, taskUrl: task ? "/api/rays/" + encodeURIComponent(RAY) + "/tasks/" + encodeURIComponent(task.id) : null };
  beginPanel(session);
  panel.classList.toggle("card-modal", true);
  const norm = String(c.text || "").trim().replace(/^\\*\\s*/, "").replace(/\\s*\\([^()]*\\)\\s*$/, "").trim();
  const handoff = (P.cardHandoffs || []).find(x => x.card === norm);
  const proof = cardProofHtml(c);
  pbody.innerHTML = '<div class="pcard"><h2>' + esc(c.text) + '</h2><div class="ctx">Ray #' + esc(r.id) + ' ' + esc(r.title) + ' · ' + esc(state) +
    (handoff && handoff.chip ? ' · handoff ' + esc(handoff.chip) : "") + '</div>' +
    (c.decision || c.decisionItem ? decisionHtml(c) : "") +
    (proof ? '<h3>Proof</h3>' + proof : "") +
    (task ? taskSectionsHtml(task) : "") + '</div>';
  showPanel();
  if (typeof history !== "undefined") history.replaceState({ ...history.state, boardModal: true }, "", "#card=" + id + "." + i);
  if (task) void fillTask(session);
}
async function hydrateJob(el, recovered = false) {
  try {
    const response = await fetch((el.dataset.ray ? "/api/board/project/" + encodeURIComponent(el.dataset.ray) : API) + "/job/" + encodeURIComponent(el.dataset.job), { cache: "no-store" });
    if (!response.ok) throw Error("Request details unavailable");
    const t = await response.json();
    if (!el.isConnected) return;
    const patchText = (selector, value) => {
      const node = el.querySelector(selector), top = node.scrollTop;
      if (node.textContent !== value) node.textContent = value;
      node.scrollTop = top;
    };
    patchText(".req", t.prompt || "No recorded request");
    patchText(".rep", t.reply || "No recorded reply");
    const base = (a) => String(typeof a === "string" ? a : (a?.name || a?.path || "")).split(String.fromCharCode(92)).join("/").split("/").pop();
    el.querySelector(".attachments").innerHTML = t.attachments?.length ? '<div class="lbl">Sent with the request</div><ul class="flist">' +
      t.attachments.map(a => '<li>' + esc(base(a)) + '</li>').join("") + '</ul>' : "";
    const isImg = (f) => /[.](png|jpe?g|gif|webp|svg)$/i.test(decodeURIComponent(f.href) + " " + (f.label || "")) && f.href.includes("/board/doc-asset");
    el.querySelector(".artifacts").innerHTML = t.files?.length ? '<div class="lbl">Returned files</div><ul class="flist">' + t.files.map(f =>
      '<li>' + linkHtml(f) + (isImg(f) ? '<a class="thumb" href="' + esc(f.href) + '" target="_blank" rel="noopener"><img loading="lazy" src="' + esc(f.href) + '" alt=""></a>' : "") + '</li>').join("") + '</ul>' : "";
    if (t.appliedCommit && (recovered || !el.querySelector(".diff a"))) {
      const url = "/board/diff?ray=" + encodeURIComponent(RAY) + "&hash=" + encodeURIComponent(t.appliedCommit);
      // The header line already links the applied commit; don't repeat it.
      el.querySelector(".diff").innerHTML = /Applied commit/.test(el.querySelector(".links")?.textContent || "") ? "" : linkHtml({href:url,label:"Applied commit " + t.appliedCommit.slice(0,7)});
    } else if (t.overlayLink && (recovered || !el.querySelector(".diff a"))) el.querySelector(".diff").innerHTML = diffFrame(t.overlayLink);
  } catch (err) { if (el.isConnected) el.querySelector(".artifacts").textContent = err.message; }
}
pbody.addEventListener("click", e => {
  const d = e.target.closest && e.target.closest("button[data-dismiss]"); if (!d) return;
  const form = d.closest("form"); if (!form) return;
  form.dataset.dismiss = "1"; form.noValidate = true; // a dismissal needs no text (owner 27 Nov)
  form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
});
function saveCardQuestionnaire(e) {
  const form = e.target.closest?.("form[data-questionnaire]");
  if (!form) return;
  const r = P?.results.find(r => r.id === panelCard?.id), c = panelCard?.c || r?.cards.find(c => c.index === panelCard?.i);
  if (c?.decisionItem?.decision) saveQuestionnaireDraft(c.decisionRay || RAY, c.decision, c.decisionItem.decision, form);
}
pbody.addEventListener("input", saveCardQuestionnaire);
pbody.addEventListener("change", saveCardQuestionnaire);
// A chosen option clears when clicked again, where a note alone is also an answer.
pbody.addEventListener("pointerdown", e => { const i = e.target.closest?.(".question-option")?.querySelector("input[type=radio]"); if (i) i.dataset.was = i.checked ? "1" : ""; });
pbody.addEventListener("click", e => {
  const i = e.target.closest?.(".question-option input[type=radio]");
  if (!i || i.dataset.was !== "1" || !i.closest("fieldset")?.querySelector("textarea")) return;
  i.checked = false; i.dataset.was = ""; saveCardQuestionnaire({ target: i });
});
pbody.addEventListener("submit", async e => {
  if (e.target.id !== "card-decision-form") return;
  e.preventDefault();
  const form = e.target, button = form.querySelector("button[type=submit]") || form.querySelector("button"), output = form.querySelector("output");
  const r = P?.results.find(r => r.id === panelCard?.id), c = panelCard?.c || r?.cards.find(c => c.index === panelCard?.i);
  if (P?.decisionEnabled === false || !c?.decisionItem || button.disabled) return;
  const data = new FormData(form);
  button.disabled = true;
  try {
    const response = await fetch("/api/decisions/answer", {method:"POST", headers:{"content-type":"application/json","x-decision-token":DECISION_TOKEN},
      body:JSON.stringify({ray:c.decisionRay || RAY,id:c.decision,...(form.dataset.questionnaire ? {answers:form.dataset.retry ? c.decisionItem.answer.answers : questionnaireAnswers(c.decisionItem.decision, form)} : {key:form.dataset.dismiss ? "dismissed" : (data.get("key") || ""),note:form.dataset.dismiss ? "" : (data.get("note") || "")})})});
    const result = await response.json();
    if (!response.ok) throw Error(result.error || "Answer failed");
    if (form.dataset.questionnaire) {
      location.href = "/board/p/" + encodeURIComponent(c.decisionRay || RAY) + (result.next ? "?decision=" + encodeURIComponent(result.next) : "?decision=" + encodeURIComponent(c.decision));
      return;
    }
    c.decisionItem.answer = result.answer; c.decisionItem.state = "answered";
    const section = form.closest(".card-decision");
    const saved = document.createElement("p"); saved.className = "decision-answer"; saved.textContent = "Answered: " + answerText(c.decisionItem);
    if (form.dataset.questionnaire) {
      clearQuestionnaireDraft(c.decisionRay || RAY, c.decision);
      if (section) section.outerHTML = decisionHtml(c);
    } else form.replaceWith(saved);
    const card = [...rpm.querySelectorAll(".card")].find(el=>el.dataset.id===r?.id && Number(el.dataset.i)===c.index);
    card?.querySelector(".decision-wait")?.remove();
    document.dispatchEvent(new Event("decision-answered"));
    // Owner 1 Dec "pressed submit and now what, modal didn't even close": the window closes and the chat shows the
    // answer waiting for the session's next turn.
    if (panelCard?.c === c || (r && panelCard?.id === r.id)) closePanel();
    if (typeof chatStatus !== "undefined" && chatStatus) chatStatus.textContent = form.dataset.dismiss ? "Dismissed" : "Answer saved";
    if (typeof loadChat === "function") { loadChat(); setTimeout(() => loadChat(), 1500); }
  } catch(err) { output.textContent=err.message; } finally { button.disabled=false; }
});
// Conversation links open in the Chrome profile signed in to ChatGPT when this machine sets one; else a normal tab.
pbody.addEventListener("click", async e => {
  const a = e.target.closest("a.chat-link");
  if (!a || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  const r = await fetch("/api/open-chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: a.href }) }).catch(() => null);
  if (!r || !r.ok) window.open(a.href, "_blank", "noopener");
});
pbody.addEventListener("click", async e => {
  const button = e.target.closest(".rescue");
  if (!button) return;
  const el = button.closest(".job"), status = el.querySelector(".rescue-status");
  button.disabled = true; status.textContent = "Recovering…";
  try {
    const result = await post("/api/rays/" + encodeURIComponent(el.dataset.ray || RAY) + "/jobs/" + encodeURIComponent(el.dataset.job) + "/rescue", {});
    status.textContent = result.message;
    await hydrateJob(el, true);
  } catch (err) { status.textContent = err.message; }
  finally { button.disabled = false; }
});
// One history entry per modal session; opening another item replaces its content.
function beginPanel(card) {
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  document.querySelectorAll('.decision-notifications[open]').forEach(d => { d.open = false; });
  ++docRequest; currentDoc = "";
  panelCard = card; panel.classList.toggle("wide", false); panel.classList.toggle("card-modal", false);
  if (typeof history !== "undefined" && cardHash()) history.replaceState({...history.state}, "", location.pathname + location.search);
  if (typeof history !== "undefined" && !history.state?.boardModal) history.pushState({ ...history.state, boardModal: true }, "");
}
function showPanel() { panel.hidden = false; pveil.hidden = false; panel.scrollTop = 0; }
// Owner 27 Nov: see the context the session sends with every call, and what it costs; from the usage proxy's records.
const kTok = (n) => n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : n >= 1e3 ? Math.round(n / 1e3) + "k" : String(n);
const usd = (n) => "$" + (n >= 10 ? n.toFixed(0) : n.toFixed(2));
const WHY = { normal_growth: "only the new messages were new", ttl_expired: "cache expired (idle over an hour)", system_changed: "instructions changed (rules, tools or memory)", history_rewritten: "earlier messages changed", model_changed: "model changed", first_call: "first call of the session" };
async function usageModal(kind) {
  beginPanel({ usage: kind }); pbody.innerHTML = '<div class="pcard usage"><p>Loading…</p></div>'; showPanel();
  let u; try { u = await (await fetch("/api/rays/" + encodeURIComponent(RAY) + "/usage", { cache: "no-store" })).json(); } catch { u = null; }
  const box = pbody.querySelector(".usage"); if (!box) return;
  if (!u || u.error) { box.innerHTML = "<p>No usage records" + (u?.error ? ": " + esc(u.error) : "") + "</p>"; return; }
  if (kind === "context") {
    const l = u.last; if (!l) { box.innerHTML = "<p>No calls recorded for the live session.</p>"; return; }
    const total = l.sysChars + l.toolsChars + l.msgsChars || 1, part = (n, c) => '<i style="width:' + (100 * n / total).toFixed(1) + '%;background:' + c + '"></i>';
    box.dataset.view = "now"; box.innerHTML = '<div class="card-tabs ctx-tabs"><button type="button" aria-selected="true">Now</button><button type="button" data-start-ctx>At start</button></div><h2>Context</h2><div class="big">'  + kTok(l.contextTokens) + ' tokens</div><p>sent with every call · ' + l.msgCount + ' messages · ' + l.toolCount + ' tools · ' + esc(l.model) + '</p>' +
      '<div class="ctxbar">' + part(l.sysChars, "var(--busy)") + part(l.toolsChars, "var(--mute)") + part(l.msgsChars, "var(--done)") + '</div>' +
      '<table><tr><th>Part</th><th>Characters</th><th>Share</th></tr>' + [["Instructions", l.sysChars], ["Tools", l.toolsChars], ["Conversation", l.msgsChars]].map(([n, c]) => '<tr><td>' + n + '</td><td>' + kTok(c) + '</td><td>' + (100 * c / total).toFixed(0) + '%</td></tr>').join("") + '</table>' +
      '<h3>Last calls</h3><table><tr><th>Time</th><th>From cache</th><th>Written</th><th>Why</th><th>Cost</th></tr>' + u.calls.slice(0, 15).map(c => '<tr' + (c.reason && c.reason !== "normal_growth" ? ' class="miss"' : '') + '><td>' + new Date(c.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + '</td><td>' + kTok(c.cacheRead) + '</td><td>' + kTok(c.cacheWrite + c.uncached) + '</td><td>' + esc(WHY[c.reason] || c.reason) + '</td><td>' + usd(c.usd) + '</td></tr>').join("") + '</table>';
  } else {
    const s = u.session24h, r = u.ray24h;
    box.innerHTML = '<h2>Spend, last 24 hours</h2><div class="big">' + usd(r.usd) + '</div><p>' + r.calls + ' calls for this project at API prices · this session ' + usd(s.usd) + ' in ' + s.calls + ' calls</p>' +
      '<table><tr><th></th><th>This session</th></tr><tr><td>Read from cache</td><td>' + kTok(s.cacheRead) + ' tokens</td></tr><tr><td>Written to cache</td><td>' + kTok(s.cacheWrite) + ' tokens</td></tr></table>' +
      '<h3>Cache misses, whole project</h3>' + (u.misses.length ? '<table><tr><th>Why</th><th>Calls</th><th>Tokens rebuilt</th></tr>' + u.misses.map(m => '<tr><td>' + esc(WHY[m.reason] || m.reason) + '</td><td>' + m.calls + '</td><td>' + kTok(m.wasted) + '</td></tr>').join("") + '</table>' : '<p>None.</p>');
  }
}
// Owner 28 Nov: the exact context the session started with, and the tools it has.
document.addEventListener("click", async (e) => {
  const b = e.target.closest && e.target.closest("[data-start-ctx]"); if (!b) return;
  const box = pbody.querySelector(".usage"); if (!box) return;
  box.innerHTML = '<div class="card-tabs ctx-tabs"><button type="button" data-ctx-now>Now</button><button type="button" aria-selected="true">At start</button></div><p>Loading…</p>';
  let c; try { c = await (await fetch("/api/rays/" + encodeURIComponent(RAY) + "/start-context", { cache: "no-store" })).json(); } catch { c = null; }
  if (!c || c.error || !c.at) { box.lastElementChild.textContent = "The start of this session is not in the records."; return; }
  const pre = (t) => '<pre class="codeblock"><code>' + esc(t) + '</code></pre>';
  box.innerHTML = '<div class="card-tabs ctx-tabs"><button type="button" data-ctx-now>Now</button><button type="button" aria-selected="true">At start</button></div>' +
    '<h2>At start</h2><p>' + esc(new Date(c.at).toLocaleString()) + ' · ' + esc(c.model) + '</p>' +
    '<h3>Tools (' + c.tools.length + ')</h3><p>' + c.tools.map(t => '<code title="' + esc(t.description) + '">' + esc(t.name) + '</code>').join(" ") + '</p>' +
    c.system.map((t, i) => '<details' + (i === c.system.length - 1 ? ' open' : '') + '><summary>Instructions ' + (i + 1) + ' · ' + t.length + ' characters</summary>' + pre(t) + '</details>').join("") +
    '<details open><summary>First message · ' + c.firstMessage.length + ' characters</summary>' + pre(c.firstMessage) + '</details>';
});
document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-ctx-now]")) usageModal("context"); });
// Owner 1 Dec: on a harness project, Context shows exactly what the model reads each turn, section by section.
async function harnessContext() {
  beginPanel({ usage: "harness-context" }); pbody.innerHTML = '<div class="pcard usage"><p>Loading…</p></div>'; panel.classList.toggle("wide", true); showPanel();
  let d = null; try { const r = await fetch("/api/rays/" + encodeURIComponent(RAY) + "/harness-context", { cache: "no-store" }); if (r.ok) d = await r.json(); } catch {}
  if (!d) return usageModal("context");
  const box = pbody.querySelector(".usage"); if (!box) return;
  // Owner 1 Dec "designed pretty poorly": one bar of what fills the context, then each part as a row that opens.
  const tok = (n) => kTok(Math.round(n / 4)), total = d.chars || 1;
  // One colour per part, so the bar reads without the list (five colours repeated and made parts look alike).
  const colors = ["#8a94a6", "#e0a458", "#4fb8a6", "#7c9ce0", "#d46a6a", "#b48ad8", "#9ac46b", "#e07fb0", "#5fb3d9", "#c9b25a", "#6f7fa0", "#d98c5f"];
  const parts = d.sections.map((s, i) => ({ ...s, size: s.title.length + s.text.length, color: colors[i % colors.length] }));
  box.innerHTML = '<h2>' + tok(total) + ' tokens read every turn</h2>' +
    '<p class="mute">Instructions, the project files and its status document, then the new message. The status document is its only memory between turns.</p>' +
    '<div class="ctxbar">' + parts.map((x) => '<i title="' + esc(x.title) + '" style="width:' + (100 * x.size / total).toFixed(1) + '%;background:' + x.color + '"></i>').join("") + '</div>' +
    '<div class="ctx-rows">' + parts.map((x) => '<details' + (/^Status|Next message/.test(x.title) ? ' open' : '') + '><summary><span class="sw" style="background:' + x.color + '"></span><b>' + esc(x.title) + '</b><span class="n">' + tok(x.size) + '</span></summary><pre class="codeblock"><code>' + esc(x.text) + '</code></pre></details>').join("") + '</div>';
}

document.addEventListener("board-layer-replaced", () => {
  if (panelCard) {
    if (typeof history !== "undefined" && cardHash()) history.replaceState({...history.state}, "", location.pathname + location.search);
    hidePanel();
  } else ++docRequest;
});
function hidePanel() {
  ++docRequest; currentDoc = ""; panel.classList.toggle("wide", false); panel.classList.toggle("card-modal", false); panel.hidden = true; pveil.hidden = true; panelCard = null;
  pbody.replaceChildren(); updateDocTree(true); load(true);
}
function closePanel() {
  if (panel.hidden) return;
  if (typeof history !== "undefined" && history.state?.boardModal) history.back();
  else hidePanel();
}
if (typeof window !== "undefined" && typeof history !== "undefined") {
  // Reloading a modal history entry must not leave an invisible modal entry behind.
  if (history.state?.boardModal) history.replaceState({ ...history.state, boardModal: false }, "");
  window.addEventListener("popstate", () => {
    const wanted = cardHash();
    if (wanted && P?.results.some(r => r.id === wanted.id && r.cards.some(c => c.index === wanted.i))) {
      if (!(panelCard?.c && panelCard.id === wanted.id && panelCard.i === wanted.i)) openCard(wanted.id, wanted.i);
    } else if (!panel.hidden) hidePanel();
  });
}
document.getElementById("pclose").onclick = closePanel;
const pveil = document.getElementById("pveil"); pveil.onclick = closePanel;

/** A decision with no card on this project (or another project's): same modal, decision only. */
// Owner 1 Dec "clicking on decision still doesn't work": the click did nothing while the project data was still
// loading (or the decision was not in it). The window now opens at once and the one decision is fetched by itself.
async function openDecision(ray, id) {
  const local = ray === RAY && P ? (P.decisionInbox || []).find(x => x.id === id) || P.results.flatMap(r => r.cards).find(c => c.decision === id)?.decisionItem : null;
  const show = (x) => {
    const c = { text: x.decision.title, decision: id, decisionItem: x, decisionRay: ray, jobs: [] };
    if (panelCard?.decisionLoading === id) panelCard = { c }; else beginPanel({ c });
    pbody.innerHTML = '<div class="pcard">' + decisionHtml(c) + '<div class="dec-links">' + (ray === RAY ? "" : esc(ray) + " · ") + decisionLinks(ray, id) + '</div></div>';
    showPanel();
  };
  if (local?.decision) return show(local);
  if (P?.decisionEnabled === false) return;
  beginPanel({ decisionLoading: id });
  const request = docRequest;
  pbody.innerHTML = '<div class="pcard"><p class="mute">Loading…</p></div>'; showPanel();
  let x = null;
  try {
    const r = await fetch("/api/board/project/" + encodeURIComponent(ray) + "/decision?format=json&id=" + encodeURIComponent(id), { cache: "no-store" });
    if (r.ok) x = await r.json();
  } catch {}
  if (request !== docRequest || panelCard?.decisionLoading !== id) return;
  if (!x?.decision) { pbody.innerHTML = '<div class="pcard"><p>' + esc(id) + ' not found</p></div>'; return; }
  show(x);
}
window.__openDecision = openDecision;
// Decision ids in the chat open the decision window in place instead of reloading the page.
document.getElementById("log")?.addEventListener("click", (e) => {
  const d = e.target.closest && e.target.closest("a[data-decision]");
  if (!d || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault(); e.stopPropagation(); openDecision(RAY, d.dataset.decision);
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && !panel.hidden) { e.preventDefault(); closePanel(); } });
// Chat: the ray's live session transcript, newest at the bottom.
const log = document.getElementById("log"), olderBtn = document.getElementById("older");
let chat = { end: 0, before: null, signature: "" };
let chatLoading = false;
const compose = document.getElementById("chat-compose"), chatText = document.getElementById("chat-text"), sendBtn = document.getElementById("chat-send"), chatStatus = document.getElementById("chat-status");
compose.onsubmit = async (e) => {
  e.preventDefault(); if (sendBtn.disabled || !chatText.value.trim()) return;
  const text = chatText.value; sendBtn.disabled = true; chatStatus.classList.remove("err"); chatStatus.textContent = "Sending…";
  try {
    // Owner 1 Dec: a send that hung on "Submitting" lost the message. Never wait on the model box; give up after
    // 60 s with the text still in the box. 2 Dec: the box itself shows at once (it waited for the project data, 24 s cold).
    await Promise.race([modelSave, new Promise((r) => setTimeout(r, 1500))]);
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 60000);
    let response;
    try { response = await fetch("/api/rays/" + encodeURIComponent(RAY) + "/chat", { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json", "x-decision-token": DECISION_TOKEN }, body: JSON.stringify({ text, model: modelSel?.value || "default" }) }); }
    catch { throw Error("Not sent, try again"); }
    finally { clearTimeout(timer); }
    const result = await response.json();
    if (!response.ok) throw Error(result.message || result.error || "Send failed");
    const lean = document.getElementById("lean-reply");
    if (result.mode === "lean") { lean.hidden = false; lean.replaceChildren(Object.assign(document.createElement("p"), { className: "q", textContent: text }), Object.assign(document.createElement("p"), { textContent: result.reply })); }
    chatStatus.textContent = result.mode === "lean" ? "Answered from the board" + (result.costUsd ? " · $" + result.costUsd.toFixed(4) : "") : result.mode === "fallback" ? "Not sent to session. Saved to " + result.file + " (" + result.reason + ")." : result.mode === "inbox" ? "Sent · the session gets it after the command it is running" : result.message;
    if (chatText.value === text) chatText.value = "";
    await loadChat();
  } catch (err) { chatStatus.textContent = err.message; chatStatus.classList.add("err"); } finally { sendBtn.disabled = false; }
};
${CHAT_MARKDOWN_JS}
// Owner 28 Nov: tool input and output read as code blocks, one per input field, strings as written (real line breaks).
function toolInputBlocks(input) {
  const block = v => '<pre class="codeblock"><code>' + esc(typeof v === "string" ? v : JSON.stringify(v ?? null, null, 2)) + '</code></pre>';
  if (!input || typeof input !== "object" || Array.isArray(input)) return block(input);
  return Object.entries(input).map(([k, v]) => '<h4 class="codekey">' + esc(k) + '</h4>' + block(v)).join("");
}
const chatFull = new Map(); let chatFullSeq = 0;
const chatTools = new Map(); let chatToolSeq = 0;
document.addEventListener("click", async e => {
  const button = e.target.closest && e.target.closest("[data-read-tool]");
  if (!button) return;
  let tool = chatTools.get(button.dataset.readTool); if (!tool) return;
  beginPanel({ tool: button.dataset.readTool });
  if (tool.location) {
    const request = button.dataset.readTool;
    pbody.textContent = "Loading tool details…"; panel.classList.toggle("wide",true); showPanel();
    try {
      const q = new URLSearchParams({toolSession:tool.location.session,offset:tool.location.offset,ordinal:tool.location.ordinal,tool:tool.location.tool});
      const r = await fetch("/api/rays/" + encodeURIComponent(RAY) + "/chat?" + q, {cache:"no-store"});
      if (!r.ok) throw Error("HTTP " + r.status);
      tool = await r.json();
      if (panel.hidden || panelCard?.tool !== request) return;
    } catch (error) { if (panelCard?.tool === request) pbody.textContent = "Tool unavailable: " + error.message; return; }
  }
  const format = value => typeof value === "string" ? value : JSON.stringify(value ?? null, null, 2);
  pbody.innerHTML = '<div class="pcard pdoc"><h2>' + esc(tool.name) + '</h2><h3>Input</h3>' + toolInputBlocks(tool.input) + '<h3>Output</h3><pre class="codeblock"><code>' + esc(tool.result ?? "Waiting for output") + '</code></pre><p>' + esc(plainTime(tool.startedAt)) + (tool.endedAt ? ' to ' + esc(plainTime(tool.endedAt)) : '') + ' · ' + esc(tool.durationMs == null ? "still running" : tool.durationMs < 1000 ? tool.durationMs + " ms" : (tool.durationMs / 1000).toFixed(1) + " s") + ' · Exit: ' + esc(tool.exitCode == null ? (tool.ok === null ? "pending" : tool.ok ? "success" : "error") : String(tool.exitCode)) + '</p></div>';
  panel.classList.toggle("wide", true); showPanel();
});
function chatLines(text) { return String(text).split(String.fromCharCode(10)); }
// Owner 27 Nov 16:40: at most two sentences show; the rest opens in the modal, "Read +N words" on the same line.
function chatFlat(text) {
  return chatLines(text).map(l => l.trim()).filter(l => l && !/^([|]|\`\`\`)/.test(l)).map(l => l.replace(/^(#+|[-*]|[0-9]+[.)]) /, "")).join(" ").replace(/\\s+/g, " ").trim();
}
function chatWords(text) { return String(text).split(/\\s+/).filter(w => /[A-Za-z0-9]/.test(w)).length; }
function chatLead(text) {
  const flat = chatFlat(text), re = /[.!?]["')\\]]*(?=\\s|$)/g; let m, n = 0, cut = flat.length;
  while ((m = re.exec(flat))) { if (++n === 2) { cut = m.index + m[0].length; break; } }
  return flat.slice(0, cut).trim();
}
function chatLong(text) { return chatWords(text) > chatWords(chatLead(text)) + 2; }
function plainTime(iso) { if (!iso) return "unknown"; const d = new Date(iso); return isNaN(d) ? String(iso) : d.toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" }); }
async function openMessage(key) {
  const text = chatFull.get(key); if (!text) return;
  beginPanel({ msg: key });
  pbody.innerHTML = '<div class="pcard pdoc msgdoc"><article class="board-document"></article></div>';
  panel.classList.toggle("wide", true); showPanel();
  await renderBoardDocument(pbody.querySelector("article"), [{ rel: RAY + "/chat.md", text }], RAY);
}
document.addEventListener("click", e => { const a = e.target.closest && e.target.closest("a.more[data-full]"); if (a) { e.preventDefault(); openMessage(a.dataset.full); } });
// Owner 1 Dec: "messages should be coupled ... my input along with response its like one item"; the newest item
// shows in full, older ones fold with a Read button. Turns are kept client-side and the log is rebuilt from them.
let chatTurns = []; const chatOpen = new Set();
function exchangesHtml() {
  const groups = []; let g = null;
  chatTurns.forEach((t, i) => {
    if (t.role === "break") { groups.push({ brk: t, i }); g = null; return; }
    if (t.role === "owner" || t.role === "peer" || !g) { g = { i, turns: [] }; groups.push(g); }
    g.turns.push([t, i]);
  });
  const lastEx = [...groups].reverse().find((x) => x.turns);
  return groups.map((x) => {
    if (x.brk) return turnHtml(x.brk);
    treeLast = x === lastEx;
    const body = x.turns.map(([t, i]) => turnHtml(t).replace('<div class="turn', '<div data-i="' + i + '" class="turn')).join("");
    treeLast = false;
    if (!body) return "";
    const open = x === lastEx || chatOpen.has(String(x.i));
    return '<div class="ex' + (open ? " open" : "") + (x === lastEx ? " last" : "") + '" data-ex="' + x.i + '">' + body +
      '</div>';
  }).join("");
}
function drawChatLog() { chatFull.clear(); chatTools.clear(); log.innerHTML = exchangesHtml(); }
// Owner 1 Dec: no Read buttons; a folded item opens when clicked, an opened older item folds from its first line.
document.addEventListener("click", (e) => {
  const ex = e.target.closest && e.target.closest(".ex"); if (!ex || ex.classList.contains("last")) return;
  if (e.target.closest("a, button, .tm, .tool, input, textarea") || String(window.getSelection && window.getSelection()) !== "") return;
  const k = ex.dataset.ex, open = ex.classList.contains("open");
  if (open && !e.target.closest(".turn.owner, .turn.peer")) return;
  ex.classList.toggle("open", !open);
  if (!open) chatOpen.add(k); else chatOpen.delete(k);
});
// Owner 1 Dec "step 1, 4 at once ... should be designed as a tree": one folded line per turn opens into its steps;
// a step with several tools opens into its tool rows; a tool row opens the tool panel. Open branches survive redraws.
// Owner 2 Dec "in last message the entire tree of tools should be expanded": the newest exchange shows every step open
// (folding one by hand keeps it folded); older exchanges stay folded unless opened.
const treeOpen = new Set(), treeClosed = new Set(); let treeLast = false;
function treeIsOpen(id) { return treeLast ? !treeClosed.has(id) : treeOpen.has(id); }
// The first meaningful line of a tool's output, cut short, shown muted after its title.
function toolGist(x) {
  const r = String(x.result == null ? "" : x.result);
  if (!r || /^\\(output not kept/.test(r)) return "";
  const lines = r.split(/\\r?\\n/).map((l) => l.trim()).filter(Boolean);
  let first = lines[0] || "";
  if (/^exit \\d+$/.test(first)) first = first === "exit 0" ? (lines[1] || "done") : first + (lines[1] ? ": " + lines[1] : "");
  return first.length > 90 ? first.slice(0, 89) + "…" : first;
}
function spanMs(ms) { if (ms == null) return ""; if (ms < 1000) return ms + " ms"; const s = ms / 1000; return s < 10 ? s.toFixed(1) + " s" : s < 60 ? Math.round(s) + " s" : Math.floor(s / 60) + " min " + Math.round(s % 60) + " s"; }
function toolRow(x) {
  const key = "t" + (++chatToolSeq); chatTools.set(key, x);
  const label = rawCmd() && x.input && typeof x.input.command === "string" ? x.input.command.split(String.fromCharCode(10))[0].slice(0, 160) : x.name;
  const gist = toolGist(x);
  return '<div class="trow tool' + (x.ok === false ? " bad" : "") + '" role="button" tabindex="0" data-read-tool="' + key + '"><span class="tt">' + esc(label) + '</span>' + (gist ? '<span class="tg">' + esc(gist) + '</span>' : "") + '<span class="tm2">' + esc(spanMs(x.durationMs)) + '</span></div>';
}
function toolTree(t) {
  const steps = (t.steps || []).filter((s) => s.tools && s.tools.length);
  if (!steps.length) return "";
  const n = steps.reduce((a, s) => a + s.tools.length, 0), bad = steps.reduce((a, s) => a + s.tools.filter((x) => x.ok === false).length, 0);
  const ms = steps.reduce((a, s) => a + (s.ms || 0), 0), id = "tr:" + t.at;
  const head = [steps.length + (steps.length === 1 ? " step" : " steps"), n + (n === 1 ? " tool" : " tools"), spanMs(ms)].filter(Boolean).join(" · ") + (bad ? ' · <span class="bad">' + bad + ' failed</span>' : "");
  const rows = steps.map((s, i) => {
    if (s.tools.length === 1) return toolRow(s.tools[0]);
    const sid = id + ":" + i, sbad = s.tools.some((x) => x.ok === false);
    return '<details class="tstep" data-tree="' + esc(sid) + '"' + (treeIsOpen(sid) ? " open" : "") + '><summary' + (sbad ? ' class="bad"' : "") + '>Step ' + (i + 1) + ' · ' + s.tools.length + ' at once' + (s.ms != null ? ' · ' + esc(spanMs(s.ms)) : "") + '</summary>' + s.tools.map(toolRow).join("") + '</details>';
  }).join("");
  return '<details class="tree" data-tree="' + esc(id) + '"' + (treeIsOpen(id) ? " open" : "") + '><summary>' + head + '</summary><div class="tsteps">' + rows + '</div></details>';
}
// Owner 1 Dec: what a turn changed (cards, decisions, tasks, insights) shows under the answer, not as answer lines.
function factsHtml(facts) {
  if (!facts || !facts.length) return "";
  const verb = { "card-added": "added", "card-started": "started", "card-done": "done", "card-open": "reopened", "cards-edited": "", decision: "asked", task: "sent", insight: "insight" };
  return '<div class="facts">' + facts.map((f) => {
    const v = verb[f.kind] ? '<i>' + verb[f.kind] + '</i> ' : "";
    if (f.kind === "decision" && f.ref) return '<a data-decision="' + esc(f.ref) + '" href="?decision=' + encodeURIComponent(f.ref) + '">' + v + esc(f.label || f.ref) + '</a>';
    return '<span class="' + (f.kind === "card-done" ? "ok" : "") + '">' + v + esc(f.label) + '</span>';
  }).join("") + '</div>';
}
// Owner 2 Dec: each decision the turn asked shows under its answer as a small card: options as buttons, a note box
// when the decision allows one, a questionnaire as one compact form. Answering saves exactly like the decision window.
let chatDecisions = {}, chatWaiting = [];
function dqsHtml(t) {
  return (t.facts || []).filter((f) => f.kind === "decision" && f.ref && chatDecisions[f.ref]).map((f) => dqHtml(chatDecisions[f.ref])).join("");
}
function dqNoteOnly(d) { return d.options.length === 1 && d.allowNote && /note|reply/i.test(d.options[0].key + " " + d.options[0].label); }
function dqHtml(d) {
  const done = d.state === "answered", a = d.answer || {}, off = done || (typeof P !== "undefined" && P?.decisionEnabled === false);
  const head = '<b>' + esc(d.title) + '</b>' + (d.question ? '<p>' + esc(d.question) + '</p>' : "");
  let body;
  if (d.questions) {
    body = done ? "" : '<form class="dq-form">' + questionnaireHtml(d, { answers: readQuestionnaireDraft(RAY, d.id) }, RAY, off, API + '/decision-image?path=') +
      (off ? "" : '<div class="dq-bar"><output aria-live="polite"></output><button type="submit">Send</button></div>') + '</form>';
  } else if (dqNoteOnly(d)) {
    body = done ? "" : '<textarea class="dq-note" rows="2" maxlength="500" aria-label="Your answer" placeholder="Your answer"' + (off ? " disabled" : "") + '></textarea>' +
      (off ? "" : '<div class="dq-bar"><output aria-live="polite"></output><button type="button" data-dq-opt="' + esc(d.options[0].key) + '" data-dq-need="1">Send</button></div>');
  } else {
    body = '<div class="dq-opts">' + d.options.map((o) => '<button type="button" data-dq-opt="' + esc(o.key) + '"' + (done && a.key === o.key ? ' class="on"' : "") + (off ? " disabled" : "") + '>' + esc(o.label) + (o.detail && !done ? '<small>' + esc(o.detail) + '</small>' : "") + '</button>').join("") + '</div>' +
      (d.allowNote && !off ? '<textarea class="dq-note" rows="1" maxlength="500" aria-label="Note" placeholder="Note (optional)"></textarea>' : "") +
      (off ? "" : '<div class="dq-bar"><output aria-live="polite"></output></div>');
  }
  if (done) body = "";
  const chose = done ? '<p class="dq-chose">' + esc(d.chose || "") + '</p>' : "";
  return '<div class="dq' + (done ? " answered" : "") + '" data-dq="' + esc(d.id) + '">' + head + body + chose + '</div>';
}
async function dqAnswer(card, payload) {
  const id = card.dataset.dq, d = chatDecisions[id], out = card.querySelector("output");
  card.querySelectorAll("button, textarea, input").forEach((x) => x.disabled = true); if (out) out.textContent = "";
  try {
    const r = await fetch("/api/decisions/answer", { method: "POST", headers: { "content-type": "application/json", "x-decision-token": DECISION_TOKEN }, body: JSON.stringify(Object.assign({ ray: RAY, id }, payload)) });
    const res = await r.json().catch(() => ({}));
    if (!r.ok) throw Error(res.error || "Could not save");
    if (d && d.questions) clearQuestionnaireDraft(RAY, id);
    chat.signature = ""; await loadChat();
  } catch (err) { card.querySelectorAll("button, textarea, input").forEach((x) => x.disabled = false); if (out) out.textContent = err.message; }
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest(".dq [data-dq-opt]"); if (!b || b.disabled) return;
  const card = b.closest(".dq"), note = card.querySelector(".dq-note");
  if (b.dataset.dqNeed && note && !note.value.trim()) { note.focus(); return; }
  dqAnswer(card, { key: b.dataset.dqOpt, note: note ? note.value.trim() : "" });
});
document.addEventListener("submit", (e) => {
  const form = e.target.closest && e.target.closest(".dq-form"); if (!form) return; e.preventDefault();
  const card = form.closest(".dq"), d = chatDecisions[card.dataset.dq]; if (!d) return;
  let answers; try { answers = questionnaireAnswers(d, form); } catch (err) { const o = form.querySelector("output"); if (o) o.textContent = err.message; return; }
  dqAnswer(card, { answers });
});
document.addEventListener("input", (e) => { const form = e.target.closest && e.target.closest(".dq-form"); if (!form) return;
  const d = chatDecisions[form.closest(".dq").dataset.dq]; if (d && d.questions) saveQuestionnaireDraft(RAY, d.id, d, form); });
const dqWait = document.getElementById("dq-wait");
function drawWaiting() {
  const n = typeof sideTab === "undefined" || sideTab === "chat" ? chatWaiting.length : 0;
  dqWait.hidden = !n; dqWait.textContent = n === 1 ? "1 question waiting" : n + " questions waiting";
}
dqWait.onclick = () => {
  const id = chatWaiting[0]; if (!id) return;
  const card = log.querySelector('.dq[data-dq="' + CSS.escape(id) + '"]');
  if (!card) { location.search = "?decision=" + encodeURIComponent(id); return; }
  const ex = card.closest(".ex"); if (ex && !ex.classList.contains("open")) { ex.classList.add("open"); chatOpen.add(ex.dataset.ex); }
  card.scrollIntoView({ block: "center", behavior: "smooth" });
  card.classList.add("flash"); setTimeout(() => card.classList.remove("flash"), 1500);
  card.querySelector("button, textarea, input")?.focus({ preventScroll: true });
};
function takeDecisions(page) { chatDecisions = page && page.decisions || {}; chatWaiting = page && page.waiting || []; drawWaiting(); }
document.addEventListener("toggle", (e) => {
  const d = e.target; if (!d || !d.dataset || !d.dataset.tree) return; const k = d.dataset.tree;
  if (d.closest(".ex.last")) { if (d.open) treeClosed.delete(k); else treeClosed.add(k); return; }
  if (d.open) treeOpen.add(k); else treeOpen.delete(k);
}, true);
function turnHtml(t) {
  if (t.role === "system") return '<div class="turn system" hidden></div>';
  if (t.role === "break") return '<div class="turn break"><span>new session' + (t.at ? " · " + esc(new Date(t.at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })) : "") + '</span></div>';
  const who = t.role === "owner" ? "you" : t.role === "peer" ? (t.from || "peer") : t.role === "system" ? "system" : "session";
  const time = t.at ? new Date(t.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
  const tools = t.steps ? toolTree(t) + factsHtml(t.facts) + dqsHtml(t) : (t.tools || []).map((x) => { const key = "t" + (++chatToolSeq); chatTools.set(key, x); return '<div class="tool' + (x.ok === false ? " bad" : "") + '" role="button" tabindex="0" data-read-tool="' + key + '">▸ <b>' + esc(x.name) + '</b> ' + esc(rawCmd() && x.input && typeof x.input.command === "string" ? x.input.command.split(String.fromCharCode(10))[0].slice(0, 160) : (x.description || "")) + '</div>'; }).join("");
  // Owner 28 Nov: hook and system texts (wake-ups, reminders) never show; the work the session did after one
  // shows as the session's own tool lines, in the same place and style as every other turn.
  if (t.role === "system") return tools ? '<div class="turn session">' + tools + '</div>' : "";
  // Owner 26 Nov: only the time, on the same line; colour tells you from the session. Peers keep their name.
  const label = t.role === "peer" ? who + " " + time : t.role === "owner" ? [time, t.source === "harness" ? "" : t.source].filter(Boolean).join(" · ") : time;
  // Owner 1 Dec: what woke the session shows as short labels (Wake-up, Handoff x landed), never the raw input text.
  const ev = (t.events || []).length ? '<div class="ev">' + t.events.map((x) => '<span' + (/failed/.test(x.label) ? ' class="bad"' : '') + '>' + esc(x.label) + '</span>').join("") + '</div>' : "";
  // Owner 28 Nov: the time is clickable and copies a reference to this message, to paste into a request.
  const ref = t.at ? "message in " + RAY + " at " + plainTime(t.at) + (t.text ? ' "' + String(t.text).split(String.fromCharCode(10)).join(" ").slice(0, 60) + '"' : "") : "";
  const tm = ref ? '<span class="tm" role="button" tabindex="0" title="The requests behind this message" data-at="' + esc(t.at) + '" data-ref="' + esc(ref) + '">' + esc(label) + '</span>' : '<span class="tm">' + esc(label) + '</span>';
  // Owner 27 Nov: a chat message is at most five lines; a long or structured reply shows its opening and a
  // "Read" link that opens the whole message, rendered as Markdown, in the modal.
  const long = false; // Owner 1 Dec: whole text in the item; older items fold, the Read button unfolds them
  let body = t.text ? (t.role === "system" ? esc(t.text) : chatMd(long ? chatLead(t.text) : t.text)) : "";
  // Owner 1 Dec: a decision named in a message opens when clicked.
  body = body.replace(/(^|[^\\w"=/-])(d-\\d{8}T\\d{6}-[\\w-]+|oa-[a-z0-9-]+-[0-9a-f]{10,})/g, (m, pre, id) => pre + '<a class="dec" data-decision="' + id + '" href="?decision=' + encodeURIComponent(id) + '">' + id + '</a>');
  let more = "";
  if (long) { const key = "m" + (++chatFullSeq); chatFull.set(key, t.text); more = ' <a class="more" href="#" data-full="' + key + '">Read +' + Math.max(1, chatWords(t.text) - chatWords(chatLead(t.text))) + ' words</a>'; }
  // time goes inside the first paragraph so it sits on the text's own line; Read goes at its end
  if (/^<p[ >]/.test(body)) body = body.replace(/^<p([^>]*)>/, (m) => m + tm); else body = tm + body;
  if (more) body = body.endsWith("</p>") ? body.slice(0, -4) + more + "</p>" : body + more;
  // Owner 27 Nov: a turn with no words (only tool calls) shows no empty row; its tools still show when tool calls are on.
  if (!t.text || !String(t.text).trim()) return tools || ev ? '<div class="turn ' + t.role + '">' + ev + tools + '</div>' : "";
  return '<div class="turn ' + t.role + '">' + ev + '<div class="msg">' + body + '</div>' + tools + '</div>';
}
// Owner 28 Nov: one live line under the chat: what the session is doing, or a countdown to its next wake-up.
let activity = null;
const nowEl = document.getElementById("chat-now"), usageEl = document.getElementById("chat-usage"), pauseBtn = document.getElementById("wake-pause");
let lastUsage = null;
function drawUsage(usage) {
  // Owner 29 Nov: the long usage line was noise. Compact figures; exact numbers on hover. The model is in the picker.
  const short = (n) => n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : n >= 1e3 ? Math.round(n / 1e3) + "k" : String(n);
  const parts = [], exact = [];
  // Owner 1 Dec: say what it is (the size of what the agent reads each turn) and what today cost, not token counts.
  if (Number.isSafeInteger(usage?.contextTokens) && usage.contextTokens >= 0) { parts.push("Context " + short(usage.contextTokens) + " tokens"); exact.push(usage.contextTokens.toLocaleString() + " tokens the agent reads each turn"); }
  if (typeof usage?.todayUsd === "number" && usage.todayUsd >= 0) { parts.push("$" + (usage.todayUsd < 10 ? usage.todayUsd.toFixed(2) : Math.round(usage.todayUsd)) + " today"); exact.push("about $" + usage.todayUsd.toFixed(4) + " today at API prices" + (usage.subscription ? " (paid by your subscription)" : "")); }
  else if (Number.isSafeInteger(usage?.todayTokens) && usage.todayTokens >= 0) { parts.push(short(usage.todayTokens) + " tokens today"); exact.push(usage.todayTokens.toLocaleString() + " tokens today"); }
  usageEl.textContent = parts.join(" · "); usageEl.title = exact.join(" · ") + " · click to see what the agent reads"; usageEl.hidden = !parts.length;
  usageEl.style.cursor = "pointer"; usageEl.onclick = () => harnessContext();
}
const sinceText = (iso) => { const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000)); return s < 60 ? s + " s" : s < 3600 ? Math.round(s / 60) + " min" : s < 86400 ? Math.round(s / 3600) + " h" : Math.round(s / 86400) + " d"; };
function drawNow() {
  if (!nowEl) return;
  const a = activity; if (!a) { nowEl.textContent = ""; return; }
  const esc = (x) => String(x).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
  if (a.state === "running") nowEl.innerHTML = "<b>Working</b> · " + esc(a.text) + (a.since ? " · " + sinceText(a.since) : "");
  else if (a.state === "thinking") nowEl.innerHTML = "<b>Thinking</b>" + (a.since ? " · " + sinceText(a.since) : "");
  else if (a.state === "looking") nowEl.innerHTML = "<b>Looking for the next task</b>" + (a.since ? " · " + sinceText(a.since) : "");
  else if (a.paused) nowEl.innerHTML = "Idle · wake-ups paused";
  else if (a.wakeAt && a.wakeAt > Date.now()) { const s = Math.round((a.wakeAt - Date.now()) / 1000); nowEl.innerHTML = "Idle · wakes in <b>" + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0") + "</b>"; }
  else nowEl.textContent = (a.since ? "Idle · " + sinceText(a.since) : "Idle") + " · no wake-up scheduled";
  // Pause sits beside the countdown; it switches the project's automatic wake-ups off and on.
  pauseBtn.hidden = a.state !== "idle" && !a.paused; pauseBtn.textContent = a.paused ? "Resume" : "Pause";
}
pauseBtn.onclick = async () => {
  if (!activity) return; const paused = !activity.paused; pauseBtn.disabled = true;
  try {
    const r = await fetch("/api/rays/" + encodeURIComponent(RAY) + "/wake", { method: "POST", headers: { "content-type": "application/json", "x-decision-token": DECISION_TOKEN }, body: JSON.stringify({ paused }) });
    if (r.ok) { activity.paused = paused; drawNow(); }
  } finally { pauseBtn.disabled = false; }
};
setInterval(() => { if (document.visibilityState !== "hidden") drawNow(); }, 1000);
const chatUrl = (b) => "/api/rays/" + encodeURIComponent(RAY) + "/chat?limit=200" + (b != null ? "&before=" + b : "") + (sideTab === "legacy" ? "&legacy=1" : "");
// Owner 1 Dec: coming back to the page shows the last chat at once, then refreshes it.
function primeChat() { try { const c = JSON.parse(sessionStorage.getItem("chat-" + RAY + (sideTab === "legacy" ? "-legacy" : "")) || "null");
  if (c && c.turns && !log.childElementCount) { takeDecisions(c); chatTurns = c.turns.slice(); chat = { end: c.end, before: c.before, signature: "", session: c.session, base: c.start }; drawChatLog(); log.scrollTop = log.scrollHeight; } } catch {} }
async function loadChat() {
  if (chatLoading || loadingOlder) return; chatLoading = true;
  try {
    const r = await fetch(chatUrl(null), { cache: "no-store" });
    if (!r.ok) { drawUsage(null); return; }
    const page = await r.json();
    try { sessionStorage.setItem("chat-" + RAY + (sideTab === "legacy" ? "-legacy" : ""), JSON.stringify(page)); } catch {}
    activity = page.activity || null; drawNow();
    // Usage can change on a stream snapshot or at midnight without a new visible turn.
    drawUsage(page.usage);
    const signature = JSON.stringify([page.session, page.end, page.turns, page.decisions || null]);
    if (signature === chat.signature && log.childElementCount) return;
    takeDecisions(page);
    const follow = log.scrollHeight - log.scrollTop - log.clientHeight < 60 || !chat.end;
    const top = log.scrollTop;
    if (!chat.end || chat.session !== page.session || page.start > chat.end || page.end < chat.end) {
      chatTurns = page.turns.slice(); chatOpen.clear();
      chat = { end: page.end, before: page.before, signature, session: page.session, base: page.start };
      olderBtn.hidden = page.before == null; olderLabel(page);
    } else {
      // Owner 26 Nov: new messages must not reset the scroll or drop older pages.
      const base = chat.base ?? 0;
      page.turns.forEach((t, i) => { chatTurns[page.start + i - base] = t; });
      chat = { ...chat, end: page.end, signature, session: page.session };
    }
    drawChatLog();
    if (!follow) log.scrollTop = top;
    if (follow) log.scrollTop = log.scrollHeight;
  } catch { drawUsage(null); } finally { chatLoading = false; }
}
let loadingOlder = false;
// Keep the explicit button as a fallback and preserve the scroll anchor on prepend.
function olderLabel(page) {
  const total = Math.max(1, Math.ceil((page.total ?? page.end ?? 0) / 200)), left = Math.ceil((chat.before ?? 0) / 200);
  olderBtn.textContent = "Load older messages · " + (total - left) + " of " + total + " pages loaded";
}
olderBtn.onclick = async () => {
  if (chat.before == null || loadingOlder || chatLoading) return;
  loadingOlder = true; try {
  const r = await fetch(chatUrl(chat.before), { cache: "no-store" });
  if (!r.ok) return;
  const page = await r.json();
  const h = log.scrollHeight;
  chatTurns = page.turns.concat(chatTurns); chat.base = page.start; drawChatLog();
  log.scrollTop += log.scrollHeight - h;
  chat.before = page.before; olderBtn.hidden = page.before == null; olderLabel(page);
  } catch {} finally { loadingOlder = false; }
};
// Owner 29 Nov: the time opens every request to the model behind this message: when, how big, how much came
// from the cache, and which tools it ran. The reference to the message is copied from there.
const fmtN = (n) => Number(n || 0).toLocaleString();
document.addEventListener("click", async e => {
  const el = e.target.closest && e.target.closest(".tm[data-ref]"); if (!el) return;
  const all = [...log.querySelectorAll(".tm[data-at]")], next = all[all.indexOf(el) + 1];
  const q = "from=" + encodeURIComponent(el.dataset.at) + (next ? "&to=" + encodeURIComponent(next.dataset.at) : "");
  beginPanel({ req: el.dataset.at });
  pbody.innerHTML = '<div class="pcard reqs"><p class="mute">Loading…</p></div>'; panel.classList.toggle("wide", true); showPanel();
  let rows = [];
  try { rows = (await (await fetch("/api/rays/" + encodeURIComponent(RAY) + "/requests?" + q, { cache: "no-store" })).json()).requests || []; } catch {}
  const sum = (k) => rows.reduce((a, r) => a + (r[k] || 0), 0);
  const total = sum("total"), cached = sum("cacheRead");
  const money = (v, known) => known === false ? "price unknown" : "$" + (v < 0.01 ? v.toFixed(4) : v.toFixed(2));
  const head = '<h3>' + rows.length + (rows.length === 1 ? " request" : " requests") + ' · ' + money(sum("price"), rows.every(r => r.priceKnown !== false)) + '</h3><p class="mute">' + fmtN(total) + ' tokens sent in all, ' +
    (total ? Math.round(100 * cached / total) : 0) + '% read from the cache · ' + fmtN(sum("output")) + ' tokens back · list prices</p>';
  const table = rows.length ? '<table class="req-table"><thead><tr><th>Time</th><th>Sent</th><th>From cache</th><th>New to cache</th><th>Fresh</th><th>Back</th><th>Price</th><th>Ran</th></tr></thead><tbody>' +
    rows.map((r) => '<tr><td>' + esc(new Date(r.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })) + '</td><td>' + fmtN(r.total) + '</td><td>' + fmtN(r.cacheRead) + '</td><td>' + fmtN(r.cacheWrite) + '</td><td>' + fmtN(r.input) + '</td><td>' + fmtN(r.output) + '</td><td>' + esc(money(r.price || 0, r.priceKnown)) + '</td><td>' +
      esc(r.tools.length ? r.tools.join(", ") : r.text ? "reply" : "") + '</td></tr>' +
      ((r.reply || (r.toolInputs || []).length) ? '<tr class="req-detail"><td colspan="8">' + (r.reply ? '<div class="req-reply">' + esc(r.reply) + '</div>' : '') +
        (r.toolInputs || []).map(x => '<div class="req-tool"><b>' + esc(x.name) + '</b> ' + esc(x.summary) + '</div>').join("") + '</td></tr>' : '')).join("") + '</tbody></table>' : '<p class="mute">No requests recorded for this message.</p>';
  pbody.innerHTML = '<div class="pcard reqs">' + head + table + '<p><button type="button" id="copy-ref">Copy reference</button></p></div>';
  pbody.querySelector("#copy-ref").onclick = async (ev) => {
    try { await navigator.clipboard.writeText(el.dataset.ref); ev.target.textContent = "Copied"; } catch { ev.target.textContent = "Copy failed"; }
  };
});
document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches(".tm[data-ref]")) { e.preventDefault(); e.target.click(); } });
document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches(".tool[data-read-tool]")) { e.preventDefault(); e.target.click(); } });
// Owner 28 Nov: model switch beside Tools. Shows the model the session runs now; a different choice is saved for the
// project and used from its next session start (the option then reads "next session").
const modelSel = document.getElementById("model");
// Owner 29 Nov "where is model selection?": the list takes seconds to load; show the box at once and retry on failure.
try { if (modelSel && !modelSel.options.length) { const o = document.createElement("option"); o.value = "default"; o.textContent = "Model…"; modelSel.append(o); } } catch {}
const modelName = (m) => m ? m.replace(/^claude-/, "").replace(/-[0-9]{8}$/, "").replace(/-([0-9]+)-([0-9]+)$/, " $1.$2") : "";
async function loadModel(post) {
  if (!modelSel) return;
  try {
    const r = await fetch("/api/rays/" + encodeURIComponent(RAY) + "/model", post ? { method: "POST", headers: { "content-type": "application/json", "x-decision-token": DECISION_TOKEN }, body: JSON.stringify({ model: post }) } : { cache: "no-store" });
    if (!r.ok) { modelLoaded = false; setTimeout(ensureModel, 15000); return; }
    const m = await r.json();
    const live = modelName(m.live), opts = [["default", live || "default"]].concat((m.models || []).map(x => [x.id, x.name || x.id]));
    if (m.saved !== "default" && !opts.some(([id]) => id === m.saved)) opts.push([m.saved, m.saved + " · unavailable"]);
    modelSel.replaceChildren(...opts.map(([value, label]) => {
      const option = document.createElement("option"); option.value = value;
      option.textContent = label + (value !== "default" && m.saved === value && m.live !== value ? (m.harness ? " · from the next message" : " · next session") : "");
      return option;
    }));
    modelSel.title = m.error || (m.harness ? "Model for the next message" : "Model for the next session");
    modelSel.value = m.saved;
  } catch { modelLoaded = false; setTimeout(ensureModel, 15000); }
}
let modelLoaded = false, modelSave = Promise.resolve();
if (modelSel) { modelSel.onchange = () => { const choice = modelSel.value; modelSave = modelSave.then(() => loadModel(choice)); }; }
// Loaded once the chat tab is first shown, not on page load.
function ensureModel() { if (!modelLoaded && modelSel) { modelLoaded = true; loadModel(); } }
const rawBox = document.getElementById("raw-cmd");
function rawCmd() { try { return localStorage.getItem("board-raw-commands") === "1"; } catch { return false; } }
rawBox.checked = rawCmd();
rawBox.onchange = (e) => { try { localStorage.setItem("board-raw-commands", e.target.checked ? "1" : "0"); } catch {} location.reload(); };
const sysBox = document.getElementById("sys");
sysBox.checked = true; try { sysBox.checked = localStorage.getItem("board-show-tools:" + RAY) !== "0"; /* owner 28 Nov: tools on by default */ } catch {}
log.classList.toggle("sys", sysBox.checked);
sysBox.onchange = (e) => { log.classList.toggle("sys", e.target.checked); try { localStorage.setItem("board-show-tools:" + RAY, e.target.checked ? "1" : "0"); } catch {} };
const sidebar = document.getElementById("docs-sidebar"), docTree = document.getElementById("docs-tree");
const docSearch = document.getElementById("docs-search"), docToggle = document.getElementById("docs-toggle");
let docSignature = "", currentDoc = "", docRequest = 0;
let docSort = "date";
function toggleDocs(open) {
  sidebar.hidden = !open; document.getElementById("project-layout").classList.toggle("docs-open",open);
  docToggle.setAttribute("aria-expanded",String(open));
}
docToggle.onclick = () => toggleDocs(sidebar.hidden);
document.getElementById("docs-close").onclick = () => toggleDocs(false);
document.addEventListener("keydown", e => { if(e.key==="Escape" && !e.defaultPrevented && !sidebar.hidden && panel.hidden) toggleDocs(false); });

function updateDocTree(force = false) {
  const tree = P?.docTree || [], q = (docSearch.value || "").trim().toLowerCase();
  const signature = JSON.stringify([tree,q,currentDoc,P?.decisionInbox,docSort]);
  if (!force && signature === docSignature) return;
  docSignature = signature;
  document.getElementById("docs-sort").innerHTML = sortControls();
  const expanded = new Set([...docTree.querySelectorAll("details[open]")].map(d=>d.dataset.group));
  const build = (nodes, parent = "", matched = false) => nodes.map(n=>{
    const name = parent + "/" + n.label, own = matched || !q || (n.label + " " + (n.path || "")).toLowerCase().includes(q) ||
      (name==="/Decisions" && (P?.decisionInbox || []).some(x=>(x.id+" "+x.decision?.title).toLowerCase().includes(q)));
    const children = n.children ? build(sortDocuments(n.children, docSort),name,matched || (!!q && own)) : "";
    if (!own && !children) return "";
    const link = n.path ? '<a data-doc="' + esc(n.path) + '" href="' + esc(docLink(n)) + '"' +
      (currentDoc === n.path ? ' aria-current="page"' : '') + '>' + esc(n.label) + '</a>' : esc(n.label);
    return '<li>' + (n.children ? '<details data-group="' + esc(name) + '"' + (q || expanded.has(name) || currentDoc && n.children.some(x=>currentDoc.startsWith(x.path || "NO_MATCH")) ? ' open' : '') +
      '><summary>' + (n.path ? esc(n.label) : link) + '</summary>' + (n.path ? link : "") + '<ul>' + (children || "<li>No documents</li>") + '</ul></details>' : link) + '</li>';
  }).join("");
  docTree.innerHTML = '<ul>' + build(tree) + '</ul>';
  const decisions = P?.decisionInbox || [];
  const group = [...docTree.querySelectorAll("details")].find(el=>el.dataset.group==="/Decisions");
  if (group && decisions.length) {
    const ul = group.querySelector("ul");
    for (const x of decisions.filter(x=>!q || (x.id+" "+x.decision?.title).toLowerCase().includes(q))) {
      const li=document.createElement("li"), a=document.createElement("a");
      a.href=API+"/decision?id="+encodeURIComponent(x.id);
      a.textContent=(x.decision?.title || x.id)+(x.state==="pending"?" · waiting":"");
      a.dataset.decision=x.id;
      li.append(a); ul.append(li);
    }
  }
}
docSearch.oninput = () => updateDocTree(true);
document.getElementById("docs-sort").onclick = e => { const sort = e.target.closest("button[data-sort]"); if (sort) { docSort = sort.dataset.sort; updateDocTree(true); renderSideTabs(); } };
async function openDocument(relative) {
  beginPanel({ doc: relative });
  const request = docRequest; currentDoc = relative;
  const item = ["documents", "notes", "plans", "insights", "decisions"].flatMap(key => P?.library?.[key] || []).find(x => x.path === relative) || { path: relative, title: relative.split("/").pop() };
  pbody.innerHTML = '<div class="pcard pdoc"><h2>' + esc(item.title) + '</h2>' + modalLinks(docLink(item), docPdf(item)) +
    '<div class="doc-body">Loading document…</div></div>';
  panel.classList.toggle("wide", true); showPanel();
  const docContent = pbody.querySelector(".doc-body");
  updateDocTree(true);
  if (typeof matchMedia === "function" && matchMedia("(max-width: 900px)").matches) toggleDocs(false);
  try {
    const response = await fetch(API + "/doc?path=" + encodeURIComponent(relative), {cache:"no-store"});
    if (!response.ok) throw Error("Document unavailable (" + response.status + ")");
    const html = await response.text(); if (request !== docRequest) return;
    const fragment = new DOMParser().parseFromString(html,"text/html");
    const data = JSON.parse(fragment.getElementById("doc-data").textContent);
    const article = document.createElement("article"); article.className="board-document";
    docContent.replaceChildren(article);
    await renderBoardDocument(article,data,RAY);
  } catch(err) { if(request===docRequest) docContent.textContent=err.message; }
}
docTree.onclick = e => { if(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; const a=e.target.closest("a[data-doc]"); if(a){e.preventDefault();openDocument(a.dataset.doc);return;}
  const d=e.target.closest("a[data-decision]"); if(d){e.preventDefault();toggleDocs(false);openDecision(RAY,d.dataset.decision);}
};
pbody.addEventListener("click", e => { const a=e.target.closest(".doc-body a[href], .mdoc a[href], .plinks a[href]"); if(!a || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)return; const u=new URL(a.href,location.href);
  if(u.origin===location.origin && (u.pathname===API+"/doc" || u.pathname==="/board/doc") && u.searchParams.get("path")?.startsWith(RAY+"/")){e.preventDefault();openDocument(u.searchParams.get("path"));} });

// Owner 2 Dec: the side tabs are only what belongs to the project: Chat, Docs, Decisions. Counts show only what
// waits for the owner (open decisions). Skills, Workers, Code and Services are shared places in the top bar.
var SIDE_TABS = ["chat", "docs", "decisions"];
var sideTab = "chat"; try { sideTab = localStorage.getItem("board-side-tab-" + RAY) || "chat"; } catch {}
if (!SIDE_TABS.includes(sideTab)) sideTab = { notes: "docs", changes: "docs", plans: "docs", insights: "docs", documents: "docs" }[sideTab] || "chat";
const shortDate = (v) => { const d = v == null ? null : new Date(v); return d && !isNaN(d) ? d.toLocaleString([], { month: "short", day: "numeric" }) : ""; };
// Owner 2 Dec: "settings, skills, workers, code, and services should be in top left corner as they are shared across
// projects". Each is a board-wide page: rows grouped by project under a plain heading; projects with nothing are left out.
const handoffBad = (h) => /fail|missing|lost|dead|stale/i.test(h.state) && !h.applied && !h.supersede;
const TASK_LIVE = ["running", "validating", "fixing"];
const taskFailed = (t) => t.status === "failed";
function modelOptions(models, sel) {
  return (models || []).map(m => '<option value="' + esc(m.id) + '"' + (m.id === sel ? " selected" : "") + '>' + esc(m.name) + '</option>').join("") +
    ((models || []).some(m => m.id === sel) || !sel ? "" : '<option value="' + esc(sel) + '" selected>' + esc(sel) + '</option>');
}
const canEdit = () => !P || !!P.editEnabled;
const rayHead = (ray) => '<h3 class="ray-h" data-no-translate><a href="/board/p/' + encodeURIComponent(ray) + '">' + esc(ray) + '</a></h3>';
var SHARED = {}, sharedBusy = {}, sharedMore = new Set(), codeAgain = 0;
async function loadShared(place) {
  if (!place || place === "project" || sharedBusy[place]) return; sharedBusy[place] = true;
  try {
    const r = await fetch("/api/board/shared/" + place, { cache: "no-store" });
    const d = await r.json(); if (!r.ok) throw Error(d.error || "Not available");
    SHARED[place] = d;
  } catch (e) { SHARED[place] = { ...(SHARED[place] || {}), error: e.message }; }
  finally { sharedBusy[place] = false; }
  if (place === "workers") placeCounts();
  // Repos read their git data in the background on first ask; ask again every 5 s for a minute until it is in.
  if (place === "code" && codeAgain < 12 && (SHARED.code.projects || []).some(p => p.repos.some(r => !r.commits.length && !r.error))) { codeAgain++; setTimeout(() => loadShared("code"), 5000); }
  if (VIEW === place) renderShared();
}
// Code: each project's repos with their newest commits.
function codeRows(d) {
  return (d.projects || []).map(p => rayHead(p.ray) + p.repos.map(r => '<div class="repo"><b>' + esc(r.name) + '</b> <small>' + esc(r.branch || "") + (r.dirty ? ' · ' + r.dirty + ' uncommitted' : '') + (r.error ? ' · ' + esc(r.error) : '') + '</small>' +
    (r.commits || []).slice(0, 5).map(c => '<div class="lrow"><a class="t" href="/board/diff?hash=' + encodeURIComponent(c.hash) + '&ray=' + encodeURIComponent(p.ray) + '" target="_blank" rel="noopener">' + esc(c.subject) + '</a><time title="' + esc(c.hash) + '">' + esc(shortDate(c.at)) + '</time></div>').join("") + '</div>').join("")).join("");
}
// Services: address and up/down; the row opens the service with Restart.
function serviceRows(d) {
  return (d.projects || []).map(p => rayHead(p.ray) + p.services.map(x => { const up = x.status === "running";
    return '<div class="lrow srow' + (up ? ' up' : ' bad') + '" data-svc="' + esc(x.name) + '" data-ray="' + esc(p.ray) + '" title="' + esc(x.command) + '"><span class="t">' + esc(x.name) + '</span>' +
      (x.address ? '<a class="addr" href="' + esc(x.address) + '" target="_blank" rel="noopener">' + esc(x.address.replace("http://", "")) + '</a>' : '') +
      '<span class="hs">' + (up ? 'up' : esc(x.status === "stopped" ? "down" : x.status)) + '</span></div>'; }).join("")).join("");
}
function openService(ray, name) {
  const p = ((SHARED.services || {}).projects || []).find(x => x.ray === ray), s = p && p.services.find(x => x.name === name); if (!s) return;
  beginPanel({ service: name });
  pbody.innerHTML = '<div class="pcard"><h2>' + esc(s.name) + '</h2><div class="ctx">' + esc(ray) + ' · ' + (s.status === "running" ? "up" : esc(s.status === "stopped" ? "down" : s.status)) + (s.since ? ' · since ' + esc(shortDate(s.since)) : '') + (s.pid ? ' · pid ' + esc(s.pid) : '') + '</div>' +
    (s.address ? '<p><a href="' + esc(s.address) + '" target="_blank" rel="noopener">' + esc(s.address) + '</a></p>' : '') +
    '<pre class="req">' + esc(s.command) + '</pre><p class="ctx">' + esc(s.directory) + '</p>' +
    (s.managed ? '<div class="row"><output id="svc-out" aria-live="polite"></output><button type="button" id="svc-restart" data-ray="' + esc(ray) + '" data-svc="' + esc(name) + '"' + (canEdit() ? '' : ' disabled') + '>Restart</button></div>' : '') + '</div>';
  showPanel();
}
pbody.addEventListener("click", async (e) => {
  const b = e.target.closest && e.target.closest("#svc-restart"); if (!b) return;
  const out = document.getElementById("svc-out"); b.disabled = true; out.textContent = "Restarting…";
  try {
    const r = await fetch("/api/rays/" + encodeURIComponent(b.dataset.ray) + "/services/" + encodeURIComponent(b.dataset.svc) + "/restart", { method: "POST" });
    const d = await r.json(); if (!r.ok) throw Error(d.error || "Restart failed");
    out.textContent = "Restarted"; loadShared("services");
  } catch (x) { out.textContent = x.message; } finally { b.disabled = false; }
});
// Workers: per project its roles (with the model each runs on), its tasks, live first, and today's ChatGPT jobs.
const jobWord = (h) => h.applied ? "applied" : h.supersede ? "set aside" : handoffBad(h) ? "failed" : h.state === "done" ? "done" : /queue|wait|shelf|plan/.test(h.state) ? "planned" : h.state;
function workerRows(d) {
  const order = { failed: 0, running: 1, validating: 1, fixing: 1, planned: 2, done: 3, applied: 3 }, edit = canEdit();
  const sections = (d.projects || []).map(p => {
    const busy = p.tasks.filter(t => TASK_LIVE.includes(t.status));
    const roles = p.roles.map(r => { const t = busy.find(x => x.role === r.role);
      return '<div class="lrow"><span class="t">' + esc(r.role) + '<small> · ' + esc(t ? t.title : "idle") + '</small></span>' +
        '<select data-role="' + esc(r.role) + '" data-ray="' + esc(p.ray) + '" aria-label="Model for ' + esc(r.role) + '"' + (edit ? "" : " disabled") + '>' + modelOptions(d.models, r.model) + '</select></div>'; }).join("");
    const tasks = [...p.tasks].sort((a, b) => (order[a.status] ?? 4) - (order[b.status] ?? 4) || String(b.createdAt).localeCompare(String(a.createdAt)));
    const open = tasks.filter(t => (order[t.status] ?? 4) < 3), done = tasks.filter(t => (order[t.status] ?? 4) >= 3);
    const shownDone = sharedMore.has(p.ray) ? done : done.slice(0, 5);
    const taskRow = (t) => '<div class="lrow trow' + (taskFailed(t) ? ' bad' : TASK_LIVE.includes(t.status) ? ' live' : '') + '" data-task="' + esc(t.id) + '" data-ray="' + esc(p.ray) + '"><span class="t">' + esc(t.title) + '<small> · ' + esc(t.role) + '</small></span>' +
      '<span class="hs">' + esc(t.status) + ((t.attempts || []).length ? ' · ' + t.attempts.length + '/' + (t.maxAttempts || 3) : '') + '</span><time>' + esc(shortDate(t.createdAt)) + '</time></div>';
    const jobs = p.handoffs.map(h => '<div class="lrow hrow' + (jobWord(h) === "failed" ? ' bad' : '') + '" data-job="' + esc(h.name) + '" data-ray="' + esc(p.ray) + '"><span class="t">' + esc(h.name) + '<small> · chatgpt</small></span><span class="hs" title="' + esc(h.failureReason || h.state) + '">' + esc(jobWord(h)) + (h.minutes ? ' · ' + Math.round(h.minutes) + 'm' : '') + '</span><time>' + esc(String(h.finishedAt || h.startedAt || "").slice(11, 16)) + '</time></div>').join("");
    return rayHead(p.ray) + open.map(taskRow).join("") + shownDone.map(taskRow).join("") + jobs +
      (done.length > shownDone.length ? '<button type="button" class="quiet more" data-more-ray="' + esc(p.ray) + '">More</button>' : '') + '<div class="roles">' + roles + '</div>';
  }).join("");
  const add = edit && (d.projects || []).length ? '<form id="role-add" class="role-add"><select name="ray" aria-label="Project">' + (d.projects || []).map(p => '<option data-no-translate' + (p.ray === RAY ? ' selected' : '') + '>' + esc(p.ray) + '</option>').join("") + '</select><input name="role" placeholder="Role" maxlength="40" pattern="[A-Za-z0-9][A-Za-z0-9_-]*" required><button type="submit">Add</button></form>' : '';
  return sections + add + '<p class="err" id="roles-err"></p>';
}
async function postRole(ray, body) {
  const err = document.getElementById("roles-err"); if (err) err.textContent = "";
  try {
    const r = await fetch("/api/rays/" + encodeURIComponent(ray) + "/roles", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json(); if (!r.ok) throw Error(d.error || "Not saved");
    const p = ((SHARED.workers || {}).projects || []).find(x => x.ray === ray); if (p) p.roles = d.roles || p.roles;
    return true;
  } catch (e) { if (err) err.textContent = e.message; return false; }
}
// Skills: the library, alphabetical, one switch each. "New projects" switches the defaults; a project switches its own.
var skillsFor = ""; try { skillsFor = localStorage.getItem("board-skills-for") || ""; } catch {}
// Which projects have a skill on: their names when a few, else how many (all names on hover).
const usedText = (list) => list.length <= 4 ? list.join(", ") : list.length + " projects";
const skillOn = (d, s) => { if (!skillsFor) return !!s.on; const p = (d.projects || []).find(x => x.ray === skillsFor); return !!(p && p.on[s.name]); };
function skillRows(d) {
  if (skillsFor && !(d.projects || []).some(p => p.ray === skillsFor)) skillsFor = "";
  const edit = canEdit();
  return '<label class="skills-for"><select id="skills-for" aria-label="Skills for"><option value="">New projects</option>' + (d.projects || []).map(p => '<option data-no-translate value="' + esc(p.ray) + '"' + (p.ray === skillsFor ? ' selected' : '') + '>' + esc(p.ray) + '</option>').join("") + '</select></label>' +
    '<div class="skills">' + (d.skills || []).map(s => '<label class="lrow sk"><span class="t">' + esc(s.name) + '<small>' + esc(s.description || (s.missing ? "not in the skills folder" : "")) + '</small><small class="used" data-used="' + esc(s.name) + '" title="' + esc((s.projects || []).join(", ")) + '">' + esc(usedText(s.projects || [])) + '</small></span>' +
      '<input type="checkbox" data-skill="' + esc(s.name) + '"' + (skillOn(d, s) ? " checked" : "") + (edit ? "" : " disabled") + ' aria-label="' + esc(s.name) + '"></label>').join("") + '</div><p class="err" id="skills-err"></p>';
}
async function flipSkill(c) {
  const d = SHARED.skills, name = c.dataset.skill, on = c.checked, err = document.getElementById("skills-err"); if (err) err.textContent = "";
  const s = (d.skills || []).find(x => x.name === name), ray = skillsFor;
  const apply = (v) => { if (!s) return;
    if (!ray) s.on = v; else { const p = d.projects.find(x => x.ray === ray); if (p) p.on[name] = v;
      s.projects = d.projects.filter(x => x.on[name]).map(x => x.ray);
      const used = document.querySelector('[data-used="' + CSS.escape(name) + '"]'); if (used) { used.textContent = usedText(s.projects); used.title = s.projects.join(", "); } } };
  apply(on);
  try {
    const r = ray ? await fetch("/api/rays/" + encodeURIComponent(ray) + "/skills", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ skills: { [name]: on } }) })
      : await fetch("/api/board/defaults", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ skills: { [name]: on } }) });
    const x = await r.json(); if (!r.ok) throw Error(x.error || "Not saved");
  } catch (x) { c.checked = !on; apply(!on); if (err) err.textContent = x.message; }
}
const SHARED_RENDER = { skills: skillRows, workers: workerRows, code: codeRows, services: serviceRows };
function renderShared() {
  const list = document.getElementById("shared-list"); if (!list || VIEW === "project") return;
  const d = SHARED[VIEW];
  if (!d) { if (!list.dataset.view || list.dataset.view !== VIEW) list.innerHTML = '<p class="empty">Loading…</p>'; list.dataset.view = VIEW; return; }
  // A model select the owner is using is not redrawn under them.
  if (list.dataset.view === VIEW && list.contains(document.activeElement) && document.activeElement.matches("select,input")) return;
  const top = list.scrollTop;
  list.innerHTML = (d.error ? '<p class="err">' + esc(d.error) + '</p>' : '') + (SHARED_RENDER[VIEW] ? SHARED_RENDER[VIEW](d) : "");
  if (list.dataset.view === VIEW) list.scrollTop = top; list.dataset.view = VIEW;
}
function placeCounts() {
  const d = SHARED.workers, i = document.getElementById("workers-count"); if (!i || !d || !d.projects) return;
  i.textContent = d.projects.reduce((n, p) => n + p.tasks.filter(taskFailed).length + p.handoffs.filter(handoffBad).length, 0) || "";
}
const sharedList = document.getElementById("shared-list");
sharedList.addEventListener("change", async (e) => {
  if (e.target.id === "skills-for") { skillsFor = e.target.value; try { localStorage.setItem("board-skills-for", skillsFor); } catch {} renderShared(); return; }
  const c = e.target.closest("input[data-skill]"); if (c) { flipSkill(c); return; }
  const s = e.target.closest("select[data-role]");
  if (s) { const was = [...s.options].find(o => o.defaultSelected); if (!(await postRole(s.dataset.ray, { role: s.dataset.role, model: s.value })) && was) s.value = was.value; }
});
sharedList.addEventListener("submit", async (e) => {
  if (e.target.id !== "role-add") return; e.preventDefault();
  const f = e.target, role = f.elements.role.value.trim(); if (!role) return;
  if (await postRole(f.elements.ray.value, { role, model: "claude-opus-5-5" })) { f.reset(); renderShared(); }
});
sharedList.addEventListener("click", (e) => {
  if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.target.closest("a")) return;
  const more = e.target.closest("button[data-more-ray]"); if (more) { sharedMore.add(more.dataset.moreRay); renderShared(); return; }
  const t = e.target.closest(".trow[data-task]");
  if (t) { const p = (SHARED.workers.projects || []).find(x => x.ray === t.dataset.ray), task = p && p.tasks.find(x => x.id === t.dataset.task); if (task) openTaskCard("task", task.id, task, 0, p.ray); return; }
  const j = e.target.closest(".hrow[data-job]");
  if (j) { const p = (SHARED.workers.projects || []).find(x => x.ray === j.dataset.ray), h = p && p.handoffs.find(x => x.name === j.dataset.job); if (h) openJob(h.name, p.ray, h); return; }
  const s = e.target.closest(".srow[data-svc]"); if (s) openService(s.dataset.ray, s.dataset.svc);
});
// Docs: one list of documents, notes, plans and insights, newest first; each item folds to its title and two lines,
// and opens in the reader. The light list comes from its own cached endpoint; the full text loads only when opened.
var DOCS = null, docsBusy = false, docsShown = 60;
async function loadDocs() {
  if (docsBusy) return; docsBusy = true;
  try {
    const r = await fetch("/api/rays/" + encodeURIComponent(RAY) + "/docs", { cache: "no-store" });
    const d = await r.json(); if (!r.ok) throw Error(d.error || "Documents unavailable");
    DOCS = d.items || [];
  } catch (e) { if (!DOCS) DOCS = { error: e.message }; }
  finally { docsBusy = false; }
  if (sideTab === "docs") renderSideTabs();
}
const itemTime = (x) => x.mtime != null ? x.mtime : (Date.parse(x.date) || 0);
const newest = (items) => [...items].sort((a, b) => itemTime(b) - itemTime(a) || String(b.path).localeCompare(String(a.path)));
const KIND_WORD = { note: "note", plan: "plan", insight: "insight" };
const dayOf = (x) => x.mtime != null ? shortDate(x.mtime) : /^\\d{4}-\\d{2}-\\d{2}$/.test(x.date || "") ? shortDate(x.date + "T12:00:00") : x.date || "";
function foldRow(x, preview, kind) {
  return '<a class="fold" data-doc="' + esc(x.path) + '" href="' + esc(docLink(x)) + '"><span class="ft">' + esc(x.title) + (kind ? '<i>' + esc(kind) + '</i>' : '') + '</span><time>' + esc(dayOf(x)) + '</time>' +
    (preview ? '<p>' + esc(preview) + '</p>' : '') + '</a>';
}
function docRow(x) { return foldRow(x, String(x.text || "").replace(/\\s+/g, " ").trim(), ""); }
function docsRows() {
  if (!DOCS) { loadDocs(); return '<p class="empty">Loading…</p>'; }
  if (DOCS.error) return '<p class="err">' + esc(DOCS.error) + '</p>';
  return DOCS.slice(0, docsShown).map(x => foldRow(x, x.preview, KIND_WORD[x.kind] || "")).join("") +
    (DOCS.length > docsShown ? '<button type="button" class="quiet more" data-more="docs">More</button>' : '');
}
// Decisions: open ones first, then answered; each opens the decision window. The decision records follow.
const decisionWhen = (x) => { const m = /(\\d{4})(\\d{2})(\\d{2})T/.exec(x.id || ""); return m ? shortDate(m[1] + "-" + m[2] + "-" + m[3] + "T12:00:00") : ""; };
// Only a pending decision waits on the owner: one with an answer file (even still in pending/) is answered, and a
// broken record is not a question; neither counts toward the badge.
const decisionOpen = (x) => x.state === "pending" && !x.answer;
function decisionRows() {
  const D = P.decisionInbox || [];
  const row = (x) => '<div class="lrow' + (x.state === "error" ? ' bad' : '') + '"><a class="t" data-decision="' + esc(x.id) + '" href="' + API + '/decision?id=' + encodeURIComponent(x.id) + '">' + esc(x.decision?.title || x.id) + '</a><time>' + esc(decisionWhen(x)) + '</time></div>';
  const open = D.filter(decisionOpen), done = D.filter(x => !decisionOpen(x));
  const records = newest((P.library || {}).decisions || []);
  return '<h3>Open</h3>' + (open.map(row).join("") || '<p class="empty">None.</p>') +
    (done.length ? '<h3>Answered</h3>' + done.map(row).join("") : '') +
    (records.length ? '<h3>Records</h3>' + records.map(docRow).join("") : '');
}
function sideRows(key) {
  if (key === "docs") return docsRows();
  if (key === "decisions") return decisionRows();
  return "";
}
// Owner 27 Nov: the chat column is resizable; the width is remembered per browser.
(function () {
  const grip = document.getElementById("chat-resize"), proj = grip && grip.closest && grip.closest(".proj"); if (!grip || !proj) return;
  try { const w = Number(localStorage.getItem("board-chat-width")); if (w >= 280) proj.style.setProperty("--chatw", w + "px"); } catch {}
  grip.addEventListener("pointerdown", (e) => {
    e.preventDefault(); grip.setPointerCapture(e.pointerId); grip.classList.add("on");
    const move = (ev) => { const w = Math.min(Math.max(280, window.innerWidth - ev.clientX), Math.round(window.innerWidth * 0.7)); proj.style.setProperty("--chatw", w + "px"); };
    const up = () => { grip.classList.remove("on"); grip.removeEventListener("pointermove", move); grip.removeEventListener("pointerup", up);
      try { localStorage.setItem("board-chat-width", parseInt(getComputedStyle(proj).getPropertyValue("--chatw")) || 420); } catch {} };
    grip.addEventListener("pointermove", move); grip.addEventListener("pointerup", up);
  });
})();
function renderSideTabs() {
  for (const b of document.querySelectorAll("#side-tabs button")) {
    const k = b.dataset.tab, i = b.querySelector("i");
    if (i) i.textContent = k === "decisions" ? ((P.decisionInbox || []).filter(decisionOpen).length || "") : "";
    if (k === sideTab) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
  }
  const lib = document.getElementById("side-lib"), chatOn = sideTab === "chat";
  document.getElementById("log").hidden = !chatOn; document.getElementById("chat-opts").hidden = !chatOn;
  const compose = document.getElementById("chat-compose"); if (compose) compose.style.display = sideTab === "chat" ? "" : "none";
  lib.hidden = chatOn; if (!chatOn) lib.innerHTML = sideRows(sideTab);
  lib.closest(".chat").classList.toggle("lib-on", !chatOn);
}
document.getElementById("side-tabs").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-tab]"); if (!b) return;
  sideTab = b.dataset.tab; try { localStorage.setItem("board-side-tab-" + RAY, sideTab); } catch {}
  renderSideTabs();
  if (sideTab === "docs") loadDocs();
});
function openJob(name, ray, job) {
  const h = job || (P.handoffs || []).find(x => x.name === name); if (!h) return;
  beginPanel({ job: name });
  pbody.innerHTML = '<div class="pcard"><h2>' + esc(name) + '</h2><div class="ctx">' + esc(h.state) + (h.minutes ? ' · ' + Math.round(h.minutes) + ' min' : '') +
    (h.failureReason ? ' · ' + esc(h.failureReason) : '') + (h.applied ? ' · applied ' + esc(String(h.applied).slice(0, 7)) : '') + '</div>' +
    '<div class="job" data-job="' + esc(name) + '"' + (ray && ray !== RAY ? ' data-ray="' + esc(ray) + '"' : '') + '><div class="lbl">Request</div><pre class="req">Loading request…</pre><div class="attachments"></div>' +
    '<div class="lbl">Reply</div><pre class="rep"></pre><div class="artifacts"></div><div class="diff"></div>' + (h.state === "done-zip-missing" && P?.editEnabled ? '<button class="rescue">Retry download</button><output class="rescue-status"></output>' : "") + '</div></div>';
  showPanel();
  hydrateJob(pbody.querySelector(".job"));
}
document.getElementById("side-lib").addEventListener("click", (e) => { if (changeVisibility(e)) return; const j = e.target.closest(".hrow[data-job]"); if (j) { openJob(j.dataset.job); return; }
  const more = e.target.closest("button[data-more]"); if (more) { docsShown += 60; renderSideTabs(); return; } });
document.getElementById("side-lib").addEventListener("click", (e) => {
  const sort = e.target.closest("button[data-sort]"); if (sort) { docSort = sort.dataset.sort; renderSideTabs(); updateDocTree(true); return; }
  const decision = e.target.closest("a[data-decision]"); if (decision && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) { e.preventDefault(); openDecision(RAY, decision.dataset.decision); return; }
  const a = e.target.closest("a[data-doc]"); if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) { e.preventDefault(); openDocument(a.dataset.doc); } });
rpm.addEventListener("click", (e) => { const a = e.target.closest("a[data-doc]"); if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) { e.preventDefault(); openDocument(a.dataset.doc); } });
chatText.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); compose.requestSubmit(); } });
chatText.addEventListener("input", () => { chatText.style.height = "auto"; chatText.style.height = chatText.scrollHeight + "px"; });
// The shared places switch in place (no reload); the address follows, so Back and a pasted link work.
const placeHref = (v) => v === "project" ? "/board/p/" + encodeURIComponent(RAY) : "/board/" + v + "?p=" + encodeURIComponent(RAY);
const placeTitle = { skills: "Skills", workers: "Workers", code: "Code", services: "Services" };
function showView(v, push) {
  VIEW = v; const shared = v !== "project";
  document.getElementById("project-layout").hidden = shared; document.getElementById("shared").hidden = !shared;
  for (const a of document.querySelectorAll("#places a[data-place]")) { if (a.dataset.place === v) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }
  document.title = (shared ? placeTitle[v] : RAY) + " · board";
  document.getElementById("place-now").textContent = shared ? placeTitle[v] : "";
  if (push) history.pushState({ view: v }, "", placeHref(v));
  placesClose();
  if (shared) { renderShared(); loadShared(v); } else { renderSideTabs(); loadChat(); }
}
const placesBtn = document.getElementById("places-btn"), placesList = document.getElementById("places-list");
function placesClose() { placesList.classList.toggle("open", false); placesBtn.setAttribute("aria-expanded", "false"); }
placesBtn.onclick = (e) => { e.stopPropagation(); const open = !placesList.classList.contains("open"); placesList.classList.toggle("open", open); placesBtn.setAttribute("aria-expanded", String(open)); };
document.addEventListener("click", (e) => { if (placesList.classList.contains("open") && !e.target.closest("#places")) placesClose(); });
document.getElementById("places").addEventListener("click", (e) => {
  const a = e.target.closest("a[data-place]"); if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button) return;
  e.preventDefault(); showView(a.dataset.place, VIEW !== a.dataset.place);
});
// From a shared page, choosing the same project in the switcher goes back to it in place.
pickMenu.addEventListener("click", (e) => {
  const a = e.target.closest("a.on"); if (!a || VIEW === "project" || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault(); pickMenu.hidden = true; showView("project", true);
});
window.addEventListener("popstate", () => { const m = new RegExp("^/board/(skills|workers|code|services)$").exec(location.pathname); const v = m ? m[1] : "project"; if (v !== VIEW) showView(v, false); });
load(true); tabs(); loadChat();
if (VIEW !== "project") showView(VIEW, false); loadShared("workers");
// 29 Nov (desktop: nine board windows hold about 3 GB): a hidden window stops polling and redrawing; it catches up
// the moment it is shown again. The chat polls only while the project is shown; Workers refresh live.
const whenShown = (fn) => () => { if (document.visibilityState !== "hidden") fn(); };
primeChat(); setInterval(whenShown(load), 15000); setInterval(whenShown(() => { if (VIEW === "project") loadChat(); }), 2000);
setInterval(whenShown(() => { if (VIEW === "workers") loadShared("workers"); }), 5000);
setInterval(whenShown(() => { if (VIEW === "code" || VIEW === "services") loadShared(VIEW); else if (VIEW !== "workers") loadShared("workers"); }), 30000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { load(); if (VIEW === "project") loadChat(); else loadShared(VIEW); } });
`;

/** Owner 2 Dec: the "Fix" link on the new-project screen; how to sign in so Claude or Codex answers. */
export function connectPage(): string {
  return `${HEAD("Connect")}<body><main class="onb" style="margin-top:8vh">
<h1>Connect Claude or Codex</h1>
<h2 style="font-size:16px;margin:22px 0 6px">Claude</h2>
<p>In a terminal run <code>claude</code>, type <code>/login</code> and sign in with your Claude account.</p>
<h2 style="font-size:16px;margin:22px 0 6px">Codex</h2>
<p>In a terminal run <code>codex login</code> and sign in with your ChatGPT account.</p>
<p style="margin-top:22px;color:var(--mute)">Then go back; the board checks again.</p>
</main></body></html>`;
}
