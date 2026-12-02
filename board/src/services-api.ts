/** GET /api/rays/<ray>/services: {ray, port, services: [{name, status, pid, port, url, listening, restarts, startedAt,
 * lastExit, command, log}]}. POST /api/rays/<ray>/services/<name>/start|stop|restart (owner only): {ok, state}. */
import { existsSync } from "node:fs";
import path from "node:path";
import { ensurePort } from "./project-port.ts";
import { servicesStatus, type ServiceManager } from "./services.ts";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
export const SERVICES_ROUTE = /^\/api\/rays\/([\w.-]+)\/services(?:\/([\w.-]+)\/(start|stop|restart))?$/;

export async function handleServicesApi(req: Request, raysRoot: string, manager: ServiceManager | null, owner: () => boolean): Promise<Response | null> {
  const m = new URL(req.url).pathname.match(SERVICES_ROUTE);
  if (!m) return null;
  const [, ray, name, action] = m;
  const dir = path.join(raysRoot, ray!);
  if (!existsSync(dir)) return json({ error: "no such project" }, 404);
  if (!action && req.method === "GET") {
    try {
      const s = await servicesStatus(dir, 20);
      return json({ ray, port: s.port ?? (ensurePort(dir)), services: s.services });
    } catch (e) { return json({ error: e instanceof Error ? e.message : String(e) }, 400); }
  }
  if (action && req.method === "POST") {
    if (!owner()) return json({ error: "owner only" }, 403);
    if (!manager) return json({ error: "services are not run by this board process" }, 503);
    try {
      const state = action === "stop" ? await manager.stop(ray!, name!) : action === "start" ? await manager.startService(ray!, name!) : await manager.restart(ray!, name!);
      return json({ ok: true, state });
    } catch (e) { return json({ error: e instanceof Error ? e.message : String(e) }, 400); }
  }
  return json({ error: "method not allowed" }, 405);
}
