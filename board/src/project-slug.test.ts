import { test, expect } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os"; import { join } from "node:path";
import { projectSlug, validName, createProject, projectRays } from "./projects.ts";

test("29 Nov: a typed name with capitals, spaces or underscores becomes a name the project page lists", () => {
  const root = mkdtempSync(join(tmpdir(), "slug-"));
  try {
    for (const typed of ["MyProject", "my_project", "Club Event 2", "Café.v2"]) {
      const name = projectSlug(typed);
      expect(validName(name)).toBe(true);
      createProject(root, name, { goals: "# G\n", readme: "# R\n" });
      expect(projectRays(root)).toContain(name);
    }
    expect(projectSlug("---")).toBe("");
    expect(validName(projectSlug("123"))).toBe(false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
