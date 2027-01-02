"use strict";
// The session: what happened, kept compact and safe, so a task can continue after another model turn, a correction, or a restart.
// (Concept: BUA Dive's session_chain.rs + session_recall.rs + memory recall.) Text typed into protected fields is stored as [hidden]; screen contents are not stored.
const SECRET_FIELD = /pass(word|code)?|secret|token|api[-_ ]?key|otp|pin\b|cvv|card number|credential/i;
const clip = (s, n) => { const t = String(s == null ? "" : s).replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };

function redactAction(action) {
  const a = action.args || {};
  const secret = a.protected === true || SECRET_FIELD.test(String(a.targetName || a.field || a.label || ""));
  const text = (action.kind === "type" || action.kind === "setText") ? (secret ? "[hidden]" : clip(a.text, 80)) : undefined;
  return { kind: action.kind, target: clip(action.target || a.targetName || a.name || "", 60), ...(text !== undefined ? { text } : {}), status: action.status, reason: clip(action.verification && action.verification.reason || action.error || "", 60) };
}

// store: { read() -> object|null, write(object) }
function createSessionChain({ store, now = Date.now, maxTurns = 40, maxActionsPerTurn = 40 }) {
  let data = null;
  function fresh() { return { version: 1, id: "s" + now().toString(36), createdAt: now(), turns: [], corrections: [], handoff: "", current: null }; }
  function load() {
    try { const d = store.read(); data = d && d.version === 1 && Array.isArray(d.turns) ? d : fresh(); } catch { data = fresh(); }
    // A turn that was still running when the app closed is marked interrupted: it can be offered for resuming, never assumed finished.
    if (data.current && data.current.status === "running") { data.current.status = "interrupted"; data.current.endedAt = now(); data.turns.push(data.current); data.current = null; save(); }
    return data;
  }
  function save() { try { store.write(data); } catch { /* persistence is best effort */ } }
  const ensure = () => data || load();

  function begin(request, { taskId = 0 } = {}) {
    ensure();
    if (data.current) end("replaced");
    data.current = { taskId, request: clip(request, 300), startedAt: now(), status: "running", actions: [], notes: [], corrections: [], reply: "" };
    save(); return data.current;
  }
  function action(record) { ensure(); if (!data.current) return; data.current.actions.push(redactAction(record)); if (data.current.actions.length > maxActionsPerTurn) data.current.actions.shift(); save(); }
  function correction(text) { ensure(); const c = { text: clip(text, 200), at: now() }; data.corrections.push(c); if (data.corrections.length > 20) data.corrections.shift(); if (data.current) data.current.corrections.push(c.text); save(); }
  function note(text) { ensure(); if (data.current) { data.current.notes.push(clip(text, 160)); if (data.current.notes.length > 10) data.current.notes.shift(); save(); } }
  function end(status, reply = "") {
    ensure(); if (!data.current) return null;
    const turn = { ...data.current, status, reply: clip(reply, 240), endedAt: now() }; data.turns.push(turn); data.current = null;
    if (data.turns.length > maxTurns) data.turns.splice(0, data.turns.length - maxTurns);
    data.handoff = handoffOf(turn); save(); return turn;
  }
  function handoffOf(turn) {
    const done = turn.actions.filter(a => a.status === "verified").length, bad = turn.actions.filter(a => a.status === "failed").length, unsure = turn.actions.filter(a => a.status === "uncertain").length;
    return clip("Request: " + turn.request + ". Outcome: " + turn.status + ". " + done + " verified, " + unsure + " uncertain, " + bad + " failed. " + (turn.corrections.length ? "Corrections: " + turn.corrections.join("; ") + ". " : "") + (turn.reply ? "Said: " + turn.reply : ""), 500);
  }
  // Compact context for the next model request: the objective, what was done, what went wrong, corrections. Never screenshots.
  function context({ maxActions = 12 } = {}) {
    ensure(); const cur = data.current, last = data.turns[data.turns.length - 1];
    return {
      objective: cur ? cur.request : "", corrections: cur ? cur.corrections : [], recent: cur ? cur.actions.slice(-maxActions) : [],
      problems: cur ? cur.actions.filter(a => a.status === "failed" || a.status === "uncertain").slice(-5) : [], handoff: data.handoff, previous: last ? { request: last.request, status: last.status } : null
    };
  }
  // "Do what I said before": the most recent earlier requests that share words with the query, BM25-lite.
  function recall(query, limit = 3) {
    ensure(); const terms = String(query || "").toLowerCase().match(/[a-z0-9]{3,}/g) || []; if (!terms.length) return [];
    const docs = data.turns.map(t => ({ t, words: (t.request + " " + t.reply).toLowerCase().match(/[a-z0-9]{3,}/g) || [] }));
    const avg = docs.reduce((s, d) => s + d.words.length, 0) / (docs.length || 1) || 1;
    const df = term => docs.filter(d => d.words.includes(term)).length;
    return docs.map(d => ({ t: d.t, score: terms.reduce((s, term) => { const tf = d.words.filter(w => w === term).length; if (!tf) return s; const idf = Math.log(1 + (docs.length - df(term) + 0.5) / (df(term) + 0.5)); return s + idf * tf * 2.2 / (tf + 1.2 * (0.25 + 0.75 * d.words.length / avg)); }, 0) }))
      .filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map(x => ({ request: x.t.request, status: x.t.status, reply: x.t.reply }));
  }
  function resumable() { ensure(); const last = data.turns[data.turns.length - 1]; return last && last.status === "interrupted" ? { request: last.request, done: last.actions.filter(a => a.status === "verified").length } : null; }
  function clear() { data = fresh(); save(); }
  return { load, begin, action, correction, note, end, context, recall, resumable, clear, snapshot: () => JSON.parse(JSON.stringify(ensure())) };
}
module.exports = { createSessionChain, redactAction };
