"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = f => fs.readFileSync(path.join(__dirname, f), "utf8");

test("main process keeps Electron's security defaults", () => {
  const main = read("main.js");
  assert.match(main, /contextIsolation: true/);
  assert.match(main, /nodeIntegration: false/);
  assert.match(main, /sandbox: true/);
  assert.match(main, /webSecurity: true/);
  assert.doesNotMatch(main, /nodeIntegration: true|contextIsolation: false|sandbox: false|webviewTag|--no-sandbox|disable-web-security|allowRunningInsecureContent|enableRemoteModule/);
  assert.match(main, /will-attach-webview/);
  assert.match(main, /setPermissionRequestHandler/);
  assert.match(main, /requestSingleInstanceLock/);
});

test("package files and build config are complete and secret-free", () => {
  const pkg = JSON.parse(read("package.json"));
  for (const file of pkg.build.files) if (file !== "package.json") assert.ok(fs.existsSync(path.join(__dirname, file)), file);
  assert.equal(pkg.main, "main.js");
  assert.ok(fs.existsSync(path.join(__dirname, pkg.build.win.icon)));
  assert.ok(fs.statSync(path.join(__dirname, "build", "icon.png")).size > 1000);
  for (const f of ["main.js", "url-policy.js", "offline.js", "offline.html", "package.json"]) {
    assert.doesNotMatch(read(f), /(api[_-]?key|secret|token)\s*[:=]\s*["'][^"']{8,}/i, f);
  }
});

test("offline page has a strict CSP and no inline script", () => {
  const html = read("offline.html");
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /script-src 'self'/);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i);
  assert.doesNotMatch(html, /\son[a-z]+=/i);
});
