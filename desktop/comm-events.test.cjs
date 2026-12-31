"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { createCommHub } = require("./comm-events");
const { placeNote, restoreBarPosition, keepOnScreen } = require("./note-geometry");

function harness() {
  let t = 1000; const timers = new Map(); let n = 0; const seen = [];
  const hub = createCommHub({ now: () => t, setTimer: (fn, ms) => { const id = ++n; timers.set(id, { fn, at: t + ms }); return id; }, clearTimer: id => timers.delete(id), onChange: (note, queued) => seen.push({ note, queued }) });
  const advance = ms => { t += ms; for (const [id, x] of [...timers]) if (x.at <= t) { timers.delete(id); x.fn(); } };
  return { hub, advance, seen, timers };
}

test("an informational note shows, expires by itself, and can be dismissed without any task being touched", () => {
  const { hub, advance } = harness();
  const r = hub.publish({ text: "That move failed. I'm checking another approach.", category: "approach" });
  assert.equal(r.status, "shown");
  assert.equal(hub.current().persistent, false); assert.equal(hub.current().ack, false);
  advance(20000);
  assert.equal(hub.current(), null);
  const again = hub.publish({ text: "Second note.", category: "discovery" });
  assert.equal(hub.dismiss(again.id), true); assert.equal(hub.current(), null);
});

test("low priority commentary is suppressed and never shown", () => {
  const { hub } = harness();
  assert.equal(hub.publish({ text: "I am clicking the button now", category: "commentary" }).status, "suppressed");
  assert.equal(hub.current(), null); assert.equal(hub.snapshot().counts.suppressedLow, 1);
});

test("unknown categories and empty text are rejected, control characters are stripped, text is capped", () => {
  const { hub } = harness();
  assert.equal(hub.publish({ text: "x", category: "chatter" }).status, "rejected");
  assert.equal(hub.publish({ text: "   ", category: "error" }).status, "rejected");
  hub.publish({ text: "a\u0000b\n\nc " + "z".repeat(500), category: "error" });
  assert.ok(hub.current().text.length <= 220); assert.ok(!/[\u0000-\u001f]/.test(hub.current().text));
});

test("a permission request persists until answered and never expires", () => {
  const { hub, advance } = harness();
  const r = hub.publish({ text: "Allow Supacactus to click Send?", category: "permission", key: "perm:1", actions: [{ id: "deny", label: "Not now" }, { id: "allow", label: "Allow once", primary: true }] });
  assert.equal(hub.current().persistent, true); assert.equal(hub.current().ack, true); assert.equal(hub.current().actions.length, 2);
  advance(10 * 60 * 1000);
  assert.equal(hub.current().id, r.id, "still there ten minutes later");
  assert.equal(hub.resolve("perm:1"), true); assert.equal(hub.current(), null);
});

test("the same issue never makes two bubbles: identical text is a duplicate, new words under one key update in place", () => {
  const { hub, seen } = harness();
  const first = hub.publish({ text: "The save dialog did not open.", category: "error" });
  assert.equal(hub.publish({ text: "The save dialog did not open.", category: "error" }).status, "duplicate");
  assert.equal(hub.publish({ text: "the save dialog did not open", category: "error" }).status, "duplicate");
  const u = hub.publish({ text: "A different problem appeared.", category: "error" });
  assert.equal(u.status, "shown"); // a different issue replaces the old informational note in the same bubble
  const k1 = hub.publish({ text: "Trying A.", category: "approach", key: "approach" });
  const k2 = hub.publish({ text: "Trying B instead.", category: "approach", key: "approach" });
  assert.equal(k2.status, "updated"); assert.equal(k2.id, k1.id); assert.equal(hub.current().text, "Trying B instead."); assert.ok(hub.current().rev >= 1);
  assert.ok(seen.length >= 3);
});

test("a dismissed informational issue does not pop straight back", () => {
  const { hub, advance } = harness();
  const a = hub.publish({ text: "The page did not load.", category: "error" });
  hub.dismiss(a.id);
  assert.equal(hub.publish({ text: "The page did not load.", category: "error" }).status, "duplicate");
  advance(31000);
  assert.equal(hub.publish({ text: "The page did not load.", category: "error" }).status, "shown");
});

test("notes never overlap: important replaces informational, and anything arriving behind an important note waits in line", () => {
  const { hub } = harness();
  hub.publish({ text: "Found a second window.", category: "discovery" });
  const perm = hub.publish({ text: "Allow it?", category: "permission", key: "perm:a" });
  assert.equal(hub.current().id, perm.id);
  const q = hub.publish({ text: "Another thing.", category: "discovery" });
  assert.equal(q.status, "queued"); assert.equal(hub.current().id, perm.id);
  const blocked = hub.publish({ text: "I cannot go on.", category: "blocked" });
  assert.equal(blocked.status, "queued");
  hub.acknowledge(perm.id);
  assert.equal(hub.current().text, "Another thing.", "the queue advances one at a time");
});

