import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { buildRepoDocs, checkLiveDocs, checkRepoDocs, docsCli, publishSavedSource, sourceTarget, workspaceSourceRoots } from "./doc-build.ts";
import { readSource, resolveEmbed, saveSource } from "./doc-embeds.ts";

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
    writeFileSync(path.join(ws, "docs", "projects", "book", "README.md"), "# Book\n\n![[@cnc/cad/frame.md#Nowhere]]\n\n![[../../../../../code/other/x.md]]\n\n![[@nope/x.md]]\n");
    const broken = buildRepoDocs(ws, "book", book, { codeRoot: code });
    const errors = broken.problems.map(p => p.error).join("\n");
    assert.equal(broken.problems.length, 3);
    assert.match(errors, /Nowhere|heading/i);
    assert.match(errors, /outside the workspace and its repositories/);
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
    assert.equal(r.source, "repo:2/cad/frame.md");
    assert.match(r.text, /40 x 80/);
    assert.match((resolveEmbed({ rays, code }, "ws", "rays:ws/docs/projects/book/chapters/01-frame.md", "@cnc/cad/none.md") as any).error, /not found/);
  } finally { rmSync(base, { recursive: true, force: true }); }
});

// Owner 7 Dec: a book whose chapters live in their own repository quotes a sibling repository of the same workspace
// live, as md-aio reads it (`../../cnc/...`, granted in the book's .md-aio.json) or as @cnc/...; the board's Documents
// view shows those quotes and the check proves them. Folders outside the workspace's repositories stay closed.
test("embeds across a workspace's repositories: relative and @repo forms, md-aio grants, the live check", async () => {
  const { base, rays, code, ws, book } = fixture();
  try {
    mkdirSync(path.join(book, "chapters"), { recursive: true });
    mkdirSync(path.join(code, "other"), { recursive: true });
    writeFileSync(path.join(code, "other", "x.md"), "# Other\n\nPrivate.\n");
    writeFileSync(path.join(book, "chapters", "07-control.md"), "# Control\n\n![[../../cnc/cad/frame.md#Beam sizes]]\n\n![[@cnc/cad/spindle.ts#L2-L3]]\n");
    const roots = { rays, code };
    const from = "repo:1/chapters/07-control.md";
    const relative = resolveEmbed(roots, "ws", from, "../../cnc/cad/frame.md#Beam sizes") as any;
    assert.deepEqual([relative.source, relative.error], ["repo:2/cad/frame.md", undefined]);
    assert.match(relative.text, /40 x 80/);
    assert.equal((resolveEmbed(roots, "ws", from, "@cnc/cad/frame.md#Beam sizes") as any).source, "repo:2/cad/frame.md");
    assert.equal((resolveEmbed(roots, "ws", "rays:ws/docs/research/notes.md", "../../../../code/cnc/cad/frame.md#Beam sizes") as any).source, "repo:2/cad/frame.md",
      "a workspace document reaches a project repository by a relative path too");
    // Not a repository of this workspace: refused, by embed and by reference.
    assert.match((resolveEmbed(roots, "ws", from, "../../other/x.md") as any).error, /outside the workspace and its repositories/);
    assert.match((resolveEmbed(roots, "ws", from, "@other/x.md") as any).error, /repository not found/);
    assert.throws(() => readSource(roots, "ws", "code:other/x.md"), /outside this workspace/);
    assert.throws(() => readSource(roots, "ws", "repo:2/.git/config"), /outside/);
    assert.equal(readSource(roots, "ws", "code:cnc/cad/frame.md").title, "Frame", "code: references inside a project repository still open");

    // The live check: the relative quote needs md-aio's grant, the @ form is the board's own.
    let lines: string[] = [];
    assert.equal(await docsCli(["check", ws, "book"], line => lines.push(line), code), 1);
    assert.match(lines.join("\n"), /book\/chapters\/07-control\.md:3: !\[\[\.\.\/\.\.\/cnc\/cad\/frame\.md#Beam sizes\]\] md-aio would refuse it: add "\.\.\/cnc" to sourceRoots/);
    writeFileSync(path.join(book, ".md-aio.json"), JSON.stringify({ sourceRoots: ["../cnc"] }));
    assert.deepEqual(checkLiveDocs(ws, book, { codeRoot: code }).problems, []);
    assert.equal(await docsCli(["build", ws], () => {}, code), 0, "the workspace's own source builds first");
    lines = [];
    assert.equal(await docsCli(["check", ws, "book"], line => lines.push(line), code), 0);
    assert.match(lines.join("\n"), /book: ok, 2 live quotes in 1 document resolve/);
    // A broken quote fails the check.
    writeFileSync(path.join(book, "chapters", "08-gone.md"), "# Gone\n\n![[../../cnc/cad/frame.md#Nowhere]]\n");
    assert.equal(await docsCli(["check", ws, "book"], () => {}, code), 1);

    // A grant opens a folder that is not a project repository, on the board as in md-aio; a grant outside the
    // workspaces and code roots is ignored.
    writeFileSync(path.join(ws, ".md-aio.json"), JSON.stringify({ sourceRoots: ["../../code/other", base + "/.."] }));
    assert.equal((resolveEmbed(roots, "ws", from, "../../other/x.md") as any).source, "code:other/x.md");
    assert.equal(readSource(roots, "ws", "code:other/x.md").title, "Other");
    assert.ok(!workspaceSourceRoots(ws, { codeRoot: code }).some(r => r.dir === path.resolve(base, "..")));
  } finally { rmSync(base, { recursive: true, force: true }); }
});
