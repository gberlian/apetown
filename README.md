<p align="center">
  <img src="docs/branding/apetown-sun.svg" width="96" alt="Apetown sun and rays">
</p>

# Apetown

Apetown is a local workspace for directing AI agents toward outcomes you care about. You describe the project and its purpose, follow work on a board, answer decisions, and inspect the proof and checks behind each result.

Apetown organizes attention into **rays**. Each ray is a direction of work within a project, with an outcome and a board of tasks that move it forward.

The owner sets the direction. The agent works on the plan, brings questions back as decisions, and records evidence. The board makes the result, current work, and owner decisions visible together.

**Get started** by installing Apetown, opening the board, creating a project, and starting a separately installed agent. The sections below walk through the board and then provide the commands.

## A look at a project

The board below comes from a fictional neighborhood repair club. Its first result is a page with the information someone needs to visit. The second result is a planned source inventory. The owner has saved the club's context in Insights, and a review decision is waiting on the first result.

![Annotated repair-club board showing the result, task columns, owner decision, proof, and saved insights](docs/img/readme-board.png)

The markers show how to read the board.

1. **Result and purpose.** The first block states the outcome and why it matters to the visitor.
2. **Task columns.** The plan is arranged into planned, running, and done.
3. **Owner decision.** The question mark on the review card indicates a decision waiting for the owner.
4. **Proof.** The completed task links to the HTML page it produced.
5. **Insights.** The sidebar keeps answers about the project, including its vision and constraints.

The screenshots in this README show real board views from the example. The club and its session details are fictional.

## Project and rays

A project is the area you are working on. It has a vision, a purpose, and people or agents with responsibilities.

A ray focuses attention on one direction within that project. Imagine a neighborhood repair club. Its project might have a ray for a public website, another for organizing volunteers, and another for planning repair sessions. Each direction has its own work and desired results, while contributing to the same project.

A ray brings together the result it is pursuing, why that result matters, and the tasks needed to reach it. As work progresses, the board shows what is planned, running, and done.

Think of the project as the context shared across the work. A ray gives that work a particular direction. The website ray might be ready for an owner's review while the volunteer ray is still gathering information. Each has a different result and a different set of tasks.

The current portable board stores each named project in a folder under `~/rays` and displays its results as separate blocks with task columns. The blocks in the example show how an outcome and its tasks are represented on today's board.

## From an idea to work you can review

Consider the repair club as one project. Its owner wants neighbors to be able to repair and keep using their belongings. The public website is one direction of attention because visitors need practical information before they can come to a session.

The website direction can be expressed as a result: **visitors can find the next session, venue, and what to bring.** Its purpose is to make a first visit easier. A plan for that result could include:

- Gather the session details from the organizer.
- Build a page that presents those details.
- Check the page and its links.
- Ask the organizer to review the information before publication.

The board can show the work as it develops. A completed build card links to its page. The check card shows the latest output. If the organizer needs to confirm a detail, a decision appears on the related card.

## Results and purpose

A **result** is an outcome you want to make true. Its **purpose** explains why it matters.

For the website ray, a result could be “Visitors can find the next session, the venue, and what to bring.” Its purpose is to help someone plan their first visit. Those details give the agent a target and give the owner a basis for reviewing the work.

The project's vision and purpose give longer-term context. A result gives the current work a concrete destination.

A useful result tells everyone what should be true when the work is successful. “Build a website” names an activity. “Visitors can find the next session, venue, and what to bring” describes what the page must enable. The plan can change as the agent learns, while the result keeps the work focused.

In `GOALS.md`, a result has fields for its outcome, purpose, plan, check, and current state. The owner can read and edit the file directly, and the board presents those fields for review.

## Tasks, proof, and checks

A **plan** breaks a result into tasks. The board represents each task as a card. A card can be planned, running, or done. A card marked as a **must** represents work the result depends on.

**Proof** is evidence of what was done. A card might link to a page, a report, a screenshot, or a commit. Open the card to inspect the evidence alongside the work it supports.

