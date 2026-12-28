"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createTelemetry } = require("./agent-telemetry");

function clock() { let t = 100000; return { now: () => t, tick: ms => { t += ms; } }; }

test("capture and delivered rates are counted per second over the window", () => {
  const c = clock(), tel = createTelemetry({ now: c.now });
  for (let i = 0; i < 20; i++) { tel.frame({ seq: i, capturedAt: c.now() - 50, delivered: i % 2 === 0 }); c.tick(500); }
  const s = tel.snapshot();
  assert.equal(s.captureFps, 2); assert.equal(s.deliveredFps, 1); assert.equal(s.frameAgeAvgMs, 50);
});

test("frame age grows when frames stop arriving", () => {
  const c = clock(), tel = createTelemetry({ now: c.now });
  tel.frame({ seq: 1, capturedAt: c.now() - 100 }); c.tick(3000);
  assert.ok(tel.snapshot().lastFrameAgeMs >= 3000);
});

test("actions are counted by verification status and failures keep a short reason", () => {
  const tel = createTelemetry();
  tel.action({ name: "mouse_click", ms: 40, verifyMs: 200, status: "verified" });
  tel.action({ name: "draw_art", ms: 900, verifyMs: 180, status: "failed", reason: "no marks" });
  tel.action({ name: "mouse_click", ms: 30, status: "uncertain" });
  tel.action({ name: "type_text", ok: false, reason: "focus lost" });
  const s = tel.snapshot();
  assert.deepEqual([s.counts.verified, s.counts.failed, s.counts.uncertain, s.counts.errors], [1, 1, 1, 1]);
  assert.equal(s.lastFailure, "focus lost"); assert.equal(s.verifyMsAvg, 190);
  assert.match(tel.report(), /Verified 1, uncertain 1, failed 1, errors 1/);
});

test("stale-frame refreshes and reset", () => {
  const tel = createTelemetry(); tel.stale(); tel.gap(1200); tel.gap(800);
  assert.equal(tel.snapshot().counts.staleGuards, 1); assert.equal(tel.snapshot().modelWaitAvgMs, 1000);
  tel.reset(); assert.equal(tel.snapshot().counts.staleGuards, 0);
});

test("telemetry never stores anything but numbers, tool names and short reasons", () => {
  const tel = createTelemetry();
  tel.action({ name: "type_text", ms: 5, status: "executed", text: "my password", dataUrl: "data:image/png;base64,AAAA" });
  assert.equal(JSON.stringify(tel.snapshot()).includes("password"), false);
  assert.equal(JSON.stringify(tel.snapshot()).includes("base64"), false);
});

test("diagnose names the stale, slow, failed and waiting causes with their numbers", () => {
  const c = clock(), tel = createTelemetry({ now: c.now });
  tel.frame({ seq: 1, capturedAt: c.now() }); c.tick(5000);
  tel.gap(6000); tel.action({ name: "mouse_click", ok: false, reason: "user-is-using-the-computer" });
  tel.action({ name: "draw_art", ms: 100, status: "failed" }); tel.waited("user-is-using-the-computer", 8000);
  const areas = tel.diagnose().map(item => item.area);
  for (const area of ["stale-screenshots", "model-slow", "action-failed", "verification-failed", "waiting"]) assert.ok(areas.includes(area), area);
  assert.match(tel.report(), /Finding \(stale-screenshots\)/);
});
