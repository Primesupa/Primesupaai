"use strict";
// The single source of truth for one Supacactus task. Everything that wants to know "what is the agent doing right now" asks this object, and every
// change goes through an explicit, typed transition. (Concept: BUA Dive's AgentHarness state + SteeringHub, re-implemented for Electron.)
//
//   idle -> observing -> planning -> acting -> verifying -> (observing | waiting | completed | uncertain | failed)
//   any running state -> paused / interrupted ; interrupted -> idle
//
// Ownership: only one task runs at a time. A second start is refused (the caller steers the running task instead), so two loops can never
// drive the desktop at once. `cancelGeneration` advances on every stop; anything stamped with an older generation is dead and must not act.

const STATES = Object.freeze(["idle", "observing", "planning", "acting", "verifying", "waiting", "paused", "interrupted", "completed", "uncertain", "failed"]);
const RUNNING = new Set(["observing", "planning", "acting", "verifying", "waiting", "paused"]);
const FINAL = new Set(["completed", "uncertain", "failed", "interrupted"]);
const ALLOWED = {
  idle: ["observing", "planning", "acting"],
  observing: ["planning", "acting", "verifying", "waiting", "paused", "interrupted", "completed", "uncertain", "failed"],
  planning: ["acting", "observing", "waiting", "paused", "interrupted", "completed", "uncertain", "failed"],
  acting: ["verifying", "observing", "planning", "paused", "interrupted", "failed", "uncertain"],
  verifying: ["observing", "planning", "acting", "waiting", "paused", "interrupted", "completed", "uncertain", "failed"],
  waiting: ["observing", "planning", "acting", "verifying", "paused", "interrupted", "completed", "uncertain", "failed"],
  paused: ["observing", "planning", "acting", "verifying", "waiting", "interrupted", "failed"],
  interrupted: ["idle", "observing"],
  completed: ["idle"], uncertain: ["idle"], failed: ["idle"]
};

