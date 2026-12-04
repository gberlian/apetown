/** Workspace chat controls share the planner's composer and tool inspector. */
export const PROJECT_CHAT_CLIENT = `
const chatListUrl = "/api/rays/" + encodeURIComponent(RAY) + "/chats";
const chatPicker = document.getElementById("workspace-chats");
const newChatButton = document.getElementById("new-chat");
const newChatDialog = document.getElementById("new-chat-dialog");
const newChatForm = newChatDialog.querySelector("form");
const parallelLog = document.getElementById("parallel-log");
const parallelMeta = document.getElementById("parallel-meta");
const parallelModel = document.getElementById("parallel-model");
const parallelModelLabel = document.getElementById("parallel-model-label");
const contextButton = document.getElementById("parallel-context");
const composerStates = new Map();
const parallelTools = new Map();
let parallelChats = [], activeChat = "", activeChatData = null, chatSignature = "";
let cardForNewChat = null, chatPickerSignature = "", parallelRequest = 0;
let workspaceModels;
const thisChatUrl = id => chatListUrl + "/" + encodeURIComponent(id);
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

function composerState(id = activeChat) {
  if (!composerStates.has(id)) composerStates.set(id, { text: "", status: "", error: false, sending: false, retry: null });
  return composerStates.get(id);
}
function paintComposer() {
  const state = composerState();
  chatStatus.textContent = state.status || (activeChatData?.busy ? "Working…" : "");
  chatStatus.classList.toggle("err", state.error);
  sendBtn.disabled = state.sending || (!!activeChat && (state.modelSaving || !activeChatData || activeChatData.busy));
}
async function loadParallelChats() {
  try {
    const response = await fetch(chatListUrl, { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    const activeCards = chats => JSON.stringify(chats.filter(chat => chat.running && chat.card).map(chat => chat.id).sort());
    const before = activeCards(parallelChats);
    parallelChats = data.chats || [];
    chatPicker.hidden = !(data.enabled || parallelChats.length);
    newChatButton.hidden = !data.enabled || P?.editEnabled === false;
    const signature = JSON.stringify(parallelChats);
    if (signature === chatPickerSignature) return;
    chatPickerSignature = signature;
    const options = [new Option("Planner", ""), ...parallelChats.map(chat => new Option(chat.title + (chat.busy ? " · Working" : ""), chat.id))];
    chatPicker.replaceChildren(...options);
    chatPicker.value = activeChat;
    if (before !== activeCards(parallelChats)) refreshBoardActivity();
    if (panelCard?.c && panelCard.id) drawCardChats();
  } catch {}
}
function selectWorkspaceChat(id) {
  composerState().text = chatText.value;
  activeChat = id;
  activeChatData = null;
  chatSignature = "";
  parallelRequest++;
  chatPicker.value = id;
  const isParallel = !!id;
  parallelLog.hidden = parallelMeta.hidden = parallelModelLabel.hidden = contextButton.hidden = !isParallel;
  parallelModel.disabled = true;
  parallelModel.removeAttribute("data-chat");
  parallelModel.replaceChildren(new Option("Workspace default", "default"));
  document.querySelector(".chat").classList.toggle("parallel-active", isParallel);
  chatText.value = composerState().text;
  chatText.placeholder = isParallel ? "Message this chat" : "Message the planner";
  chatText.setAttribute("aria-label", chatText.placeholder);
  parallelLog.innerHTML = isParallel ? '<p class="mute">Loading chat…</p>' : "";
  parallelMeta.replaceChildren();
  parallelTools.clear();
  try { sessionStorage.setItem("workspace-chat-" + RAY, id); } catch {}
  paintComposer();
  if (isParallel) void loadParallelChat();
}
chatPicker.onchange = () => selectWorkspaceChat(chatPicker.value);

async function loadParallelChat() {
  const id = activeChat;
  if (!id) return;
  const request = ++parallelRequest;
  try {
    const response = await fetch(thisChatUrl(id), { cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw Error("Could not load this chat.");
    const data = await response.json();
    if (request !== parallelRequest) return;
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
    const signature = JSON.stringify(data);
    if (signature === chatSignature) return;
    chatSignature = signature;
    drawParallelChat(data);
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
  const changesUrl = "/board/diff?" + new URLSearchParams({ repo: "rays/" + RAY, base: data.base, head: data.head || data.base });
  const brief = data.card ? (card ? '<button type="button" data-open-chat-card>' + esc(data.card.title) + '</button>' : '<span>' + esc(data.card.title) + '</span>') : "";
  replaceScrollContent(parallelMeta, brief + (data.head && data.head !== data.base ? '<a href="' + esc(changesUrl) + '" data-chat-changes>Review changes</a>' : "") +
    '<div class="checkout-location" tabindex="0" aria-label="Checkout path" data-scroll-key="checkout:' + esc(data.id) + '">Checkout <code>' + esc(data.checkout) + '</code></div>');
  parallelMeta.querySelector("[data-open-chat-card]")?.addEventListener("click", () => openCard(data.card.result, card.index));
  replaceScrollContent(parallelLog, data.turns.map(turn => {
    const ends = new Map(turn.events.filter(e => e.kind === "end").map(e => [e.id, e]));
    const activity = turn.events.filter(e => e.kind === "start").map(e => {
      const end = ends.get(e.id);
      return { name: e.title || e.name, tool: e.name, input: e.input, result: end?.output, ok: end ? !end.failed : null,
        startedAt: e.at, endedAt: end?.at, durationMs: end?.at && e.at ? Date.parse(end.at) - Date.parse(e.at) : null };
    });
    const tools = toolActivity({ activityId: "chat:" + turn.id, tools: activity }, parallelTools);
    const stamp = new Date(turn.endedAt || turn.at).toLocaleTimeString([], { hour:"2-digit", minute:"2-digit" });
    const meta = '<div class="turn-meta"><button class="tm" type="button" data-chat-turn="' + esc(turn.id) + '" title="Inspect this turn">' +
      esc(stamp) + ' · Details</button></div>';
    return '<div class="ex"><div class="turn owner"><div class="msg" data-scroll-key="message:owner:' + esc(turn.id) + '">' + chatMd(turn.text) + '</div></div>' +
      '<div class="turn session">' + meta + (tools || (turn.answer ? '<p class="mute no-tools">No tool calls recorded</p>' : "")) +
      (turn.answer ? '<div class="msg" data-scroll-key="message:reply:' + esc(turn.id) + '">' + chatMd(turn.answer) + '</div>' : "") +
      (turn.error ? '<p class="bad" role="status">' + esc(turn.error) + '</p>' : "") + '</div></div>';
  }).join("") || '<p class="mute">' + (data.card ? "Tell the chat how you’d like it to work on this card." : "Send a message to start this chat.") + '</p>');
  if (nearBottom) parallelLog.scrollTop = parallelLog.scrollHeight;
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
  const button = e.target.closest("button[data-chat-turn]");
  if (!button) return;
  const id = activeChat, turn = button.dataset.chatTurn;
  openChatInspection("Turn details", thisChatUrl(id) + "/turns/" + encodeURIComponent(turn), data => {
    pbody.innerHTML = turnTraceHtml(data);
    wireCopyReference("Message in " + RAY + " at " + plainTime(data.at));
  });
};
contextButton.onclick = () => {
  openChatInspection("Chat context", thisChatUrl(activeChat) + "/context", data => {
    const history = data.history.map(m => (m.role === "user" ? "You" : "Chat") + ": " + m.content).join(String.fromCharCode(10,10));
    const tools = data.toolList.map(tool => tool.name + " · " + tool.description).join(String.fromCharCode(10));
    pbody.innerHTML = '<div class="pcard trace"><h2>Chat context</h2><p class="trace-meta">' + esc(data.model) + '</p>' +
      tracePayload("Instructions", data.system) + tracePayload("Tools (" + data.toolList.length + ")", tools) +
      tracePayload("Conversation (" + data.history.length + " messages)", history || null, "The chat is empty.") +
      '</div>';
  });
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
function showNewChat(card) {
  cardForNewChat = card;
  newChatForm.elements.title.value = card?.title.slice(0, 160) || "";
  const model = newChatForm.elements.model;
  model.replaceChildren(new Option("Workspace default", "default"));
  newChatForm.querySelector("output").textContent = "";
  newChatDialog.showModal();
  void populateChatModels(model, "default").catch(() => {
    if (newChatDialog.open) newChatForm.querySelector("output").textContent = "Could not load other models.";
  });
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
    const response = await withPageToken(chatListUrl, JSON.stringify(body), AbortSignal.timeout(45000));
    const data = await response.json();
    if (!response.ok) throw Error(data.error || "Could not start the chat.");
    newChatDialog.close();
    if (cardForNewChat) closePanel();
    chatPicker.add(new Option(data.title, data.id));
    selectWorkspaceChat(data.id);
    chatText.focus();
    void loadParallelChats();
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
  state.status = "";
  if (activeChat === id) {
    activeChatData = { busy: true };
    await loadParallelChat();
  }
  void loadParallelChats();
}
parallelMeta.onclick = e => {
  const link = e.target.closest("a[data-chat-changes]");
  if (!link || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
  e.preventDefault();
  openCommitDiff(link);
};
async function restoreWorkspaceChat() {
  await loadParallelChats();
  let saved = "";
  try { saved = sessionStorage.getItem("workspace-chat-" + RAY) || ""; } catch {}
  if (!activeChat && parallelChats.some(chat => chat.id === saved)) selectWorkspaceChat(saved);
}
`;
