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
.chat-log:not(.sys) .turn:not(.break):not(:has(.msg)):not(:has(.ev)) { display:none; }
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
.hide-item { font-size:calc(12px * var(--font-scale)); padding:0 5px; }
.hidden-items { margin:8px 0; color:var(--soft); } .hidden-items div { margin:4px 0; }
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
.card .hs { display:block; margin-top:3px; color:var(--mute); font-size:calc(12px * var(--font-scale)); font-weight:400; }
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
nav.top .navbtn { background:transparent; border:1px solid var(--rule); color:var(--soft); font:inherit; font-size:calc(13px * var(--font-scale)); border-radius:4px; padding:2px 9px; cursor:pointer; } nav.top .navbtn:hover { color:var(--text); }
.usage table { border-collapse:collapse; width:100%; font-size:calc(13px * var(--font-scale)); } .usage td, .usage th { text-align:left; padding:3px 8px 3px 0; border-bottom:1px solid var(--rule); white-space:nowrap; } .usage th { color:var(--mute); font-weight:500; } .usage .big { font-size:calc(26px * var(--font-scale)); font-weight:600; } .usage .ctxbar { display:flex; width:100%; height:14px; border-radius:3px; overflow:hidden; margin:6px 0 2px; background:var(--rule); } .usage .ctxbar i { display:block; height:100%; } .usage .miss { color:var(--hot); } .usage p { color:var(--soft); }
nav.top .gear { background:transparent; border:0; color:var(--mute); font-size:calc(17px * var(--font-scale)); cursor:pointer; padding:2px 6px; } nav.top .gear:hover { color:var(--text); }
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
.pcard .pview.data { background:transparent; border:1px solid var(--rule); padding:10px 12px; color:var(--text); } .dvh { margin:0 0 8px; color:var(--soft); font-size:calc(13px * var(--font-scale)); } .dvc { display:grid; grid-template-columns:repeat(auto-fit,minmax(240px,1fr)); gap:12px 20px; margin-bottom:10px; } .dvf { margin:0; } .dvf figcaption { font-size:calc(12px * var(--font-scale)); color:var(--soft); margin-bottom:4px; } .dvf svg { display:block; overflow:visible; } .dvb { fill:var(--done); opacity:.75; } .dvl, .dvn { font-size:calc(10px * var(--font-scale)); fill:var(--soft); } .dvt { overflow-x:auto; } .dvt table { border-collapse:collapse; font-size:calc(12px * var(--font-scale)); width:100%; } .dvt th, .dvt td { text-align:left; padding:3px 8px 3px 0; border-bottom:1px solid var(--rule); white-space:nowrap; } .dvt th { color:var(--soft); font-weight:500; }
.turn .msg.clamp { display:-webkit-box; -webkit-line-clamp:5; -webkit-box-orient:vertical; overflow:hidden; } .turn .more { display:inline-block; margin-top:2px; font-size:calc(12px * var(--font-scale)); color:var(--done); } .turn .msg.clamp + .tool { } .turn:has(.msg.clamp) .more { }
.pcard .pview { display:block; width:100%; margin:8px 0 14px; border:1px solid var(--rule); border-radius:4px; background:var(--paper); } .pcard img.pview, .pcard a.pview img { max-width:100%; display:block; } .pcard a.pview { border:0; background:none; } .pcard iframe.pview.pdf { height:70vh; } .pcard iframe.pview.doc { height:55vh; }
.pcard h3 { font-size:calc(13px * var(--font-scale)); color:var(--mute); font-weight:500; margin:16px 0 4px; }
.card.failed { border-color:var(--hot); }
.card .fail { color:var(--hot); font-size:calc(12px * var(--font-scale)); margin-top:3px; display:block; }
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
.card-tabs button:focus-visible { outline:none; color:var(--text); } .card-tab-pane pre { font-weight:400; }
.card-tab-pane[hidden] { display:none; } .card-tab-pane { min-width:0; overflow-wrap:anywhere; }
.card-frame { width:100%; height:65vh; border:1px solid var(--rule); background:var(--ink); }
.pcard .pview.mdoc { background:var(--ink); color:var(--text); }
.tab-path { margin:4px 0 8px; color:var(--done); overflow-wrap:anywhere; }
.card-proof,.check-output { white-space:pre-wrap; overflow-wrap:anywhere; background:var(--ink); padding:8px; margin:4px 0 12px; font-size:calc(12px * var(--font-scale)); }
.card-code { overflow:auto; background:var(--ink); border:1px solid var(--rule); padding:6px 0; font:calc(12px * var(--font-scale))/1.55 monospace; max-height:65vh; }
.code-line { display:flex; white-space:pre; min-width:max-content; } .line-no { color:var(--mute); text-align:right; min-width:4ch; margin-right:12px; user-select:none; } .code-line code { padding-right:12px; }
.syntax-keyword { color:var(--syntax-keyword); } .syntax-string { color:var(--syntax-string); } .syntax-number { color:var(--syntax-number); } .syntax-comment { color:var(--syntax-comment); }
.check-row { display:flex; gap:10px; flex-wrap:wrap; align-items:center; } .check-row time { color:var(--mute); } .check-row button { margin-left:auto; } .check-state.running { color:var(--busy); } .check-state.pass, .check-state.fail { text-transform:uppercase; } .check-state.pass { color:var(--done); } .check-state.fail { color:var(--hot); } .check-state.stale { color:var(--busy); } .check-message { color:var(--soft); margin:6px 0; } .check-acceptance { white-space:pre-wrap; }
@media(max-width:480px) { aside.panel.card-modal { top:2vh; width:calc(100vw - 12px); max-height:96vh; padding:10px; } .card-tabs button { max-width:180px; padding:7px 8px; } .card-frame { height:68vh; } }
aside.panel.wide { width:min(1040px, calc(100vw - 32px)); }
aside.panel { position:fixed; top:5vh; left:50%; transform:translateX(-50%); width:min(760px, calc(100vw - 32px)); max-height:90vh; background:var(--row); border:1px solid var(--rule);
  overflow-y:auto; padding:12px 16px 24px; z-index:30; box-shadow:0 20px 60px var(--panel-heavy-shadow); }
