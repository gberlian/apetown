# Review: designer pull request #1 (Russian overlay)

Reviewed 2026-12-03 after `git fetch apetown`. Nothing was merged, rebased or pushed.

- PR commit: `c3d2ee7` "Add Russian overlay plugin for the board: translation proxy, dark theme, tests (#1)",
  author rvoowner, co-authors Dmitry (rusaved) and Claude, 2026-12-01.
- Where it lives: `c3d2ee7` itself is on `apetown/history-2026-12-01`. The branch `apetown/ru-overlay` holds
  `494c1f0`, the same change (same message without "(#1)") laid on a different base (`10a6a4b`). The
  nine plugin files are byte-identical in both (`git diff c3d2ee7 494c1f0 -- plugins` is empty).
- Our earlier merge: `d239281` "Designer layout with Russian localization" (2026-12-01) on `apetown/master`.

## Short answer to "how did you merge that PR when nothing from it changed"

The PR was never merged as files. It adds one self-contained folder, `plugins/ru-overlay/`, a separate proxy
that sits in front of the board. That folder is **not on master** (not on `apetown/master`, not on local
`master`). What we did in `d239281` was copy the PR's *content* (dictionary, phrase rules, stylesheet, top bar
with the sun) into the board itself under `board/src/`, rewritten, so the folder from the PR was not needed.
So the PR's ideas are on `apetown/master`, but none of its files are, and the PR's own commit is not in master's
history. If you look for `plugins/ru-overlay` on master, you see "nothing changed" — that is accurate.

One more thing found on the way: local `master` (a843f25) and `apetown/master` (d2e915a) have **no common
ancestor** in git (`git merge-base` finds none). Local `master` does not contain `d239281` at all; it has no
`board/src/ru.json`, no theme, no locale files. The designer layout exists only on `apetown/master` and on the
board's working branch `master-4`.

## What the PR contains

9 files, all **added** (no file changed or deleted), 1219 lines added, 0 removed (`git show --stat c3d2ee7`).

Note on the merge base: `git merge-base master c3d2ee7` is `6feae6a`, and `git diff 6feae6a...c3d2ee7` shows 29
files, but 20 of them come from the three commits *under* the PR (`fe11427`, `8f8941f`, `800f440`, Igor Berlenko,
2026-11-30: README walkthrough, docs/concepts.md, docs/installation.md, the club-page example and its
screenshots, docs/branding/apetown-sun.svg). Those are the owner's own docs commits, not the designer's PR.
The PR commit itself is only the nine files below.

| File | Status | Lines | Size |
|---|---|---|---|
| plugins/ru-overlay/README.md | added | +27 | 2.8 KB |
| plugins/ru-overlay/exceptions.json | added | +30 | 0.6 KB |
| plugins/ru-overlay/overlay.js | added | +138 | 8.3 KB |
| plugins/ru-overlay/proxy.ts | added | +184 | 10.9 KB |
| plugins/ru-overlay/ru-fragments.json | added | +154 | 4.6 KB |
| plugins/ru-overlay/ru.json | added | +268 | 15.0 KB |
| plugins/ru-overlay/sun.svg | added | +9 | 0.6 KB |
| plugins/ru-overlay/test.ts | added | +73 | 6.0 KB |
| plugins/ru-overlay/theme.css | added | +336 | 36.1 KB |

What each piece does:

- `proxy.ts` — a local HTTP proxy (default port 5196) in front of the board (default `http://localhost:5195`).
  It rewrites the visible English text in HTML pages to Russian, injects the theme and top bar, translates the
  `label` fields in project JSON, passes other data through byte for byte, and adds two extras: a
  `/__overlay/status` badge (board guard, agent gateway, whether a Claude session is attached) and a chat fix
  that re-inserts the owner's chat messages from `<ray>/plans/*-from-board-chat-*.md` notes.
- `ru.json` — 266 English → Russian labels. `ru-fragments.json` — 38 regex rules for text assembled at run time.
  `exceptions.json` — strings the test should not treat as untranslated.
- `theme.css` — the dense dark "Apetown" theme. `overlay.js` — top bar (sun, back/forward, same sections on every
  page), resizable chat width, status badge. `sun.svg` — the logo/favicon.
- `test.ts` — checks the dictionary against `board/src`, that ids/classes are untouched, that no English label is
  left, and (if a board is running) live pages through the proxy.
- `README.md` — how to start it.

## Already on master

Compared file by file against `apetown/master` (and `master-4`, which has the same files). Local `master` has
none of this.

