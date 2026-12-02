# Clean Windows install audit and test

## What is being tested

The original `tools/clean-install.ps1` derives the repository root from its parent directory. That is the reason the replacement and the `.wsb` file live in `tools/`. The upload did not include a full checkout. In particular, `board/src/install.ts`, `tools/rpm-check.ts`, the CLI wrappers, package manifests and the server code were not available for inspection. The audit below distinguishes the PowerShell bootstrap from those unknowns.

The old test is a useful functional smoke test, not a clean-machine test. It substitutes `HOME`, but keeps the real Windows user, `USERPROFILE`, `APPDATA`, user registry, host PATH, native tools and installed caches. It runs the same PowerShell version as its caller. It temporarily changes the real user's PATH, and its cleanup cannot be trusted if the process is killed. It chooses a free port rather than making a conflict. It checks the stopwatch only after all calls return; a hung command can exceed 15 minutes indefinitely. Its 404 request uses `-SkipHttpErrorCheck`, which does not exist in Windows PowerShell 5.1 [3, 4].

## Assumption coverage

"Yes" means the test is designed to exercise and check that condition. It does not mean the test has been executed or passed. "No" means the condition is not established. A qualified Yes applies only to the stated scenario.

| Assumption | Covered before (yes/no) | Covered now (yes/no) | Evidence, remaining risk |
|---|---|---|---|
| No Bun | No | Yes | Old PATH could select host Bun. Guest rejects visible Bun and `.bun`, downloads a managed `bun.exe`, checks its location and runs `--version`. |
| No Git | No | Yes | README required Git for checkout. Guest rejects Git and downloads the full source ZIP. It does not install Git. If the application needs Git, the test fails; its dependency is unknown. |
| Windows PowerShell 5.1 only | No | Yes | Old test inherits caller version and uses a PS7-only option. Guest runs native Windows PowerShell 5.1 and rejects `pwsh`. The 404 check catches the PS5.1 HTTP exception and checks the actual status. |
| Ordinary execution policy | Yes | Yes | Both explicitly use process-level `-ExecutionPolicy Bypass -NoProfile`; the new guest records effective and Group Policy settings. No system policy is changed. |
| Restricted enterprise execution policy / application control | No | No | Group Policy takes precedence over process policy [5]. AppLocker/WDAC, enforced signing and organization controls need a representative managed machine. |
| Corporate proxy | No | No | Bootstrap uses `Invoke-WebRequest` and requires access to GitHub release/CDN URLs. PS5.1 has proxy and proxy-credential parameters [3], but no explicit proxy configuration was supplied. Bun package downloads may have separate proxy behavior. Guest network does not establish a corporate PAC, authenticated proxy, TLS-inspection CA or restricted registry route. |
| Spaces in install HOME path | Yes | Yes | Old test uses `home with spaces`; new `-UnicodeHome` run exercises the install and project paths with spaces as well as accented and CJK characters. Source extraction always uses such a path. |
| Non-ASCII install HOME path | No | Yes | `-UnicodeHome` exercises actual file, CLI, native runtime and project paths, not a renamed Windows account. |
| Actual Windows user name/profile with spaces or non-ASCII | No | No | Sandbox uses its own real account. Altering HOME alone cannot prove that Windows account names, `USERPROFILE`, Known Folders, APPDATA, registry or scheduled task paths work with those names. Use a clean VM with such a local user. |
| OneDrive-redirected Known Folders | No | No | Bootstrap uses HOME/USERPROFILE and TEMP, not Documents/Desktop. The unavailable application may use Known Folders or OneDrive paths. Requires an actual redirected account with OneDrive running. |
| ARM64 | No | Yes | Conditional: run on an ARM64 Windows 11 host with `-RequireArm64`. It refuses a non-native ARM64 guest and exercises the actual managed Bun download and project checks. No ARM64 run has been performed. Windows Sandbox supports ARM64 on Windows 11 22H2+ [2]. |
| Defender real-time scanning active during download | No | Yes | Conditional: `-RequireDefender` fails unless the guest reports both antivirus and real-time protection enabled. No exclusions, disabled scanning or retries that hide time are used. A normal run records whether the state could be confirmed. |
| Defender specifically delayed/locked/quarantined the download | No | No | Active protection is not proof of a scan event, slowdown, sharing violation or quarantine. A clean Defender-enabled VM and its security logs are needed to reproduce those cases. Do not disable security controls. |
| Default port free | No | Yes | Original picks an ephemeral port. Baseline tests documented port 5195 without overriding it. |
| Default port already taken | No | Yes | Conditional: `-OccupiedPort` holds 5195 on loopback and uses documented `-Port` with another port; checks the original listener remains through uninstall. This proves the manual workaround if it passes, not automatic port discovery or a particular failure message. The alternate port can still race. |
| Automatic recovery when port 5195 is taken | No | No | The attached README documents `-Port`, not automatic fallback. Server code is missing. Do not change server port behavior without it. |
| No Node / host package cache | No | Yes | Guest rejects visible Node and prior managed files; maps only test files and a blank evidence directory. Source ZIP must not include `.git` or root/board `node_modules`. No host user or package cache is shared. |
| Persistent user PATH and wrapper | Yes | Yes | Checks registry entry, resolves the actual managed wrapper after rebuilding PATH from machine/user values, and checks removal and unrelated entries. This is not a test of Explorer's environment-change notification. |
| Fresh public source acquisition | No | Yes | Downloads the selected public commit inside the guest, logs its archive SHA-256, and extracts it. Published mode does not replace its installer. |
| 15-minute maximum, including a hang | No | Yes | Host starts a stopwatch at Sandbox launch; guest supervisor has an independent worker deadline; all required phases must complete before PASS. Missing/late result is a failure. |
| Real first project, board, RPM and scheduled check | Yes | Yes | Preserves original two-project, harness, RPM, board, scheduled check, share/viewer and uninstall checks. Adds first project's GOALS.md and first project elapsed time. |
| Browser-driven project creation and logged-in Claude/Codex agent | No | No | This is a headless CLI/API test (`RAY_NO_BROWSER=1`). No browser clicks, actual agent login, or agent turn are exercised. |
| Ordinary non-admin Windows account / Windows Home edition | No | No | Sandbox has its own disposable account and is not available on all Windows editions. A separate standard-user clean VM is needed for this claim. |

