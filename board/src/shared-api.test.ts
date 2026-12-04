import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { boardProjects, sharedSkills, sharedServices } from "./shared-api.ts";

test("shared Skills: the library with defaults, which projects use each, per-project switches; hidden projects left out", () => {
  const root = mkdtempSync(path.join(tmpdir(), "shared-")), skills = path.join(root, ".skills"), home = path.join(root, ".home");
  try {
    for (const ray of ["alpha", "beta", "gone"]) { mkdirSync(path.join(root, ray, ".board"), { recursive: true }); writeFileSync(path.join(root, ray, "GOALS.md"), "# " + ray); }
    writeFileSync(path.join(root, "gone", ".board", "hidden"), "");
    for (const s of ["bgrun", "tradjs"]) { mkdirSync(path.join(skills, s), { recursive: true }); writeFileSync(path.join(skills, s, "SKILL.md"), "---\nname: " + s + "\ndescription: " + s + " skill\n---\n"); }
    writeFileSync(path.join(root, "alpha", ".board", "skills.json"), JSON.stringify({ tradjs: true, bgrun: false, oldone: true }));
    const env = { RAY_BOARD_SKILLS_DIR: skills, HOME: home, USERPROFILE: home } as any;
    assert.deepEqual(boardProjects(root), ["alpha", "beta"]);
    const d = sharedSkills(root, env);
    assert.deepEqual(d.skills.map((s) => s.name), ["bgrun", "oldone", "tradjs"]);
    const by = Object.fromEntries(d.skills.map((s) => [s.name, s]));
    assert.equal(by.bgrun!.on, true); // seed default
    assert.deepEqual(by.bgrun!.projects, ["beta"]);
    assert.deepEqual(by.tradjs!.projects, ["alpha", "beta"]);
    assert.equal((by.oldone as any).missing, true);
    assert.deepEqual(d.projects.map((p) => p.ray), ["alpha", "beta"]);
    assert.equal(d.projects[0]!.on.bgrun, false);
    const scoped = sharedSkills(root, env, "alpha");
    assert.deepEqual(scoped.projects.map(p => p.ray), ["alpha"]);
    assert.deepEqual(scoped.skills.find(skill => skill.name === "tradjs")?.projects, ["alpha"]);
    assert.equal(scoped.projects[0]?.on.bgrun, false);
    assert.deepEqual(sharedServices(root).projects, []); // no empty sections
  } finally { rmSync(root, { recursive: true, force: true }); }
});
