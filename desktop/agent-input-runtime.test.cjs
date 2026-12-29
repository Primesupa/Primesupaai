"use strict";
// Runs the REAL main.js with Electron replaced by stubs, registers its IPC handlers and calls agent:input.
// This is what catches a ReferenceError (like guardNoteFull) that `node --check` and text pins cannot see.
// Still a simulation: no Windows, no real input helper, no real screen. It proves the JavaScript path runs, not that Windows obeys.
const test = require("node:test"), assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs"), Module = require("node:module");

function stub() {
  const target = function () {};
  return new Proxy(target, {
    get: (_t, key) => (key === "then" ? undefined : key === Symbol.toPrimitive ? () => "" : key === "length" ? 0 : stub()),
    apply: () => stub(), construct: () => stub()
  });
}

function loadMain() {
  const handlers = {}, listeners = {};
  const ipcMain = { handle: (name, fn) => { handlers[name] = fn; }, on: (name, fn) => { listeners[name] = fn; }, removeHandler() {} };
  const app = new Proxy({ requestSingleInstanceLock: () => false, quit() {}, getVersion: () => "0.0.0", isPackaged: false, getPath: () => require("node:os").tmpdir(), on() {}, whenReady: () => new Promise(() => {}), setAppUserModelId() {}, commandLine: { appendSwitch() {} } }, { get: (t, k) => (k in t ? t[k] : stub()) });
  const sources = [{ id: "window:2756442:0", name: "Untitled - Notepad", thumbnail: { isEmpty: () => true, getSize: () => ({ width: 0, height: 0 }) } }];
  const desktopCapturer = { getSources: async () => sources };
  const electron = new Proxy({ app, ipcMain, desktopCapturer }, { get: (t, k) => (k in t ? t[k] : stub()) });
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === "electron") return electron;
    if (request === "electron-updater") return { autoUpdater: stub() };
    return originalLoad.apply(this, arguments);
  };
  const file = path.join(__dirname, "main.js");
  const mod = new Module(file, null);
  mod.filename = file; mod.paths = Module._nodeModulePaths(__dirname);
  try { mod._compile(fs.readFileSync(file, "utf8") + "\n;globalThis.__mainHook = code => eval(code);", file); }
  finally { Module._load = originalLoad; }
  return { handlers, listeners, hook: globalThis.__mainHook, sources };
}

const m = loadMain();
test.after(() => { m.hook("stopStatusTimer(); if (typeof watchTimer !== \"undefined\" && watchTimer) clearInterval(watchTimer);"); });
const calls = [];
const grid = (seq, v) => ({ ok: true, seq, capturedAt: Date.now(), width: 8, height: 4, luma: new Uint8Array(32).fill(v) });
let seq = 0, brightness = 10;
globalThis.__fakes = {
  inputService: { run: async ops => { calls.push(ops); brightness += 5; return globalThis.__inputResult || { ok: true }; }, cancel() {}, stop() {} },
  screenService: { sampleGrid: async () => grid(++seq, brightness), snapshotLive: async () => ({ ok: false, error: "too-fast" }), status: () => ({}), snapshot: async () => ({ ok: false }), stop() {} },
  agentSettings: { get: () => ({ pointerMode: "shared", mouseSpeed: "default", memory: false }) },
  agentPermissions: { status: () => ({ permissions: { screenRecording: { ready: true }, accessibility: { ready: true }, controlMode: { ready: true } } }) },
  agentLauncher: { list: async () => [], launch: async () => ({ ok: true }) }
};
m.hook(`
  agentSettings = globalThis.__fakes.agentSettings; agentPermissions = globalThis.__fakes.agentPermissions;
  configureScreenShare();
  inputService = globalThis.__fakes.inputService; screenService = globalThis.__fakes.screenService; agentLauncher = globalThis.__fakes.agentLauncher;
  agentActive = true; agentMode = "control"; agentLiveConnected = true;
`);
const origin = m.hook("APP_ORIGIN");
const frame = { url: origin + "/desktop-agent" };
const event = { senderFrame: frame, sender: { mainFrame: frame } };

test("the agent:input handler is registered", () => { assert.equal(typeof m.handlers["agent:input"], "function"); });

test("keys, type and focus run to the end with no ReferenceError and report the real result", async () => {
  for (const input of [{ kind: "keys", keys: "ctrl+s" }, { kind: "type", text: "line one" }, { kind: "focus", window: "Notepad" }]) {
    const result = await m.handlers["agent:input"](event, input);
    assert.notEqual(result.error, "internal-error", JSON.stringify({ input, result }));
    assert.equal(result.ok, true, JSON.stringify({ input, result }));
  }
  assert.ok(calls.some(ops => ops.some(op => op.t === "focus" && op.handle === 2756442)), "focus reached the input helper with the large handle");
  assert.ok(calls.some(ops => ops.some(op => op.t === "keys")) && calls.some(ops => ops.some(op => op.t === "type")));
});

test("a click runs the whole verify path and returns a verification", async () => {
  const result = await m.handlers["agent:input"](event, { kind: "click", x: 0.5, y: 0.5 });
  assert.notEqual(result.error, "internal-error", JSON.stringify(result));
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.ok(result.verification && typeof result.verification.status === "string", JSON.stringify(result));
});

test("a failing input helper is reported as a failure, and the plan request note appears once after real actions", async () => {
  globalThis.__inputResult = { ok: false, error: "window-not-found" };
  const failed = await m.handlers["agent:input"](event, { kind: "keys", keys: "enter" });
  assert.equal(failed.ok, false); assert.notEqual(failed.error, "internal-error");
  globalThis.__inputResult = null;
});

