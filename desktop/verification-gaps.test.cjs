"use strict";
// Regression tests for the Windows bugs found in testing. Everything here is SIMULATED: fake clocks, fake windows, fake DOM.
// None of it proves the behaviour on a real Windows desktop; see docs/WINDOWS_TEST_CHECKLIST.md for that.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const read = (...p) => fs.readFileSync(path.join(__dirname, ...p), "utf8");
const { validate, createInputService } = require("./windows-input");
const { createTaskState } = require("./task-state");
const { createStatusModel } = require("./status-model");
const { createModelWait } = require("./model-wait");
const { launchOrReuse, findOpenWindow } = require("./app-reuse");
const { assess, freshOnly } = require("./readiness");

// ---- Window handles and coordinates ----
test("large window handles are accepted by the real run() path and reach the helper unchanged", async () => {
  const sent = [];
  const execFile = (file, args, opts, cb) => { sent.push(JSON.parse(Buffer.from(args[args.length - 1], "base64").toString("utf8"))); cb(null, JSON.stringify({ ok: true }), ""); return { kill() {}, on() {} }; };
  const service = createInputService({ platform: "win32", helperPath: "x.ps1", execFile, spawn: null, existsSync: () => true });
  const result = await service.run([{ t: "focus", handle: 2756442 }]);
  assert.equal(result.ok, true); assert.deepEqual(sent[0], [{ t: "focus", handle: 2756442 }]);
});
test("invalid screen coordinates and handles are still rejected", () => {
  for (const bad of [{ x: 1e6, y: 5 }, { x: NaN, y: 5 }, { x: "10", y: 5 }, { x: Infinity, y: 5 }, { x: 5 }]) assert.equal(validate({ t: "click", ...bad }), null, JSON.stringify(bad));
  assert.equal(validate({ t: "click", x: 99999, y: 5 }) !== null, true); // the coordinate limit still exists, just not for handles
  assert.equal(validate({ t: "click", x: 100000, y: 5 }), null);
  for (const handle of [0, -1, 4294967296, NaN, "5", 2.5]) assert.equal(validate({ t: "focus", handle }), null);
});
test("a failed focus is reported as a failure, never as success", async () => {
  const execFile = (file, args, opts, cb) => { cb(null, JSON.stringify({ ok: false, error: "window-not-found" }), ""); return { kill() {}, on() {} }; };
  const service = createInputService({ platform: "win32", helperPath: "x.ps1", execFile, spawn: null, existsSync: () => true });
  const r = await service.run([{ t: "focus", handle: 123456 }]);
  assert.equal(r.ok, false); assert.equal(r.error, "window-not-found");
  const bad = await service.run([{ t: "focus", handle: 0 }]);
  assert.equal(bad.ok, false); assert.equal(bad.error, "invalid-input");
});

// ---- App reuse ----
const windows = [{ id: "window:1:0", name: "Untitled - Notepad" }, { id: "window:2:0", name: "Chess.com - Google Chrome" }];
test("an existing application window is reused and no second copy is launched", async () => {
  let launched = 0; const focused = [];
  const r = await launchOrReuse({ name: "Notepad", windows, focus: async w => { focused.push(w.name); return { ok: true }; }, launch: async () => { launched++; return { ok: true }; } });
  assert.equal(r.mode, "reused"); assert.equal(launched, 0); assert.deepEqual(focused, ["Untitled - Notepad"]);
});
test("new_window true intentionally launches another one even if a window is open", async () => {
  let launched = 0, focusCalls = 0;
  const r = await launchOrReuse({ name: "Notepad", newWindow: true, windows, focus: async () => { focusCalls++; return { ok: true }; }, launch: async () => { launched++; return { ok: true }; } });
  assert.equal(r.mode, "launched"); assert.equal(launched, 1); assert.equal(focusCalls, 0);
});
test("when focusing the open window fails the app is not reported as reused", async () => {
  let launched = 0;
  const r = await launchOrReuse({ name: "Notepad", windows, focus: async () => ({ ok: false, error: "window-not-found" }), launch: async () => { launched++; return { ok: true }; } });
  assert.equal(r.mode, "launched"); assert.equal(r.reuseFailed, true); assert.equal(launched, 1);
  const thrown = await launchOrReuse({ name: "Notepad", windows, focus: async () => { throw new Error("boom"); }, launch: async () => ({ ok: true }) });
  assert.equal(thrown.mode, "launched"); assert.equal(thrown.reuseFailed, true);
});
test("nothing open, or a name too short to match safely, launches normally", async () => {
  assert.equal(findOpenWindow(windows, "Spotify"), null); assert.equal(findOpenWindow(windows, "no"), null); assert.equal(findOpenWindow([], "Notepad"), null);
  const r = await launchOrReuse({ name: "Spotify", windows, focus: async () => ({ ok: true }), launch: async () => ({ ok: true }) });
  assert.equal(r.mode, "launched"); assert.equal(r.reuseFailed, undefined);
});

