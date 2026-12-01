import { expect, test } from "bun:test";
import { servicesFor } from "./services-tab.ts";

test("Services tab keeps the project's own processes, running first", () => {
  const dirs = ["C:\\Work\\alpha", "C:\\Src\\lib"];
  const rows = servicesFor("alpha", dirs, [
    { name: "board", status: "running", directory: "C:\\Src\\board", command: "bun src/server.ts" },
    { name: "lib-worker", status: "stopped", directory: "C:\\Src\\lib", command: "bun worker.ts" },
    { name: "alpha-watch", status: "running", directory: "C:\\Temp", command: "bun x.ts" },
    { name: "alphabet", status: "running", directory: "C:\\Temp", command: "bun y.ts" },
    { name: "runner", status: "running", directory: "C:\\Temp", command: "bun C:/Work/alpha/tools/run.ts" },
    { name: "libx", status: "running", directory: "C:\\Src\\library", command: "bun z.ts" },
  ]);
  expect(rows.map(r => r.name)).toEqual(["alpha-watch", "runner", "lib-worker"]);
  expect(servicesFor("../x", dirs, [])).toEqual([]);
});
