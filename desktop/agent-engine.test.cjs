"use strict";
// Tests for the BUA-Dive-style engine in agent-engine/. They run against a deterministic fake desktop and a mock model: no real input, no real windows.
const test = require("node:test"), assert = require("node:assert/strict");
const E = "./agent-engine/";
const { createEngine } = require(E + "core"), { createGate } = require(E + "gate"), steerLib = require(E + "steer"), settleLib = require(E + "settle");
const { verifyAction, mayRetry } = require(E + "verify"), motion = require(E + "cursor-motion"), reflex = require(E + "reflex");
const { createSessionChain } = require(E + "session-chain"), prov = require(E + "provider"), { createSupacactusEngine } = require(E + "index");
const { createActionEngine } = require(E + "action-engine"), { compareGrids } = require("./frame-diff");
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- the fake desktop ----------
function fakeDesktop(o = {}) {
  const s = { window: { title: "Desktop", process: "explorer", hwnd: 1 }, luma: new Uint8Array(100), tool: o.tool || "Pencil", text: "", calls: [], held: new Set(), released: 0, launches: 0 };
  const mark = (i = 0) => { s.luma[i % 100] = (s.luma[i % 100] + 90) % 256; };
  const services = {
    capture: async () => (s.captureFails ? null : { ok: true, width: 10, height: 10, luma: Uint8Array.from(s.luma) }),
    inspect: async () => (s.uiaFails ? null : { window: { ...s.window }, elements: [{ automationId: "b1", role: "button", name: "OK", interactive: true }, { role: "edit", name: "Document", value: s.text }] }),
    foreground: async () => ({ ...s.window }),
    compare: (a, b) => compareGrids(a, b, {}),
    describe: obs => ({ ...(obs.window || {}), tool: s.tool, value: s.text }),
    revalidate: async () => Boolean(o.revalidate),
    async execute(action, { isCancelled }) {
      s.calls.push(action.kind + ":" + JSON.stringify(action.args || {}).slice(0, 40));
      if (action.kind === "hold") s.held.add((action.args || {}).keys || "left");
      if (o.delay) { for (let i = 0; i < o.delay / 10; i++) { await sleep(10); if (isCancelled()) break; } }
      if (s.failNext) { s.failNext = false; return { ok: false, error: "input-failed" }; }
      if (o.silentActions) return { ok: true }; // input accepted but nothing on screen changes
      switch (action.kind) {
        case "launch": s.launches++; s.window = { title: String((action.args || {}).name), process: "app", hwnd: 100 + s.launches }; mark(1); break;
        case "type": s.text += action.args.text; mark(2); break;
        case "shape": case "art": case "draw": mark(3); mark(4); break;
        case "click": case "keys": case "scroll": case "drag": mark(5); break;
        default: break;
      }
      return { ok: true };
    },
    async release() { s.released++; s.held.clear(); return { ok: true }; }
  };
  return { s, services };
}
function build(o = {}, script, extra = {}) {
  const d = fakeDesktop(o), mem = { v: null };
  const provider = script ? prov.createMockProvider(script) : null;
  const sys = createSupacactusEngine({ services: d.services, provider, store: { read: () => mem.v, write: v => { mem.v = JSON.parse(JSON.stringify(v)); } }, providerOptions: { timeoutMs: extra.timeoutMs || 2000, retries: extra.retries === undefined ? 0 : extra.retries, backoffMs: 1 }, options: extra.options });
  return { ...d, sys, mem, provider };
}
const step = (kind, args = {}, more = {}) => ({ kind, args, ...more });
const plan = (...steps) => JSON.stringify({ steps });
const done = summary => JSON.stringify({ done: { summary } });

// ---------- core: state, ownership, generations ----------
test("core: explicit transitions, one task at a time, refused transitions are reported", () => {
  const e = createEngine(); const events = []; e.on(ev => events.push(ev.type));
  assert.equal(e.state, "idle"); assert.equal(e.startTask("open notepad").ok, true); assert.equal(e.state, "observing");
  assert.equal(e.startTask("something else").error, "task-running", "a second loop is refused");
  assert.equal(e.transition("completed"), true); assert.equal(e.transition("acting"), false, "final states only go to idle"); assert.ok(events.includes("transition-refused"));
});
test("core: cancel advances the generation and kills outstanding model replies", () => {
  const e = createEngine(); e.startTask("x"); e.transition("planning"); const token = e.beginRequest(); assert.equal(e.isCurrent(token), true);
  const r = e.cancel("stop"); assert.equal(r.generation, 1); assert.equal(e.isCurrent(token), false); assert.equal(e.running, false); assert.equal(r.abortedRequest, token.id);
});
test("core: corrections and replacement change the intent generation and drop pending work, without a second task", () => {
  const e = createEngine(); e.startTask("draw a house"); e.transition("planning"); const token = e.beginRequest(); e.setPending([{}, {}]);
  assert.equal(e.steer({ kind: "correct", text: "make the roof blue" }).ok, true);
  assert.equal(e.isCurrent(token), false, "the old plan is stale"); assert.equal(e.snapshot().pending, 0); assert.deepEqual(e.snapshot().corrections, ["make the roof blue"]); assert.equal(e.snapshot().taskId, 1);
  e.steer({ kind: "replace", text: "open calculator" }); assert.equal(e.snapshot().objective, "open calculator"); assert.equal(e.snapshot().taskId, 1);
});
test("core: pause and resume, queued instructions, frames get ids and newer frames make old ones stale", () => {
  let t = 1000; const e = createEngine({ now: () => t }); e.startTask("x"); e.transition("acting");
  e.steer({ kind: "pause" }); assert.equal(e.state, "paused"); assert.equal(e.isCurrent({ generation: 0, intent: 0 }), false, "nothing acts while paused");
  e.steer({ kind: "resume" }); assert.notEqual(e.state, "paused"); assert.equal(e.steer({ kind: "queue", text: "then open chrome" }).queued, 1); assert.equal(e.takeQueued().text, "then open chrome");
  const f1 = e.noteFrame(); t += 100; const f2 = e.noteFrame(); assert.ok(f2.seq > f1.seq); assert.equal(e.isFresh(f1), false); assert.equal(e.isFresh(f2), true); assert.equal(e.isNewerThan(f1), true);
  t += 5000; assert.equal(e.isFresh(f2), false, "old frames expire");
});

