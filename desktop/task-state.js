"use strict";
// What the agent is doing, kept in the app instead of in the model's memory.
// States: idle (no task), working, waiting (for something outside its control), blocked, done.
// Two jobs: stop repeating the same failing action, and decide when a quiet model must be told that something changed.

function createTaskState({ now = Date.now } = {}) {
  let task = { state: "idle", objective: "", note: "", since: now() };
  let steps = [];
  let plan = [], completed = 0, planAsked = false;
  let lastActivityAt = now(), lastResultAt = 0, nudgesSinceActivity = 0, totalNudges = 0;
  const attempts = new Map();

  function set(info) {
    const allowed = ["working", "waiting", "blocked", "done"];
    const state = allowed.includes(info && info.state) ? info.state : task.state;
    const objective = info && typeof info.objective === "string" && info.objective.trim() ? info.objective.trim().slice(0, 300) : task.objective;
    if (info && Array.isArray(info.plan)) {
      const next = info.plan.map(item => String(item || "").replace(/[\r\n\t]+/g, " ").trim().slice(0, 90)).filter(Boolean).slice(0, 8);
      if (next.length) plan = next;
    }
    if (info && Number.isFinite(Number(info.completed))) completed = Math.max(0, Math.min(plan.length, Math.round(Number(info.completed))));
    if (state === "done") completed = plan.length;
    task = { state, objective, note: String(info && info.note || "").slice(0, 200), since: state === task.state ? task.since : now() };
    if (state === "done" || state === "blocked") { attempts.clear(); }
    touch();
    return snapshot();
  }
  function touch() { lastActivityAt = now(); nudgesSinceActivity = 0; }
  function resultSent() { lastResultAt = now(); lastActivityAt = now(); }
  function start(objective) { attempts.clear(); steps = []; plan = []; completed = 0; planAsked = false; totalNudges = 0; return set({ state: "working", objective }); }
  function clear() { task = { state: "idle", objective: "", note: "", since: now() }; steps = []; plan = []; completed = 0; planAsked = false; attempts.clear(); }

  // A signature says "the same action": the kind plus coarse coordinates, so a one-pixel shift is still the same attempt.
  function signature(kind, args) {
    const a = args && typeof args === "object" ? args : {};
    const bucket = value => (Number.isFinite(Number(value)) ? Math.round(Number(value) / 25) : "");
    return [kind, bucket(a.x), bucket(a.y), a.points && a.points[0] ? bucket(a.points[0].x) + "," + bucket(a.points[0].y) + ">" + bucket(a.points[a.points.length - 1].x) + "," + bucket(a.points[a.points.length - 1].y) : "", String(a.keys || a.text || a.window || "").slice(0, 30)].join("|");
  }
  // status: verified, uncertain, failed, executed, error. Verified clears the history for that action.
  function record(kind, args, status) {
    const key = signature(kind, args);
    steps.push({ at: now(), kind, status }); if (steps.length > 30) steps.shift();
    touch();
    if (status === "verified") { attempts.delete(key); return { repeat: 0, advice: "" }; }
    const count = (attempts.get(key) || 0) + 1; attempts.set(key, count);
    if (count >= 3) return { repeat: count, blocked: count >= 5, advice: advise(kind, count) };
    return { repeat: count, advice: "" };
  }
  function advise(kind, count) {
    const how = kind === "click" ? "If you clicked a piece and then its destination, drag the piece there instead. If you dragged, click the piece and then click the destination. " : kind === "drag" ? "Try clicking the object and then clicking its destination, or use the keyboard or a named control. " : "Use a different method. ";
    return "You have tried this same " + kind + " " + count + " times without a confirmed result. Do not repeat it. " + how + "Call look_now first and re-identify the target." + (count >= 5 ? " After this many attempts, tell the person what is blocking you instead of trying again." : "");
  }

  // Decides whether a quiet model needs to hear from the app. changed is how many cells differ from the picture at the last result.
  function watchdog({ changedCells = 0, quietMs = 0 } = {}) {
    const t = now();
    if (task.state !== "working" && task.state !== "waiting") return { nudge: false };
    if (totalNudges >= 25 || nudgesSinceActivity >= 3) return { nudge: false, reason: "limit" };
    const silent = t - lastActivityAt;
    if (silent < 6000) return { nudge: false };
    if (changedCells >= 20) {
      return { nudge: true, reason: "screen-changed", text: "[Supacactus monitor] The screen changed since your last action. Your task is still open: \"" + task.objective + "\" (" + task.state + "). Call look_now, work out what happened, and carry on. If the task is finished, call task_status with state done." };
    }
    if (task.state === "working" && silent >= Math.max(20000, quietMs)) {
      return { nudge: true, reason: "quiet", text: "[Supacactus monitor] You have been quiet for " + Math.round(silent / 1000) + " seconds and the task \"" + task.objective + "\" is not marked done. Call look_now and continue, or call task_status with state done or blocked. If you are waiting for something outside your control, call wait_for_change." };
    }
    return { nudge: false };
  }
  function nudged() { nudgesSinceActivity++; totalNudges++; lastActivityAt = now(); }
  // Plan steps with their state: the first `completed` steps are done, the next one is current, the rest are pending.
  function planView() { return plan.map((text, i) => ({ text, status: i < completed ? "done" : i === completed && task.state !== "done" ? "current" : "pending" })); }
  // True once, when the model has done real actions without declaring a plan, so the app can ask for one (once).
  function needsPlan() { if (plan.length || planAsked || task.state === "idle" || steps.length < 2) return false; planAsked = true; return true; }
  function snapshot() { return { ...task, plan: planView(), steps: steps.slice(-8), totalNudges, nudgesSinceActivity, lastActivityAt, lastResultAt }; }
  return { set, start, clear, record, needsPlan, touch, resultSent, watchdog, nudged, snapshot, signature };
}

module.exports = { createTaskState };
