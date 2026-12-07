# The prompt behind a project agent

**Summary.** Every Apetown project has one agent, and that agent works only when the owner sends it a message. Each turn it receives the same three things: a fixed system text that tells it what it is and what rules it works by, a set of tools that let it change code and the board, and one user message made of its context file followed by the new message. When the turn ends, the board commits the agent's work, merges it into the project's main branch, folds a record of the turn into the context file and runs every requirement's check again. This guide walks through that cycle in order, quoting the prompt text the agent actually reads, and ends with eight changes to the prompt that real turns showed we need.

A full request, captured from a running board with the same code that sends every turn, is in [sample-request.md](sample-request.md). Read it next to this guide: it shows the whole system text, all seventeen tools and a real context file. All quotes below come from the board's source code and link to the line they come from.

## What the agent is told it is

The system text opens with one sentence of identity and one of purpose.

> You are this project's Apetown agent, the one agent that works on it. Work according to the owner's brief in your context file and the owner's new message.

[project-chat-prompt.ts, line 110](../../../board/src/harness/project-chat-prompt.ts#L110)

**In plain words:** there is no planner, no worker pool and no second agent in this project. Whatever the owner asks about this project, this agent does it, and only when asked.

The agent then learns where it stands. The system text names the project, its repository and the agent's own checkout, a separate working copy of the repository on a branch that belongs to this chat.

> "Use this checkout for file and shell tools: " + checkout

[project-chat-prompt.ts, line 125](../../../board/src/harness/project-chat-prompt.ts#L125)

**In plain words:** the agent never edits the owner's folder directly. It edits its own copy, and the board moves the result into the owner's folder at the end of the turn.

Below that the board appends what it knows about the project right now: the workspace's vision, the project's purpose and expectations, the skills switched on for it, and its newest board cards with their state (Inbox, Failing or Passing). This part is read fresh for every request, so it is never stale.

> what its system text carries about its own project, read fresh for every request: purpose, expectations, the skills switched on for it (Skills tab; skill_read opens one), its newest board tasks and notes. Nothing here starts a turn: a turn starts only when the owner sends a message.

[project-agent-context.ts, lines 8-10](../../../board/src/project-agent-context.ts#L8-L10)

**In plain words:** the requirement cards the owner sees on the board are the same list the agent sees in its instructions, with the same verdicts.

## What it gets each turn

The request has one user message. It starts with the chat's context file and ends with the new message.

> Owner 6 Dec: every chat sends the system text, the native tools and ONE user message: the chat's context file and the new message. The current turn's own tool calls and results follow as ordinary provider messages.

[project-chat-prompt.ts, lines 19-20](../../../board/src/harness/project-chat-prompt.ts#L19-L20)

**In plain words:** earlier turns are not replayed as a long chat. The model reads one Markdown document that says what happened before, then the new request.

### The context file

The context file is a Markdown document with four parts: a Brief, a Working memory, an Earlier section, and the records of recent turns. The system text explains it to the agent like this:

> Your context file comes first in the user message: the workspace and project you work in, the owner's brief, your working memory, a summary of earlier turns, and a record of each previous turn with its tools, durations, output sizes and tokens. The new message follows it.

[project-chat-prompt.ts, line 95](../../../board/src/harness/project-chat-prompt.ts#L95)

**In plain words:** the agent remembers past turns only through this file. A turn record holds the owner's message, each tool call in one line (what ran, whether it worked, how long it took, how much it printed) and the reply. Tool output itself is not kept in the file.

The owner can open and edit this file from the chat's Context button. The agent can rewrite parts of it with the `checkpoint` tool. When it grows past a limit, the oldest records fold into one line each.

> when a chat's context file grows past this many tokens after a turn, turns older than the newest `keepTurns` fold into one line each.

[workspace-settings.ts, lines 4-5](../../../board/src/workspace-settings.ts#L4-L5)

**In plain words:** by default the file may grow to about 20,000 tokens; past that, all but the newest eight turns shrink to one line. Below the limit nothing folds, which is why the sample file still carries nineteen full turns.

Because the file holds only summaries, the agent is told not to trust it for exact words:

> Before you state what the owner asked or decided, or what was done in an earlier turn, check it in the raw history with history_search (your context file holds only summaries), and quote the owner's exact words when they matter.

[project-chat-prompt.ts, line 50](../../../board/src/harness/project-chat-prompt.ts#L50)

**In plain words:** the summary is for orientation; the raw log on disk is the record. When the agent claims "you said X", it should have read X there.

### The owner's message

The new message comes last, under its own heading.

> export const messageHeading = (source?: StoredTurn["source"]) => source ? "New board event" : "New message from the owner";

[chat-context.ts, line 55](../../../board/src/harness/chat-context.ts#L55)

**In plain words:** the agent can tell whether a person wrote to it or the board started the turn (after a restart, for example).

### Commits by others

Other people and other tools also commit to the project's repository. Before the owner's text, the board puts a list of the commits that reached main since the agent's last turn, without the agent's own.

> const message = conflictNote(readMerges(dir)) + outsideCommitsSection(outside) + turn.text;

[project-chats.ts, line 646](../../../board/src/harness/project-chats.ts#L646)

**In plain words:** a turn's message can open with two board notes before the owner's words: an unresolved merge conflict, then the list of commits by others.

The list is headed "Commits by others since your last turn", one line per commit with its short hash, author, date, subject and the first few files. The system text says what to do with it:

> When your message opens with commits by others, look at what they change (git show <hash> --stat, or the diff when it matters). If they change what the project does, add or update requirements with board_requirement_add or check_save so the board describes what the repository now does, and update the summary page .apetown/index.html if what it reports changed. Do it briefly and only for meaningful changes: no cards for typo fixes, formatting or version bumps. Then go on with the owner's message.

[outside-commits.ts, line 86](../../../board/src/harness/outside-commits.ts#L86)

**In plain words:** when someone else changes what the project does, the board's requirements should follow, so the cards keep describing the code as it is.

## The tools, and why each exists

The agent gets seventeen tools. Each one exists because the agent needed to do something the owner can do on the board, or because doing it through the shell went wrong.

**run** is the shell. It covers reading, searching, editing and testing files.

> Run bash from the selected checkout or an allowed directory. Returns the exit code, the elapsed time and the output tail. Keep commands short (60 s or less); the owner watches each one run.

[tools.tsx, line 204](../../../board/src/harness/tools.tsx#L204)

**In plain words:** one tool for all file work, instead of separate read, write and list tools. The owner sees each command and its last output lines live in the chat.

Every tool except the board's own also takes a short description, which the chat shows as the step's title:

> A 3-8 word plain description of what this call does, shown to the owner as the step title

[tools.tsx, line 6](../../../board/src/harness/tools.tsx#L6)

**In plain words:** the owner reads "Run the clock tests", not a raw command line.

**board_status** shows the project's board as the owner sees it: the inbox, failing and passing checks with their last output, and waiting decisions. It exists because an early agent, asked "what's in the inbox", read files in its checkout instead of the board and answered wrongly; the system text now says so outright.

> When the owner asks about the inbox, cards, checks or decisions, they mean the Apetown board: read it with board_status, not files in the checkout.

[project-chat-prompt.ts, line 111](../../../board/src/harness/project-chat-prompt.ts#L111)

**task_info** and **task_check** read one requirement's saved check and run it against the agent's checkout, so the agent can see a failure the same way the board does before it changes code.

**board_requirement_add**, **check_save** and **board_card** let the agent change the board itself: add a requirement with its check, replace a card's check, or delete, archive, restore or regenerate a card. They exist because, before them, an agent asked for better checks replied that it "can't edit it from here". Both requirement tools carry the definition of a good check:

> A check is one bash command, usually one line, run with bash (Git Bash on Windows) in the project's repository: exit 0 passes, any other exit fails, and its output is shown as is. Write the shortest command that proves the requirement by real behaviour: bun test, bun test <file>, a build, or curl -sf <url> >/dev/null. No wrapper scripts, no bun -e or node -e programs, no keyword grep of the source. It must finish within 40 seconds.

[project-chat-prompt.ts, line 69](../../../board/src/harness/project-chat-prompt.ts#L69)

**In plain words:** a check proves behaviour by running the code, a test or a live address. Searching the source for a keyword proves nothing, and a twenty-line program hidden in a check is code nobody reviews.

**merge** moves the agent's work into the project folder now, instead of at the end of the turn.

> Commit everything in your checkout, rebase your branch onto the project's main branch and fast-forward main, so the owner sees your work in the project folder now. The board also does this at the end of every turn.

[tools.tsx, line 25](../../../board/src/harness/tools.tsx#L25)

**checkpoint** rewrites the agent's own context file: its working memory, or older turn records moved into the Earlier section.

> Rewrite parts of your context file, the Markdown document sent with every new message. Replace your working memory or move older turn records into the Earlier section. Edits take effect from your next turn; this turn keeps its opening context.

[project-chat-prompt.ts, line 27](../../../board/src/harness/project-chat-prompt.ts#L27)

**In plain words:** the agent decides what it should remember next time, in its own words.

**history_search** searches the full raw log of the chat, by regular expression or by a read-only SQL query, including the owner's exact messages and every tool's input and output. It exists because summaries lose the owner's words. One parameter widens the search to every chat of the workspace and its older history.

**document_read** reads the workspace's Markdown documents (its README and docs), which live outside the project's repository. **ask_decision** and **decision_answer_read** put a question with options into the board's decision inbox and read the owner's answer, so a choice the agent cannot make itself waits on the board rather than in a chat reply. **publish_artifact** files a note, link or file next to one of the project's expectations. **serve_preview** starts the project's own web server under the board, which keeps it running. **skill_read** opens a skill switched on for the project. **view_image** shows the agent a screenshot it made.

## The rules

Most of the system text is rules. Each one came from a turn that went wrong.

### Requirements and checks decide

> The live project requirements below are authoritative. For a failing requirement, read its saved check (a bash command) with task_info. Implement what it asks, and use task_check to run a task's check on your checkout. Only the saved check determines the card's verdict.

[project-chat-prompt.ts, line 113](../../../board/src/harness/project-chat-prompt.ts#L113)

**In plain words:** "done" means the card's check passes. The agent's own judgement that something works does not turn a card green.

> When the owner asks for checks or requirements, use board_requirement_add, check_save and board_card (regenerate) to change the board yourself; a check runs the real code, tests or URL, never a keyword grep of the source.

[project-chat-prompt.ts, line 114](../../../board/src/harness/project-chat-prompt.ts#L114)

**In plain words:** when the owner asks for checks, the agent writes them itself.

### Few steps, and short commands

Every model call re-reads the whole request, so a turn that makes forty calls costs forty times the context. The agent is told to batch:

> Work in few steps. Each response that calls tools sends every call that does not need another call's result, all at once: read several files, list folders, check git status and log, and read the board in one response, not one per step. Calls sent together run in parallel.

[project-chat-prompt.ts, line 93](../../../board/src/harness/project-chat-prompt.ts#L93)

**In plain words:** look at five files in one step, not in five.

The agent also picks its own command timeout, with a ceiling it must justify:

> The run tool's timeout_seconds is yours to choose: 60 or less by default, longer (up to 1800) only for a build or test you name in reason. If answering would mean downloading or installing a large tool, stop and reply with what you found, or ask.

[project-chat-prompt.ts, line 95](../../../board/src/harness/project-chat-prompt.ts#L95)

**In plain words:** a long timeout is allowed for a build or a test suite, never for fetching a tool to answer a small question. This sentence exists because of the turn described under the first proposal below.

During the turn, the first tool result of each step carries a meter:

> `[Runtime meter] Step ${context.step + 1} of ${maxSteps} · prompt ${previousPromptBytes} bytes · cumulative ${usage.input?.total ?? 0} input (${usage.input?.cached ?? 0} cached) / ${usage.output ?? 0} output tokens · API estimate ${cost} · elapsed ${Math.floor((Date.now() - started) / 1000)} s of ${TURN_MS / 60_000} min.`

[project-chat-agent.tsx, line 306](../../../board/src/harness/project-chat-agent.tsx#L306)

**In plain words:** the agent always knows how many steps, tokens, dollars and minutes it has used out of the turn's budget (by default 100 steps and 45 minutes).

### The no-progress guard

If the agent keeps working without changing anything, the board interrupts once:

> `[Board] You have taken ${steps} steps without changing a file. Reply now with what you found, or say what you still need.`

[turn-progress.ts, line 97](../../../board/src/harness/turn-progress.ts#L97)

**In plain words:** after fifteen steps (a workspace setting) in which no file in the checkout changed, the next model call carries this line, once per turn. It is a nudge, not a stop.

### Merging

> At the end of every turn the board commits what is uncommitted in your checkout (your reply's first line is the message), rebases your branch onto the project's main branch and fast-forwards main, so your work lands in the project folder. Call merge to do that sooner. If a merge conflicts, the next turn starts by asking you to resolve it in your checkout.

[project-chat-prompt.ts, line 115](../../../board/src/harness/project-chat-prompt.ts#L115)

**In plain words:** the agent does not need to commit or push. Its reply's first line becomes the commit message, so that line should say what changed.

### The summary page

Each project has one HTML page in its repository that the board shows as the project's outcome.

> Keep the project's outcome page, .apetown/index.html in its repository, up to date and commit it: one self-contained HTML page the owner sees on the board as the project's outcome, summarising what the project makes and where it stands.

[project-chat-prompt.ts, line 116](../../../board/src/harness/project-chat-prompt.ts#L116)

> The summary page shows live status from the board's endpoint GET /api/rays/" + ray + "/projects/" + projectId + "/status (from the page itself: fetch(\"../../status\")): head commit, package version and the version on npm, number of Markdown documents and their words, each project address with its HTTP status, and the last check results

[project-chat-prompt.ts, line 117](../../../board/src/harness/project-chat-prompt.ts#L117)

**In plain words:** the page reads live numbers from the board when it opens, so it never shows a stale version or a stale test count. The same endpoint is a good target for a one-line check.

## What happens after the turn

When the agent replies, the board does four things in order.

First it merges. The board builds the repository's public documents from their sources, commits what is uncommitted, rebases the agent's branch onto main and fast-forwards main.

> It never touches the owner's files: when the owner's uncommitted edits touch a file the merge would change, or main cannot fast-forward, it says so in one plain line and tries again at the end of the next turn. A rebase conflict is undone at once and the next turn starts by asking the agent to resolve it in its checkout.

[agent-merge.ts, lines 7-9](../../../board/src/harness/agent-merge.ts#L7-L9)

**In plain words:** a merge that cannot happen safely is postponed and reported in the reply. Nothing the owner is editing gets overwritten.

Second, the board folds the finished turn into the context file as a record and shrinks old records if the file has grown past its limit. Third, it updates the search index that `history_search` reads.

> Fold the finished turn into the context file before the board sees it finished, so the next turn reads it.

[project-chats.ts, line 660](../../../board/src/harness/project-chats.ts#L660)

Fourth, it runs every requirement's check against the merged code.

> When a project agent's turn ends with a reply, the board runs every requirement of that project (the result's own check line, each card that has a saved check) and records the results where the board shows them: each card's lane, and the project's "after the last turn" line (lastTurnChecks). It never starts a turn by itself: a failure is information for the owner, not a reason to spend another turn.

[turn-checks.ts, lines 3-6](../../../board/src/turn-checks.ts#L3-L6)

**In plain words:** after every turn each card moves to Failing or Passing according to the code that is now on main. A red card does not wake the agent; the owner decides whether it gets another turn.

## What to improve in the prompt

Each proposal below starts from a turn that went wrong in a real workspace. The turns can be found with `history_search` in that workspace; here they are described in plain words.

### 1. Stop an open-ended search at the first good answer

The owner asked the jsx-ai agent to find one spelling typo in the documentation and fix it. The turn ran 47 steps over twelve minutes, one shell command per step. It wrote a fresh spell-checking script almost every step, installed Python packages twice along the way, and at step 42 installed a grammar checker that downloads a 259 MB Java server under a 600-second timeout. It never fixed a typo; the owner stopped it. The rule against installing large tools came from this turn, but the agent had already installed smaller tools before the large one, and nothing told it that "one typo" means it may stop at the first.

Current text ([project-chat-prompt.ts, line 95](../../../board/src/harness/project-chat-prompt.ts#L95)):

> If answering would mean downloading or installing a large tool, stop and reply with what you found, or ask.

Proposed text:

> Install nothing to answer a question. When the owner asks for one thing (one typo, one bug, one example), act on the first good candidate you find and reply. If the tools already in the checkout cannot answer within about ten steps, reply with what you found.

Why: the limit should be on the search, not only on the size of what gets downloaded.

### 2. Make the no-progress line final, and count board edits as progress

In the proxy-relay chat the owner asked for more complete requirements. After 15 steps of reading code, the board sent its no-progress line. The agent ran three more commands, wrote test scripts into a temporary folder outside its checkout, hit a 70-second timeout, and the turn ended on a connection error with nothing saved. In the chatgpt-bridge chat the same line fired just before the agent made the three `check_save` calls the owner had asked for: board edits change no file, so the guard counted real work as no progress.

Current text ([turn-progress.ts, line 97](../../../board/src/harness/turn-progress.ts#L97)):

> [Board] You have taken ${steps} steps without changing a file. Reply now with what you found, or say what you still need.

Proposed text:

> [Board] ${steps} steps without a change to your checkout or the board. Make your next response the reply: what you found, what you changed, and what you would do next. Call another tool only if it finishes what the owner asked.

Why: "reply now" was read as advice. The proposal also needs a small code change in the same file: a successful `check_save`, `board_requirement_add` or `board_card` should reset the count, like a file change does.

### 3. Commits by others are shown only once, so never drop them silently

The owner told the jsx-ai agent: "Run the whole jsx-ai test suite once and reply in one line with how many tests pass. Change no files." That message opened with ten commits by others and a note of 46 more, among them a new public function in the library. The agent ran the tests and replied in one line; it never looked at the commits and never mentioned them. The board then moved its pointer past those commits, so the next turn did not see them either. This time an existing card already covered the new function, but the agent could not have known that without looking.

Current text ([outside-commits.ts, line 86](../../../board/src/harness/outside-commits.ts#L86)):

> Do it briefly and only for meaningful changes: no cards for typo fixes, formatting or version bumps. Then go on with the owner's message.

Proposed text:

> Do it briefly and only for meaningful changes: no cards for typo fixes, formatting or version bumps. Board cards are not files, so "change no files" does not skip this. If the owner's message rules out any other work, end your reply with one line naming the meaningful commits you did not act on: you are shown them only once.

Why: an owner's narrow request and this standing rule collided, and the rule lost without a trace.

### 4. Search the whole history before saying something was never said

Asked "what exactly did I say earlier about where checks live", the jsx-ai agent searched only its own chat and replied that the raw history did not hold such a message. On the next turn it searched every chat, found the owner's words in the workspace's older history, and had to apologise. The tool can search everywhere (`all_chats`), but the rule never says when to.

Current text ([project-chat-prompt.ts, line 50](../../../board/src/harness/project-chat-prompt.ts#L50)):

> Before you state what the owner asked or decided, or what was done in an earlier turn, check it in the raw history with history_search (your context file holds only summaries), and quote the owner's exact words when they matter.

Proposed text:

> Before you state what the owner asked or decided, or what was done in an earlier turn, check it in the raw history with history_search (your context file holds only summaries), and quote the owner's exact words when they matter. Before you say something was never said or done, search again with all_chats: true; the older history of the workspace is there.

Why: "not found" is a claim too, and it is the one most likely to be wrong.

### 5. Say that other projects belong to their own agents

The owner sent a message about jsx-ai to the proxy-relay chat by mistake. The agent tried three board tools with jsx-ai's project ID; each was refused with "Choose a project this agent watches". It then answered well, but only after those calls. The tool descriptions invite the attempt: their `project` parameter reads as if any project of the workspace were allowed.

Current text ([project-chat-prompt.ts, line 62](../../../board/src/harness/project-chat-prompt.ts#L62), the same in board_card, board_requirement_add and check_save):

> Project ID, or the result number for a numbered project (default: the active project).

Proposed text:

> Your own project's ID (the default). Other projects have their own agents: if the owner's message is about another project, say so in one line and name that project's chat.

Why: one sentence saves a turn of refused calls, and an agent that only touches its own project is the design.

### 6. Most sites cannot be framed on the summary page

Asked to include the npm package and the GitHub page on the summary page, the jsx-ai agent built the frames, found that both sites refuse to load inside a frame, and replaced them with links and a CDN workaround. The prompt had told it the page "may embed the live site in an iframe", which it read as any site.

Current text ([project-chat-prompt.ts, line 116](../../../board/src/harness/project-chat-prompt.ts#L116)):

> It may embed the live site in an iframe and screenshots; its own inline scripts run, and it may connect only to the board.

Proposed text:

> It may embed the project's own live site in an iframe, and screenshots; npm, GitHub and most other sites refuse to be framed, so link to them and show their facts (the npm version, the head commit) from the board's status endpoint. Its own inline scripts run, and it may connect only to the board.

Why: the status endpoint already reports the npm version and head commit, which is what the owner wanted to see.

### 7. Describe the summary page once

The summary page is explained twice in every request: in the system text and again in the context file's Brief. The two copies already differ: only the Brief says the owner may edit the page and that the agent must keep those edits. Meanwhile the Brief holds nothing else but the chat's name, so the agent's "brief" carries no words of the owner's about the project.

Current text ([chat-context.ts, line 34](../../../board/src/harness/chat-context.ts#L34)):

> Outcome page: keep .apetown/index.html in the project's repository up to date and commit it. It is the project's summary page, shown on the board as its outcome: what the project makes and where it stands. It may embed the live site, screenshots and status. Use it for live status (package version, check results, site status). The owner may edit it too (its commits say 'Summary page edited by the owner'): keep their changes when you update it.

Proposed text: remove the outcome-page paragraph from the Brief, and add its last sentence to the system text's summary-page rule:

> The owner may edit the page too (its commits say "Summary page edited by the owner"): keep their changes when you update it.

Then let the Brief hold the owner's own words about the project: its objective and purpose as written on the board.

Why: a rule stated twice drifts, and the Brief is the only place the owner can steer the agent in their own words.

### 8. Give tests the time they need, and say the timeout rule once

"60 seconds or less" appears four times in every request: twice in the system text, once in the run tool's description and once in its `timeout_seconds` parameter. The exception for builds and tests is always the second half of the sentence. In practice agents keep 60 seconds for tests too. In the chatgpt-bridge turn the agent ran three test files with a 60-second limit, and the command was stopped at 60 seconds without a result. In the proxy-relay turn a test script was stopped at 70 seconds. Both turns spent their next steps working around a test run that only needed more time.

Current text ([project-chat-prompt.ts, line 111](../../../board/src/harness/project-chat-prompt.ts#L111), repeated in line 95):

> Use bash (run) for files and commands in your own checkout, with short timeouts (60 s or less) unless it is a build or test.

Proposed text, in the system text only:

> Use bash (run) for files and commands in your own checkout. Give a test run or a build the time it needs (up to 1800 s, naming it in reason); give everything else 60 s or less.

and remove the timeout sentence from the context paragraph (line 95), keeping the full rule in the `timeout_seconds` parameter, where the agent reads it at the moment it chooses.

Why: putting the exception first tells the agent what to do with the command it most often gets wrong, and saying it once makes every request shorter.
