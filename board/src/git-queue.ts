/** One git process at a time for the board's background reads (Repos tab, commit evidence).
 * 1 Dec: starting a process on Windows blocks the event loop for tens of milliseconds, and the board started
 * dozens at once (three per repo per project every minute), which froze it for seconds. Here they run one after
 * another with a short pause between, so a request always gets in between two starts. */
import { execFile } from "node:child_process";

export type GitResult = { stdout: string; stderr: string; status: number };
type Job = { dir: string; args: string[]; maxBuffer: number; timeout: number; resolve: (r: GitResult) => void };
const queue: Job[] = [];
let busy = false;

export function gitQueued(dir: string, args: string[], opts: { maxBuffer?: number; timeout?: number } = {}): Promise<GitResult> {
  return new Promise((resolve) => {
    queue.push({ dir, args, maxBuffer: opts.maxBuffer ?? 1 << 22, timeout: opts.timeout ?? 15_000, resolve });
    if (!busy) next();
  });
}
export function gitQueueLength(): number { return queue.length + (busy ? 1 : 0); }

function next(): void {
  const job = queue.shift();
  if (!job) { busy = false; return; }
  busy = true;
  const t0 = performance.now();
  let child;
  try {
    child = execFile("git", ["-C", job.dir, ...job.args], { encoding: "utf8", windowsHide: true, timeout: job.timeout, maxBuffer: job.maxBuffer },
      (error, stdout, stderr) => {
        job.resolve({ stdout: String(stdout ?? ""), stderr: String(stderr ?? ""), status: error ? 1 : 0 });
        setTimeout(next, 25);
      });
  } catch (e) { job.resolve({ stdout: "", stderr: String(e), status: 1 }); setTimeout(next, 25); return; }
  const ms = performance.now() - t0;
  if (ms > 200 && process.env.NODE_ENV !== "test") process.stdout.write(`slow git start ${Math.round(ms)} ms: git ${job.args[0]} in ${job.dir}\n`);
  void child;
}
