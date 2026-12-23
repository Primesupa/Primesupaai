"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { createLocalWorkspace, MAX_FILE_BYTES } = require("./local-workspace");

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "primesupa-workspace-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  return createLocalWorkspace({ root });
}

test("workspace writes, lists, reads and searches only local text artifacts", async t => {
  const workspace = await fixture(t);
  assert.deepEqual(await workspace.write("notes/plan.md", "Local-first agent\nKeep private"), {
    ok: true, path: "notes/plan.md", bytes: Buffer.byteLength("Local-first agent\nKeep private")
  });
  assert.equal((await workspace.read("notes/plan.md")).content, "Local-first agent\nKeep private");
  assert.deepEqual((await workspace.search("private")).matches.map(x => [x.path, x.line]), [["notes/plan.md", 2]]);
  assert.equal((await workspace.list()).files[0].path, "notes/plan.md");
});

test("rejects traversal, absolute paths, blocked folders and unsupported file types", async t => {
  const workspace = await fixture(t);
  for (const name of ["../outside.txt", "/etc/passwd.txt", "C:\\Users\\secret.txt", ".ssh/key.txt", "node_modules/pkg.txt", "notes/../secret.txt"]) {
    await assert.rejects(workspace.write(name, "no"), /invalid-path/);
  }
  await assert.rejects(workspace.write("notes/image.png", "no"), /unsupported-file/);
});

test("bounds content size and refuses binary or symlinked entries", async t => {
  const workspace = await fixture(t);
  await assert.rejects(workspace.write("large.txt", "x".repeat(MAX_FILE_BYTES + 1)), /content-too-large/);
  const outside = path.join(path.dirname(workspace.root), "outside-primesupa.txt");
  await fs.writeFile(outside, "private");
  t.after(() => fs.rm(outside, { force: true }));
  await fs.symlink(outside, path.join(workspace.root, "escape.txt"));
  assert.deepEqual((await workspace.list()).files, []);
  await assert.rejects(workspace.read("escape.txt"));
});

test("search rejects empty or oversized queries", async t => {
  const workspace = await fixture(t);
  await assert.rejects(workspace.search("x"), /invalid-query/);
  await assert.rejects(workspace.search("a".repeat(201)), /invalid-query/);
});

test("workspace supports plain-text UML and Mermaid diagram sources", async t => {
  const workspace = await fixture(t);
  assert.equal((await workspace.write("diagrams/class-model.puml", "@startuml\nclass User\n@enduml")).ok, true);
  assert.equal((await workspace.write("diagrams/flow.mmd", "flowchart TD\n  A --> B")).ok, true);
  assert.equal((await workspace.read("diagrams/class-model.puml")).content.includes("class User"), true);
  assert.equal((await workspace.list()).files.length, 2);
});
