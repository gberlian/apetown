// Run one harness turn by hand: bun src/harness/turn-cli.ts <ray> "message"
import { homedir } from "node:os";
import path from "node:path";
import { enqueue } from "./inbox.ts";
import { runTurn } from "./runner.tsx";
const [ray, text] = process.argv.slice(2);
const root = process.env.RAYS_ROOT || path.join(homedir(), "rays");
if (text) enqueue(root, ray!, { at: new Date().toISOString(), kind: "owner", text });
const rec = await runTurn(root, ray!);
console.log(JSON.stringify(rec ? { reason: rec.reason, ms: rec.ms, usage: rec.usage, error: rec.error,
  steps: rec.steps.map(s => s.tools.map(t => t.name).join("+") || "answer"), answer: rec.answer } : null, null, 1));
