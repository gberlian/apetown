# Projects and repositories

A workspace holds projects. Each project has one agent and one repository.

## One agent per project

A project gets its agent when the workspace has a signed-in provider. The agent works in its own checkout of the project's repository, so its work never mixes with another project's. Its chat, its [context file](context-file.md) and its [skills](skills.md) belong to that project.

## One repository per project

**New project** asks for a name, an objective, an optional purpose and where the project's code lives:

![The New project form, with GitHub repository chosen](img/new-project.png)

| Choice | What the board does |
|---|---|
| New repository | Makes an empty Git repository with one first commit, named after the project, in the folder set under **New repos go in** in Settings. Without that setting it goes inside the project's own folder. |
| Existing folder | Uses a folder on your computer, given by its full path. A folder that is not a Git repository yet becomes one. The folder must be outside the workspaces folder. |
| GitHub repository | Clones it, given as `owner/name` or its github.com address, into the same place a new repository would go. A private repository needs access set up in Git first. Cloning stops after 3 minutes. |

A repository that another project already uses, in any workspace, is refused: each project has its own. For GitHub this is checked by the remote address, so two clones of the same repository are refused too.

## The Repo tab

The project's **Repo** tab shows where the repository is:

- the folder on disk;
- its remote, when it has one;
- the current branch;
- the last commit;
- the number of uncommitted files, or "None uncommitted".

Below that are the project's commits; click one to see its changes.

## What the board writes into the repository

Each task you add is committed as a Markdown file under `.apetown/requirements/`. The project's [summary page](summary-page.md) lives beside it in `.apetown/index.html`.
