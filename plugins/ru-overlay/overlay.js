/* ARPE · наша верхняя панель в духе Claude: солнце, стрелки «назад / вперёд», одинаковые разделы на всех страницах,
   значок состояния. Код автора не меняем: только добавляем элементы и помечаем страницу для темы. */
(function () {
  var P = location.pathname.replace(/\/+$/, "") || "/";
  var page = /^\/board\/p\//.test(P) ? "project"
    : (P === "/board" || P === "/board/projects" || P === "/board/all") ? "list"
    : P.indexOf("/board/decisions") === 0 ? "decisions"
    : P.indexOf("/board/docs") === 0 ? "docs"
    : P.indexOf("/board/doc") === 0 ? "doc"
    : P.indexOf("/board/stats") === 0 ? "stats"
    : P.indexOf("/board/sharing") === 0 ? "sharing" : "other";
  document.documentElement.setAttribute("data-arpe-page", page);
  var ray = (P.match(/^\/board\/p\/([a-z][a-z0-9-]*)/) || [])[1] || "";

  // 1. Верхняя панель. У страниц без своей — общая; своя вторая строка (фильтры документов) остаётся под ней.
  var nav = document.querySelector("nav.top");
  if (!nav) {
    nav = document.createElement("nav");
    nav.className = "top arpe-top";
    nav.innerHTML = '<a href="/board">Проекты</a><a href="/board/decisions">Решения</a><a href="/board/docs">Документы</a>' +
      '<a href="/board/stats">Статистика</a><span class="grow"></span><a href="/board/sharing">Общий доступ</a>';
    document.body.insertBefore(nav, document.body.firstChild);
    var cur = nav.querySelector('a[href="' + (page === "list" ? "/board" : P) + '"]');
    if (cur) cur.setAttribute("aria-current", "page");
  }
  nav.classList.add("arpe-nav");

  // 2. Солнце и стрелки слева, как в Claude.
  if (!nav.querySelector(".arpe-lead")) {
    var chev = function (d) {
      return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
    };
    var lead = document.createElement("span");
    lead.className = "arpe-lead";
    lead.innerHTML = '<a class="arpe-brand" href="/board" title="Все проекты" aria-label="Все проекты"><img src="/__overlay/sun.svg" alt="" width="30" height="30"></a>' +
      '<button type="button" class="arpe-arrow" id="arpe-back" title="Назад" aria-label="Назад">' + chev("M15 5l-7 7 7 7") + "</button>" +
      '<button type="button" class="arpe-arrow" id="arpe-fwd" title="Вперёд" aria-label="Вперёд">' + chev("M9 5l7 7-7 7") + "</button>";
    nav.insertBefore(lead, nav.firstChild);
    var back = lead.querySelector("#arpe-back"), fwd = lead.querySelector("#arpe-fwd");
    back.addEventListener("click", function () { history.back(); });
    fwd.addEventListener("click", function () { history.forward(); });
    var nv = window.navigation;
    var upd = function () {
      if (nv && "canGoBack" in nv) { back.disabled = !nv.canGoBack; fwd.disabled = !nv.canGoForward; }
    };
    upd();
    if (nv && nv.addEventListener) nv.addEventListener("currententrychange", upd);
    window.addEventListener("pageshow", upd);
  }

  // 2б. Русское имя проекта: эмодзи и имя, рядом тусклое служебное имя ray. Только проекты из списка NAMES.
  // Только проекты из этого списка; у пилотов и демо ничего не меняется.
  var NAMES = {};  // пример: { demo: { emoji: "🧭", ru: "Демо" } }
  var label = function (el, ray) {
    var n = NAMES[ray];
    if (!n || !el || el.querySelector(".arpe-ru")) return;
    var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    var node;
    while ((node = walker.nextNode())) {
      if (node.nodeValue.trim() !== ray) continue;
      var box = document.createElement("span");
      box.className = "arpe-name";
      box.innerHTML = '<span class="arpe-emoji">' + n.emoji + '</span><span class="arpe-ru">' + n.ru + '</span><span class="arpe-id">' + ray + "</span>";
      node.parentNode.replaceChild(box, node);
      return;
    }
  };
  // Список проектов и меню проекта рисует скрипт страницы позже надстройки — подписываем и после перерисовки.
  var rayNow = (location.pathname.match(/^\/board\/p\/([a-z][a-z0-9-]*)/) || [])[1];
  var relabel = function () {
    document.querySelectorAll(".prow .name").forEach(function (el) {
      var row = el.closest(".prow");
      if (row && row.dataset.ray) label(el, row.dataset.ray);
    });
    var pickName = document.querySelector("#pick-name");
    if (pickName && rayNow) label(pickName, rayNow);
    document.querySelectorAll(".pick-menu a[href^='/board/p/']").forEach(function (a) {
      var r = decodeURIComponent(a.getAttribute("href").slice(9));
      label(a, r);
    });
  };
  relabel();
  if (window.MutationObserver) new MutationObserver(relabel).observe(document.body, { childList: true, subtree: true, characterData: true });

  // 2в. Ширина чата по умолчанию ~35% окна. Исходная доска хранит ширину в пикселях,
  // поэтому её сохранённое значение переводим в проценты один раз — при первой загрузке.
  (function () {
    var proj = document.querySelector(".proj");
    if (!proj) return;
    var key = "arpe-chat-width-pct";
    var pct = Number(localStorage.getItem(key));
    if (!pct || pct < 20 || pct > 70) pct = 35;
    var saved = localStorage.getItem("board-chat-width");
    if (saved && !localStorage.getItem(key)) {
      // сохраняем ширину исходной доски в процентах от текущего окна, чтобы не терять подгонку
      pct = Math.min(70, Math.max(20, Math.round(Number(saved) / innerWidth * 100)));
      localStorage.setItem(key, String(pct));
    }
    proj.style.setProperty("--chatw", pct + "%");
    var grip = document.getElementById("chat-resize");
    if (!grip) return;
    grip.addEventListener("pointerup", function () {
      var w = Math.round(document.querySelector(".chat").getBoundingClientRect().width);
      var p2 = Math.min(70, Math.max(20, Math.round(w / innerWidth * 100)));
      localStorage.setItem(key, String(p2));
      localStorage.setItem("board-chat-width", String(w));
    });
  })();

  // 3. Значок состояния — слева от «общий доступ».
  var el = document.createElement("span");
  el.id = "arpe-status";
  el.tabIndex = 0;
  el.innerHTML = '<span class="b">проверяю…</span><div class="pop"></div>';
  // Справа, в начале правой группы (как служебные значки Claude), иначе — перед «Общий доступ».
  var grow = nav.querySelector(":scope > .grow");
  var anchor = grow ? grow.nextSibling : nav.querySelector('a[href="/board/sharing"]');
  if (anchor) anchor.parentNode.insertBefore(el, anchor); else nav.appendChild(el);

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }
  function tick() {
    fetch("/__overlay/status?ray=" + encodeURIComponent(ray), { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (s) {
      var bad = s.items.filter(function (i) { return !i.ok; });
      el.className = bad.length ? "warn" : "ok";
      el.querySelector(".b").textContent = bad.length ? ("Проблем: " + bad.length) : "Всё в порядке";
      el.querySelector(".pop").innerHTML = "<ul>" + s.items.map(function (i) {
        return "<li" + (i.ok ? "" : ' class="bad"') + ">" + esc(i.text) + "</li>";
      }).join("") + "</ul>";
    }).catch(function () {
      el.className = "warn";
      el.querySelector(".b").textContent = "Нет связи с надстройкой";
    });
  }
  tick();
  setInterval(tick, 20000);
})();
