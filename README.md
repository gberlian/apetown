<p align="center">
  <img src="docs/branding/apetown-sun.svg" width="160" alt="Apetown sun">
</p>

# Apetown

**A local workspace for planning, delegating, and checking work with Claude or Codex.**

Tell Apetown what you want to accomplish and why it matters. Its Planner turns that into projects and cards, assigns work to agents, and asks you when a decision needs your judgment. The board shows the work, what each check found, and which decisions are still open. The plan and evidence live in files in your workspace.

## What problem does it solve?

| When you're working with agents | What you can do in Apetown |
| --- | --- |
| A new chat needs the whole project explained again. | Open a workspace with a shared plan, saved decisions, and resume notes. |
| Several people or agents could work on the project. | Give a worker a card with acceptance criteria, or start a separate chat on its own branch. |
| An agent says the work is done and you want to see why. | Open the card and read the check, its output, and the evidence attached to it. |
| Work stops for a decision you need to make. | Pick up the question in Decisions, choose an option or write a note, and let the Planner continue from your answer. |
| A project has a local service to try. | Open it from Services and check its port, command, status, and logs in the workspace. |

## How the pieces fit together

```mermaid
flowchart LR
    Owner[You] -->|Vision and purpose| Board[Workspace board]
    Board --> Plan[GOALS.md]
    Plan --> Planner[Planner chat]
    Planner -->|A card and its check| Worker[Worker]
    Worker -->|Changes and handoff| Check[Run validation]
    Check -->|Verdict and output| Board
    Planner -->|Question with choices| Decisions[Decisions]
    Decisions -->|Your answer| Planner
    Board --> Service[Managed service]
```

Your workspace is a local folder that Apetown can reopen. The board is its interface. The Planner starts from the workspace's goals and current cards. Work completed by a worker comes back with a handoff and validation output, which gives the Planner something concrete to review before continuing.

## Core concepts

### Workspace

A workspace has a vision, a purpose, its board, and its files. Switch workspaces from the top left. The Board, Services, Documents, Decisions, Code, Workers, Skills, and Settings pages show the selected workspace. The right pane holds its chats.

### Projects and results

A project is a direction of work inside the workspace. Each numbered result in `GOALS.md` describes what that project should deliver, why it matters, what work it needs, how to check it, and where it stands now. A workspace for a translation app could have one project for offline translation and another for a voice interface.

### Cards and validation

A card is a piece of work with a specific outcome. Acceptance criteria describe what should hold. A validation script checks it, for example by running tests or opening a local service. A worker task starts with a check that fails against the current workspace. The board runs the check again after the work and keeps its output with the task.

| Where the card appears | What it means |
| --- | --- |
| **Failing** | A recorded check found a problem. Open the card to see the failure. |
| **Running** | A worker, chat, or job is actively working on the card. |
| **Passing** | The board recorded a passing outcome. Read the proof on the card. |
| **Needs you** or **Queued** | The work is waiting for a decision, a worker, or a turn to start. |

Use **Rerun validation** on a worker card to run its saved script again. The board also offers **Run check** for project checks. Both are useful after a service restart or a change to the underlying code.

### Planner, workers, and separate chats

The **Planner** is the workspace conversation about goals, priorities, decisions, and handoffs. Ask it to add a result, break down a card, explain what is waiting, or rerun a saved check. It can respond to new evidence and completed work as well as messages from you.

A **worker** takes a task assigned to a role. The task includes the card, the brief, and a check. The built-in executor works in the workspace. If its check fails, the next attempt receives the failure output. When it passes, the Planner can review the evidence and continue with the next card.

Use **New chat** when you want a separate conversation in the same workspace. Give it a name and choose a model. It starts from the workspace's latest commit and works on its own Git branch, so you can inspect what changed before bringing it back.

### Decisions, documents, and tools

**Decisions** are questions that need a person. They have a title, options, and space for a note. Answer in the Decisions page and the Planner can pick up the answer on its next turn. The choice is recorded so it can be read again later.

**Documents** are the workspace's Markdown files for specs, plans, and research. **Code** shows repositories and commits. **Skills** shows the reusable instructions available in the workspace. In chat, expand a tool step to see what ran and its output.

Open a reply's timestamp for the turn details. The board shows which tools belong to which step, how long they took, and any usage or request details that were captured. Availability depends on the provider. The tool list and the final reply are useful at different points. While work is running, the list tells you what's happening. After work stops, the reply explains the outcome.

### Services

A **service** is a long-running process such as a web app or an API. Declare its command and working directory, then use **Services** to open, restart, or inspect it. Service logs and a card's validation output answer different questions. The log tells you what the process reported. The check tells you whether it met the card's expectations.

## Quick start

### macOS or Linux

You need Git, Bash, `curl`, and `unzip`. The installer uses Bun and sets up the local board.

```sh
git clone --branch master-4 https://github.com/gberlian/apetown.git
cd apetown
bash install.sh
export PATH="$HOME/.arpe/bin:$PATH"
```

Run the `export` in your current terminal if `apetown` is unavailable after install. The executable is inside `~/.arpe/bin`. Open a new terminal to pick up a PATH entry installed in your shell profile.

### Windows

