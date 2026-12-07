/** The board's one "⋯" actions menu (owner 8 Dec: it opened on the wrong side, jumped into place and stayed open after
 * an outside click). Markup, everywhere on the board:
 *
 *   <details class="row-menu"><summary aria-label="Actions for …">⋯</summary><div>…buttons…<output></output></div></details>
 *
 * The panel is placed before it is first painted: fixed to the viewport, under the ⋯ and right-aligned with it (above it
 * when there is no room below), always inside the screen, so a scrolling lane never clips it. One menu is open at a time;
 * it closes on a click outside, on Escape (focus back on the ⋯), on a scroll outside it, and after one of its buttons
 * acted. An action that wants to show an error in the menu's <output> opens it again with rowMenu.open(details). */
export const ROW_MENU_CSS = `
.row-menu { position:relative; flex:none; }
.row-menu summary { list-style:none; cursor:pointer; padding:0 8px; border:1px solid var(--rule); border-radius:5px; color:var(--soft); line-height:20px; user-select:none; }
.row-menu summary::-webkit-details-marker { display:none; }
.row-menu summary:hover, .row-menu[open] summary { color:var(--text); border-color:var(--mute); }
.row-menu > div { position:fixed; z-index:50; display:grid; gap:2px; min-width:150px; max-width:min(320px,calc(100vw - 16px)); padding:4px; background:var(--card); border:1px solid var(--rule); border-radius:6px; box-shadow:0 8px 24px var(--shadow,#0006); transition:none; animation:none; }
.row-menu:not([data-placed]) > div { visibility:hidden; }
.row-menu > div :is(button,a) { display:block; background:none; border:0; padding:6px 8px; border-radius:4px; color:var(--text); font:inherit; text-align:start; text-decoration:none; cursor:pointer; }
.row-menu > div :is(button,a):hover, .row-menu > div :is(button,a):focus-visible { background:var(--hover); }
.row-menu > div :is(button,a):disabled { opacity:.55; cursor:default; }
.row-menu > div [hidden] { display:none; }
.row-menu output:empty { display:none; }
.row-menu output { color:var(--fail); font-size:12px; padding:2px 8px; }
`;

export const ROW_MENU_JS = `
const rowMenu = (() => {
  const GAP = 4, EDGE = 8;
  function place(menu) {
    const list = menu.querySelector(":scope > div");
    if (!list) return;
    const box = menu.querySelector("summary").getBoundingClientRect();
    const width = list.offsetWidth, height = list.offsetHeight;
    let left = box.right - width, top = box.bottom + GAP;
    if (top + height > innerHeight - EDGE && box.top - GAP - height >= EDGE) top = box.top - GAP - height;
    left = Math.min(Math.max(EDGE, left), innerWidth - EDGE - width);
    top = Math.min(Math.max(EDGE, top), innerHeight - EDGE - height);
    list.style.left = Math.round(left) + "px";
    list.style.top = Math.round(top) + "px";
    menu.dataset.placed = "";
  }
  function close(menu) {
    if (!menu) return;
    menu.open = false;
    delete menu.dataset.placed;
  }
  function closeAll(except) {
    for (const menu of document.querySelectorAll("details.row-menu[open]")) if (menu !== except) close(menu);
  }
  function open(menu) {
    closeAll(menu);
    menu.open = true;
    place(menu);
  }
  // The summary's click opens or closes the menu here, in the same task, so the panel is placed before the first paint
  // (the details element's own toggle event comes a task later, after a frame drawn in the wrong place).
  document.addEventListener("click", e => {
    const summary = e.target.closest?.("details.row-menu > summary");
    if (summary) {
      e.preventDefault();
      const menu = summary.parentElement;
      if (menu.open) close(menu); else open(menu);
      return;
    }
    const inside = e.target.closest?.("details.row-menu");
    if (!inside) { closeAll(); return; }
    // An action ran: the menu closes once its own handlers had the click.
    const act = e.target.closest("button,a");
    if (act && inside.querySelector(":scope > div")?.contains(act)) setTimeout(() => { if (inside.isConnected) close(inside); }, 0);
  }, true);
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    const menu = document.querySelector("details.row-menu[open]");
    if (!menu) return;
    e.preventDefault();
    e.stopPropagation();
    close(menu);
    menu.querySelector("summary").focus();
  }, true);
  document.addEventListener("scroll", e => {
    for (const menu of document.querySelectorAll("details.row-menu[open]")) if (!menu.contains(e.target)) close(menu);
  }, true);
  addEventListener("resize", () => closeAll());
  // A menu opened by script or by the keyboard (toggle without a click) is placed too.
  document.addEventListener("toggle", e => {
    const menu = e.target;
    if (menu.matches?.("details.row-menu") && menu.open && !("placed" in menu.dataset)) open(menu);
    if (menu.matches?.("details.row-menu") && !menu.open) delete menu.dataset.placed;
  }, true);
  return { open, close, closeAll, place };
})();
`;
