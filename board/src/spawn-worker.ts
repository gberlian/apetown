// Runs child processes for the board on a worker thread (2 Dec: on this machine one process start blocks the
// thread that starts it for 50-1400 ms, which froze the board's event loop and timed out the owner's chat sends).
import { execFile } from "node:child_process";
import { runCollect } from "./run-collect.ts";

declare const self: Worker;
self.onmessage = (event: MessageEvent) => {
  if (event.data?.kind === "collect") {
    const { id, argv, cwd, timeout, limit } = event.data as { id: number; argv: string[]; cwd: string; timeout: number; limit: number };
    void runCollect(argv, cwd, timeout, limit).then((r) => self.postMessage({ id, ...r }),
      (e) => self.postMessage({ id, first: new Uint8Array(), last: new Uint8Array(), exitCode: null, timedOut: false, spawnError: String(e) }));
    return;
  }
  const { id, file, args, cwd, timeout, maxBuffer } = event.data as { id: number; file: string; args: string[]; cwd?: string; timeout: number; maxBuffer: number };
  try {
    execFile(file, args, { cwd, encoding: "utf8", windowsHide: true, timeout, maxBuffer }, (error, stdout, stderr) => {
      self.postMessage({ id, stdout: String(stdout ?? ""), stderr: String(stderr ?? "") || (error ? String(error.message) : ""),
        status: error ? (typeof (error as any).code === "number" ? (error as any).code : 1) : 0 });
    });
  } catch (e) { self.postMessage({ id, stdout: "", stderr: String(e), status: 1 }); }
};
