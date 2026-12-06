// 6 Dec: the inbox validator and the agent watches re-read every project's tasks, chats and decisions every 1.5 s.
// Their files are replaced by rename (atomicWrite, linkSync), and a rename changes the folder's modified time, so a
// fingerprint of a few folder times tells when a project needs a fresh read. A full read still runs every
// RESCAN_MS, for anything written in place.
import { readdirSync, statSync } from "node:fs";
import path from "node:path";

const stamp = (file: string) => { try { const s = statSync(file); return s.mtimeMs + ":" + s.size; } catch { return "-"; } };
export const children = (dir: string) => { try { return readdirSync(dir).sort(); } catch { return []; } };
/** Modified time and size of each path, joined; a missing path counts as "-". */
export const fingerprint = (paths: string[]) => paths.map(stamp).join("|");

/** Folders whose entries change when a project's board tasks change (GOALS.md results included). */
export function taskFolders(root: string, ray: string) {
  const store = path.join(root, ray, ".board", "projects");
  return [path.join(root, ray, "GOALS.md"), store, ...children(store).map(id => path.join(store, id, "tasks"))];
}

export class ChangeGate {
  private seen = new Map<string, { sig: string; at: number }>();
  // A plain field, not a parameter property: the board also runs under Node's type stripping, which refuses those.
  private rescanMs: number;
  constructor(rescanMs = 15_000) { this.rescanMs = rescanMs; }
  /** True when `sig` differs from the last marked one for `key`, or the last full read is older than the rescan time. */
  changed(key: string, sig: string, now = Date.now()) {
    const last = this.seen.get(key);
    return !last || last.sig !== sig || now - last.at >= this.rescanMs;
  }
  /** Record a finished read; mark only after success, so a failed read is retried on the next tick. */
  mark(key: string, sig: string, now = Date.now()) { this.seen.set(key, { sig, at: now }); }
}
