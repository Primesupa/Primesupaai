"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = __dirname;
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function extract(source, prefix) {
  const pattern = new RegExp("\\b" + prefix + "[a-z0-9_-]*\\b", "g");
  return [...new Set(source.match(pattern) || [])].sort();
}
function assertStyled(classes, styles, family) {
  const missing = classes.filter(name => !new RegExp("\\." + escape(name) + "(?=[\\s.:#\\[>,+~]|$)").test(styles));
  assert.deepEqual(missing, [], family + " classes missing CSS rules");
}
test("every PDF viewer class in markup and module has a loaded stylesheet rule", () => {
  const html = read("index.html");
  assert.match(html, /href=["']\/pdf-viewer\.css\?v=[^"']+["']/);
  const classes = extract(html + "\n" + read("pdf-viewer.mjs"), "pdf-viewer");
  assert.ok(classes.length >= 35, "expected the full PDF viewer class set to be checked");
  assertStyled(classes, read("pdf-viewer.css"), "PDF viewer");
});
test("every image-generation loader class has a loaded stylesheet rule", () => {
  const html = read("index.html");
  assert.match(html, /href=["']\/styles\.css\?v=[^"']+["']/);
  const classes = extract(read("generation-loader.js"), "generation-loader");
  assert.ok(classes.length >= 15, "expected the complete image loader class set to be checked");
  assertStyled(classes, read("styles.css") + "\n" + read("pdf-viewer.css"), "Image generation loader");
});
