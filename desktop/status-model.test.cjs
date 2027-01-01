"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { createStatusModel } = require("./status-model");
const mk = () => { let t = 1000; const m = createStatusModel({ now: () => t }); return { m, tick: ms => { t += ms; } }; };
const base = { connected: true, frames: { lastFrameAgeMs: 120, deliveredFps: 2.5 }, task: { state: "working", objective: "play chess", note: "reply to e5" } };

test("starts idle with nothing invented", () => {
  const { m } = mk(); const s = m.snapshot({ connected: false });
  assert.equal(s.sees.state, "off"); assert.equal(s.actions.length, 0); assert.equal(s.progress.total, 0); assert.equal(s.error, "");
});
test("sees: live, stale and none come from frame age", () => {
  const { m } = mk();
  assert.equal(m.snapshot({ connected: true, frames: { lastFrameAgeMs: null } }).sees.state, "none");
  assert.equal(m.snapshot(base).sees.state, "live");
  assert.equal(m.snapshot({ ...base, frames: { lastFrameAgeMs: 4000, deliveredFps: 0 } }).sees.state, "stale");
});
test("understands and plans mirror the declared task state", () => {
  const { m } = mk(); const s = m.snapshot(base);
  assert.equal(s.understands.objective, "play chess"); assert.equal(s.plans.text, "reply to e5");
});
test("a running action shows as doing, then finishes with its verification", () => {
  const { m, tick } = mk(); const id = m.actionStarted("click", "Paint");
  assert.equal(m.snapshot(base).doing.state, "running"); assert.equal(m.snapshot(base).actions[0].state, "running");
  tick(400); m.actionFinished(id, { ok: true, verification: { status: "verified" } });
  const s = m.snapshot(base); assert.equal(s.actions[0].state, "ok"); assert.equal(s.actions[0].ms, 400); assert.equal(s.progress.verified, 1); assert.notEqual(s.doing.state, "running");
});
test("failed verification and failed actions count and set the error", () => {
  const { m } = mk();
  let id = m.actionStarted("drag", ""); m.actionFinished(id, { ok: true, verification: { status: "failed", note: "no change" } });
  id = m.actionStarted("click", "x"); m.actionFinished(id, { ok: false, error: "permission-required" });
  const s = m.snapshot(base); assert.equal(s.progress.failed, 2); assert.match(s.error, /click: permission-required/);
  assert.equal(s.actions[0].state, "failed");
});
test("uncertain, cancelled and waiting-for-person are distinct", () => {
  const { m } = mk();
  let id = m.actionStarted("click", ""); m.actionFinished(id, { ok: true, verification: { status: "uncertain" } });
  id = m.actionStarted("keys", ""); m.actionFinished(id, { ok: false, error: "cancelled" });
  id = m.actionStarted("drag", ""); m.actionFinished(id, { ok: false, error: "user-is-using-the-computer" });
  const states = m.snapshot(base).actions.map(a => a.state);
  assert.deepEqual(states, ["waiting", "cancelled", "uncertain"]); assert.equal(m.snapshot(base).progress.failed, 0);
});
test("waiting and confirmation show as waiting, blocked and done come from the task", () => {
  const { m } = mk(); m.waitStarted("the page to load");
  assert.equal(m.snapshot(base).doing.text, "Waiting for the page to load"); m.waitEnded();
  assert.equal(m.snapshot({ ...base, confirming: true }).doing.text, "Waiting for your approval");
  assert.equal(m.snapshot({ ...base, task: { state: "blocked", note: "login" } }).doing.state, "failed");
  assert.equal(m.snapshot({ ...base, task: { state: "done" } }).doing.state, "ok");
});
test("keeps only the latest few actions, newest first, and reset clears everything", () => {
  const { m } = mk(); for (let i = 0; i < 10; i++) m.actionFinished(m.actionStarted("click", "t" + i), { ok: true, verification: { status: "verified" } });
  const s = m.snapshot(base); assert.equal(s.actions.length, 6); assert.equal(s.actions[0].target, "t9");
  m.reset(); assert.equal(m.snapshot(base).actions.length, 0); assert.equal(m.snapshot(base).progress.total, 0);
});
test("text is cleaned and capped, never raw", () => {
  const { m } = mk(); m.actionStarted("a\nb", "x".repeat(500));
  const a = m.snapshot(base).actions[0]; assert.equal(a.name, "a b"); assert.equal(a.target.length, 60);
});

test("main.js and the bar are wired to the real events, not hardcoded", () => {
  const fs = require("node:fs"), path = require("node:path");
  const main = fs.readFileSync(path.join(__dirname, "main.js"), "utf8"), bar = fs.readFileSync(path.join(__dirname, "agent-bar.js"), "utf8"), pre = fs.readFileSync(path.join(__dirname, "agent-bar-preload.js"), "utf8");
  assert.match(main, /statusModel\.actionStarted\(/); assert.match(main, /statusModel\.actionFinished\(id, result\)/);
  assert.match(main, /statusModel\.waitStarted\(reason\)/); assert.match(main, /lastStatus = buildStatus\(\)/); assert.doesNotMatch(main, /barSend\("agent:status"/); // kept for diagnostics, never sent to the capsule
  assert.match(main, /frames: telemetry\.snapshot\(\), task: taskState\.snapshot\(\)/);
  assert.doesNotMatch(pre, /onStatus/); assert.doesNotMatch(bar, /onStatus|status-panel|st-sees/);
  assert.doesNotMatch(bar, /status\s*=\s*\{\s*sees/); // no placeholder status object in the UI
});

test("a quiet model is described honestly, never as an invented request", () => {
  const { m, tick } = mk();
  const quiet = secs => m.snapshot({ ...base, task: { state: "working", objective: "x", lastActivityAt: 1000 } , }).doing;
  tick(5000); assert.match(m.snapshot({ ...base, task: { state: "working", lastActivityAt: 1000 } }).doing.text, /choosing the next step \(5s\)/);
  tick(30000); const d = m.snapshot({ ...base, task: { state: "working", lastActivityAt: 1000 } }).doing;
  assert.equal(d.state, "stale"); assert.match(d.text, /quiet for 35s/);
  assert.equal(m.snapshot({ connected: true, task: { state: "idle" } }).doing.text, "Ready for a task");
});
test("plan steps pass through with their status", () => {
  const { m } = mk();
  const s = m.snapshot({ ...base, task: { state: "working", plan: [{ text: "Open Notepad", status: "done" }, { text: "Type lines", status: "current" }, { text: "Save", status: "pending" }, { text: "x", status: "bogus" }] } });
  assert.deepEqual(s.plans.steps.map(x => x.status), ["done", "current", "pending", "pending"]);
});
