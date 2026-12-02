/** Card handoffs API (docs/design/handoff-on-card.md, build steps 3-4): chips per card and recording. */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  cardChip, handoffsForCard, normalizeCardText, parseCards, readHandoffs, recordHandoff, resolveCard,
  type HandoffRecord, type HandoffStatus,
} from "./card-handoffs.ts";
import type { BoardConfig } from "./config.ts";
import { rayNames } from "./domain/fsreader.ts";

const noStore = { "cache-control": "no-store", "x-content-type-options": "nosniff" };
const result = (value: object, status = 200) => Response.json(value, { status, headers: noStore });
const STATUSES: HandoffStatus[] = ["waiting", "replied", "applied", "lost", "overdue"];
const validName = (s: string) => /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(s);

export const cardHandoffsFile = (raysRoot: string, ray: string) => path.join(raysRoot, ray, ".board", "card-handoffs.jsonl");
const goalsText = (raysRoot: string, ray: string): string | null => {
  const file = path.join(raysRoot, ray, "GOALS.md");
  if (!existsSync(file)) return null;
  try { return readFileSync(file, "utf8"); } catch { return null; }
};

export async function handleCardHandoffsApi(req: Request, config: BoardConfig): Promise<Response | null> {
  const url = new URL(req.url);
  const match = /^\/api\/board\/rays\/([^/]+)\/card-handoffs$/.exec(url.pathname);
  if (!match) return null;
  if (req.method !== "GET" && req.method !== "POST") return result({ error: "method_not_allowed" }, 405);
  let ray: string;
  try { ray = decodeURIComponent(match[1]!); } catch { return result({ error: "bad_encoding" }, 400); }
  if (!validName(ray)) return result({ error: "invalid_ray" }, 400);
  if (!rayNames(config.raysRoot).includes(ray)) return result({ error: "ray_not_found" }, 404);
  const store = cardHandoffsFile(config.raysRoot, ray);

  if (req.method === "GET") {
    const md = goalsText(config.raysRoot, ray) ?? "";
    const records = readHandoffs(store);
    const now = Date.now();
    const cards = parseCards(md).flatMap((c) => {
      const handoffs = handoffsForCard(records, c.text);
      if (!handoffs.length) return [];
      const chip = cardChip(handoffs, now);
      return [{ card: c.text, resultNo: c.resultNo, chip: chip.label, waiting: chip.waiting, handoffs }];
    });
    return result({ cards });
  }

  const demo = process.env.RAY_BOARD_DEMO === "1" || process.env.RAY_BOARD_DEMO === "true";
  if (demo || !config.actions) return result({ error: "actions_disabled" }, 403);
  const origin = req.headers.get("origin");
  if (origin && origin !== url.origin) return result({ error: "cross_origin_denied" }, 403);
  if (req.headers.get("sec-fetch-site") === "cross-site") return result({ error: "cross_origin_denied" }, 403);
  if (!req.headers.get("content-type")?.startsWith("application/json")) return result({ error: "json_required" }, 415);
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return result({ error: "bad_json" }, 400);
  const job = typeof body.job === "string" ? body.job.trim() : "";
  if (!job || job.length > 200 || !validName(job)) return result({ error: "invalid_job" }, 400);
  if (body.status !== undefined && !STATUSES.includes(body.status as HandoffStatus))
    return result({ error: "invalid_status" }, 400);
  if (body.person !== undefined && (typeof body.person !== "string" || body.person.length > 200))
    return result({ error: "invalid_person" }, 400);
  if (typeof body.card !== "string") return result({ error: "bad-ref" }, 400);
  const md = goalsText(config.raysRoot, ray);
  if (md === null) return result({ error: "goals_not_found" }, 404);
  const resolved = resolveCard(md, body.card);
  if (!resolved.ok) {
    const status = resolved.reason === "not-found" ? 404 : resolved.reason === "ambiguous" ? 409 : 400;
    return result({ error: resolved.reason }, status);
  }
  const previous = readHandoffs(store).find((r) => r.job === job);
  const status = (body.status as HandoffStatus | undefined) ?? previous?.status ?? "waiting";
  const now = new Date().toISOString();
  const person = typeof body.person === "string" && body.person.trim() ? body.person.trim() : previous?.person;
  const record: HandoffRecord = {
    job,
    card: normalizeCardText(resolved.cardText),
    project: ray,
    sentAt: previous?.sentAt ?? now,
    status,
    ...(status !== "waiting" && status !== "overdue"
      ? { repliedAt: previous?.status === status && previous.repliedAt ? previous.repliedAt : now }
      : {}),
    ...(person ? { person } : {}),
  };
  try { recordHandoff(store, record); }
  catch (e) { return result({ error: e instanceof Error ? e.message : String(e) }, 500); }
  return result(record, previous ? 200 : 201);
}