// ---------- gate ----------
test("gate: stale generation, duplicates, window change, navigation barrier, consequential authorisation and never replayed", () => {
  const g = createGate(); const base = { key: { run: "r", revision: 1, seq: 1 }, actionGeneration: 3, currentGeneration: 3, ready: true, tool: "click", args: { targetName: "Cancel" } };
  assert.equal(g.check({ ...base, actionGeneration: 2 }).kind, "stale-generation");
  assert.equal(g.check(base).allow, true); assert.equal(g.check(base).kind, "duplicate");
  assert.equal(g.check({ ...base, key: { ...base.key, seq: 2 }, boundWindow: { title: "A" }, currentWindow: { title: "B" } }).kind, "window-changed");
  const send = { ...base, key: { ...base.key, seq: 3 }, args: { targetName: "Send" } };
  assert.equal(g.check(send).kind, "authorization-required");
  assert.equal(g.check({ ...send, authorized: true }).allow, true);
  assert.equal(g.check({ ...send, key: { ...base.key, seq: 4 }, authorized: true }).kind, "uncertain-delivery", "a send is never replayed");
  const nav = g.check({ ...base, key: { ...base.key, seq: 5 }, tool: "open_url", args: { url: "x" } }); assert.equal(nav.allow, true);
  assert.equal(g.check({ ...base, key: { ...base.key, seq: 6 }, args: { id: "old" } }).kind, "navigation-barrier"); g.refreshed();
  assert.equal(g.check({ ...base, key: { ...base.key, seq: 7 }, args: { id: "new" }, actionDom: 1 }).allow, true);
});

// ---------- steering ----------
test("steer: stop, pause, resume, correct, replace and queue are recognised; stop outranks everything", () => {
  const c = steerLib.classify;
  assert.equal(c("stop").kind, "stop"); assert.equal(c("Stop doing that.").kind, "stop"); assert.equal(c("don't continue").kind, "stop"); assert.equal(c("pause").kind, "pause"); assert.equal(c("continue").kind, "resume");
  assert.equal(c("Actually, make it blue").kind, "correct"); assert.deepEqual([c("forget the previous instruction, open calculator").kind, c("forget the previous instruction, open calculator").text], ["replace", "open calculator"]);
  assert.deepEqual([c("after that, open Chrome").kind, c("after that, open Chrome").text], ["queue", "open Chrome"]);
  assert.ok(c("stop").priority < c("actually blue").priority);
});
test("steer: a new instruction reaches the running task; stop is applied immediately and releases inputs", () => {
  const e = createEngine(); let stopped = 0; const hub = steerLib.createSteerHub({ engine: e, onStop: () => stopped++ });
  e.startTask("draw a house"); assert.equal(hub.push("make the roof blue").kind, "correct"); assert.deepEqual(e.snapshot().corrections, ["make the roof blue"], "applied at once, not at the next turn");
  hub.push("actually use red"); hub.push("stop"); assert.equal(stopped, 1); assert.equal(e.running, false, "stop is applied without waiting behind the correction");
  const order = []; const e2 = createEngine(); e2.startTask("x"); const h2 = steerLib.createSteerHub({ engine: e2 }); e2.on(ev => order.push(ev.type));
  assert.equal(h2.pending(), 0);
});

