import type { BudgetSnapshot } from "../domain/codex-gate.ts";
import type { CodexUsage } from "../domain/codex-usage.ts";
import type { Source } from "./types.ts";
type Value = { codex: CodexUsage | null; gate: BudgetSnapshot | null };
// 2 Dec: each board build re-read ~260 Codex session files (stat, and a read when cold). The figures are kept 60 s
// and then served while a fresh read runs in its own timer turn.
const KEEP_MS = process.env.NODE_ENV === "test" ? 0 : 60_000;
let kept: { at: number; key: string; value: Value | null } | null = null, refreshing = false;
export const codexSource: Source<Value> = {
  async read(config) {
    if (!config.integrations.codexGate.enabled) return null;
    const key = config.raysRoot;
    if (KEEP_MS > 0 && kept && kept.key === key) {
      if (Date.now() - kept.at >= KEEP_MS && !refreshing) {
        refreshing = true;
        setTimeout(() => { void readNow(config).then((value) => { kept = { at: Date.now(), key, value }; }).finally(() => { refreshing = false; }); }, 0);
      }
      return kept.value;
    }
    const value = await readNow(config);
    if (KEEP_MS > 0) kept = { at: Date.now(), key, value };
    return value;
  },
};
async function readNow(config: Parameters<Source<Value>["read"]>[0]): Promise<Value | null> {
    try {
      const { context } = await import("../domain/fsreader.ts");
      const { invoke } = await import("../domain/ops.ts");
      const ctx = context(config.raysRoot);
      return { codex: invoke("codexUsage", {}, ctx) as CodexUsage,
        gate: invoke("codexBudget", {}, ctx) as BudgetSnapshot };
    } catch { return null; }
}
