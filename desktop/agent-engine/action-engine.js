"use strict";
// One place that performs every desktop action. Each action becomes a record with a lifecycle:
//   planned -> validated -> executing -> executed -> verifying -> verified | uncertain | failed      (or rejected / held / cancelled / stale)
// It is never reported as successful because an input call returned: "executed" only means the input was delivered. Only `verifyAction` evidence makes "verified".
// Cancellation is checked immediately before execution and again after it, and held keys and buttons are released on cancel, failure and shutdown.
const { verifyAction, mayRetry } = require("./verify");
const { isConsequential } = require("./gate");

const KINDS = new Set(["click", "doubleClick", "rightClick", "move", "drag", "drop", "scroll", "key", "keys", "type", "setText", "hold", "release", "shape", "art", "draw", "focus", "launch", "open", "close", "wait"]);
const NEEDS_POINT = new Set(["click", "doubleClick", "rightClick", "move", "scroll"]);
const NEEDS_POINTS = new Set(["drag", "drop"]);
const COORDINATE_KINDS = new Set([...NEEDS_POINT, ...NEEDS_POINTS, "shape", "art", "draw"]);
const finitePoint = p => p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)) && Number(p.x) >= 0 && Number(p.x) <= 1000 && Number(p.y) >= 0 && Number(p.y) <= 1000;

function validate(action) {
  const kind = String(action.kind || "");
  if (!KINDS.has(kind)) return { ok: false, error: "unknown-action", detail: kind.slice(0, 30) };
  const a = action.args || {};
  if (NEEDS_POINT.has(kind) && !(finitePoint(a) || finitePoint(a.point))) return { ok: false, error: "bad-coordinates", detail: "x and y must be between 0 and 1000" };
  if (NEEDS_POINTS.has(kind) && !(Array.isArray(a.points) && a.points.length >= 2 && a.points.every(finitePoint))) return { ok: false, error: "bad-coordinates", detail: "a drag needs at least two points between 0 and 1000" };
  if ((kind === "type" || kind === "setText") && (typeof a.text !== "string" || a.text.length > 4000)) return { ok: false, error: "bad-text" };
  if ((kind === "key" || kind === "keys") && (typeof a.keys !== "string" || !a.keys.trim() || a.keys.length > 60)) return { ok: false, error: "bad-keys" };
  if ((kind === "launch" || kind === "open") && !(typeof (a.name || a.app || a.url) === "string" && (a.name || a.app || a.url).trim())) return { ok: false, error: "bad-target" };
  return { ok: true };
}