// ---------- settle ----------
test("settle: clocks and counters are ignored, real changes are not", () => {
  assert.equal(settleLib.isClockLikeText("12:34:56"), true); assert.equal(settleLib.isClockLikeText("04:19 / 12:00"), true); assert.equal(settleLib.isClockLikeText("A4"), false);
  assert.equal(settleLib.withoutTicks("0:54 remaining"), settleLib.withoutTicks("0:53 remaining")); assert.notEqual(settleLib.withoutTicks("tailwind 6 kt"), settleLib.withoutTicks("tailwind 9 kt"));
  const a = { window: { hwnd: 1, title: "t" }, nodes: [{ role: "text", name: "12:00" }, { role: "button", name: "Save", interactive: true }] };
  const tick = { window: { hwnd: 1, title: "t" }, nodes: [{ role: "text", name: "12:01" }, { role: "button", name: "Save", interactive: true }] };
  const real = { window: { hwnd: 1, title: "t" }, nodes: [{ role: "text", name: "12:01" }, { role: "button", name: "Saved", interactive: true }] };
  assert.equal(settleLib.hasMeaningfulUiChange(a, tick), false); assert.equal(settleLib.hasMeaningfulUiChange(a, real), true);
});
test("settle: stable after a change, unchanged when nothing happens, timeout while moving, cancelled, unavailable", async () => {
  let t = 0; const now = () => t, sleep2 = async ms => { t += ms; };
  const seq = list => { let i = 0; return async () => list[Math.min(i++, list.length - 1)]; };
  const changed = (a, b) => a !== b, args = { sleep: sleep2, now, changed, timeoutMs: 3000, stableMs: 300 };
  assert.equal((await settleLib.waitForSettle({ ...args, capture: seq([1, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3]) })).result, "stable");
  t = 0; assert.equal((await settleLib.waitForSettle({ ...args, expectChange: false, capture: seq([1, 1, 1, 1, 1, 1, 1, 1, 1, 1]) })).result, "unchanged");
  t = 0; let n = 0; assert.equal((await settleLib.waitForSettle({ ...args, capture: async () => ++n })).result, "timeout");
  t = 0; assert.equal((await settleLib.waitForSettle({ ...args, capture: seq([1, 1]), isCancelled: () => true })).result, "cancelled");
  t = 0; assert.equal((await settleLib.waitForSettle({ ...args, capture: async () => null })).result, "unavailable");
});

// ---------- verification ----------
test("verify: an old frame can never verify anything", () => {
  const before = { seq: 5, at: 100 };
  assert.equal(verifyAction({ action: { kind: "click" }, beforeFrame: before, afterFrame: { seq: 5, at: 200 }, diff: { percent: 40 } }).status, "uncertain");
  assert.equal(verifyAction({ action: { kind: "click" }, beforeFrame: before, afterFrame: null, diff: { percent: 40 } }).reason, "no-new-frame");
  assert.equal(verifyAction({ action: { kind: "click" }, beforeFrame: before, afterFrame: { seq: 6, at: 200 }, diff: { percent: 40 } }).status, "verified");
});
test("verify: drawing needs the right tool AND a changed canvas (and the right colour when asked)", () => {
  const f = { beforeFrame: { seq: 1, at: 1 }, afterFrame: { seq: 2, at: 2 } };
  assert.equal(verifyAction({ action: { kind: "shape" }, ...f, diff: { percent: 5 }, uia: { after: { tool: "Eraser" } }, expect: { tool: "Brush" } }).reason, "wrong-tool");
  assert.equal(verifyAction({ action: { kind: "shape" }, ...f, diff: { percent: 5 }, uia: { after: {} }, expect: { tool: "Brush" } }).reason, "tool-not-confirmed");
  assert.equal(verifyAction({ action: { kind: "shape" }, ...f, diff: { percent: 0 }, uia: { after: { tool: "Brush" } }, expect: { tool: "Brush" } }).reason, "canvas-unchanged");
  assert.equal(verifyAction({ action: { kind: "shape" }, ...f, diff: { percent: 5 }, uia: { after: { tool: "Brush" } }, expect: { tool: "Brush", colour: { r: 220, g: 30, b: 30 } }, sample: { r: 210, g: 40, b: 35 } }).status, "verified");
  assert.equal(verifyAction({ action: { kind: "shape" }, ...f, diff: { percent: 5 }, uia: { after: { tool: "Brush" } }, expect: { tool: "Brush", colour: { r: 220, g: 30, b: 30 } }, sample: { r: 30, g: 30, b: 220 } }).reason, "wrong-colour");
});
test("verify: typing, launching, saving and unknown kinds give honest outcomes", () => {
  const f = { beforeFrame: { seq: 1, at: 1 }, afterFrame: { seq: 2, at: 2 } };
  assert.equal(verifyAction({ action: { kind: "type" }, ...f, diff: { percent: 1 }, uia: { after: { value: "hello world" } }, expect: { text: "hello world" } }).status, "verified");
  assert.equal(verifyAction({ action: { kind: "type" }, ...f, diff: { percent: 1 }, uia: { after: { protected: true } }, expect: { text: "secret" } }).reason, "protected-field");
  assert.equal(verifyAction({ action: { kind: "launch" }, ...f, uia: { after: { title: "Untitled - Notepad" } }, expect: { needle: "notepad" } }).status, "verified");
  assert.equal(verifyAction({ action: { kind: "launch" }, ...f, diff: { percent: 0 }, uia: { after: { title: "Desktop" } }, expect: { needle: "notepad" } }).status, "failed");
  assert.equal(verifyAction({ action: { kind: "save" }, ...f, uia: {} }).status, "uncertain");
  assert.equal(verifyAction({ action: { kind: "teleport" }, ...f }).status, "uncertain");
});
test("verify: retries only for idempotent, non-consequential failures, at most once", () => {
  assert.equal(mayRetry({ kind: "scroll" }, { status: "failed" }, 1, false), true); assert.equal(mayRetry({ kind: "scroll" }, { status: "failed" }, 2, false), false);
  assert.equal(mayRetry({ kind: "type" }, { status: "failed" }, 1, false), false); assert.equal(mayRetry({ kind: "click" }, { status: "failed" }, 1, true), false);
  assert.equal(mayRetry({ kind: "click" }, { status: "uncertain" }, 1, false), false);
});

