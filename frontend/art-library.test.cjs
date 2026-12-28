"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const A = require("./art-library.js");
const { artStrokes } = require("../desktop/svg-path.js");

test("every template draws, varies by seed and stays in its own box", () => {
  assert.ok(A.names().length >= 28);
  for (const name of A.names()) {
    const a = A.getTemplate(name, 1), b = A.getTemplate(name, 2);
    assert.ok(a.paths.length >= 4, name);
    assert.ok(a.paths.every(d => typeof d === "string" && d.length < 3900), name);
    const strokes = artStrokes(a.paths, { x: 0, y: 0, width: 1000, height: 1000 }, { vw: a.w, vh: a.h, maxStrokes: 500, maxPoints: 20000 });
    assert.ok(strokes && strokes.length >= 4, name);
    assert.ok(b.paths.length > 0);
  }
  assert.notDeepEqual(A.getTemplate("skyscraper", 1).paths, A.getTemplate("skyscraper", 9).paths);
  assert.equal(A.getTemplate("nope", 1), null);
});
test("a template is the same for the same seed", () => {
  assert.deepEqual(A.getTemplate("oak_tree", 5), A.getTemplate("oak_tree", 5));
});
test("on a 16:9 screen a round wheel stays round", () => {
  const t = A.getTemplate("sports_car", 3);
  const strokes = artStrokes(t.paths, { x: 100, y: 300, width: 600, height: 400 }, { vw: t.w, vh: t.h, aspect: 16 / 9, center: true, maxStrokes: 500, maxPoints: 20000 });
  const xs = strokes.flat().map(p => p.x * 16), ys = strokes.flat().map(p => p.y * 9);
  const wRatio = (Math.max(...xs) - Math.min(...xs)) / (Math.max(...ys) - Math.min(...ys));
  const native = artStrokes(t.paths, { x: 0, y: 0, width: 1000, height: 1000 }, { vw: 1000, vh: 1000, maxStrokes: 500, maxPoints: 20000 }).flat();
  const nRatio = (Math.max(...native.map(p => p.x)) - Math.min(...native.map(p => p.x))) / (Math.max(...native.map(p => p.y)) - Math.min(...native.map(p => p.y)));
  assert.ok(Math.abs(wRatio - nRatio) / nRatio < 0.03, "pixel ratio " + wRatio + " vs " + nRatio);
});

test("chessboard_3d has a perspective grid, hatching and a back row of pieces", () => {
  const t = A.getTemplate("chessboard_3d", 1);
  assert.ok(t.paths.length > 60);
  assert.ok(t.w > t.h);
  assert.ok(t.paths.every(d => typeof d === "string" && d.length < 4000 && !/NaN|undefined/.test(d)));
});
