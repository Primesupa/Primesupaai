"use strict";
// Silent communication: the real main.js handlers (Electron stubbed), the overlay controller with a fake window, the note renderer in a fake DOM,
// and static scans that no sound path exists. All simulated: nothing here ran on Windows.
const test = require("node:test"), assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs"), vm = require("node:vm"), Module = require("node:module");
const read = (...p) => fs.readFileSync(path.join(__dirname, ...p), "utf8");

function stub() {
  const target = function () {};
  return new Proxy(target, { get: (_t, key) => (key === "then" ? undefined : key === Symbol.toPrimitive ? () => "" : key === "length" ? 0 : stub()), apply: () => stub(), construct: () => stub() });
}
function loadMain() {
  const handlers = {}, listeners = {};
  const ipcMain = { handle: (n, fn) => { handlers[n] = fn; }, on: (n, fn) => { listeners[n] = fn; }, removeHandler() {} };
  const app = new Proxy({ requestSingleInstanceLock: () => false, quit() {}, getVersion: () => "0.0.0", isPackaged: false, getPath: () => require("node:os").tmpdir(), on() {}, whenReady: () => new Promise(() => {}), setAppUserModelId() {}, commandLine: { appendSwitch() {} } }, { get: (t, k) => (k in t ? t[k] : stub()) });
  const electron = new Proxy({ app, ipcMain, desktopCapturer: { getSources: async () => [] } }, { get: (t, k) => (k in t ? t[k] : stub()) });
  const original = Module._load;
  Module._load = function (request) { if (request === "electron") return electron; if (request === "electron-updater") return { autoUpdater: stub() }; return original.apply(this, arguments); };
  const file = path.join(__dirname, "main.js"), mod = new Module(file, null);
  mod.filename = file; mod.paths = Module._nodeModulePaths(__dirname);
  try { mod._compile(read("main.js") + "\n;globalThis.__mainHook = code => eval(code);", file); } finally { Module._load = original; }
  return { handlers, listeners, hook: globalThis.__mainHook };
}
const m = loadMain();
test.after(() => { m.hook("stopStatusTimer(); if (typeof watchTimer !== \"undefined\" && watchTimer) clearInterval(watchTimer);"); });
let seq = 0;
globalThis.__f = {
  inputService: { run: async () => ({ ok: true }), cancel() {}, stop() {} },
  screenService: { sampleGrid: async () => ({ ok: true, seq: ++seq, capturedAt: Date.now(), width: 8, height: 4, luma: new Uint8Array(32).fill(10 + seq) }), snapshotLive: async () => ({ ok: false, error: "too-fast" }), status: () => ({}), snapshot: async () => ({ ok: false }), stop() {} },
  agentSettings: { get: () => ({ pointerMode: "shared", mouseSpeed: "default", memory: false }) },
  agentPermissions: { status: () => ({ permissions: { screenRecording: { ready: true }, accessibility: { ready: true }, controlMode: { ready: true } } }) },
  agentLauncher: { list: async () => [], launch: async () => ({ ok: true }) }
};
m.hook(`agentSettings = globalThis.__f.agentSettings; agentPermissions = globalThis.__f.agentPermissions; configureScreenShare();
  inputService = globalThis.__f.inputService; screenService = globalThis.__f.screenService; agentLauncher = globalThis.__f.agentLauncher; agentActive = true; agentMode = "control"; agentLiveConnected = true;`);
const origin = m.hook("APP_ORIGIN"), frame = { url: origin + "/desktop-agent" }, event = { senderFrame: frame, sender: { mainFrame: frame } };
const snap = () => JSON.parse(m.hook("JSON.stringify(commHub.snapshot())"));

test("20 ordinary automation actions produce no note at all", async () => {
  const before = snap().counts.shown;
  for (let i = 0; i < 20; i++) {
    const kind = ["keys", "type", "click"][i % 3];
    const input = kind === "keys" ? { kind, keys: "ctrl+s" } : kind === "type" ? { kind, text: "hello" } : { kind, x: 0.4, y: 0.4 };
    const r = await m.handlers["agent:input"](event, input);
    assert.notEqual(r.error, "internal-error", JSON.stringify(r));
  }
  const after = snap();
  assert.equal(after.counts.shown, before); assert.equal(after.current, null);
});

