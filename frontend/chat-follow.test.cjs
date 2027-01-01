"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { computeFollowTarget, updateFollowState, NEAR_BOTTOM } = require("./chat-follow.js");
const read = f => fs.readFileSync(path.join(__dirname, f), "utf8");

const base = { scrollTop: 0, clientHeight: 600, scrollHeight: 1400, containerBottom: 700 };

test("a reply hidden below the fold scrolls into view with breathing room", () => {
  const target = computeFollowTarget({ ...base, articleBottom: 820 });
  assert.equal(target, 144);
});

test("a reply that is already fully visible does not move the chat", () => {
  assert.equal(computeFollowTarget({ ...base, articleBottom: 650 }), null);
});

test("a long streamed reply keeps its newest content visible at the bottom", () => {
  const target = computeFollowTarget({ ...base, scrollTop: 200, scrollHeight: 2200, articleBottom: 1500 });
  assert.equal(target, 1024);
});

test("following never scrolls beyond the conversation end", () => {
  const target = computeFollowTarget({ ...base, scrollTop: 790, articleBottom: 900 });
  assert.equal(target, 800);
});

test("manual upward scrolling pauses following", () => {
  assert.equal(updateFollowState(true, -35, 300), false);
});

test("any real upward movement pauses following, including inside the bottom tolerance", () => {
  assert.equal(updateFollowState(true, -20, 20), false);
  assert.equal(updateFollowState(true, -35, 300), false);
});

test("downward browsing does not resume following until near the bottom", () => {
  assert.equal(updateFollowState(false, 40, NEAR_BOTTOM + 1), false);
  assert.equal(updateFollowState(false, 40, NEAR_BOTTOM), true);
});

test("small scroll noise does not pause following", () => {
  assert.equal(updateFollowState(true, -1, 300), true);
});

test("scroll management relies on actual container scroll events, not wheel interception", () => {
  const js = read("chat-follow.js");
  assert.match(js, /messages\.addEventListener\("scroll"/);
  assert.match(js, /MutationObserver/);
  assert.match(js, /ResizeObserver/);
  assert.match(js, /resizer\.observe\(messages\)/);
  assert.match(js, /requestAnimationFrame\(\(\)=>\{expectedScrollTop=null;\}\)/);
  assert.match(js, /orb-layout-active/);
  assert.doesNotMatch(js, /addEventListener\("wheel"|addEventListener\("touchmove"|preventDefault/);
  assert.doesNotMatch(js, /innerHTML|eval\(|new Function|\.style\./);
});

test("the conversation owns vertical scrolling and code panes only scroll horizontally", () => {
  const css = read("styles.css");
  assert.match(css, /\.conversation\s*\{[^}]*display:flex;\s*flex-direction:column/s);
  assert.match(css, /\.messages\s*\{[^}]*overflow-x:hidden;\s*overflow-y:auto/s);
  assert.match(css, /\.messages\s*\{[^}]*min-height:0;[^}]*touch-action:pan-y/s);
  assert.match(css, /\.code-block pre\s*\{[^}]*overflow-x:auto;\s*overflow-y:hidden/s);
});

test("the page loads the follow script with the current version", () => {
  const version = read("../VERSION").trim();
  assert.ok(read("index.html").includes('/chat-follow.js?v=' + version));
});
