"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const { createIndicatorModel, HOLD_MS } = require("./indicator-model");
const { placeNoteSmart, around, SLOTS } = require("./note-geometry");
const { createNoteOverlay } = require("./note-overlay");
const read = f => fs.readFileSync(path.join(__dirname, f), "utf8");

// ---- The indicator: speaking, processing and idle are separate, and it settles to dark grey ----
function run(model, input, seconds) { let v; for (let t = 0; t < seconds * 30; t++) v = model.update({ ...input, now: input.now0 + t * 33 }, 0.033); return v; }
test("idle is dark grey and subtle", () => {
  const m = createIndicatorModel(); const v = run(m, { busy: false, mic: false, level: 0, now0: 0 }, 2);
  assert.equal(v.mode, "idle"); assert.equal(v.colour, 0); assert.ok(v.amp < 0.05);
});
test("real microphone level makes it speak, in full colour, and it glides back to grey afterwards", () => {
  const m = createIndicatorModel();
  let v = run(m, { busy: false, mic: true, level: 0.6, now0: 0 }, 1);
  assert.equal(v.mode, "speaking"); assert.ok(v.colour > 0.9); assert.ok(v.amp > 0.3);
  v = run(m, { busy: false, mic: true, level: 0, now0: 1000 }, 0.3);
  assert.equal(v.mode, "speaking", "a short pause does not flicker it off");
  assert.ok(v.colour > 0.2 && v.colour < 1, "it is mid-transition, not a jump");
  v = run(m, { busy: false, mic: true, level: 0, now0: 1000 + HOLD_MS + 500 }, 3);
  assert.equal(v.mode, "idle"); assert.equal(v.colour, 0);
});
test("an open microphone with silence is not speaking, and a muted one never is", () => {
  const silent = run(createIndicatorModel(), { busy: false, mic: true, level: 0.01, now0: 0 }, 1);
  assert.equal(silent.mode, "idle");
  const muted = run(createIndicatorModel(), { busy: false, mic: false, level: 0.9, now0: 0 }, 1);
  assert.equal(muted.mode, "idle", "level is ignored when the microphone is off");
});
test("processing is its own calm state and is never mistaken for speaking", () => {
  const m = createIndicatorModel();
  const v = run(m, { busy: true, mic: true, level: 0, now0: 0 }, 2);
  assert.equal(v.mode, "processing"); assert.ok(v.colour > 0.2 && v.colour < 0.5, "muted colour"); assert.ok(v.amp < 0.2);
  const speaking = run(createIndicatorModel(), { busy: true, mic: true, level: 0.7, now0: 0 }, 1);
  assert.equal(speaking.mode, "speaking", "the person talking wins while a task runs");
});
test("transitions are smooth: one frame never jumps more than a fraction of the way", () => {
  const m = createIndicatorModel(); m.update({ busy: false, mic: false, level: 0, now: 0 }, 0.033);
  const before = m.view().colour, after = m.update({ busy: false, mic: true, level: 1, now: 33 }, 0.033).colour;
  assert.ok(after - before < 0.3);
});

// ---- Intelligent note placement ----
const screen1 = { x: 0, y: 0, width: 1920, height: 1040 };
test("a note avoids the pointer area, the control just used and the capsule", () => {
  const cursor = { x: 1700, y: 120 };
  const g = placeNoteSmart({ area: screen1, avoid: [around(cursor), { x: 900, y: 8, width: 84, height: 84 }], hint: cursor });
  const foot = { x: g.alignH === "end" ? g.x + g.width - 340 : g.x, y: g.alignV === "end" ? g.y + g.height - 120 : g.y, width: 340, height: 120 };
  const hit = r => foot.x < r.x + r.width && foot.x + foot.width > r.x && foot.y < r.y + r.height && foot.y + foot.height > r.y;
  assert.equal(hit(around(cursor)), false); assert.equal(hit({ x: 900, y: 8, width: 84, height: 84 }), false);
  const target = { x: 1500, y: 700, width: 300, height: 60 };
  const g2 = placeNoteSmart({ area: screen1, avoid: [target], hint: { x: 1650, y: 730 } });
  assert.ok(g2.x + g2.width < target.x || g2.x > target.x + target.width || g2.y + g2.height < target.y || g2.y > target.y + target.height || g2.score < 5, "not on the control");
});
test("it prefers the edges near where it matters but moves between notifications", () => {
  const hint = { x: 1500, y: 500 };
  const first = placeNoteSmart({ area: screen1, hint });
  const second = placeNoteSmart({ area: screen1, hint, previous: first.slot });
  assert.notEqual(second.slot, first.slot, "never the same spot twice in a row");
  assert.ok(SLOTS.includes(first.slot) && SLOTS.includes(second.slot));
});
test("it stays inside the display it is placed on, including a second monitor to the left and a small screen", () => {
  for (const area of [{ x: -1280, y: 0, width: 1280, height: 984 }, { x: 0, y: 0, width: 800, height: 500 }, { x: 1920, y: 200, width: 2560, height: 1400 }]) {
    for (const slotPrev of ["", "top-right", "bottom-left"]) {
      const g = placeNoteSmart({ area, avoid: [around({ x: area.x + 200, y: area.y + 200 })], previous: slotPrev });
      assert.ok(g.x >= area.x && g.y >= area.y && g.x + g.width <= area.x + area.width && g.y + g.height <= area.y + area.height, JSON.stringify([area, g]));
    }
  }
});
test("when everything is covered it still picks the least bad spot instead of failing", () => {
  const g = placeNoteSmart({ area: screen1, avoid: [{ x: 0, y: 0, width: 1920, height: 1040 }] });
  assert.ok(SLOTS.includes(g.slot));
});

