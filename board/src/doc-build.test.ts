import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { buildRepoDocs, checkRepoDocs, docsCli, publishSavedSource, sourceTarget } from "./doc-build.ts";
import { resolveEmbed, saveSource } from "./doc-embeds.ts";

// Owner 7 Dec: a public document's source with embeds lives in the private workspace at docs/projects/<repo>/<path>;
// the build writes the finished file to the same path in the repository, each embed a plain quote with its source line.
// The check compares each repository file with a fresh build. Embeds reach any project repository as @repo/path.
function fixture() {
  const base = mkdtempSync(path.join(tmpdir(), "doc-build-"));
  const rays = path.join(base, "rays"), code = path.join(base, "code"), ws = path.join(rays, "ws");
  const book = path.join(code, "book"), cnc = path.join(code, "cnc");
  for (const dir of [book, path.join(cnc, "cad"), path.join(ws, "docs", "projects", "book", "chapters"), path.join(ws, "docs", "research"), path.join(ws, ".board")]) mkdirSync(dir, { recursive: true });
  for (const repo of [book, cnc]) execFileSync("git", ["init", "--quiet", "--initial-branch=main"], { cwd: repo });
  writeFileSync(path.join(ws, ".board", "project-repos.json"), JSON.stringify({ "1": book, "2": cnc }));
  writeFileSync(path.join(cnc, "cad", "frame.md"), "# Frame\n\n## Beam sizes\n\n40 x 80 mm aluminium.\n\n## Other\n\nNot quoted.\n");
  writeFileSync(path.join(cnc, "cad", "spindle.ts"), "a\nb\nc\n");
  writeFileSync(path.join(ws, "docs", "research", "notes.md"), "# Notes\n\n## Why\n\nRigid enough.\n");
  writeFileSync(path.join(book, "LICENSE.md"), "untouched\n");
  writeFileSync(path.join(ws, "docs", "projects", "book", "chapters", "01-frame.md"),
    "# The frame\n\n![[@cnc/cad/frame.md#Beam sizes]]\n\n![[@cnc/cad/spindle.ts#L2-L3]]\n\n![[../../../research/notes.md#Why]]\n\n```\n![[not/an/embed.md]]\n```\n");
  return { base, rays, code, ws, book };
}

test("the build writes the finished file into the repository; the check catches a stale copy and broken embeds", async () => {
  const { base, code, ws, book } = fixture();
  try {
    const first = buildRepoDocs(ws, "book", book, { codeRoot: code });
    assert.deepEqual([first.written, first.problems], [["chapters/01-frame.md"], []]);
    const built = readFileSync(path.join(book, "chapters", "01-frame.md"), "utf8");
    assert.match(built, /^<!-- Built by Apetown/);
    assert.match(built, /> cnc\/cad\/frame\.md · Beam sizes\n>\n> 40 x 80 mm aluminium\./);
    assert.doesNotMatch(built, /Not quoted/);
    assert.match(built, /> cnc\/cad\/spindle\.ts · L2-L3\n>\n> ```typescript\n> b\n> c\n> ```/);
    assert.match(built, /> docs\/research\/notes\.md · Why\n>\n> Rigid enough\./);
    assert.match(built, /```\n!\[\[not\/an\/embed\.md\]\]\n```/, "embeds inside code fences stay as written");
    assert.equal(readFileSync(path.join(book, "LICENSE.md"), "utf8"), "untouched\n", "a file with no source is left alone");
    assert.equal(checkRepoDocs(ws, "book", book, { codeRoot: code }).ok, true);
    assert.deepEqual(buildRepoDocs(ws, "book", book, { codeRoot: code }).written, [], "an unchanged build writes nothing");

    // A quoted source changed: the repository copy is stale until it is built again.
    writeFileSync(path.join(code, "cnc", "cad", "frame.md"), "# Frame\n\n## Beam sizes\n\n45 x 90 mm.\n");
    assert.deepEqual(checkRepoDocs(ws, "book", book, { codeRoot: code }).stale, ["chapters/01-frame.md"]);
    const lines: string[] = [];
    assert.equal(await docsCli(["check", ws, "book"], line => lines.push(line), code), 1);
    assert.match(lines.join("\n"), /stale book\/chapters\/01-frame\.md/);
    assert.equal(await docsCli(["build", ws], () => {}, code), 0);
    assert.match(readFileSync(path.join(book, "chapters", "01-frame.md"), "utf8"), /45 x 90 mm/);
    assert.equal(await docsCli(["check", ws], () => {}, code), 0);

    // Broken embeds fail both.
    writeFileSync(path.join(ws, "docs", "projects", "book", "README.md"), "# Book\n\n![[@cnc/cad/frame.md#Nowhere]]\n\n![[../../../../../code/cnc/cad/frame.md]]\n\n![[@nope/x.md]]\n");
    const broken = buildRepoDocs(ws, "book", book, { codeRoot: code });
    const errors = broken.problems.map(p => p.error).join("\n");
    assert.equal(broken.problems.length, 3);
    assert.match(errors, /Nowhere|heading/i);
    assert.match(errors, /outside the workspace/);
    assert.match(errors, /repository not found: nope/);
    assert.equal(checkRepoDocs(ws, "book", book, { codeRoot: code }).ok, false);
  } finally { rmSync(base, { recursive: true, force: true }); }
});

test("saving a source on the board builds and commits its repository file; @repo embeds resolve on the board too", () => {
  const { base, rays, code, ws, book } = fixture();
  try {
    assert.deepEqual(sourceTarget(ws, path.join(ws, "docs", "projects", "book", "chapters", "01-frame.md")), { repoName: "book", rel: "chapters/01-frame.md" });
    assert.equal(sourceTarget(ws, path.join(ws, "docs", "research", "notes.md")), undefined);
    assert.equal(publishSavedSource(ws, path.join(ws, "docs", "research", "notes.md")), undefined);
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "--quiet", "--allow-empty", "-m", "start"], { cwd: book });
    execFileSync("git", ["config", "user.name", "t"], { cwd: book }); execFileSync("git", ["config", "user.email", "t@t"], { cwd: book });
    const saved = saveSource({ rays, code }, "ws", "rays:ws/docs/projects/book/chapters/01-frame.md", "# The frame\n\n![[@cnc/cad/frame.md#Beam sizes]]\n") as any;
    assert.match(saved.built, /Saved and built book\/chapters\/01-frame\.md \(committed\)/);
    assert.match(execFileSync("git", ["log", "--format=%s", "-1"], { cwd: book, encoding: "utf8" }), /Build chapters\/01-frame\.md from its source/);
    assert.match(readFileSync(path.join(book, "chapters", "01-frame.md"), "utf8"), /40 x 80 mm/);

    const r = resolveEmbed({ rays, code }, "ws", "rays:ws/docs/projects/book/chapters/01-frame.md", "@cnc/cad/frame.md#Beam sizes") as any;
    assert.equal(r.source, "code:cnc/cad/frame.md");
    assert.match(r.text, /40 x 80/);
    assert.match((resolveEmbed({ rays, code }, "ws", "rays:ws/docs/projects/book/chapters/01-frame.md", "@cnc/cad/none.md") as any).error, /not found/);
  } finally { rmSync(base, { recursive: true, force: true }); }
});
