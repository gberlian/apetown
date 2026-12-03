/** Shared notification panel for every board header. */
export const NOTIFICATION_TAG = '<script defer src="/board/notifications.js"></script>';
export const NOTIFICATION_JS = String.raw`(() => {
  // Dialogs, detail panels and the notification menu share one visible layer.
  function replaceLayers(keep) {
    document.querySelectorAll('dialog[open]').forEach(d => { if (d !== keep) d.close(); });
    document.dispatchEvent(new Event("board-layer-replaced"));
    document.querySelectorAll('aside[role="dialog"],#pveil').forEach(d => { d.hidden = true; });
    document.querySelectorAll('.decision-notifications[open]').forEach(d => { if (d !== keep) d.open = false; });
  }
  if (window.HTMLDialogElement && HTMLDialogElement.prototype.showModal && !HTMLDialogElement.prototype.__boardSingleModal) {
    const original = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = function(...args) {
      replaceLayers(this);
      return original.apply(this,args);
    };
    HTMLDialogElement.prototype.__boardSingleModal=true;
  }
  const header = document.querySelector(location.pathname === "/board/decisions" ? ".decision-bar" : "#board-notification-header, nav.top, nav, header");
  if (!header || header.querySelector(".decision-notifications")) return;
  const style = document.createElement("style");
  style.textContent = ".decision-notifications summary::-webkit-details-marker{display:none}.decision-notifications{position:relative;margin-left:auto;z-index:25;color:var(--text)}.decision-notifications summary{list-style:none;cursor:pointer;white-space:nowrap}.decision-notifications .panel{position:absolute;right:0;top:100%;width:min(400px,90vw);max-height:65vh;overflow:auto;background:var(--row);border:1px solid var(--rule);padding:8px;box-shadow:0 8px 24px var(--shadow)}.decision-notifications .filters{display:flex;flex-wrap:wrap;gap:4px}.decision-notifications button{cursor:pointer;background:transparent;color:inherit;border:1px solid var(--rule);padding:5px}.decision-notifications button[aria-pressed=true]{background:var(--card)}.decision-notifications a{display:block;padding:8px;border-bottom:1px solid var(--rule);overflow-wrap:anywhere;white-space:normal}.decision-notifications small{display:block;color:var(--mute)}.decision-notifications b{color:var(--busy)}";
  document.head.append(style);
  const menu = document.createElement("details"); menu.className = "decision-notifications";
  const summary = document.createElement("summary"); summary.textContent = "🔔"; summary.setAttribute("aria-label", "Notifications");
  const panel = document.createElement("div"); panel.className = "panel";
  const filters = document.createElement("div"); filters.className = "filters"; filters.setAttribute("aria-label", "Notification filters");
  const readAll = document.createElement("button"); readAll.type = "button"; readAll.textContent = "Mark all read"; readAll.className = "mark-all-read";
  readAll.addEventListener("click", () => { loadSeen(); for (const row of rows.filter(x => !scope || x.ray === scope)) seen[row.key] = true; try { localStorage.setItem("board-notifications-read-v1",JSON.stringify(seen)); } catch {} render(); });
  const items = document.createElement("div"); items.className = "items"; panel.append(filters, readAll, items); menu.append(summary, panel); header.append(menu);
  const lightweight = window.__boardLightweightNotifications === true;
  const names = lightweight ? {all:"All", decisions:"Decisions"} : {all:"All", decisions:"Decisions", tasks:"Tasks", insights:"Insights", replies:"Replies"};
  let selected = "all", rows = [], failures = [];
  let seen = {};
  function loadSeen() {
    try { const value = JSON.parse(localStorage.getItem("board-notifications-read-v1") || "{}"); seen = value && typeof value === "object" ? value : {}; } catch {}
  }
  loadSeen();
  window.addEventListener("storage", e => { if (e.key === "board-notifications-read-v1" || e.key === null) { loadSeen(); render(); } });
  const unread = row => !seen[row.key];
  const scopeMatch = location.pathname.match(/^\/board\/p\/([^/?#]+)/); const scope = scopeMatch ? decodeURIComponent(scopeMatch[1]) : "";
  function render() {
    const mine = rows.filter(x => !scope || x.ray === scope);
    const total = mine.filter(unread).length;
    readAll.disabled = total === 0;
    summary.textContent = "🔔 "; const badge = document.createElement("b"); badge.textContent = String(total); summary.append(badge);
    filters.replaceChildren(...Object.keys(names).map(type => {
      const b = document.createElement("button"); b.type = "button"; b.textContent = names[type] + " (" + mine.filter(x => (type === "all" || x.type === type) && unread(x)).length + ")";
      b.setAttribute("aria-pressed", String(selected === type)); b.addEventListener("click", () => { selected = type; render(); }); return b;
    }));
    const visible = mine.filter(x => unread(x) && (selected === "all" || x.type === selected));
    items.replaceChildren(...visible.map(x => {
      const a = document.createElement("a"); a.href = x.href; a.textContent = x.ray + " · " + x.title;
      const detail = document.createElement("small"); detail.textContent = names[x.type] + (x.date ? " · " + x.date : "") + (unread(x) ? " · Unread" : ""); a.append(detail);
      a.addEventListener("click", e => {
        loadSeen(); seen[x.key] = true; try { localStorage.setItem("board-notifications-read-v1", JSON.stringify(seen)); } catch {}
        menu.open = false;
        replaceLayers(null);
        if (x.type === "decisions" && window.__openDecision && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && (!e.button || e.button === 0)) { e.preventDefault(); window.__openDecision(x.ray, x.id); }
        render();
      }); return a;
    }));
    if (!visible.length) { const empty = document.createElement("p"); empty.textContent = "No notifications"; items.append(empty); }
    if (failures.length) { const error = document.createElement("p"); error.textContent = "Some notifications unavailable: " + failures.join(", "); items.append(error); }
  }
  let refreshId = 0;
  // 1 Dec: every page load (and every answered decision) fetched the full detail of every project at once, which
  // kept the board busy for tens of seconds. A project page needs only its own project; elsewhere the projects are
  // fetched one after another.
  async function refresh() {
    const request = ++refreshId, next = [], errors = [];
    if (lightweight) {
      try {
        const [d, w] = await Promise.all(["/api/decisions", "/api/board/shared/waiting"].map(async url => {
          const response = await fetch(url, {cache:"no-store"}); if (!response.ok) throw Error(url); return response.json();
        }));
        if (request !== refreshId) return;
        if (!Array.isArray(d.items) || !Array.isArray(w.projects)) throw Error("Invalid notification response");
        const board = new Set(w.projects);
        for (const x of d.items) if ((x.state === "pending" || x.applicationPending) && x.decision && board.has(x.ray)) next.push({type:"decisions",key:"decision:"+x.ray+":"+x.id,ray:x.ray,id:x.id,title:x.decision.title,date:x.decision.createdAt,href:x.card || x.decision.questions ? "/board/p/"+encodeURIComponent(x.ray)+"?decision="+encodeURIComponent(x.id) : "/board/decisions?ray="+encodeURIComponent(x.ray)+"&id="+encodeURIComponent(x.id)});
        rows = next.sort((a,b)=>String(b.date || "").localeCompare(String(a.date || ""))); failures = [];
        loadSeen(); const live = new Set(rows.map(r=>r.key)); let pruned = false;
        for (const key of Object.keys(seen)) if (key.startsWith("decision:") && !live.has(key)) { delete seen[key]; pruned = true; }
        if (pruned) try { localStorage.setItem("board-notifications-read-v1", JSON.stringify(seen)); } catch {}
      } catch { if (request !== refreshId) return; failures = ["decisions"]; }
      render(); return;
    }
    try {
      const r = await fetch("/api/decisions", {cache:"no-store"}); if (!r.ok) throw Error(); const data = await r.json();
      for (const x of data.items.filter(x => (x.state === "pending" || x.applicationPending) && x.decision)) next.push({type:"decisions",key:"decision:"+x.ray+":"+x.id,ray:x.ray,id:x.id,title:x.decision.title,date:x.decision.createdAt,href:x.card || x.decision.questions ? "/board/p/"+encodeURIComponent(x.ray)+"?decision="+encodeURIComponent(x.id) : "/board/decisions?ray="+encodeURIComponent(x.ray)+"&id="+encodeURIComponent(x.id)});
    } catch { errors.push("decisions"); next.push(...rows.filter(x=>x.type === "decisions")); }
    try {
      const projects = scope ? [{ray:scope}] : (await (async () => { const r = await fetch("/api/board/projects", {cache:"no-store"}); if (!r.ok) throw Error(); return (await r.json()).projects; })());
      const results = [];
      for (const p of projects) {
        if (request !== refreshId) return;
        try { const response = await fetch("/api/board/project/"+encodeURIComponent(p.ray), {cache:"no-store"}); if (!response.ok) throw Error(); results.push(await response.json()); }
        catch { errors.push(p.ray); }
      }
      for (const p of results.filter(Boolean)) {
        const project = "/board/p/"+encodeURIComponent(p.ray);
        for (const result of p.results || []) for (const c of result.cards || []) if (c.column === "done") next.push({type:"tasks",key:"task:"+p.ray+":"+result.id+":"+c.index+":"+c.text,ray:p.ray,title:c.text,href:project+"#card="+result.id+"."+c.index+"&tab=0"});
        for (const i of p.library?.insights || []) next.push({type:"insights",key:"insight:"+i.path,ray:p.ray,title:i.title,date:i.date,href:"/board/doc?path="+encodeURIComponent(i.path)});
        for (const h of p.handoffs || []) if (["done","applied","unapplied-late","done-zip-missing"].includes(h.state)) next.push({type:"replies",key:"reply:"+p.ray+":"+h.name+":"+(h.finishedAt || h.state),ray:p.ray,title:h.name,date:h.finishedAt,href:project+"?job="+encodeURIComponent(h.name)});
      }
      for (const ray of errors) next.push(...rows.filter(x=>x.ray === ray && x.type !== "decisions"));
    } catch { errors.push("projects"); next.push(...rows.filter(x=>x.type !== "decisions")); }
    if (request !== refreshId) return;
    rows = next.sort((a,b)=>String(b.date || "").localeCompare(String(a.date || ""))); failures = errors; render();
  }
  document.addEventListener("click", e=>{const path = e.composedPath ? e.composedPath() : [e.target]; if (!path.includes(menu) && !menu.contains(e.target) && !(e.target.closest && e.target.closest("aside.panel, dialog"))) menu.open=false;});
  document.addEventListener("decision-answered", refresh);
  summary.addEventListener("click", () => { if (!menu.open) replaceLayers(menu); });
  menu.addEventListener("toggle",()=>{if(menu.open){replaceLayers(menu);refresh();}});
  refresh();
  if (lightweight) setInterval(() => { if (document.visibilityState !== "hidden") refresh(); }, 60000);
})();`;

export function notificationScript(lightweight = false): string { return `window.__boardLightweightNotifications=${lightweight};\n` + NOTIFICATION_JS; }
