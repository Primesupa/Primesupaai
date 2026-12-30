"use strict";
// The live status the Supacactus panel shows. Every field comes from a real event in the agent (an action starting or finishing,
// a wait, the task state the model declared, or the frame counters), and nothing is invented here.
// Only tool names, short window titles and short reasons are kept, in memory. Never typed text, prompts, or screen contents.

const STATES = ["running", "waiting", "ok", "sent", "uncertain", "failed", "cancelled"];

function createStatusModel({ now = Date.now, keep = 6 } = {}) {
  let seq = 0, actions = [], waiting = null, lastError = "", counts = { ok: 0, sent: 0, uncertain: 0, failed: 0 };

  const clean = (value, max) => String(value === undefined || value === null ? "" : value).replace(/[\r\n\t]+/g, " ").slice(0, max);
  const trim = () => { if (actions.length > keep) actions = actions.slice(-keep); };

  function actionStarted(name, target) {
    const id = ++seq;
    actions.push({ id, name: clean(name, 24) || "action", target: clean(target, 60), state: "running", detail: "", startedAt: now(), ms: 0 });
    trim();
    return id;
  }
  // result: { ok, error, verification:{status,note} } as returned to the model.
  function actionFinished(id, result) {
    const item = actions.find(entry => entry.id === id);
    if (!item) return;
    const r = result && typeof result === "object" ? result : {};
    const status = r.verification && r.verification.status;
    item.ms = Math.max(0, now() - item.startedAt);
    if (r.ok === true) {
      // "ok" means the screen check confirmed the result. An action that was only sent and not checked is "sent", and is never counted as verified.
      item.state = status === "failed" ? "failed" : status === "uncertain" ? "uncertain" : status === "verified" ? "ok" : "sent";
      item.detail = clean(status || "executed", 20);
      if (item.state === "failed") lastError = clean(item.name + ": " + (r.verification && r.verification.note || "no visible change"), 120);
    } else {
      item.state = r.error === "cancelled" ? "cancelled" : r.error === "user-is-using-the-computer" ? "waiting" : "failed";
      item.detail = clean(r.error || "failed", 40);
      if (item.state === "failed") lastError = clean(item.name + ": " + (r.error || "failed") + (r.detail ? " (" + r.detail + ")" : ""), 240);
    }
    if (item.state === "ok") counts.ok++; else if (item.state === "sent") counts.sent++; else if (item.state === "uncertain") counts.uncertain++; else if (item.state === "failed") counts.failed++;
  }
  // The newest action that has finished, and whether anything is still running. Used to decide if a task may be called done.
  function lastFinished() {
    const finished = actions.filter(entry => entry.state !== "running");
    const last = finished[finished.length - 1];
    return { running: actions.some(entry => entry.state === "running"), state: last ? last.state : "", at: last ? last.startedAt + last.ms : 0, verified: counts.ok };
  }
  function waitStarted(reason) { waiting = { reason: clean(reason, 80), since: now() }; }
  function waitEnded() { waiting = null; }
  function clearError() { lastError = ""; }
  function reset() { actions = []; waiting = null; lastError = ""; counts = { ok: 0, sent: 0, uncertain: 0, failed: 0 }; }

  // frames: telemetry snapshot. task: task-state snapshot. windowName: front window the agent is working in.
  function snapshot({ frames, task, windowName, connected, confirming, model } = {}) {
    const f = frames || {}, t = task || {};
    const running = actions.find(entry => entry.state === "running") || null;
    const age = Number.isFinite(f.lastFrameAgeMs) ? Math.round(f.lastFrameAgeMs) : null;
    let sees;
    if (!connected) sees = { state: "off", text: "Not connected yet" };
    else if (age === null) sees = { state: "none", text: "No frame captured yet" };
    else if (age > 2500) sees = { state: "stale", text: "Last frame is " + (age / 1000).toFixed(1) + "s old" };
    else sees = { state: "live", text: (clean(windowName, 60) ? clean(windowName, 60) + " · " : "") + (f.deliveredFps || 0) + " frames/s sent" };
    let doing;
    if (confirming) doing = { state: "waiting", text: "Waiting for your approval" };
    else if (running) doing = { state: "running", text: running.name + (running.target ? " · " + running.target : "") };
    else if (waiting) doing = { state: "waiting", text: "Waiting for " + waiting.reason };
    else if (t.state === "done") doing = { state: "ok", text: "Task completed" };
    else if (t.state === "blocked") doing = { state: "failed", text: "Blocked" + (t.note ? ": " + clean(t.note, 100) : "") };
    else if (model && model.state && model.state !== "idle") {
      const secs = Math.round((model.waitedMs || 0) / 1000);
      if (model.state === "active") doing = { state: "waiting", text: "Waiting for the model (" + secs + "s)" };
      else if (model.state === "slow") doing = { state: "stale", text: "The model is slow: " + secs + "s so far" };
      else doing = { state: "failed", text: "No reply from the model for " + secs + "s. The app will prompt it again." };
    } else if (model && model.state === "idle" && (t.state === "working" || t.state === "waiting")) {
      doing = { state: "idle", text: "Agent idle: no request is pending but the task is still open" };
    } else if (!model && (t.state === "working" || t.state === "waiting")) {
      // Without request tracking the app can only infer from silence.
      const quiet = Math.max(0, Math.round((now() - (Number(t.lastActivityAt) || now())) / 1000));
      doing = quiet < 20 ? { state: "waiting", text: quiet < 3 ? "Working" : "Model is choosing the next step (" + quiet + "s)" } : { state: "stale", text: "Model quiet for " + quiet + "s. The app will prompt it." };
    } else doing = { state: "idle", text: connected ? "Ready for a task" : "" };
    const total = counts.ok + counts.sent + counts.uncertain + counts.failed;
    return {
      sees,
      understands: { objective: clean(t.objective, 160), taskState: clean(t.state || "idle", 10) },
      plans: { steps: Array.isArray(t.plan) ? t.plan.slice(0, 8).map(step => ({ text: clean(step.text, 90), status: step.status === "done" || step.status === "current" ? step.status : "pending" })) : [], text: clean(t.note, 160), source: "declared by the model" },
      doing,
      actions: actions.slice().reverse().map(({ id, name, target, state, detail, ms }) => ({ id, name, target, state, detail, ms })),
      progress: { total, verified: counts.ok, sent: counts.sent, uncertain: counts.uncertain, failed: counts.failed },
      error: lastError || (model && model.state === "timed-out" ? "The model did not reply within " + Math.round((model.waitedMs || 0) / 1000) + "s." : "")
    };
  }
  return { actionStarted, actionFinished, lastFinished, waitStarted, waitEnded, clearError, reset, snapshot, STATES };
}

module.exports = { createStatusModel };
