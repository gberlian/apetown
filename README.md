<p align="center">
  <img src="docs/branding/apetown-sun.svg" width="160" alt="Apetown sun">
</p>

# Apetown

**A local project board for working with Claude or Codex.**

Add a task in your own words. Apetown writes and runs a validation. Agents can watch that project, receive its failing checks in their chats, and work on the results according to the roles you give them.

## How it works

```mermaid
flowchart LR
    Owner[You] --> Inbox[Project inbox]
    Inbox --> Check[Board writes and runs validation]
    Check -->|Missing or incorrect| Failing[Failing]
    Failing --> Developer[Developer chat]
    Failing --> Reviewer[Reviewer chat]
    Developer -->|Rerun the saved check| Check
    Check -->|Evidence passes| Passing[Passing]
```

A **workspace** is the local folder you open on the board. Its vision, purpose, and settings apply across its projects. Select a project beneath the workspace description to see its objective, preview, and requirements. Open a requirement to read its last check output, inspect the validation script, or run the check again.

Click the workspace or project text to edit it in place. New projects get a Git repository and, when the workspace has an AI account, an attached agent. The sidebar follows the selected project. **Code** shows the project's commits and opens their diffs. **Documents** shows excerpts and opens the full document when clicked. You can add decisions and skills directly from their tabs. The workspace header opens **Services** with status and logs.

The project preview identifies its source. A live service can supply the preview for an app. A document can render from a published Markdown path in the repository, so changes to that file show up after delivery. The agent works in its own checkout. A passing task can update the project's main branch when its verified commit is a fast-forward.

An **agent** is an independent chat in the sidebar. At creation you can set a role, custom system prompt, opening message, model, and which projects, documents, and skills load into its context. Enable reactions to have it receive task failures for its selected projects and updates to its selected documents. Multiple agents can watch the same project. Each receives its own event.

A **task** starts in Inbox. A missing deliverable moves to Failing once the board has a runnable validation and evidence of what failed. When the project has a repository, the board commits the requirement as Markdown under `.apetown/requirements/` and sends that commit and the failure to the agents watching it. They can use `git show` to read the change and open the saved validator before working. If the board needs more detail to write a check, it shows the problem in Inbox. Passing identifies the commit where the check succeeded.

## Quick start

### macOS or Linux

You need Git, Bash, `curl`, and `unzip`. The installer uses Bun and sets up the local board.

```sh
git clone https://github.com/gberlian/apetown.git
cd apetown
bash install.sh
export PATH="$HOME/.arpe/bin:$PATH"
```

Run the `export` in your current terminal if `apetown` is unavailable after install. The executable is inside `~/.arpe/bin`. Open a new terminal to pick up a PATH entry installed in your shell profile.

### Windows

Use Git and PowerShell 5.1 or later.

```powershell
git clone https://github.com/gberlian/apetown.git
cd apetown
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

Open a new terminal for the `apetown` command. `arpe` is also available as an alias on both platforms.

### Create a project and an agent

1. Open the [local board](http://localhost:5195/board) or run `apetown board`.
2. Choose **New workspace**, select Claude or Codex, and set the reply language.
3. Select **+** next to the projects to create one. Add tasks as short text in its Inbox.
4. Open **Chat** for the project's attached agent. It receives failing checks automatically and you can also send it a message.
5. Open a card to read its validator and the last output. Open the corresponding chat if you need to see its model steps, tool calls, or branch changes.

Resetting a chat clears its conversation. Its watch choices, project cards, and saved evidence stay available.

For a project chat, open **Agent options → Use Lean harness** to try shorter
instructions and a shell-focused tool set. Lean agents can save working notes
and replace earlier tool output with short completion records in model context.
Turn details keep the full record. The model receives a usage meter between steps.
Select **Use standard harness** to switch back. [Freehand research](https://arxiv.org/abs/2612.02442)

## Local files and commands

`~/rays` is the default workspace root. Workspace vision and purpose live in `GOALS.md`. Projects, task validators, and their evidence live under `.board/projects/`. The project branches, conversations, and turn traces are under the workspace's local Git and chat state. Open **Review changes** in a chat to inspect a committed change.

| Command | What it does |
| --- | --- |
| `apetown board` | Open the local workspace list. |
| `apetown board NAME` | Open a workspace directly. |
| `apetown list` | List local workspaces. |
| `apetown stop` | Stop the local board. |
| `apetown restore` | Restore the local board and managed sessions. |

Workspaces with older task cards can open **Previous task board** from the board. Their saved cards and evidence remain available there.

## Troubleshooting

- If the terminal cannot find `apetown`, reopen it or export the bin directory as shown in Quick start.
- If a preview fails to load, open **Services** and inspect its status and logs.
- If the default board port is in use, install with `--port PORT` on Bash or `-Port PORT` on PowerShell. Open the URL printed by the installer.
- To uninstall while keeping your workspaces, run `bash install.sh --uninstall` or `.\install.ps1 -Uninstall`.

## License

Apetown is released under the [MIT license](LICENSE).
