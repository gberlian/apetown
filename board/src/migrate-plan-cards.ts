/** Every requirement is a board card (owner 7 Dec: "many requirements show queued"; plan lines of GOALS.md showed as
 * cards with no actions of their own and "Queued" when opened). Once per workspace, each plan line of each GOALS.md
 * result becomes a requirement card of that numbered project, with the same actions as any other card. A plan line
 * with its own `check:` line keeps that check as the card's script. GOALS.md is left as it is; the board reads
 * requirements only from the cards from then on. A copy of GOALS.md and the cards is kept in .board/backup first. */
import { randomUUID } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { boardTasks } from "./board-tasks.ts";
import { parseCheckDeclaration, type CheckSpec } from "./checks.ts";
import { deliveryProjectFolder, deliveryStore } from "./delivery-projects.ts";
import { atomicWrite } from "./harness/tasks.ts";
import { parseRpm } from "./rpm.ts";

export const MIGRATED_MARK = "plan-cards-migrated.json";
const done = new Set<string>();

/** A plan line's check as a card script: it runs the same command, request or file test and prints PASS or FAIL. */
export function planCheckScript(spec: CheckSpec, workspace: string, declaration: string): string | undefined {
  const head = "// Moved from the plan's own check line (" + declaration.replace(/\s+/g, " ").trim().slice(0, 200) + ").\n";
  const timeout = Math.min(spec.timeoutMs, 35_000);
  if (spec.kind === "run") return head + "// It runs that command in the workspace folder and passes when the command exits 0.\n" +
    `const r = Bun.spawnSync(${JSON.stringify(spec.argv)}, { cwd: ${JSON.stringify(workspace)}, stdout: "pipe", stderr: "pipe", timeout: ${timeout} });\n` +
    `const out = (r.stdout.toString() + r.stderr.toString()).trim();\n` +
    `console.log((r.exitCode === 0 ? "PASS: " : "FAIL: ") + (out.split(/\\r?\\n/).filter(Boolean).at(-1) || "exit " + r.exitCode));\n` +
    `if (out) console.log(out.slice(-4000));\nprocess.exit(r.exitCode === 0 ? 0 : 1);\n`;
  if (spec.kind === "http") return head + "// It requests the address and passes when the status is the expected one.\n" +
    `const res = await fetch(${JSON.stringify(spec.url)}, { signal: AbortSignal.timeout(${timeout}) }).catch(e => ({ status: 0, error: e.message }));\n` +
    `const ok = res.status === ${spec.expectedStatus};\n` +
    `console.log((ok ? "PASS: " : "FAIL: ") + "status " + res.status + " (expected ${spec.expectedStatus})" + (res.error ? " " + res.error : ""));\n` +
    `process.exit(ok ? 0 : 1);\n`;
  if (spec.kind === "file") return head + "// It passes when the file exists and changed recently enough.\n" +
    `const { statSync } = require("node:fs");\nlet age = -1; try { age = Date.now() - statSync(${JSON.stringify(path.join(workspace, spec.file))}).mtimeMs; } catch {}\n` +
    `const ok = age >= 0 && age <= ${spec.maxAgeMs};\n` +
    `console.log((ok ? "PASS: " : "FAIL: ") + (age < 0 ? "the file is missing" : "changed " + Math.round(age / 60000) + " min ago"));\n` +
    `process.exit(ok ? 0 : 1);\n`;
  return undefined;
}

/** Migrates one workspace once; returns how many cards were made (0 when already done or nothing to move). */
export function migratePlanCards(root: string, ray: string, stamp = new Date().toISOString().replace(/[:.]/g, "-")): number {
  const workspace = path.join(root, ray), store = deliveryStore(workspace), mark = path.join(store, MIGRATED_MARK);
  if (done.has(workspace) || existsSync(mark)) { done.add(workspace); return 0; }
  const goals = path.join(workspace, "GOALS.md");
  if (!existsSync(goals)) return 0;
  const md = readFileSync(goals, "utf8");
  const results = parseRpm(md, ray).results;
  // Back up first: GOALS.md and every numbered project's cards as they are now.
  const backup = path.join(store, "backup", "plan-cards-" + stamp);
  mkdirSync(backup, { recursive: true });
  writeFileSync(path.join(backup, "GOALS.md"), md);
  try { writeFileSync(path.join(store, ".gitignore"), "*\n", { flag: "wx" }); } catch {}
  let made = 0;
  const base = Date.now();
  for (const result of results) {
    const folder = deliveryProjectFolder(root, ray, result.id);
    if (existsSync(path.join(folder, "tasks"))) cpSync(path.join(folder, "tasks"), path.join(backup, result.id, "tasks"), { recursive: true });
    const have = new Set(boardTasks(root, ray, result.id, true).map(task => task.text));
    for (const step of result.steps) {
      const text = step.text.trim();
      if (!text || have.has(text)) continue;
      have.add(text);
      const spec = step.check ? parseCheckDeclaration(step.check) : null;
      const script = spec ? planCheckScript(spec, workspace, step.check!) : undefined;
      const at = new Date(base + made).toISOString(), id = randomUUID();
      const task = { id, project: result.id, text, at, failures: [], ...(script ? { script } : {}), ...(step.mark === "-" ? { archived: at } : {}) };
      mkdirSync(path.join(folder, "tasks"), { recursive: true });
      atomicWrite(path.join(folder, "tasks", id + ".json"), JSON.stringify(task));
      made++;
    }
  }
  atomicWrite(mark, JSON.stringify({ at: new Date().toISOString(), cards: made, backup: path.relative(workspace, backup) }));
  done.add(workspace);
  return made;
}

/** Every workspace, once (the board runs it at start and before it lists a workspace's projects). */
export function migrateAllPlanCards(root: string, rays: string[]) {
  let total = 0;
  for (const ray of rays) {
    try { total += migratePlanCards(root, ray); }
    catch (error) { console.error("Moving plan lines to cards (" + ray + "):", error); }
  }
  return total;
}
