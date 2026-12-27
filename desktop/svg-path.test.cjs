"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { flattenPath, artStrokes } = require("./svg-path");
const { validate, parseKeys } = require("./windows-input");

test("lines, relative moves and close", () => {
  const subs = flattenPath("M0 0 L100 0 l0 100 H0 Z");
  assert.equal(subs.length, 1);
  assert.deepEqual(subs[0][0], { x: 0, y: 0 });
  assert.deepEqual(subs[0][subs[0].length - 1], { x: 0, y: 0 });
});
test("curves and arcs are flattened to many points that stay in bounds", () => {
  const [c] = flattenPath("M0 500 C0 0 1000 0 1000 500");
  assert.ok(c.length > 20);
  assert.ok(c.every(p => p.y >= 0 && p.y <= 500));
  const [a] = flattenPath("M100 500 A400 400 0 0 1 900 500");
  assert.ok(a.length > 10);
  const top = Math.min(...a.map(p => p.y));
  assert.ok(Math.abs(top - 100) < 12);
});
test("quadratic, smooth and implicit repeated commands", () => {
  assert.ok(flattenPath("M0 0 Q50 100 100 0 T200 0")[0].length > 6);
  assert.equal(flattenPath("M0 0 L10 10 20 0 30 10")[0].length, 4);
  assert.deepEqual(flattenPath("garbage"), []);
});
test("artStrokes maps into the box and limits input", () => {
  const strokes = artStrokes(["M0 0 L1000 1000"], { x: 100, y: 200, width: 400, height: 300 });
  assert.deepEqual(strokes[0][0], { x: 100, y: 200 });
  assert.deepEqual(strokes[0][strokes[0].length - 1], { x: 500, y: 500 });
  assert.equal(artStrokes(["M0 0 L1 1"], { x: 0, y: 0, width: 0, height: 10 }), null);
  assert.equal(artStrokes("nope", { x: 0, y: 0, width: 10, height: 10 }), null);
  assert.equal(artStrokes([5, "x".repeat(5000)], { x: 0, y: 0, width: 10, height: 10 }), null);
});
test("a long traced stroke is accepted by the input validator, an absurd one is not", () => {
  const pts = n => Array.from({ length: n }, (_, i) => ({ x: i, y: i }));
  assert.ok(validate({ t: "drag", points: pts(400) }));
  assert.equal(validate({ t: "drag", points: pts(601) }), null);
});
test("media keys are allowed, Win+R still is not", () => {
  assert.ok(parseKeys("playpause"));
  assert.ok(parseKeys("volumeup"));
  assert.equal(parseKeys("win+r"), null);
});
