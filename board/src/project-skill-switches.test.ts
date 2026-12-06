import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { allSkills, archiveSkill, deleteSkill, installProjectSkill, projectSkillRows, projectSkillsOn, readInstalledSkill, setProjectSkill } from "./harness/skills.ts";

// Owner 6 Dec: a project's Skills tab lists every installed skill, off unless switched on for that project; Add installs
// for the whole machine and switches on only here; Archive hides a skill everywhere and keeps its files; Delete removes it.
function machine() {
  const root = mkdtempSync(path.join(tmpdir(), "skill-switches-")), dir = path.join(root, "skills");
  for (const name of ["alpha", "beta"]) {
    mkdirSync(path.join(dir, name), { recursive: true });
    writeFileSync(path.join(dir, name, "SKILL.md"), `---\nname: ${name}\ndescription: Use ${name}. More text.\n---\n\n${name} body\n`);
  }
  mkdirSync(path.join(root, "ws", ".board"), { recursive: true });
  return { root, dir };
}

test("every installed skill is listed, off by default; switches are per project", () => {
  const { root, dir } = machine();
  try {
    assert.deepEqual(projectSkillRows(root, "ws", "p1", [], dir).map(s => [s.name, s.on]), [["alpha", false], ["beta", false]]);
    setProjectSkill(root, "ws", "p1", "beta", true);
    assert.deepEqual(projectSkillsOn(root, "ws", "p1", [], dir), ["beta"]);
    assert.deepEqual(projectSkillsOn(root, "ws", "p2", [], dir), []);
    // A project without switches yet starts from what its agent had before.
    assert.deepEqual(projectSkillsOn(root, "ws", "p3", ["alpha"], dir), ["alpha"]);
    setProjectSkill(root, "ws", "p3", "alpha", false, ["alpha"]);
    assert.deepEqual(projectSkillsOn(root, "ws", "p3", ["alpha"], dir), []);
    assert.match(readInstalledSkill("beta", undefined, dir), /beta body/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("Add installs in the machine's folder and switches on only for the adding project", () => {
  const { root, dir } = machine();
  try {
    installProjectSkill(root, "ws", "p1", { name: "gamma", description: "Use gamma", text: "Do gamma." }, [], dir);
    assert.ok(existsSync(path.join(dir, "gamma", "SKILL.md")));
    assert.deepEqual(projectSkillsOn(root, "ws", "p1", [], dir), ["gamma"]);
    assert.equal(projectSkillRows(root, "ws", "p2", [], dir).find(s => s.name === "gamma")?.on, false);
    assert.throws(() => installProjectSkill(root, "ws", "p2", { name: "gamma", description: "x", text: "y" }, [], dir), /already installed/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("Archive hides a skill everywhere and keeps its files; Delete removes it", () => {
  const { root, dir } = machine();
  try {
    setProjectSkill(root, "ws", "p1", "alpha", true);
    archiveSkill(root, "ws", "p1", "alpha", dir);
    assert.ok(existsSync(path.join(dir, "_archive", "alpha", "SKILL.md")));
    assert.deepEqual(allSkills(dir).map(s => s.name), ["beta"]);
    assert.deepEqual(projectSkillsOn(root, "ws", "p1", [], dir), []);
    deleteSkill(root, "ws", "p1", "beta", dir);
    assert.equal(existsSync(path.join(dir, "beta")), false);
    assert.deepEqual(projectSkillRows(root, "ws", "p1", [], dir), []);
    assert.throws(() => deleteSkill(root, "ws", "p1", "beta", dir), /not found/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
