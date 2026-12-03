# ARPE board port verification

Inputs: ARPE `e28e6e2` and reference ray-board `a13b409`. This is a changed-file overlay, not a complete checkout. Apply it at the ARPE root. `PORT-PLAN.md` records the module comparison and deliberate exclusions. No new runtime dependencies, private transport, or machine-specific project path is introduced.

## Ported features

| Reference source | ARPE changes and adaptations | Focused tests |
| --- | --- | --- |
| `src/services.ts` (queued sync) | `board/src/services.ts`: per-project in-flight and queued promises; retries enter reconciliation instead of launching outside it. After asynchronous probes the manager rechecks its entry and wanted state; closed/stopped entries cannot launch. A failed reconciliation does not poison the queue. | `test/port-service-sync.test.mjs` |
| `src/services.ts` (exit adoption) | Recheck the port on retry; keep restart counters and log adoption. Preserve original startup adoption; use local bindings, reject ambiguous or own-board PID, support Windows `netstat`, Unix `lsof`, Linux `ss` fallback. An unidentified listener is not adopted. Spawn errors also release the entry for retry. Adoption follows the existing kit contract: the declared port is intended for management. | `test/port-service-adoption.test.mjs` |
| `src/checks.ts` (owner priority) | `board/src/checks.ts` and server: one separate manual-check permit rather than the reference's unrestricted bypass. Duplicate check requests still share a pending promise, including already-queued scheduled checks. Existing authorization and on-disk history format retained. | `test/port-priority-checks.test.mjs` |
| `src/locale-client.js`, `src/locale.ts` (settings language) | Existing locale client mounts its selector in Settings > Board or the generic settings dialog. Retain header switch on pages without settings or when the feature is disabled. Default English and existing translations unchanged. | `test/port-settings-language.test.mjs` |
| `src/decision-notifications.ts`, `src/shared-api.ts` (waiting-project list and periodic refresh) | Reuse the kit's existing notification panel and local server. Lightweight mode requests only decision items and visible project names, includes pending application decisions, retains the last successful list on errors, and removes stale decision read marks after successful full-list refresh. Keep the old category menu as an opt-out. | `test/port-lightweight-notifications.test.mjs` |

`board/src/config.ts`, `board/src/install.ts`, and `board/src/server.ts` wire the five booleans into the existing managed settings file and preserve them on reinstall. Defaults are enabled on a fresh install. `README.md` describes the user-visible behavior and opt-outs. `CHANGELOG.md` records the changes. Every delivered source file is complete at its repo-relative path.

## Executed verification

Platform: Linux, Node v22.16.0. Both input archives were extracted independently; the baseline was not edited. Bun could not be found. The requested command was attempted in both the baseline and patched root:

```text
$ bun install && bun test
bash: line 1: bun: command not found
exit 127
```

The separate patched-root `bun test` attempt likewise exited 127 with `bun: command not found`. A package lookup for the Bun binary (`npm view @oven/bun-linux-x64 version --fetch-retries=0 --fetch-timeout=5000`) failed with `EAI_AGAIN` resolving the npm registry. Thus the requested Bun acceptance run did not execute; this is not a claim of a passing Bun suite.

### Focused feature tests (final revision)

```sh
node --experimental-strip-types --test test/port-*.test.mjs
```

Exit 0. Actual TAP result (test names and summary):

```text
ok 1 - lightweight bell makes two requests, excludes hidden projects and prunes only obsolete decision read marks
ok 2 - waiting route is GET-only, opt-out restores prior route behavior, hidden folders excluded
ok 3 - owner run uses a separate permit, with one owner request at a time
ok 4 - manual declarations and cross-origin requests remain rejected
ok 5 - retry adopts a live listener after a real address collision instead of spawning a duplicate
ok 6 - unidentified listener never becomes a service; retries retain backoff and count
ok 7 - exit adoption opt-out keeps serialized retries but does not probe during retry
ok 8 - simultaneous syncs share one queued pass and launch only once
ok 9 - a failed sync does not poison the queue; stop during a probe prevents a launch
ok 10 - settings-only mode mounts one language control and defaults to English
ok 11 - missing settings preserves reachable language control; disabled mode keeps header switch
1..11
# tests 11
# suites 0
# pass 11
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2199.563308
```

The collision test starts a real temporary TCP listener and a separate service process which hits an address-in-use error, then checks the adoption result and Linux OS PID lookup. The first port probe and adoption PID are injected to deterministically reproduce the race; the retry uses a real TCP probe. Other tests use isolated temporary project directories and browser DOM/fetch doubles, not a live browser or live agent.