// ---- The overlay uses it: display under the pointer, new spot per notification, stable while one note is read ----
function world() {
  const windows = [], sent = [];
  class Win {
    constructor(o) { this.bounds = { x: 0, y: 0, width: o.width, height: o.height }; this.visible = false; windows.push(this); this.webContents = { send: (c, p) => sent.push({ c, p }) }; }
    setAlwaysOnTop() {} setIgnoreMouseEvents() {} setContentProtection() {} on() {} loadFile() { return Promise.resolve(); } isDestroyed() { return false; } isVisible() { return this.visible; }
    getBounds() { return { ...this.bounds }; } setBounds(b) { this.bounds = { ...b }; } showInactive() { this.visible = true; } hide() { this.visible = false; } destroy() {}
  }
  const displays = [{ id: 1, workArea: { x: 0, y: 0, width: 1920, height: 1040 } }, { id: 2, workArea: { x: 1920, y: 0, width: 2560, height: 1400 } }];
  const state = { cursor: { x: 100, y: 100 }, target: null };
  const screen = {
    getAllDisplays: () => displays,
    getDisplayNearestPoint: p => displays.find(d => p.x >= d.workArea.x && p.x < d.workArea.x + d.workArea.width) || displays[0],
    getDisplayMatching: () => displays[0]
  };
  const ipc = {}; const o = createNoteOverlay({ BrowserWindow: Win, screen, preloadPath: "p", htmlPath: "h", getAnchor: () => ({ x: 918, y: 8, width: 84, height: 84 }), getContext: () => state });
  o.bind({ on: (n, f) => { ipc[n] = f; } });
  return { o, windows, sent, ipc, state, ready: () => ipc["note:ready"]({ sender: windows[windows.length - 1].webContents }) };
}
const note = (id, text, rev = 0) => ({ id, text, category: "error", priority: "normal", persistent: false, ack: false, actions: [], rev });
test("the note opens on the display where the pointer is, not glued to the capsule", () => {
  const w = world(); w.state.cursor = { x: 3000, y: 500 };
  w.o.show(note(1, "Hello")); w.ready();
  const b = w.windows[0].bounds;
  assert.ok(b.x >= 1920 && b.x + b.width <= 4480, "on the second monitor");
  assert.ok(w.sent.some(s => s.c === "note:show" && s.p.alignH && s.p.alignV), "the window is told which corner the bubble hugs");
});
test("each new notification gets a fresh spot, while the same note being rewritten stays put", () => {
  const w = world(); w.o.show(note(1, "One")); w.ready();
  const first = { ...w.windows[0].bounds }, slot1 = w.o.state().slot;
  w.state.cursor = { x: 1800, y: 900 }; w.o.show(note(1, "One, longer", 1));
  assert.deepEqual(w.windows[0].bounds, first, "same note: does not jump while being read");
  w.o.hide(); w.ipc["note:hidden"]({ sender: w.windows[0].webContents });
  w.o.show(note(2, "Two")); const slot2 = w.o.state().slot;
  assert.notEqual(slot2, slot1, "the next notification uses a different spot");
});
test("a note does not cover the pointer area or the last used control", () => {
  const w = world(); w.state.cursor = { x: 1700, y: 100 }; w.state.target = { x: 1500, y: 20, width: 380, height: 120 };
  w.o.show(note(1, "Hi")); w.ready();
  const b = w.windows[0].bounds, slot = w.o.state().slot;
  assert.ok(!(slot === "top-right"), "top-right is where the pointer and control are");
  assert.ok(b.x >= 0 && b.y >= 0);
});

// ---- Files ----
test("the old orb, status dashboard, badge and technical strings are gone from the capsule", () => {
  for (const f of ["agent-bar.html", "agent-bar.js", "agent-bar.css"]) assert.doesNotMatch(read(f), /status-panel|st-sees|Understands|id="think"|id="badge"|orb-canvas|action-log|drawMusic/i, f);
  assert.equal(fs.existsSync(path.join(__dirname, "agent-bar-orb.js")), false);
  assert.match(read("agent-bar.html"), /indicator-model\.js/);
  assert.match(read("main.js"), /getContext: noteContext/);
  // Telemetry and diagnostics are kept internally.
  assert.match(read("main.js"), /lastStatus = buildStatus\(\)/);
  assert.match(read("main.js"), /telemetry\./);
});