test("the queue is bounded", () => {
  const { hub } = harness();
  hub.publish({ text: "Allow?", category: "permission", key: "p0" });
  for (let i = 0; i < 12; i++) hub.publish({ text: "Question number " + i + "?", category: "question", key: "q" + i });
  assert.ok(hub.snapshot().queued <= 4);
});

test("clear removes informational notes and keeps nothing stale after a session ends", () => {
  const { hub } = harness();
  hub.publish({ text: "Allow?", category: "permission", key: "p" });
  hub.publish({ text: "Info.", category: "discovery" });
  hub.clear(); assert.equal(hub.current(), null); assert.equal(hub.snapshot().queued, 0);
});

test("the view handed to the overlay carries no diagnostic reference and the log holds no message text", () => {
  const { hub } = harness();
  hub.publish({ text: "Secret-looking words.", category: "error", diag: "frame-gap-7" });
  assert.equal(JSON.stringify(hub.current()).includes("frame-gap-7"), false);
  const snap = JSON.stringify(hub.snapshot().log);
  assert.ok(snap.includes("frame-gap-7")); assert.equal(snap.includes("Secret-looking words"), false);
});

test("a throwing overlay callback cannot break the hub", () => {
  const hub = createCommHub({ onChange: () => { throw new Error("window closed"); } });
  assert.doesNotThrow(() => hub.publish({ text: "Hello.", category: "error" }));
});

// ---- geometry ----
test("the note sits below the capsule when there is room, above when there is not, and stays fully on screen", () => {
  const area = { x: 0, y: 0, width: 1920, height: 1040 };
  const top = placeNote({ bar: { x: 918, y: 8, width: 84, height: 84 }, area });
  assert.equal(top.placement, "below"); assert.equal(top.y, 8 + 84 + 4);
  const bottom = placeNote({ bar: { x: 918, y: 940, width: 84, height: 84 }, area });
  assert.equal(bottom.placement, "above"); assert.ok(bottom.y + bottom.height <= 940);
  const edge = placeNote({ bar: { x: 1850, y: 8, width: 84, height: 84 }, area });
  assert.ok(edge.x + edge.width <= area.x + area.width && edge.x >= 0); assert.ok(edge.tailX >= 28 && edge.tailX <= edge.width - 28);
});
test("a second monitor with a negative origin and a different work area works", () => {
  const area = { x: -1280, y: 0, width: 1280, height: 984 };
  const p = placeNote({ bar: { x: -1000, y: 20, width: 84, height: 84 }, area });
  assert.ok(p.x >= -1280 && p.x + p.width <= 0);
});
test("the capsule position is restored only if a screen still shows it", () => {
  const primary = { workArea: { x: 0, y: 0, width: 1920, height: 1040 } }, second = { workArea: { x: 1920, y: 0, width: 1280, height: 1000 } };
  assert.deepEqual(restoreBarPosition({ saved: { cx: 2500, y: 100 }, displays: [primary, second], primary }), { x: 2458, y: 100 });
  const fallback = restoreBarPosition({ saved: { cx: 2500, y: 100 }, displays: [primary], primary });
  assert.deepEqual(fallback, { x: 918, y: 8 }, "the second monitor is gone: back to the primary top centre");
  assert.deepEqual(restoreBarPosition({ saved: null, displays: [primary], primary }), { x: 918, y: 8 });
});
test("after a monitor is unplugged the capsule is moved back onto a screen", () => {
  const primary = { workArea: { x: 0, y: 0, width: 1920, height: 1040 } };
  assert.deepEqual(keepOnScreen({ bounds: { x: 2600, y: 200, width: 84, height: 84 }, displays: [primary], primary }), { x: 918, y: 8 });
  assert.equal(keepOnScreen({ bounds: { x: 100, y: 100, width: 84, height: 84 }, displays: [primary], primary }), null);
  assert.deepEqual(keepOnScreen({ bounds: { x: 1850, y: 100, width: 84, height: 84 }, displays: [primary], primary }), { x: 1836, y: 100 });
});

test("a conversational answer keeps up to 600 characters, stays long enough to read, and is dismissible", () => {
  const { hub, advance } = harness();
  const long = "word ".repeat(200);
  const r = hub.publish({ text: long, category: "answer" });
  assert.equal(r.status, "shown"); assert.ok(hub.current().text.length <= 600 && hub.current().text.length > 400);
  assert.equal(hub.current().persistent, false);
  advance(20000); assert.ok(hub.current(), "still readable after 20 seconds");
  hub.dismiss(r.id); assert.equal(hub.current(), null);
  assert.ok(hub.publish({ text: "x".repeat(300), category: "error" }) && hub.current().text.length <= 220, "other notes stay short");
});
test("the pointer is avoided: a note moves to another side rather than sit under the mouse", () => {
  const area = { x: 0, y: 0, width: 1920, height: 1040 }, bar = { x: 918, y: 8, width: 84, height: 84 };
  assert.equal(placeNote({ bar, area }).placement, "below");
  assert.notEqual(placeNote({ bar, area, avoid: { x: 960, y: 150 } }).placement, "below");
  assert.equal(placeNote({ bar, area, avoid: { x: 100, y: 900 } }).placement, "below", "a far-away pointer changes nothing");
});
