/** Starts the built-in role executor for a project (one task per project at a time), each run in its own Bun process
 * (executor-cli.ts) so the board's event loop never waits on an agent. Every status line the child prints calls
 * onChange, so the board wakes the project the moment a task is taken, passes or fails. */
import { existsSync } from "node:fs";
import path from "node:path";
import { nextTask } from "./executor.ts";
import { pausedFile } from "./events.ts";

const CLI = path.join(import.meta.dir, "executor-cli.ts");
const live = new Map<string, { id: string; pid: number; since: number }>();
export const executorFor = (ray: string) => live.get(ray) ?? null;

export function startExecutor(raysRoot: string, ray: string, onChange: () => void): string | null {
  if (live.has(ray) || existsSync(pausedFile(raysRoot, ray)) || existsSync(path.join(raysRoot, ray, ".board", "hidden"))) return null; // switched-off projects do no work
  let task; try { task = nextTask(raysRoot, ray); } catch { return null; }
  if (!task) return null;
  const env = { ...process.env, RAYS_ROOT: raysRoot };
  const p = Bun.spawn([process.execPath, CLI, ray, task.id], { cwd: path.dirname(path.dirname(import.meta.dir)), env, stdout: "pipe", stderr: "pipe", windowsHide: true } as any);
  live.set(ray, { id: task.id, pid: p.pid, since: Date.now() });
  const id = task.id;
  void (async () => {
    const dec = new TextDecoder(); let rest = "";
    const errText = new Response(p.stderr as ReadableStream).text().catch(() => "");
    try {
      for await (const chunk of p.stdout as ReadableStream<Uint8Array>) {
        rest += dec.decode(chunk, { stream: true });
        const lines = rest.split("\n"); rest = lines.pop() ?? "";
        if (lines.some((l) => l.startsWith("status "))) { try { onChange(); } catch {} }
      }
    } catch {}
    const err = await errText;
    const code = await p.exited;
    live.delete(ray);
    if (code !== 0) process.stdout.write(`executor ${ray} ${id}: exit ${code} ${err.replace(/\s+/g, " ").slice(-300)}\n`);
    try { onChange(); } catch {}
    // The next planned task starts at once, not on the next tick.
    startExecutor(raysRoot, ray, onChange);
  })();
  return task.id;
}