Use Git and PowerShell 5.1 or later.

```powershell
git clone --branch master-4 https://github.com/gberlian/apetown.git
cd apetown
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

Open a new terminal for the `apetown` command. `arpe` is also available as an alias on both platforms.

### Open a workspace

1. Open the [local board](http://localhost:5195/board) or run `apetown board`.
2. Use **New project** on the project list to create a workspace. Give it a name, mission, and purpose. For example, use “Publish one page that tells neighbors when our club meets and how to join.”
3. Choose Claude or Codex, sign in with your own account if prompted, and pick the language for replies.
4. Open the Planner chat and watch the first project appear. Read the first card's acceptance criteria. If there's a question for you, open **Decisions** and answer it there.
5. When work comes back, open the card's proof and try the service it produced. Ask the Planner to adjust the work or run the check again if you need another pass.

## A complete workflow

Say you want a page for a club's weekly meetings. The Planner can turn that request into a project with a few concrete cards. Someone has to confirm the schedule and contact details, so those go into a decision. A worker can build the page once the answer is available. A check can confirm the page opens and shows the agreed day and join link. When the page passes, you can open it under **Services** and see the proof on the card.

The same loop works for a running application. A useful card for a group voice assistant is “Wait for a pause before speaking.” Its acceptance criteria can say that the assistant listens for about a minute, contributes only at a lull, and yields if someone starts speaking again. The worker gets a specific behavior to implement. The board gets a test it can rerun after a change to the timing or microphone handling.

### Follow a handoff

1. Open the running card to see which worker took it and what its validator measures.
2. Read the worker's tool steps or check output when you need to see where it got stuck.
3. If it needs an answer, read the question and its choices in **Decisions**. Leave a note if the right answer depends on a detail the options miss.
4. When the card passes, check the proof and open the service yourself. Use **Rerun validation** if you change the service or suspect a regression.

The local board can continue work between your messages while it's running. A worker handoff or a saved answer can wake the Planner. Use the pause control in the chat pane when you want a workspace to wait for you.

## Command reference

```sh
apetown board
apetown new club-page "A public information page for our club"
apetown board club-page
apetown open club-page
apetown list
apetown stop club-page
apetown restore
```

| Command | What it does |
| --- | --- |
| `apetown board` | Open the local board. |
| `apetown new NAME "MISSION"` | Create a workspace folder with a starter plan. |
| `apetown board NAME` | Open a specific workspace on the board. |
| `apetown open NAME` | Open the workspace and start its configured agent. |
| `apetown list` | List the local workspace folders. |
| `apetown stop NAME` | Stop that workspace's managed agent session. |
| `apetown restore` | Restart the board and resume active sessions where supported. |

## On-disk layout

`~/rays` is the default workspace root. You'll see `ray` in some filenames and installer options. The workspace is the folder the board opens, and its numbered projects are recorded as results in `GOALS.md`.

```text
~/rays/club-page/
├── GOALS.md       Vision, purpose, projects, cards, and checks
├── README.md      Context for people and agents opening the workspace
├── plans/        Resume notes and work in progress
├── decisions/    Questions and saved answers
├── docs/         Workspace documents
├── handoffs/     Work prepared for another agent
├── insights/     Findings the workspace should retain
└── .board/       Local tasks, chat state, services, and runtime records
```

The folders are created as they are needed. Work and commits can be reviewed with Git. Decide what you want in version control when you set up the workspace, especially for local service configuration and provider credentials.

## Configuration and maintenance

| Setting | Where to change it |
| --- | --- |
| Workspace root and board port | Pass `--root PATH` and `--port PORT` to `install.sh`, or `-Root` and `-Port` to `install.ps1`. |
| Provider and workspace defaults | Open **Settings** in the board. |
| Managed installation | Look under `~/.arpe` for settings, binaries, and the local board log. |
| Open the browser automatically | Set `RAY_NO_BROWSER=1` when you want commands to print the board URL. |

An optional `features` object in `~/.arpe/settings.json` controls `serializedServices`, `adoptServiceOnExit`, `priorityChecks`, `settingsLanguage`, and `lightweightNotifications`. These are on by default. Add settings to the existing JSON object and restart the board for changes to take effect.

### Troubleshooting

| What you see | Where to look |
| --- | --- |
| `apetown` is missing in the terminal you used to install it. | Run the PATH export from the install steps, or open a new terminal. |
| Neither provider is ready when you create a workspace. | Open **Sign in**, connect Claude or Codex, then check the provider again. |
| A card has been sitting in Queued. | Open **Workers** to see which role can pick it up. Look in the Planner chat for a missing role or pending decision. |
| Your local app doesn't load. | Check the command, port, and logs in **Services**, then rerun the card's validation. |
| The default board port is in use. | Install with `--port PORT` on Bash or `-Port PORT` on PowerShell and use the URL the installer prints. |

Run the repository checks from the source checkout.

```sh
bun install --cwd board
bun test board/src
bash test/no-private.sh
```

To remove the managed installation, run `bash install.sh --uninstall` or `.\install.ps1 -Uninstall`. The standard uninstall preserves workspace folders. The installer help describes the separate purge option and what it deletes.

## License

Apetown is released under the [MIT license](LICENSE).
