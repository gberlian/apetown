# README comparison

Reference: [Gas Town README](https://github.com/gastownhall/gastown), read 28 November 2026. Its introduction places a problem summary and architecture before a glossary of named roles and objects (Mayor, Town, Rigs, Crew, Polecats, Hooks, Convoys, Beads and Molecules), followed by installation, a runnable quick start and workflow diagrams. Apetown introduces its own file-based vocabulary in that position; it does not import Gas Town's runtime roles.

| Gas Town section | Apetown section |
|---|---|
| Overview / Architecture | Overview / Architecture (Mermaid) |
| Core Concepts | Core concepts: ray, result, plan card, check, handoff, decision, insight, board |
| Installation | Installation (Bash and PowerShell) |
| Quick Start Guide | Quick start / Work loop (sequence diagram) |
| Common Workflows | Common workflows: demo, daily loop, sharing, review |
| Runtime Configuration | The board (configuration) |
| Key Commands | Key commands |
| Cooking Formulas | Omitted; no equivalent claimed |
| Activity Feed / Dashboard | The board |
| Monitoring & Health | Daily goal loop / checks |
| Merge Queue (Refinery) | Review agent replies (manual review, different mechanism) |
| Scheduler | The board (check scheduling only) |
| Seance | Daily goal loop (resume file) |
| Wasteland Federation | Omitted; sharing is a separate local mechanism |
| Telemetry | The board (local stats) |
| Advanced Concepts / Project Roles / Tips | Core concepts / Common workflows |
| Shell Completions | Omitted |
| Design Documentation | Linked guides |
| Troubleshooting | The board / Verification |
| License | License |

## Command audit

The `arpe` executable name is retained because the supplied installer and `board/src/arpe-cli.ts` use it. The CLI dispatch implements new, list, board, open, stop, restore, note and share; share implements start, stop and invitations. Installer examples use the existing `install.sh` and `install.ps1`; legacy commands are the existing `tools/checks.mjs` and `tools/board.mjs` interfaces. Test and capture commands name the supplied scripts. Source inspection is not a fresh installation or execution of each command.
