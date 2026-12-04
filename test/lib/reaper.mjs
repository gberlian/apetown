// Stops every process a test run left behind in its temp folder, even when the test itself was killed.
//   node reaper.mjs watch <test-pid> <temp-dir>   waits until <test-pid> is gone, then reaps (start it detached)
//   node reaper.mjs now <temp-dir> [port]          reaps at once; exit 1 when something survives or the port still listens
// A process belongs to the run when its command line contains the temp folder's unique name (arpe-<guid>,
// apetown-XXXX): a kit board started by the installer is detached from the test, so killing the test's process
// tree (a check timeout, a crashed test runner) never reaches it. Works with Node and Bun on Windows, macOS, Linux.
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { rmSync } from 'node:fs';
import { connect } from 'node:net';
import path from 'node:path';

const win = process.platform === 'win32';
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e?.code === 'EPERM'; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Process ids whose command line contains needle (never this process). */
export function owners(needle) {
  if (!needle || needle.length < 8) return [];
  let pids = [];
  if (win) {
    // Reapers (this one and a watcher of the same run) are never matched. The needle travels in an environment variable, so the lister's own command line never matches.
    const ps = 'Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($env:REAP_NEEDLE, [StringComparison]::OrdinalIgnoreCase) -ge 0 -and $_.CommandLine -notlike "*reaper.mjs*" } | ForEach-Object { $_.ProcessId }';
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8', windowsHide: true, env: { ...process.env, REAP_NEEDLE: needle }, timeout: 60_000 });
    pids = String(r.stdout || '').split(/\s+/).map(Number);
  } else {
    const r = spawnSync('ps', ['-eo', 'pid=,args='], { encoding: 'utf8' });
    pids = String(r.stdout || '').split('\n').filter((l) => l.includes(needle) && !l.includes('reaper.mjs')).map((l) => Number(l.trim().split(/\s+/)[0]));
  }
  return pids.filter((p) => p > 0 && p !== process.pid && p !== process.ppid);
}

export function kill(pid) {
  if (win) spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
  else { try { process.kill(pid, 'SIGKILL'); } catch {} }
}

/** Starts `watch` outside the caller's process tree (on Windows through WMI, so taskkill /T of the test misses it). */
export function startWatcher(pid, dir, port = 0) {
  const me = fileURLToPath(import.meta.url), args = [me, 'watch', String(pid), dir, String(port || 0)];
  if (win) {
    const line = [process.execPath, ...args].map((a) => `"${a}"`).join(' ');
    spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $env:REAP_LINE } | Out-Null'],
      { stdio: 'ignore', windowsHide: true, env: { ...process.env, REAP_LINE: line }, timeout: 60_000 });
  } else spawn(process.execPath, args, { detached: true, stdio: 'ignore' }).unref();
}

const listening = (port) => new Promise((resolve) => {
  if (!port) return resolve(false);
  const s = connect({ port, host: [127, 0, 0, 1].join('.') });
  const done = (ok) => { s.destroy(); resolve(ok); };
  s.setTimeout(800, () => done(false)); s.once('connect', () => done(true)); s.once('error', () => done(false));
});

/** Kills the run's processes (three passes: a dying board can start a last child) and removes the folder. */
export async function reap(dir, port) {
  const needle = path.basename(path.resolve(dir));
  let killed = 0;
  for (let pass = 0; pass < 3; pass++) {
    const found = owners(needle);
    if (!found.length) break;
    for (const pid of found) { kill(pid); killed++; }
    await sleep(500);
  }
  for (let i = 0; i < 10; i++) { try { rmSync(dir, { recursive: true, force: true }); break; } catch { await sleep(500); } }
  const left = owners(needle), open = await listening(port);
  return { killed, left, open };
}

if (process.argv[1] && path.basename(process.argv[1]) === 'reaper.mjs') {
  const [mode, a, b, c] = process.argv.slice(2);
  if (mode === 'watch') {
    const pid = Number(a), dir = b, until = Date.now() + 6 * 3600_000;
    while (alive(pid) && Date.now() < until) await sleep(1000);
    await reap(dir, Number(c) || 0);
  } else if (mode === 'now') {
    const r = await reap(a, Number(b) || 0);
    console.log(`reaper: ${r.killed} stopped${r.left.length ? `; still running: ${r.left.join(', ')}` : ''}${r.open ? `; port ${b} still listens` : ''}`);
    if (r.left.length || r.open) process.exitCode = 1;
  } else { console.error('usage: reaper.mjs watch <pid> <dir> [port] | now <dir> [port]'); process.exitCode = 2; }
}
