/* Apetown top bar (designer layout): the sun and back / forward arrows on the left, the same sections on every page,
   the page kind on <html data-arpe-page> for the theme, and a chat column of about a third of the window.
   Only adds elements; the board's own markup and data are untouched. Styled by the Apetown theme only. */
(function () {
  function start() {
    var P = location.pathname.replace(/\/+$/, "") || "/";
    var page = /^\/board\/p\//.test(P) ? "project"
      : (P === "/board" || P === "/board/projects" || P === "/board/all" || P === "/") ? "list"
      : P.indexOf("/board/decisions") === 0 ? "decisions"
      : P.indexOf("/board/docs") === 0 ? "docs"
      : P.indexOf("/board/doc") === 0 ? "doc"
      : P.indexOf("/board/stats") === 0 ? "stats"
      : P.indexOf("/board/sharing") === 0 ? "sharing" : "other";
    document.documentElement.setAttribute("data-arpe-page", page);

    var nav = document.querySelector("nav.top");
    if (!nav) {
      nav = document.createElement("nav");
      nav.className = "top arpe-top";
      nav.innerHTML = '<a href="/board">Projects</a><a href="/board/decisions">Decisions</a><a href="/board/docs">Documents</a>' +
        '<a href="/board/stats">Statistics</a><span class="grow"></span><a href="/board/sharing">Sharing</a>';
      document.body.insertBefore(nav, document.body.firstChild);
      var cur = nav.querySelector('a[href="' + (page === "list" ? "/board" : P) + '"]');
      if (cur) cur.setAttribute("aria-current", "page");
    }
    nav.classList.add("arpe-nav");

    if (!nav.querySelector(".arpe-lead")) {
      var chev = function (d) {
        return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
      };
      var sun = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g stroke="#F4A259" stroke-width="6.5" stroke-linecap="round"><line x1="32" y1="3.5" x2="32" y2="12"/><line x1="32" y1="52" x2="32" y2="60.5"/><line x1="3.5" y1="32" x2="12" y2="32"/><line x1="52" y1="32" x2="60.5" y2="32"/><line x1="11.8" y1="11.8" x2="17.9" y2="17.9"/><line x1="46.1" y1="46.1" x2="52.2" y2="52.2"/><line x1="11.8" y1="52.2" x2="17.9" y2="46.1"/><line x1="46.1" y1="17.9" x2="52.2" y2="11.8"/></g><circle cx="32" cy="32" r="13.5" fill="#F4A259"/></svg>');
      var lead = document.createElement("span");
      lead.className = "arpe-lead";
      lead.innerHTML = '<a class="arpe-brand" href="/board" title="All projects" aria-label="All projects"><img src="' + sun + '" alt="" width="30" height="30"></a>' +
        '<button type="button" class="arpe-arrow" id="arpe-back" title="Back" aria-label="Back">' + chev("M15 5l-7 7 7 7") + "</button>" +
        '<button type="button" class="arpe-arrow" id="arpe-fwd" title="Forward" aria-label="Forward">' + chev("M9 5l7 7-7 7") + "</button>";
      nav.insertBefore(lead, nav.firstChild);
      var back = lead.querySelector("#arpe-back"), fwd = lead.querySelector("#arpe-fwd");
      back.addEventListener("click", function () { history.back(); });
      fwd.addEventListener("click", function () { history.forward(); });
      var nv = window.navigation;
      var upd = function () { if (nv && "canGoBack" in nv) { back.disabled = !nv.canGoBack; fwd.disabled = !nv.canGoForward; } };
      upd();
      if (nv && nv.addEventListener) nv.addEventListener("currententrychange", upd);
      window.addEventListener("pageshow", upd);
    }

    // Chat column: about a third of the window by default; a width the owner dragged is kept as a share of the window.
    var proj = document.querySelector(".proj");
    if (proj) {
      var key = "arpe-chat-width-pct", pct = 35;
      try {
        pct = Number(localStorage.getItem(key)) || 35;
        var saved = localStorage.getItem("board-chat-width");
        if (saved && !localStorage.getItem(key)) { pct = Math.round(Number(saved) / innerWidth * 100); localStorage.setItem(key, String(pct)); }
      } catch (e) {}
      if (pct < 20 || pct > 70) pct = 35;
      if (document.documentElement.getAttribute("data-board-theme") === "Apetown") proj.style.setProperty("--chatw", pct + "%");
      var grip = document.getElementById("chat-resize");
      if (grip) grip.addEventListener("pointerup", function () {
        var chat = document.querySelector(".chat"); if (!chat) return;
        var w = Math.round(chat.getBoundingClientRect().width);
        try { localStorage.setItem(key, String(Math.min(70, Math.max(20, Math.round(w / innerWidth * 100))))); } catch (e) {}
      });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
