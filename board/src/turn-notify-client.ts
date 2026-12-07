/** Owner 7 Dec: browser notifications when an agent turn ends, or its checks fail, in any project of the open
 * workspace, while the board tab is hidden or another chat is on screen. Title: the project; body: the reply's first
 * line or "2 checks failed"; a click focuses the tab and opens that chat at that turn. Permission is asked on the
 * first press of the bell in the top bar (never on load); the bell then switches them on and off (kept per browser).
 * Phones: a Home Screen app has no Notification constructor, so the service worker shows them. */
export const NOTIFY_BELL = `<button type="button" class="notify-bell" id="notify-bell" aria-pressed="false" aria-label="Notifications" title="Notifications"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/><path class="notify-slash" d="M4 4l16 16"/></svg></button>`;

export const NOTIFY_CSS = `
nav.top .notify-bell { margin-left:auto; display:inline-grid; place-items:center; width:30px; height:30px; padding:0; border:1px solid var(--rule); border-radius:4px; background:transparent; color:var(--soft); cursor:pointer; }
nav.top .notify-bell:hover { color:var(--text); }
nav.top .notify-bell[aria-pressed="true"] { color:var(--text); }
nav.top .notify-bell[aria-pressed="true"] .notify-slash { display:none; }
`;

export const NOTIFY_CLIENT = `
// Browser notifications for turn ends and failed checks (see turn-notify-client.ts).
const notifyBell = document.getElementById("notify-bell");
const NOTIFY_KEY = "apetown-notify";
const notifySeen = new Map();
let notifyTimer = 0, notifyPrimed = false;
const notifySupported = () => "Notification" in window;
const notifyOn = () => notifySupported() && Notification.permission === "granted" && localStorage.getItem(NOTIFY_KEY) === "on";
function paintNotifyBell() {
  if (!notifyBell) return;
  const on = notifyOn(), denied = notifySupported() && Notification.permission === "denied";
  notifyBell.setAttribute("aria-pressed", String(on));
  notifyBell.title = !notifySupported() ? "Notifications need this board added to the Home Screen"
    : denied ? "Notifications are blocked in this browser's site settings" : on ? "Notifications on" : "Notifications off";
}
function chatOnScreen(id) {
  if (document.visibilityState !== "visible" || VIEW !== "project" || projectDetail !== "chat" || activeChat !== id) return false;
  return !matchMedia("(max-width:900px)").matches || workspaceLayout.classList.contains("agents-view");
}
async function showTurnNotice(chat, body, turn) {
  const title = deliveryData?.projects?.find(item => item.id === chat.projectId)?.title || chat.title || RAY;
  const data = { ray: RAY, chat: chat.id, project: chat.projectId || "", turn };
  const options = { body, tag: "turn-" + chat.id + "-" + turn, data };
  try {
    const shown = new Notification(title, options);
    shown.onclick = () => { window.focus(); shown.close(); openTurnNotice(data); };
    return;
  } catch {}
  // Android and Home Screen apps on iPhone: only the service worker may show one.
  try { await (await navigator.serviceWorker?.ready)?.showNotification(title, options); } catch {}
}
function openTurnNotice(data) {
  if (!data?.chat || data.ray !== RAY) return;
  if (VIEW !== "project") showView("project", true);
  if (data.project && data.project !== selectedProject && typeof changeDeliveryProject === "function") changeDeliveryProject(data.project);
  openBoardAgent(data.chat, data.turn || "");
}
async function pollTurnNotices() {
  if (!notifyOn()) return;
  let chats;
  try { chats = (await (await fetch(chatListUrl, { cache:"no-store" })).json()).chats || []; } catch { return; }
  for (const chat of chats) {
    if (!chat.projectId && !TASK_BOARD) continue;
    const was = notifySeen.get(chat.id) || {}, now = { ended: chat.ended?.turn || "", checks: chat.checks?.turn || "" };
    notifySeen.set(chat.id, now);
    if (!notifyPrimed || chatOnScreen(chat.id)) continue;
    if (now.checks && now.checks !== was.checks && chat.checks.failed > 0) {
      const n = chat.checks.failed;
      void showTurnNotice(chat, n + (n === 1 ? " check failed" : " checks failed"), now.checks);
    } else if (now.ended && now.ended !== was.ended) {
      void showTurnNotice(chat, chat.ended.line || "Turn ended", now.ended);
    }
  }
  notifyPrimed = true;
}
function startTurnNotices() {
  clearInterval(notifyTimer);
  notifySeen.clear(); notifyPrimed = false;
  paintNotifyBell();
  if (!notifyOn()) return;
  void pollTurnNotices();
  notifyTimer = setInterval(pollTurnNotices, 10000);
}
notifyBell?.addEventListener("click", async () => {
  if (!notifySupported()) { paintNotifyBell(); return; }
  if (Notification.permission === "default") {
    const answer = await Notification.requestPermission().catch(() => "default");
    localStorage.setItem(NOTIFY_KEY, answer === "granted" ? "on" : "off");
  } else if (Notification.permission === "granted") {
    localStorage.setItem(NOTIFY_KEY, notifyOn() ? "off" : "on");
  }
  startTurnNotices();
});
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/board/sw.js", { scope: "/board/" }).catch(() => {});
  navigator.serviceWorker.addEventListener("message", event => { if (event.data?.openTurn) openTurnNotice(event.data.openTurn); });
}
// A notification clicked with no board open starts one at ?chat=<id>&turn=<id>.
(() => {
  const q = new URLSearchParams(location.search), chat = q.get("chat");
  if (!chat) return;
  const data = { ray: RAY, chat, turn: q.get("turn") || "", project: q.get("project") || "" };
  history.replaceState(history.state, "", location.pathname);
  let tries = 0;
  const wait = setInterval(() => {
    if (++tries > 40 || (deliveryData && parallelChats.some(item => item.id === chat))) { clearInterval(wait); if (tries <= 40) openTurnNotice(data); }
  }, 250);
})();
if (notifyBell) startTurnNotices();
`;

/** The minimum for a Home Screen app: a manifest and a service worker that shows notifications and routes a click
 * back to the board's open tab (or opens one at that chat and turn). It caches nothing. */
export const boardManifest = (ray: string) => JSON.stringify({
  name: "Apetown", short_name: "Apetown", start_url: /^[a-z0-9-]+$/.test(ray) ? "/board/p/" + ray : "/board/projects",
  scope: "/board/", display: "standalone", background_color: "#141414", theme_color: "#141414",
  icons: [{ src: "/board/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
});
/** Head tags of a workspace page for the Home Screen app. */
export const appHead = (ray: string) => '<link rel="manifest" href="/board/manifest.webmanifest?ray=' + encodeURIComponent(ray) + '">' +
  '<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">' +
  '<meta name="theme-color" content="#141414"><link rel="apple-touch-icon" href="/board/icon.svg">';
export const BOARD_ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#141414"/><circle cx="32" cy="32" r="12" fill="#8fd19e"/></svg>`;
export const BOARD_SW = `self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
self.addEventListener("notificationclick", event => {
  const data = event.notification.data || {};
  event.notification.close();
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const tab = tabs.find(c => new URL(c.url).pathname === "/board/p/" + encodeURIComponent(data.ray || ""));
    if (tab) { await tab.focus(); tab.postMessage({ openTurn: data }); return; }
    const q = new URLSearchParams({ chat: data.chat || "", turn: data.turn || "", project: data.project || "" });
    await self.clients.openWindow("/board/p/" + encodeURIComponent(data.ray || "") + "?" + q);
  })());
});
`;
