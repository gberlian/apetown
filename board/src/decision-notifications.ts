/** Pending decisions for the open project. */
export const NOTIFICATION_TAG = '<script defer src="/board/notifications.js"></script>';
export const NOTIFICATION_JS = String.raw`(() => {
  function replaceLayers(keep) {
    document.querySelectorAll("dialog[open]").forEach(dialog => { if (dialog !== keep) dialog.close(); });
    document.dispatchEvent(new Event("board-layer-replaced"));
  }
  if (window.HTMLDialogElement && HTMLDialogElement.prototype.showModal && !HTMLDialogElement.prototype.__boardSingleModal) {
    const showModal = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = function(...args) {
      replaceLayers(this);
      return showModal.apply(this, args);
    };
    HTMLDialogElement.prototype.__boardSingleModal = true;
  }

  const match = location.pathname.match(/^\/board\/p\/([^/?#]+)\/?$/);
  const header = document.getElementById?.("board-notification-header") || document.querySelector("nav.top, nav, header");
  const encodedProject = header?.dataset?.project || match?.[1];
  if (!encodedProject || !header || header.querySelector(".decision-notifications")) return;
  const project = decodeURIComponent(encodedProject);
  const container = document.createElement("div");
  container.className = "decision-notifications";
  container.hidden = !match;

  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("aria-label", "Pending decisions");
  button.setAttribute("aria-haspopup", "dialog");
  button.textContent = "🔔";

  const dialog = document.createElement("dialog");
  dialog.className = "decision-notification-dialog";
  dialog.setAttribute("aria-labelledby", "notification-title");
  const title = document.createElement("h2");
  title.id = "notification-title";
  title.textContent = "Decisions";
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "Close";
  close.addEventListener("click", () => dialog.close());
  const heading = document.createElement("header");
  heading.append(title, close);
  const items = document.createElement("div");
  items.setAttribute("aria-live", "polite");
  dialog.append(heading, items);
  container.append(button, dialog);
  header.append(container);
  const style = document.createElement("style");
  style.textContent = ".decision-notifications{margin-left:auto}.decision-notification-dialog{box-sizing:border-box;width:min(540px,calc(100vw - 32px));max-height:80vh;padding:20px;border:1px solid var(--rule);border-radius:12px;background:var(--row);color:var(--text);overflow:auto}.decision-notification-dialog::backdrop{background:#0008}.decision-notification-dialog header{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}.decision-notification-dialog h2{margin:0;font-size:22px}.decision-notification-dialog a{display:block;padding:12px 8px;border-top:1px solid var(--rule);color:inherit;overflow-wrap:anywhere}.decision-notification-dialog a:hover,.decision-notification-dialog a:focus-visible{background:var(--hover)}";
  document.head.append(style);

  let request = 0;
  async function refresh() {
    const current = ++request;
    try {
      const response = await fetch("/api/board/project/" + encodeURIComponent(project), { cache: "no-store" });
      if (!response.ok) throw Error("Decisions unavailable");
      const data = await response.json();
      if (current !== request) return;
      const decisions = (data.decisionInbox || []).filter(item => item.ray === project && item.decision &&
        (item.applicationPending || (item.state === "pending" && !item.answer)));
      button.textContent = decisions.length ? "🔔 " + decisions.length : "🔔";
      items.replaceChildren();
      for (const item of decisions) {
        const link = document.createElement("a");
        link.href = "/board/p/" + encodeURIComponent(project) + "?decision=" + encodeURIComponent(item.id);
        link.textContent = item.decision.title;
        link.addEventListener("click", event => {
          if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || !window.__openDecision) return;
          event.preventDefault();
          dialog.close();
          window.__openDecision(project, item.id);
        });
        items.append(link);
      }
      if (!decisions.length) items.textContent = "No pending decisions.";
    } catch {
      if (current === request) items.textContent = "Decisions unavailable. Close and reopen to retry.";
    }
  }
  button.addEventListener("click", () => {
    if (dialog.open) return;
    dialog.showModal();
    refresh();
  });
  document.addEventListener("decision-answered", refresh);
  refresh();
  setInterval(() => { if (!document.hidden && !container.hidden) refresh(); }, 60000);
})();`;

export function notificationScript(_lightweight = false): string {
  return NOTIFICATION_JS;
}
