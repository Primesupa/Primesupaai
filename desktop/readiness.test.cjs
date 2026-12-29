"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { assess } = require("./readiness");
const W = 64, H = 36;
const grid = fn => { const luma = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) luma[y * W + x] = fn(x, y); return { ok: true, width: W, height: H, luma }; };
const blank = () => grid(() => 255);
const board = () => grid((x, y) => ((x >> 2) + (y >> 2)) % 2 ? 40 : 220);
const board2 = () => grid((x, y) => ((x >> 2) + (y >> 2) + 1) % 2 ? 40 : 220);

test("a loaded, steady page is ready even with a loaded-looking title", () => {
  const r = assess({ grids: [board(), board(), board()], title: "Play Chess Online - Chess.com - Google Chrome" });
  assert.equal(r.state, "ready"); assert.equal(r.moving, false); assert.match(r.note, /Do not say it is still loading/);
});
test("a blank steady window is blank, and a blank changing one with a loading title is loading", () => {
  assert.equal(assess({ grids: [blank(), blank()], title: "Notepad" }).state, "blank");
  assert.equal(assess({ grids: [blank(), blank()], title: "about:blank" }).state, "loading");
  assert.equal(assess({ grids: [blank(), board()], title: "Notepad" }).state, "ready"); // content just appeared
});
test("a moving board is still ready, flagged as moving", () => {
  const r = assess({ grids: [board(), board2()], title: "Game" }); assert.equal(r.state, "ready"); assert.equal(r.moving, true);
});
test("the Supacactus bar area is ignored", () => {
  const withBar = () => grid((x, y) => (x > 25 && x < 45 && y < 18 ? ((x + y) % 2 ? 0 : 255) : 255));
  assert.equal(assess({ grids: [withBar(), withBar()], title: "Notepad", exclude: [{ x: 350, y: 0, width: 400, height: 520 }] }).state, "blank");
});
test("no usable grids means unavailable, never a guess", () => {
  assert.equal(assess({ grids: [] }).state, "unavailable"); assert.equal(assess({ grids: [{ ok: false }] }).state, "unavailable"); assert.equal(assess().state, "unavailable");
});
test("loading-looking titles", () => {
  const { LOADING_TITLE: re } = require("./readiness");
  for (const t of ["", "Loading...", "about:blank", "New Tab", "https://www.chess.com/play/computer", "Just a moment..."]) assert.match(t, re, t);
  for (const t of ["Chess.com - Play Chess Online", "Untitled - Notepad".replace("Untitled", "notes"), "Google"]) assert.doesNotMatch(t, re, t);
});
