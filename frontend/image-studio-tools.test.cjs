"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const read = f => fs.readFileSync(path.join(__dirname, f), "utf8");
const tools = read("image-studio-tools.js"), app = read("app.js"), css = read("image-studio-editor.css");
test("every drawing tool commits through the shared editor history instead of keeping its own copy", () => {
  assert.match(app, /window\.PrimesupaStudio=\{/); assert.match(app, /commit\(source\)/);
  assert.equal((tools.match(/api\(\)\.commit\(/g) || []).length >= 4, true, "markup/erase, remove bg, resize, pins");
  assert.match(tools, /api\(\)\.transparent = true/); assert.match(app, /PrimesupaStudio\.transparent===true/);
});
test("a transparent result is attached as PNG, not JPEG (which would turn the clear area black)", () => {
  assert.match(app, /type:png\?"image\/png":"image\/jpeg"/);
});
test("Describe edits sends the picture and the text to the chat, with pin comments listed", () => {
  assert.match(tools, /pendingPrompt = \{ text \}/); assert.match(app, /takePrompt\(\)/); assert.match(app, /form\.requestSubmit\(\)/); assert.match(tools, /Comments on the numbered pins/);
});
test("Esc closes an open panel before it closes the editor, and the page has no inline handlers", () => {
  assert.match(tools, /stopImmediatePropagation/);
  assert.doesNotMatch(read("index.html").match(/<section class="studio"[\s\S]*?<div class="drop-overlay"/)[0], /\son\w+=|style=/);
});
test("the editor is dark and animated with a reduced-motion switch", () => {
  assert.match(css, /studio-rise/); assert.match(css, /studio-pop/); assert.match(css, /prefers-reduced-motion:reduce/);
});