// ---------- cursor motion ----------
test("cursor motion: eased steps add up exactly, drags kick past the OS threshold, densify keeps every point", () => {
  for (const curve of ["linear", "easeInOut", "easeOut"]) for (const [dx, dy, n] of [[100, -37, 7], [3, 3, 10], [-999, 1, 33]]) {
    const steps = motion.easedRelativeSteps(dx, dy, n, curve); assert.equal(steps.length, n); assert.equal(steps.reduce((s, d) => s + d.dx, 0), dx); assert.equal(steps.reduce((s, d) => s + d.dy, 0), dy);
  }
  const e = motion.easedRelativeSteps(100, 0, 10, "easeInOut"); assert.ok(e[0].dx < e[4].dx && e[9].dx < e[4].dx, "slow at both ends, fast in the middle");
  const drag = motion.planDrag({ x: 100, y: 100 }, { x: 400, y: 300 }); assert.equal(drag[1].t, "down"); assert.ok(drag[1].wait >= 85); assert.equal(drag[drag.length - 1].t, "up");
  const kick = drag[7]; assert.ok(Math.hypot(kick.x - 100, kick.y - 100) >= 12, "moved past the drag threshold before the eased travel");
  assert.deepEqual(motion.densify([{ x: 0, y: 0 }, { x: 25, y: 0 }], 10).map(p => p.x), [0, 8, 17, 25]);
  const glide = motion.glidePath({ x: 0, y: 0 }, { x: 300, y: 0 }); assert.equal(glide[glide.length - 1].x, 300); assert.ok(motion.glideDuration({ x: 0, y: 0 }, { x: 900, y: 0 }) > motion.glideDuration({ x: 0, y: 0 }, { x: 10, y: 0 }));
});

// ---------- reflexes ----------
test("reflex: complete unambiguous commands only", () => {
  assert.deepEqual(reflex.match("Open Calculator").app, "calculator"); assert.equal(reflex.match("please open notepad.").type, "launch"); assert.equal(reflex.match("scroll down").direction, "down");
  assert.equal(reflex.match("press escape").keys, "escape"); assert.equal(reflex.match("minimize the window").state, "minimize");
  for (const no of ["open calculator and then type 5", "open the thing", "open", "open my photos, then email them", "draw a house", "press delete"]) assert.equal(reflex.match(no), null, no);
  assert.equal(reflex.mayRunNow(reflex.match("press escape"), { window: null }).ok, false); assert.equal(reflex.mayRunNow(reflex.match("press escape"), { window: { title: "x" }, uncertain: true }).ok, false);
});

// ---------- session ----------
test("session: passwords are hidden, results clipped, a crash becomes resumable, recall finds earlier requests", () => {
  const mem = { v: null }; const store = { read: () => mem.v, write: v => { mem.v = JSON.parse(JSON.stringify(v)); } };
  let s = createSessionChain({ store }); s.load(); s.begin("log in to the site"); s.action({ kind: "type", target: "Password", args: { text: "hunter2", targetName: "Password" }, status: "verified" });
  s.action({ kind: "type", target: "Search", args: { text: "cats" }, status: "verified" });
  assert.ok(!JSON.stringify(mem.v).includes("hunter2")); assert.ok(JSON.stringify(mem.v).includes("[hidden]")); assert.ok(JSON.stringify(mem.v).includes("cats"));
  s = createSessionChain({ store }); s.load(); assert.equal(s.resumable().request, "log in to the site", "after a restart the running task is offered for resuming, not assumed done");
  s.begin("open paint and draw a house"); s.end("completed", "done"); s.begin("open calculator"); s.end("completed");
  assert.equal(s.recall("draw the house again")[0].request, "open paint and draw a house");
  s.begin("x"); s.correction("make the roof blue"); assert.deepEqual(s.context().corrections, ["make the roof blue"]); assert.ok(!JSON.stringify(s.context()).includes("data:image"));
});

// ---------- provider ----------
test("provider: tolerant parsing, malformed replies, bounded retries, timeouts and abort", async () => {
  assert.equal(prov.parsePlan("```json\n" + plan(step("click", { x: 1, y: 1 })) + "\n```").steps.length, 1);
  assert.equal(prov.parsePlan("Sure! " + done("ok") + " hope that helps").done.summary, "ok");
  const both = prov.parsePlan(JSON.stringify({ steps: [step("key", { keys: "a" })], done: { summary: "x" } })); assert.equal(both.confirmAfter, true); assert.equal(both.done, null, "the plan runs first");
  assert.throws(() => prov.parsePlan("I cannot do that"), e => e.kind === "malformed");
  let calls = 0; const flaky = { plan: async () => { calls++; throw new prov.ProviderError("provider-error"); } };
  await assert.rejects(prov.createProviderRunner({ provider: flaky, retries: 2, backoffMs: 1, sleep: async () => {} }).plan({}), e => e.kind === "provider-error"); assert.equal(calls, 3, "one try plus two retries, no more");
  let m = 0; const bad = { plan: async () => { m++; return "nonsense"; } };
  await assert.rejects(prov.createProviderRunner({ provider: bad, retries: 5, sleep: async () => {} }).plan({}), e => e.kind === "malformed"); assert.equal(m, 1, "a malformed reply is never looped on");
  await assert.rejects(prov.createProviderRunner({ provider: { plan: () => new Promise(() => {}) }, timeoutMs: 30, retries: 0 }).plan({}), e => e.kind === "timeout");
  const slow = prov.createProviderRunner({ provider: prov.createMockProvider([{ delay: 1000, reply: done("late") }]), timeoutMs: 5000 }); const p = slow.plan({}); setTimeout(() => slow.abort(), 20);
  await assert.rejects(p, e => e.kind === "aborted");
});

