export const DELIVERY_BOARD_CSS = `
.delivery-layout .main-pane .rpm { padding:0 !important; }
.delivery-layout, #delivery-dialog { --board-control-size:max(16px,calc(16px * var(--font-scale))); font-size:var(--board-control-size); }
.delivery-layout .project-top, .delivery-layout .delivery-project-nav-row, .delivery-layout .project-detail-tabs { font-size:max(15px,calc(15px * var(--font-scale))); }

.delivery-board { max-width:1240px; margin:0 auto; padding:clamp(14px,2vw,26px) clamp(14px,2vw,26px) 32px; }
.delivery-project { container-type:inline-size; }
.delivery-heading { display:flex; align-items:center; justify-content:space-between; gap:10px; }
.delivery-heading h1 { margin:0; min-width:0; font-size:clamp(21px,2.3vw,27px); line-height:1.2; }
.project-context { display:grid; gap:4px; color:var(--soft); white-space:pre-wrap; overflow-wrap:anywhere; margin:8px 0 16px; max-width:72ch; }
.workspace-intro { padding:9px 18px; min-width:0; }
#workspace-brief { display:grid; gap:4px; color:var(--soft); line-height:1.35; }
.brief-field { display:grid; grid-template-columns:max-content minmax(0,1fr); gap:7px; align-items:baseline; }
.brief-field-label { width:4.2em; font-size:.85em; color:var(--mute); }
.project-context .brief-field-label { width:5em; }
.workspace-rename { padding:4px 10px; }
.workspace-rename :is(.inline-value,.inline-input) { width:100%; }
.inline-brief { min-width:0; white-space:pre-wrap; overflow-wrap:anywhere; }
:is(#workspace-brief,.delivery-project,#pick-menu) .inline-value { color:inherit; font:inherit; text-align:start; white-space:inherit; overflow-wrap:anywhere; width:fit-content; max-width:100%; padding:0; border:0; background:none; display:block; cursor:text; }
:is(#workspace-brief,.delivery-project,#pick-menu) .inline-value:hover { background:var(--row); text-decoration:underline; text-decoration-style:dotted; text-underline-offset:3px; }
:is(#workspace-brief,.delivery-project) .inline-value[data-empty] { color:var(--mute); font-weight:400; }
.inline-input { display:block; width:100%; min-width:0; color:inherit; font:inherit; background:var(--ink); border:1px solid var(--rule); border-radius:4px; padding:4px 6px; }
.inline-brief output { display:block; font-size:14px; }
.inline-brief output:empty { display:none; }
.delivery-nav-actions [data-new-delivery] { width:34px; padding:0; font-size:21px; line-height:1; }
.delivery-layout .chat.has-project-details #parallel-context { display:none !important; }
.delivery-layout .project-sidebar-heading #parallel-context { margin-inline-start:auto; font-size:14px; }
.delivery-artifact-caption { padding:8px 12px; border-bottom:1px solid var(--rule); font-size:14px; color:var(--mute); overflow-wrap:anywhere; display:flex; align-items:center; justify-content:space-between; gap:10px; }
.delivery-artifact-caption :is(a,button) { flex:none; }
.delivery-preview [data-document-preview] { cursor:pointer; }
.preview-tabs { display:flex; gap:4px; flex:none; }
.preview-tabs button { min-height:26px; padding:0 8px; border:0; background:transparent; color:var(--mute); font-size:13px; }
.preview-tabs button[aria-pressed=true] { color:var(--text); background:var(--row); }
.delivery-artifact-caption > span { flex:1; min-width:0; }
.delivery-layout .project-nav-row { display:none; }
.delivery-project-nav-row { display:flex; align-items:center; justify-content:space-between; min-width:0; gap:8px; padding:0 12px; border-bottom:1px solid var(--rule); }
#delivery-tabs { display:flex; gap:6px; flex:1 1 auto; align-items:center; min-width:0; }
.delivery-project-nav, .project-detail-tabs { display:flex; min-width:0; overflow:auto; scrollbar-width:thin; gap:8px; }
:is(.delivery-project-nav,.project-detail-tabs) button { flex:none; padding:9px 6px; border:0; border-bottom:2px solid transparent; border-radius:0; color:var(--mute); white-space:nowrap; }
.delivery-project-nav button { max-width:260px; text-overflow:ellipsis; overflow:hidden; }
:is(.delivery-project-nav,.project-detail-tabs) button[aria-pressed=true] { color:var(--text); border-bottom-color:var(--done); }
:is(.delivery-project-nav,.project-detail-tabs) button:hover { color:var(--text); background:transparent; }
.delivery-project-select { display:none; }
.delivery-nav-actions { display:flex; flex:none; align-items:center; gap:6px; margin-inline-start:auto; }
.delivery-nav-actions button { min-height:32px; white-space:nowrap; }
.project-sidebar-heading { flex:none; min-width:0; }
.project-sidebar-heading strong { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:var(--board-control-size); }
.delivery-layout .chat > header:not(.project-sidebar-heading) { display:none; }
.project-detail-tabs { flex:none; gap:3px; padding:0 6px; border-bottom:1px solid var(--rule); }
.project-detail-tabs small { color:var(--busy); margin-inline-start:4px; }
.project-details { flex:1; overflow:auto; min-height:0; padding:16px; }
.project-details h3 { color:var(--soft); font-size:1em; margin:14px 0 6px; }
.project-details h3:first-child { margin-top:0; }
.project-details p { margin:4px 0 10px; }
.project-details .detail-list { list-style:none; padding:0; margin:0; }
.project-details .detail-row { display:flex; align-items:baseline; justify-content:space-between; gap:10px; padding:9px 0; border-bottom:1px solid var(--rule); overflow-wrap:anywhere; }
.project-details .detail-row :is(button,a) { text-align:left; }
.project-details .detail-row button { border:0; text-align:left; padding:0; }
.project-details .detail-row small { color:var(--mute); white-space:nowrap; }
.project-details .detail-row small.up { color:var(--done); }
.project-details .repo-path { display:flex; justify-content:space-between; align-items:center; gap:12px; margin:0 0 12px; }
.project-details .repo-path code { min-width:0; overflow:auto; white-space:nowrap; text-overflow:ellipsis; color:var(--mute); }
.project-details .repo-path button { flex:none; }
.project-details .repo-facts { display:grid; gap:4px; margin:0 0 14px; }
.project-details .repo-fact { display:grid; grid-template-columns:96px minmax(0,1fr); gap:8px; align-items:baseline; }
.project-details .repo-fact span { color:var(--mute); }
.project-details .repo-fact code { min-width:0; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
.delivery-layout .chat.has-project-details :is(.agent-status,.agent-menu-trigger) { display:none !important; }
.delivery-layout .chat.has-project-details > :is(.agent-tabs,#no-project-agent,#parallel-meta,#parallel-log,#chat-compose) { display:none !important; }
.project-detail-actions { display:flex; justify-content:flex-end; margin-bottom:10px; }
.project-document-row { display:grid; gap:5px; width:100%; text-align:start; border:0; border-bottom:1px solid var(--rule); border-radius:0; padding:10px 6px; white-space:normal; }
.project-document-row strong { overflow-wrap:anywhere; }
.project-document-excerpt { color:var(--mute); line-height:1.5; overflow-wrap:anywhere; white-space:pre-line; display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; }
.project-document-excerpt:empty { display:none; }
#app-settings-dialog { width:min(550px,calc(100vw - 28px)); max-height:85dvh; }
#app-settings-dialog > button { display:block; margin-inline-start:auto; border:0; background:transparent; font-size:20px; line-height:1; padding:4px 8px; color:var(--mute); }
.board-service-group + .board-service-group { margin-top:18px; }
.agent-menu-trigger { min-width:34px; font-weight:700; line-height:1; }
#agent-menu { width:max-content; max-width:calc(100vw - 24px); margin:0; padding:5px; border:1px solid var(--rule); border-radius:7px; background:var(--row); color:var(--text); box-shadow:0 8px 30px #0005; }
#agent-menu:popover-open { display:grid; gap:2px; }
#agent-menu :is(button,a) { display:block; text-align:left; font:inherit; color:var(--soft); background:none; text-decoration:none; border:0; border-radius:4px; padding:8px 10px; }
#agent-menu :is(button,a):hover { background:var(--hover); color:var(--text); }
.project-work { display:grid; grid-template-columns:minmax(0,1fr); gap:16px; }
.delivery-preview { min-width:0; border:1px solid var(--rule); border-radius:8px; overflow:hidden; }
.delivery-preview[data-preview-key=""] { display:none; }
.delivery-site { --site-scale:.66; overflow:hidden; height:clamp(210px,37dvh,380px); }
.delivery-site iframe { display:block; width:calc(100% / var(--site-scale)); height:calc(100% / var(--site-scale)); transform:scale(var(--site-scale)); transform-origin:top left; color-scheme:light; background:white; border:0; }
.delivery-preview .preview-document { max-height:clamp(195px,35dvh,380px); overflow:auto; padding:clamp(13px,2vw,22px); overflow-wrap:anywhere; font-size:calc(16px * var(--font-scale)); line-height:1.6; }
.delivery-preview .preview-document h1 { font-size:calc(28px * var(--font-scale)); }
.delivery-preview .preview-document h2 { font-size:calc(20px * var(--font-scale)); margin-top:24px; }
.delivery-preview .preview-document > :first-child { margin-top:0; }
.delivery-preview .preview-document > :last-child { margin-bottom:0; }
.delivery-preview > img { display:block; max-width:100%; max-height:380px; margin:0 auto; object-fit:contain; }
.delivery-preview > p { margin:0 0 12px; color:var(--mute); }
.task-reactions button { font:inherit; padding:6px 8px; border:1px solid var(--rule); border-radius:6px; background:var(--card); color:var(--text); cursor:pointer; }
.task-reactions button:hover { border-color:var(--mute); background:var(--hover); }
.project-work .task-inbox { margin:0; min-width:0; }
.task-lanes { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:20px; }
@container (min-width:730px) {
  .project-work:has(.delivery-preview:not([data-preview-key=""])) {
    grid-template-columns:minmax(0,1.18fr) minmax(0,1fr);
    grid-template-rows:auto 1fr;
    gap:16px 22px;
    align-items:start;
  }
  .project-work:has(.delivery-preview:not([data-preview-key=""])) .delivery-preview { grid-row:1 / 3; }
  .project-work:has(.delivery-preview:not([data-preview-key=""])) :is(.task-inbox,.task-lanes) { grid-column:2; }
}
.task-lane { border-top:1px solid var(--rule); padding-top:10px; min-width:0; }
.task-heading { display:flex; justify-content:space-between; gap:8px; align-items:center; margin:0 0 8px; }
.task-heading h3 { margin:0; font-size:15px; font-weight:600; }
.task-count { font-variant-numeric:tabular-nums; font-size:12px; color:var(--mute); }
.task-lane.failing h3 { color:var(--fail); }
.task-lane.passing h3 { color:var(--pass); }
.task-lane.turn-failures { grid-column:1 / -1; }
.task-items { display:flex; flex-direction:column; gap:7px; }
.task-items:empty { display:none; }
.task-inbox .task-items { flex-direction:row; gap:8px; overflow:auto; margin-top:9px; padding-bottom:3px; }
.board-task-card { display:block; width:100%; padding:9px 11px; color:var(--text); background:var(--card); border:1px solid var(--rule); border-radius:7px; text-align:left; text-decoration:none; font:inherit; line-height:1.4; overflow-wrap:anywhere; cursor:pointer; }
.task-inbox .board-task-card { flex:0 0 min(245px,85%); }
.board-task-card:hover, .board-task-card:focus-visible { border-color:var(--mute); background:var(--hover); }
.board-task-card small { display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; overflow:hidden; color:var(--mute); margin-top:4px; }
.board-task-card small.bad { color:var(--fail); }
.board-task-card > .quiet { display:block; margin-top:8px; }
.board-task-card > .quiet:disabled { opacity:.6; cursor:default; }
.task-card-title { display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:3; overflow:hidden; white-space:pre-wrap; }
.task-empty { color:var(--mute); margin:0; }
.task-add { display:flex; gap:8px; align-items:flex-start; }
.task-add textarea { flex:1; min-width:0; min-height:40px; max-height:160px; resize:vertical; border:1px solid var(--rule); background:var(--ink); color:var(--text); border-radius:7px; padding:9px 10px; font:inherit; }
.task-add textarea:focus { outline:1px solid var(--done); outline-offset:0; }
.task-add button { font:inherit; min-height:40px; min-width:54px; cursor:pointer; }
.task-add button:disabled { opacity:.55; }
.task-add-error { margin:.35rem 0 0; }
.task-detail h2 { line-height:1.25; white-space:pre-wrap; overflow-wrap:anywhere; }
.task-detail .task-detail-actions { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin:12px 0 18px; }
.task-reactions { display:grid; gap:6px; }
.task-reactions p { margin:0; color:var(--mute); }
.task-reactions button { display:flex; justify-content:space-between; gap:12px; text-align:left; }
.task-reactions button small { color:var(--mute); }
.task-edit { display:grid; gap:8px; margin-top:14px; }
.task-edit textarea { width:100%; resize:vertical; color:var(--text); background:var(--ink); border:1px solid var(--rule); border-radius:6px; padding:8px; font:inherit; }
.task-edit .task-detail-actions { margin:0; }
.task-edit textarea.check-editor { font:12px/1.45 ui-monospace,Consolas,monospace; white-space:pre; overflow:auto; }
.task-heading .task-detail-actions { margin:0; display:flex; gap:6px; }
.task-detail-actions a { text-underline-offset:3px; }
.task-detail h3 { margin:16px 0 6px; font-size:15px; }
.task-detail pre { white-space:pre-wrap; overflow-wrap:anywhere; max-height:260px; overflow:auto; padding:10px; }
.task-detail .delivery-error:not(:empty) { display:block; }
.task-result { display:flex; gap:8px 12px; flex-wrap:wrap; align-items:baseline; margin:10px 0 0; color:var(--mute); }
.task-result .passing { color:var(--pass); }
.task-result .failing { color:var(--fail); }
.task-result strong { color:var(--text); }
@media(max-width:480px) { .task-lanes { grid-template-columns:1fr; } }

.delivery-actions { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
.delivery-actions button, .task-add button { min-height:32px; padding:5px 10px; }
.delivery-actions button:hover { border-color:var(--mute); }
#delivery-dialog button[type=submit], .task-add button:not(:disabled) { background:var(--done); color:var(--ink); border-color:transparent; font-weight:600; }
.delivery-artifacts { list-style:none; padding:0; margin:0; }
.delivery-artifacts li { border-bottom:1px solid var(--rule); }
.delivery-artifacts :is(a,button) { display:block; width:100%; padding:9px 4px; color:var(--text); overflow-wrap:anywhere; text-align:left; background:none; border:0; text-decoration:none; cursor:pointer; }
.delivery-artifacts :is(a,button):hover, .delivery-artifacts :is(a,button):focus-visible { background:var(--hover); }
.project-records p, .delivery-empty, .delivery-agent-empty { color:var(--mute); }
.project-records p { margin:0; }
.skill-rows { display:flex; flex-direction:column; }
.skill-row { padding:8px 0; }
.skill-row .t { background:none; border:0; padding:0; color:var(--text); font:inherit; text-align:start; cursor:pointer; }
.skill-row .t:hover { text-decoration:underline; text-underline-offset:3px; }
.row-menu { position:relative; flex:none; }
.row-menu summary { list-style:none; cursor:pointer; padding:0 8px; border:1px solid var(--rule); border-radius:5px; color:var(--soft); line-height:20px; }
.row-menu summary::-webkit-details-marker { display:none; }
.row-menu > div { position:absolute; right:0; top:calc(100% + 4px); z-index:5; display:grid; gap:2px; min-width:150px; padding:4px; background:var(--card); border:1px solid var(--rule); border-radius:6px; box-shadow:0 8px 24px var(--shadow); }
.row-menu > div button { background:none; border:0; padding:6px 8px; border-radius:4px; color:var(--text); font:inherit; text-align:start; cursor:pointer; }
.row-menu > div button:hover { background:var(--hover); }
.row-menu > div button[data-confirm] { color:var(--fail); }
.row-menu output:empty { display:none; }
.row-menu output { color:var(--fail); font-size:12px; padding:2px 8px; }
.project-records .decision-row { display:flex; justify-content:space-between; align-items:baseline; gap:12px; width:100%; padding:10px 4px; text-align:left; cursor:pointer; border:0; border-bottom:1px solid var(--rule); font:inherit; background:transparent; color:var(--text); }
.project-records .decision-row:hover { background:var(--hover); }
.project-records .decision-choice[data-pending] { color:var(--busy); }
.delivery-empty { margin:18px 0 0; }
.delivery-error { color:var(--hot); }
.delivery-error:empty, #delivery-dialog output:empty { display:none; }
.delivery-agent-empty { padding:10px 14px; }
dialog#delivery-dialog { width:min(480px, calc(100vw - 32px)); padding:0; }
#delivery-dialog form { display:grid; gap:14px; padding:20px; }
#delivery-dialog h2 { margin:0; }
#delivery-dialog label { display:grid; gap:6px; }
#delivery-dialog small { color:var(--mute); }
#delivery-dialog :is(input,textarea) { border:1px solid var(--rule); border-radius:6px; background:var(--ink); color:var(--text); font:inherit; padding:8px; }
#delivery-dialog textarea { resize:vertical; min-height:90px; }
#delivery-dialog .delivery-actions { justify-content:flex-end; }
.delivery-artifact-note { max-height:55vh; overflow:auto; overflow-wrap:anywhere; }
.delivery-artifact-image { display:block; max-width:100%; max-height:65vh; object-fit:contain; margin:12px 0; }
.mobile-panes { display:none; }
.agent-tabs { display:flex; flex:none; gap:5px; overflow:auto; padding:8px 12px; border-bottom:1px solid var(--rule); }
.agent-tabs button { flex:none; max-width:200px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; border:1px solid transparent; border-radius:6px; background:none; color:var(--soft); font:inherit; padding:5px 9px; cursor:pointer; }
.agent-tabs button:hover { background:var(--hover); color:var(--text); }
.agent-tabs button[aria-pressed=true] { border-color:var(--rule); background:var(--card); color:var(--text); font-weight:600; }
.agent-tab-indicator { color:var(--done); margin-right:5px; }
.agent-tab-paused { color:var(--mute); }
.agent-event { border:1px solid var(--rule); border-left:2px solid var(--busy); border-radius:6px; background:var(--ink); padding:8px 10px; color:var(--soft); }
.agent-event small { display:block; color:var(--mute); }
.agent-event button { display:block; padding:2px 0; border:0; background:none; color:var(--text); font:inherit; text-align:left; text-decoration:underline; text-underline-offset:3px; cursor:pointer; }
.agent-event p { margin:4px 0 0; overflow-wrap:anywhere; }
.agent-watch-summary { flex:1 0 100%; color:var(--mute); overflow-wrap:anywhere; }
.agent-turn-activity { display:flex; align-items:center; gap:10px; color:var(--mute); margin:4px 0 7px; }
.agent-turn-activity button { border:0; background:transparent; color:var(--soft); font:inherit; padding:2px 0; cursor:pointer; }
.agent-turn-activity button:hover { color:var(--text); text-decoration:underline; background:transparent; }
.agent-turn-activity time { font-size:.88em; }
.agent-turn-activity button time { color:var(--mute); }
details.earlier { border-bottom:1px solid var(--rule); margin:0 0 12px; padding-bottom:6px; }
details.earlier > summary { cursor:pointer; color:var(--mute); padding:6px 0; list-style:none; }
details.earlier > summary::-webkit-details-marker { display:none; }
details.earlier > summary::before { content:"▸ "; color:var(--dim); } details.earlier[open] > summary::before { content:"▾ "; }
details.earlier > summary:hover { color:var(--text); }
.delivery-layout .chat-log .msg a { color:var(--done); text-underline-offset:3px; }

.delivery-layout .chat > header { min-height:44px; }
.delivery-layout .chat > header .agent-menu-trigger { margin-left:auto; }
.delivery-layout #parallel-log .msg { font-size:max(16px,calc(16px * var(--font-scale))); line-height:1.5; }
.delivery-layout .chat-compose textarea { font-size:max(16px,calc(16px * var(--font-scale))); }
.delivery-layout .chat-title { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.delivery-layout .agent-status { color:var(--busy); font-size:.9em; white-space:nowrap; }
.delivery-layout #parallel-meta:empty { display:none; }

.delivery-layout #new-chat { margin-left:auto; border:1px solid var(--rule); border-radius:6px; padding:5px 9px; background:var(--card); color:var(--text); }
.delivery-layout .chat header .chat-usage { margin-left:0; }
.agent-identity { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:4px 12px; }
.agent-identity > :last-child { grid-column:1 / -1; }
.agent-identity label > span small { font-size:inherit; }
#new-chat-dialog .agent-identity input { min-height:38px; }
#new-chat-dialog textarea { resize:vertical; }
.watch-switcher { display:flex; gap:6px; border-bottom:1px solid var(--rule); }
.watch-switcher button { background:none; border:0; border-bottom:2px solid transparent; border-radius:0; padding:7px 9px; }
.watch-switcher button[aria-pressed=true] { color:var(--text); border-color:var(--done); }
.watch-source-tabs { display:flex; flex-wrap:wrap; gap:5px; margin:8px 0 5px; }
.watch-source-tabs button { border-radius:5px; padding:4px 8px; }
.watch-source-tabs button[aria-pressed=true] { background:var(--hover); border-color:var(--mute); color:var(--text); }
.watch-source-labels { max-height:210px; overflow:auto; }
.watch-source-labels label { padding:6px 8px; margin:0; border-radius:4px; color:var(--soft); }
.watch-source-labels label:hover { background:var(--hover); color:var(--text); }
.agent-dialog-actions { display:flex; justify-content:flex-end; gap:8px; align-items:center; }
.agent-dialog-actions button[type=submit] { background:var(--done); color:var(--ink); border:0; border-radius:5px; padding:6px 10px; font-weight:600; }
@media (max-width:900px) {
  .delivery-layout.proj { display:flex; flex-direction:column; height:100dvh !important; }
  .delivery-layout .left-pane { flex:1; min-height:0; }

  .delivery-layout .mobile-panes { display:flex; margin-inline-start:auto; }
  .mobile-panes button { min-height:34px; border:1px solid var(--rule); border-radius:6px; padding:4px 9px; color:var(--text); }
  .mobile-panes button[aria-pressed=true] { display:none; }
  .delivery-layout > .chat { display:none; }
  .delivery-layout.agents-view > .chat { display:flex; flex:1; height:auto; border-top:0; }
  .delivery-layout.agents-view .left-pane { flex:none; }
  .delivery-layout.agents-view :is(.main-pane,.project-nav-row,.workspace-intro) { display:none; }
}
@media(max-width:660px) {
  /* Phone: the brief is two lines of the vision until tapped; the board starts right under it (6 Dec). */
  .workspace-intro { padding:6px 14px; }
  :is(.workspace-intro,.project-context):not(.open) .brief-field + .brief-field { display:none; }
  :is(.workspace-intro,.project-context):not(.open) .brief-field-label { display:none; }
  :is(.workspace-intro,.project-context):not(.open) .brief-field { grid-template-columns:minmax(0,1fr); }
  :is(.workspace-intro,.project-context):not(.open) .brief-field > :last-child { display:block; max-height:2.7em; line-height:1.35; overflow:hidden; color:var(--mute); }
  .delivery-project-nav-row { padding-block:5px; }
  .delivery-project-nav { display:none; }
  .delivery-project-select { display:block; min-width:0; flex:1; min-height:36px; padding:4px; color:var(--text); border:1px solid var(--rule); border-radius:6px; background:var(--ink); font:inherit; text-overflow:ellipsis; }
  .delivery-nav-actions button { min-height:36px; padding-inline:6px; }
  .project-detail-tabs { gap:2px; }
  .project-detail-tabs button { min-height:42px; }
  .task-add button,.task-add textarea { min-height:44px; }
  .delivery-site, .delivery-preview .preview-document { max-height:210px; }
}

`;

