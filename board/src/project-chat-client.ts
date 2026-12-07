/** Workspace chat controls share the planner's composer and tool inspector. */
export const PROJECT_CHAT_CLIENT = `
// 6 Dec idle CPU: a poll sends back the ETag of the answer it holds; 304 means unchanged (no body to send or parse),
// and the held answer is given again with changed: false.
async function pollJson(url, init = {}) {
  const held = (pollJson.held ??= new Map()), last = held.get(url);
  const headers = new Headers(init.headers || {});
  if (last) headers.set("if-none-match", last.tag);
  const response = await fetch(url, { cache: "no-store", ...init, headers });
  if (response.status === 304 && last) return { ok: true, status: 200, data: last.data, changed: false };
  if (response.status === 304) { held.delete(url); return pollJson(url, init); }
  const data = await response.json().catch(() => null), tag = response.headers.get("etag");
  if (response.ok && tag) held.set(url, { tag, data }); else held.delete(url);
  return { ok: response.ok, status: response.status, data, changed: true };
}
const chatListUrl = "/api/rays/" + encodeURIComponent(RAY) + "/chats";
const chatPicker = document.getElementById("workspace-chats");
const agentTabs = document.getElementById("agent-tabs");
const workspaceLayout = document.getElementById("project-layout");
const mobilePanes = document.getElementById("mobile-panes");
const newChatButton = document.getElementById("new-chat");
const newChatDialog = document.getElementById("new-chat-dialog");
const newChatForm = newChatDialog.querySelector("form");
const watchSetup = document.getElementById("watch-setup");
const watchSources = document.getElementById("watch-sources");
const watchRole = document.getElementById("watch-role");
const parallelLog = document.getElementById("parallel-log");
const parallelMeta = document.getElementById("parallel-meta");
const parallelModel = document.getElementById("parallel-model");
const parallelModelLabel = document.getElementById("parallel-model-label");
const contextButton = document.getElementById("parallel-context");
// Owner 7 Dec: Stop ends the running turn: its model call and commands end, the turn is recorded as stopped by the
// owner, and what it changed is merged as at the end of any turn.
const stopTurnButton = Object.assign(document.createElement("button"), { type: "button", id: "stop-turn", className: "chat-usage", textContent: "Stop", hidden: true });
stopTurnButton.onclick = async () => {
  const id = activeChat;
  if (!id || stopTurnButton.dataset.chat) return;
  stopTurnButton.dataset.chat = id;
  stopTurnButton.disabled = true;
  stopTurnButton.textContent = "Stopping…";
  const state = composerState(id);
  try {
    const response = await withPageToken(thisChatUrl(id) + "/stop", "{}", AbortSignal.timeout(6 * 60_000));
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(data.error || "Could not stop this turn.");
    state.status = ""; state.error = false;
  } catch (error) {
    state.status = error.name === "TimeoutError" ? "Still stopping; it ends within a few minutes." : error.message;
    state.error = true;
  } finally {
    delete stopTurnButton.dataset.chat;
    paintComposer();
    void loadParallelChat();
    void loadParallelChats();
  }
};
const resetProjectChat = document.getElementById("reset-project-chat");
const noProjectAgent = document.getElementById("no-project-agent");
const chatTitle = workspaceLayout.querySelector(".chat-title");
const sidebarProjectHeading = document.getElementById("project-sidebar-heading");
const projectConnect = document.getElementById("project-connect");
const agentMenu = document.getElementById("agent-menu");
const agentMenuTrigger = document.getElementById("agent-menu-trigger");
const agentMenuActions = document.getElementById("agent-menu-actions");
const agentStatus = document.getElementById("agent-status");
const composerStates = new Map();
const parallelTools = new Map();
let parallelChats = [], activeChat = "", activeChatData = null, chatSignature = "";
let cardForNewChat = null, chatPickerSignature = "", parallelRequest = 0;
let focusedAgentTurn = "";
let scopedChatProject = "";
let workspaceModels;
let watchChoiceRequest = 0, watchPool = "projects";
const thisChatUrl = id => chatListUrl + "/" + encodeURIComponent(id);
if (TASK_BOARD) {
  workspaceLayout.classList.remove("delivery-layout");
  document.getElementById("workspace-services").hidden = true;
}
else {
  sidebarProjectHeading.append(agentStatus, agentMenuTrigger, agentMenu);
  // Owner 7 Dec: the agent's state and Context (with its size) sit in a small bar right above the message box, and
  // stay when another tab is open.
  const agentBar = document.createElement("div");
  agentBar.id = "agent-bar";
  agentBar.className = "agent-bar";
  const stateEl = document.createElement("small");
  stateEl.id = "sidebar-agent-state";
  stateEl.hidden = true;
  agentBar.append(stateEl, stopTurnButton, contextButton);
  compose.before(agentBar);
  agentMenu.append(resetProjectChat);
  agentMenuTrigger.onclick = () => {
    const anchor = agentMenuTrigger.getBoundingClientRect();
    agentMenu.style.inset = "auto";
    agentMenu.style.top = anchor.bottom + 5 + "px";
    agentMenu.style.right = Math.max(12, innerWidth - anchor.right) + "px";
  };
}
// Phone width: Project or Chat fills the screen; the last one chosen comes back on the next visit.
const MOBILE_PANE_KEY = "apetown-pane:" + RAY;
function setMobilePane(pane) {
  if (TASK_BOARD) return;
  workspaceLayout.classList.toggle("agents-view", pane === "agents");
  for (const button of mobilePanes.querySelectorAll("button")) button.setAttribute("aria-pressed", String(button.dataset.mobilePane === pane));
  try { localStorage.setItem(MOBILE_PANE_KEY, pane); } catch {}
}
mobilePanes.onclick = e => {
  const pane = e.target.closest("[data-mobile-pane]")?.dataset.mobilePane;
  if (pane) setMobilePane(pane);
  if (pane === "agents" && matchMedia("(max-width:900px)").matches) requestAnimationFrame(() => { parallelLog.scrollTop = parallelLog.scrollHeight; });
};
try { if (localStorage.getItem(MOBILE_PANE_KEY) === "agents") setMobilePane("agents"); } catch {}
function renderAgentTabs() {
  if (TASK_BOARD) return;
  const scroll = agentTabs.scrollLeft, focused = agentTabs.contains(document.activeElement) ? document.activeElement.dataset.agentChat : "";
  const scoped = projectChatOptionsForBoard();
  agentTabs.hidden = scoped.length < 2 || scoped.some(chat => chat.projectId === selectedProject);
  agentTabs.innerHTML = scoped.map(chat => '<button type="button" data-agent-chat="' + esc(chat.id) + '" aria-pressed="' + (chat.id === activeChat) +
    '" title="' + esc(chat.title + (chat.busy ? " · Working" : chat.paused ? " · Watching paused" : "")) + '">' +
    (chat.busy ? '<span class="agent-tab-indicator" aria-label="Working">●</span>' : chat.paused ? '<span class="agent-tab-indicator agent-tab-paused" aria-label="Watching paused">Ⅱ</span>' : "") +
    esc(chat.title) + '</button>').join("");
  agentTabs.scrollLeft = scroll;
  [...agentTabs.children].find(button => button.dataset.agentChat === focused)?.focus({ preventScroll:true });
}
function projectChatOptionsForBoard() {
  return parallelChats.filter(chat => selectedProject && (chat.projectId === selectedProject || chat.watchedProjects?.includes(selectedProject)));
}
function syncProjectChat() {
  if (TASK_BOARD) return;
  const project = deliveryData?.projects.find(item => item.id === selectedProject);
  const choices = projectChatOptionsForBoard();
  const primary = choices.find(chat => chat.projectId === selectedProject);
  const changed = scopedChatProject !== selectedProject;
  const retained = !changed && choices.find(chat => chat.id === activeChat);
  const selected = retained || primary || choices[0];
  scopedChatProject = selectedProject;
  chatTitle.textContent = primary && selected !== primary ? selected.title : "Agent";
  noProjectAgent.querySelector("p").textContent = project ? "This workspace needs an AI connection." : "Select a project to start a chat.";
  projectConnect.hidden = !project || !P?.editEnabled;
  if (changed && !activeChat) {
    chatText.value = composerState().text;
    chatText.placeholder = "Message";
    chatText.setAttribute("aria-label", chatText.placeholder);
  }
  if ((selected?.id || "") !== activeChat) selectWorkspaceChat(selected?.id || "");
  else { paintComposer(); renderAgentTabs(); }
}
agentTabs.onclick = e => {
  const id = e.target.closest("[data-agent-chat]")?.dataset.agentChat;
  if (id) openBoardAgent(id);
};
function loadWorkspaceModels() {
  workspaceModels ??= fetch("/api/rays/" + encodeURIComponent(RAY) + "/model", { cache:"no-store", signal:AbortSignal.timeout(7000) })
    .then(async response => {
      if (!response.ok) throw Error("Could not load models.");
      return await response.json();
    }).catch(error => { workspaceModels = undefined; throw error; });
  return workspaceModels;
}
async function populateChatModels(select, model, isCurrent = () => true) {
  const catalog = await loadWorkspaceModels();
  if (!isCurrent()) return;
  // Owner 7 Dec: every model of the connected providers, grouped by provider; the one the chat uses is ticked.
  const models = [...(catalog.models || [])];
  if (model && model !== "default" && !models.some(m => m.id === model)) models.push({ id:model, name:model, provider:/^claude/i.test(model) ? "claude" : "codex" });
  const inherited = catalog.saved !== "default" ? catalog.saved : catalog.defaultModel;
  const title = models.find(m => m.id === inherited)?.name || inherited || "";
  const own = model && model !== "default";
  const label = m => (own && m.id === model ? "✓ " : "") + (m.name || m.id);
  const groups = [["claude", "Claude"], ["codex", "Codex"]].map(([key, name]) => {
    const items = models.filter(m => (m.provider || (/^claude/i.test(m.id) ? "claude" : "codex")) === key);
    if (!items.length) return null;
    const group = document.createElement("optgroup");
    group.label = name;
    group.append(...items.map(m => new Option(label(m), m.id)));
    return group;
  }).filter(Boolean);
  select.replaceChildren(new Option((own ? "" : "✓ ") + "Workspace default" + (title ? " · " + title : ""), "default"), ...groups);
  select.value = model || "default";
}
async function changeChatModel() {
  const id = activeChat, data = activeChatData, state = composerState(id), model = parallelModel.value;
  if (!id || !data || state.modelSaving) return;
  state.modelSaving = true;
  state.error = false;
  state.status = "Saving model…";
  parallelModel.disabled = true;
  paintComposer();
  try {
    const response = await withPageToken(thisChatUrl(id) + "/model", JSON.stringify({ model }), AbortSignal.timeout(15000));
    const body = await response.json();
    if (!response.ok) throw Error(body.error || "Could not save the model.");
    if (activeChat === id && activeChatData) activeChatData.model = body.model;
    state.status = "";
  } catch (error) {
    state.status = error.message;
    state.error = true;
  } finally {
    state.modelSaving = false;
    if (activeChat === id) {
      parallelModel.value = activeChatData?.model || "default";
      parallelModel.disabled = false;
      paintComposer();
    }
  }
}
parallelModel.onchange = changeChatModel;

function composerState(id = activeChat || (!TASK_BOARD && selectedProject ? "project:" + selectedProject : "")) {
  if (!composerStates.has(id)) composerStates.set(id, { text: "", status: "", error: false, sending: false, retry: null });
  return composerStates.get(id);
}
function paintComposer() {
  const state = composerState();
  chatStatus.textContent = state.status || (activeChatData?.busy ? "Working…" : "");
  chatStatus.classList.toggle("err", state.error);
  if (!TASK_BOARD) {
    const ready = !!activeChat || !!selectedProject && !!deliveryData?.connected;
    compose.hidden = !P?.editEnabled || !ready || !!(activeChatData?.paused && !activeChatData.watch);
    noProjectAgent.hidden = ready;
    // Owner 6 Dec: the message box stays at the bottom of an empty chat, and Context is there before the first message.
    parallelLog.hidden = !activeChat && !ready;
    contextButton.hidden = !activeChat && !ready;
    agentMenuTrigger.hidden = !activeChatData;
    const status = activeChatData?.paused ? "Paused" : "";
    agentStatus.textContent = status;
    agentStatus.hidden = !status;
  }
  resetProjectChat.hidden = !(activeChatData?.projectId || activeChatData?.watch) || !P?.editEnabled;
  resetProjectChat.disabled = !!(activeChatData?.busy || state.sending || state.resetting);
  sendBtn.disabled = state.sending || state.resetting || (!TASK_BOARD && !activeChat && !(selectedProject && deliveryData?.connected)) ||
    (!!activeChat && (state.modelSaving || !activeChatData || activeChatData.busy || activeChatData.paused && !activeChatData.watch));
}
async function loadParallelChats() {
  try {
    const response = await pollJson(chatListUrl);
    if (!response.ok) return;
    const data = response.data;
    const activeCards = chats => JSON.stringify(chats.filter(chat => chat.running && chat.card).map(chat => chat.id).sort());
    const before = activeCards(parallelChats);
    parallelChats = (data.chats || []).filter(chat => TASK_BOARD ? !chat.projectId && !chat.watching : !!chat.projectId || chat.watching);
    if (!TASK_BOARD) parallelChats.sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")));
    chatPicker.hidden = !TASK_BOARD || !(data.enabled || parallelChats.length);
    newChatButton.hidden = !TASK_BOARD || !data.enabled || P?.editEnabled === false || !!P?.deliveryWorkflow;
    syncProjectChat();
    const signature = JSON.stringify(parallelChats);
    if (signature === chatPickerSignature) return;
    chatPickerSignature = signature;
    const options = [...(TASK_BOARD ? [new Option("Planner", "")] : []),
      ...parallelChats.map(chat => new Option(chat.title + (chat.busy ? " · Working" : chat.paused ? " · Paused" : ""), chat.id))];
    chatPicker.replaceChildren(...options);
    chatPicker.value = activeChat;
    renderAgentTabs();
    if (before !== activeCards(parallelChats)) refreshBoardActivity();
    if (panelCard?.c && panelCard.id) drawCardChats();
  } catch {}
}
function selectWorkspaceChat(id) {
  if (id && id === activeChat && activeChatData) return;
  composerState().text = chatText.value;
  activeChat = id;
  activeChatData = null;
  drawAgentState(null);
  if (!TASK_BOARD) { agentMenu.hidePopover(); agentMenuActions.replaceChildren(); }
  chatSignature = "";
  parallelRequest++;
  chatPicker.value = id;
  const isParallel = !!id;
  parallelLog.hidden = parallelMeta.hidden = parallelModelLabel.hidden = contextButton.hidden = !isParallel;
  parallelModel.disabled = true;
  parallelModel.removeAttribute("data-chat");
  parallelModel.replaceChildren(new Option("Workspace default", "default"));
  document.querySelector(".chat").classList.toggle("parallel-active", isParallel || !TASK_BOARD);
  chatText.value = composerState().text;
  chatText.placeholder = TASK_BOARD && !isParallel ? "Message the planner" : "Message";
  chatText.setAttribute("aria-label", chatText.placeholder);
  parallelLog.innerHTML = isParallel ? '<p class="mute">Loading chat…</p>' : "";
  parallelMeta.replaceChildren();
  parallelTools.clear();
  try { sessionStorage.setItem("workspace-chat-" + RAY, id); } catch {}
  paintComposer();
  renderAgentTabs();
  if (isParallel) void loadParallelChat();
}
chatPicker.onchange = () => selectWorkspaceChat(chatPicker.value);

function revealAgentTurn() {
  if (!focusedAgentTurn) return;
  const entry = parallelLog.querySelector('[data-agent-turn="' + CSS.escape(focusedAgentTurn) + '"]');
  if (entry) {
    entry.scrollIntoView({ block:"nearest" });
    entry.querySelector("button")?.focus({ preventScroll:true });
  }
  focusedAgentTurn = "";
}
function openBoardAgent(id, turn = "") {
  showProjectDetails("chat");
  focusedAgentTurn = turn;
  if (id === activeChat && activeChatData) revealAgentTurn();
  else selectWorkspaceChat(id);
  syncProjectChat();
}

async function loadParallelChat() {
  const id = activeChat;
  if (!id) return;
  const request = ++parallelRequest;
  try {
    const response = await pollJson(thisChatUrl(id), { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw Error("Could not load this chat.");
    const data = response.data;
    if (request !== parallelRequest) return;
    const completed = activeChatData?.busy && !data.busy;
    activeChatData = data;
    const state = composerState(id);
    if (!state.modelSaving && parallelModel.dataset.chat !== id) {
      parallelModel.dataset.chat = id;
      void populateChatModels(parallelModel, data.model, () => activeChat === id).then(() => {
        if (activeChat === id) {
          parallelModel.value = activeChatData?.model || "default";
          parallelModel.disabled = !!state.modelSaving;
        }
      }).catch(() => {
        if (activeChat === id) {
          parallelModel.removeAttribute("data-chat");
          parallelModel.replaceChildren(new Option(data.model || "Workspace default", data.model || "default"));
        }
      });
    } else if (!state.modelSaving && !parallelModel.disabled) {
      parallelModel.value = data.model || "default";
    }
    paintComposer();
    drawAgentState(data);
    const signature = JSON.stringify([data, data.watch?.projects.map(id => deliveryData?.projects.find(project => project.id === id)?.title)]);
    if (signature !== chatSignature) {
      chatSignature = signature;
      drawParallelChat(data);
    }
    if (completed && !TASK_BOARD) void load();
    revealAgentTurn();
  } catch (error) {
    if (request === parallelRequest && !activeChatData) {
      parallelLog.innerHTML = '<p class="mute" role="status">' + esc(error.message) + '</p>';
    }
  }
}
// The project agent's state belongs to the project, so it sits in the chat header, never on task cards (owner 7 Dec):
// idle, working on turn N, or stopped with the reason; then the last finished turn's time, duration and cost.
const agentStateEl = () => document.getElementById("sidebar-agent-state");
const kTokens = n => n >= 1000 ? Math.round(n / 1000) + "k" : String(n);
function agentClock(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return "";
  const time = d.toLocaleTimeString([], { hour:"2-digit", minute:"2-digit" });
  if (d.toDateString() === new Date().toDateString()) return time;
  const day = d.toLocaleDateString([], { day:"numeric", month:"short", ...(d.getFullYear() === new Date().getFullYear() ? {} : { year:"numeric" }) });
  return d.getFullYear() === new Date().getFullYear() ? day + " " + time : day;
}
// Owner 7 Dec: while a working copy is made, the bar above the message box reads "Preparing working copy · 70%".
const preparingLine = p => "Preparing working copy" + (p && p.percent ? " · " + p.percent + "%" : "");
async function whilePreparing(project, work) {
  let done = false;
  void (async () => {
    while (!done) {
      await new Promise(resolve => setTimeout(resolve, 700));
      try {
        const data = await (await fetch(chatListUrl, { cache:"no-store" })).json();
        const el = agentStateEl(), p = data.preparing?.[project];
        if (!done && el && p && selectedProject === project) { el.hidden = false; el.innerHTML = '<span class="working">' + esc(preparingLine(p)) + '</span>'; }
      } catch {}
    }
  })();
  try { return await work(); } finally { done = true; }
}
function agentStateHtml(data) {
  const turns = data?.turns || [];
  const last = turns.at(-1), finished = [...turns].reverse().find(turn => turn.answer !== undefined || turn.error);
  const reason = text => String(text).split(String.fromCharCode(10))[0].slice(0, 90);
  const state = data.preparing ? '<span class="working">' + esc(preparingLine(data.preparing)) + '</span>'
    : data.busy && last?.stopping ? '<span class="working">Stopping turn ' + esc(data.turnCount || turns.length) + '</span>'
    : data.busy ? '<span class="working">Working on turn ' + esc(data.turnCount || turns.length) + '</span>'
    : data.paused ? '<span class="stopped">Stopped: paused</span>'
    : last?.stopped ? '<span class="stopped" title="' + esc(last.error) + '">Stopped by the ' + esc(last.stopped.by) + '</span>'
    : last?.error ?'<span class="stopped" title="' + esc(last.error) + '">Stopped: ' + esc(reason(last.error)) + '</span>'
    : "Idle";
  const facts = finished ? [agentClock(finished.endedAt || finished.at), Number.isFinite(finished.ms) ? checkDuration(finished.ms) : "",
    [].concat(finished.usd ?? []).length ? "$" + [].concat(finished.usd).map(v => v.toFixed(v < .01 ? 4 : 2)).join("–") : ""].filter(Boolean) : [];
  return state + (facts.length ? ' · last turn ' + esc(facts.join(" · ")) : "");
}
function drawAgentState(data) {
  const el = agentStateEl();
  if (!el) return;
  const html = TASK_BOARD || !data ? "" : agentStateHtml(data);
  if (el.innerHTML !== html) el.innerHTML = html;
  el.hidden = !html;
  // Stop shows only while a turn runs (not while its working copy is prepared); it reads Stopping… until it ended.
  const stopping = !!data?.turns?.at(-1)?.stopping || stopTurnButton.dataset.chat === activeChat;
  stopTurnButton.hidden = TASK_BOARD || !data?.busy || !!data.preparing || !P?.editEnabled;
  stopTurnButton.disabled = stopping;
  stopTurnButton.textContent = stopping ? "Stopping…" : "Stop";
  const label =!TASK_BOARD && Number.isFinite(data?.contextTokens) ? "Context · " + kTokens(data.contextTokens) : "Context";
  if (contextButton.textContent !== label) contextButton.textContent = label;
}
function drawParallelChat(data) {
  const nearBottom = parallelLog.scrollHeight - parallelLog.scrollTop - parallelLog.clientHeight < 60;
  parallelTools.clear();
  const card = linkedParallelCard(data.card);
  const brief = data.card ? (card ? '<button type="button" data-open-chat-card>' + esc(data.card.title) + '</button>' : '<span>' + esc(data.card.title) + '</span>') : "";
  const watch = data.watch;
  const watched = watch?.react && (watch.projects.length || watch.documents.length);
  const names = watch?.projects.map(id => deliveryData?.projects.find(p => p.id === id)?.title).filter(Boolean) || [];
  const scope = watched ? [names.length === watch.projects.length ? names.join(", ") : watch.projects.length + " projects",
    watch.documents.length ? watch.documents.length + (watch.documents.length === 1 ? " document" : " documents") : ""].filter(Boolean).join(" · ") : "";
  // Owner 7 Dec: no Review changes link; the agent merges its own work and the Repo tab lists the commits.
  const automatic = watched ? '<button type="button" data-watch-pause>' + (data.paused ? "Resume automatic work" : "Pause automatic work") + '</button>' :
    data.projectId && deliveryData?.connected ? '<button type="button" data-enable-project-agent>Enable automatic work</button>' : "";
  if (!TASK_BOARD) {
    const actions = P?.editEnabled ? automatic : "";
    if (agentMenuActions.innerHTML !== actions) agentMenuActions.innerHTML = actions;
  }
  const metadata = brief + (watch?.role && watch.role.toLowerCase() !== data.title.toLowerCase() ? '<strong>' + esc(watch.role) + '</strong>' : "") +
    (scope && (!data.projectId || watch.documents.length) ? '<div class="agent-watch-summary">Watching ' + esc(scope) + '</div>' : "") +
    (data.projectId || watch ? "" : '<div class="checkout-location" tabindex="0" aria-label="Checkout path" data-scroll-key="checkout:' + esc(data.id) + '">Checkout <code>' + esc(data.checkout) + '</code></div>');
  replaceScrollContent(parallelMeta, metadata);
  parallelMeta.hidden = !metadata;
  parallelMeta.querySelector("[data-open-chat-card]")?.addEventListener("click", () => openCard(data.card.result, card.index));
  replaceScrollContent(parallelLog, (data.turns.map(turn => {
    const live = data.busy && turn === data.turns.at(-1);
    const starts = turn.events.filter(event => event.kind === "start");
    let tools = "";
    if (live || TASK_BOARD) {
      const ends = new Map(turn.events.filter(e => e.kind === "end").map(e => [e.id, e]));
      const steps = new Map();
      for (const e of starts) {
        const end = ends.get(e.id);
        const index = e.step ?? 0, list = steps.get(index) || [];
        list.push({ name: e.title || e.name, tool: e.name, input: e.input, result: end?.output, ok: end ? !end.failed : null,
          startedAt:e.at, endedAt:end?.at, tail:end ? undefined : turn.live?.[e.id]?.tail,
          durationMs:end?.durationMs ?? (end?.at && e.at ? Date.parse(end.at)-Date.parse(e.at) : null) });
        steps.set(index, list);
      }
      tools = toolActivity({ activityId:"chat:" + turn.id, steps:[...steps].sort((a,b)=>a[0]-b[0]).map(([index,tools]) => ({
        index, tools, label:data.provider === "codex" ? (data.watch ? "After Codex turn " : "Codex turn ") + (index+1) : "",
      })) }, parallelTools);
    }
    const at = turn.endedAt || turn.at;
    const stamp = new Date(at).toLocaleTimeString([], { hour:"2-digit", minute:"2-digit" });
    // Owner 6 Dec: the whole line (tools, time, duration, price) opens the turn's details, with or without tools.
    const toolLabel = starts.length ? starts.length + (starts.length === 1 ? ' tool' : ' tools') : "";
    const usd = turn.usd?.length ? "$" + turn.usd.map(v => v.toFixed(v < .01 ? 4 : 2)).join("–") : "";
    const facts = live ? ["Working…"] : [toolLabel, spanMs(turn.ms), usd].filter(Boolean);
    const meta = '<div class="agent-turn-activity"><button type="button" data-chat-turn="' + esc(turn.id) + '">' +
      facts.map(esc).join(" · ") + (facts.length ? " · " : "") + '<time datetime="' + esc(at) + '">' + esc(stamp) + '</time></button></div>';
    const incoming = turn.source ? agentEventHtml(turn) : chatMd(turn.text);
    const start = data.projectId && turn.id === data.projectId;
    return '<div class="ex" id="turn-' + esc(turn.id) + '" data-agent-turn="' + esc(turn.id) + '">' + (start ? "" :
      '<div class="turn ' + (turn.source ? "board-event" : "owner") + '"><div class="msg" data-scroll-key="message:owner:' + esc(turn.id) + '">' + incoming + '</div></div>') +
      '<div class="turn session">' + meta + tools +
      foldLines(turn) +
      (turn.answer ? '<div class="msg" data-scroll-key="message:reply:' + esc(turn.id) + '">' + linkAskedDecisions(chatMd(turn.answer), turn) + '</div>' : "") +
      (turn.error ? '<p class="bad" role="status">' + esc(plainStop(turn.error)) + '</p>' +
        (turn === data.turns.at(-1) && !data.busy && P?.editEnabled ? '<button type="button" class="quiet" data-continue-turn>Continue</button><output class="mute" aria-live="polite"></output>' : "") : "") + '</div></div>';
  }).join("") || '<p class="mute">' + (data.card ? "Tell the chat how you’d like it to work on this card." : "Send a message to start this chat.") + '</p>'));
  const linked = location.hash.startsWith("#turn-") && document.getElementById(location.hash.slice(1));
  if (linked && linkedTurnShown !== location.hash) { linkedTurnShown = location.hash; linked.scrollIntoView({ block:"start" }); }
  else if (nearBottom) parallelLog.scrollTop = parallelLog.scrollHeight;
}
// Owner 7 Dec: a decision the agent asked in this turn and names in its reply opens when clicked. The ask_decision
// result says: Asked "<title>" (<id>).
function linkAskedDecisions(html, turn) {
  const ends = new Map((turn.events || []).filter(e => e.kind === "end").map(e => [e.id, e]));
  for (const start of (turn.events || []).filter(e => e.kind === "start" && e.name === "ask_decision")) {
    const out = String(ends.get(start.id)?.output || "");
    if (!out.startsWith('Asked "')) continue;
    const close = out.indexOf('" (', 7), end = out.indexOf(")", close + 3);
    if (close < 0 || end < 0) continue;
    const title = out.slice(7, close), id = out.slice(close + 3, end);
    if (!title || !id || html.includes('data-decision="' + esc(id) + '"')) continue;
    const link = '<a class="dec" data-decision="' + esc(id) + '" href="?decision=' + encodeURIComponent(id) + '">' + esc(title) + '</a>';
    // Only the first mention outside a tag; the rest stays plain text.
    const at = html.indexOf(esc(title));
    if (at >= 0 && html.lastIndexOf("<", at) <= html.lastIndexOf(">", at)) html = html.slice(0, at) + link + html.slice(at + esc(title).length);
  }
  return html;
}
// Owner 7 Dec: a fold in the middle of a turn shows as a line in that turn, in plain words.
function foldLines(turn) {
  return (turn.events || []).filter(e => e.kind === "start" && e.name === "context_fold" && e.title)
    .map(e => '<p class="turn-fold">' + esc(e.title) + '</p>').join("");
}
parallelLog.addEventListener("click", event => {
  const link = event.target.closest("a[data-decision]");
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  openDecision(RAY, link.dataset.decision);
});
// A copied reference is a link to the message (#turn-<id>); opening it scrolls the chat to that message once.
let linkedTurnShown = "";
// Owner 6 Dec: a reply that stopped early says plainly what happened (older turns kept the agent's own wording) and
// the last one offers one Continue, which sends the same request as typing it.
function plainStop(error) {
  const text = String(error || "");
  if (!/ended before (a final reply|it replied)|stopped before it replied/i.test(text)) return text;
  const reason = /\\((\\w+)\\)/.exec(text)?.[1] || "";
  return (reason === "max_duration" ? "It ran out of time before replying." : reason === "aborted" ? "It was stopped before it replied."
    : reason.startsWith("max_") ? "It reached its limit for one turn before replying." : "It stopped before replying.") + " What it changed so far is kept.";
}
parallelLog.addEventListener("click", async event => {
  const button = event.target.closest("[data-continue-turn]"); if (!button || !activeChat) return;
  const out = button.nextElementSibling;
  button.disabled = true; button.textContent = "Continuing…"; if (out) out.textContent = "";
  try { await sendParallelMessage(activeChat, "Continue where you stopped.", composerState(activeChat)); }
  catch (error) { button.disabled = false; button.textContent = "Continue"; if (out) out.textContent = error.message; }
});
function agentEventHtml(turn) {
  // Owner 7 Dec: a turn cut off by a board restart is continued by itself when the board is back.
  if (turn.source === "restart") return '<div class="agent-event"><small>Resumed after a board restart</small></div>';
  if (turn.source === "task") {
    const lines = turn.text.split(String.fromCharCode(10));
    const project = lines[1]?.startsWith("Project ID ") ? lines[1].slice(11) : "";
    const task = lines[2]?.startsWith("Task ID ") ? lines[2].slice(8) : "";
    if (project && task) {
      const excerpt = lines.find(line => line.startsWith("Validation output: "))?.slice(19);
      const label = deliveryData?.projects.find(p => p.id === project)?.title;
      return '<div class="agent-event"><small>' + esc(label ? label + " · Task failed validation" : "Task failed validation") + '</small>' +
        '<button type="button" data-watched-project="' + esc(project) + '" data-watched-task="' + esc(task) + '">' +
        esc(lines[3] || "Open task") + '</button>' + (excerpt ? '<p>' + esc(excerpt.replace(/^(PASS|FAIL):\\s*/i, "")) + '</p>' : "") + '</div>';
    }
  }
  if (turn.source === "decision") {
    const id = /Read decision ([a-z0-9_-]+) with/i.exec(turn.text)?.[1];
    const title = P?.decisionInbox?.find(item => item.id === id)?.decision?.title || "Open decision";
    if (id) return '<div class="agent-event"><small>Decision answered</small><button type="button" data-agent-decision="' + esc(id) + '">' + esc(title) + '</button></div>';
  }
  return '<div class="agent-event"><small>' + (turn.source === "document" ? "Document changed" : "Board event") + '</small>' +
    '<p>' + esc(turn.text.split(String.fromCharCode(10))[0]) + '</p></div>';
}

async function openChatInspection(title, url, draw) {
  const request = { inspection: url };
  beginPanel(request);
  panel.classList.add("wide");
  pbody.innerHTML = '<div class="pcard trace"><h2>' + esc(title) + '</h2><p class="mute">Loading…</p></div>';
  showPanel();
  try {
    const response = await withPageToken(url, "{}", AbortSignal.timeout(10000));
    const data = await response.json();
    if (!response.ok) throw Error(data.error || "Could not load details.");
    if (panelCard === request) draw(data);
  } catch (error) {
    if (panelCard === request) pbody.querySelector("p").textContent = error.message;
  }
}
parallelLog.onclick = e => {
  const task = e.target.closest("[data-watched-task]");
  if (task) { openWatchedTask(task.dataset.watchedProject, task.dataset.watchedTask); return; }
  const decision = e.target.closest("[data-agent-decision]");
  if (decision) { void openDecision(RAY, decision.dataset.agentDecision); return; }
  const button = e.target.closest("button[data-chat-turn]");
  if (!button) return;
  const id = activeChat, turn = button.dataset.chatTurn;
  openChatInspection("Turn details", thisChatUrl(id) + "/turns/" + encodeURIComponent(turn), data => {
    pbody.innerHTML = turnTraceHtml(data);
    wireCopyReference(location.origin + location.pathname + location.search + "#turn-" + turn);
  });
};
// Owner 6 Dec: Context shows the chat's context file, the exact Markdown sent with every new message, for the owner
// to edit and save; the next turn uses the saved text. The last request as it was sent stays readable below.
async function contextChatId() {
  if (activeChat || TASK_BOARD || !selectedProject) return activeChat;
  // A project without its agent chat yet: create it (no message is sent) so its context file exists.
  const project = selectedProject;
  await whilePreparing(project, () => projectAction(deliveryUrl + "/" + project + "/enable", { attach:true }));
  await loadParallelChats();
  return activeChat || parallelChats.find(chat => chat.projectId === selectedProject)?.id;
}
// Owner 7 Dec: the context file shown rendered: its headings as headings and the quoted messages and replies ("> ") as
// quotes. Read-only; Source is the editor.
function contextMd(text) {
  const fence = String.fromCharCode(96).repeat(3), out = [];
  let run = [], quote = [], inFence = false;
  const flush = () => { const body = run.join("\\n").trim(); if (body) out.push(chatMd(body)); run = []; };
  const flushQuote = () => { if (quote.length) out.push("<blockquote>" + chatMd(quote.join("\\n")) + "</blockquote>"); quote = []; };
  for (const line of String(text || "").split("\\n")) {
    if (inFence || line.trimStart().startsWith(fence)) {
      flushQuote(); run.push(line);
      if (line.trimStart().startsWith(fence)) inFence = !inFence;
      continue;
    }
    const q = /^>\\s?(.*)$/.exec(line), h = /^(#{1,4})\\s+(.*)$/.exec(line);
    if (q) { flush(); quote.push(q[1]); continue; }
    flushQuote();
    if (h) { flush(); const n = Math.min(6, h[1].length + 2); out.push("<h" + n + ">" + esc(h[2]) + "</h" + n + ">"); continue; }
    run.push(line);
  }
  flush(); flushQuote();
  return out.join("");
}
// Owner 7 Dec: the Context window also shows the system instructions and the tools exactly as the next request sends
// them (the server builds them with the turn's own request builder), each tool with its parameters and token count.
function kTokens1(n) { return n >= 1000 && n < 10000 ? (n / 1000).toFixed(1).replace(/.0$/, "") + "k" : kTokens(n); }
function schemaType(schema) {
  if (!schema || typeof schema !== "object") return "";
  if (Array.isArray(schema.enum)) return schema.enum.map(v => JSON.stringify(v)).join(" | ");
  const type = [].concat(schema.type || (schema.properties ? "object" : "")).join(" | ");
  return type === "array" && schema.items ? "array of " + schemaType(schema.items) : type;
}
function toolParamsHtml(schema) {
  const props = schema?.properties || {}, required = new Set(schema?.required || []), names = Object.keys(props);
  if (!names.length) return '<p class="mute">No parameters.</p>';
  return '<ul class="tool-params">' + names.map(name => {
    const prop = props[name] || {};
    return '<li><code>' + esc(name) + '</code> <span class="mute">' + esc([schemaType(prop), required.has(name) ? "required" : ""].filter(Boolean).join(" · ")) + '</span>' +
      (prop.description ? '<div>' + esc(prop.description) + '</div>' : "") + (prop.properties ? toolParamsHtml(prop) : "") + '</li>';
  }).join("") + '</ul>';
}
function requestPartsHtml(req) {
  return '<div data-request-part="instructions" hidden><pre class="request-text" tabindex="0" aria-label="Instructions">' + esc(req.system) + '</pre></div>' +
    '<div data-request-part="tools" hidden><label class="sk trace-switch">JSON <input type="checkbox" role="switch" data-tools-json aria-label="Show each tool' + "'" + 's JSON definition"></label>' +
    '<div class="ctx-rows tool-defs">' + req.tools.map(tool =>
      '<details><summary><code>' + esc(tool.name) + '</code><span class="tool-line">' + esc(tool.description.split(String.fromCharCode(10))[0]) + '</span><span class="n">' + esc(kTokens1(tool.tokens)) + '</span></summary>' +
      '<div data-tool-view="read"><p>' + esc(tool.description) + '</p>' + toolParamsHtml(tool.schema) + '</div>' +
      '<pre data-tool-view="json" hidden>' + esc(JSON.stringify({ name:tool.name, description:tool.description, input_schema:tool.schema }, null, 2)) + '</pre></details>').join("") +
      '<p class="tool-total"><span>' + req.tools.length + (req.tools.length === 1 ? " tool" : " tools") + '</span><span class="n">' + esc(kTokens1(req.tokens.tools)) + '</span></p>' +
    '</div></div>';
}
function wireRequestTabs() {
  const tabs = pbody.querySelectorAll("[data-request-tab]");
  for (const tab of tabs) tab.onclick = () => {
    for (const other of tabs) other.setAttribute("aria-selected", String(other === tab));
    for (const part of pbody.querySelectorAll("[data-request-part]")) part.hidden = part.dataset.requestPart !== tab.dataset.requestTab;
  };
  const json = pbody.querySelector("[data-tools-json]");
  if (json) json.onchange = () => {
    for (const view of pbody.querySelectorAll("[data-tool-view]")) view.hidden = (view.dataset.toolView === "json") !== json.checked;
  };
}
contextButton.onclick = async () => {
  if (!TASK_BOARD) agentMenu.hidePopover();
  let id;
  try { id = await contextChatId(); } catch (error) { contextButton.textContent = error.message; return; }
  if (!id) return;
  openChatInspection("Context", thisChatUrl(id) + "/context", data => {
    const last = data.lastRequest;
    const when = last ? new Date(last.at).toLocaleString([], { day:"numeric", month:"short", hour:"2-digit", minute:"2-digit" }) : "";
    const req = data.request, split = req?.tokens;
    pbody.innerHTML = '<div class="pcard trace"><h2>Context</h2><p class="trace-meta">' +
      esc([data.model, ...(split ? ["context " + kTokens1(split.context), "instructions " + kTokens1(split.instructions), "tools " + kTokens1(split.tools),
        kTokens1(split.total) + " tokens"] : [data.turnRecords + (data.turnRecords === 1 ? " turn" : " turns"), Math.round(data.chars / 1000) + "k characters"])].join(" · ")) + '</p>' +
      (req ? '<div class="card-tabs" role="tablist" aria-label="Request parts">' + [["context", "Context"], ["instructions", "Instructions"], ["tools", "Tools"]].map(([key, label], i) =>
        '<button type="button" role="tab" data-request-tab="' + key + '" aria-selected="' + (i === 0) + '">' + label + '</button>').join("") + '</div>' : "") +
      '<div data-request-part="context">' +
      '<label class="sk trace-switch">Source <input type="checkbox" role="switch" data-context-switch aria-label="Show the context file' + "'" + 's Markdown source"></label>' +
      '<div class="trace-said msg context-rendered" data-context-rendered>' + contextMd(data.context) + '</div>' +
      '<form data-context-form hidden><textarea name="context" aria-label="Context" spellcheck="false" maxlength="400000"' + (P?.editEnabled ? "" : " readonly") +
      ' style="display:block;width:100%;box-sizing:border-box;min-height:52vh;resize:vertical;background:var(--ink);color:var(--text);border:1px solid var(--rule);border-radius:8px;padding:10px 12px;font:13px/1.5 ui-monospace,Consolas,monospace">' +
      esc(data.context) + '</textarea>' +
      (P?.editEnabled ? '<div class="compose-bar"><output class="mute" aria-live="polite"></output><button type="submit" disabled>Save</button></div>' : "") + '</form>' +
      '<details><summary>' + (last ? "Last request as sent · " + esc(when) : "Next request") + '</summary>' +
      tracePayload("JSON", last ? last.json : JSON.stringify(data.raw, null, 2)) + '</details></div>' +
      (req ? requestPartsHtml(req) : "") + '</div>';
    wireRequestTabs();
    const form = pbody.querySelector("[data-context-form]");
    const area = form.elements.context, save = form.querySelector("button"), out = form.querySelector("output");
    const rendered = pbody.querySelector("[data-context-rendered]"), toggle = pbody.querySelector("[data-context-switch]");
    toggle.onchange = () => {
      form.hidden = !toggle.checked; rendered.hidden = toggle.checked;
      if (!toggle.checked) rendered.innerHTML = contextMd(area.value);
    };
    if (!save) return;
    let saved = area.value;
    area.oninput = () => { save.disabled = area.value === saved; out.textContent = ""; };
    form.onsubmit = async event => {
      event.preventDefault();
      save.disabled = true; out.textContent = "Saving…";
      try {
        const result = await projectAction(thisChatUrl(id) + "/context", { text:area.value });
        saved = area.value;
        out.textContent = "Saved · the next message uses it (" + Math.round(result.chars / 1000) + "k characters)";
      } catch (error) { save.disabled = false; out.textContent = error.message; }
    };
  });
};
resetProjectChat.onclick = async () => {
  const id = activeChat, state = composerState(id);
  if (!id || !(activeChatData?.projectId || activeChatData?.watch) || resetProjectChat.disabled) return;
  if (!TASK_BOARD) agentMenu.hidePopover();
  if (!confirm("Reset this conversation? The project expectations and delivered artifacts stay.")) return;
  state.resetting = true;
  paintComposer();
  try {
    await projectAction(thisChatUrl(id) + "/reset", {});
    state.text = ""; state.status = ""; state.error = false; state.retry = null;
    if (activeChat === id) { chatText.value = ""; await loadParallelChat(); }
  } catch (error) {
    state.error = true;
    state.status = error.message;
  } finally {
    state.resetting = false;
    if (activeChat === id) paintComposer();
  }
};

function linkedParallelCard(link) {
  return link && P?.results.find(r => r.id === link.result)?.cards.find(c => c.text === link.title);
}
function drawCardChats() {
  const group = pbody.querySelector("[data-card-chats]");
  if (!group) return;
  group.replaceChildren(...parallelChats.filter(chat => chat.card?.result === panelCard.id && chat.card.title === panelCard.c.text).map(chat => {
    const button = Object.assign(document.createElement("button"), { type: "button", textContent: chat.title + (chat.busy ? " · Working" : "") });
    button.onclick = () => { closePanel(); selectWorkspaceChat(chat.id); chatText.focus(); };
    return button;
  }));
}
function showWatchPage(page) {
  for (const button of watchSetup.querySelectorAll("button[data-watch-page]")) button.setAttribute("aria-pressed", String(button.dataset.watchPage === page));
  for (const item of watchSetup.querySelectorAll("[data-watch-section]")) item.hidden = item.dataset.watchSection !== page;
}
watchSetup.addEventListener("click", e => {
  const page = e.target.closest("[data-watch-page]")?.dataset.watchPage;
  if (page) showWatchPage(page);
});
function selectWatchPool(name) {
  watchPool = name;
  for (const button of watchSources.querySelectorAll("[data-watch-pool]")) {
    const key = button.dataset.watchPool;
    const count = watchSources.querySelectorAll('input[name="' + key + '"]:checked').length;
    button.textContent = button.dataset.title + (count ? " · " + count : "");
    button.setAttribute("aria-pressed", String(key === name));
  }
  for (const pool of watchSources.querySelectorAll("[data-watch-list]")) pool.hidden = pool.dataset.watchList !== name;
}
watchSources.addEventListener("click", e => {
  const pool = e.target.closest("[data-watch-pool]")?.dataset.watchPool;
  if (pool) selectWatchPool(pool);
});
watchSources.addEventListener("change", () => selectWatchPool(watchPool));
function showNewChat(card, project = "") {
  cardForNewChat = card;
  newChatForm.reset();
  newChatForm.elements.title.value = card?.title.slice(0, 160) || "";
  const model = newChatForm.elements.model;
  model.replaceChildren(new Option("Workspace default", "default"));
  newChatForm.querySelector("output").textContent = "";
  watchSetup.hidden = watchRole.hidden = TASK_BOARD;
  showWatchPage("context");
  watchSources.replaceChildren();
  newChatDialog.showModal();
  if (!TASK_BOARD) void loadWatchChoices(project);
  void populateChatModels(model, "default").catch(() => {
    if (newChatDialog.open) newChatForm.querySelector("output").textContent = "Could not load other models.";
  });
}
async function loadWatchChoices(project) {
  const request = ++watchChoiceRequest;
  const button = newChatForm.elements.create;
  button.disabled = true;
  watchSources.textContent = "Loading context…";
  try {
    const response = await fetch(chatListUrl + "?choices=1", { cache:"no-store" });
    if (!response.ok) throw Error("Could not load the workspace context choices.");
    const { choices } = await response.json();
    if (request !== watchChoiceRequest) return;
    const groups = [["projects", "Projects"], ["documents", "Documents"], ["skills", "Skills"]];
    watchSources.innerHTML = '<nav class="watch-source-tabs" aria-label="Context sources">' + groups.map(([name, title]) =>
      '<button type="button" data-watch-pool="' + name + '" data-title="' + title + '">' + title + '</button>').join("") + '</nav>' +
      groups.map(([name, title]) => '<div class="watch-source-labels" data-watch-list="' + name + '" aria-label="' + title + '">' +
        (choices[name] || []).map(item =>
          '<label><input type="checkbox" name="' + name + '" value="' + esc(item.id) + '"' +
          (name === "projects" && item.id === project ? " checked" : "") + '> ' + esc(item.title) + '</label>').join("") +
        (choices[name]?.length ? "" : '<p class="mute">No ' + title.toLowerCase() + ' available.</p>') + '</div>').join("");
    selectWatchPool("projects");
  } catch (error) {
    if (request === watchChoiceRequest) {
      watchSources.textContent = "";
      newChatForm.querySelector("output").textContent = error.message;
    }
  } finally { if (request === watchChoiceRequest) button.disabled = false; }
}
newChatButton.onclick = () => showNewChat(null);
newChatForm.querySelector("[data-cancel]").onclick = () => newChatDialog.close();
newChatDialog.addEventListener("cancel", e => { if (newChatForm.elements.create.disabled) e.preventDefault(); });
newChatForm.onsubmit = async e => {
  e.preventDefault();
  const button = newChatForm.elements.create;
  const formOutput = newChatForm.querySelector("output");
  if (button.disabled) return;
  button.disabled = true;
  newChatForm.querySelector("[data-cancel]").disabled = true;
  formOutput.textContent = "";
  try {
    const body = { title: newChatForm.elements.title.value.trim(), model: newChatForm.elements.model.value, result: cardForNewChat?.result, index: cardForNewChat?.index };
    if (!TASK_BOARD) {
      const form = new FormData(newChatForm);
      body.initial = form.get("initial");
      body.watch = { role: form.get("role"), system: form.get("system"), board: form.has("board"), react: form.has("react"),
        projects: form.getAll("projects"), documents: form.getAll("documents"), skills: form.getAll("skills") };
    }
    const response = await withPageToken(chatListUrl, JSON.stringify(body), AbortSignal.timeout(45000));
    const data = await response.json();
    if (!response.ok) throw Error(data.error || "Could not start the chat.");
    newChatDialog.close();
    if (cardForNewChat) closePanel();
    if (TASK_BOARD) chatPicker.add(new Option(data.title, data.id));
    else {
      parallelChats = [...parallelChats, { id:data.id, title:data.title, createdAt:data.createdAt, busy:!!body.initial, watching:true,
        watchedProjects:body.watch.react ? body.watch.projects : [] }];
      setMobilePane("agents");
    }
    selectWorkspaceChat(data.id);
    chatText.focus();
    void loadParallelChats();
    void loadDeliveryBoard();
  } catch (error) { formOutput.textContent = error.message; }
  finally { button.disabled = false; newChatForm.querySelector("[data-cancel]").disabled = false; }
};
async function sendParallelMessage(id, text, state) {
  const message = state.retry?.text === text ? state.retry : { id: crypto.randomUUID(), text };
  state.retry = message;
  const response = await withPageToken(thisChatUrl(id), JSON.stringify(message), AbortSignal.timeout(15000));
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(data.error || "Could not send this message.");
  state.retry = null;
  state.status = data.probe ? "Sent · probe recorded" : "";
  if (activeChat === id) {
    activeChatData = { ...activeChatData, busy: true };
    await loadParallelChat();
  }
  void loadParallelChats();
}
async function sendFirstProjectMessage(project, text, state) {
  const message = state.retry?.text === text ? state.retry : { id:crypto.randomUUID(), text };
  state.retry = message;
  const sent = await whilePreparing(project, () => projectAction(deliveryUrl + "/" + project + "/chat", message));
  state.retry = null;
  state.status = sent?.probe ? "Sent · probe recorded" : "";
  if (selectedProject === project && !activeChat && chatText.value === text) chatText.value = "";
  await loadParallelChats();
  void loadDeliveryBoard();
}
function projectAgentAction(e) {
  const enable = e.target.closest("[data-enable-project-agent]");
  if (enable) {
    const project = deliveryData?.projects.find(item => item.id === activeChatData?.projectId);
    void attachBoardAgent(project, enable).then(() => loadParallelChat());
    return;
  }
  const pause = e.target.closest("[data-watch-pause]");
  if (pause && activeChatData?.watch) {
    const id = activeChat;
    pause.disabled = true;
    void projectAction(thisChatUrl(id) + "/pause", { paused: !activeChatData.paused })
      .then(() => { void loadDeliveryBoard(); return loadParallelChat(); })
      .catch(error => { pause.disabled = false; pause.textContent = error.message; });
    return;
  }
}
parallelMeta.onclick = agentMenuActions.onclick = projectAgentAction;
async function restoreWorkspaceChat() {
  await loadParallelChats();
  if (!TASK_BOARD) return;
  let saved = "";
  try { saved = sessionStorage.getItem("workspace-chat-" + RAY) || ""; } catch {}
  if (activeChat) return;
  if (parallelChats.some(chat => chat.id === saved)) selectWorkspaceChat(saved);
  else selectWorkspaceChat("");
}
`;