test("a recoverable error from the model is one concise note, and repeating it does not stack", async () => {
  const a = await m.handlers["agent:notify"](event, { kind: "error", text: "That move failed. I'm checking another approach." });
  const b = await m.handlers["agent:notify"](event, { kind: "error", text: "That move failed. I'm checking another approach." });
  assert.equal(a.ok, true); assert.match(b.note, /already/);
  const s = snap(); assert.equal(s.current.category, "error"); assert.equal(s.current.persistent, false); assert.equal(s.queued, 0);
  m.hook("commHub.clear()");
});

test("the model cannot send a completion or a blocked note through notify_user, nor an unknown kind", async () => {
  for (const kind of ["completion", "blocked", "permission", "commentary", "x"]) assert.equal((await m.handlers["agent:notify"](event, { kind, text: "Hi" })).error, "kind-not-allowed", kind);
  assert.equal(snap().current, null);
});

test("notify_user from anything but the app window is refused", async () => {
  const other = { senderFrame: { url: "https://evil.example/" }, sender: { mainFrame: {} } };
  assert.equal((await m.handlers["agent:notify"](other, { kind: "error", text: "x" })).error, "denied");
});

test("a question from the model is important and stays until answered", async () => {
  await m.handlers["agent:notify"](event, { kind: "question", text: "Which account should I use?" });
  const s = snap(); assert.equal(s.current.persistent, true); assert.equal(s.current.ack, true);
  m.hook("commHub.clear()");
});

test("a permission request persists, and answering it (or stopping the task) removes the note and settles the promise", async () => {
  m.hook(`globalThis.__p = new Promise(r => { pendingControlConfirmations.set("c1", { resolve: r, timer: setTimeout(() => {}, 1e6) }); }); notify({ text: "Allow Supacactus to click Send?", category: "permission", key: "perm:c1", actions: [{ id: "deny", label: "Not now" }, { id: "allow", label: "Allow once", primary: true }] });`);
  await new Promise(r => setTimeout(r, 60));
  assert.equal(snap().current.category, "permission"); assert.equal(snap().current.persistent, true);
  m.hook(`settleConfirmation("c1", true)`);
  assert.equal(await m.hook("globalThis.__p"), true); assert.equal(snap().current, null);
  m.hook(`globalThis.__p = new Promise(r => { pendingControlConfirmations.set("c2", { resolve: r, timer: setTimeout(() => {}, 1e6) }); }); notify({ text: "Allow?", category: "permission", key: "perm:c2" }); cancelPendingControlConfirmations();`);
  assert.equal(await m.hook("globalThis.__p"), false); assert.equal(snap().current, null, "stopping the task also removes the request");
});

test("task_status done is refused until the result is verified, and only then shows a completion note", async () => {
  const done = note => m.handlers["agent:task"](event, { state: "done", note });
  m.hook(`statusModel.reset(); taskStartedAt = Date.now() - 5000; lastLookAt = 0; commHub.clear();`);
  const sent = m.hook(`(() => { const id = statusModel.actionStarted("keys", ""); statusModel.actionFinished(id, { ok: true }); return id; })()`);
  let r = await done("Saved and checked.");
  assert.match(r.note, /Not marked done yet/); assert.notEqual(r.state, "done"); assert.equal(snap().current, null, "no completion note before verification");
  await m.listeners["agent:telemetry:report"](event, { type: "look" });
  r = await done("Saved and checked.");
  assert.equal(r.state, "done"); assert.equal(snap().current.category, "completion"); assert.equal(snap().current.text, "Saved and checked.");
  m.hook(`commHub.clear(); taskState.set({ state: "working" }); const id = statusModel.actionStarted("click", ""); statusModel.actionFinished(id, { ok: false, error: "window-not-found" });`);
  r = await done("All good."); assert.match(r.note, /last action failed/); assert.equal(snap().current, null);
  m.hook(`statusModel.reset(); commHub.clear()`);
});