| PR file | On apetown/master as | How much |
|---|---|---|
| ru.json | board/src/ru.json | All 266 keys present; 265 identical, 1 reworded ("Mission": PR "Миссия", master "Задача проекта"); master adds 71 more labels (337 total) |
| ru-fragments.json | board/src/ru-fragments.json | All 38 PR rules present unchanged; master has 63 |
| theme.css | board/src/apetown-theme.css | Same stylesheet, small edits (+23 / −7 lines) |
| overlay.js (top bar part) | board/src/apetown-chrome.js | Top bar rewritten to run inside the board; same sun, back/forward and sections |
| overlay.js (language part) / proxy.ts `translate` | board/src/locale-client.js + locale.ts | Translation now happens in the browser on interface text only, with an EN · RU switch, instead of a proxy rewriting pages |
| sun.svg | inlined in board/src/apetown-chrome.js; also docs/branding/apetown-sun.svg | Same drawing |
| test.ts | test/locale-theme.test.mjs (different, smaller test) | Ideas only |

`git diff master apetown/ru-overlay -- plugins/ru-overlay` and `git diff apetown/master apetown/ru-overlay --
plugins/ru-overlay` both show all 9 files as new (1219 lines): the folder itself is on neither master.

## Only on the PR branch

- **The proxy as a separate program** (`proxy.ts`): no board change at all, Russian pages on another port. Master
  replaced this approach with built-in localisation, so it is redundant there.
- **Status badge** (`/__overlay/status` in proxy.ts + overlay.js): shows whether the check guard, the agent gateway
  and a Claude session are alive. Not on master.
- **Owner chat messages restored** (`ownerTurns` in proxy.ts): re-inserts owner messages that the board drops,
  and hides the launcher's first English instruction. Not on master (master's `chat-send.ts` writes
  `<date>-from-board-chat.md`, a different file name than the proxy's pattern `...-from-board-chat-<hex>.md`, so
  even this piece would need adapting).
- **Resizable chat width** saved in localStorage (overlay.js). Not on master.
- **The dictionary test** (`test.ts`): staleness / untranslated-label / ids-unchanged checks. Master's test is
  lighter.
- `exceptions.json` and the plugin README (only meaningful with the proxy).
- Nothing else: no board source, no docs, no package changes, no CI changes.

## Does it run

`bun test.ts` in `plugins/ru-overlay` (bun, no board running, so the live part is skipped):

- On the PR's own tree (`c3d2ee7`): **fails, exit 1.** 3 PASS (dictionary keys all found, no empty
  translations, ids/classes untouched), 1 FAIL: 8 untranslated labels ("No option", "Retry saved answers",
  "Continue to domain discovery", "Submit", "View project plan", ...), live check SKIP.
- Copied onto today's `apetown/master` tree: **fails, exit 1.** 24 dictionary entries are stale (labels that no
  longer exist in board/src) and about 90 board labels are untranslated, because the board moved on since the PR.
- The proxy itself starts with `bun proxy.ts` (it only needs Bun, no dependencies), but it was not run against a
  live board here.

## Risks

- **Network:** the proxy only talks to `BOARD_URL` (localhost by default) and, if set, `GATEWAY_URL`; it listens on
  localhost only. No calls to outside services. It rewrites `Origin`/`Referer` headers to the board's own origin,
  which makes every request through the proxy look same-origin to the board — this weakens the board's CSRF-style
  origin check for anyone who can reach the proxy port. Acceptable on one machine, not on a shared network.
- **File access:** reads `CLAUDE_SESSIONS_DIR/*.json` and `<ARPE_RAYS>/<ray>/plans/*.md` (ray name is checked
  against `^[a-z][a-z0-9-]{0,63}$`, so no path escape).
- **Secrets:** none found (no tokens, keys or passwords). `exceptions.json` contains a placeholder
  `https://node.tailnet.ts.net` address — harmless sample, not a real host.
- **Large files:** none; biggest is theme.css at 36 KB, total about 85 KB.
- **Licence:** the repo has a LICENSE; the PR adds no licence headers or third-party code. Co-authors are an outside
  contributor (Dmitry/rusaved) and Claude; the content is original translation and CSS.
- **Maintenance:** the dictionary drifts as soon as board text changes (already 24 stale / ~90 missing), and there
  would be two Russian dictionaries (plugin and board/src) to keep in step.
- **History:** local `master` and `apetown/master` do not share history; decide which one is canonical before
  landing anything else.

## Recommendation

**Take part** — do not merge the PR as is; keep the folder skipped.

Reasons:
- The valuable part (dictionary, phrase rules, theme, top bar, sun) is **already on `apetown/master`**, built into
  the board and newer than the PR. Merging the proxy would add a second, outdated copy whose own test fails.
- **Take** only these small pieces, ported into board/src, if you want them: the status badge, the owner-chat
  restore (adapted to master's note file names), the resizable chat width, and the stricter dictionary checks from
  `test.ts` (stale keys, untranslated labels) as a board test.
- **Skip** `proxy.ts` as a running program, `exceptions.json`, the plugin README and `sun.svg` (all redundant).
- Separately: local `master` lacks the designer layout entirely; if local master is meant to be the product,
  `d239281` (or `apetown/master`) has to be brought over first — that, not the PR, is why "nothing changed" there.
