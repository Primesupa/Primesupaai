"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { waitForChange } = require("./watch");
const { compareGrids, changedBox } = require("./frame-diff");

function grid(fill, patch) { const g = { ok: true, width: 100, height: 100, luma: new Uint8Array(10000).fill(fill) }; if (patch) patch(g); return g; }
const block = (x0, y0, w, h, v) => g => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) g.luma[y * 100 + x] = v; };

function harness(frames, extra) {
  let t = 0, i = 0;
  return { now: () => t, sleep: async ms => { t += ms; }, sample: async () => frames[Math.min(i++, frames.length - 1)], compare: compareGrids, box: changedBox, ...extra };
}

test("an opponent's move is detected once it settles, with where it happened", async () => {
  const moved = grid(10, block(30, 40, 10, 10, 200));
  const r = await waitForChange(harness([grid(10), grid(10), grid(10), moved, moved, moved, moved, moved], { timeoutMs: 20000 }));
  assert.equal(r.status, "changed");
  assert.ok(r.changedBox && r.changedBox.x >= 290 && r.changedBox.y >= 390);
  assert.ok(r.changedPercent > 0);
});

test("a tiny animation never counts as a change; the wait times out quietly", async () => {
  const blink = grid(10, block(5, 5, 2, 2, 250));
  const r = await waitForChange(harness([grid(10), blink, grid(10), blink, grid(10), blink], { timeoutMs: 5000 }));
  assert.equal(r.status, "timeout"); assert.equal(r.moving, false);
});

test("a screen that keeps changing is reported as moving, not as a settled change", async () => {
  const frames = [grid(10)]; for (let k = 0; k < 40; k++) frames.push(grid(10, block((k * 7) % 60, (k * 5) % 60, 20, 20, 120 + (k % 2) * 100)));
  const r = await waitForChange(harness(frames, { timeoutMs: 8000 }));
  assert.equal(r.status, "timeout"); assert.equal(r.moving, true);
});

test("cancelling stops the wait at once", async () => {
  let cancel = false;
  const r = await waitForChange(harness([grid(10)], { timeoutMs: 60000, isCancelled: () => cancel, sleep: async () => { cancel = true; } }));
  assert.equal(r.status, "cancelled");
});

test("a new window counts as a change even when the picture looks alike", async () => {
  let call = 0;
  const r = await waitForChange(harness([grid(10)], { timeoutMs: 3000, windows: async () => (call++ === 0 ? ["Chess"] : ["Chess", "Save as"]) }));
  assert.equal(r.status, "changed"); assert.deepEqual(r.windowsOpened, ["Save as"]);
});

test("no screen capture available is reported, not hidden", async () => {
  assert.equal((await waitForChange({ sample: async () => null, compare: compareGrids })).status, "unavailable");
});

test("the polling interval backs off while the screen is quiet", async () => {
  const sleeps = [];
  await waitForChange(harness([grid(10)], { timeoutMs: 6000, sleep: async ms => { sleeps.push(ms); } , now: (() => { let t = 0; return () => (t += 200); })() }));
  assert.ok(sleeps.length > 3);
});
