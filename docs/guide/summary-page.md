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

## Live status

The board answers one address per project with what the project is right now, as JSON:

```
GET /api/rays/<workspace>/projects/<project>/status
```

From the summary page itself the same address is `../../status` (the page is served at `.../projects/<project>/preview/.apetown/index.html`). It reports:

| Field | What it holds |
|---|---|
| `commit` | the repository's newest commit: `short`, `hash`, `at`, `subject`, `branch` |
| `package` | `name` and `version` from `package.json`, and `published.version`: the version npm serves as latest (`null` when not published or not looked up yet; a private package is never looked up) |
| `documents` | `count` of Markdown files in the repository (ignored files left out) and the `words` in them |
| `services` | each address of the project (its named live address and the service the board runs for it): `url`, HTTP `status`, `ok`, `ms` |
| `requirements` | `total`, `inbox`, `failing`, `passing`, and each card's `text`, `lane`, last `exit` and `at` |
| `turnChecks` | the checks that ran after the agent's last turn |

The board never waits on the network for it: npm answers are kept for 30 minutes and address checks for 30 seconds, refreshed in the background, so the first call after a restart may report them as `null`. Add `?wait=1` to wait for fresh ones.

The starter fetches it on load and shows the version, the newest commit, the documents and words, each address with its status, and the check counts. A project's own page does the same with a few lines:

```html
<dl id="status"></dl>
<script>
fetch("../../status", { cache: "no-store" }).then(r => r.json()).then(s => {
  const rows = [["Version", s.package?.version], ["Commit", s.commit?.subject], ["Words", s.documents?.words]];
  const dl = document.getElementById("status");
  for (const [k, v] of rows) {
    const dt = document.createElement("dt"), dd = document.createElement("dd");
    dt.textContent = k; dd.textContent = v ?? ""; dl.append(dt, dd);
  }
});
</script>
```

### Checks against the status

Because the page reports what the project is, a requirement's check can often be one line against the same address:

```bash
curl -s "http://127.0.0.1:5195/api/rays/<workspace>/projects/<project>/status?wait=1" | jq -e '.services | all(.ok)'
curl -s ".../status?wait=1" | jq -e '.package.version == .package.published.version'
curl -s ".../status" | jq -e '.documents.words > 20000'
```

## Scripts

The page's own inline scripts run, so it can read its live status on load. Scripts from other addresses never load, it may connect only to the board, and it cannot submit forms. It loads its own files from the repository plus images, media and frames from web addresses. The board frames it as its own address, so a site that allows only the board to frame it still loads inside the page. Every dot-folder in the repository other than `.apetown` stays closed to it.

## Opening it

The summary sits beside the project's brief at the top of the project. ⤢ opens it in the board's reader at full size, ↗ in a new tab, and ✎ edits its HTML.