// ---- Plan reaches the status panel (model state, then a fake DOM running the real agent-bar.js) ----
test("plan steps flow from the task state to the status snapshot as done, current and pending", () => {
  const ts = createTaskState(), sm = createStatusModel();
  ts.start("notepad task"); ts.set({ state: "working", plan: ["Open Notepad", "Type three lines", "Save to Documents", "Reopen the file", "Compare"], completed: 2 });
  const s = sm.snapshot({ connected: true, frames: { lastFrameAgeMs: 100, deliveredFps: 2 }, task: ts.snapshot() });
  assert.deepEqual(s.plans.steps.map(x => x.status), ["done", "done", "current", "pending", "pending"]);
});
function runBar() {
  const els = {}, callbacks = {};
  const make = () => { const e = { children: [], dataset: {}, hidden: false, textContent: "", value: "", title: "", style: {}, offsetHeight: 100, classList: { toggle() {}, add() {}, remove() {} }, _q: {},
    append(...n) { this.children.push(...n); }, replaceChildren(...n) { this.children = [...n]; }, addEventListener() {}, setAttribute() {}, focus() {}, querySelector(sel) { return this._q[sel] || (this._q[sel] = make()); } }; return e; };
  const document = { getElementById: id => els[id] || (els[id] = make()), createElement: () => make() };
  const agentBar = new Proxy({}, { get: (_t, k) => (String(k).startsWith("on") ? fn => { callbacks[k] = fn; } : () => {}) });
  const sandbox = { document, window: { agentBar }, requestAnimationFrame: fn => fn(), setTimeout, clearTimeout };
  vm.runInNewContext(read("agent-bar.js"), sandbox);
  return { els, callbacks };
}
test("the real bar script renders plan steps with their done, current and pending states", () => {
  const { els, callbacks } = runBar();
  const sm = createStatusModel(), ts = createTaskState();
  ts.start("x"); ts.set({ state: "working", plan: ["One", "Two", "Three"], completed: 1 });
  callbacks.onState({ active: true, message: "" });
  callbacks.onStatus(sm.snapshot({ connected: true, frames: { lastFrameAgeMs: 50, deliveredFps: 2 }, task: ts.snapshot() }));
  const items = els["st-plan"].children;
  assert.deepEqual(items.map(i => i.textContent), ["One", "Two", "Three"]);
  assert.deepEqual(items.map(i => i.dataset.s), ["done", "current", "pending"]);
  assert.equal(els["st-plan"].hidden, false); assert.equal(els["status-panel"].hidden, false);
  assert.match(els["st-plans"].querySelector(".txt").textContent, /1 of 3 steps done/);
});
test("the bar shows an honest message, not a fake plan, when none was declared", () => {
  const { els, callbacks } = runBar();
  const sm = createStatusModel(), ts = createTaskState(); ts.start("x");
  callbacks.onState({ active: true, message: "" });
  callbacks.onStatus(sm.snapshot({ connected: true, frames: { lastFrameAgeMs: 50, deliveredFps: 2 }, task: ts.snapshot() }));
  assert.equal(els["st-plan"].hidden, true); assert.equal(els["st-plan"].children.length, 0);
  assert.equal(els["st-plans"].querySelector(".txt").textContent, "Asking the model for a plan");
});
test("the panel stays hidden when the agent is not active", () => {
  const { els, callbacks } = runBar();
  callbacks.onState({ active: false, message: "" }); callbacks.onStatus(createStatusModel().snapshot({ connected: false }));
  assert.equal(els["status-panel"].hidden, true);
});