A **check** evaluates a specific condition. Apetown can run a command, check an HTTP response or file, or record a manual review. The board shows the declaration, latest verdict, and output.

For the repair-club page, a check can verify that the expected date and venue appear and that links resolve. The organizer can review whether those details are the ones the club wants to publish.

![Annotated Check tab showing verdict, declaration, Run button, and output](docs/img/readme-check.png)

The example uses a declared command, `node checks/visit.mjs`, which runs from the project folder. The **Pass** at marker 1 is the latest recorded verdict. Marker 2 shows the declaration, marker 3 is the Run button, and marker 4 shows the output. The script visible in the middle is the check itself.

A passing check tells you about the conditions it measured. This check confirms that the expected information is present in the page and that its local links and assets resolve. The owner can use the evidence and the rendered page to decide whether the information is ready for visitors.

To declare a command check in `GOALS.md`, put the executable declaration on an indented line below the check description:

```markdown
- **Check:** Verify session details and local links.
  check: run node checks/visit.mjs timeout=15s
```

Commands run from the project folder. The exit code determines Pass or Fail, and the board records the output. A manual check is appropriate when the result needs human judgment.

## Decisions

A decision is a question that needs an answer. It can appear on the card that is waiting for it and in the decision inbox. The owner reviews the question, chooses an option or supplies an answer, and can leave a note. The answer stays with the project so a later session can see what was decided.

For example, an agent can ask the club organizer to confirm the venue before a page is published. The owner can inspect the page, answer the decision, and have that answer recorded with the work.

![Annotated owner decision showing the question, choices, note, answer button, and proof](docs/img/readme-decision.png)

The decision in the screenshot asks whether the date, venue, and packing list are ready to publish. The owner can approve the details or request a correction, add a note, and save the answer. The card also points to the page being reviewed.

An answer gives the agent something concrete to act on. If the organizer requests a correction, the agent can update the page and rerun the check. If the organizer approves, the saved decision records the scope of that approval for the next session.

### After an answer

A saved decision remains available with the project. The agent can read the answer before proceeding, and the owner can return to the question later to understand what was approved or what needs revision.

In the portable workflow, saving the answer and starting the next agent turn are separate actions. Run `arpe open club-page` to start a configured agent session in the project folder. Give the agent the next instruction in its terminal session and direct it to read the saved decision.

## Insights, notes, and handoffs

An **insight** is context worth keeping, such as an owner preference, a constraint, a finding, or something learned during the work. A **note** can record progress, an open question, or context for a later session.

A **resume note** tells the next agent what is true now, what work is in flight, what should happen next, and which decisions are waiting on the owner.

A **handoff** is a bounded assignment for another agent. It includes the desired outcome, relevant files, constraints, expected output, and a way to check the return. Review the returned work and its evidence before applying it.

For example, the website agent could prepare a handoff asking another agent to review the page at phone widths. The brief would include the page files and ask for a report of the review. When the report returns, the project can record it as proof, address any issues, and rerun the relevant check.

These records make a new session easier to start. An agent can read the result, recent notes, decisions, and proof before taking the next action.

## How a project starts

Open the board and choose **+ project**. Enter a name, then answer the project questions about its vision, purpose, roles, and first result. A second questionnaire captures the scope and direction for discovery. Apetown saves the answers as project context and creates planned discovery work.

