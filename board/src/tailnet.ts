/** Optional: project services on your tailnet. With BOARD_TAILNET=1 each service port is served with Tailscale Serve,
 * tailnet only, never Funnel, at https://<machine>.<tailnet>.ts.net:<port>. Entries the board did not make are never
 * touched: a port already served is reused only when it proxies to the same local port, and a port is switched off only
 * when its one handler is exactly ours. Off by default. */
import { execFile } from "node:child_process";
import { LOOPBACK } from "./project-port.ts";

export type Tailnet = { expose(port: number): Promise<{ url: string | null; detail: string }>; unexpose(port: number): Promise<string> };
type ServeStatus = { TCP?: Record<string, { HTTPS?: boolean }>; Web?: Record<string, { Handlers?: Record<string, { Proxy?: string }> }>; AllowFunnel?: Record<string, boolean> };

const exe = () => process.env.TAILSCALE_BIN || "tailscale";
function run(args: string[], timeout = 20_000): Promise<{ code: number; out: string }> {
  return new Promise((resolve) => execFile(exe(), args, { timeout, windowsHide: true, encoding: "utf8" }, (e: any, stdout, stderr) =>
    resolve({ code: e ? (typeof e.code === "number" ? e.code : 1) : 0, out: `${stdout ?? ""}${stderr ?? ""}`.trim() })));
}

const ours = (port: number) => [`http://${LOOPBACK}:${port}`, `http://${LOOPBACK}:${port}/`, `http://localhost:${port}`, `http://localhost:${port}/`];

export function tailscaleTailnet(): Tailnet {
  let dns: string | null = null;
  const host = async () => {
    if (dns) return dns;
    const r = await run(["status", "--json"]);
    try { dns = String(JSON.parse(r.out).Self.DNSName).replace(/\.$/, "") || null; } catch { dns = null; }
    return dns;
  };
  const status = async (): Promise<ServeStatus | null> => { const r = await run(["serve", "status", "--json"]); try { return r.out ? JSON.parse(r.out) : {}; } catch { return null; } };
  const entry = (s: ServeStatus, h: string, port: number) => s.Web?.[`${h}:${port}`]?.Handlers ?? null;
  return {
    async expose(port) {
      const h = await host();
      if (!h) return { url: null, detail: "tailscale is not running or not logged in" };
      const s = await status();
      if (!s) return { url: null, detail: "tailscale serve status did not answer" };
      const url = `https://${h}:${port}`;
      const handlers = entry(s, h, port);
      if (s.TCP?.[String(port)] || handlers) {
        const proxy = handlers?.["/"]?.Proxy ?? "";
        if (s.AllowFunnel?.[`${h}:${port}`]) return { url: null, detail: `port ${port} is already on Funnel; left untouched` };
        return ours(port).includes(proxy) ? { url, detail: "already served" } : { url: null, detail: `port ${port} is already served for ${proxy || "something else"}; left untouched` };
      }
      const r = await run(["serve", "--bg", `--https=${port}`, `http://${LOOPBACK}:${port}`]);
      if (r.code !== 0) return { url: null, detail: `tailscale serve failed: ${r.out.slice(0, 300)}` };
      return { url, detail: "served on the tailnet" };
    },
    async unexpose(port) {
      const h = await host(), s = await status();
      if (!h || !s) return "tailscale not available";
      const handlers = entry(s, h, port);
      if (!handlers) return "not served";
      const keys = Object.keys(handlers);
      if (keys.length !== 1 || keys[0] !== "/" || !ours(port).includes(handlers["/"]!.Proxy ?? "") || s.AllowFunnel?.[`${h}:${port}`]) return `port ${port} serves something else; left untouched`;
      const r = await run(["serve", `--https=${port}`, "off"]);
      return r.code === 0 ? "removed from the tailnet" : `tailscale serve off failed: ${r.out.slice(0, 300)}`;
    },
  };
}

/** Off unless the user turns it on (BOARD_TAILNET=1): services stay on this machine by default. */
export const tailnetEnabled = () => process.env.BOARD_TAILNET === "1" && process.env.NODE_ENV !== "test";
