import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { projectCodeRepository } from "./delivery-projects.ts";

test("numbered projects use the repository named in project-repos.json, else the workspace", () => {
  const root = mkdtempSync(path.join(tmpdir(), "repos-")), ws = path.join(root, "space"), app = path.join(root, "app");
  mkdirSync(path.join(ws, ".git"), { recursive: true }); mkdirSync(path.join(ws, ".board"), { recursive: true }); mkdirSync(path.join(app, ".git"), { recursive: true });
  writeFileSync(path.join(ws, ".board", "project-repos.json"), JSON.stringify({ "1": app }));
  assert.equal(projectCodeRepository(root, "space", "1"), app);
  assert.equal(projectCodeRepository(root, "space", "2"), ws);
});