### Broader Node regression comparison (final revision)

Since the repository includes Node tests as well as Bun-only tests, the following command was executed from each separate repo root with identical offline-oriented npm settings. It selects every root Node test and the board source tests importing Node's test runner:

```sh
export npm_config_fetch_retries=0 npm_config_fetch_timeout=5000
node --experimental-strip-types --test test/*.test.mjs test/index.js $(grep -rl 'node:test' board/src --include='*.test.ts')
```

Baseline exit 1, actual summary:

```text
1..87
# tests 87
# suites 0
# pass 79
# fail 7
# cancelled 0
# skipped 1
# todo 0
# duration_ms 35852.169186
```

Patched exit 1, actual summary:

```text
1..98
# tests 98
# suites 0
# pass 90
# fail 7
# cancelled 0
# skipped 1
# todo 0
# duration_ms 35926.620328
```

Both executions reported the same seven failing tests. The raw `not ok` lines from each run are identical:

```text
not ok 2 - board/src/harness/executor.test.ts
not ok 5 - board/src/harness/wake.test.ts
not ok 25 - arpe-demo example: actual browser Check passes five of five and captures both widths
not ok 78 - packed npm CLI starts and stops the board
not ok 79 - installed board: slug, initial answer, owner fields, insights, continuation, planned work, explicit installed agent
not ok 80 - saved answers survive partial insight/goal writes and research decision retry; receipts prevent duplicates
not ok 81 - portable path validation, symlink/junction refusal, guest isolation, and legacy answer compatibility
```

Failure output observed on both baseline and patched checkout:

| Test | Error excerpt (both runs) |
| --- | --- |
| `board/src/harness/executor.test.ts` | `TypeError [ERR_UNKNOWN_FILE_EXTENSION]: Unknown file extension ".tsx"` for `board/src/harness/runner.tsx` |
| `board/src/harness/wake.test.ts` | Same `.tsx` loader failure |
| Actual browser Check | `net::ERR_BLOCKED_BY_ADMINISTRATOR`; `exit 1`; `1 !== 0` |
| Packed npm CLI starts and stops | `Installing Bun into the managed installation directory...`; `curl: (6) Could not resolve host: github.com`; `bash exited 6` |
| Installed board: slug / initial answer | `npm error code EAI_AGAIN`; `getaddrinfo EAI_AGAIN registry.npmjs.org` for the existing `jsx-ai` dependency |
| Saved answers / retry | Same installer dependency lookup failure |
| Portable path validation / guest isolation | Same installer dependency lookup failure |

Both runs skipped `browser: create dialog opens each questionnaire and saves selected cards`. The patched run added eleven passing tests; no additional Node failures were observed. An earlier root-only run (without the source tests) reported baseline 60 pass / 5 fail / 1 skipped; patched at that intermediate revision 70 pass / 5 fail / 1 skipped. Three installer failures in that earlier comparison timed out instead of returning a DNS error. Bun-only tests, actual Windows/macOS process handling, and clean installs requiring downloaded packages or external processes remain unverified.

## Privacy verification

The scan was against the complete contents of all nine changed board source files and the five new test files (not just added lines). The temporary, external pattern file contained the two requested drive roots with either slash separator, the requested bridge-name string (case-insensitive), the reference's explicit private-project allowlist names and private project identifiers found in its maintenance scripts, plus the kit deny-list terms. No actual human owner-name list was supplied or identified; unknown owner aliases cannot be independently certified. The pattern file is not distributed because it contains reference-specific names.

Executed command (from patched root; file list and patterns were generated outside the checkout):

```sh
grep -Ein -f /tmp/arpework/privacy-patterns $(cat /tmp/arpework/changed-code)
```

Actual stdout (empty):

```text
```

Exit 1 (no matches, not a grep error). No owner paths, known private project identifiers, or bridge-name matches in the delivered code. The existing broader kit scan `bash test/no-private.sh` was also run on the baseline and final patched tree. Both exited 1 with the same `FAIL private: IPv4 addresses` findings, all pre-existing literal loopback addresses in `tools/sandbox-clean-install.ps1` lines 364 and 384 and `test/lib/reaper.mjs` line 50. These unrelated files are unchanged. The targeted requested grep is clean; the full-tree scanner is not claimed clean.

## Verification handoff

Overlay the archive at the original ARPE root, then run `bun install && bun test` on a machine with Bun and network/package access. Run the installed-board clean-install tests on Windows and macOS/Linux as appropriate. The Node fallback result establishes regression parity for the tested environment, not full Bun or cross-platform acceptance.
