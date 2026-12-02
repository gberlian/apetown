// Run one task with the built-in role executor: bun src/harness/executor-cli.ts <ray> <task-id>
// The board spawns this per task (executor-loop.ts), so an agent never blocks the board's event loop. Every status
// change is printed as one line ("status <id> <status>"), which makes the board wake the project at once.
import { homedir } from "node:os";
import { join } from "node:path";
import { executeTask } from "./executor.ts";
import { agentAttempt } from "./executor-agent.tsx";
import { markTaskCard } from "./board-tools.ts";

const [ray, id] = process.argv.slice(2);
const root = process.env.RAYS_ROOT || join(homedir(), "rays");
if (!ray || !id) { console.error("usage: executor-cli.ts <ray> <task-id>"); process.exit(2); }
const t = await executeTask(root, ray, id, {
  attempt: agentAttempt,
  markCard: markTaskCard,
  changed: (task) => console.log(`status ${task.id} ${task.status}`),
});
console.log(`finished ${t.id} ${t.status}`);
process.exit(0);
