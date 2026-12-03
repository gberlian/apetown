# Port plan

Baseline ARPE `e28e6e2`; reference ray-board `a13b409`. Compared `board/src` against `src` including nested modules, tests and scripts. Preserve kit install, local authorization, settings, providers and integrations. Identical modules need no port; differing modules grouped by subsystem below.

| Reference feature / source | Decision | Reason |
| --- | --- | --- |
| `services.ts`: single sync per project, queued sync and retry through sync | PORT | Avoid duplicate launches from concurrent keep-alive and manual requests. |
| `services.ts`: adoption after failed launch / address collision | PORT | Avoid repeated launches when a declared port already has a listener; retain existing adoption policy. |
| `checks.ts`: owner Run bypasses scheduled queue | PORT | Keep manual checks responsive using a separate bounded slot. |
| `locale-client.js`, `locale.ts`: language selection in Board settings | PORT | Remove duplicate header control when settings exist; English remains default. |
| `decision-notifications.ts`, `shared-api.ts`: lightweight waiting decisions, periodic refresh and pruning | PORT | Avoid fetching every project detail; retain legacy categories as an option. |
| `check-store.ts`, `checks.ts`, `stats.ts`, `restarter.ts`: per-project history, child-process migration, pruning and async writes | SKIP | Legacy kit CLI and demo tests read monolithic history; requires coordinated storage compatibility change. |
| `projects.ts`, `checks.ts`, `services.ts`, `harness/runner.tsx`, `executor-loop.ts`, `scripts/test-projects.ts`: hide/pause/reap test projects | SKIP | Kit already hides marked projects in lists and has isolated test cleanup; prefix-based deletion and killing persisted PIDs are unsafe; parking needs coordinated harness cancellation. |
| `restart-now-api.ts`, `restarter.ts`, `named-desktop.ts`, `parent-watchdog.ts`, `owned.ts`, `start-context.ts`: restart and process ownership | SKIP | Targets an external interactive Windows agent; kit disables this integration and uses its own lifecycle. |
| `card-handoffs.ts`, `card-handoffs-api.ts`, `card-modal.ts`, `projects.ts`, `goals.ts`, `rpm.ts`, `goal-write.ts`: GOALS handoffs and proof/status | SKIP | Generic handoff modules and tests exist; further status integration relies on private jobs or newer card-check model. |
| `card-status.ts`, `checks.ts`, `check-lib.ts`, `harness/check-context.ts`, `project-repos.ts`: card checks and repo selection | SKIP | Requires coordinated card schema, executor, repo resolution and history changes. |
| `new-project.ts`, journal tests, `onboard.ts`, `projects.ts`: creation journal, objective-first flow, rollback | SKIP | Different staged creation and provider contract; port journal and rollback together in a separate lifecycle change. |
| `sessions-api.ts`, `sessions-page.ts`, `session-context.ts`, `chat-send.ts`, `chat-export.ts`, `session-usage.ts`: interactive session list and targeted sends | SKIP | External agent registry and direct transport differ from kit inbox chat. |
| `decision-share.ts`, `share-server.ts`, `companies.ts`, `companies-page.ts`, `tailnet.ts`: sharing/auth | SKIP | Preserve independent guest listener and local guards. |
| `relay-usage.ts`, `harness/provider.ts`, `prices.ts`, `extra-tools.ts`, `tools.tsx`, `board-tools.ts`: catalog, usage and external tools | SKIP | Avoid private provider and transport assumptions. |
| `harness/worktree.ts`, `validate-cli.ts`, `preview.ts`, `live-check.tsx`, `executor*.ts*`, `tasks*.ts`, `runner.tsx`, `roles*.ts`, `inbox.ts`, `context.ts`, `events.ts`, `tool-execution.ts`, `turn-cli.ts`, `chat-view.ts`: worker isolation, validation, workflow and UI | SKIP | Interconnected harness redesign; preserve kit task/provider contract. |
| `wake-proposals.ts`, `waker.ts`, `pickup.ts`, `handover-windows.ts`, `ray-note.ts`, coordinator tests | SKIP | External wake/desktop/coordinator workflow. |
| `bench/*`, benchmark tests/scripts | SKIP | Live-provider benchmark not installable board behavior. |
| `safe-rm.ts`, `ray-cli.ts`, `config.ts`, `settings.ts`, `server.ts`: CLI/config/server orchestration | SKIP | Preserve kit architecture; adapt only selected hooks. |
| `project-arpe.ts`, `project-port.ts`, `project-skills.ts`, `services-tab.ts`, `projects-api.ts`, `projects-page.ts`, `page.html`, `apetown-theme.css`, `theme-client.js`, `themes.ts`: broader UI/layout | SKIP | Preserve kit-specific project model and styling. |
| `docs-list.ts`, `docs-page.ts`, `diff-page.ts`, `library.ts`, `decisions.ts`, `stats-page.ts`, export tests | SKIP | No isolated high-value fix selected; preserve document safety and existing contracts. |

Selected behavior uses optional `features` booleans in installed settings, enabled on fresh installs and individually reversible. No new runtime dependencies or external transport.
