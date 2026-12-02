/** What the harness context says about checks, the project's port and its services. */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ensurePort, LOOPBACK } from "../project-port.ts";
import { pidAlive, readSpecs, readState } from "../services.ts";

/** Absolute import path of the check library, with forward slashes (works in a validate.ts on every OS). */
export const CHECK_LIB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "check-lib.ts").split(path.sep).join("/");

/** Deterministic: the port and each declared service with up/down (no log text, so the prompt cache holds). */
export function servicesLine(root: string): string {
  let port: number | string;
  try { port = ensurePort(root); } catch (e) { port = `none (${e instanceof Error ? e.message : e})`; }
  let specs: ReturnType<typeof readSpecs> = [];
  try { specs = readSpecs(root); } catch (e) { return `Project port: ${port}. services.json is invalid: ${e instanceof Error ? e.message : e}`; }
  const rows = specs.map((s) => { const st = readState(root, s.name); return `- ${s.name}: ${st?.wanted === "down" ? "stopped" : pidAlive(st?.pid) ? "running" : "down"} (${s.command})`; });
  return `Project port: ${port} (http://${LOOPBACK}:${port}/; services get it as PORT). Declare every long-running server with service_add, never run_background; check it with service_status.\nServices:\n${rows.join("\n") || "none"}`;
}