aside.panel[hidden], #pveil[hidden] { display:none; }
#pveil { position:fixed; inset:0; background:var(--panel-veil); z-index:29; }
.flag { display:inline-block; min-width:16px; padding:0 4px; margin-left:6px; font-size:calc(12px * var(--font-scale)); font-weight:700; line-height:16px; text-align:center; cursor:help; }
.card .outs { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:4px; margin-top:6px; } .card .outs i { font-style:normal; font-size:calc(11px * var(--font-scale)); color:var(--done); border:1px solid var(--rule); border-radius:3px; padding:0 5px; }
.card .outs i { max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.card .outs .who, .card .outs .duration { color:var(--soft); } .card .outs .shared { color:var(--busy); }
.pcard .mdoc { background:transparent; border:1px solid var(--rule); padding:12px 18px; max-height:60vh; overflow:auto; } .flag.decision-wait { color:var(--busy); }
.card .flag { float:right; margin:1px 0 0 6px; }
.side-tabs button, .tabs a { border-radius:0; }
.chat-opts { padding:0 12px; }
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
<nav class="top"><a href="/board/projects">Projects</a><a href="/board/all">all</a><a href="/board/docs">docs</a><a href="/board/decisions">decisions</a><a href="/board/sharing">sharing</a><a href="/board/stats">stats</a><span class="grow"></span><span class="tabs" id="fleet" hidden title="ChatGPT chats the whole machine runs at once"><button type="button" data-d="-1" aria-label="fewer">−</button><b id="fleet-n">–</b> chats<button type="button" data-d="1" aria-label="more">+</button><i id="fleet-status"></i></span><button id="new" hidden>New project</button></nav>
<main class="list" id="list"></main>
<section style="padding:12px 18px"><a href="/board/sharing">Share / connect a company</a><div id="connected-companies"></div></section>
<dialog id="dlg"><form id="form" method="dialog">
<label>1. Name</label><input name="name" required pattern="[a-z0-9][a-z0-9\\-]*" maxlength="64" autocomplete="off">
<label>2. Vision</label><textarea name="vision" required maxlength="8000" rows="6" placeholder="What you want to build, in your own words"></textarea>
<label>3. Purpose</label><textarea name="purpose" maxlength="4000" rows="3" placeholder="Why it matters"></textarea>
<label>4. Agent</label><div class="seg" role="radiogroup"><label><input type="radio" name="provider" value="claude" checked> Claude</label><label><input type="radio" name="provider" value="codex"> Codex</label></div>
<div><button type="button" id="test-connection">Test connection</button> <output id="connection" aria-live="polite"></output></div>
<div class="row"><span class="err" id="err" aria-live="polite"></span><button type="button" id="cancel">Cancel</button><button type="submit" id="create">Create</button></div>
</form></dialog>
<script>${SHARED_JS}
const list = document.getElementById("list"), open = new Set();
async function load() {
  const d = await (await fetch("/api/board/projects", { cache: "no-store" })).json();
  document.getElementById("new").hidden = !d.editEnabled;
  const fleet = document.getElementById("fleet");
  fleet.hidden = !d.fleetLimit;
  if (!fleet.dataset.dirty && d.fleetLimit) document.getElementById("fleet-n").textContent = d.fleetLimit;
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
const dlg = document.getElementById("dlg"), form = document.getElementById("form");
const connection = document.getElementById("connection"), create = document.getElementById("create"), test = document.getElementById("test-connection"), err = document.getElementById("err");
const provider = form.elements.provider;
let tested = null, revision = 0, creating = false;
const payload = () => Object.fromEntries(new FormData(form));
// The agent signs in with the machine's own Claude Code or Codex login; Create tests the connection first if needed.
function invalidate() { revision++; tested = null; connection.textContent = ""; err.textContent = ""; }
form.addEventListener("input", invalidate);
form.addEventListener("change", invalidate);
async function projectPost(url, body) {
  const r = await fetch(url, {method:"POST", headers:{"content-type":"application/json", "x-decision-token":${JSON.stringify(token)}}, body:JSON.stringify(body)});
  const out = await r.json(); if (!r.ok) throw Error(out.error || "Request failed"); return out;
}
document.getElementById("new").onclick = () => { invalidate(); dlg.showModal(); };
document.getElementById("cancel").onclick = () => { if (!creating) dlg.close(); };
dlg.addEventListener("cancel", e => { if (creating) e.preventDefault(); });
dlg.addEventListener("close", invalidate);
async function testIt() {
  invalidate(); const rev = revision, body = payload(); test.disabled = true; connection.textContent = "Testing…";
  try { const out = await projectPost("/api/projects/test-connection",body); if (rev !== revision) return false;
    if (!out.ok || !out.model) throw Error(out.detail || "Connection failed");
    tested = JSON.stringify(body); connection.textContent = "OK · " + out.model; return true;
  } catch(e) { if (rev === revision) connection.textContent = e.message; return false; } finally { test.disabled = false; }
}
test.onclick = () => { if (form.reportValidity()) void testIt(); };
form.addEventListener("submit", async (e) => {
  e.preventDefault(); if (creating || !form.reportValidity()) return;
  const body = payload(); if (tested !== JSON.stringify(body) && !(await testIt())) return;
  creating = true; create.textContent = "Creating…"; create.disabled = true; test.disabled = true; err.textContent = "";
  for (const el of form.elements) el.disabled = true;
  try { const out = await projectPost("/api/projects/create",body); location.href = out.href; }
  catch(e) { for (const el of form.elements) el.disabled = false; creating = false; create.textContent = "Create"; invalidate(); err.textContent = e.message; }
});
const fleetEl = document.getElementById("fleet"); let fleetTimer;
fleetEl.onclick = (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const n = document.getElementById("fleet-n"), st = document.getElementById("fleet-status");
  const v = Math.min(40, Math.max(1, (Number(n.textContent) || 20) + Number(b.dataset.d)));
  n.textContent = v; fleetEl.dataset.dirty = "1"; st.textContent = ""; clearTimeout(fleetTimer);
  fleetTimer = setTimeout(async () => {
    try { await post("/api/board/fleet/jobs", { limit: v }); st.textContent = "✓"; } catch (err) { st.textContent = err.message; }
    delete fleetEl.dataset.dirty;
  }, 900);
};
async function loadConnections(){try{const r=await fetch('/api/companies/connections',{cache:'no-store'});if(!r.ok)return;const d=await r.json();const parent=document.getElementById('connected-companies');parent.replaceChildren();for(const c of d.cards){const row=document.createElement('div');row.className='result';const a=document.createElement('a');a.href='/api/companies/connections/'+encodeURIComponent(c.id)+'/open';a.textContent=c.name+' · connected';row.append(a);const p=document.createElement('p');p.textContent=c.error||c.vision;row.append(p);parent.append(row)}}catch{}}loadConnections();setInterval(loadConnections,30000);
load().then(() => { if (new URLSearchParams(location.search).get("new") && !document.getElementById("new").hidden) document.getElementById("new").click(); }); setInterval(() => { if (document.visibilityState !== "hidden") load(); }, 15000);
</script>${NOTIFICATION_TAG}</body></html>`;
}

export function projectPage(ray: string, decisionToken = ""): string {
  return `${HEAD(ray + " · board")}<body>
<nav class="top"><button class="gear" id="settings-btn" aria-label="Settings" title="Settings">⚙</button><div class="pick"><button id="pick-btn" aria-haspopup="true" aria-expanded="false"><span class="dot" id="pick-dot"></span><b id="pick-name"></b><i>▾</i></button><div class="pick-menu" id="pick-menu" hidden></div></div><button hidden type="button" class="navbtn" id="ctx-btn" title="What this session sends with every call">Context</button><button hidden type="button" class="navbtn" id="spend-btn" title="What this project costs">Spend</button><span class="grow"></span><button id="docs-toggle" hidden></button></nav>
<dialog id="settings"><form id="floor-form" method="dialog"><h2>Settings</h2><label>ChatGPT chats at once, all projects <input type="number" name="fleet" min="1" max="40"></label><label>Fresh session after, thousand tokens <input type="number" name="ctx" min="100" max="1000" step="50"></label><label>New projects go in <input type="text" name="raysRoot" spellcheck="false"></label><label>New repos go in <input type="text" name="codeRoot" spellcheck="false"></label><label>Show the steps the session ran <input type="checkbox" id="sys"></label><label>Steps show the command itself, not its title <input type="checkbox" id="raw-cmd"></label><h3 id="settings-project-h"></h3><label>Handoffs kept running <input type="number" name="floor" min="1" max="10"></label><p class="counts" id="settings-counts"></p><div class="row"><button type="button" id="settings-close">Close</button></div><output></output></form></dialog>
<div class="proj" id="project-layout"><aside id="docs-sidebar" class="docs-sidebar" hidden>
<header><strong>Documents</strong><button id="docs-close" aria-label="Close documents">×</button></header>
<input type="search" id="docs-search" placeholder="Search documents" aria-label="Search documents">
<div id="docs-sort"></div><div id="docs-tree"></div></aside><div class="main-pane"><div class="rpm" id="rpm"></div>
</div>
<section class="chat"><div class="chat-resize" id="chat-resize" title="Drag to resize"></div><header><span class="dot" id="sdot"></span><nav class="side-tabs" id="side-tabs"><button type="button" data-tab="chat" aria-current="true">Chat</button><button type="button" data-tab="legacy" title="The old Claude Code session chat, read-only">Claude (legacy)</button><button type="button" data-tab="notes">Notes <i></i></button><button type="button" data-tab="plans">Plans <i></i></button><button type="button" data-tab="insights">Insights <i></i></button><button type="button" data-tab="decisions">Decisions <i></i></button><button type="button" data-tab="documents">Documents <i></i></button><button type="button" data-tab="handoffs">Handoffs <i></i></button><button type="button" data-tab="repos">Repos <i></i></button><button type="button" data-tab="services">Services <i></i></button><button type="button" data-tab="workers">Workers</button></nav></header><div class="chat-opts" id="chat-opts"><button id="older" type="button" hidden>Load older messages</button></div><div class="chat-log" id="log"></div><div class="side-lib" id="side-lib" hidden></div><div class="lean-reply" id="lean-reply" hidden></div><div class="chat-now"><span id="chat-now" aria-live="polite"></span><button type="button" id="wake-pause" hidden></button><button type="button" class="chat-usage" id="chat-usage" hidden></button></div><form class="chat-compose" id="chat-compose" hidden><textarea id="chat-text" aria-label="Message to session" rows="3" maxlength="16000" required placeholder="Message"></textarea><div class="compose-bar"><label class="chip-select"><select id="model" aria-label="Model"><option value="default">Model…</option></select></label><output id="chat-status" aria-live="polite"></output><button id="chat-send" type="submit">Send</button></div></form></section></div>
<div id="pveil" hidden></div><aside class="panel" id="panel" role="dialog" aria-modal="true" aria-label="Details" hidden><button class="close" id="pclose" aria-label="Close">×</button><div id="pbody"></div></aside>
<script>const RAY = ${JSON.stringify(ray).replace(/</g, "\\u003c")};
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
  if (d.questions) {
    const readOnly = typeof P !== "undefined" && P?.decisionEnabled === false;
    const disabled = !!x.answer || readOnly;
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
function cardHtml(r, c) {
  const task = linkedTask(c);
  const failed = c.cause && c.cause.kind === "failed";
  const proofs = c.proofs || (c.proof ? [c.proof] : []);
  const links = c.modalTabs ? c.modalTabs.filter(t => t.kind === "file") : c.proofLinks || [];
  const chip = (cls, label, tip) => '<i class="' + cls + '" title="' + esc(tip || label) + '">' + esc(label) + '</i>';
  // Owner 27 Nov: a card shows only the files it produced. No who/duration/shared badges, no raw proof text,
  // no commit chips (a commit is not a file), no star.
  const files = links.filter(l => !l.label.startsWith("commit "));
  const seen = new Set();
  const metadata = files.filter(l => { const k = l.path || l.href; if (seen.has(k)) return false; seen.add(k); return true; })
    .map(l => chip("proof-link", fileLabel(l), l.path || l.label)).join("");
  return '<div class="card' + (failed ? " failed" : "") + '" data-id="' + esc(r.id) + '" data-i="' + c.index + '">' +
    (c.decisionItem?.state === "pending" ? '<span class="flag decision-wait" title="Waiting on your decision">?</span>' : "") +
    '<span class="t">' + esc(c.text) + '</span>' +
    (failed ? '<span class="fail" title="' + esc(c.cause.reason || "") + '">failed · retry</span>' : "") +
    (task ? '<span class="hs">' + esc(task.status) + '</span>' : "") + (metadata ? '<span class="outs">' + metadata + '</span>' : "") + '</div>';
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
function isHidden(kind, id) { return hiddenItems.has(itemKey(kind, id)); }
function hideButton(kind, id, restore = false) {
  return '<button type="button" class="hide-item" data-hide-key="' + esc(itemKey(kind, id)) + '" data-restore="' + (restore ? '1' : '0') + '">' + (restore ? 'Show' : 'Hide') + '</button>';
}
function hiddenRows(kind, items, id) {
  const hidden = items.filter(x => isHidden(kind, id(x)));
  return hidden.length ? '<div class="hidden-items">Hidden (' + hidden.length + ')' + hidden.map(x => '<div>' + (kind === 'insight' ? '<a data-doc="' + esc(x.path) + '" href="' + esc(docLink(x)) + '">' + esc(x.title) + '</a>' : esc(x.title)) + ' ' + hideButton(kind, id(x), true) + '</div>').join('') + '</div>' : '';
}
function changeVisibility(e) {
  const b = e.target.closest("[data-hide-key]"); if (!b) return false;
  e.preventDefault(); e.stopPropagation();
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
const summaryTabs = {
  notes: ["Notes", "Tell the owner what changed and why."],
  plans: ["Plans", "Record where to resume and what to do next."],
  insights: ["Insights", "Preserve one lasting lesson per document."],
  decisions: ["Decisions", "Record the context, decision, rationale and consequences."]
};
function summaryRow(x, hideable = false) {
  return '<div class="insight"><a data-doc="' + esc(x.path) + '" href="' + esc(docLink(x)) + '">' + esc(x.title) + '</a>' +
    String(x.text || "").split("\\n\\n").filter(Boolean).map(p => '<p>' + esc(p) + '</p>').join("") +
    '<time>' + esc(x.date) + '</time>' + (hideable ? ' ' + hideButton("insight", x.path) : '') + '</div>';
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
  const results = ordered.filter(r => !isHidden("result", r.id)).map((r) => {
    const done = r.cards.filter((c) => c.column === "done").length;
    const missing = r.cards.filter(c => c.missingProof).length;
    return '<details class="result" data-id="' + esc(r.id) + '"' + (closedResults.has(r.id) ? "" : " open") + '><summary class="rhead"><span class="num">Ray #' + esc(r.id) + '</span>' +
      '<span class="title">' + esc(r.title) + '</span>' + checkLight(r) +
      '<span class="count">' + done + '/' + r.cards.length + '</span>' + hideButton('result', r.id) + '</summary>' +
      ed("result", { id: r.id, key: "result" }, r.result, "rtext") + ed("result", { id: r.id, key: "purpose" }, r.purpose, "rpurp") +
      '<div class="kanban">' + cols.map(([k, m]) => {
        const cards = r.cards.filter((c) => c.column === k);
        return '<div class="col ' + k + '" data-id="' + esc(r.id) + '"><h3><span>' + k + '</span><span>' + cards.length + '</span></h3>' +
          cards.map((c) => cardHtml(r, c)).join("") + '</div>';
      }).join("") + '</div>' + (r.now ? '<div class="rnow"><b>Now:</b> ' + esc(r.now) + '</div>' : "") + '</details>';
  }).join("");
  rpm.innerHTML = head + results + hiddenRows("result", ordered, r => r.id);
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
    const getRows = async (url,key) => { try { const r=await fetch(url,{cache:"no-store"}); return r.ok ? (await r.json())[key] : []; } catch { return []; } };
    [next.tasks,next.workers] = await Promise.all([getRows("/api/rays/"+encodeURIComponent(RAY)+"/tasks","tasks"),getRows("/api/workers","workers")]);
    if (panelCard || editing() || (!force && document.activeElement?.closest("#floor-form"))) return;
    P = next; document.getElementById("chat-compose").hidden = !P.editEnabled; render(); if (P.editEnabled && typeof ensureModel === "function") setTimeout(ensureModel, 1500);
    if (P.usageEnabled) { const usage = await fetch("/api/rays/" + encodeURIComponent(RAY) + "/usage").then(r=>r.json()).catch(()=>null); for(const id of ["ctx-btn","spend-btn"]) document.getElementById(id).hidden = !usage || !!usage.error; }
    if (initialCard) {
      const wanted = initialCard; initialCard = null;
      if (P.results.some(r => r.id === wanted.id && r.cards.some(c => c.index === wanted.i))) {
        if (typeof history !== "undefined") history.replaceState({...history.state, boardModal:false}, "", location.pathname + location.search);
        openCard(wanted.id, wanted.i, wanted.tab); return;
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
  floorForm.elements.floor.value = P?.floor ?? "";
  document.getElementById("settings-project-h").textContent = (P?.name || RAY) + " only";
  const get = (u) => fetch(u, { cache: "no-store" }).then(r => r.json());
  get("/api/board/projects").then(d => { floorForm.elements.fleet.value = d.fleetLimit ?? ""; }).catch(() => {});
  if (!document.getElementById("settings-btn").hidden) get("/api/board/restarter/context").then(c => { floorForm.elements.ctx.value = Math.round(c.ctxMax / 1000); }).catch(() => {});
  get("/api/board/folders").then(f => { floorForm.elements.raysRoot.value = f.raysRoot; floorForm.elements.codeRoot.value = f.codeRoot; }).catch(() => {});
  document.getElementById("settings-counts").textContent = (P?.activeJobs ?? 0) + " running · " + (P?.queuedJobs ?? 0) + " queued";
  const edit = !!P?.editEnabled; for (const el of floorForm.elements) if (el.name) el.disabled = !edit;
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
    else if (input.name === "ctx") await post("/api/board/restarter/context", { ctxMax: Number(input.value) * 1000 });
    else if (input.name === "raysRoot" || input.name === "codeRoot") await post("/api/board/folders", { [input.name]: input.value.trim() });
    output.textContent = "✓ Saved";
  } catch (err) { output.textContent = "Save failed: " + err.message; }
  finally { input.disabled = false; }
});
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
// Owner 27 Nov: people understand Markdown and pictures, not raw CSV/JSONL. Data files become a summary:
// row count, small charts of the most telling columns, and a few rows. Code and logs get no preview.
function dvParseCsv(text, sep) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === String.fromCharCode(10)) { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (ch !== String.fromCharCode(13)) cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift() || [];
  return rows.filter(r => r.some(v => v !== "")).map(r => Object.fromEntries(head.map((h, i) => [h || ("column " + (i + 1)), r[i] ?? ""])));
}
function dvFlat(o) {
  if (o === null || typeof o !== "object" || Array.isArray(o)) return { value: o };
  const out = {};
  for (const [k, v] of Object.entries(o)) {
    if (v !== null && typeof v === "object" && !Array.isArray(v)) for (const [k2, v2] of Object.entries(v)) { if (v2 === null || typeof v2 !== "object") out[k + "." + k2] = v2; }
    else if (!Array.isArray(v)) out[k] = v;
    else out[k] = v.length + " items";
  }
  return out;
}
function dvRows(text, file) {
  if (file.endsWith(".csv")) return dvParseCsv(text, ",");
  if (file.endsWith(".tsv")) return dvParseCsv(text, String.fromCharCode(9));
  if (file.endsWith(".jsonl")) return text.split(String.fromCharCode(10)).map(l => l.trim()).filter(Boolean).map(l => { try { return dvFlat(JSON.parse(l)); } catch { return null; } }).filter(Boolean);
  const j = JSON.parse(text);
  if (Array.isArray(j)) return j.map(dvFlat);
  const arr = Object.values(j).find(v => Array.isArray(v) && v.length && typeof v[0] === "object");
  return arr ? arr.map(dvFlat) : [dvFlat(j)];
}
function dvNum(v) { if (typeof v === "number") return v; if (typeof v !== "string" || v.trim() === "") return NaN; const n = Number(v.replace(/,/g, "")); return n; }
function dvBars(items, title) {
  const max = Math.max(...items.map(x => x[1]), 1), w = 260, bh = 14;
  const bars = items.map((x, i) => '<text x="0" y="' + (i * (bh + 4) + 11) + '" class="dvl">' + esc(String(x[0]).slice(0, 22)) + '</text>' +
    '<rect x="120" y="' + (i * (bh + 4)) + '" width="' + Math.max(1, Math.round((w - 160) * x[1] / max)) + '" height="' + bh + '" rx="2" class="dvb"></rect>' +
    '<text x="' + (124 + Math.round((w - 160) * x[1] / max)) + '" y="' + (i * (bh + 4) + 11) + '" class="dvn">' + x[1] + '</text>').join("");
  return '<figure class="dvf"><figcaption>' + esc(title) + '</figcaption><svg viewBox="0 0 ' + w + ' ' + (items.length * (bh + 4)) + '" width="100%">' + bars + '</svg></figure>';
}
function dvHist(vals, title) {
  const lo = Math.min(...vals), hi = Math.max(...vals), bins = 10, w = 260, h = 70;
  const counts = new Array(bins).fill(0);
  for (const v of vals) counts[hi === lo ? 0 : Math.min(bins - 1, Math.floor((v - lo) / (hi - lo) * bins))]++;
  const max = Math.max(...counts, 1), bw = w / bins;
  const sorted = [...vals].sort((a, b) => a - b), med = sorted[Math.floor(sorted.length / 2)];
  const fmt = n => Math.abs(n) >= 1000 ? Math.round(n).toLocaleString() : String(Math.round(n * 100) / 100);
  const bars = counts.map((c, i) => '<rect x="' + (i * bw + 1) + '" y="' + (h - Math.round(h * c / max)) + '" width="' + (bw - 2) + '" height="' + Math.round(h * c / max) + '" class="dvb"><title>' + c + '</title></rect>').join("");
  return '<figure class="dvf"><figcaption>' + esc(title) + ' · min ' + fmt(lo) + ' · median ' + fmt(med) + ' · max ' + fmt(hi) + '</figcaption><svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" preserveAspectRatio="none">' + bars + '</svg></figure>';
}
function dvRender(rows) {
  if (!rows.length) return '<p class="dvh">No rows.</p>';
  const cols = [...new Set(rows.slice(0, 300).flatMap(r => Object.keys(r)))];
  const charts = [];
  for (const c of cols) {
    const vals = rows.map(r => r[c]).filter(v => v !== "" && v !== null && v !== undefined);
    if (vals.length < 2) continue;
    const nums = vals.map(dvNum).filter(Number.isFinite);
    const distinct = new Map(); for (const v of vals) distinct.set(String(v), (distinct.get(String(v)) || 0) + 1);
    if (nums.length >= vals.length * 0.8 && distinct.size > 3) charts.push({ score: 2, html: dvHist(nums, c) });
    else if (distinct.size > 1 && distinct.size <= 12 && distinct.size < vals.length) charts.push({ score: 3, html: dvBars([...distinct.entries()].sort((a, b) => b[1] - a[1]), c) });
  }
  const shown = charts.sort((a, b) => b.score - a.score).slice(0, 4).map(x => x.html).join("");
  const tc = cols.slice(0, 6);
  const table = '<div class="dvt"><table><tr>' + tc.map(c => '<th>' + esc(c) + '</th>').join("") + '</tr>' +
    rows.slice(0, 6).map(r => '<tr>' + tc.map(c => '<td>' + esc(String(r[c] ?? "").slice(0, 40)) + '</td>').join("") + '</tr>').join("") + '</table></div>';
  return '<p class="dvh">' + rows.length.toLocaleString() + ' rows · ' + cols.length + ' columns</p>' + (shown ? '<div class="dvc">' + shown + '</div>' : "") + table;
}
async function fillDataPreviews(root) {
  for (const el of root.querySelectorAll(".pview.data[data-src]")) {
    try {
      const res = await fetch(el.dataset.src, { cache: "no-store" });
      if (!res.ok) throw Error("Data unavailable");
      const text = await res.text();
      if (text.length > 5000000) { el.textContent = "Too large to preview"; continue; }
      el.innerHTML = dvRender(dvRows(text, el.dataset.file));
    } catch { el.textContent = "Data unavailable"; }
  }
}
async function fillDocPreviews(root) {
  for (const el of root.querySelectorAll(".mdoc[data-path]")) {
    try {
      const html = await (await fetch(API + "/doc?path=" + encodeURIComponent(el.dataset.path), { cache: "no-store" })).text();
      const data = JSON.parse(new DOMParser().parseFromString(html, "text/html").getElementById("doc-data").textContent);
      const article = document.createElement("article"); article.className = "board-document";
      el.replaceChildren(article); await renderBoardDocument(article, data, RAY);
    } catch { el.textContent = "Document unavailable"; }
  }
}
function proofPreview(l) {
  const h = l.href, file = decodeURIComponent(h.split("path=")[1] || "").toLowerCase();
  if (h.startsWith("/board/doc-asset")) return '<a class="pview" href="' + esc(scopedProofHref(h)) + '" target="_blank" rel="noopener"><img loading="lazy" src="' + esc(scopedProofHref(h)) + '" alt=""></a>';
  if (file.endsWith(".pdf")) return '<iframe class="pview pdf" src="' + esc(h) + '#view=FitH" title="' + esc(l.label) + '"></iframe>';
  if (h.startsWith("/board/doc?")) return '<div class="pview mdoc" data-path="' + esc(decodeURIComponent(h.split("path=")[1] || "")) + '">Loading…</div>';
  if (/[.](csv|tsv|jsonl|json)$/.test(file)) return '<div class="pview data" data-src="' + esc(scopedProofHref(h)) + '" data-file="' + esc(file) + '">Loading…</div>';
  return "";
}
// One card session owns its tabs and any in-flight preview requests.
function cardHash() {
  const params = new URLSearchParams((location.hash || "").slice(1));
  const m = /^(\\d+)\\.(\\d+)$/.exec(params.get("card") || "");
  if (!m) return null;
  const k = params.get("tab") || "0";
  return { id: m[1], i: Number(m[2]), tab: /^\\d+$/.test(k) ? Number(k) : 0 };
}
function cardEndpoint(session, view, extra = "") {
  return API + "/card?result=" + encodeURIComponent(session.id) + "&step=" + session.i + "&view=" + view + extra;
}
function codeMarkup(text) {
  // Escape every token, including comments, before adding a small dependency-free lexer.
  const tokens = /("(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|\\/\\/.*|#.*|\\b(?:const|let|var|function|return|if|else|for|while|class|import|export|from|async|await|throw|try|catch|new|def|print|exit|true|false|null|undefined|interface|type|public|private|fn|use|package|func|echo)\\b|\\b\\d+(?:\\.\\d+)?\\b)/g;
  return '<div class="card-code" tabindex="0" aria-label="Source code">' + String(text || "").split(/\\r?\\n/).map((line, i) => {
    let pos = 0, html = "";
    for (const m of line.matchAll(tokens)) {
      const token = m[0], cls = /^(?:\\/\\/|#)/.test(token) ? "comment" : /^["']/.test(token) ? "string" : /^\\d/.test(token) ? "number" : "keyword";
      html += esc(line.slice(pos, m.index)) + '<span class="syntax-' + cls + '">' + esc(token) + '</span>'; pos = m.index + token.length;
    }
    return '<div class="code-line"><span class="line-no" aria-hidden="true">' + (i + 1) + '</span><code>' + html + esc(line.slice(pos)) + '</code></div>';
  }).join("") + '</div>';
}
function checkMarkup(data, message = "", running = false) {
  const last = data.last || {}, state = running || last.running ? "running" : last.state || "never";
  const label = {running:"Running…",pass:"Pass",fail:"Fail",stale:"Stale",manual:"Manual",never:"Never"}[state] || "Never";
  const when = last.at ? new Date(last.at).toLocaleString() : "Not run yet";
  return '<div class="check-row"><span class="check-state ' + esc(state) + '">' + esc(label) + '</span><time title="' + esc(last.at || "") + '">' + esc(when) + '</time>' +
    '<button type="button" data-check-run' + (!data.runnable || running || last.running ? ' disabled' : '') + '>' + (running || last.running ? 'Running…' : 'Run') + '</button></div>' +
    '<p class="check-message" role="status">' + esc(message || (!data.runnable ? (last.kind === "manual" ? "Manual checks are reported, not executed." : "No runnable check (or demo is read-only).") : "")) + '</p>' +
    '<h3>Declaration</h3><pre class="check-output">' + esc(data.declaration || "No check declaration") + '</pre>' +
    (data.acceptance && data.acceptance !== data.declaration ? '<p class="check-acceptance">' + esc(data.acceptance) + '</p>' : '') +
    (data.script ? '<h3>' + esc(data.script.path) + '</h3>' + codeMarkup(data.script.text) + (data.script.truncated ? '<p class="ctx">First 80 lines (size limited).</p>' : '') : '') +
    '<h3>' + (last.firstOutput ? "First output lines" : "Last output") + '</h3><pre class="check-output">' + esc(last.firstOutput || last.output || last.lastLine || "No recorded output") + '</pre>' +
    (last.firstOutput && last.output && last.firstOutput !== last.output ? '<details><summary>Last output</summary><pre class="check-output">' + esc(last.output) + '</pre></details>' : "");
}
function pollCardCheck(session, el, data) {
  if (data.last?.running && typeof setTimeout !== "undefined") setTimeout(() => {
    if (panelCard === session && !session.running && session.check === data) void fetchCardCheck(session, el);
  }, 2000);
}
async function fetchCardCheck(session, el) {
  const request = session.checkRequest = (session.checkRequest || 0) + 1;
  try {
    const res = await fetch(cardEndpoint(session, "check"), {cache:"no-store"});
    if (!res.ok) throw Error("Check unavailable (" + res.status + ")");
    const data = await res.json();
    if (panelCard !== session || session.running || request !== session.checkRequest) return;
    session.check = data; el.innerHTML = checkMarkup(data);
    pollCardCheck(session, el, data);
  } catch (err) { if (panelCard === session && !session.running && request === session.checkRequest) el.textContent = err.message; }
}
async function runCardCheck(session, el) {
  if (!session.check?.runnable || session.running) return;
  session.checkRequest = (session.checkRequest || 0) + 1;
  session.running = true; el.innerHTML = checkMarkup(session.check, "", true);
  let message = "";
  try {
    const res = await fetch("/api/checks/run?ray=" + encodeURIComponent(RAY) + "&goal=" + encodeURIComponent(session.id), {method:"POST"});
    const record = await res.json();
    if (!res.ok) {
      throw Error(record.error || "Check failed to run");
    }
    session.check.last = {...session.check.last, ...record, state:record.status, running:false};
  } catch (err) { message = err.message; }
  finally {
    if (panelCard === session) {
      el.innerHTML = checkMarkup(session.check, message);
      // Read the authoritative light and tail; retain the completed POST result if refresh fails.
      try {
        const res = await fetch(cardEndpoint(session, "check"), {cache:"no-store"});
        if (res.ok) session.check = await res.json();
      } catch {}
      if (panelCard === session) {
        el.innerHTML = checkMarkup(session.check, message);
        pollCardCheck(session, el, session.check);
      }
    }
    session.running = false;
  }
}
async function loadTaskPane(session,index,el) {
  try {
    const res=await fetch(session.taskUrl,{cache:"no-store"}); if(!res.ok)throw Error("Task unavailable"); const d=await res.json();
    if(panelCard!==session)return;
    const pre=t=>'<pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(t || "None yet.")+'</pre>';
    if(index===0) el.innerHTML=pre(d.input)+'<h3>Files</h3>'+pre(JSON.stringify(d.files,null,2));
    if(index===1) el.innerHTML=pre(d.validate)+d.attempts.map(a=>'<h3>Attempt '+a.n+' · exit '+esc(a.validation?.exit ?? "pending")+'</h3>'+pre(a.log)).join("");
    if(index===2) el.innerHTML=((String(d.task.conversation||"").startsWith("https://") || String(d.task.conversation||"").startsWith("http://"))?'<a target="_blank" rel="noopener noreferrer" href="'+esc(d.task.conversation)+'">Conversation</a>':pre(d.task.conversation||""))+d.attempts.map(a=>'<h3>Attempt '+a.n+'</h3>'+pre(a.reply)+a.files.map(f=>'<div><a target="_blank" rel="noopener" href="'+esc(session.taskUrl+"/file?attempt="+a.n+"&path="+encodeURIComponent(f))+'">'+esc(f)+'</a></div>').join("")).join("");
    if(index===3) el.innerHTML=d.diff?'<pre style="white-space:pre-wrap">'+d.diff.split(String.fromCharCode(10)).map(l=>'<span style="color:'+(l.startsWith("+")?'var(--done)':l.startsWith("-")?'var(--hot)':'inherit')+'">'+esc(l)+'</span>').join(String.fromCharCode(10))+'</pre>':pre("No diff yet.");
  } catch(e) { if(panelCard===session)el.textContent=String(e); }
}
function openTaskCard(id,i,task,initialTab) {
  const tabs=["Input","Validation","Output","Diff"].map(label=>({kind:"task",label}));
  beginPanel({id,i,tabs,loaded:new Set(),taskUrl:"/api/rays/"+encodeURIComponent(RAY)+"/tasks/"+encodeURIComponent(task.id)});
  panel.classList.toggle("card-modal",true);
  pbody.innerHTML='<div class="pcard"><h2>'+esc(task.title)+'</h2><div class="ctx">'+esc(task.role)+' · '+esc(task.status)+'</div><div class="card-tabs" role="tablist">'+tabs.map((t,k)=>'<button type="button" role="tab" data-card-tab="'+k+'">'+t.label+'</button>').join("")+'</div>'+tabs.map((t,k)=>'<section role="tabpanel" class="card-tab-pane" data-card-pane="'+k+'">Loading…</section>').join("")+'</div>';
  showPanel();selectCardTab(initialTab,true);
}
async function loadCardTab(session, index, el) {
  const tab = session.tabs[index];
  if (tab.kind === "task") return loadTaskPane(session,index,el);
  if (tab.kind === "card" || tab.kind === "decision" || tab.kind === "proof") return;
  if (tab.kind === "job") { for (const job of el.querySelectorAll(".job")) hydrateJob(job); return; }
  if (tab.kind === "check") { await fetchCardCheck(session, el); return; }
  if (tab.preview === "unavailable") { el.innerHTML = '<p class="tab-path">' + esc(tab.path) + '</p><p>File is outside the project folder; preview unavailable.</p>'; return; }
  const href = scopedProofHref(tab.href);
  const link = '<p class="tab-path"><a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(tab.path || tab.href) + '</a></p>';
  if (tab.kind === "diff") {
    // Owner 28 Nov "still messy": no raw link line and no page menu inside the diff frame.
    el.innerHTML = '<iframe class="card-frame" src="' + esc(href) + '" title="' + esc(tab.label) + '"></iframe>';
    el.querySelector?.("iframe")?.addEventListener("load", e => { try { e.target.contentDocument.querySelector("nav")?.remove(); } catch {} });
    return;
  }
  if (tab.kind === "url") {
    let same = false; try { same = new URL(href, location.href).origin === location.origin; } catch {}
    el.innerHTML = link + (same ? '<iframe class="card-frame" sandbox src="' + esc(href) + '" title="' + esc(tab.label) + '"></iframe>' : ''); return;
  }
  if (tab.preview === "code") {
    el.innerHTML = link + '<p>Loading…</p>';
    try {
      const res = await fetch(cardEndpoint(session, "source", "&tab=" + index + "&path=" + encodeURIComponent(tab.path)), {cache:"no-store"});
      if (!res.ok) throw Error("File unavailable (" + res.status + ")");
      const source = await res.json();
      if (panelCard === session) el.innerHTML = link + codeMarkup(source.text) + (source.truncated ? '<p class="ctx">Preview truncated. Open the file for the rest.</p>' : '');
    } catch (err) { if (panelCard === session) el.innerHTML = link + '<p>' + esc(err.message) + '</p>'; }
    return;
  }
  el.innerHTML = link + proofPreview(tab);
  if (tab.preview === "markdown") fillDocPreviews(el);
  if (tab.preview === "data") fillDataPreviews(el);
}
function selectCardTab(index, focus = false) {
  const session = panelCard;
  if (!session?.tabs) return;
  if (!Number.isInteger(index) || index < 0 || index >= session.tabs.length) index = 0;
  session.tab = index;
  const buttons = [...pbody.querySelectorAll("[data-card-tab]")];
  const panes = [...pbody.querySelectorAll("[data-card-pane]")];
  for (const [k, button] of buttons.entries()) {
    button.setAttribute("aria-selected", String(k === index)); button.tabIndex = k === index ? 0 : -1;
    if (k === index) { if (focus) button.focus(); button.scrollIntoView?.({block:"nearest",inline:"nearest"}); }
  }
  for (const [k, pane] of panes.entries()) pane.hidden = k !== index;
  const pane = panes[index];
  if (pane && !session.loaded.has(index)) { session.loaded.add(index); void loadCardTab(session, index, pane); }
  else if (pane && session.tabs[index].kind === "check" && !session.running && session.previousTab !== index) void fetchCardCheck(session, pane);
  session.previousTab = index;
  if (typeof history !== "undefined") history.replaceState({...history.state, boardModal:true}, "", "#card=" + session.id + "." + session.i + "&tab=" + index);
}
pbody.addEventListener("click", e => {
  const tab = e.target.closest?.("[data-card-tab]");
  if (tab) { selectCardTab(Number(tab.dataset.cardTab), true); return; }
  const file = e.target.closest?.("[data-summary-file]");
  if (file && panelCard?.summaryOutputs && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && (!e.button || e.button === 0)) {
    e.preventDefault();
    const index = Number(file.dataset.summaryFile), tab = panelCard.summaryOutputs[index];
    const pane = pbody.querySelector("[data-summary-preview]");
    if (tab && pane) { pane.hidden = false; pane.innerHTML = "Loading…"; void loadSummaryFile(panelCard, index, pane); }
    return;
  }
  const run = e.target.closest?.("[data-check-run]");
  if (run && panelCard?.tabs) void runCardCheck(panelCard, run.closest("[data-card-pane]"));
});
pbody.addEventListener("keydown", e => {
  const tab = e.target.closest?.("[data-card-tab]"); if (!tab || !panelCard?.tabs) return;
  const n = panelCard.tabs.length, i = Number(tab.dataset.cardTab);
  const next = e.key === "ArrowRight" ? (i+1)%n : e.key === "ArrowLeft" ? (i+n-1)%n : e.key === "Home" ? 0 : e.key === "End" ? n-1 : null;
  if (next !== null) { e.preventDefault(); selectCardTab(next, true); }
});
async function loadSummaryFile(session, index, pane) {
  const tab = session.summaryOutputs[index];
  if (!tab) return;
  const sourceIndex = session.summaryTabs.indexOf(tab);
  const old = session.tabs; session.tabs = session.summaryTabs;
  const task = loadCardTab(session, sourceIndex, pane);
  session.tabs = old;
  await task;
}
function openCard(id, i, initialTab = 0) {
  const r = P?.results.find(x => x.id === id), c = r && r.cards.find(x => x.index === i);
  if (!c) return;
  const task = linkedTask(c); if(task) { openTaskCard(id,i,task,initialTab); return; }
  const baseTabs = c.modalTabs || [{kind:"card",label:"Card"}, ...(c.proofLinks || []).map(l => ({...l, kind:l.label.startsWith("commit ") ? "diff" : "file", label:fileLabel(l)})), {kind:"check",label:"Check"}];
  // Owner 28 Nov: "where all the tabs inside disappeared like check ... wtf is summary": done cards open with the
  // same tabs as every card: what they produced (files, screenshots), their diffs, handoffs and the check.
  // Owner 28 Nov: "still all the mess in cards even handoffs in cards": each handoff gets its own tab, the Card tab stays short.
  // Owner 28 Nov "still messy": the title sits above the tabs; tabs are only the things the card produced
  // (files, diffs, screenshots), its decision, its handoffs and its check. Raw proof text shows only when no file stands for it.
  const outputs = baseTabs.filter(t => t.kind !== "card" && t.kind !== "check");
  // Owner 29 Nov 15:00 (asked again 30 Nov): "a card opens without its files as tabs". The card opens on one Card view
  // (its proof and its files as links); tabs remain only for its decision, its handoffs and its check.
  const tabs = [
    {kind:"card", label:"Card"},
    ...(c.decision || c.decisionItem ? [{kind:"decision", label:"Decision"}] : []),
    ...c.jobs.map((j, n) => ({kind:"job", label:c.jobs.length > 1 ? "Handoff " + (n + 1) : "Handoff", job:n})),
    ...baseTabs.filter(t => t.kind === "check")];
  beginPanel({ id, i, tabs, loaded:new Set() });
  panel.classList.toggle("card-modal", true);
  const proof = c.proof ? '<pre class="card-proof">' + esc(c.proof) + '</pre>' : "";
  const jobs = c.jobs.map(j => {
    const commit = j.appliedCommit ? "/board/diff?hash=" + encodeURIComponent(j.appliedCommit) + "&ray=" + encodeURIComponent(RAY) : null;
    const diff = commit || j.replyDiff?.link;
    const links = [
      j.conversationUrl ? '<a class="chat-link" href="' + esc(j.conversationUrl) + '" target="_blank" rel="noopener">Conversation</a>' : "",
      diff ? linkHtml({ href:diff, label:commit ? "Applied commit " + j.appliedCommit.slice(0,7) : "Reply diff" }) : ""
    ].filter(Boolean).join(" ");
    return '<div class="job" data-job="' + esc(j.name) + '"><div><span class="jn">' + esc(j.name) + '</span> <span class="js">' + esc(j.state) +
      (j.minutes ? " · " + Math.round(j.minutes) + "m" : "") + '</span></div>' +
      (j.queuePosition != null ? '<div>Queue position: ' + (j.queuePositionEstimated ? 'estimated ' : '') + esc(j.queuePosition) + ' · ' + esc(j.waitReason || "Waiting") + '</div>' : "") +
      (j.failureReason ? '<div class="fr">' + esc(j.failureReason) + '</div>' : "") +
      (links ? '<div class="links">' + links + '</div>' : "") +
      '<details><summary>Request</summary><pre class="req">' + esc(j.promptPreview || "Loading request…") + '</pre><div class="attachments"></div></details>' +
      '<details><summary>Reply</summary><pre class="rep">' + esc(j.replyPreview || "No reply yet") + '</pre><div class="artifacts"></div></details>' +
      '<div class="diff"></div>' +
      (j.state === "done-zip-missing" && P.editEnabled ? '<button class="rescue">Retry download</button><output class="rescue-status"></output>' : "") + '</div>';
  });
  const header = '<h2>' + esc(c.text) + '</h2><div class="ctx">Ray #' + esc(r.id) + ' ' + esc(r.title) + ' · ' + esc(c.column) + '</div>';
  const decisionPane = (c.decision ? decisionLinks(RAY, c.decision) : "") + decisionHtml(c);
  const fileLinks = outputs.map(t => t.href ? '<a href="' + esc(scopedProofHref(t.href)) + '" target="_blank" rel="noopener" title="' + esc(t.path || t.href) + '">' + esc(t.label) + '</a>' : '<span title="' + esc(t.path || "") + '">' + esc(t.label) + '</span>').join("");
  const cardPane = proof + (fileLinks ? '<div class="card-files">' + fileLinks + '</div>' : "") + (!proof && !fileLinks ? '<p class="empty">Nothing produced yet.</p>' : "");
  pbody.innerHTML = '<div class="pcard">' + header + '<div class="card-tabs" role="tablist" aria-label="Card outputs">' + tabs.map((t,k) => '<button type="button" role="tab" id="card-tab-' + k + '" aria-controls="card-pane-' + k + '" aria-selected="false" tabindex="-1" data-card-tab="' + k + '" title="' + esc(t.path || t.href || t.label) + '">' + esc(t.label) + '</button>').join("") + '</div>' +
    tabs.map((t,k) => '<section class="card-tab-pane" role="tabpanel" id="card-pane-' + k + '" aria-labelledby="card-tab-' + k + '" data-card-pane="' + k + '"' + (k ? ' hidden' : '') + '>' + (t.kind === "card" ? cardPane : t.kind === "decision" ? decisionPane : t.kind === "proof" ? proof : t.kind === "job" ? jobs[t.job] : '') + '</section>').join("") + '</div>';
  showPanel(); selectCardTab(initialTab, true);
}
async function hydrateJob(el, recovered = false) {
  try {
    const response = await fetch(API + "/job/" + encodeURIComponent(el.dataset.job), { cache: "no-store" });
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
    const result = await post("/api/rays/" + encodeURIComponent(RAY) + "/jobs/" + encodeURIComponent(el.dataset.job) + "/rescue", {});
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
  if (!card.tabs && typeof history !== "undefined" && cardHash()) history.replaceState({...history.state}, "", location.pathname + location.search);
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
document.getElementById("ctx-btn")?.addEventListener("click", () => harnessContext());
document.getElementById("spend-btn")?.addEventListener("click", () => usageModal("spend"));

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
      if (panelCard?.id === wanted.id && panelCard?.i === wanted.i && panelCard.tabs) selectCardTab(wanted.tab);
      else openCard(wanted.id, wanted.i, wanted.tab);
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
  const text = chatText.value; sendBtn.disabled = true; chatStatus.textContent = "Submitting…";
  try {
    // Owner 1 Dec: a send that hung on "Submitting" lost the message. Never wait on the model box; give up after
    // 25 s with the text still in the box.
    await Promise.race([modelSave, new Promise((r) => setTimeout(r, 1500))]);
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 25000);
    let response;
    try { response = await fetch("/api/rays/" + encodeURIComponent(RAY) + "/chat", { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json", "x-decision-token": DECISION_TOKEN }, body: JSON.stringify({ text, model: modelSel?.value || "default" }) }); }
    catch { throw Error("Not sent: the board did not answer. Your text is still here; press Send again."); }
    finally { clearTimeout(timer); }
    const result = await response.json();
    if (!response.ok) throw Error(result.message || result.error || "Send failed");
    const lean = document.getElementById("lean-reply");
    if (result.mode === "lean") { lean.hidden = false; lean.replaceChildren(Object.assign(document.createElement("p"), { className: "q", textContent: text }), Object.assign(document.createElement("p"), { textContent: result.reply })); }
    chatStatus.textContent = result.mode === "lean" ? "Answered from the board" + (result.costUsd ? " · $" + result.costUsd.toFixed(4) : "") : result.mode === "fallback" ? "Not sent to session. Saved to " + result.file + " (" + result.reason + ")." : result.mode === "inbox" ? "Sent · the session gets it after the command it is running" : result.message;
    if (chatText.value === text) chatText.value = "";
    await loadChat();
  } catch (err) { chatStatus.textContent = err.message; } finally { sendBtn.disabled = false; }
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
    const body = x.turns.map(([t, i]) => turnHtml(t).replace('<div class="turn', '<div data-i="' + i + '" class="turn')).join("");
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
function turnHtml(t) {
  if (t.role === "system") return '<div class="turn system" hidden></div>';
  if (t.role === "break") return '<div class="turn break"><span>new session' + (t.at ? " · " + esc(new Date(t.at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })) : "") + '</span></div>';
  const who = t.role === "owner" ? "you" : t.role === "peer" ? (t.from || "peer") : t.role === "system" ? "system" : "session";
  const time = t.at ? new Date(t.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
  const tools = (t.tools || []).map((x) => { const key = "t" + (++chatToolSeq); chatTools.set(key, x); return '<div class="tool' + (x.ok === false ? " bad" : "") + '" role="button" tabindex="0" data-read-tool="' + key + '">▸ <b>' + esc(x.name) + '</b> ' + esc(rawCmd() && x.input && typeof x.input.command === "string" ? x.input.command.split(String.fromCharCode(10))[0].slice(0, 160) : (x.description || "")) + '</div>'; }).join("");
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
  if (c && c.turns && !log.childElementCount) { chatTurns = c.turns.slice(); chat = { end: c.end, before: c.before, signature: "", session: c.session, base: c.start }; drawChatLog(); log.scrollTop = log.scrollHeight; } } catch {} }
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
    const signature = JSON.stringify([page.session, page.end, page.turns]);
    if (signature === chat.signature && log.childElementCount) return;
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

// Owner 26 Nov: "insights, decisions, and documents as tabs in sidebar where chat is one of the tabs".
var sideTab = "chat"; try { sideTab = localStorage.getItem("board-side-tab-" + RAY) || "chat"; } catch {}
if (sideTab === "changes") sideTab = "notes"; // migrate the previously saved Changes tab
function handoffRows() {
  const H = P.handoffs || [];
  if (!H.length) return '<p class="empty">None yet.</p>';
  const bad = (h) => /fail|missing|lost|dead|stale/i.test(h.state) && !h.applied && !h.supersede;
  const word = (h) => h.applied ? "applied" : h.supersede ? "set aside" : bad(h) ? h.state.replace(/-/g, " ") :
    h.state === "done" ? "done, not applied" : h.state;
  const rows = [...H.filter(bad), ...H.filter(h => !bad(h))];
  return rows.map(h => '<div class="lrow hrow' + (bad(h) ? ' bad' : h.applied ? ' ok' : '') + '" data-job="' + esc(h.name) + '"><span class="t">' + esc(h.name) + '</span>' +
    '<span class="hs" title="' + esc(h.failureReason || h.supersede || "") + '">' + esc(word(h)) + (h.minutes ? ' · ' + Math.round(h.minutes) + 'm' : '') + '</span>' +
    '<time>' + esc(String(h.finishedAt || h.startedAt || "").slice(5, 16).replace("T", " ")) + '</time></div>').join("");
}
// Owner 30 Nov: "how do I see what repos we are working on and their commits".
function repoRows() {
  const R = P.repos || [];
  if (!R.length) return '<p class="empty">None yet.</p>';
  return R.map(r => '<div class="repo"><b>' + esc(r.name) + '</b> <small>' + esc(r.branch || "") + (r.dirty ? ' · ' + r.dirty + ' uncommitted' : '') + (r.error ? ' · ' + esc(r.error) : '') + '</small>' +
    r.commits.map(c => '<div class="lrow"><a class="t" href="/board/diff?hash=' + encodeURIComponent(c.hash) + '&ray=' + encodeURIComponent(RAY) + '" target="_blank" rel="noopener">' + esc(c.subject) + '</a><time title="' + esc(c.hash) + '">' + esc(new Date(c.at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })) + '</time></div>').join("") + '</div>').join("");
}
// Owner 30 Nov: "a tab for them to track all processes relevant to this project running with bgrun".
function serviceRows() {
  const S = P.services || [];
  if (!S.length) return '<p class="empty">None yet.</p>';
  return S.map(x => '<div class="lrow" title="' + esc(x.command) + '"><span class="t">' + esc(x.name) + '</span><span class="hs">' + esc(x.status) + (x.pid ? ' · pid ' + x.pid : '') + '</span><time>' + esc(x.since ? new Date(x.since).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "") + '</time></div>').join("");
}
function sideRows(key) {
  if(key === "workers") return (P.workers || []).map(w=>'<div class="lrow"><span class="t">'+esc(w.worker)+' · '+esc(w.roles.join(", "))+' · '+esc(w.task || "idle")+'</span><span>'+esc(w.status)+' · '+Math.floor(Math.max(0,Date.now()-Date.parse(w.at))/1000)+'s · '+esc(w.done)+' done / '+esc(w.failed)+' failed</span></div>').join("") || '<p class="empty">None yet.</p>';
  if (key === "handoffs") return handoffRows();
  if (key === "repos") return repoRows();
  if (key === "services") return serviceRows();
  const L = P.library || { insights: [], decisions: [], documents: [] };
  const items = key === "documents" ? sortDocuments(L[key] || [], docSort) : L[key] || [];
  if (Object.prototype.hasOwnProperty.call(summaryTabs, key)) {
    const [title, purpose] = summaryTabs[key], hideable = key === "insights";
    const heading = '<div class="lib-heading"><h2>' + esc(title) + '</h2><p>' + esc(purpose) + '</p></div>';
    const live = key === "decisions" ? (P.decisionInbox || []).map(x => '<div class="lrow"><a class="t" data-decision="' + esc(x.id) + '" href="' + API + '/decision?id=' + encodeURIComponent(x.id) + '">' + esc(x.decision?.title || x.id) + '</a></div>').join("") : "";
    const rows = items.filter(x => !hideable || !isHidden("insight", x.path)).map(x => summaryRow(x, hideable)).join("");
    return heading + rows + (hideable ? hiddenRows("insight", items, x => x.path) : "") +
      (live ? '<h3>Decision requests</h3>' + live : "") + (!items.length && !live ? '<p class="empty">None yet.</p>' : '');
  }
  if (!items.length && key !== "documents") return '<p class="empty">None yet.</p>';
  return (key === "documents" ? sortControls() : "") + (!items.length ? '<p class="empty">None yet.</p>' : "") + items.map((x) => '<div class="lrow"><a class="t" data-doc="' + esc(x.path) + '" href="' + esc(docLink(x)) + '">' + esc(x.title) + '</a>' +
    (key === "documents" ? '<a class="pdf" href="' + esc(docPdf(x)) + '" target="_blank" rel="noopener">PDF</a>' : '') + '<time>' + esc(key === "documents" && x.mtime != null ? new Date(x.mtime).toLocaleString() : x.date) + '</time></div>').join("");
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
  const L = P.library || {};
  for (const b of document.querySelectorAll("#side-tabs button")) {
    const k = b.dataset.tab, i = b.querySelector("i");
    if (i) i.textContent = k === "handoffs" ? ((P.handoffs || []).filter(h => /fail|missing|lost|dead|stale/i.test(h.state) && !h.applied && !h.supersede).length || "") : (((k === "services" ? (P.services || []).filter(x => x.status === "running").length : k === "repos" ? (P.repos || []).filter(r => r.dirty).length : (L[k] || []).length + (k === "decisions" ? (P.decisionInbox || []).length : 0))) || "");
    if (k === sideTab) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
  }
  const lib = document.getElementById("side-lib"), chatOn = sideTab === "chat" || sideTab === "legacy";
  document.getElementById("log").hidden = !chatOn; document.getElementById("chat-opts").hidden = !chatOn;
  const compose = document.getElementById("chat-compose"); if (compose) compose.style.display = sideTab === "chat" ? "" : "none";
  lib.hidden = chatOn; if (!chatOn) lib.innerHTML = sideRows(sideTab);
  lib.closest(".chat").classList.toggle("lib-on", !chatOn);
}
document.getElementById("side-tabs").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-tab]"); if (!b) return;
  const wasLegacy = sideTab === "legacy";
  sideTab = b.dataset.tab; try { localStorage.setItem("board-side-tab-" + RAY, sideTab); } catch {}
  renderSideTabs();
  if (wasLegacy !== (sideTab === "legacy") && (sideTab === "chat" || sideTab === "legacy")) { chat = { end: 0, before: null, signature: "" }; log.innerHTML = ""; loadChat(); }
});
function openJob(name) {
  const h = (P.handoffs || []).find(x => x.name === name); if (!h) return;
  beginPanel({ job: name });
  pbody.innerHTML = '<div class="pcard"><h2>' + esc(name) + '</h2><div class="ctx">' + esc(h.state) + (h.minutes ? ' · ' + Math.round(h.minutes) + ' min' : '') +
    (h.failureReason ? ' · ' + esc(h.failureReason) : '') + (h.applied ? ' · applied ' + esc(String(h.applied).slice(0, 7)) : '') + '</div>' +
    '<div class="job" data-job="' + esc(name) + '"><div class="lbl">Request</div><pre class="req">Loading request…</pre><div class="attachments"></div>' +
    '<div class="lbl">Reply</div><pre class="rep"></pre><div class="artifacts"></div><div class="diff"></div></div></div>';
  showPanel();
  hydrateJob(pbody.querySelector(".job"));
}
document.getElementById("side-lib").addEventListener("click", (e) => { if (changeVisibility(e)) return; const j = e.target.closest(".hrow[data-job]"); if (j) { openJob(j.dataset.job); return; } });
document.getElementById("side-lib").addEventListener("click", (e) => {
  const sort = e.target.closest("button[data-sort]"); if (sort) { docSort = sort.dataset.sort; renderSideTabs(); updateDocTree(true); return; }
  const decision = e.target.closest("a[data-decision]"); if (decision && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) { e.preventDefault(); openDecision(RAY, decision.dataset.decision); return; }
  const a = e.target.closest("a[data-doc]"); if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) { e.preventDefault(); openDocument(a.dataset.doc); } });
rpm.addEventListener("click", (e) => { const a = e.target.closest("a[data-doc]"); if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) { e.preventDefault(); openDocument(a.dataset.doc); } });
chatText.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); compose.requestSubmit(); } });
chatText.addEventListener("input", () => { chatText.style.height = "auto"; chatText.style.height = chatText.scrollHeight + "px"; });
load(true); tabs(); loadChat();
// 29 Nov (desktop: nine board windows hold about 3 GB): a hidden window stops polling and redrawing; it catches up
// the moment it is shown again.
const whenShown = (fn) => () => { if (document.visibilityState !== "hidden") fn(); };
primeChat(); setInterval(whenShown(load), 15000); setInterval(whenShown(loadChat), 2000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { load(); loadChat(); } });
`;
