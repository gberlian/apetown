# Russian overlay for the ARPE board

An optional local proxy in front of the ARPE board. It translates the visible interface into Russian and adds a dense dark theme. The board source is not changed, so ARPE updates install as usual.

- Run: `bun proxy.ts` with the board already running. The Russian board opens at `http://localhost:5196/board`; the board itself stays at `http://localhost:5195`.
- Settings: `BOARD_URL` (default `http://localhost:5195`), `OVERLAY_PORT` (default `5196`). The proxy listens on localhost only.
- Optional status badge items, shown only when set: `GUARD_PID_FILE` (pid file of a local check runner), `GATEWAY_URL` (a local agent gateway), `CLAUDE_SESSIONS_DIR` with `ARPE_RAYS` (to show whether a project agent is connected).
- Files: `ru.json` — interface labels; `ru-fragments.json` — rules for text the page assembles itself; `theme.css` — the theme (dense, dark, Claude Desktop–like colors); `theme.css` keeps the board layout as in the source; `overlay.js` — shared top bar, back/forward buttons, status badge, default chat width, optional Russian project names in `NAMES`; `exceptions.json` — English that is allowed to stay.
- Only HTML and JavaScript responses are translated. JSON, images and project documents pass through byte for byte; `Host` and `Origin` are rewritten so the board's own checks keep working.

## Test

`bun test.ts` checks that every dictionary key still exists in `board/src`, that no class, id, data attribute or fetch URL changes after translation, and that no visible English label is left untranslated. If a board is running at `BOARD_URL`, it also starts the proxy on a free port and checks the live pages (`TEST_RAY` picks the project page, default `demo`) and that board data passes unchanged.

## Updating after an ARPE release

Run `bun test.ts`: it lists new untranslated labels and stale keys. Add them to `ru.json` or `ru-fragments.json` and run the test again.

---

# Русская надстройка доски ARPE

Посредник перед доской ARPE: переводит видимый интерфейс на русский и добавляет плотную тёмную тему. Исходник доски не меняется, обновления ARPE ставятся как есть.

- Запуск: `bun proxy.ts` при работающей доске → русская доска на `http://localhost:5196/board`.
- Проверка: `bun test.ts` — словарь, неизменность идентификаторов, непереведённые подписи, живые страницы.
- После обновления ARPE: `bun test.ts` покажет новые и устаревшие строки — дописать `ru.json`.