// ---- check_ready: blank vs loading vs ready, and fresh samples ----
const W = 64, H = 36;
const grid = (fn, seq, at) => { const luma = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) luma[y * W + x] = fn(x, y); return { ok: true, width: W, height: H, luma, seq, capturedAt: at }; };
const blank = (seq, at) => grid(() => 255, seq, at), board = (seq, at) => grid((x, y) => ((x >> 2) + (y >> 2)) % 2 ? 40 : 220, seq, at);
test("check_ready tells blank, loading and ready apart", () => {
  assert.equal(assess({ grids: [blank(1, 100), blank(2, 350)], title: "Notepad", startedAt: 50 }).state, "blank");
  assert.equal(assess({ grids: [blank(1, 100), blank(2, 350)], title: "about:blank", startedAt: 50 }).state, "loading");
  assert.equal(assess({ grids: [board(1, 100), board(2, 350)], title: "Chess.com - Google Chrome", startedAt: 50 }).state, "ready");
  assert.equal(assess({ grids: [], title: "x" }).state, "unavailable");
});
test("check_ready never counts repeated or older samples as fresh observations", () => {
  const same = board(7, 200);
  const r = assess({ grids: [same, same, same], title: "Game", startedAt: 100 });
  assert.equal(r.freshSamples, 1); assert.equal(r.droppedSamples, 2); assert.equal(r.movementKnown, false); assert.match(r.note, /Only one fresh sample/);
  const old = assess({ grids: [board(1, 50), board(2, 60), board(3, 300)], title: "Game", startedAt: 100 });
  assert.equal(old.freshSamples, 1); assert.equal(old.droppedSamples, 2);
  const good = assess({ grids: [board(1, 100), board(2, 350), board(3, 600)], title: "Game", startedAt: 90 });
  assert.equal(good.freshSamples, 3); assert.equal(good.movementKnown, true); assert.equal(good.spanMs, 500);
  assert.deepEqual(freshOnly([board(5, 300), board(4, 400), board(6, 200)], 0).map(g => g.seq), [5, 4]); // older-than-previous capture time is dropped
});
test("the agent:ready handler asks for new captures each time and passes startedAt", () => {
  const main = read("main.js");
  const body = main.slice(main.indexOf('ipcMain.handle("agent:ready"'), main.indexOf('ipcMain.handle("agent:learned:load"'));
  assert.match(body, /startedAt = Date\.now\(\)/); assert.match(body, /await screenService\.sampleGrid\(\)/); assert.match(body, /setTimeout\(resolve, 250\)/); assert.match(body, /startedAt \}\)/);
  const cap = read("screen-capture.js");
  assert.match(cap, /frameSeq \+= 1;\s*return \{ ok: true, seq: frameSeq, capturedAt: now\(\)/); // every sample is a new capture with a new sequence
});

