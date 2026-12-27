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