![Annotated project onboarding showing the owner's vision, purpose, roles, and rules](docs/img/readme-onboarding.png)

The screenshot shows the first questionnaire for the repair-club project. The owner describes the project's vision, why it exists, who is responsible for what, and rules the agent should follow. The form continues with other context and the first result. The board saves the answers and creates Insights that can be read later.

The discovery questionnaire asks for the topic and scope, available sources, constraints, and unknowns. The owner selects an initial research direction. The board then adds a discovery result and planned tasks. That plan gives the next agent session a starting point.

Completing these questionnaires saves the plan and context. Start an agent when you are ready to work on it. The board preserves the answers so the agent can read them in the project folder.

To start an agent, install and sign in to Claude Code or Codex separately. Claude Code is the default. Run the following command with your project name:

```sh
arpe open club-page
```

This opens the project board and starts the configured agent in its project folder. To select Codex during installation, use `bash install.sh --agent codex` on macOS or Linux, or `.\install.ps1 -Agent codex` on Windows.

The board's Chat tab can display compatible local Claude Code transcripts for the project. **Save note** writes a project note for an agent to read on a later turn or resume. Answers and plans are saved locally. Starting the next agent turn is an explicit action in the current portable workflow.

### A typical work cycle

1. **Set the direction.** The owner records the result and its purpose, along with any context the agent needs.
2. **Plan the work.** Break the result into cards that can be pursued and reviewed.
3. **Work on a card.** The agent reads the project context, makes changes, and attaches proof.
4. **Ask when judgment is needed.** A linked decision tells the owner what is waiting for an answer.
5. **Check the result.** Run an appropriate automated check or record a manual review, then inspect the verdict and output.
6. **Continue or finish.** Update the current state and resume note. When the result is reached, preserve the evidence and decide what the project should pursue next.

The board is a shared view of the project files. The agent works in the project directory, and the owner can review the underlying files as well as the board.

## What happens when you return

Apetown keeps project context in files, so the next session can start from the result and the work already recorded. Open the project board, review the current result, and inspect any decisions or checks that need attention. The project folder holds the underlying context an agent can read.

A useful resume note states what is true now, links to its evidence, names any work still in flight, and identifies the next action. If a decision is waiting on the owner, the note can point to it. If a check failed, the note can record the failure and the next investigation.

A result can finish while the project continues. The club might complete its website result and later focus on a volunteer guide. The project’s vision remains the shared context for that next direction.

## Install

On macOS or Linux, with Git, Bash, curl, and unzip:

```sh
git clone https://github.com/gberlian/apetown.git
cd apetown
bash install.sh
export PATH="$HOME/.arpe/bin:$PATH"
```

The installer finds or downloads Bun and starts the local board, normally at `http://localhost:5195/board`. The `export` command makes `arpe` available in the current Bash or zsh session. A new terminal picks up the installed PATH entry.

On Windows, with Git and PowerShell 5.1 or later:

```powershell
git clone https://github.com/gberlian/apetown.git
cd apetown
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

Open a new terminal to use `arpe`. Run `arpe board` to open the board later.

## Commands

```sh
arpe board                  # Open the local board
arpe board club-page        # Open a project
arpe new club-page "A public page for our club"
arpe open club-page         # Open the board and start the configured agent
arpe list                  # List local projects
arpe stop club-page        # Stop that project's managed agent session
arpe restore               # Restart the board and resume active projects where supported
```

The default project root is `~/rays`. Projects created by the terminal command include a starter `GOALS.md` and resume note. Creating a project from the board opens the owner questionnaires.

## Try the repair-club example

The repository contains a fictional repair-club page and a check. Open `examples/club-page/index.html` in a browser. From the repository root, run:

```sh
node examples/club-page/checks/visit.mjs
```

The check verifies the session details, local assets, and links. The example's `GOALS.md` shows the result, purpose, plan, proof, and check in the format the board reads.

You can also load the example into your own board on macOS or Linux. From the repository root, run:

```sh
arpe new repair-club-demo "Help neighbors plan their first visit" &&
  cp -R examples/club-page/. "$HOME/rays/repair-club-demo/" &&
  arpe board repair-club-demo
```

This uses the default project root. If you installed with a custom root, replace `$HOME/rays` with that location. In the project, open a card and choose **Check** to inspect and run the example's check. The review decision is available on the organizer's card.

## Where project information lives

Apetown keeps the project in ordinary files. A project created with the CLI includes these starting points:

```text
~/rays/club-page/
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

To uninstall while no managed agent session is running:

```sh
bash install.sh --uninstall
```

On Windows, run `.\install.ps1 -Uninstall`. Uninstall preserves project files. Adding `--purge` or `-Purge` permanently deletes the installer-created project root and its contents.

Apetown is released under the MIT license.
