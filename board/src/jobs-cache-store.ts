// 2 Dec: after a restart the first board build rescanned every legacy handoff queue (about 6 s of blocking file
// reads). The signed scans are kept in the data folder and reused while each queue's signature still matches.
import { readFileSync, renameSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { exportJobScans, importJobScans } from "./domain/fsreader.ts";

export function startJobScanStore(dataDir: string, every = 5 * 60_000): void {
  const file = path.join(dataDir, "job-scans.json");
  try { importJobScans(JSON.parse(readFileSync(file, "utf8"))); } catch {}
  const save = () => {
    try {
      mkdirSync(dataDir, { recursive: true });
      const tmp = `${file}.${process.pid}.tmp`;
      writeFileSync(tmp, JSON.stringify(exportJobScans())); renameSync(tmp, file);
    } catch {}
  };
  setTimeout(save, 60_000).unref?.();
  setInterval(save, every).unref?.();
}