// ---- Model request states ----
function clock() { let t = 1000; return { now: () => t, tick: ms => { t += ms; } }; }
test("model wait distinguishes active, slow, timed-out and idle", () => {
  const c = clock(), mw = createModelWait({ now: c.now, slowMs: 8000, timeoutMs: 45000 });
  assert.equal(mw.state({ taskOpen: false }).state, "idle");
  assert.equal(mw.state({ taskOpen: true }).state, "idle"); assert.equal(mw.state({ taskOpen: true }).taskOpen, true);
  mw.requested("tool-result"); c.tick(2000);
  let s = mw.state({ taskOpen: true }); assert.equal(s.state, "active"); assert.equal(s.waitedMs, 2000); assert.equal(s.kind, "tool-result");
  c.tick(7000); assert.equal(mw.state().state, "slow");
  c.tick(40000); assert.equal(mw.state().state, "timed-out"); mw.state(); mw.state(); assert.equal(mw.counts().timeouts, 1);
  mw.responded(); s = mw.state({ taskOpen: true }); assert.equal(s.state, "idle"); assert.equal(s.waitedMs, 0);
});
test("a second request does not restart the clock of one already waiting; a response clears it", () => {
  const c = clock(), mw = createModelWait({ now: c.now });
  mw.requested("text"); c.tick(5000); mw.requested("tool-result"); c.tick(4000);
  assert.equal(mw.state().state, "slow"); assert.equal(mw.state().waitedMs, 9000);
  mw.responded(); mw.requested("text"); assert.equal(mw.state().waitedMs, 0);
});
test("the status panel words each model state differently and never invents a pending request", () => {
  const sm = createStatusModel(), base = { connected: true, frames: { lastFrameAgeMs: 100, deliveredFps: 2 }, task: { state: "working", objective: "x" } };
  const doing = model => sm.snapshot({ ...base, model });
  assert.match(doing({ state: "active", waitedMs: 3000 }).doing.text, /^Waiting for the model \(3s\)/);
  assert.match(doing({ state: "slow", waitedMs: 12000 }).doing.text, /slow: 12s/);
  const t = doing({ state: "timed-out", waitedMs: 50000 }); assert.equal(t.doing.state, "failed"); assert.match(t.error, /did not reply within 50s/);
  assert.match(doing({ state: "idle", waitedMs: 0 }).doing.text, /no request is pending but the task is still open/);
  assert.equal(sm.snapshot({ connected: true, task: { state: "idle" }, model: { state: "idle" } }).doing.text, "Ready for a task");
});
test("renderer reports requests and responses, and main feeds them into the model wait", () => {
  const live = read("..", "frontend", "live-agent.js"), main = read("main.js"), pre = read("app-preload.js");
  assert.match(live, /report\(\{type:"model-request",kind:"tool-result"\}\)/); assert.match(live, /report\(\{type:"model-response"\}\)/);
  assert.match(live, /kind:"text"/);
  assert.match(main, /payload\.type === "model-request"\) modelWait\.requested/); assert.match(main, /modelWait\.responded\(\)/); assert.match(main, /model: modelWait\.state\(/);
  assert.match(pre, /"model-request", "model-response"/);
});

