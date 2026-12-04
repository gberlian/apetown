/** Detached so a board or worker restart leaves the job's deadline and exit record intact. */
import { appendFileSync, existsSync } from "node:fs";
import { atomicWrite, spawnAsync } from "./tasks.ts";

const { HARNESS_JOB_LOG: log, HARNESS_JOB_EXIT: exit, HARNESS_JOB_CMD: command } = process.env;
if (!log || !exit || !command) process.exit(2);
const gitBash = "C:/Program Files/Git/bin/bash.exe";
const shell = process.platform === "win32" && existsSync(gitBash) ? gitBash : "bash";
const result = await spawnAsync(shell, ["-lc", 'exec >>"$HARNESS_JOB_LOG" 2>&1 </dev/null; eval "$HARNESS_JOB_CMD"'], {
  timeout: 30 * 60_000,
});
if (result.error) appendFileSync(log, "\n" + result.error.message + "\n");
atomicWrite(exit, String(result.error?.message.endsWith(" timed out") ? 124 : result.status ?? 1) + "\n");
