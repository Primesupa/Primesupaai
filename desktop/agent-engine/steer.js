"use strict";
// Real-time steering. While Supacactus is working, anything the person says or types lands here first. It is classified, ordered by priority
// (Stop never waits behind anything else) and applied to the ONE running task. (Concept: BUA Dive's SteeringHub / ControlPriority / SteerSignal.)
const PRIORITY = Object.freeze({ emergencyStop: 0, correction: 1, execution: 2, observation: 3, verification: 4, memory: 5 });

const STOP = /^(?:(?:please\s+)?(?:stop|halt|cancel|abort|quit|enough|never\s*mind|nevermind)(?:\s+(?:that|it|this|now|everything|doing that|please))?|stop\s+doing\s+(?:that|this)|don'?t\s+(?:continue|do\s+that|do\s+it)|that'?s\s+enough)[.!]*$/i;
const PAUSE = /^(?:please\s+)?(?:pause|hold\s+on|hold\s+up|wait(?:\s+a\s+(?:sec|second|moment|minute))?|one\s+sec(?:ond)?)[.!]*$/i;
const RESUME = /^(?:please\s+)?(?:resume|continue|go\s+on|carry\s+on|keep\s+going|go\s+ahead)[.!]*$/i;
const REPLACE = /^(?:forget\s+(?:the\s+)?(?:previous|last|that|everything)(?:\s+instruction)?[,.:\s-]*|scrap\s+that[,.:\s-]*|instead[,:\s-]+|new\s+task[,:\s-]*|never\s*mind[,.:\s-]+)(.+)$/i;
const CORRECT = /^(?:actually|wait|no|not that|make (?:it|that|the)|change (?:it|that|the)|use|but|also make|rather|i meant|i mean)\b(.+)?/i;
const APPEND = /^(?:after\s+(?:that|this)|then|and\s+then|afterwards|when\s+(?:you'?re\s+)?done|next)[,:\s-]*(.+)$/i;

// -> { kind: "stop"|"pause"|"resume"|"replace"|"correct"|"queue"|"none", text, priority }
function classify(raw) {
  const text = String(raw || "").trim().replace(/\s+/g, " ").slice(0, 1000);
  if (!text) return { kind: "none", text: "", priority: PRIORITY.memory };
  if (STOP.test(text)) return { kind: "stop", text, priority: PRIORITY.emergencyStop };
  if (PAUSE.test(text)) return { kind: "pause", text, priority: PRIORITY.correction };
  if (RESUME.test(text)) return { kind: "resume", text, priority: PRIORITY.correction };
  let m = REPLACE.exec(text); if (m && m[1] && m[1].trim()) return { kind: "replace", text: m[1].trim(), priority: PRIORITY.correction };
  m = APPEND.exec(text); if (m && m[1] && m[1].trim()) return { kind: "queue", text: m[1].trim(), priority: PRIORITY.correction };
  if (CORRECT.test(text)) return { kind: "correct", text, priority: PRIORITY.correction };
  // Anything else said mid-task is treated as a correction of the current work, never as a second task.
  return { kind: "correct", text, priority: PRIORITY.correction };
}

function createSteerHub({ engine, onStop = () => {}, now = Date.now }) {
  const inbox = [];
  const record = [];
  function push(event) {
    const c = typeof event === "string" ? classify(event) : { ...classify(event.text), ...event };
    if (c.kind === "none") return { ok: false, error: "empty" };
    inbox.push({ ...c, at: now(), seq: inbox.length + 1 });
    inbox.sort((a, b) => a.priority - b.priority || a.at - b.at);
    // Applied at once, highest priority first (Stop before anything else). A correction must invalidate a plan that is still being generated,
    // so it cannot wait for the next turn of the loop.
    return drain()[0] || { ok: true };
  }
  function drain() {
    const results = [];
    while (inbox.length) {
      const item = inbox.shift();
      const kind = item.kind === "stop" ? "stop" : item.kind;
      const result = engine.running ? engine.steer({ kind, text: item.text }) : { ok: false, error: "no-active-task" };
      if (kind === "stop" && result.ok) { try { onStop(result); } catch { /* releasing inputs must not throw into the hub */ } }
      record.push({ kind, ok: Boolean(result.ok), at: item.at }); if (record.length > 50) record.shift();
      results.push({ kind, ...result });
    }
    return results;
  }
  return { push, drain, pending: () => inbox.length, history: () => record.slice() };
}
module.exports = { classify, createSteerHub, PRIORITY };
