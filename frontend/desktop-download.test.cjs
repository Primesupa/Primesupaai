"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = file => fs.readFileSync(path.join(__dirname, file), "utf8");

test("private desktop download page uses the authenticated same-origin release API", () => {
  const html = read("desktop-download.html");
  const script = read("desktop-download.js");
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /script-src 'self'/);
  assert.match(html, /connect-src 'self'/);
  assert.match(html, /desktop-download\.js/);
  assert.match(script, /\/api\/desktop\/updates\/release\.json/);
  assert.match(script, /credentials: "same-origin"/);
  assert.match(script, /cache: "no-store"/);
  assert.match(script, /encodeURIComponent\(name\)/);
  assert.match(script, /textContent/);
  assert.doesNotMatch(script, /\.innerHTML\s*=/);
  assert.doesNotMatch(script, /api\.github\.com|github\.com\/.*releases/);
});

test("Help Center links to the authenticated desktop download page", () => {
  assert.match(read("help.html"), /href="\/desktop-download\.html"/);
});