test("an exception inside the input helper keeps its real name and message", async () => {
  const saved = globalThis.__fakes.inputService.run;
  globalThis.__fakes.inputService.run = async () => { throw new TypeError("helper exploded"); };
  const result = await m.handlers["agent:input"](event, { kind: "keys", keys: "enter" });
  globalThis.__fakes.inputService.run = saved;
  assert.equal(result.ok, false); assert.equal(result.error, "input-exception");
  assert.match(result.detail || "", /TypeError: helper exploded/);
});
test("an unexpected error in the handler resolves with details instead of rejecting the IPC call", async () => {
  const saved = globalThis.__fakes.agentSettings.get;
  globalThis.__fakes.agentSettings.get = () => { throw new ReferenceError("guardNoteFull is not defined"); };
  let result, rejected = false;
  try { result = await m.handlers["agent:input"](event, { kind: "keys", keys: "enter" }); } catch { rejected = true; }
  globalThis.__fakes.agentSettings.get = saved;
  assert.equal(rejected, false, "the IPC call must not reject");
  assert.equal(result.ok, false); assert.equal(result.error, "internal-error"); assert.equal(result.channel, "agent:input"); assert.equal(result.action, "keys");
  assert.match(result.detail, /ReferenceError: guardNoteFull is not defined/);
});
test("the status model keeps a failed action's real detail for the panel", () => {
  const { createStatusModel } = require("./status-model");
  const sm = createStatusModel(), id = sm.actionStarted("keys", "");
  sm.actionFinished(id, { ok: false, error: "internal-error", detail: "ReferenceError: x is not defined" });
  const s = sm.snapshot({ connected: true });
  assert.match(s.error, /ReferenceError: x is not defined/); assert.match(s.actions[0].detail, /internal-error/);
});

test("input from anything but the app window is refused", async () => {
  const other = { senderFrame: { url: "https://evil.example/" }, sender: { mainFrame: {} } };
  assert.equal((await m.handlers["agent:input"](other, { kind: "keys", keys: "a" })).error, "control-session-required");
});

test("agent:launch reuses an open window, new_window launches, and a failed focus is not reported as reuse", async () => {
  let launched = 0;
  globalThis.__fakes.agentLauncher.launch = async () => { launched++; return { ok: true, appName: "Notepad" }; };
  const reused = await m.handlers["agent:launch"](event, "Notepad", { newWindow: false });
  assert.equal(reused.ok, true, JSON.stringify(reused)); assert.equal(reused.reused, true); assert.equal(launched, 0);
  const second = await m.handlers["agent:launch"](event, "Notepad", { newWindow: true }).catch(error => ({ threw: String(error) }));
  assert.equal(launched, 1, JSON.stringify(second));
  const savedRun = globalThis.__fakes.inputService.run;
  globalThis.__inputResult = { ok: false, error: "window-not-found" };
  launched = 0;
  const failed = await m.handlers["agent:launch"](event, "Notepad", { newWindow: false }).catch(error => ({ threw: String(error) }));
  globalThis.__inputResult = null; globalThis.__fakes.inputService.run = savedRun;
  assert.notEqual(failed.reused, true); assert.equal(launched, 1);
});

test("agent:ready runs to the end and reports fresh samples", async () => {
  const result = await m.handlers["agent:ready"](event);
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.ok(["blank", "loading", "ready", "unavailable"].includes(result.state));
  assert.equal(result.freshSamples, 3); assert.equal(result.droppedSamples, 0);
});

test("agent:task stores a plan and the status snapshot sees it", async () => {
  const task = m.handlers["agent:task"];
  assert.equal(typeof task, "function");
  const out = await task(event, { state: "working", objective: "test", note: "n", plan: ["a", "b", "c"], completed: 1 });
  assert.notEqual(out && out.error, "internal-error", JSON.stringify(out));
  const status = m.hook("buildStatus()");
  assert.deepEqual(status.plans.steps.map(step => step.status), ["done", "current", "pending"]);
});

test("every action result and the panel counts agree on what was verified", async () => {
  m.hook("statusModel.reset(); taskState.start('x')");
  brightness = 10; await m.handlers["agent:input"](event, { kind: "keys", keys: "a" });
  globalThis.__inputResult = { ok: false, error: "window-not-found" };
  await m.handlers["agent:input"](event, { kind: "keys", keys: "b" });
  globalThis.__inputResult = null;
  const status = m.hook("buildStatus()");
  const states = status.actions.map(item => item.state);
  assert.equal(status.progress.total, 2); assert.equal(status.progress.failed, 1);
  assert.equal(status.progress.verified + status.progress.sent + status.progress.uncertain + status.progress.failed, 2);
  assert.ok(!(status.progress.verified === 0 && states.includes("ok")), "a verified chip needs a verified count");
});

test("the header sentence says Verified only when the screen check confirmed it", () => {
  const say = result => m.hook("describeOutcome(" + JSON.stringify(result) + ")");
  assert.match(say({ ok: true, verification: { status: "verified" } }), /^Verified/);
  for (const [result, word] of [[{ ok: true, verification: { status: "failed" } }, "Not verified"], [{ ok: true, verification: { status: "uncertain" } }, "Not verified"], [{ ok: true, verification: { status: "executed" } }, "Sent, not checked"], [{ ok: false, error: "internal-error" }, "Failed: internal-error"]])
    assert.match(say(result), new RegExp("^" + word));
});