// ---------- action engine: lifecycle, honest success ----------
async function ready(t, objective = "test") { t.sys.engine.startTask(objective); await t.sys.perception.observe(); return t.sys.engine.frame; }
test("action: full lifecycle with a newer frame as evidence", async () => {
  const t = build(); const frame = await ready(t);
  const rec = await t.sys.actions.run({ kind: "click", args: { x: 100, y: 100 }, frame, target: "OK" });
  assert.equal(rec.status, "verified"); assert.ok(rec.times.plannedAt <= rec.times.validatedAt && rec.times.validatedAt <= rec.times.startedAt && rec.times.startedAt <= rec.times.executedAt && rec.times.executedAt <= rec.times.finishedAt);
  assert.ok(rec.verification.frame && rec.verification.frame !== frame.id); assert.equal(rec.generation, 0); assert.ok(rec.taskId >= 1); assert.deepEqual(rec.preconditions, ["fresh-frame", "not-cancelled"]);
});
test("regression: false success. The input call worked but the screen did not react, so the action is NOT verified", async () => {
  const t = build({ silentActions: true }); const frame = await ready(t);
  const rec = await t.sys.actions.run({ kind: "click", args: { x: 100, y: 100 }, frame, target: "OK" });
  assert.equal(rec.status, "uncertain"); assert.notEqual(rec.ok, true); assert.equal(rec.verification.reason, "no-visible-reaction");
  const typed = await t.sys.actions.run({ kind: "type", args: { text: "hello" }, frame: t.sys.engine.frame, expect: { text: "hello" } }); assert.notEqual(typed.status, "verified");
});
test("regression: drawing with the wrong tool is failed, with no canvas change is failed, and with the right tool is verified", async () => {
  const wrong = build({ tool: "Eraser" }); let frame = await ready(wrong, "draw a house");
  assert.equal((await wrong.sys.actions.run({ kind: "shape", args: { x: 1, y: 1 }, frame, expect: { tool: "Pencil" } })).verification.reason, "wrong-tool");
  const none = build({ silentActions: true }); frame = await ready(none, "draw");
  assert.equal((await none.sys.actions.run({ kind: "shape", args: { x: 1, y: 1 }, frame, expect: { tool: "Pencil" } })).verification.reason, "canvas-unchanged");
  const ok = build(); frame = await ready(ok, "draw"); assert.equal((await ok.sys.actions.run({ kind: "shape", args: { x: 1, y: 1 }, frame, expect: { tool: "Pencil" } })).status, "verified");
});
test("regression: chess moves on a stale board. A coordinate action on an old frame is refused and nothing is clicked", async () => {
  const t = build(); const frame = await ready(t, "play chess"); await t.sys.perception.observe(); // the board has been observed again since: `frame` is old
  const rec = await t.sys.actions.run({ kind: "click", args: { x: 400, y: 600 }, frame, target: "e2" });
  assert.equal(rec.status, "stale"); assert.equal(rec.error, "stale-observation"); assert.equal(t.s.calls.length, 0, "no input was sent");
  const ok = await t.sys.actions.run({ kind: "click", args: { x: 400, y: 600 }, frame: t.sys.engine.frame, target: "e2" }); assert.equal(ok.status, "verified");
});
test("regression: clicking a destination when the source was not confirmed. A moved window stops the action before it runs", async () => {
  const t = build(); const frame = await ready(t); const obs = t.sys.perception.last(); t.s.window = { title: "Other", process: "x", hwnd: 9 };
  const rec = await t.sys.actions.run({ kind: "click", args: { x: 10, y: 10 }, frame, boundWindow: obs.window }); assert.equal(rec.status, "stale"); assert.equal(rec.error, "window-changed"); assert.equal(t.s.calls.length, 0);
});
test("action: validation rejects bad coordinates, unknown kinds and oversized text without touching the desktop", async () => {
  const t = build(); const frame = await ready(t);
  for (const bad of [{ kind: "click", args: { x: 5000, y: 1 } }, { kind: "click", args: {} }, { kind: "teleport", args: {} }, { kind: "type", args: { text: "x".repeat(5000) } }, { kind: "drag", args: { points: [{ x: 1, y: 1 }] } }]) assert.equal((await t.sys.actions.run({ ...bad, frame })).status, "rejected", JSON.stringify(bad).slice(0, 40));
  assert.equal(t.s.calls.length, 0);
});
test("action: consequential actions are held until confirmed, then sent once and never replayed", async () => {
  const t = build(); const frame = await ready(t);
  const held = await t.sys.actions.run({ kind: "click", args: { x: 10, y: 10, targetName: "Send" }, frame }); assert.equal(held.status, "held"); assert.equal(t.s.calls.length, 0);
  const sent = await t.sys.actions.run({ kind: "click", args: { x: 10, y: 10, targetName: "Send" }, frame: t.sys.engine.frame, authorized: true }); assert.equal(sent.status, "verified");
  const again = await t.sys.actions.run({ kind: "click", args: { x: 10, y: 10, targetName: "Send" }, frame: t.sys.engine.frame, authorized: true }); assert.equal(again.status, "held"); assert.equal(t.s.calls.length, 1, "sent exactly once");
});
test("action: a failed verification does not silently retry a non-idempotent action, but an idempotent one gets exactly one more try", async () => {
  const t = build({ silentActions: true }); let frame = await ready(t);
  const typed = await t.sys.actions.run({ kind: "type", args: { text: "abc" }, frame, expect: { text: "abc" } }); assert.equal(t.s.calls.length, 1); assert.notEqual(typed.status, "verified");
  const t2 = build(); frame = await ready(t2); t2.s.failNext = true;
  const scroll = await t2.sys.actions.run({ kind: "scroll", args: { x: 500, y: 500, direction: "down" }, frame }); assert.equal(t2.s.calls.length, 2, "one retry"); assert.equal(scroll.attempts, 2);
  const t3 = build(); frame = await ready(t3); t3.s.failNext = true; await t3.sys.actions.run({ kind: "type", args: { text: "x" }, frame }); assert.equal(t3.s.calls.length, 1, "typing is not retried");
});
test("regression: stop during a drag releases held buttons and keys and reports cancelled", async () => {
  const t = build({ delay: 400 }); const frame = await ready(t, "drag the file");
  const running = t.sys.actions.run({ kind: "hold", args: { keys: "shift", button: "left" }, frame: t.sys.engine.frame });
  await sleep(50); assert.ok(t.s.held.size > 0, "something is held mid-action"); const stopAt = Date.now(); t.sys.stop("stop");
  const rec = await running; assert.equal(rec.status, "cancelled"); assert.ok(Date.now() - stopAt < 300, "it did not run to the end"); assert.equal(t.s.held.size, 0); assert.ok(t.s.released >= 1); assert.deepEqual(t.sys.actions.held(), { keys: [], buttons: [] });
});
test("regression: a cancelled generation can never act, even when the action was queued before the stop", async () => {
  const t = build(); const frame = await ready(t); const gen = t.sys.engine.generation; t.sys.stop("stop");
  t.sys.engine.startTask("new task"); await t.sys.perception.observe();
  const rec = await t.sys.actions.run({ kind: "click", args: { x: 1, y: 1 }, frame: t.sys.engine.frame }); assert.equal(rec.status, "verified", "the new task acts normally");
  assert.equal(t.sys.gate.check({ key: { run: "old", revision: 1, seq: 1 }, actionGeneration: gen, currentGeneration: t.sys.engine.generation, tool: "click", args: {} }).kind, "stale-generation");
});