function createActionEngine({ engine, gate, executor, observer, consent = null, now = Date.now, maxAgeMs = 2500, settleMs = 180 }) {
  let seq = 0, recordSeq = 0;
  const held = { keys: new Set(), buttons: new Set() };
  const ledger = [];

  async function releaseAll(reason) {
    const had = held.keys.size + held.buttons.size;
    held.keys.clear(); held.buttons.clear();
    let released = { ok: true };
    try { if (executor.release) released = await executor.release(reason) || released; } catch { released = { ok: false }; }
    return { had, ...released };
  }
  // Stop: everything held goes up. The engine's generation moves on, which also kills any action still waiting to start.
  engine.on(event => { if (event.type === "cancel") void releaseAll("cancel"); });

  function trackHeld(action) {
    const a = action.args || {};
    if (action.kind === "hold" && a.keys) for (const k of String(a.keys).split("+")) held.keys.add(k);
    if (action.kind === "hold" && a.button) held.buttons.add(a.button);
    if (action.kind === "release") { held.keys.clear(); held.buttons.clear(); }
  }

  async function attempt(action, record, attemptNo) {
    const generation = record.generation, cancelled = () => engine.generation !== generation || !engine.running;
    // --- validate
    const valid = validate(action);
    if (!valid.ok) return finish(record, "rejected", { error: valid.error, detail: valid.detail });
    record.status = "validated"; record.times.validatedAt = now();
    // --- a coordinate action needs a fresh observation of the screen it was planned on
    if (COORDINATE_KINDS.has(action.kind)) {
      const ref = action.frame;
      if (!ref || !engine.isFresh(ref, maxAgeMs)) {
        const confirmed = observer && observer.revalidate ? await observer.revalidate(action) : false;
        if (!confirmed) return finish(record, "stale", { error: "stale-observation", note: "The screen may have changed since this was planned. Look again, then decide." });
      }
      if (observer && observer.sameWindow && !(await observer.sameWindow(action.boundWindow))) return finish(record, "stale", { error: "window-changed", note: "The foreground window is not the one this was planned for. Look again." });
    }
    // --- consequential actions wait for the person
    const args = action.args || {};
    let authorized = action.authorized === true;
    if (!authorized && isConsequential(action.kind, args) && consent) { try { authorized = (await consent(action)) === true; } catch { authorized = false; } }
    // --- last check before anything happens
    if (cancelled()) return finish(record, "cancelled", { error: "cancelled" });
    const verdict = gate.check({
      key: { run: action.runId || String(record.taskId), revision: engine.planRevision, seq: action.seq || ++seq + attemptNo * 1000 }, actionGeneration: generation, currentGeneration: engine.generation,
      actionDom: action.dom || 0, ready: action.ready !== false, tool: action.kind, args, boundWindow: action.boundWindow, currentWindow: engine.snapshot().foreground, authorized
    });
    if (!verdict.allow) return finish(record, verdict.kind === "stale-generation" ? "cancelled" : verdict.kind === "duplicate" ? "rejected" : "held", { error: verdict.kind, note: verdict.reason });
    // --- execute
    record.status = "executing"; record.times.startedAt = now(); trackHeld(action);
    engine.transition("acting", action.kind);
    let out;
    try { out = await executor.execute(action, { isCancelled: cancelled }); } catch (error) { out = { ok: false, error: "executor-exception", detail: String(error && error.message || error).slice(0, 120) }; }
    record.times.executedAt = now();
    if (cancelled()) { await releaseAll("cancelled-mid-action"); return finish(record, "cancelled", { error: "cancelled" }); }
    if (!out || out.ok !== true) { await releaseAll("action-failed"); return finish(record, "failed", { error: out && out.error || "action-failed", detail: out && out.detail }); }
    record.status = "executed"; record.result = { ok: true };
    // --- verify with a NEWER frame
    record.status = "verifying"; engine.transition("verifying", action.kind);
    const planned = action.frame || engine.frame;
    let evidence = {};
    try { evidence = observer && observer.afterAction ? await observer.afterAction(action, { settleMs, isCancelled: cancelled, planned }) || {} : {}; } catch { evidence = {}; }
    if (cancelled()) { await releaseAll("cancelled-while-verifying"); return finish(record, "cancelled", { error: "cancelled" }); }
    const check = verifyAction({ action: { kind: action.kind, ...args }, beforeFrame: planned, afterFrame: evidence.frame, diff: evidence.diff, uia: evidence.uia, expect: action.expect || {}, sample: evidence.sample });
    record.verification = { status: check.status, reason: check.reason, evidence: check.evidence, level: check.level, frame: evidence.frame && evidence.frame.id || null };
    return finish(record, check.status, {});
  }

  function finish(record, status, extra) {
    record.status = status; record.times.finishedAt = now(); Object.assign(record, extra || {});
    record.ok = status === "verified";
    engine.recordAction(record); ledger.push(record); if (ledger.length > 300) ledger.shift();
    return record;
  }

  async function run(action) {
    const record = {
      id: "a" + (++recordSeq), taskId: engine.snapshot().taskId, kind: action.kind, target: String(action.target || (action.args && (action.args.targetName || action.args.name)) || "").slice(0, 80),
      frame: action.frame ? action.frame.id : null, generation: engine.generation, preconditions: [], status: "planned", times: { plannedAt: now() }, attempts: 1
    };
    record.preconditions = [COORDINATE_KINDS.has(action.kind) ? "fresh-frame" : "", action.boundWindow ? "same-window" : "", "not-cancelled"].filter(Boolean);
    let done = await attempt(action, record, 0);
    // A failed, idempotent, non-consequential action may be tried once more. Never after uncertain, and never a consequential one.
    if (done.status === "failed" && mayRetry({ kind: action.kind }, { status: "failed" }, done.attempts, isConsequential(action.kind, action.args || {}))) {
      const second = { ...record, id: record.id + "r", status: "planned", times: { plannedAt: now() }, attempts: 2, generation: engine.generation };
      done = await attempt({ ...action, seq: undefined }, second, 1);
    }
    return done;
  }
  return { run, releaseAll, validate, held: () => ({ keys: [...held.keys], buttons: [...held.buttons] }), ledger: () => ledger.slice(), KINDS };
}
module.exports = { createActionEngine, validate, KINDS };
