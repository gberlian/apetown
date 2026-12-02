/** One git process at a time for the board's background reads (Repos tab, commit evidence).
 * 1 Dec: starting a process on Windows blocks the event loop for tens of milliseconds, and the board started
 * dozens at once (three per repo per project every minute), which froze it for seconds. Here they run one after
 * another with a short pause between. 2 Dec: a start still blocked the loop 50-1400 ms on this machine, so the
 * processes are now started on a worker thread (off-thread.ts) and never block requests. */
import { execFileOff } from "./off-thread.ts";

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
  void execFileOff("git", ["-C", job.dir, ...job.args], { timeout: job.timeout, maxBuffer: job.maxBuffer })
    .then((r) => job.resolve({ stdout: r.stdout, stderr: r.stderr, status: r.status ? 1 : 0 }))
    .finally(() => setTimeout(next, 25));
}
