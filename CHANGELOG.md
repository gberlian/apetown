# Changelog

## Unreleased

- Board fixes from the live board. The agent has the tools a Claude Code session has: cards (add, mark, list, Now line), **ask_decision** (a real question with option buttons in the Decisions tab and the bell; the answer reaches the agent at once), insights, a status document (`.board/status.md`) it rewrites every turn as its memory, notes to other projects, a git-ignored scratch folder, `web_fetch`, `view_image`, `screenshot` (uses Chrome, Chromium or Edge if one is installed, else says so) and background jobs. Every turn runs in its own Bun process, so the board never freezes; messages taken by a lost turn come back. Wake ticks keep two worker tasks running. Chat: your message shows at once and stays while the agent works, folded items open on click, decision ids link, tool calls have plain titles, and the context figure shows the last request. The decision window opens at once and closes on Submit. Sending never hangs (25 s limit, text kept). Request caching and background git reads keep pages fast.
- The installer no longer creates an agent-less demo project. The board answers on the numeric loopback address as well as `localhost`. New projects get a local git identity (the machine's own, else "Apetown agent") so the agent's commits work. The Workers tab reads the install's home folder.
- New project asks for a name, your vision (a long text box), its purpose (a text box) and Claude or Codex; Create tests the connection itself. Decision ids in the chat open the decision window in place. Under the chat, Pause is the only button; beside it the agent's context size and today's cost at API prices.

- Designer layout with Russian localization, built into the board instead of a separate proxy. The **Apetown** theme (the designer's dense dark look: sun and back/forward arrows in the top bar, Claude-like chat column, round status markers on plan columns) is the default; **Dark** and **Light** stay in Settings. Every page has an **EN · RU** switch in the top bar; Russian covers the interface from the designer's dictionary and phrase rules, while project text and chat stay as written. Narrow screens get one column.
- README opens with the logo, promise, badges and a quick start, and describes the built-in agent.

- Switch the agent harness to jsx-ai. A project with `.board/harness.json` (`{"provider":"claude"|"codex","auth":"oauth"|"apikey","model":"..."}`) is worked by the board itself: each turn starts from the board state (README, GOALS.md, newest resume note, open decisions, recent turns), combines every queued message, answered decision and hourly wake tick into one message, and runs file, edit and command tools inside the project folder. Turns are recorded in `.board/harness/turns.jsonl`; the chat shows them with tools, timings and cost. Pause stops wake ticks; the model picker writes the project's harness model. Requires Bun.
- New projects from the board's **+ project** dialog pick Claude (Claude Code login or API key) or Codex (Codex CLI login), test the connection, then start with a seeded GOALS.md, a git repository and the first harness turn. Projects without `harness.json` keep note-based chat.
- jsx-ai `^0.22.0` comes from npm as the board's one dependency (`board/package.json`); the installer runs `bun install --production` (or `npm install`) in the installed board folder.
- Port the owner's board since the last sync: Notes, Plans, Insights and Decisions tabs from one summary function, Repos and Services tabs, worker tasks (`plan_task`/`apply_task`) with Input/Validation/Output/Diff card tabs, themes (colours, fonts and size, Dark and Light presets, saved custom themes) and a notification list for decisions, finished tasks, insights and replies.

- Rewrite the README entry point with the illustrated board, recorded walkthrough and first-project commands. Publish the illustrated ARPE, simply reader’s path and chapters; add Show HN and X drafts for owner approval.

- Port the owner’s project list, RPM project page, file-chip cards, card output tabs and Check service to the managed kit. Automatically check all local projects at ten-minute intervals, including inactive ones.
- Make `arpe` the primary command; retain `ray` as a compatibility wrapper with a one-line stderr notice. Preserve existing settings, projects, and sharing credentials on reinstall.
- Default machine integrations to off and hide their controls. Retain the separate invitation-scoped sharing listener.

- Port company invitations, scoped viewer/editor pages, publication allowlists, revocation and remote company connections. Add persistent `arpe share start`, `arpe share PROJECT` and `arpe share stop`. Keep the guest listener separate from the owner router.
- Label Result/Purpose/Plan, add Notes/Plans/Changes, clamped transcript chat with long-reply exports, and durable cross-project notes.
- Add Dismiss to the decision inbox; support both flat and pending/answered decision files while preserving the arpe-demo answer protocol.
- Add local stats and optional read-only prompt-proxy usage. No proxy is required.
- Extend clean-install checks on Windows and Linux for the owner sharing page, invitation access, guest owner-route denial and shutdown. Add integration tests for guest permissions, revocation, publication, chat, decisions and stats.
