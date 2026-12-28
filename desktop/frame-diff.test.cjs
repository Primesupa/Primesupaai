"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { compareGrids, verdict } = require("./frame-diff");

function grid(fill) { return { ok: true, width: 100, height: 100, luma: new Uint8Array(100 * 100).fill(fill) }; }

test("identical grids report no change", () => {
  const d = compareGrids(grid(10), grid(10));
  assert.equal(d.ok, true); assert.equal(d.changed, 0); assert.equal(d.percent, 0);
});

test("a changed block is counted inside the region only", () => {
  const a = grid(10), b = grid(10);
  for (let y = 20; y < 40; y++) for (let x = 20; x < 40; x++) b.luma[y * 100 + x] = 200;
  assert.equal(compareGrids(a, b).changed, 400);
  assert.equal(compareGrids(a, b, { region: { x: 600, y: 600, width: 300, height: 300 } }).changed, 0);
  assert.equal(compareGrids(a, b, { region: { x: 150, y: 150, width: 300, height: 300 } }).changed, 400);
});

test("excluded areas such as the Supacactus bar are ignored", () => {
  const a = grid(10), b = grid(10);
  for (let y = 0; y < 10; y++) for (let x = 40; x < 60; x++) b.luma[y * 100 + x] = 250;
  const d = compareGrids(a, b, { exclude: [{ x: 300, y: 0, width: 400, height: 300 }] });
  assert.equal(d.changed, 0);
});

test("small noise below the threshold is not a change", () => {
  assert.equal(compareGrids(grid(10), grid(20)).changed, 0);
});

test("grids of different sizes cannot be compared", () => {
  const small = { ok: true, width: 10, height: 10, luma: new Uint8Array(100) };
  assert.equal(compareGrids(grid(0), small).ok, false);
  assert.equal(compareGrids(null, grid(0)).ok, false);
});

test("a drawing that changed nothing is reported as failed, never verified", () => {
  const v = verdict("art", { ok: true, changed: 0, percent: 0 });
  assert.equal(v.status, "failed"); assert.match(v.note, /NOTHING APPEARED/);
  assert.equal(verdict("drag", { ok: true, changed: 500, percent: 3 }).status, "verified");
});

test("a click that changed nothing is uncertain, and an unreadable screen is never verified", () => {
  assert.equal(verdict("click", { ok: true, changed: 0, percent: 0 }).status, "uncertain");
  assert.equal(verdict("click", { ok: true, changed: 50, percent: 1 }).status, "verified");
  assert.equal(verdict("click", { ok: false }).status, "uncertain");
});
