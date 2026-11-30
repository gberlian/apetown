# Apetown

Apetown is a local project board for working with AI agents. Define the outcome, review the plan, and see the evidence and checks behind the work. Your project lives in plain files, so the next session can pick up where you left off.

![Apetown board for the Bellwether Repair Club with two completed cards, one review in progress, and onboarding insights](docs/img/club-board.png)

## Install and start

On macOS and Linux, with Git, Bash, curl, and unzip:

```sh
git clone https://github.com/gberlian/apetown.git
cd apetown
bash install.sh
export PATH="$HOME/.arpe/bin:$PATH"
```

The installer finds or downloads Bun, starts the board, and opens it in your default browser on the first install, usually at [localhost:5195/board](http://localhost:5195/board). Set `RAY_NO_BROWSER=1` when installing in a headless shell. The `export` makes `arpe` available in your current Bash or zsh session. New terminals pick up the installer’s PATH entry. Run `arpe board` to reopen the board later.

<details>
<summary>Windows installation</summary>

With Git and Windows PowerShell 5.1 or later:

```powershell
git clone https://github.com/gberlian/apetown.git
cd apetown
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

Open a new terminal to use the `arpe` command.

</details>

## From a brief to a checked result

We used Apetown to build a site for **Bellwether Repair Club**, a fictional neighborhood repair café. The first result was a page where a visitor could find the next session, the venue, and what to bring.

[Watch the narrated walkthrough](docs/presentation/README.md)

### 1. Give the project a brief

In **Projects**, choose **+ project** and enter a name such as `club-page`. Answer the onboarding questions about vision, purpose, roles, and the first result. The next questionnaire captures the scope for discovery and adds a proposed discovery result with plan cards. Apetown saves the goals in `GOALS.md` and the answers as **Insights** you can revisit from the project sidebar.

![The Project onboarding form filled with the repair club’s vision, purpose, and roles](docs/img/club-onboarding.png)

### 2. Build and attach proof

We turned the page result into cards for visit information, mobile layout, and organizer review. The completed cards link to the HTML and CSS as proof. The review card carries a [Decision asking the organizer to approve the visit details](docs/img/club-decision.png).

To start an agent on your own project, install and sign in to the configured agent first, then run `arpe open club-page`. Apetown opens the board and starts the configured CLI inside the project folder. The default is Claude Code. [Agent setup](guides/claude-code.md) · [Codex setup](guides/codex.md)

### 3. Run the check and review the result

The example’s **Check** verifies that the date, time, venue, and packing list are present and that the page’s links and assets resolve. In the project, open a card and select **Check** to see the command, verdict, and output. We also opened the site in Chrome at a phone-sized viewport and followed its visit link. Publication is a separate decision for the organizer.

![The Check tab displays PASS, the visit-check command, and the output naming the verified details](docs/img/club-check.png)

![Finished Bellwether Repair Club site with the date, venue, and link to plan a visit](docs/img/club-site.png)

Open [the example’s `index.html`](examples/club-page/index.html) in a browser from your checkout. To run the same check with Node.js, use `node examples/club-page/checks/visit.mjs`. The example includes the [project’s `GOALS.md`](examples/club-page/GOALS.md).

<details>
<summary>Load the finished example into your board</summary>

With the default project folder on macOS or Linux, run these commands from the checkout.

```sh
arpe new repair-club-demo "Help neighbors plan their first visit" &&
  cp -R examples/club-page/. "$HOME/rays/repair-club-demo/" &&
  arpe board repair-club-demo
```

Open a card and select **Check** to run the verification. The review decision is ready for an answer.

</details>

## Core concepts

| Term | In the club project |
| --- | --- |
| **Ray** | The project folder that keeps the goals, files, and history together. |
| **Result and Purpose** | The page visitors can use to plan a visit, and why they need it. |
| **Plan card and Proof** | An actionable piece of work, with evidence such as a file, screenshot, or commit. |
| **Check** | An executable test or an explicit human review of the result. |
| **Decision** | A question for the owner, such as whether the visit details are ready to publish. |
| **Insight** | Context worth keeping for later sessions, such as the owner’s project constraints. |
| **Handoff** | A brief for another agent that identifies the outcome, relevant files, and acceptance criteria. |

## More

- [User guide](docs/GUIDE.md) · [Project onboarding](docs/onboarding.md) · [Check syntax](guides/checks.md) · [Handoffs](guides/handoffs.md)
- [Recorded countdown walkthrough](docs/tutorial/README.md) · [Agent reply review](guides/diamond.md)
- [Installation and maintenance reference](docs/installation.md) · [Contributing](CONTRIBUTING.md) · [License](LICENSE)
