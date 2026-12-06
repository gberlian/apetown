# Summary page

Each project has a summary page: one page, `.apetown/index.html` in the project's repository, that shows what the project makes and where it stands. The board shows it as the project's outcome.

## From day one

Until the agent writes its own page, the board shows a starter in its place. It is generated each time it is opened, so it always shows the current states, and nothing is written into the repository. It shows:

- the project's title, its result line and its purpose;
- the requirements, each with its last check state (Passing, Failing, Needs detail, Check failed to write, Waiting for a check) and when it last ran;
- the live site in a frame, when the project has one;
- the repository's files (`index.html`, `README.md`, documents in `docs`), each opening in a new tab.

## Who writes it

The project's agent. Its instructions tell it to start from the starter, keep its parts and a Files list, keep the page up to date and commit it; the brief at the top of its [context file](context-file.md) says the same. The page may embed the live site, screenshots and status. Images it uses can sit beside it in `.apetown/`.

## What the outcome shows

The outcome window shows the summary page: the agent's own, else the starter. The files are reached from the page itself, not from a second tab. A project can be set to show its live site or a file instead; the board keeps that choice.

## No scripts

The page is plain markup and styles: scripts never run in it, and it cannot submit forms. It loads its own files from the repository plus images, media and frames from web addresses. Because it runs no scripts, the board frames it as its own address, so a site that allows only the board to frame it still loads inside the page. Every dot-folder in the repository other than `.apetown` stays closed to it.