function createEngine({ now = Date.now, history = 200 } = {}) {
  let state = "idle", taskSeq = 0, requestSeq = 0, frameSeq = 0;
  let cancelGeneration = 0, intentGeneration = 0, planRevision = 0;
  let task = null, frame = null, foreground = null, activeRequest = null, resumeState = "observing";
  const pending = [], completed = [], failed = [], queued = [], corrections = [], log = [], listeners = new Set();

  function emit(type, data = {}) {
    const event = Object.freeze({ type, at: now(), state, task: task ? task.id : 0, generation: cancelGeneration, ...data });
    log.push(event); if (log.length > history) log.shift();
    for (const fn of listeners) { try { fn(event); } catch { /* a listener must never break the engine */ } }
    return event;
  }
  function transition(to, reason = "") {
    if (!STATES.includes(to)) throw new Error("unknown state " + to);
    if (to === state) return true;
    if (!(ALLOWED[state] || []).includes(to)) { emit("transition-refused", { from: state, to, reason }); return false; }
    const from = state; state = to;
    emit("state", { from, to, reason });
    return true;
  }

  function startTask(objective, options = {}) {
    const text = String(objective || "").trim().slice(0, 1000);
    if (!text) return { ok: false, error: "empty-objective" };
    if (RUNNING.has(state)) return { ok: false, error: "task-running", taskId: task.id, note: "Steer the running task instead of starting another." };
    if (FINAL.has(state)) state = "idle";
    task = { id: ++taskSeq, objective: text, original: text, startedAt: now(), source: options.source || "user", generation: cancelGeneration };
    pending.length = 0; completed.length = 0; failed.length = 0; corrections.length = 0;
    planRevision++; emit("task-start", { objective: text });
    transition("observing", "task started");
    return { ok: true, taskId: task.id, generation: cancelGeneration };
  }

  // A new instruction while a task runs reaches THIS task. It never starts a second loop.
  function steer(event) {
    const kind = event && event.kind;
    if (!task || !RUNNING.has(state)) return { ok: false, error: "no-active-task" };
    switch (kind) {
      case "stop": case "cancel": return { ok: true, ...cancel(kind === "stop" ? "stopped by the person" : "cancelled") };
      case "pause": if (state === "paused") return { ok: true, state }; resumeState = state === "acting" ? "observing" : state; transition("paused", "paused by the person"); return { ok: true, state };
      case "resume": if (state !== "paused") return { ok: false, error: "not-paused" }; transition(resumeState === "paused" ? "observing" : resumeState, "resumed"); return { ok: true, state };
      case "correct": { const text = String(event.text || "").trim().slice(0, 500); if (!text) return { ok: false, error: "empty" }; corrections.push({ text, at: now() }); if (corrections.length > 20) corrections.shift(); intentGeneration++; planRevision++; pending.length = 0; emit("corrected", { text }); return { ok: true, intentGeneration }; }
      case "replace": { const text = String(event.text || "").trim().slice(0, 1000); if (!text) return { ok: false, error: "empty" }; task = { ...task, objective: text, replacedAt: now() }; corrections.length = 0; intentGeneration++; planRevision++; pending.length = 0; emit("replaced", { objective: text }); return { ok: true, intentGeneration }; }
      case "queue": { const text = String(event.text || "").trim().slice(0, 1000); if (!text) return { ok: false, error: "empty" }; if (queued.length >= 5) return { ok: false, error: "queue-full" }; queued.push({ text, at: now() }); emit("queued", { text }); return { ok: true, queued: queued.length }; }
      default: return { ok: false, error: "unknown-steer" };
    }
  }

  // Stop: the generation moves on, so every plan, model reply and action stamped with the old one is dead. Returns what was dropped.
  function cancel(reason = "cancelled") {
    cancelGeneration++; planRevision++; intentGeneration++;
    const dropped = pending.length + (activeRequest ? 1 : 0);
    pending.length = 0; queued.length = 0;
    const request = activeRequest; activeRequest = null;
    emit("cancel", { reason, dropped });
    if (RUNNING.has(state)) { state = "interrupted"; emit("state", { from: "running", to: "interrupted", reason }); }
    return { generation: cancelGeneration, dropped, abortedRequest: request ? request.id : 0 };
  }
  function finish(outcome, reason = "") {
    if (!["completed", "uncertain", "failed"].includes(outcome)) throw new Error("bad outcome");
    if (!RUNNING.has(state)) return false;
    transition(outcome, reason);
    emit("task-end", { outcome, reason });
    return true;
  }
  function release() { if (FINAL.has(state)) { state = "idle"; task = null; activeRequest = null; emit("idle"); } return state; }

  // Frames: every observation carries an id, a monotonic sequence and a time. A newer frame makes older ones stale.
  function noteFrame(info = {}) {
    frame = { id: "f" + (++frameSeq), seq: frameSeq, at: Number.isFinite(info.at) ? info.at : now(), window: info.window || null, hash: info.hash || "", source: info.source || "capture" };
    if (info.window) foreground = info.window;
    emit("frame", { frame: frame.id }); return frame;
  }
  const isFresh = (ref, maxAgeMs = 2500) => Boolean(frame && ref && ref.seq === frame.seq && now() - frame.at <= maxAgeMs);
  const isNewerThan = (ref) => Boolean(frame && ref && frame.seq > ref.seq && frame.at >= ref.at);

  // Model requests are tokens: a reply is only acted on if its token is still current (same cancel and intent generation).
  function beginRequest() { activeRequest = { id: ++requestSeq, generation: cancelGeneration, intent: intentGeneration, revision: planRevision, at: now() }; emit("request", { request: activeRequest.id }); return { ...activeRequest }; }
  const isCurrent = token => Boolean(token && token.generation === cancelGeneration && token.intent === intentGeneration && RUNNING.has(state) && state !== "paused");
  function endRequest(token) { if (activeRequest && token && activeRequest.id === token.id) activeRequest = null; }

  function recordAction(record) { (record.status === "failed" ? failed : completed).push(record); if (completed.length > 200) completed.shift(); if (failed.length > 50) failed.shift(); }
  function setPending(list) { pending.length = 0; pending.push(...list); }

  return {
    startTask, steer, cancel, finish, release, transition, noteFrame, beginRequest, endRequest, isCurrent, isFresh, isNewerThan, recordAction, setPending,
    on: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    setForeground: w => { foreground = w || null; },
    takeQueued: () => queued.shift() || null,
    get state() { return state; }, get generation() { return cancelGeneration; }, get intentGeneration() { return intentGeneration; },
    get planRevision() { return planRevision; }, get running() { return RUNNING.has(state); }, get frame() { return frame; },
    snapshot: () => ({
      state, taskId: task ? task.id : 0, objective: task ? task.objective : "", original: task ? task.original : "", corrections: corrections.map(c => c.text),
      cancelGeneration, intentGeneration, planRevision, foreground, frame: frame && { id: frame.id, seq: frame.seq, at: frame.at }, activeRequest: activeRequest && activeRequest.id || 0,
      pending: pending.length, completed: completed.length, failed: failed.length, queued: queued.length
    }),
    events: () => log.slice()
  };
}
module.exports = { createEngine, STATES, RUNNING };
