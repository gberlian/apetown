/** Workspace chat controls share the planner's composer and tool inspector. */
export const PROJECT_CHAT_CLIENT = `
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
  sidebarProjectHeading.append(agentStatus, contextButton, agentMenuTrigger, agentMenu);
  agentMenu.append(resetProjectChat);
  agentMenuTrigger.onclick = () => {
    const anchor = agentMenuTrigger.getBoundingClientRect();
    agentMenu.style.inset = "auto";
    agentMenu.style.top = anchor.bottom + 5 + "px";
    agentMenu.style.right = Math.max(12, innerWidth - anchor.right) + "px";
  };
}
function setMobilePane(pane) {
  if (TASK_BOARD) return;
  workspaceLayout.classList.toggle("agents-view", pane === "agents");
  for (const button of mobilePanes.querySelectorAll("button")) button.setAttribute("aria-pressed", String(button.dataset.mobilePane === pane));
}
mobilePanes.onclick = e => {
  const pane = e.target.closest("[data-mobile-pane]")?.dataset.mobilePane;
  if (pane) setMobilePane(pane);
};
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
  const choices = (catalog.models || []).map(m => [m.id, m.name || m.id]);
  const inherited = catalog.saved !== "default" ? catalog.saved : catalog.defaultModel;
  const title = choices.find(([id]) => id === inherited)?.[1] || inherited || "";
  const options = [["default", "Workspace default" + (title ? " · " + title : "")], ...choices];
  if (model && !options.some(([id]) => id === model)) options.push([model, model]);
  select.replaceChildren(...options.map(([id, label]) => new Option(label, id)));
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
    const response = await fetch(chatListUrl, { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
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
    const response = await fetch(thisChatUrl(id), { cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw Error("Could not load this chat.");
    const data = await response.json();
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
function drawParallelChat(data) {
  const nearBottom = parallelLog.scrollHeight - parallelLog.scrollTop - parallelLog.clientHeight < 60;
  parallelTools.clear();
  const card = linkedParallelCard(data.card);
  const changesUrl = "/board/diff?" + new URLSearchParams({ repo: "rays/" + RAY, base: data.base, head: data.head || data.base,
    ...(data.projectId ? { ray:RAY, project:data.projectId } : {}) });
  const brief = data.card ? (card ? '<button type="button" data-open-chat-card>' + esc(data.card.title) + '</button>' : '<span>' + esc(data.card.title) + '</span>') : "";
  const watch = data.watch;
  const watched = watch?.react && (watch.projects.length || watch.documents.length);
  const names = watch?.projects.map(id => deliveryData?.projects.find(p => p.id === id)?.title).filter(Boolean) || [];
  const scope = watched ? [names.length === watch.projects.length ? names.join(", ") : watch.projects.length + " projects",
    watch.documents.length ? watch.documents.length + (watch.documents.length === 1 ? " document" : " documents") : ""].filter(Boolean).join(" · ") : "";
  const review = data.head && data.head !== data.base ? '<a href="' + esc(changesUrl) + '" data-chat-changes>Review changes</a>' : "";
  const automatic = watched ? '<button type="button" data-watch-pause>' + (data.paused ? "Resume automatic work" : "Pause automatic work") + '</button>' :
    data.projectId && deliveryData?.connected ? '<button type="button" data-enable-project-agent>Enable automatic work</button>' : "";
  if (!TASK_BOARD) {
    const harness = P?.editEnabled && watch ? '<button type="button" data-chat-harness' + (data.busy ? ' disabled' : '') + '>' +
      (data.harness === "lean" ? "Use standard harness" : "Use Lean harness") + '</button>' : "";
    const actions = (P?.editEnabled ? automatic : "") + harness + review;
    if (agentMenuActions.innerHTML !== actions) agentMenuActions.innerHTML = actions;
  }
  const metadata = brief + (watch?.role && watch.role.toLowerCase() !== data.title.toLowerCase() ? '<strong>' + esc(watch.role) + '</strong>' : "") +
    (TASK_BOARD ? review : "") +
    (scope && (!data.projectId || watch.documents.length) ? '<div class="agent-watch-summary">Watching ' + esc(scope) + '</div>' : "") +
    (data.projectId || watch ? "" : '<div class="checkout-location" tabindex="0" aria-label="Checkout path" data-scroll-key="checkout:' + esc(data.id) + '">Checkout <code>' + esc(data.checkout) + '</code></div>');
  replaceScrollContent(parallelMeta, metadata);
  parallelMeta.hidden = !metadata;
  parallelMeta.querySelector("[data-open-chat-card]")?.addEventListener("click", () => openCard(data.card.result, card.index));
  replaceScrollContent(parallelLog, (TASK_BOARD ? "" : earlierHtml(!data.turns.length)) + (data.turns.map(turn => {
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
          startedAt:e.at, endedAt:end?.at,
          durationMs:end?.durationMs ?? (end?.at && e.at ? Date.parse(end.at)-Date.parse(e.at) : null) });
        steps.set(index, list);
      }
      tools = toolActivity({ activityId:"chat:" + turn.id, steps:[...steps].sort((a,b)=>a[0]-b[0]).map(([index,tools]) => ({
        index, tools, label:data.provider === "codex" ? (data.watch ? "After Codex turn " : "Codex turn ") + (index+1) : "",
      })) }, parallelTools);
    }
    const at = turn.endedAt || turn.at;
    const stamp = new Date(at).toLocaleTimeString([], { hour:"2-digit", minute:"2-digit" });
    // A turn without tools opens its details from its time; "Details" read as the speaker's name (6 Dec).
    const toolLabel = starts.length ? starts.length + (starts.length === 1 ? ' tool' : ' tools') : "";
    const time = '<time datetime="' + esc(at) + '">' + esc(stamp) + '</time>';
    const meta = '<div class="agent-turn-activity"><button type="button" data-chat-turn="' + esc(turn.id) + '">' +
      (live ? "Working…" : toolLabel || time) + '</button>' + (live || toolLabel ? time : "") + '</div>';
    const incoming = turn.source ? agentEventHtml(turn) : chatMd(turn.text);
    const start = data.projectId && turn.id === data.projectId;
    return '<div class="ex" data-agent-turn="' + esc(turn.id) + '">' + (start ? "" :
      '<div class="turn ' + (turn.source ? "board-event" : "owner") + '"><div class="msg" data-scroll-key="message:owner:' + esc(turn.id) + '">' + incoming + '</div></div>') +
      '<div class="turn session">' + meta + tools +
      (turn.answer ? '<div class="msg" data-scroll-key="message:reply:' + esc(turn.id) + '">' + chatMd(turn.answer) + '</div>' : "") +
      (turn.error ? '<p class="bad" role="status">' + esc(plainStop(turn.error)) + '</p>' +
        (turn === data.turns.at(-1) && !data.busy && P?.editEnabled ? '<button type="button" class="quiet" data-continue-turn>Continue</button><output class="mute" aria-live="polite"></output>' : "") : "") + '</div></div>';
  }).join("") || '<p class="mute">' + (data.card ? "Tell the chat how you’d like it to work on this card." : "Send a message to start this chat.") + '</p>'));
  parallelLog.querySelector("details.earlier")?.addEventListener("toggle", event => { earlierOpen = event.currentTarget.open; });
  if (nearBottom) parallelLog.scrollTop = parallelLog.scrollHeight;
}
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
// Owner 6 Dec: the workspace's earlier conversation (one agent for the whole workspace) stays readable above each
// project's own chat: loaded once per page, read-only, open while the project chat has nothing yet.
let earlierTurns = null, earlierOpen = null, earlierLoading = false;
function loadEarlier() {
  if (earlierLoading || earlierTurns) return;
  earlierLoading = true;
  fetch("/api/board/project/" + encodeURIComponent(RAY) + "/chat?earlier=1", { cache:"no-store" })
    .then(response => response.ok ? response.json() : { turns: [] })
    .catch(() => ({ turns: [] }))
    .then(data => {
      earlierTurns = data.turns || [];
      if (earlierTurns.length && activeChatData && !TASK_BOARD) { chatSignature = ""; drawParallelChat(activeChatData); }
    });
}
function earlierHtml(empty) {
  if (!earlierTurns) { loadEarlier(); return ""; }
  if (!earlierTurns.length) return "";
  const open = earlierOpen ?? empty;
  const when = at => { const d = new Date(at); return isNaN(d) ? "" : d.toLocaleDateString([], { day:"numeric", month:"short" }) + " " + d.toLocaleTimeString([], { hour:"2-digit", minute:"2-digit" }); };
  return '<details class="earlier"' + (open ? " open" : "") + '><summary>Earlier conversation</summary>' + earlierTurns.map(turn =>
    '<div class="ex">' + (turn.owner ? '<div class="turn owner"><div class="msg">' + chatMd(turn.owner) + '</div></div>' : "") +
    '<div class="turn session"><div class="agent-turn-activity"><time datetime="' + esc(turn.at) + '">' + esc(when(turn.at)) + '</time></div>' +
    '<div class="msg">' + chatMd(turn.answer) + '</div></div></div>').join("") + '</details>';
}
function agentEventHtml(turn) {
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
    wireCopyReference("Message in " + RAY + " at " + plainTime(data.at));
  });
};
contextButton.onclick = () => {
  if (!TASK_BOARD) agentMenu.hidePopover();
  openChatInspection("Chat context", thisChatUrl(activeChat) + "/context", data => {
    const history = data.history.map(m => (m.role === "user" ? "You" : "Chat") + ": " + m.content).join(String.fromCharCode(10,10));
    const tools = data.toolList.map(tool => tool.name + " · " + tool.description).join(String.fromCharCode(10));
    const raw = JSON.stringify(data.raw, null, 2);
    pbody.innerHTML = '<div class="pcard trace"><h2>Chat context</h2><p class="trace-meta">' + esc(data.model + (data.harness === "lean" ? " · Lean harness" : "")) + '</p>' +
      '<div class="watch-switcher" role="group" aria-label="Context display">' +
      '<button type="button" data-context-mode="overview" aria-pressed="true">Overview</button>' +
      '<button type="button" data-context-mode="raw" aria-pressed="false">Raw context</button></div>' +
      '<div data-context-view="overview">' +
      tracePayload("Instructions", data.system) + tracePayload("Tools (" + data.toolList.length + ")", tools) +
      (data.memory ? tracePayload("Working memory", data.memory) : "") +
      tracePayload("Conversation (" + data.history.length + " messages)", history || null, "The chat is empty.") + '</div>' +
      '<div data-context-view="raw" hidden><p class="trace-meta">Current context assembled for the chat. Open a message timestamp to see that turn’s recorded requests.</p>' +
      tracePayload("JSON", raw) + '<button class="trace-copy" type="button" data-copy-context>Copy JSON</button></div>' +
      '</div>';
    for (const button of pbody.querySelectorAll("[data-context-mode]")) button.onclick = () => {
      for (const choice of pbody.querySelectorAll("[data-context-mode]")) choice.setAttribute("aria-pressed", String(choice === button));
      for (const view of pbody.querySelectorAll("[data-context-view]")) view.hidden = view.dataset.contextView !== button.dataset.contextMode;
    };
    const copy = pbody.querySelector("[data-copy-context]");
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText(raw); copy.textContent = "Copied"; }
      catch { copy.textContent = "Copy unavailable"; }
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
  const sent = await projectAction(deliveryUrl + "/" + project + "/chat", message);
  state.retry = null;
  state.status = sent?.probe ? "Sent · probe recorded" : "";
  if (selectedProject === project && !activeChat && chatText.value === text) chatText.value = "";
  await loadParallelChats();
  void loadDeliveryBoard();
}
function projectAgentAction(e) {
  const harness = e.target.closest("[data-chat-harness]");
  if (harness && activeChatData) {
    harness.disabled = true;
    void projectAction(thisChatUrl(activeChat) + "/harness", { lean:activeChatData.harness !== "lean" })
      .then(() => { agentMenu.hidePopover(); return loadParallelChat(); })
      .catch(error => { harness.disabled = false; harness.textContent = error.message; });
    return;
  }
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
  const link = e.target.closest("a[data-chat-changes]");
  if (!link || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
  e.preventDefault();
  if (!TASK_BOARD) agentMenu.hidePopover();
  openCommitDiff(link);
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
