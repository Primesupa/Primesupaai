"use strict";
// Tracks whether the app is really waiting for the model. A request goes out when text or a tool result is sent to it, and ends when the
// model answers (speaks or calls a tool). Four states: active (answer expected), slow, timed-out, and idle (nothing is pending).
// Idle with an open task is a different thing from a pending request, and the panel says which one it is.

function createModelWait({ now = Date.now, slowMs = 8000, timeoutMs = 45000 } = {}) {
  let pending = null, lastResponseAt = 0, requests = 0, responses = 0, timeouts = 0, flagged = false;
  function requested(kind) {
    if (!pending) { pending = { kind: String(kind || "request").slice(0, 16), at: now() }; flagged = false; }
    requests++;
  }
  function responded() { pending = null; flagged = false; lastResponseAt = now(); responses++; }
  function reset() { pending = null; lastResponseAt = 0; requests = 0; responses = 0; timeouts = 0; flagged = false; }
  function state({ taskOpen = false } = {}) {
    if (!pending) return { state: "idle", taskOpen: Boolean(taskOpen), waitedMs: 0, kind: "", sinceResponseMs: lastResponseAt ? now() - lastResponseAt : null };
    const waitedMs = now() - pending.at;
    let s = "active";
    if (waitedMs >= timeoutMs) { s = "timed-out"; if (!flagged) { flagged = true; timeouts++; } } else if (waitedMs >= slowMs) s = "slow";
    return { state: s, taskOpen: Boolean(taskOpen), waitedMs, kind: pending.kind, sinceResponseMs: lastResponseAt ? now() - lastResponseAt : null };
  }
  const counts = () => ({ requests, responses, timeouts });
  return { requested, responded, reset, state, counts };
}

module.exports = { createModelWait };
