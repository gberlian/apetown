// Run one harness turn: bun src/harness/turn-cli.ts <ray> "message"
// The board runs every turn this way (--child <ray>), so a turn never blocks the board's event loop.
import { homedir } from "node:os";
import path from "node:path";
import { enqueue } from "./inbox.ts";
const args = process.argv.slice(2), child = args[0] === "--child";
if (child) { process.env.HARNESS_TURN_CHILD = "1"; args.shift(); } else process.env.HARNESS_INLINE = "1";
const { runTurn } = await import("./runner.tsx");
const [ray, text] = args;
const root = process.env.RAYS_ROOT || path.join(homedir(), "rays");
if (text) enqueue(root, ray!, { at: new Date().toISOString(), kind: "owner", text });
const rec = await runTurn(root, ray!);
if (!child) console.log(JSON.stringify(rec ? { reason: rec.reason, ms: rec.ms, usage: rec.usage, error: rec.error,
  steps: rec.steps.map(s => s.tools.map(t => t.name).join("+") || "answer"), answer: rec.answer } : null, null, 1));
process.exit(0);