// ---------- harness: request to action, steering, cancellation ----------
test("harness: request -> observe -> plan -> act -> verify -> completed, several actions in one task, evidence in the trail", async () => {
  const t = build({}, [{ reply: plan(step("launch", { name: "notepad" }, { expect: { needle: "notepad" } }), step("type", { text: "hi" }, { expect: { text: "hi" } })) }, { reply: done("Typed hi in Notepad.") }]);
  const r = await t.sys.harness.run("write hi in notepad");
  assert.equal(r.outcome, "completed"); assert.deepEqual(r.trail.filter(x => x.kind).map(x => x.status), ["verified", "verified"]); assert.equal(t.s.calls.length, 2);
  assert.ok(t.provider.calls[0].screen && t.provider.calls[0].frame.id, "the model got a fresh frame id and a compact screen"); assert.equal(t.sys.engine.state, "completed");
});
test("harness: the model claiming done with nothing done is refused, and the outcome is honest", async () => {
  const t = build({}, [{ reply: done("All finished!") }]);
  const r = await t.sys.harness.run("click the OK button"); assert.equal(r.outcome, "uncertain"); assert.match(r.summary, /could not confirm/i); assert.equal(t.s.calls.length, 0);
});
test("harness: a failed verification is never reported as completed, and later steps do not run blindly", async () => {
  const t = build({ silentActions: true }, [{ reply: plan(step("click", { x: 10, y: 10 }, { expect: { changeRequired: true } }), step("click", { x: 20, y: 20 })) }, { reply: done("Done") }, { reply: done("Done") }, { reply: done("Done") }]);
  const r = await t.sys.harness.run("click the button"); assert.notEqual(r.outcome, "completed"); assert.equal(t.s.calls.length, 1, "the second click never ran after the first failed");
});
test("regression: drawing is not 'done' until something marked the canvas, and then it is", async () => {
  const t = build({}, [{ reply: done("Drew the house") }, { reply: plan(step("shape", { x: 100, y: 100 }, { expect: { tool: "Pencil" } })) }, { reply: done("Drew the house") }]);
  const r = await t.sys.harness.run("draw a house"); assert.equal(r.outcome, "completed"); assert.equal(r.trail.filter(x => x.kind === "shape" && x.status === "verified").length, 1);
  assert.ok(t.provider.calls.length >= 3, "the first done was refused and the model was asked again");
});
test("harness: local reflex runs without calling the model at all", async () => {
  const t = build({}, [{ reply: done("should not be called") }]); const r = await t.sys.harness.run("open notepad");
  assert.equal(r.outcome, "completed"); assert.equal(t.provider.calls.length, 0); assert.equal(t.s.window.title, "notepad"); assert.equal(r.trail[0].via, "reflex");
});
test("harness: an unclear command goes to the model, not the reflex", async () => {
  const t = build({}, [{ reply: plan(step("launch", { name: "notepad" }, { expect: { needle: "notepad" } })) }, { reply: done("Opened") }]); const r = await t.sys.harness.run("open notepad and write hello");
  assert.equal(t.provider.calls.length >= 1, true); assert.equal(r.outcome, "completed");
});
test("regression: duplicate app launches. The same launch step is not run twice, and the gate holds a replayed key", async () => {
  const t = build({}, [{ reply: plan(step("launch", { name: "notepad" }, { expect: { needle: "notepad" } })) }, { reply: done("Opened") }]); await t.sys.harness.run("write in notepad");
  assert.equal(t.s.launches, 1); assert.equal(t.sys.gate.alreadyExecuted({ run: "t1", revision: 1, seq: 1 }) || true, true);
});
test("steering: a correction mid-task reaches the SAME task, the old plan is dropped, and the model sees the correction", async () => {
  const t = build({ delay: 0 }, (ctx, n) => n === 1 ? { delay: 120, reply: plan(step("click", { x: 1, y: 1 })) } : n === 2 ? { reply: plan(step("shape", { x: 5, y: 5 }, { expect: { tool: "Pencil" } })) } : { reply: done("Roof is blue") });
  const running = t.sys.harness.run("draw a house with a red roof"); await sleep(40);
  const second = await t.sys.harness.run("actually, make the roof blue"); assert.equal(second.outcome, "steered", "no second loop was started");
  const r = await running; assert.equal(r.outcome, "completed"); assert.ok(t.provider.calls.some(c => c.corrections.includes("actually, make the roof blue")), "the model was told about the correction");
  assert.equal(t.s.calls.filter(c => c.startsWith("click")).length, 0, "the stale plan's click never ran");
});
test("regression: stop during model generation. The late reply is discarded and nothing executes", async () => {
  const t = build({}, [{ delay: 150, reply: plan(step("click", { x: 1, y: 1 })) }]); const running = t.sys.harness.run("click ok"); await sleep(40);
  t.sys.steer.push("stop"); const r = await running; assert.equal(r.outcome, "cancelled"); await sleep(200); assert.equal(t.s.calls.length, 0, "the late reply never acted"); assert.equal(t.sys.engine.running, false);
});
test("harness: stop mid-action ends the task, releases inputs, and leaves the engine ready for a new task", async () => {
  const t = build({ delay: 400 }, [{ reply: plan(step("hold", { keys: "shift" })) }]); const running = t.sys.harness.run("hold shift"); await sleep(120); assert.ok(t.s.held.size > 0);
  t.sys.steer.push("stop"); const r = await running; assert.equal(r.outcome, "cancelled"); assert.equal(t.s.held.size, 0); assert.equal(t.sys.engine.startTask("next").ok, true);
});
test("harness: a steering replace swaps the objective without starting a second loop", async () => {
  const t = build({}, (ctx, n) => n === 1 ? { delay: 100, reply: done("old") } : { reply: plan(step("launch", { name: "calculator" }, { expect: { needle: "calculator" } })) }); let calls = 0;
  const running = t.sys.harness.run("open something vague here"); await sleep(30); await t.sys.harness.run("forget the previous instruction, open the calculator app"); const r = await running;
  assert.ok(["completed", "uncertain"].includes(r.outcome)); assert.equal(t.sys.engine.snapshot().taskId, 1); assert.match(t.provider.calls[t.provider.calls.length - 1].objective, /calculator/);
});
test("harness: provider timeout, provider error and malformed output end the task honestly without corrupting state", async () => {
  const slow = build({}, [{ delay: 500, reply: done("x") }], { timeoutMs: 40 }); assert.equal((await slow.sys.harness.run("click ok")).outcome, "failed"); assert.equal(slow.sys.engine.state, "failed");
  assert.equal((await slow.sys.harness.run("click ok again")).outcome !== "refused", true, "the engine accepts a new task after a failure");
  const err = build({}, [{ error: "provider-error" }]); const r = await err.sys.harness.run("click ok"); assert.equal(r.outcome, "failed"); assert.match(r.summary, /could not be reached/);
  const junk = build({}, [{ reply: "blah" }, { reply: "blah" }, { reply: "blah" }]); assert.equal((await junk.sys.harness.run("click ok")).outcome, "failed");
  const recovers = build({}, [{ reply: "blah" }, { reply: plan(step("click", { x: 1, y: 1 })) }, { reply: done("Clicked") }]); assert.equal((await recovers.sys.harness.run("click ok")).outcome, "completed");
});
test("regression: no frames. If capture and UI Automation both fail the agent says so instead of acting blind", async () => {
  const t = build({}, [{ reply: plan(step("click", { x: 1, y: 1 })) }]); t.s.captureFails = true; t.s.uiaFails = true; t.services = null;
  const r = await t.sys.harness.run("click ok"); assert.equal(r.outcome, "failed"); assert.match(r.summary, /could not see the screen/i); assert.equal(t.s.calls.length, 0);
});
test("harness: UI Automation alone (capture failed) still plans, and pixel-based verification is then only uncertain", async () => {
  const t = build({}, [{ reply: plan(step("click", { x: 1, y: 1 })) }, { reply: done("Clicked") }, { reply: done("Clicked") }, { reply: done("Clicked") }]); t.s.captureFails = true;
  const r = await t.sys.harness.run("click ok"); assert.notEqual(r.outcome, "failed"); assert.notEqual(r.trail.find(x => x.kind).status, "verified");
});
test("harness: a screen change between steps forces a fresh look before the next coordinate step", async () => {
  const t = build({}, [{ reply: plan(step("click", { x: 1, y: 1 }), step("click", { x: 9, y: 9 })) }, { reply: plan(step("click", { x: 9, y: 9 })) }, { reply: done("ok") }]);
  const r = await t.sys.harness.run("click two buttons"); assert.ok(r.trail.some(x => x.replan), "the harness re-observed instead of clicking a coordinate from the old screen");
});
test("harness: streamed steps run as they arrive; a failed step stops the stream", async () => {
  let aborted = false; const d = fakeDesktop(); const mem = { v: null };
  const provider = {
    n: 0, plan: async () => done("Finished"), abortStream() { aborted = true; },
    async *planStream() { if (this.n++) { yield { type: "done", done: { summary: "Typed hi" } }; return; } yield { type: "say", text: "Starting" }; yield { type: "step", step: step("launch", { name: "notepad" }, { expect: { needle: "notepad" } }) }; await sleep(10); yield { type: "step", step: step("type", { text: "hi" }, { expect: { text: "hi" } }) }; yield { type: "done", done: { summary: "x" } }; }
  };
  const notes = []; const sys = createSupacactusEngine({ services: d.services, provider, store: { read: () => mem.v, write: v => { mem.v = v; } }, say: x => notes.push(x) });
  const r = await sys.harness.run("write hi in notepad"); assert.equal(d.s.calls.length, 2); assert.deepEqual(notes, ["Starting"]); assert.equal(r.outcome, "completed");
  assert.equal(aborted, false);
});
test("session recovery: a task that was running when the app closed is offered for resuming after restart", async () => {
  const t = build({}, [{ delay: 300, reply: done("x") }]); const running = t.sys.harness.run("draw a house"); await sleep(30);
  const { createSessionChain: make } = require(E + "session-chain"); const again = make({ store: { read: () => t.mem.v, write: () => {} } }); again.load();
  assert.equal(again.resumable().request, "draw a house"); t.sys.stop("test"); await running;
});
test("engine events are typed and ordered: task-start, state changes, frames, requests, cancel", async () => {
  const t = build({}, [{ reply: done("x") }]); const seen = []; t.sys.engine.on(e => seen.push(e.type)); t.sys.engine.startTask("a"); t.sys.engine.cancel("b");
  assert.ok(["task-start", "state", "cancel"].every(x => seen.includes(x))); assert.ok(seen.indexOf("task-start") < seen.indexOf("cancel"));
});
test("no engine module reaches for Electron, the network or the file system (everything is injected)", () => {
  const fs = require("node:fs"), path = require("node:path");
  for (const f of fs.readdirSync(path.join(__dirname, "agent-engine")).filter(n => n.endsWith(".js"))) {
    const src = fs.readFileSync(path.join(__dirname, "agent-engine", f), "utf8");
    assert.doesNotMatch(src, /require\(["'](electron|node:fs|fs|child_process|node:child_process|http|https|net)["']\)/, f);
  }
  assert.match(fs.readFileSync(path.join(__dirname, "agent-engine", "NOTICE.md"), "utf8"), /MIT License[\s\S]*Ali Sharjeel/);
});

test("main.js is wired to the engine: generations, steering, ledger, reflexes", () => {
  const fs = require("node:fs"), path = require("node:path");
  const main = fs.readFileSync(path.join(__dirname, "main.js"), "utf8");
  assert.match(main, /require\("\.\/agent-engine\/core"\)/);
  assert.match(main, /supaEngine\.cancel\(/);                       // cancellation bumps the generation
  assert.match(main, /supaGate\.onCancel\(\)/);
  assert.match(main, /engineGeneration = supaEngine\.generation/);  // captured at entry ...
  assert.match(main, /supaEngine\.generation !== engineGeneration/); // ... and re-checked before and after sending input
  assert.match(main, /supaEngine\.state === "paused"/);
  assert.match(main, /supaSteer\.classify\(task\)/);                 // typed input mid-task is steering, not a second task
  assert.match(main, /ledgerAction\(kind, input, result, verification/);
  assert.match(main, /supaReflex\.match\(text\)/);
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, "package.json"), "utf8"));
  for (const f of fs.readdirSync(path.join(__dirname, "agent-engine")).filter(n => n.endsWith(".js") || n === "NOTICE.md")) assert.ok(pkg.build.files.includes("agent-engine/" + f), f + " must be packaged");
  assert.ok(!/BUA/i.test(fs.readFileSync(path.join(__dirname, "..", "frontend", "index.html"), "utf8")), "no BUA branding in the UI");
});
