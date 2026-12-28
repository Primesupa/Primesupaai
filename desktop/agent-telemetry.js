"use strict";
// Counts how the agent is really performing: capture rate, frames handed to the model, frame age, action and verification times.
// Only numbers, tool names and short failure reasons are kept, in memory. Never screen contents, text typed, prompts or model output.

function createTelemetry({ now = Date.now, windowMs = 10000, keep = 40 } = {}) {
  let frames = [], tools = [], gaps = [], timeline = [], current = null, lastFailure = "";
  const reasons = {}, waits = {};
  const counts = { executed: 0, verified: 0, uncertain: 0, failed: 0, errors: 0, staleGuards: 0, retries: 0 };
  let started = now();
  const trim = list => { const cut = now() - windowMs * 6; while (list.length && list[0].at < cut) list.shift(); };
  const push = (type, name, ms, extra) => { timeline.push({ at: now(), type, name: String(name || "").slice(0, 30), ms: Math.round(ms || 0), ...(extra || {}) }); if (timeline.length > keep) timeline.shift(); };
  const avg = list => (list.length ? Math.round(list.reduce((sum, value) => sum + value, 0) / list.length) : null);
  const p95 = list => { if (!list.length) return null; const sorted = [...list].sort((a, b) => a - b); return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]; };
  const rate = (list, key) => { const cut = now() - windowMs; const recent = list.filter(item => item.at >= cut && (!key || item[key])); return Math.round(recent.length / (windowMs / 1000) * 10) / 10; };

  function frame(info) {
    const at = now(), capturedAt = Number(info && info.capturedAt) || at;
    frames.push({ at, seq: Number(info && info.seq) || 0, age: Math.max(0, at - capturedAt), captureMs: Number(info && info.captureMs) || 0, delivered: !(info && info.delivered === false) });
    trim(frames); push("frame", "frame", at - capturedAt);
  }
  function action(info) {
    const name = String(info && info.name || "action"), ms = Number(info && info.ms) || 0, verifyMs = Number(info && info.verifyMs) || 0;
    const status = String(info && info.status || "executed");
    tools.push({ at: now(), name, ms, verifyMs, status }); trim(tools);
    if (info && info.ok === false) { counts.errors++; const key = String(info.reason || "failed").slice(0, 40); reasons[key] = (reasons[key] || 0) + 1; lastFailure = String(info.reason || "failed").slice(0, 80); } else counts.executed++;
    if (status === "verified") counts.verified++;
    if (status === "uncertain") counts.uncertain++;
    if (status === "failed") { counts.failed++; lastFailure = String(info.reason || name + " left no visible change").slice(0, 80); }
    push("action", name, ms, { status });
    if (verifyMs) push("verify", name, verifyMs, { status });
    current = null;
  }
  function begin(name) { current = { name: String(name || "").slice(0, 30), at: now() }; }
  function gap(ms) { gaps.push({ at: now(), ms: Math.max(0, Number(ms) || 0) }); trim(gaps); push("model", "wait", ms); }
  function stale() { counts.staleGuards++; push("stale", "refresh", 0); }
  // Time spent waiting for something other than the model or the computer, such as the person using the mouse.
  function waited(reason, ms) { const key = String(reason || "other").slice(0, 30); waits[key] = (waits[key] || 0) + Math.max(0, Number(ms) || 0); push("wait", key, ms); }
  function retry() { counts.retries++; }
  function reset() { frames = []; tools = []; gaps = []; timeline = []; current = null; lastFailure = ""; for (const key of Object.keys(counts)) counts[key] = 0; for (const key of Object.keys(reasons)) delete reasons[key]; for (const key of Object.keys(waits)) delete waits[key]; started = now(); }

  function snapshot() {
    const last = frames[frames.length - 1];
    const recent = frames.filter(item => item.at >= now() - windowMs);
    return {
      sessionSeconds: Math.round((now() - started) / 1000),
      captureFps: rate(frames), deliveredFps: rate(frames, "delivered"),
      lastFrameAgeMs: last ? now() - last.at + last.age : null,
      frameAgeAvgMs: avg(recent.map(item => item.age)), frameAgeP95Ms: p95(recent.map(item => item.age)),
      captureMsAvg: avg(recent.map(item => item.captureMs).filter(Boolean)),
      modelWaitAvgMs: avg(gaps.map(item => item.ms)), actionMsAvg: avg(tools.map(item => item.ms)), verifyMsAvg: avg(tools.map(item => item.verifyMs).filter(Boolean)),
      counts: { ...counts }, currentAction: current ? current.name : "", lastFailure,
      successRate: counts.executed + counts.errors ? Math.round((counts.verified / (counts.executed + counts.errors)) * 100) : null,
      reasons: { ...reasons }, waitsMs: { ...waits }, timeline: timeline.slice(-12)
    };
  }

  // Says which part is the problem. Each line names a cause and the number behind it, so nothing is guessed.
  function diagnose() {
    const s = snapshot(), out = [];
    if (s.lastFrameAgeMs === null) out.push({ area: "frames", problem: "No frames have been captured yet." });
    else if (s.lastFrameAgeMs > 2000) out.push({ area: "stale-screenshots", problem: "The newest screenshot is " + (s.lastFrameAgeMs / 1000).toFixed(1) + " s old. The capture loop has stalled or the screen is not changing." });
    if (s.lastFrameAgeMs !== null && s.captureFps < 1) out.push({ area: "capture", problem: "Capture is under 1 frame/s, so the model will often see an old screen." });
    if (s.captureFps >= 1 && s.deliveredFps < s.captureFps * 0.6) out.push({ area: "delivery", problem: "Only " + s.deliveredFps + " of " + s.captureFps + " captured frames/s reached the live connection." });
    if (s.modelWaitAvgMs !== null && s.modelWaitAvgMs > 4000) out.push({ area: "model-slow", problem: "The model takes about " + (s.modelWaitAvgMs / 1000).toFixed(1) + " s to decide its next step (this includes you speaking)." });
    if (s.counts.errors) out.push({ area: "action-failed", problem: s.counts.errors + " action(s) failed to run. Most common: " + Object.entries(s.reasons).sort((a, b) => b[1] - a[1])[0][0] + "." });
    if (s.counts.failed) out.push({ area: "verification-failed", problem: s.counts.failed + " action(s) ran but did not produce the expected result." });
    if (s.counts.uncertain > s.counts.verified && s.counts.uncertain > 2) out.push({ area: "unverifiable", problem: "Most actions could not be confirmed. The agent should look before it reports." });
    for (const [reason, ms] of Object.entries(s.waitsMs)) if (ms > 3000) out.push({ area: "waiting", problem: "Spent " + (ms / 1000).toFixed(1) + " s waiting on: " + reason + "." });
    if (s.counts.staleGuards) out.push({ area: "stale-guard", problem: "A stale frame was refreshed " + s.counts.staleGuards + " time(s) before acting." });
    return out;
  }

  // Plain, honest wording for the person. "Frames delivered" means handed to the live connection; the model may sample fewer.
  function report() {
    const s = snapshot(), n = value => (value === null || value === undefined ? "none yet" : value);
    return [
      "Capture: " + s.captureFps + " frames/s taken here",
      "Delivered: " + s.deliveredFps + " frames/s handed to the model (it may look at fewer)",
      "Frame age: last " + n(s.lastFrameAgeMs) + " ms, average " + n(s.frameAgeAvgMs) + " ms, 95% under " + n(s.frameAgeP95Ms) + " ms",
      "Model wait: " + n(s.modelWaitAvgMs) + " ms between a result and its next step",
      "Actions: " + n(s.actionMsAvg) + " ms average, verification " + n(s.verifyMsAvg) + " ms",
      "Verified " + s.counts.verified + ", uncertain " + s.counts.uncertain + ", failed " + s.counts.failed + ", errors " + s.counts.errors + ", refreshed stale frames " + s.counts.staleGuards,
      ...diagnose().map(item => "Finding (" + item.area + "): " + item.problem),
      s.lastFailure ? "Last failure: " + s.lastFailure : "No failures recorded"
    ].join("\n");
  }
  return { frame, action, begin, gap, stale, waited, retry, reset, snapshot, diagnose, report };
}

module.exports = { createTelemetry };