## Other installer assumptions and fixes

- The full repository must be present next to `install.ps1`. The wrapper now checks `board/src/install.ts` before downloading Bun. It still cannot run the TS code without the rest of the project.
- The old wrapper treated any command named `bun` or `node` as a usable runtime. An alias or function has no executable `.Source` suitable for this use. Limit lookup to applications.
- Bun releases use `bun-windows-aarch64` for Windows ARM64 and `bun-windows-x64` for x64 [6, 7]. The original ARM64 asset name is correct. The current Bun docs describe the baseline archive as a compatibility alias; the wrapper now uses the canonical x64 asset and its matching internal folder. Architecture detection now considers `PROCESSOR_ARCHITEW6432` and rejects unsupported architectures instead of silently assuming x64. An emulated PowerShell process may not report native ARM64 correctly; the ARM64 test requires the native process.
- Downloading latest Bun assumes GitHub's redirects, network, certificate trust, a writable TEMP directory, enough disk space, an extractable ZIP and a runnable executable. Bun is not pinned or hash-verified against a publisher manifest. The test records the runtime version; it is not a supply-chain verification. Disable only PowerShell progress rendering during the download, not security scanning.
- The old no-settings uninstall branch returned before removing a stale managed-bin PATH entry. The fix removes that entry when the managed directory is absent (including after removal of a bootstrap-owned directory). It does not remove an unowned directory or purge an unknown project root. The test injects a stale entry after normal uninstall and runs uninstall again.
- The runtime and CLI must handle paths with spaces, Unicode, long paths and shell metacharacters. The test exercises spaces and Unicode; actual long paths, `%`, `&`, bracket characters, UNC paths and unusual environment variables remain unverified. The existing `HOME` preference over `USERPROFILE` is retained because the TS code is unavailable.
- The installer assumes user PATH is writable and that the child installer succeeds and starts the server. The test checks the registry, runtime, wrapper, board HTTP endpoints and the project data. It does not prove every startup mechanism or preservation of every Windows registry type.
- The source ZIP is a snapshot, not a Git checkout [8]. Git metadata, submodules, LFS behavior, dependency availability, agent tooling and Git use inside the TS installer are not established by these attachments. A failure in the no-Git run is a real failure of this route, not a reason to add host Git to PATH.
- An open port, slow disk/network, low memory, denied writes, locked/quarantined files, an unavailable dependency registry, or a board that never becomes healthy must cause failure rather than an optimistic PASS. The guest deadline covers the observable run; no guarantee of success is inferred from the code.

## Running the test

Apply the files at their archive paths in the checkout. On Windows 11 with Windows Sandbox enabled [1, 2], open Windows PowerShell in the repository root. Close any existing Sandbox first. Choose the full public GitHub commit SHA that contains the source under test. Use the same commit for all runs. No local Git command is necessary.

```powershell
$commit = Read-Host 'Full public Apetown commit SHA'
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\clean-install.ps1 -Commit $commit
```

The default is **candidate overlay** mode. The guest downloads the public commit and overlays only the local revised `install.ps1`. Other local uncommitted changes are not tested. This mode is useful before publishing the installer fix. It cannot certify the published installer. The checkout must contain the supplied launcher, `.wsb` template, and candidate installer. The launcher creates a separate absolute-path `.wsb` for every run, using the supplied template. Do not double-click the template directly.

