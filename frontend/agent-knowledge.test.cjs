"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const K = require("./agent-knowledge.js");

test("known apps return shortcuts, tips and download pages", () => {
  const fl = K.lookup("FL Studio");
  assert.equal(fl.found, true);
  assert.equal(fl.apps[0].shortcuts["f7"], "Piano Roll");
  assert.match(fl.apps[0].url, /^https:\/\//);
  assert.ok(K.lookup("make a beat").apps.some(a => a.alternatives && a.alternatives.length));
});
test("unknown apps get the general list and a look-up hint", () => {
  const out = K.lookup("some obscure tool");
  assert.equal(out.found, false);
  assert.ok(out.general.shortcuts["alt+f4"]);
  assert.match(out.note, /look_up/);
});
test("no entry allows the blocked Windows shortcuts", () => {
  const text = JSON.stringify(K.APPS) + JSON.stringify(K.GENERAL);
  assert.ok(!/win\+(?:r|x|l)(?![a-z])/i.test(text));
});
test("the knowledge base is broad and every entry is well formed", () => {
  assert.ok(K.APPS.length >= 40);
  for (const app of K.APPS) {
    assert.ok(Array.isArray(app.names) && app.names.length, "names");
    if (app.url) assert.match(app.url, /^https:\/\//);
    for (const [key, value] of Object.entries(app.shortcuts || {})) assert.ok(key && typeof value === "string" && value, app.names[0] + " " + key);
  }
});
test("the live agent learns unknown apps and keeps notes locally", () => {
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "live-agent.js"), "utf8");
  assert.match(src, /supacactus\.learned\.v1/);
  assert.match(src, /const appHelp=async/);
  assert.match(src, /void learn\(/);
});
