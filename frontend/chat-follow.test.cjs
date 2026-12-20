"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { computeFollowTarget } = require("./chat-follow.js");
const read = f => fs.readFileSync(path.join(__dirname, f), "utf8");

const base = { scrollTop: 0, clientHeight: 600, scrollHeight: 1400, containerTop: 100, containerBottom: 700 };

test("a reply hidden below the fold scrolls into view", () => {
  const target = computeFollowTarget({ ...base, articleTop: 650, articleBottom: 820 });
  assert.equal(target, 144);
});

test("a reply that is already fully visible does not move the chat", () => {
  assert.equal(computeFollowTarget({ ...base, articleTop: 300, articleBottom: 500 }), null);
});

test("a very long reply starts at the top of the view instead of its end", () => {
  const target = computeFollowTarget({ ...base, scrollTop: 200, articleTop: 650, articleBottom: 1500, scrollHeight: 2200 });
  assert.equal(target, 200 + 650 - 100 - 16);
});

test("scrolling never goes past the end of the chat", () => {
  const target = computeFollowTarget({ ...base, scrollTop: 790, articleTop: 650, articleBottom: 900 });
  assert.equal(target, 800);
});

test("the module follows only while the reader is near the latest message and respects the orb layout", () => {
  const js = read("chat-follow.js");
  assert.match(js, /orb-layout-active/);
  assert.match(js, /deltaY<0/);
  assert.match(js, /MutationObserver/);
  assert.match(js, /ResizeObserver/);
  assert.doesNotMatch(js, /innerHTML|eval\(|new Function|\.style\./);
});

test("the page loads the follow script with the current version", () => {
  const version = read("../VERSION").trim();
  assert.ok(read("index.html").includes('/chat-follow.js?v=' + version));
});
