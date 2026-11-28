# Apetown

A local board and command-line kit for directing AI agents by results.

![Recorded countdown project board](docs/tutorial/frames/08-build-1280.png)

[Website](https://apetown.space) · [Guide](docs/GUIDE.md)

## Install with npx

Once the npm name is verified and the first release is published:

```sh
npx apetown
bunx apetown
```

Node 18+ is required for the Node entry point (including the default `bunx` shebang behavior). `bunx` additionally requires Bun. On Linux/macOS the existing bootstrap uses Bash, curl and unzip; Windows uses Windows PowerShell 5.1+. The existing bootstrap finds Bun or downloads it into your own `~/.arpe/bun` directory without administrator access. The local board starts and prints its URL (normally http://localhost:5195/board). Use `--no-open` to print the URL without opening a browser. Existing project data and settings retain their `.arpe` paths for compatibility.

```sh
npx apetown --no-open
npx apetown open demo
npx apetown stop
npx apetown restore
npx apetown uninstall
```

`stop NAME` stops only that project's managed session; `stop` stops the shared board. Uninstall preserves projects unless `--purge` is explicitly supplied and the root was created by the installer. The `arpe` executable remains an alias for this release. Running the no-argument npm command upgrades an older managed installation; stop active managed sessions first. Live agent sessions require the separately installed agent.

**Release status:** `apetown` is a provisional local package name, not a verified registry name. This checkout is marked `private: true` to prevent accidental publication. Registry access failed during development; do not run the remote commands above until the release owner verifies and publishes the name. If `apetown` is unavailable, verify ownership/availability of `@apetown/cli` or `apetown-kit` before selecting it. The corresponding invocation is `npx --package @apetown/cli apetown` or `npx --package apetown-kit apetown` (and `bunx --package <name> apetown`). See [release instructions](docs/release.md) in the private source checkout.

For an authorized source export, the existing `bash install.sh` or `powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1` remains available.

## Overview

Write the Result you want and its Purpose. The agent plans the work, runs checks, attaches proof and brings decisions to you. Project files preserve progress between sessions.

### Architecture

```mermaid
flowchart TD
    Owner[Person] --> Goals[GOALS.md: Result and Purpose]
    Goals --> Ray[Ray: project files]
    Ray --> Agent[Agent session]
    Agent --> Cards[Plan cards and proof]
    Agent --> Checks[Declared checks]
    Agent --> Notes[Notes and resume]
    Cards --> Board[Local board]
    Checks --> Board
    Notes --> Ray
    Board --> Owner
```

## Core concepts

**Ray.** A project for a continuing mission. Its goals, notes and history stay together as Results change.

**Result.** A measurable outcome in `GOALS.md`, with a Purpose explaining why it matters.

**Plan card.** A piece of work toward a Result. The board displays the plan and progress; completed work carries proof.

**Check.** A declared test of an outcome, or an explicit human review. The board records the verdict and output.

**Handoff.** A request to another agent with the intended outcome, material and acceptance criteria. Review returned work before applying it.

**Decision.** A question requiring the owner's judgment, recorded in the board's inbox.

**Insight.** A lasting lesson from the work, kept in project notes for future sessions.

**Board.** The local interface for goals, cards, checks, decisions and project documents.

## Installation

On macOS or Linux (Git, Bash, curl and unzip):

```sh
git clone https://github.com/gberlian/arpe.git
cd arpe
bash install.sh
```

On Windows (Git and PowerShell 5.1+):

```powershell
git clone https://github.com/gberlian/arpe.git
cd arpe
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

Or [download the repository ZIP](https://github.com/gberlian/arpe), extract it and run the last command from that folder. The installer finds or downloads Bun, starts the local board and prints its address. Open that address. Open a new terminal to pick up the `arpe` command (on Linux, `source ~/.profile` also works).

The installed executable is still named `arpe` in this release.

## Quick start

Install and sign in to Claude Code separately for a live agent session. In the new terminal:

```sh
arpe new club-page "A public information page for our club"
arpe board club-page
arpe open club-page
```

Agree on a measurable Result and its Purpose before the agent starts work. Ask it to write and run a Check, record proof and ask before publishing. [Start your own project](docs/GUIDE.md#4-start-your-own-project) shows a concrete goal and test specification.

No AI account is needed to try the included countdown replay. It uses a saved page, a real browser test and a decision you answer on the board.

![Recorded board after running the countdown browser test, with an owner review waiting](docs/tutorial/frames/08-build-1280.png)

- [Follow the countdown walkthrough](docs/GUIDE.md) or [watch the recorded install](docs/tutorial/tutorial.mp4) ([steps and pictures](docs/tutorial/README.md)).
- [Why agents get lost](docs/why-agents-get-lost.md) — how project files, proof and decisions help.
- [Agent setup](guides/claude-code.md) · [Checks](guides/checks.md) · [Handoffs](guides/handoffs.md) · [Contributing](CONTRIBUTING.md).

### Work loop

```mermaid
sequenceDiagram
    participant Person
    participant Agent
    participant Files as Project files
    participant Board
    Person->>Agent: Result and Purpose
    Agent->>Files: Plan and check
    Agent->>Files: Work and proof
    Files->>Board: Progress and verdict
    Board->>Person: Decision when needed
    Person->>Board: Answer
    Agent->>Files: Continue and update resume
```

## Common workflows

### Static-site demo

From a checkout or extracted repository archive, on macOS/Linux:

```sh
bash install.sh --legacy --root "./my-rays" --demo
cd my-rays
node tools/checks.mjs run
node tools/checks.mjs status
node tools/board.mjs serve .
```

On Windows PowerShell:

```powershell
.\install.ps1 -Legacy -Root '.\my-rays' -Demo
Set-Location '.\my-rays'
node tools/checks.mjs run
node tools/checks.mjs status
node tools/board.mjs serve .
```

Open the localhost URL printed by the board. The demo initially shows **PASS** for the real static-site build, **FAIL** for an intentionally broken local link, and **MANUAL** for a review requiring human judgement. The coordinator's structural check is also runnable; no claims depend on fabricated checks. The board has an accessible Run button for every automated goal, the last run time, the last line of output, and an expandable output tail.

![Real browser capture of the demo board: build PASS, broken link FAIL and human review MANUAL](docs/img/board-failing.png)

Repair the broken link yourself. In `my-rays/demo/site/index.html`, replace `href="missing.html"` with `href="about.html#purpose"`. Then run these commands **from the `my-rays` root**:

```sh
node tools/checks.mjs run demo 1 --force
node tools/checks.mjs run demo 2 --force
node tools/checks.mjs status
```

Refresh the browser: the links goal is now **PASS**. The `--force` flag overrides the ten-minute check cooldown for a deliberate CLI repair/recheck. The board's Run button does not bypass cooldown.

![Real browser capture after repairing the broken link and rerunning the checks](docs/img/board-repaired.png)

The legacy walkthrough screenshots above are captured from a fresh, independently installed demo using real Chrome/Edge/Chromium and the Chrome DevTools Protocol. To reproduce both PNGs, with a locally installed browser:

```sh
node tools/screenshots.mjs
```

Set `CHROME_PATH` to a browser executable if automatic discovery fails. The capture script uses no Puppeteer, doesn't fake colors, starts its own loopback board, fixes the link in a disposable demo, and writes `docs/img/board-failing.png` and `docs/img/board-repaired.png`. It fails with a clear error if no browser can be found.

### Daily goal loop

Each goal records **Want** (outcome), **Check** (prose criterion plus explicit `check:` declaration), **Now** (evidence), and **Next** (action). A ray keeps restart context in `plans/resume.md`; notes and handoffs live in its own folders. On each restart read the goals and resume file, run the declared checks, fix failures, advance Next, and record proof. No `GOALS.md` prose or text in backticks is executed merely because it mentions a command.

Portable grammar:

```text
  check: run node checks/build.mjs timeout=15s
  check: http GET http://localhost:5195/board 200
  check: file docs/report.md younger 6h
  check: manual
```

For manual checks, record an explicit verdict from the installed root:

```sh
node tools/checks.mjs report demo 3 pass "Reviewed the built pages"
```

The full grammar, safety limits, stale rule and cooldown are in [guides/checks.md](guides/checks.md). Reports and automatic results persist locally under `.arpe/checks-history.json` in the installed root, not in the public repository. PASS/FAIL results become STALE after 24 hours; MANUAL means no judgement yet; NEVER means no recorded run or no valid declaration. The service keeps 50 results per goal and limits concurrent runs to two.

### Use this in a real ray

For the original Node workflow, use `--legacy --ray website --ray notes` (or `-Legacy -Ray` on PowerShell). Each legacy install creates `rays.txt`, `templates/`, `tools/`, a coordinator ray and a per-agent rules file. All installers preserve existing files; they never overwrite an existing goal. `--agent codex` or `--agent claude-desktop` selects the appropriate instruction file. For example, from `my-rays/website`, an agent can read `GOALS.md` and `plans/resume.md`, invoke `node ../tools/checks.mjs run website`, and address failures. Replace the starter `check: manual` only when a truthful verifier exists.

`node tools/board.mjs serve .` is the live board, listening only on the local machine. It serves `/board` and `/api/board` and accepts same-origin POSTs to run declared checks; it is **not a remote execution service**. `node tools/board.mjs .` still creates a read-only offline snapshot `board.html`, for the old workflow and tests. The board schedules declared checks automatically no more than once per ten minutes, and the explicit button respects the same limit.

This is a filesystem workflow and local validation service, not an autonomous agent restarter. The host agent needs a human start or a separately configured supervisor.

### Share a project

Run `arpe share start 5196` to start the separate loopback guest listener, then `arpe share demo Guest viewer 24` to create a one-day invitation. For remote access, configure Tailscale Serve and pass its HTTPS origin to `arpe share start 5196 HTTPS_ORIGIN`. The owner board's **sharing** page manages members, roles and published files. `arpe share stop` disables the listener. See [Share a project with one person](docs/GUIDE.md#share-a-project-with-one-person) for the full setup, access boundary and revocation. Never expose the owner board port.

Stats and chat use local records; optional prompt-proxy usage is hidden without configured data. Notes are durable files. See the Guide for settings and `arpe note`.

### Review agent replies

`diamond` turns agent ZIPs or folders into `reply/<job>` branches based on the target
repository's current `HEAD`, with a per-reply `DIFF.md` review page, one index,
and explicit merge/skip decisions. It never checks out the branch or modifies
your working tree during a scan. See the [install-free guide and offline
walkthrough](guides/diamond.md) for usage, scheduler checks, and the demo inbox.

Claude Code can automatically surface waiting replies on session start and after each turn with the [Diamond plugin](guides/diamond-plugin.md), including review and reasoned merge/skip commands.

## Key commands

```sh
arpe list
arpe board club-page
arpe open club-page
arpe stop club-page
arpe restore
```

## The board

The default install creates `~/rays/demo` and starts one local board at `http://localhost:5195/board`. It needs internet access if Bun must be downloaded; no Git is needed when installing from an extracted archive. The detached background process writes `~/.arpe/board.log`. `arpe board` and `arpe restore` restart it if needed. It does not register a system-wide daemon or a boot-time task.

A project created with `arpe new` has a GOALS.md that includes Ultimate Vision, Ultimate Purpose, Roles, a current weekly review, and a measurable first Result with Purpose, three chunks, a must, leverage/durations, a runnable file-age Check and Now. The separate RPM checker validates plan structure; the board executes declared outcome checks on startup and every ten minutes, with a one-minute scheduler scan. Open any card’s Check tab for the last verdict, output, declaration and Run control. Update the review weekly. The managed board uses the owner’s dark projects list and three-column RPM plan, with Result, Purpose and Plan, a decision inbox with Dismiss, document navigation, Notes/Plans/Changes tabs, clamped local transcript chat, and stats. Edit the underlying Markdown; the board polls for changes. The portable board saves chat messages as notes; it does not install a private live-session messaging hook, fleet ledger or autonomous agent execution. `arpe open NAME` opens the project board and runs Claude Code in your terminal (install and sign in to the agent separately). `arpe stop NAME` stops a session started by `arpe open` and removes it from the active list, without stopping the shared board. `arpe restore` restarts the board and reopens active rays in Windows Terminal or a graphical Linux terminal when available; otherwise it prints the commands to resume them. `RAY_TERMINAL_BIN` and `RAY_TERMINAL_ARGS` (a JSON array of arguments before the launched command) override terminal discovery; `RAY_RESTORE_MANUAL=1` requests instructions only. Browser and desktop placement are optional. No Claude trust settings are changed.

Configuration: `RAYS_ROOT` (default `~/rays`), `RAY_BOARD_PORT` (default 5195), or installer `--root PATH` / `--port PORT` (`-Root` / `-Port` on Windows). These are saved at installation, not interpreted independently by the service. `--ray NAME` adds additional projects; `--agent` selects Claude Code, Codex or Claude Desktop. `RAY_AGENT_BIN` overrides the agent executable, `RAY_BROWSER_BIN` overrides the system browser opener, `RAY_NO_BROWSER=1` disables opening a window. On Windows `RAY_AUTOHOTKEY_BIN` and `RAY_WINDOW_SCRIPT` can opt into a local placement script; both must exist and neither is required. The script receives the ray name and URL. For offline development only, explicitly set `RAY_RUNTIME=node` with Node.js 22.13+; the default always uses Bun and reports a failed download rather than silently switching.

Uninstall while no managed agent session is running:

```sh
bash install.sh --uninstall
# To also delete the project tree created by this installer, explicitly opt in:
bash install.sh --uninstall --purge
```

```powershell
.\install.ps1 -Uninstall
# To delete an installer-created project tree instead:
.\install.ps1 -Uninstall -Purge
```

Uninstall removes the background board, managed runtime, CLI and managed PATH entry. By default it preserves all project files. **Purge permanently deletes the entire installer-created project root**, including work added after installation; it refuses a root that existed before the first install. Run purge instead of ordinary uninstall if you want a fully empty fresh HOME. An externally installed Bun is not removed. See [portability notes](board/PORTABILITY.md) for the removed machine-specific dependencies and [verification](board/VERIFICATION.md) for the test results.

## Verification

Run these from the public repository root:

```sh
node --test test/
bash test/clean-install.sh
bash test/no-private.sh
bash test/no-private-regression.sh
```

On Windows, use `pwsh -NoProfile -File test/clean-install.ps1`, `test/no-private.ps1`, and `test/no-private-regression.ps1`. CI runs the install, demo, Node tests, disclosure scans and real browser capture on Windows, macOS and Linux, then uploads screenshots as artifacts.

Agent guides: [Claude Code](guides/claude-code.md), [Codex](guides/codex.md), [Claude Desktop](guides/claude-desktop.md). Other workflows: [coordinator](guides/coordinator.md), [handoffs](guides/handoffs.md), [board and notes](guides/board-and-viewer.md).

### Managed board captures

After a clean managed install, run `node tools/capture-managed-board.mjs http://localhost:5195` to produce `docs/img/kit-home.png`, `kit-project.png` and `kit-card-check.png`. The existing legacy walkthrough images above are not captures of the managed board.

## License

See [LICENSE](LICENSE).
