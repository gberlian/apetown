<p align="center">
  <img src="docs/branding/apetown-sun.svg" width="220" alt="Apetown">
</p>

<h1 align="center">Apetown</h1>

<p align="center">
  <b>Your projects keep moving while you are away.</b><br>
  Write what you want and why. An agent plans the work, hands the hard parts to workers, and shows you the proof.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="License: MIT"></a>
  <a href="https://bun.sh"><img src="https://img.shields.io/badge/runtime-Bun-black" alt="Runtime: Bun"></a>
</p>

<!-- coin: address pending -->

Every project is a folder with one file, `GOALS.md`: the results you want, why each one matters, a plan of small cards under it, and a check that proves the result holds. The board shows all your projects on one page.

Each project has its own agent. When you write to it, or once an hour on its own, it reads the project, takes the next card and works on it. Small steps it does itself. Long ones, like research or a large piece of code, it sends to a worker with a test the result must pass, then checks what comes back before it marks the card done:

> **Pricing page live** · 2 of 4 done · check passes<br>
> Running: *Write the comparison table* (a worker is on it, test attached).<br>
> Waiting on you: "Should the yearly plan be the default?"

When the agent needs your judgement, the question waits in one inbox with its options. Everything it does is files and commits in a repository you own.

## Quick start

```sh
git clone https://github.com/gberlian/apetown.git && cd apetown && bash install.sh
```

On Windows: `git clone https://github.com/gberlian/apetown.git; cd apetown; powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1`.

The board opens at `http://localhost:5195/board`. Choose **New project**, write the mission in one line, pick Claude or Codex (your own login), and the agent starts on the first card.

## Install

On macOS or Linux, with Git, Bash, curl, and unzip:

```sh
git clone https://github.com/gberlian/apetown.git
cd apetown
bash install.sh
export PATH="$HOME/.arpe/bin:$PATH"
```

The installer finds or downloads Bun and starts the local board, normally at `http://localhost:5195/board`. The `export` command makes `apetown` (and its short alias `arpe`) available in the current Bash or zsh session. A new terminal picks up the installed PATH entry.

On Windows, with Git and PowerShell 5.1 or later:

```powershell
git clone https://github.com/gberlian/apetown.git
cd apetown
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

Open a new terminal to use `apetown` (or the short alias `arpe`). Run `apetown board` to open the board later.

The board has an **EN · RU** switch in its top bar.

## Commands

```sh
apetown board                    # Open the local board
apetown board pricing-page       # Open a project
apetown new pricing-page "A pricing page for the product"
apetown open pricing-page        # Open the board and start the configured agent
apetown list                     # List local projects
apetown stop pricing-page        # Stop that project's managed agent session
apetown restore                  # Restart the board and resume active projects where supported
```

Every command also works as `arpe`. The default project root is `~/rays`. Projects created by the terminal command include a starter `GOALS.md` and resume note. Creating a project from the board starts it on the built-in agent.

## Where project information lives

Apetown keeps the project in ordinary files. A project created with the CLI includes these starting points:

```text
~/rays/pricing-page/
├── GOALS.md          Vision, purpose, results, plans, and checks
├── plans/            Resume context and project notes
├── decisions/        Questions and saved answers
├── insights/         Context worth retaining
├── handoffs/         Work prepared for another agent
└── docs/             Project documents and recorded changes
```

The actual files depend on how the project was created and what work has been recorded. The board reads this project context and presents it in the browser. Keep sensitive project information in locations appropriate for your environment before sharing a project or sending a handoff.

## Files and configuration

The managed installation lives in `~/.arpe` and keeps the local board's settings and log. Project files live under the project root. The default board port is 5195.

Use `--root PATH` and `--port PORT` when installing to choose a different project root or port. PowerShell uses `-Root` and `-Port`. Set `RAY_NO_BROWSER=1` when you want commands to print the board URL without opening a browser.

### Board behavior settings

A fresh board uses the following local improvements. They are enabled unless explicitly set to `false` in the optional `features` object in `~/.arpe/settings.json` (use the home directory selected by the installer on Windows). Add the object to the existing settings rather than replacing the file. Restart the board after changing these values; reinstalling preserves the object.

```json
{
  "features": {
    "serializedServices": true,
    "adoptServiceOnExit": true,
    "priorityChecks": true,
    "settingsLanguage": true,
    "lightweightNotifications": true
  }
}
```

- Services reconcile one project at a time and coalesce overlapping requests. Crash retries recheck the declared port and adopt an identifiable existing listener rather than launching another copy. Declare only ports intended for board management: an adopted process is managed like a launched service. Port lookup uses the operating system's utilities (`netstat` on Windows, `lsof` on macOS/Linux, or `ss` on Linux if `lsof` is unavailable). An unknown listener is not adopted and retries retain their backoff. Turning off `adoptServiceOnExit` disables this extra retry check, not the existing startup adoption.
- **Run check** has a separate single manual-check slot, so the two scheduled check slots do not block a new manual check. Requests for a check already pending join that check instead of executing it twice. The schedule and history format are unchanged.
- The language control lives in Settings → Board (or the page's Settings dialog); English is the default. A page without a settings dialog keeps the header switch. Set `settingsLanguage` to `false` to retain both controls.
- The notification bell loads pending decisions and decisions awaiting application for visible projects, refreshes once a minute while the page is visible, and preserves the last successful list on a temporary error. It no longer downloads all project details. Set `lightweightNotifications` to `false` to restore the older decisions, tasks, insights and replies menu.

To uninstall while no managed agent session is running:

```sh
bash install.sh --uninstall
```

On Windows, run `.\install.ps1 -Uninstall`. Uninstall preserves project files. Adding `--purge` or `-Purge` permanently deletes the installer-created project root and its contents.

Apetown is released under the MIT license.