test("a verified action alone is enough, and a running action blocks completion", async () => {
  m.hook(`statusModel.reset(); lastLookAt = 0; taskStartedAt = Date.now() - 1000; commHub.clear(); const id = statusModel.actionStarted("click", "");`);
  assert.match((await m.handlers["agent:task"](event, { state: "done" })).note, /still running/);
  m.hook(`statusModel.actionFinished(1, { ok: true, verification: { status: "verified" } }); statusModel.reset(); const id2 = statusModel.actionStarted("click", ""); statusModel.actionFinished(id2, { ok: true, verification: { status: "verified" } });`);
  assert.equal((await m.handlers["agent:task"](event, { state: "done", note: "Opened." })).state, "done");
  m.hook(`statusModel.reset(); commHub.clear()`);
});

test("task_status blocked tells the person and persists", async () => {
  await m.handlers["agent:task"](event, { state: "blocked", note: "The site needs you to sign in." });
  const s = snap(); assert.equal(s.current.category, "blocked"); assert.equal(s.current.persistent, true);
  m.hook("commHub.clear()");
});

test("nothing in main.js sends the model's words or phase text to the capsule", () => {
  const main = read("main.js");
  assert.doesNotMatch(main, /barSend\("agent:live:message"/); assert.doesNotMatch(main, /barSend\("agent:phase"/); assert.doesNotMatch(main, /barSend\("agent:control:confirmation"/);
  assert.doesNotMatch(main, /agent:state", \{[^}]*message:/);
});

// ---- overlay controller with a fake window ----
function fakeWorld() {
  const windows = [], sent = [];
  class FakeWin {
    constructor(opts) { this.opts = opts; this.destroyed = false; this.visible = false; this.bounds = { x: 0, y: 0, width: opts.width, height: opts.height }; this.ignore = null; this.protect = null; this.handlers = {}; windows.push(this);
      this.webContents = { send: (c, p) => sent.push({ c, p }), isLoading: () => false }; }
    setAlwaysOnTop() {} setIgnoreMouseEvents(v, o) { this.ignore = { v, o }; } setContentProtection(v) { this.protect = v; }
    on(n, f) { this.handlers[n] = f; } loadFile() { return Promise.resolve(); } isDestroyed() { return this.destroyed; } isVisible() { return this.visible; }
    getBounds() { return { ...this.bounds }; } setBounds(b) { this.bounds = { ...b }; } showInactive() { this.visible = true; this.focused = false; } show() { throw new Error("must not take focus"); } focus() { throw new Error("must not take focus"); }
    hide() { this.visible = false; } destroy() { this.destroyed = true; if (this.handlers.closed) this.handlers.closed(); }
  }
  const ipc = {}; const ipcMain = { on: (n, f) => { ipc[n] = f; } };
  let bar = { x: 918, y: 8, width: 84, height: 84 };
  const screen = { getDisplayMatching: b => ({ workArea: b.x < 0 ? { x: -1280, y: 0, width: 1280, height: 984 } : { x: 0, y: 0, width: 1920, height: 1040 } }) };
  return { windows, sent, ipc, ipcMain, screen, FakeWin, setBar: b => { bar = b; }, getAnchor: () => bar };
}
function makeOverlay(w, extra = {}) {
  const { createNoteOverlay } = require("./note-overlay");
  const o = createNoteOverlay({ BrowserWindow: w.FakeWin, screen: w.screen, preloadPath: "p", htmlPath: "h", getAnchor: w.getAnchor, ...extra });
  o.bind(w.ipcMain); return o;
}
const note = (id, text, extra = {}) => ({ id, text, category: "error", priority: "normal", persistent: false, ack: false, actions: [], rev: 0, ...extra });
const own = w => ({ sender: w.windows[w.windows.length - 1].webContents });

test("one reused transparent frameless non-focusable window, created lazily, hidden from capture, clicks pass through", () => {
  const w = fakeWorld(), o = makeOverlay(w);
  assert.equal(w.windows.length, 0, "nothing is created until there is something to say");
  o.show(note(1, "One."));
  const win = w.windows[0];
  assert.equal(win.opts.transparent, true); assert.equal(win.opts.frame, false); assert.equal(win.opts.focusable, false); assert.equal(win.opts.skipTaskbar, true); assert.equal(win.opts.alwaysOnTop, true);
  assert.deepEqual(win.ignore, { v: true, o: { forward: true } }); assert.equal(win.protect, true);
  w.ipc["note:ready"](own(w));
  o.show(note(2, "Two."));
  for (let i = 3; i < 25; i++) o.show(note(i, "More " + i));
  assert.equal(w.windows.length, 1, "twenty-five notes, still one window"); assert.equal(o.state().created, 1);
  assert.ok(win.visible); assert.equal(win.focused, false);
});

test("the window only takes the mouse over its own buttons, and gives it back", () => {
  const w = fakeWorld(), o = makeOverlay(w); o.show(note(1, "Hi")); w.ipc["note:ready"](own(w));
  const win = w.windows[0];
  w.ipc["note:interactive"](own(w), true); assert.equal(win.ignore.v, false);
  w.ipc["note:interactive"](own(w), false); assert.equal(win.ignore.v, true);
  w.ipc["note:interactive"]({ sender: {} }, true); assert.equal(win.ignore.v, true, "events from anywhere else are ignored");
});

test("dismiss and action requests are only accepted from the note window", () => {
  const got = []; const w = fakeWorld(), o = makeOverlay(w, { onDismiss: id => got.push(["d", id]), onAction: (id, a) => got.push(["a", id, a]) }); o.show(note(7, "Hi")); w.ipc["note:ready"](own(w));
  w.ipc["note:dismiss"]({ sender: {} }, { id: 7 }); w.ipc["note:act"]({ sender: {} }, { id: 7, action: "allow" });
  assert.deepEqual(got, []);
  w.ipc["note:dismiss"](own(w), { id: 7 }); w.ipc["note:act"](own(w), { id: 7, action: "allow" });
  assert.deepEqual(got, [["d", 7], ["a", 7, "allow"]]);
});

test("the note follows the capsule, flips above near the bottom, and moves to the other monitor", () => {
  const w = fakeWorld(), o = makeOverlay(w); o.show(note(1, "Hi")); w.ipc["note:ready"](own(w));
  const win = w.windows[0];
  assert.equal(win.bounds.y, 96); const x0 = win.bounds.x;
  w.setBar({ x: 300, y: 500, width: 84, height: 84 }); o.reposition(); assert.notEqual(win.bounds.x, x0); assert.equal(win.bounds.y, 588);
  w.setBar({ x: 1700, y: 960, width: 84, height: 84 }); o.reposition();
  assert.ok(win.bounds.y + win.bounds.height <= 960, "above the capsule"); assert.ok(w.sent.some(s => s.c === "note:place" && s.p.placement === "above"));
  w.setBar({ x: -1000, y: 20, width: 84, height: 84 }); o.reposition(); assert.ok(win.bounds.x >= -1280 && win.bounds.x + win.bounds.width <= 0);
  assert.equal(w.windows.length, 1);
});

test("the theme is pushed straight away while a note is visible, and the note window can be recreated without duplicates", () => {
  const w = fakeWorld(), o = makeOverlay(w); o.show(note(1, "Hi")); w.ipc["note:ready"](own(w));
  w.sent.length = 0; o.setTheme("light"); assert.deepEqual(w.sent, [{ c: "note:theme", p: "light" }]);
  w.windows[0].destroy();
  o.show(note(2, "After the window was closed")); assert.equal(w.windows.length, 2); assert.equal(w.windows.filter(x => !x.destroyed).length, 1);
  w.ipc["note:ready"](own(w)); assert.ok(w.sent.some(s => s.c === "note:show" && s.p.note.id === 2));
});

test("hide collapses in the renderer first, then hides the window without destroying it", () => {
  const w = fakeWorld(), o = makeOverlay(w); o.show(note(1, "Hi")); w.ipc["note:ready"](own(w)); const win = w.windows[0];
  w.sent.length = 0; o.hide(); assert.deepEqual(w.sent, [{ c: "note:hide", p: undefined }]); assert.ok(win.visible, "still visible while it collapses");
  w.ipc["note:hidden"](own(w)); assert.equal(win.visible, false); assert.equal(win.destroyed, false);
  o.show(note(2, "Again")); assert.equal(w.windows.length, 1); assert.ok(win.visible);
});

// ---- the renderer in a fake DOM ----
function runNote({ reduced = false } = {}) {
  class El {
    constructor(tag = "div") { this.tag = tag; this.dataset = {}; this.style = { setProperty: (k, v) => { this.style[k] = v; } }; this.children = []; this.hidden = false; this.className = ""; this.listeners = {}; this.textContent = ""; this.offsetWidth = 240; this.offsetHeight = 40; this.type = ""; }
    replaceChildren(...c) { this.children = c; } append(...c) { this.children.push(...c); }
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); } closest(sel) { return sel === ".hit" && /\bhit\b/.test(this.className) ? this : sel === ".body" && this.isBody ? this : null; }
  }
  const els = {}; const get = id => (els[id] = els[id] || new El());
  const timers = []; let now = 0, rafs = []; const docL = {};
  const calls = { interactive: [], dismissed: [], hidden: 0, ready: 0, acts: [] }; const cb = {};
  get("note").hidden = true; get("actions").hidden = true; get("body").isBody = true;
  const ctx = {
    Element: El, console, Math, document: { getElementById: get, documentElement: { dataset: {} }, createElement: t => new El(t), addEventListener: (t, f) => { (docL[t] = docL[t] || []).push(f); } },
    performance: { now: () => now },
    window: { matchMedia: () => ({ matches: reduced }), agentNote: { onShow: f => { cb.show = f; }, onHide: f => { cb.hide = f; }, onPlace: f => { cb.place = f; }, onTheme: f => { cb.theme = f; }, dismiss: id => calls.dismissed.push(id), act: (id, a) => calls.acts.push([id, a]), interactive: v => calls.interactive.push(v), hidden: () => { calls.hidden++; }, ready: () => { calls.ready++; } } },
    setTimeout: (f, ms) => { const t = { f, at: now + ms }; timers.push(t); return t; }, clearTimeout: t => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); },
    requestAnimationFrame: f => { rafs.push(f); return rafs.length; }, cancelAnimationFrame: () => { rafs = []; }
  };
  vm.runInNewContext(read("agent-note.js"), ctx);
  const dotAt = () => get("dot").style.transform;
  const advance = ms => { const end = now + ms; while (now < end) { now = Math.min(end, now + 16); const run = rafs; rafs = []; run.forEach(f => f(now)); for (const t of timers.slice()) if (t.at <= now) { timers.splice(timers.indexOf(t), 1); t.f(); } } };
  return { els, get, cb, calls, advance, docL, El, dotAt, ctxDoc: ctx.document, loopRunning: () => rafs.length > 0 };
}
test("renderer: only text; the words are typed in progressively while the dot travels the edge, then it settles and the loop stops", () => {
  const r = runNote(); assert.equal(r.calls.ready, 1);
  const text = "The document is saved and all three lines match.";
  r.cb.show({ note: note(1, text), placement: "below", tailX: 180 });
  assert.equal(r.get("note").hidden, false);
  r.advance(200); const partial = r.get("shown").textContent; assert.ok(partial.length > 0 && partial.length < text.length, "typing: " + partial);
  assert.equal(partial + r.get("rest").textContent, text, "the whole text is laid out from the start, so the bubble never changes size");
  const d1 = r.dotAt(); r.advance(150); const d2 = r.dotAt(); assert.notEqual(d1, d2, "the dot moves while writing");
  assert.ok(r.loopRunning());
  r.advance(6000); assert.equal(r.get("shown").textContent, text); assert.equal(r.get("rest").textContent, "");
  const resting = r.dotAt(); r.advance(500); assert.equal(r.dotAt(), resting, "stationary once finished"); assert.equal(r.loopRunning(), false, "no animation loop is left running");
  assert.match(resting, /translate\(0\.0px,/, "it rests on the left edge");
});
test("renderer: there is nothing but text in the page (no icons, labels, headers, timestamps, close button)", () => {
  const html = read("agent-note.html");
  assert.doesNotMatch(html, /<svg|<img|<h\d|<button|<time|<header|<footer/);
  assert.equal((html.match(/<p /g) || []).length, 1); assert.equal((html.match(/<i /g) || []).length, 1, "one dot");
});
test("renderer: changed words are written again in the same bubble, the dot carries on from where it is", () => {
  const r = runNote(); r.cb.show({ note: note(1, "First."), placement: "below", tailX: 100 }); r.advance(3000);
  r.cb.show({ note: note(1, "Second words.", { rev: 1 }), placement: "below", tailX: 100 }); r.advance(100);
  assert.equal(r.get("note").hidden, false); assert.equal(r.get("note").dataset.phase, "in", "same bubble, no restart of the pop-in or a second bubble");
  r.advance(3000); assert.equal(r.get("shown").textContent, "Second words.");
});
test("renderer: dismissal fades, then reports hidden once", () => {
  const r = runNote(); r.cb.show({ note: note(1, "Bye."), placement: "above", tailX: 100 }); r.advance(2000);
  r.cb.hide(); assert.equal(r.get("note").dataset.phase, "out"); assert.equal(r.calls.hidden, 0);
  r.advance(400); assert.equal(r.get("note").hidden, true); assert.equal(r.calls.hidden, 1);
});
test("renderer: a permission note has plain text answers and no click-to-dismiss; an information note is dismissed by clicking it", () => {
  const r = runNote(); r.cb.show({ note: note(9, "Allow it?", { category: "permission", priority: "high", persistent: true, ack: true, actions: [{ id: "deny", label: "Not now" }, { id: "allow", label: "Allow once", primary: true }] }), placement: "below", tailX: 100 });
  r.advance(2000);
  assert.equal(r.get("actions").hidden, false); assert.equal(r.get("actions").children.length, 2);
  r.get("actions").children[1].listeners.click[0]({ stopPropagation() {} }); assert.deepEqual(r.calls.acts, [[9, "allow"]]);
  r.get("body").listeners.click[0](); assert.deepEqual(r.calls.dismissed, [], "answering is the only way out of a permission request");
  const r2 = runNote(); r2.cb.show({ note: note(2, "FYI."), placement: "below", tailX: 100 }); r2.get("body").listeners.click[0](); assert.deepEqual(r2.calls.dismissed, [2]);
});
test("renderer: clicks pass through everywhere except over the bubble", () => {
  const r = runNote(); r.cb.show({ note: note(2, "FYI."), placement: "left", tailX: 100 });
  r.docL.pointerover[0]({ target: new r.El() }); assert.deepEqual(r.calls.interactive, []);
  r.docL.pointerover[0]({ target: r.get("body") }); assert.deepEqual(r.calls.interactive, [true]);
  r.docL.pointerover[0]({ target: new r.El() }); assert.deepEqual(r.calls.interactive, [true, false]);
});
test("renderer: reduced motion shows the whole text at once with the dot already at rest and no loop", () => {
  const r = runNote({ reduced: true }); r.cb.show({ note: note(1, "Quiet."), placement: "below", tailX: 100 });
  assert.equal(r.get("shown").textContent, "Quiet."); assert.equal(r.loopRunning(), false); assert.match(r.dotAt(), /translate\(0\.0px,/);
});
test("renderer: the theme is applied to the page the moment it changes", () => {
  const r = runNote(); r.cb.theme("light"); assert.equal(r.ctxDoc.documentElement.dataset.appTheme, "light"); r.cb.theme("dark"); assert.equal(r.ctxDoc.documentElement.dataset.appTheme, "dark");
});

// ---- no sound anywhere, theme contrast, reduced motion ----
test("no text-to-speech or sound API exists in any Supacactus file, and model audio is muted at three layers", () => {
  const files = [...fs.readdirSync(__dirname).filter(f => /\.(js|mjs)$/.test(f) && !/\.test\./.test(f)).map(f => path.join(__dirname, f)), ...["live-agent.js", "live-agent-entry.mjs", "agent-host.js", "desktop-screen.js"].map(f => path.join(__dirname, "..", "frontend", f))];
  for (const f of files) { const t = fs.readFileSync(f, "utf8"); assert.doesNotMatch(t, /speechSynthesis|SpeechSynthesisUtterance|new Audio\(|\.speak\(/, f); }
  assert.match(read("main.js"), /setAudioMuted\(true\)/);
  const live = read("..", "frontend", "live-agent.js"); assert.match(live, /audio\.muted=true/); assert.match(live, /audio\.autoplay=false/); assert.doesNotMatch(live, /audio\.autoplay=true/);
  const entry = read("..", "frontend", "live-agent-entry.mjs"); assert.match(entry, /silenceRemoteAudio/); assert.match(entry, /track\.enabled=false/);
});
test("the microphone input path is untouched", () => {
  const live = read("..", "frontend", "live-agent.js");
  assert.match(live, /getUserMedia\(\{audio:\{echoCancellation:true/); assert.match(read("..", "frontend", "live-agent-entry.mjs"), /setMicEnabled/);
  assert.doesNotMatch(read("main.js"), /setAudioMuted\(true\)[^;]*mic/i);
});
function luminance(hex) { const c = hex.replace("#", "").match(/../g).map(h => parseInt(h, 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
test("both themes set the bubble colour and its text colour together, with strong contrast; dark app theme gets the light bubble", () => {
  const css = read("agent-note.css");
  const block = sel => { const m = new RegExp(sel.replace(/[[\]]/g, "\\$&") + "\\{([^}]*)\\}").exec(css); assert.ok(m, sel); return Object.fromEntries([...m[1].matchAll(/--([\w-]+):([^;]+)/g)].map(x => [x[1], x[2].trim()])); };
  const dark = block(":root[data-app-theme=dark]"), light = block(":root[data-app-theme=light]");
  for (const t of [dark, light]) { assert.ok(t.bubble && t.ink && t["ink-soft"] && t.dot); assert.ok(contrast(t.bubble, t.ink) >= 12, "text on bubble"); assert.ok(contrast(t.bubble, t["ink-soft"]) >= 4.5); assert.ok(contrast(t.bubble, t.dot) >= 12, "the dot reads on the bubble"); }
  assert.ok(luminance(dark.bubble) > 0.8, "dark app theme: light bubble"); assert.ok(luminance(light.bubble) < 0.05, "light app theme: dark bubble");
  const outside = css.replace(/:root[^{]*\{[^}]*\}/g, "");
  assert.doesNotMatch(outside, /(^|[;{\s])(color|background)\s*:\s*#/m, "no colour is hard-coded outside the theme blocks");
  assert.match(css, /prefers-reduced-motion:reduce/);
});
test("the overlay files are packaged and the capsule has no per-action text", () => {
  const pkg = JSON.parse(read("package.json")).build.files.join("\n");
  for (const f of ["agent-note.html", "agent-note.css", "agent-note.js", "agent-note-preload.js", "comm-events.js", "note-geometry.js", "note-overlay.js"]) assert.match(pkg, new RegExp(f.replace(".", "\\.")), f);
  assert.match(read("agent-note.html"), /Content-Security-Policy/);
});

test("a conversational answer from the model is accepted, and the model is told how to tell conversation from action", async () => {
  const r = await m.handlers["agent:notify"](event, { kind: "answer", text: "The attack is usually set in the instrument's envelope panel." });
  assert.equal(r.ok, true); assert.equal(snap().current.category, "answer");
  m.hook("commHub.clear()");
  const java = fs.readFileSync(path.join(__dirname, "..", "backend", "src", "main", "java", "studio", "uml", "GeminiClient.java"), "utf8");
  assert.match(java, /CONVERSATION OR ACTION\?/); assert.match(java, /never from keywords/); assert.match(java, /open Chrome and tell me what you/);
});
test("the capsule's X stops a running task and hides the capsule", () => {
  const main = read("main.js"); const i = main.indexOf('ipcMain.on("agent:hide"');
  assert.match(main.slice(i, i + 500), /resetAgentSession\(""\)/);
});