export const DELIVERY_DIALOG = `<dialog id="delivery-dialog" aria-labelledby="delivery-title"><form>
<h2 id="delivery-title">New project</h2>
<label>Project name<input name="title" maxlength="160" required autofocus></label>
<label>Objective<textarea name="expectations" rows="2" maxlength="8000" required placeholder="What should this project deliver?"></textarea></label>
<label>Purpose <small>Optional</small><textarea name="purpose" rows="2" maxlength="4000" placeholder="Why does this project matter?"></textarea></label>
<label>Repository<select name="repoKind"><option value="new" selected>New repository</option><option value="folder">Existing folder</option><option value="github">GitHub repository</option></select></label>
<label data-repo-field="folder" hidden>Folder<input name="repoPath" placeholder="C:/Code/my-app"></label>
<label data-repo-field="github" hidden>GitHub<input name="repoUrl" placeholder="owner/name"></label>
<output class="delivery-error" aria-live="polite"></output>
<div class="delivery-actions"><button type="button" data-cancel>Cancel</button><button type="submit">Create project</button></div>
</form></dialog>`;

export const DELIVERY_BOARD_CLIENT = `
const deliveryUrl = "/api/rays/" + encodeURIComponent(RAY) + "/projects";
const deliveryDialog = document.getElementById("delivery-dialog");
const deliveryForm = deliveryDialog.querySelector("form");
const deliveryNav = document.getElementById("delivery-nav");
const deliveryTabs = document.getElementById("delivery-tabs");
const workspaceIntro = document.getElementById("workspace-intro");
const workspaceBrief = document.getElementById("workspace-brief");
// Phone: the first tap on the folded brief opens it (instead of starting an edit); a tap outside folds it again.
document.addEventListener("click", event => {
  const box = event.target.closest?.(".workspace-intro, .project-context");
  for (const open of document.querySelectorAll(".workspace-intro.open, .project-context.open")) if (open !== box) open.classList.remove("open");
  if (!box || !matchMedia("(max-width:660px)").matches || box.classList.contains("open")) return;
  event.preventDefault(); event.stopPropagation(); box.classList.add("open");
}, true);
const appSettingsDialog = document.getElementById("app-settings-dialog");
let deliveryData = null, deliveryError = "", deliveryLoading = null, deliveryDraft, deliverySignature = "";
let selectedProject = "";
try { selectedProject = sessionStorage.getItem("board-project-" + RAY) || ""; } catch {}
const taskDrafts = new Map();
const taskErrors = new Map();
function selectBoardProject(id) {
  if (selectedProject !== id && !activeChat) composerState().text = chatText.value;
  selectedProject = id;
  try { sessionStorage.setItem("board-project-" + RAY, id); } catch {}
  syncProjectChat();
}
function syncRepoFields() {
  const kind = deliveryForm.elements.repoKind.value;
  for (const field of deliveryForm.querySelectorAll("[data-repo-field]")) {
    field.hidden = field.dataset.repoField !== kind;
    field.querySelector("input").required = !field.hidden;
  }
}
deliveryForm.elements.repoKind.onchange = syncRepoFields;
function showDeliveryForm() {
  deliveryForm.reset();
  syncRepoFields();
  deliveryDraft = crypto.randomUUID();
  deliveryForm.querySelector("output").textContent = "";
  deliveryDialog.showModal();
}
deliveryForm.querySelector("[data-cancel]").onclick = () => deliveryDialog.close();
deliveryDialog.addEventListener("cancel", e => {
  if (deliveryForm.querySelector("[type=submit]").disabled) e.preventDefault();
});
async function projectAction(url, data) {
  const response = await withPageToken(url, JSON.stringify(data), AbortSignal.timeout(45000));
  const result = await response.json();
  if (!response.ok) throw Error(result.error || "Could not save the project.");
  return result;
}
deliveryForm.onsubmit = async e => {
  e.preventDefault();
  const form = new FormData(deliveryForm);
  const controls = [...deliveryForm.elements];
  controls.forEach(control => control.disabled = true);
  const output = deliveryForm.querySelector("output");
  output.textContent = "";
  try {
    const kind = form.get("repoKind") || "new";
    const repository = kind === "folder" ? { kind, path:form.get("repoPath") } : kind === "github" ? { kind, url:form.get("repoUrl") } : { kind:"new" };
    const fields = { title:form.get("title"), expectations:form.get("expectations"), purpose:form.get("purpose"), repository };
    const project = await projectAction(deliveryUrl, { id:deliveryDraft, ...fields });
    await loadDeliveryBoard();
    if (!deliveryData?.projects.some(item => item.id === project.id)) await loadDeliveryBoard();
    selectBoardProject(project.id);
    deliveryDialog.close();
    renderDeliveryBoard();
    void loadParallelChats();
    rpm.querySelector(".task-add textarea")?.focus();
  } catch (error) { output.textContent = error.message; }
  finally { controls.forEach(control => control.disabled = false); }
};
function artifactHtml(project, artifact) {
  const title = esc(artifact.title);
  if (artifact.kind === "note" || artifact.kind === "file" && /\\.(png|jpe?g|gif|webp|md|txt|csv)$/i.test(artifact.filename)) {
    return '<li><button type="button" data-open-artifact="' + esc(artifact.id) + '">' + title + '</button></li>';
  }
  const href = artifact.kind === "link" ? artifact.url : deliveryUrl + "/" + project.id + "/artifacts/" + artifact.id;
  return '<li><a href="' + esc(href) + '"' + (artifact.kind === "link" ? ' target="_blank" rel="noopener noreferrer"' : " download") + '>' + title + '</a></li>';
}
function previewOptions(project) {
  const url = deliveryUrl + "/" + project.id;
  const repository = (project.previews || []).map(file => ({
    key:"repo:" + file.name, title:file.name, name:file.name,
    href:url + "/preview/" + file.name.split("/").map(encodeURIComponent).join("/") + "?v=" + file.version,
  }));
  const sources = new Set();
  const artifacts = [...project.artifacts].reverse()
    .filter(item => item.kind === "file" && /\\.(html|md|txt|png|jpe?g|gif|webp)$/i.test(item.filename))
    .map(item => {
      const current = repository.find(file => file.name === item.source);
      const href = current?.href || url + "/artifacts/" + item.id;
      const repeat = sources.has(item.source);
      sources.add(item.source);
      return { key:"file:" + item.id, title:item.title, name:item.source, href, repeat };
    });
  // A project's outcome is the thing itself: its named live address (a local one follows the host the board is opened
  // on), else the service the board runs for it.
  const named = project.previewUrl && new URL(project.previewUrl);
  if (named && ["127.0.0.1", "localhost"].includes(named.hostname)) named.hostname = location.hostname;
  const live = named ? [{ key:"live", title:named.host, name:"index.html", href:named.href, named:true }]
    : project.previewPort ? [{ key:"live", title:"Live site", name:"index.html",
      href:"http://" + location.hostname + ":" + project.previewPort + "/", microphone:project.previewMicrophone }] : [];
  const outcome = repository.filter(file => file.key === OUTCOME_KEY).map(file => ({ ...file, title:"Outcome" }));
  return [...outcome, ...live, ...artifacts, ...repository.filter(file => file.key !== OUTCOME_KEY && !sources.has(file.name))];
}
// The outcome shows the project's own outcome page first (.apetown/index.html), else its live site, else its files.
// A tab the owner pressed (Site or the other one) is remembered per project.
const previewFiles = new Set(), previewSite = new Set();
const OUTCOME_KEY = "repo:.apetown/index.html";
function projectPreview(project) {
  const options = previewOptions(project);
  const files = options.filter(preview => preview.key !== "live");
  if (previewSite.has(project.id)) return options.find(preview => preview.key === "live") || options[0];
  if (previewFiles.has(project.id)) return files.find(preview => preview.key === project.previewKey) || files.find(preview => preview.key === OUTCOME_KEY) || files[0] || options[0];
  return options.find(preview => preview.key === project.previewKey) || options[0];
}
function previewTabs(project, preview) {
  const options = project ? previewOptions(project) : [];
  if (!options.some(item => item.key === "live") || !options.some(item => item.key !== "live")) return "";
  const tab = (key, label) => '<button type="button" class="preview-tab" data-preview-tab="' + key + '" aria-pressed="' +
    ((key === "live") === (preview.key === "live")) + '">' + label + '</button>';
  return '<span class="preview-tabs">' + tab("live", "Site") + tab("files", options.some(item => item.key === OUTCOME_KEY) ? "Outcome" : "Files") + '</span>';
}
function previewHtml(preview, project) {
  if (!preview) return '<section class="delivery-preview" data-preview-key=""></section>';
  const label = esc(preview.title), href = esc(preview.href || "");
  const website = /\\.html$/i.test(preview.name), image = /\\.(png|jpe?g|gif|webp)$/i.test(preview.name);
  const microphone = preview.key === "live" && preview.microphone && new URL(preview.href).origin !== location.origin;
  return '<section class="delivery-preview" data-preview-key="' + esc(preview.href || preview.key) + (microphone ? ' microphone' : '') + '">' +
    '<div class="delivery-artifact-caption">' + previewTabs(project, preview) + '<span>' + (preview.key === "live" ? label : preview.key === OUTCOME_KEY ? "Outcome" : esc(preview.name)) + '</span>' +
    (website ? '<a href="' + href + '" target="_blank" rel="noopener noreferrer">Open site ↗</a>' :
      image ? '<a href="' + href + '" target="_blank" rel="noopener noreferrer">Open image ↗</a>' :
      '') + '</div>' +
    (website ? '<div class="delivery-site"><iframe title="' + label + '" src="' + href + '" sandbox="allow-scripts allow-forms' +
      // An address the owner named runs as itself (its own origin, its own data requests).
      (microphone ? ' allow-same-origin" allow="microphone"' : preview.named ? ' allow-same-origin allow-popups"' : '"') + '></iframe></div>' :
      image ? '<img alt="' + label + '" src="' + href + '">' :
      '<div class="preview-document board-document" data-document-preview data-document-src="' + href + '" tabindex="0" aria-label="' + label + '">Loading preview…</div>') + '</section>';
}
async function renderProjectMarkdown(element, text, from) {
  try {
    const { default: MarkdownIt } = await import("/board/vendor/markdown-it.js");
    const md = new MarkdownIt({ html:false, linkify:true });
    // Raw HTML stays off; a line that is only an HTML tag (a README's centred logo) is dropped instead of shown as text.
    element.innerHTML = md.render(text.replace(/^[ \\t]*<\\/?[a-z][^>]*>[ \\t]*$/gim, ""));
    // Embeds show their source's live text; from names the document they are relative to.
    if (from) await renderEmbeds(element, from, RAY, md);
  } catch { element.textContent = text; }
}
async function loadPreviewDocument(preview = rpm.querySelector("[data-document-preview]")) {
  if (!preview || !preview.dataset.documentSrc || preview.dataset.loaded) return;
  preview.dataset.loaded = "1";
  try {
    const response = await fetch(preview.dataset.documentSrc);
    if (!response.ok) throw Error("The document preview is unavailable.");
    await renderProjectMarkdown(preview, await response.text());
  } catch (error) { preview.textContent = error.message; }
}
function taskHtml(task) {
  const output = task.verdict?.output?.trim().split(String.fromCharCode(10)).find(line => line.trim());
  const writing = task.checking || writingChecks.has(task.id);
  const info = writing ? (task.verdict ? "Running validation…" : "Writing check…") :
    task.error || (output ? output.replace(/^(PASS|FAIL):\\s*/i, "") : task.queue?.note || "Waiting for a check");
  const active = Object.values(task.reactions || {}).filter(state => state === "Working").length;
  // Unchecked: one quiet button writes the check now, out of order (Retry after a failed draft).
  const action = P?.editEnabled && !task.verdict && !writing ? '<button type="button" class="quiet" data-write-check="' + esc(task.id) +
    '" data-task-project="' + esc(task.project) + '">' + (task.error ? "Retry" : "Write check") + '</button>' : "";
  return '<div role="button" tabindex="0" class="board-task-card" data-task-id="' + esc(task.id) + '" data-task-project="' + esc(task.project) + '">' +
    '<span class="task-card-title">' + esc(task.text) + '</span>' + (info ? '<small' + (task.error && !writing ? ' class="bad"' : '') + '>' + esc(info) + '</small>' : '') +
    (active ? '<small>' + active + (active === 1 ? " agent working" : " agents working") + '</small>' : '') + action + '</div>';
}
const writingChecks = new Set();
async function writeCheck(button) {
  const { writeCheck: taskId, writeCard, taskProject } = button.dataset;
  const project = deliveryData?.projects.find(item => item.id === taskProject);
  const card = writeCard !== undefined && P?.results?.find(result => result.id === taskProject)?.cards?.find(item => String(item.index) === writeCard);
  button.disabled = true;
  button.textContent = "Writing check…";
  try {
    const task = taskId ? await projectAction(deliveryUrl + "/" + taskProject + "/tasks/" + taskId, { prepare:true })
      : await projectAction(deliveryUrl + "/" + taskProject + "/tasks", { id:crypto.randomUUID(), text:card.text, prepare:true });
    writingChecks.add(task.id);
    setTimeout(() => writingChecks.delete(task.id), 6000);
    if (project) project.tasks = [...(project.tasks || []).filter(item => item.id !== task.id), { ...task, checking:true }];
    renderDeliveryBoard();
    void loadDeliveryBoard();
  } catch (error) {
    button.disabled = false;
    button.textContent = "Retry";
    const note = button.closest(".board-task-card")?.querySelector("small");
    if (note) { note.textContent = error.message; note.classList.add("bad"); }
  }
}
function openBoardServices() {
  const session = { allServices:true };
  beginPanel(session);
  panel.classList.add("wide");
  pbody.innerHTML = '<div class="pcard"><h2>Services</h2><div data-all-services>Loading…</div></div>';
  showPanel();
  const list = pbody.querySelector("[data-all-services]");
  void fetch("/api/board/shared/services", { cache:"no-store", signal:AbortSignal.timeout(8000) }).then(async response => {
    const data = await response.json();
    if (!response.ok) throw Error(data.error || "Services unavailable.");
    if (panelCard !== session) return;
    // Services the board runs, plus others while they run; stopped leftovers are left out, and so is an empty project.
    data.projects = data.projects.map(group => ({ ...group, services:group.services.filter(item => item.managed || item.status !== "stopped") }))
      .filter(group => group.services.length);
    list.innerHTML = data.projects.map(group => '<section class="board-service-group"><h3>' + esc(group.ray) + '</h3>' +
      serviceRows({ projects:[group] }) + '</section>').join("") || '<p class="mute">No services.</p>';
    list.onclick = e => {
      const row = e.target.closest("[data-svc]");
      if (!row) return;
      const scope = data.projects.find(group => group.ray === row.dataset.ray);
      const service = scope?.services.find(item => item.name === row.dataset.svc);
      if (service) openService(scope.ray, service.name, service);
    };
  }).catch(error => { if (panelCard === session) list.textContent = error.message; });
}
async function attachBoardAgent(project, button, output) {
  if (!project) return;
  button.disabled = true;
  const label = button.textContent;
  try {
    await projectAction(deliveryUrl + "/" + project.id + "/enable", { attach:true });
    await Promise.all([loadDeliveryBoard(), loadParallelChats()]);
  } catch (error) {
    if (output) output.textContent = error.message;
    else button.textContent = error.message;
  } finally {
    button.disabled = false;
    if (output) button.textContent = label;
  }
}
function projectTasksHtml(project) {
  const tasks = project.tasks || [];
  const old = project.legacy ? P?.results?.find(result => result.id === project.id)?.cards || [] : [];
  // A plan card whose check was written is shown as its task, not twice.
  const written = new Set(tasks.map(task => task.text));
  const historical = (card, inbox) => '<div role="button" tabindex="0" class="board-task-card" data-legacy-task="' + esc(card.index) + '" data-task-project="' + esc(project.id) + '">' +
    '<span class="task-card-title">' + esc(card.text) + '</span>' + (inbox && P?.editEnabled ? '<button type="button" class="quiet" data-write-card="' +
    esc(card.index) + '" data-task-project="' + esc(project.id) + '">Write check</button>' : "") + '</div>';
  const inbox = tasks.filter(task => !task.verdict).map(taskHtml)
    .concat(old.filter(card => (card.mark !== "x" || !(card.proofs || []).length) && !written.has(card.text)).map(card => historical(card, true)));
  const failing = tasks.filter(task => task.verdict?.exit === 1).map(taskHtml);
  const passing = tasks.filter(task => task.verdict?.exit === 0).map(taskHtml).concat(old.filter(card => card.mark === "x" && (card.proofs || []).length && !written.has(card.text)).map(card => historical(card, false)));
  const heading = (title, count) => '<div class="task-heading"><h3>' + title + '</h3><span class="task-count">' + (count || "") + '</span></div>';
  // An empty lane is left out (no "None" sections).
  const lane = (title, list) => list.length ? '<section class="task-lane ' + title.toLowerCase() + '">' + heading(title, list.length) +
    '<div class="task-items">' + list.join("") + '</div></section>' : "";
  const error = taskErrors.get(project.id);
  return '<section class="task-inbox" aria-label="Requirements">' + heading("Inbox", inbox.length) +
    (P?.editEnabled ? '<form class="task-add" data-add-task="' + esc(project.id) +
      '"><textarea rows="1" name="text" maxlength="4000" required aria-label="New requirement" placeholder="Describe a requirement…">' +
      esc(taskDrafts.get(project.id)?.text || "") + '</textarea><button type="submit">Add</button></form>' : "") +
    '<p class="delivery-error task-add-error" role="alert">' + esc(error || "") + '</p>' +
    '<div class="task-items">' + inbox.join("") + '</div></section><div class="task-lanes">' + turnFailuresHtml(project) +
    lane("Failing", failing) + lane("Passing", passing) + '</div>';
}
// The board runs every check after each turn and starts no turn itself (owner 6 Dec): what failed is shown here.
function turnFailuresHtml(project) {
  const last = project.lastChecks, failed = (last?.results || []).filter(result => !result.pass);
  if (!failed.length) return "";
  return '<section class="task-lane failing turn-failures" aria-label="Checks after the last turn"><div class="task-heading"><h3>' +
    failed.length + ' of ' + last.results.length + ' checks failed after the last turn</h3><span class="task-count">' + esc(plainTime(last.at)) +
    '</span></div><div class="task-items">' + failed.map(result => '<div class="board-task-card"><span class="task-card-title">' +
    esc(result.name.replace(/^(Card|Result): /, "")) + '</span><small class="bad">' + esc(result.line || "No output") + '</small></div>').join("") + '</div></section>';
}
function renderProjectNav(projects, project) {
  const info = P ? briefField("Vision", "vision", P.vision) + briefField("Purpose", "purpose", P.purpose) : "";
  if (!workspaceBrief.querySelector(".inline-input") && workspaceBrief.rendered !== info) {
    workspaceBrief.innerHTML = info;
    workspaceBrief.rendered = info;
  }
  workspaceIntro.hidden = !info;
  if (P?.name) document.getElementById("pick-name").textContent = P.name;
  const navigation = projects.length ? '<nav class="delivery-project-nav" aria-label="Projects">' + projects.map(item =>
    '<button type="button" title="' + esc(item.title) + '" data-board-project="' + esc(item.id) + '" aria-pressed="' + (item.id === project?.id) +
    '">' + esc(item.title) + '</button>').join("") + '</nav><select class="delivery-project-select" aria-label="Project" id="delivery-project-select">' +
    projects.map(item => '<option value="' + esc(item.id) + '"' + (item.id === project?.id ? " selected" : "") + '>' + esc(item.title) + '</option>').join("") + '</select>' : "";
  const html = navigation + '<div class="delivery-nav-actions">' +
    (P?.editEnabled ? '<button type="button" data-new-delivery aria-label="New project" title="New project">+</button>' : "") + '</div>';
  if (deliveryTabs.rendered !== html) {
    const scroll = deliveryTabs.querySelector("nav")?.scrollLeft;
    deliveryTabs.innerHTML = html;
    deliveryTabs.rendered = html;
    if (scroll && navigation) deliveryTabs.querySelector("nav").scrollLeft = scroll;
  }
  deliveryNav.hidden = !P;
}
function renderDeliveryBoard() {
  const data = deliveryData;
  const projects = data?.projects || [];
  const project = projects.find(item => item.id === selectedProject) || projects[0];
  renderProjectNav(projects, project);
  renderProjectDetails();
  const active = document.activeElement;
  const editing = rpm.contains(active) && active.matches(".task-add textarea");
  const signature = JSON.stringify([data, project?.id, deliveryError, [...taskErrors], P?.editEnabled, P?.results, [...previewFiles], [...previewSite]]);
  if (signature === deliverySignature) return;
  deliverySignature = signature;

  const preview = project && projectPreview(project);
  const context = project ? '<div class="project-context">' +
    briefField("Objective", "expectations", project.expectations.join(String.fromCharCode(10))) +
    briefField("Purpose", "purpose", project.purpose) + '</div>' : "";
  const selected = project ? '<article class="delivery-project" id="delivery-' + esc(project.id) + '">' +
    '<div class="delivery-heading"><h1>' + inlineBrief("Edit project name", "title", project.title) + '</h1></div>' + context +
    '<div class="project-work">' + previewHtml(preview, project) + projectTasksHtml(project) + '</div></article>' :
    data ? '<p class="delivery-empty">Create a project to add its first requirement.</p>' : "";
  const html = '<section class="delivery-board"><p class="delivery-error" role="alert">' + esc(deliveryError) + '</p>' + selected + '</section>';
  if (project && rpm.querySelector(".delivery-project")?.id === "delivery-" + project.id) {
    const template = document.createElement("template");
    template.innerHTML = html;
    const update = selector => {
      const current = rpm.querySelector(selector), next = template.content.querySelector(selector);
      if (current && next && !current.querySelector(".inline-input") && current.outerHTML !== next.outerHTML) current.replaceWith(next);
    };
    for (const selector of [".delivery-heading",".project-context",".delivery-board > .delivery-error",".task-lanes"]) update(selector);
    if (editing && P?.editEnabled) {
      for (const selector of [".task-inbox .task-count",".task-add-error",".task-inbox .task-items"]) update(selector);
    } else update(".task-inbox");
    if (rpm.querySelector(".delivery-preview").dataset.previewKey !== template.content.querySelector(".delivery-preview").dataset.previewKey) update(".delivery-preview");
  } else rpm.innerHTML = html;
  void loadPreviewDocument();
}
function loadDeliveryBoard() {
  if (TASK_BOARD) return Promise.resolve();
  deliveryLoading ??= fetchDeliveryBoard().finally(() => { deliveryLoading = null; });
  return deliveryLoading;
}
async function fetchDeliveryBoard() {
  try {
    const response = await pollJson(deliveryUrl);
    if (!response.ok) throw Error("Could not load projects.");
    deliveryData = response.data;
    deliveryError = "";
    if (!deliveryData.projects.some(project => project.id === selectedProject)) selectBoardProject(deliveryData.projects[0]?.id || "");
    else syncProjectChat();
    refreshBoardTaskPanel();
  } catch (error) { deliveryError = error.message; }
  finally { renderDeliveryBoard(); void loadProjectDetail(); if (VIEW === "decisions") renderLibrary(); }
}
rpm.addEventListener("input", e => {
  const form = e.target.closest("form[data-add-task]");
  if (form) taskDrafts.set(form.dataset.addTask, { text: e.target.value });
});
rpm.addEventListener("focusout", e => {
  if (e.target.matches(".task-add textarea")) deliverySignature = "";
});
rpm.addEventListener("keydown", e => {
  // Task cards are role=button blocks (they hold their own Write check button): Enter and Space open them.
  if (e.target.matches?.(".board-task-card") && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.target.click(); return; }
  if (!e.target.matches(".task-add textarea") || e.key !== "Enter" || e.shiftKey || e.isComposing) return;
  e.preventDefault();
  e.target.form.requestSubmit();
});
function changeDeliveryProject(id) {
  selectBoardProject(id);
  if (VIEW !== "project") showView("project", true);
  renderDeliveryBoard();
  rpm.parentElement.scrollTop = 0;
  void loadProjectDetail(true);
}
deliveryNav.onchange = e => {
  if (e.target.id !== "delivery-project-select") return;
  changeDeliveryProject(e.target.value);
  deliveryNav.querySelector("#delivery-project-select")?.focus();
};
deliveryNav.onclick = e => {
  const button = e.target.closest("button");
  if (!button) return;
  if (button.hasAttribute("data-new-delivery")) showDeliveryForm();
  else if (button.dataset.boardProject) {
    changeDeliveryProject(button.dataset.boardProject);
    deliveryNav.querySelector("[data-board-project][aria-pressed=true]")?.focus();
  }
};
// Services are workspace-wide: they live in the workspace menu, not beside the project tabs (owner 6 Dec).
pickMenu.addEventListener("click", e => {
  if (e.target.closest("[data-workspace-services]") && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
    e.preventDefault();
    pickMenu.hidden = true;
    pickBtn.setAttribute("aria-expanded", "false");
    openBoardServices();
    return;
  }
  if (!e.target.closest("[data-app-settings]") || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  pickMenu.hidden = true;
  pickBtn.setAttribute("aria-expanded", "false");
  appSettingsDialog.append(settings);
  settings.hidden = false;
  appSettingsDialog.showModal();
  loadSettings();
});
appSettingsDialog.querySelector("[data-close]").onclick = () => appSettingsDialog.close();
appSettingsDialog.onclose = () => {
  settings.hidden = VIEW !== "settings";
  rpm.parentElement.append(settings);
};
function briefField(label, field, value) {
  if (!value && !P?.editEnabled) return "";
  return '<div class="brief-field"><span class="brief-field-label">' + label + '</span>' +
    inlineBrief("Edit " + label.toLowerCase(), field, value, value || "Add " + label.toLowerCase()) + '</div>';
}
function inlineBrief(label, field, value, caption = value, editable = P?.editEnabled) {
  if (!editable) return esc(value);
  return '<span class="inline-brief"><button type="button" data-brief-field="' + field + '" data-value="' + esc(value) +
    '" class="inline-value" aria-label="' + esc(label) + '"' + (value ? "" : " data-empty") + '>' + esc(caption) +
    '</button><output class="bad" role="status"></output></span>';
}
function editInlineBrief(event) {
  const button = event.target.closest("[data-brief-field]");
  if (!button || TASK_BOARD) return;
  const field = button.dataset.briefField;
  const parent = button.closest(".inline-brief");
  const workspace = workspaceBrief.contains(button) || pickMenu.contains(button);
  const project = workspace ? null : deliveryData?.projects.find(item => item.id === selectedProject);
  if (!workspace && !project) return;
  const original = button.dataset.value;
  const input = document.createElement(field === "title" ? "input" : "textarea");
  input.className = "inline-input";
  input.setAttribute("aria-label", button.getAttribute("aria-label"));
  input.maxLength = field === "title" ? 160 : field === "expectations" && !project.legacy ? 8000 : 4000;
  if (field !== "title") input.rows = Math.min(6, Math.max(2, original.split(String.fromCharCode(10)).length));
  input.value = original;
  button.replaceWith(input);
  input.focus();
  input.setSelectionRange(original.length, original.length);
  let cancelled = false;
  input.onkeydown = e => {
    if (e.isComposing) return;
    if (e.key === "Escape") { e.preventDefault(); cancelled = true; input.blur(); }
    if (e.key === "Enter" && (field === "title" || !e.shiftKey)) { e.preventDefault(); input.blur(); }
  };
  input.onblur = async () => {
    const value = input.value.trim();
    const output = parent.querySelector("output");
    if (!cancelled && value !== original) {
      input.disabled = true;
      output.textContent = "";
      try {
        if (workspace && field === "title") {
          // The workspace's display name lives in its own settings; the folder name stays (owner 6 Dec).
          await post("/api/rays/" + encodeURIComponent(RAY) + "/settings", { displayName:value });
          P.name = value || RAY;
          void tabs();
        } else if (workspace) {
          await post(API + "/edit", { op:"workspace-brief", [field]:value });
          P[field === "title" ? "name" : field] = value;
          if (field === "title") void tabs();
        } else if (project.legacy) {
          await post(API + "/edit", { op:"project-brief", id:project.id, [field]:value });
          const current = deliveryData?.projects.find(item => item.id === project.id);
          if (current) current[field] = field === "expectations" ? [value].filter(Boolean) : value;
        } else {
          const saved = await projectAction(deliveryUrl + "/" + project.id + "/edit", { [field]:value });
          const current = deliveryData?.projects.find(item => item.id === project.id);
          if (current) Object.assign(current, saved);
        }
      } catch (error) {
        output.textContent = error.message;
        input.disabled = false;
        input.focus();
        return;
      }
    }
    input.replaceWith(button);
    deliverySignature = "";
    renderDeliveryBoard();
  };
}
workspaceBrief.addEventListener("click", editInlineBrief);
pickMenu.addEventListener("click", editInlineBrief);
rpm.addEventListener("click", editInlineBrief);
rpm.addEventListener("submit", async e => {
  const form = e.target.closest("form[data-add-task]");
  if (!form || TASK_BOARD) return;
  e.preventDefault();
  const text = form.elements.text.value.trim(), project = form.dataset.addTask;
  if (!text || form.dataset.saving) return;
  form.dataset.saving = "1";
  const id = taskDrafts.get(project)?.id || crypto.randomUUID();
  taskDrafts.set(project, { id, text });
  const submit = form.querySelector("button");
  submit.disabled = true;
  try {
    const task = await projectAction(deliveryUrl + "/" + project + "/tasks", { id, text });
    const row = deliveryData?.projects.find(p => p.id === project);
    if (row && !row.tasks.some(t => t.id === task.id)) row.tasks.push(task);
    if (taskDrafts.get(project)?.id === id) {
      form.elements.text.value = "";
      taskDrafts.delete(project);
    }
    taskErrors.delete(project);
  } catch (error) { taskErrors.set(project, error.message); }
  finally {
    delete form.dataset.saving;
    const refocus = form.elements.text === document.activeElement && !taskDrafts.get(project)?.text;
    if (taskErrors.has(project) || refocus) form.elements.text.blur();
    submit.disabled = false;
    renderDeliveryBoard();
    if (refocus) rpm.querySelector(".task-add textarea")?.focus();
  }
});
function refreshBoardTaskPanel() {
  if (!panelCard?.boardTask || panelCard.checking || panelCard.editing) return;
  const task = deliveryData?.projects.find(project => project.id === panelCard.project)?.tasks.find(item => item.id === panelCard.boardTask);
  if (task && JSON.stringify(task) !== panelCard.signature) inspectBoardTask(task, true);
}
function boardTaskReactions(task, watchers, primary) {
  const failure = task.failures.at(-1);
  if (!failure) return "";
  const heading = '<h3>Agent activity</h3>';
  const eligible = watchers.filter(agent => agent.createdAt <= failure.at || task.verdict?.exit === 1 && agent.id === primary);
  if (!eligible.length) {
    return heading + '<div class="task-reactions"><p>No agents were watching when this check failed.</p></div>';
  }
  return heading + '<div class="task-reactions">' + eligible.map(agent => {
    const state = task.reactions?.[agent.id];
    return '<button type="button" data-open-board-agent="' + esc(agent.id) + '"' +
      (state ? ' data-board-agent-turn="' + esc(failure.id) + '"' : '') + '><span>' + esc(agent.title) +
      '</span><small>' + (state || (agent.paused ? "Paused" : "Waiting to receive task")) + '</small></button>';
  }).join("") + '</div>';
}
function inspectBoardTask(task, reopen = false) {
  if (!reopen) beginPanel({ boardTask: task.id, project: task.project });
  const session = panelCard;
  session.signature = JSON.stringify(task);
  const verdict = task.verdict;
  const project = deliveryData?.projects.find(item => item.id === task.project);
  const agent = verdict?.agent && parallelChats.find(chat => chat.id === verdict.agent);
  const status = verdict ? (verdict.exit === 0 ? "Passing" : "Failing") : task.checking ? "Preparing validation" : task.error ? "Check needs attention" : "Inbox";
  const result = '<div class="task-result"><strong class="' + status.toLowerCase() + '">' + status + '</strong>' +
    (verdict ? '<span>' + esc(agent?.title ? agent.title + "’s checkout" : verdict.agent ? "Agent checkout" : "Workspace checkout") +
      '</span><time datetime="' + esc(verdict.at) + '">' + esc(plainTime(verdict.at)) + '</time>' : "") + '</div>';
  const rerun = P?.editEnabled && (verdict || task.error) ? '<button type="button" data-rerun-board-task' +
    (task.checking ? " disabled" : "") + '>' + (task.checking ? "Checking…" : verdict ? "Run validation" : "Retry validation") + '</button>' : "";
  const revise = P?.editEnabled && !verdict && task.error && !task.checking ? '<button type="button" data-edit-board-task>Edit task</button>' : "";
  const commit = verdict?.agent && verdict.commit ? '<a data-verification-commit href="/board/diff?' +
    esc(new URLSearchParams({ ray: RAY, hash: verdict.commit, ...(project?.repository ? { project: task.project } : {}) }).toString()) + '">Review commit <code>' +
    esc(verdict.commit.slice(0, 8)) + '</code></a>' : "";
  const requirement = task.requirementCommit ? '<a data-verification-commit href="/board/diff?' +
    esc(new URLSearchParams({ ray:RAY, project:task.project, hash:task.requirementCommit }).toString()) + '">Requirement commit</a>' : "";
  replaceScrollContent(pbody, '<div class="pcard task-detail">' +
    (project ? '<p class="mute">' + esc(project.title) + '</p>' : "") + '<h2>' + esc(task.text) + '</h2>' +
    result + (rerun || commit || revise || requirement ? '<div class="task-detail-actions">' + revise + rerun + commit + requirement + '</div>' : "") +
    '<output class="delivery-error" role="status">' + esc(task.error || "") + '</output>' +
    (verdict ? '<h3>Check output</h3><pre class="scroll-pane" data-scroll-key="task-output">' + esc(verdict.output) + '</pre>' :
      task.error || task.checking ? '' : '<p class="mute">' + esc(task.queue?.note || "Waiting for a check") + '</p>') +
    boardTaskReactions(task, project?.watchers || [], project?.agent?.id) +
    (task.reason ? '<p>' + esc(task.reason) + '</p>' : "") +
    (task.script || P?.editEnabled ? '<div class="task-heading"><h3>Check script</h3>' + (P?.editEnabled && !task.checking ? '<span class="task-detail-actions">' +
      (task.script ? '<button type="button" class="quiet" data-edit-check>Edit</button>' : '') +
      '<button type="button" class="quiet" data-regenerate-check>' + (task.script ? "Regenerate" : "Write check") + '</button></span>' : '') + '</div>' +
      (task.script ? '<pre class="scroll-pane" data-scroll-key="task-script">' + esc(task.script) + '</pre>' : "") : "") + '</div>');
  pbody.querySelector("[data-edit-check]")?.addEventListener("click", () => {
    session.editing = true;
    const pre = pbody.querySelector('[data-scroll-key="task-script"]');
    const form = document.createElement("form");
    form.className = "task-edit";
    form.innerHTML = '<textarea name="script" rows="16" maxlength="24000" required aria-label="Check script" spellcheck="false" class="check-editor"></textarea>' +
      '<div class="task-detail-actions"><button type="submit">Save and run</button><button type="button" class="quiet" data-cancel>Cancel</button></div>';
    pre.replaceWith(form);
    pbody.querySelector("[data-edit-check]").parentElement.hidden = true;
    form.elements.script.value = task.script;
    form.elements.script.focus();
    form.querySelector("[data-cancel]").onclick = () => { session.editing = false; inspectBoardTask(task, true); };
    form.onsubmit = async e => {
      e.preventDefault();
      const script = form.elements.script.value;
      for (const control of form.elements) control.disabled = true;
      form.querySelector("[type=submit]").textContent = "Running…";
      try {
        const next = await projectAction(deliveryUrl + "/" + task.project + "/tasks/" + task.id, { script });
        session.editing = false;
        if (panelCard === session) inspectBoardTask(next, true);
        void loadDeliveryBoard();
      } catch (error) {
        if (panelCard === session) pbody.querySelector("output").textContent = error.message;
        for (const control of form.elements) control.disabled = false;
        form.querySelector("[type=submit]").textContent = "Save and run";
      }
    };
  });
  pbody.querySelector("[data-regenerate-check]")?.addEventListener("click", async e => {
    const button = e.currentTarget;
    button.disabled = true;
    button.textContent = "Writing check…";
    try {
      const next = await projectAction(deliveryUrl + "/" + task.project + "/tasks/" + task.id, { regenerate:true });
      writingChecks.add(task.id);
      setTimeout(() => writingChecks.delete(task.id), 6000);
      if (panelCard === session) inspectBoardTask(next, true);
      void loadDeliveryBoard();
    } catch (error) {
      button.disabled = false;
      button.textContent = "Regenerate";
      if (panelCard === session) pbody.querySelector("output").textContent = error.message;
    }
  });
  if (!reopen) showPanel();
  for (const link of pbody.querySelectorAll("[data-verification-commit]")) link.addEventListener("click", e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    openCommitDiff(e.currentTarget);
  });
  pbody.querySelector("[data-edit-board-task]")?.addEventListener("click", () => {
    session.editing = true;
    const actions = pbody.querySelector(".task-detail-actions");
    const form = document.createElement("form");
    form.className = "task-edit";
    form.innerHTML = '<label for="board-task-edit">Task description</label><textarea id="board-task-edit" name="text" rows="4" maxlength="4000" required></textarea>' +
      '<div class="task-detail-actions"><button type="submit">Save and prepare check</button><button type="button" data-cancel>Cancel</button></div>';
    actions.replaceWith(form);
    form.elements.text.value = task.text;
    form.elements.text.focus();
    form.querySelector("[data-cancel]").onclick = () => { session.editing = false; inspectBoardTask(task, true); };
    form.onsubmit = async e => {
      e.preventDefault();
      const text = form.elements.text.value;
      for (const control of form.elements) control.disabled = true;
      try {
        const next = await projectAction(deliveryUrl + "/" + task.project + "/tasks/" + task.id, { text });
        session.editing = false;
        if (panelCard === session) inspectBoardTask(next, true);
        void loadDeliveryBoard();
      } catch (error) {
        if (panelCard === session) pbody.querySelector("output").textContent = error.message;
        for (const control of form.elements) control.disabled = false;
      }
    };
  });
  for (const agent of pbody.querySelectorAll("[data-open-board-agent]")) agent.onclick = () => {
    closePanel();
    openBoardAgent(agent.dataset.openBoardAgent, agent.dataset.boardAgentTurn);
  };
  const button = pbody.querySelector("[data-rerun-board-task]");
  if (button) button.onclick = async () => {
    session.checking = true;
    button.disabled = true;
    button.textContent = "Checking…";
    try {
      const next = await projectAction(deliveryUrl + "/" + task.project + "/tasks/" + task.id, task.verdict ? {} : { prepare:true });
      if (panelCard === session) inspectBoardTask(next, true);
      void loadDeliveryBoard();
    } catch (error) {
      button.disabled = false;
      button.textContent = "Retry validation";
      if (panelCard === session) pbody.querySelector("output").textContent = error.message;
    } finally { session.checking = false; }
  };
}
function openWatchedTask(project, id) {
  const task = deliveryData?.projects.find(item => item.id === project)?.tasks.find(item => item.id === id);
  if (!task) return;
  selectBoardProject(project);
  if (VIEW !== "project") showView("project", true);
  setMobilePane("board");
  renderDeliveryBoard();
  inspectBoardTask(task);
}
rpm.addEventListener("click", e => {
  if (TASK_BOARD) return;
  // A document preview opens the document when clicked (no separate Read button); its own links still work.
  const control = e.target.closest("button,.board-task-card") || (!e.target.closest("a") && e.target.closest("[data-document-preview]"));
  if (!control) return;
  if (control.dataset.writeCheck || control.dataset.writeCard !== undefined) { void writeCheck(control); return; }
  const { taskId, taskProject, legacyTask } = control.dataset;
  if (control.dataset.previewTab) {
    const files = control.dataset.previewTab === "files";
    if (files) { previewFiles.add(selectedProject); previewSite.delete(selectedProject); }
    else { previewSite.add(selectedProject); previewFiles.delete(selectedProject); }
    renderDeliveryBoard();
    return;
  }
  if (control.hasAttribute("data-open-delivery-document") || control.hasAttribute("data-document-preview")) {
    const project = deliveryData?.projects.find(item => item.id === selectedProject);
    const preview = project && projectPreview(project);
    if (preview) void openSidebarDocument(preview);
  } else if (legacyTask !== undefined) openCard(taskProject, Number(legacyTask));
  else if (taskId) {
    const task = deliveryData?.projects.find(project => project.id === taskProject)?.tasks.find(item => item.id === taskId);
    if (task) inspectBoardTask(task);
  }
});
`;