Once the fixes are published, use the exact published commit:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\clean-install.ps1 -Commit $commit -Published
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\clean-install.ps1 -Commit $commit -Published -UnicodeHome
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\clean-install.ps1 -Commit $commit -Published -OccupiedPort
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\clean-install.ps1 -Commit $commit -Published -RequireDefender
```

Run each scenario in a newly opened Sandbox. Close the guest window after each result. The Defender run is only valid if real-time protection is confirmed. If the Sandbox image does not include an active Defender service, use a clean Defender-enabled Windows 11 VM for that separate requirement. On a native ARM64 host, repeat with `-RequireArm64` and `-Published`. The same switches can be combined, but separate runs make failures easier to attribute.

The launcher shares only two new folders: a read-only input with the test script, candidate installer and request JSON, and a writable output with logs and verdict. It does not map the checkout, credentials, profile, package cache or host PATH. Guest networking is enabled to reach GitHub and the dependency registries. A writable output mapping is required for host evidence; do not place other files in it.

The guest checks for Windows 11, PowerShell 5.1, absence of tools and old installation state. It downloads and extracts the source into a path with spaces and non-ASCII characters. Then it runs the installer with the README's process policy switch, verifies PATH and the managed runtime, creates a project, and checks the original regression suite. Each phase prints one `PHASE name PASS/FAIL seconds total=seconds` line. `INFO` lines identify the source, installer hash, architecture, runtime version and scenario. `FIRST_PROJECT` measures time to a usable CLI-created project page with the starter GOALS.md and card API. The scheduled-check phase proves the demo's check later. The entire run, including sharing, repeat uninstall and cleanup, must also pass.

The host's 900-second clock includes Sandbox launch/boot, guest source acquisition, setup, all checks and teardown checks, but excludes preparing the small test mapping and enabling the Sandbox feature. The guest's independent 900-second watchdog terminates its worker tree on timeout. The host fails if a final verdict is missing or late, even if a guest later reports success. If the Sandbox launcher handed off to another process, close the surviving guest window manually; no unrelated host process is killed. Closing it discards any detached guest processes and files. The host reports the evidence directory in TEMP. Keep `phases.log`, `result.json`, `worker.stdout.log`, and `worker.stderr.log` for the release record. A failure before worker startup may have only a host error or partial logs.

## Verification status and release gate

No Windows runtime, full repository, Sandbox, public commit SHA, ARM64 machine, managed proxy, OneDrive account or Defender-enabled VM was provided in this environment. The revised scripts have been reviewed statically, not executed or parsed by PowerShell. The public repository itself was not retrieved; the URL comes from the attached README. The candidate overlay and published modes are intended for the real checkout and public commit, not this three-file upload.

Do not mark the 15-minute claim as passed until a fresh published-mode baseline returns host exit code 0 and `TOTAL PASS`, with the matching commit and evidence files. Record the scenario and architecture. A failure of the regression suite, an absent verdict or any run beyond the deadline is not a pass. Test corporate policies, actual non-ASCII account names, OneDrive, standard-user installs, actual browser/agent flow and Defender-induced blocking in representative clean VMs before broadening the claim beyond this CLI/API path.

## Official sources

1. Microsoft, [Windows Sandbox configuration](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-configure-using-wsb-file) — networking, mapped folders, read-only mapping and logon commands.
2. Microsoft, [Install Windows Sandbox](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-install) — supported editions, prerequisites and ARM64 support.
3. Microsoft, [Invoke-WebRequest in Windows PowerShell 5.1](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/invoke-webrequest?view=powershell-5.1) — proxy, timeout, and basic parsing; no SkipHttpErrorCheck.
4. Microsoft, [Invoke-WebRequest in PowerShell 7.4](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/invoke-webrequest?view=powershell-7.4) — SkipHttpErrorCheck is available in newer PowerShell.
5. Microsoft, [About execution policies, Windows PowerShell 5.1](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_execution_policies?view=powershell-5.1) — process scope and precedence of Group Policy.
6. Bun, [Installation](https://bun.sh/docs/installation) — Windows downloads, architecture and baseline compatibility aliases.
7. Microsoft Windows Package Manager, [Bun 1.3.14 installer manifest](https://github.com/microsoft/winget-pkgs/blob/master/manifests/o/Oven-sh/Bun/1.3.14/Oven-sh.Bun.installer.yaml) — Windows x64 and aarch64 ZIP asset names and nested executable paths.
8. GitHub, [Downloading source code archives](https://docs.github.com/en/repositories/working-with-files/using-files/downloading-source-code-archives) — source ZIP snapshots and commit-specific URLs.
9. Microsoft, [Get-MpComputerStatus](https://learn.microsoft.com/en-us/powershell/module/defender/get-mpcomputerstatus) — Defender status reporting, not proof of individual file scans.