// ---- A new observation after an action (chess-style verification) ----
function loadObserveAfter() {
  const src = read("..", "frontend", "live-agent.js"), a = src.indexOf("async function observeAfter"), b = src.indexOf("// end observeAfter");
  return vm.runInNewContext("(" + src.slice(a, b).replace("async function observeAfter", "async function") + ")");
}
test("after an action the model is only given an observation captured after that action", async () => {
  const observeAfter = loadObserveAfter(), wait = async () => {};
  // An old frame (before the action) is not enough: it keeps capturing until one is newer.
  const s1 = { lastFrameCapturedAt: 100, grabbing: false }; let calls = 0;
  const nudge = async () => { calls++; if (calls === 2) s1.lastFrameCapturedAt = 600; };
  assert.equal(await observeAfter(s1, nudge, wait, 500), true); assert.equal(calls, 2);
  // A capture already in progress (possibly begun before the action) is waited for, not trusted.
  const s2 = { lastFrameCapturedAt: 100, grabbing: true }; let waits = 0;
  assert.equal(await observeAfter(s2, async () => {}, async () => { waits++; if (waits === 2) { s2.grabbing = false; s2.lastFrameCapturedAt = 700; } }, 500), true);
  // Already fresh: no extra capture.
  const s3 = { lastFrameCapturedAt: 900, grabbing: false }; let extra = 0;
  assert.equal(await observeAfter(s3, async () => { extra++; }, wait, 500), true); assert.equal(extra, 0);
  // Cannot capture: it says so instead of pretending.
  const s4 = { lastFrameCapturedAt: 100, grabbing: false };
  assert.equal(await observeAfter(s4, async () => {}, wait, 500), false);
});
test("a tool result carries whether a fresh frame followed it, with a warning when not", () => {
  const live = read("..", "frontend", "live-agent.js");
  assert.match(live, /result\.observation=\{freshFrameAfterAction:fresh\}/); assert.match(live, /No new picture could be captured after this action/);
  assert.match(live, /session\.lastFrameCapturedAt=Number\(frame\.capturedAt\)/);
});
test("move verification samples the screen again after the action and compares it with the picture before it", () => {
  const main = read("main.js");
  const body = main.slice(main.indexOf("async function handleAgentInput"), main.indexOf('ipcMain.handle("agent:input"'));
  assert.match(body, /beforeGrid/); assert.match(body, /afterGrid = await screenService\.sampleGrid\(\)/); assert.match(body, /compareGrids\(beforeGrid, afterGrid/);
  assert.ok(body.indexOf("beforeGrid") < body.indexOf("afterGrid = await screenService.sampleGrid()"));
});

// ---- Frame pipeline recovery ----
function loadFn(startMarker, endMarker, wrap) {
  const src = read("..", "frontend", "live-agent.js"), a = src.indexOf(startMarker), b = src.indexOf(endMarker);
  assert.ok(a >= 0 && b > a, "marker " + startMarker);
  return vm.runInNewContext("(" + wrap(src.slice(a, b)) + ")", { setTimeout, clearTimeout, Promise, Error });
}
test("a capture that never finishes times out instead of blocking every later frame", async () => {
  const withTimeout = loadFn("function withTimeout", "// One failed capture", t => t.replace("function withTimeout", "function"));
  await assert.rejects(withTimeout(new Promise(() => {}), 30, "Screen capture"), /Screen capture timed out after 30 ms/);
  assert.equal(await withTimeout(Promise.resolve(7), 1000, "x"), 7);
});
test("capture failures are counted, trigger restarts at 3 and 6, and are fatal only at 10", async () => {
  const handle = loadFn("async function handleCaptureFailure", "function captureSucceeded", t => t.replace("async function handleCaptureFailure", "async function"));
  const session = {}, reports = []; let restarts = 0;
  const run = () => handle(session, "gone", async () => { restarts++; }, e => reports.push(e.type));
  const outcomes = []; for (let i = 0; i < 10; i++) outcomes.push(await run());
  assert.equal(restarts, 2); assert.deepEqual(outcomes.map(o => o.fatal), [false, false, false, false, false, false, false, false, false, true]);
  assert.equal(session.lastCaptureError, "gone"); assert.equal(reports.length, 10);
  const ok = loadFn("function captureSucceeded", "// end handleCaptureFailure", t => t.replace("function captureSucceeded", "function"));
  ok(session); assert.equal(session.captureFailures, 0); assert.equal(session.lastCaptureError, "");
  const thrown = await handle({}, "x", async () => { throw new Error("restart failed"); }, () => { throw new Error("report failed"); });
  assert.equal(thrown.fatal, false); // failures inside recovery never escape
});
test("the capture loop no longer ends the session on one failed frame, and look_now no longer claims frames it did not send", () => {
  const live = read("..", "frontend", "live-agent.js");
  assert.doesNotMatch(live, /if\(frame&&frame\.error==="too-fast"\)continue;throw new Error\("Live screen capture stopped/);
  assert.match(live, /handleCaptureFailure\(session,/); assert.match(live, /withTimeout\(drawFrame\(win,canvas,frame\.dataUrl\),4000/);
  assert.match(live, /error:"no-new-frame"/); assert.doesNotMatch(live, /await nudge\(\);await wait\(320\);await nudge\(\);return\{ok:true/);
  assert.match(live, /error:"tool-exception"/); // a rejected tool call still produces a result, so the post-action frame and the model reply still happen
});
