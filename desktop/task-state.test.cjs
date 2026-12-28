"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createTaskState } = require("./task-state");

function clock() { let t = 1000000; return { now: () => t, tick: ms => { t += ms; } }; }

test("the same failing action is flagged on the third try and blocked on the fifth", () => {
  const c = clock(), s = createTaskState({ now: c.now }); s.start("play chess");
  const click = { x: 400, y: 500 };
  assert.equal(s.record("click", click, "uncertain").repeat, 1);
  assert.equal(s.record("click", { x: 405, y: 498 }, "uncertain").repeat, 2);
  const third = s.record("click", click, "uncertain");
  assert.equal(third.repeat, 3); assert.match(third.advice, /drag the piece/);
  s.record("click", click, "failed");
  assert.equal(s.record("click", click, "failed").blocked, true);
});

test("a verified result clears the history of that action", () => {
  const s = createTaskState(); s.start("x");
  s.record("click", { x: 10, y: 10 }, "uncertain"); s.record("click", { x: 10, y: 10 }, "uncertain");
  assert.equal(s.record("click", { x: 10, y: 10 }, "verified").repeat, 0);
  assert.equal(s.record("click", { x: 10, y: 10 }, "uncertain").repeat, 1);
});

test("different targets are different attempts", () => {
  const s = createTaskState(); s.start("x");
  for (let i = 0; i < 4; i++) assert.equal(s.record("click", { x: 100 + i * 200, y: 100 }, "uncertain").repeat, 1);
});

test("a changed screen re-engages a quiet model, and waiting is not the end of the task", () => {
  const c = clock(), s = createTaskState({ now: c.now }); s.start("play chess against the computer");
  s.set({ state: "waiting", note: "opponent move" });
  assert.equal(s.watchdog({ changedCells: 30 }).nudge, false);
  c.tick(7000);
  const w = s.watchdog({ changedCells: 30 });
  assert.equal(w.nudge, true); assert.equal(w.reason, "screen-changed"); assert.match(w.text, /play chess against the computer/);
});

test("a finished or blocked task is never nudged", () => {
  const c = clock(), s = createTaskState({ now: c.now }); s.start("x"); c.tick(60000);
  s.set({ state: "done" }); assert.equal(s.watchdog({ changedCells: 99 }).nudge, false);
  s.set({ state: "blocked" }); assert.equal(s.watchdog({ changedCells: 99 }).nudge, false);
  assert.equal(createTaskState().watchdog({ changedCells: 99 }).nudge, false);
});

test("nudges are limited so the agent can never loop forever", () => {
  const c = clock(), s = createTaskState({ now: c.now }); s.start("x");
  let count = 0;
  for (let i = 0; i < 40; i++) { c.tick(30000); if (s.watchdog({ changedCells: 50 }).nudge) { s.nudged(); count++; } }
  assert.equal(count, 3);
  s.touch();
  for (let i = 0; i < 40; i++) { c.tick(30000); if (s.watchdog({ changedCells: 50 }).nudge) { s.nudged(); count++; } else s.touch(); }
  assert.ok(count <= 25);
});

test("silence without any change nudges once after 20 seconds, only while working", () => {
  const c = clock(), s = createTaskState({ now: c.now }); s.start("x");
  c.tick(10000); assert.equal(s.watchdog({ changedCells: 0 }).nudge, false);
  c.tick(11000); assert.equal(s.watchdog({ changedCells: 0 }).reason, "quiet");
  s.set({ state: "waiting" }); c.tick(60000); assert.equal(s.watchdog({ changedCells: 0 }).nudge, false);
});
