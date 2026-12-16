const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const frontendRoot = __dirname;

function htmlFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return htmlFiles(fullPath);
    return entry.isFile() && entry.name.endsWith(".html") ? [fullPath] : [];
  });
}

test("frontend HTML has no escaped whitespace outside script/style blocks", () => {
  const violations = [];
  for (const file of htmlFiles(frontendRoot)) {
    const html = fs.readFileSync(file, "utf8");
    const markup = html.replace(/<(script|style)\\b[^>]*>[\\s\\S]*?<\\/\\1\\s*>/gi, "");
    const escapedWhitespace = /\\\\[nrt]/g;
    let match;
    while ((match = escapedWhitespace.exec(markup)) !== null) {
      const line = markup.slice(0, match.index).split("\\n").length;
      violations.push(path.relative(frontendRoot, file) + ":" + line + " contains " + match[0]);
    }
  }
  assert.deepEqual(violations, [], "literal escaped whitespace found in HTML markup: " + violations.join(", "));
});
