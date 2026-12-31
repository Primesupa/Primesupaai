"use strict";
// Supacactus never speaks. Everything it wants the person to know goes through this hub as a structured event:
// { id, text, category, priority, ts, ttlMs (0 = stays until dismissed), ack (acknowledgement required), diag (reference into diagnostics) }.
// The hub decides what is worth showing (priority, duplicates, one bubble at a time). It never reads model output to decide that:
// callers name the category, and only short user-facing text is kept. Technical detail stays in diagnostics under `diag`.

const PRIORITY = Object.freeze({ HIGH: "high", NORMAL: "normal", LOW: "low" });
const CATEGORIES = Object.freeze({
  permission: PRIORITY.HIGH, security: PRIORITY.HIGH, intervention: PRIORITY.HIGH, question: PRIORITY.HIGH, blocked: PRIORITY.HIGH, critical: PRIORITY.HIGH,
  answer: PRIORITY.NORMAL, error: PRIORITY.NORMAL, discovery: PRIORITY.NORMAL, approach: PRIORITY.NORMAL, explanation: PRIORITY.NORMAL, completion: PRIORITY.NORMAL,
  commentary: PRIORITY.LOW
});
const MAX_TEXT = 220, MAX_ANSWER = 600, MAX_QUEUE = 4, MAX_LOG = 60, REPEAT_QUIET_MS = 30000;

function createCommHub({ now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout, onChange = () => {} } = {}) {
  let seq = 0, current = null, queue = [], timer = null;
  const recentlyClosed = new Map(); // key -> time, so a dismissed issue does not pop straight back
  const log = [];
  const counts = { shown: 0, suppressedLow: 0, duplicate: 0, updated: 0, queued: 0, dismissed: 0, acknowledged: 0, resolved: 0, expired: 0, rejected: 0 };

  const cleanText = (value, max = MAX_TEXT) => String(value === undefined || value === null ? "" : value).replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  const norm = text => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const keyOf = (category, text) => category + ":" + norm(text).slice(0, 80);
  const record = (id, category, priority, outcome, diag) => { log.push({ id, category, priority, outcome, diag: diag || "", at: now() }); if (log.length > MAX_LOG) log.shift(); };
  // What the overlay is allowed to see. The renderer never gets the diagnostic reference or timers.
  const view = event => event && { id: event.id, text: event.text, category: event.category, priority: event.priority, persistent: event.ttlMs === 0, ack: event.ack, actions: event.actions, rev: event.rev };
  const changed = () => { try { onChange(view(current), queue.length); } catch { /* a closed window must not break the agent */ } };

  function arm() {
    if (timer) { clearTimer(timer); timer = null; }
    if (!current || current.ttlMs === 0) return;
    const id = current.id;
    timer = setTimer(() => { timer = null; if (current && current.id === id) { counts.expired++; close(id, "expired"); } }, current.ttlMs);
    if (timer && typeof timer.unref === "function") timer.unref();
  }
  function show(event) { current = event; counts.shown++; record(event.id, event.category, event.priority, "shown", event.diag); arm(); changed(); }
  function advance() { current = null; if (queue.length) show(queue.shift()); else changed(); }
  function close(id, outcome) {
    if (current && current.id === id) {
      recentlyClosed.set(current.key, now());
      record(id, current.category, current.priority, outcome, current.diag);
      if (timer) { clearTimer(timer); timer = null; }
      advance();
      return true;
    }
    const index = queue.findIndex(entry => entry.id === id);
    if (index >= 0) { const [entry] = queue.splice(index, 1); record(id, entry.category, entry.priority, outcome, entry.diag); changed(); return true; }
    return false;
  }
  // A conversational answer stays long enough to read (and until clicked away); short notes go quickly.
  function ttlFor(text, category) { if (category === "answer") return Math.min(60000, 9000 + text.length * 80); return Math.min(12000, 4200 + text.length * 50) + (category === "completion" ? 1500 : 0); }

  // info: { text, category, key?, diag?, ttlMs?, actions?: [{id,label,primary}] }. Returns { shown|queued|updated|duplicate|suppressed|rejected, id? }.
  function publish(info) {
    const i = info && typeof info === "object" ? info : {};
    const category = Object.prototype.hasOwnProperty.call(CATEGORIES, i.category) ? i.category : "";
    const text = cleanText(i.text, i.category === "answer" ? MAX_ANSWER : MAX_TEXT);
    if (!category || !text) { counts.rejected++; return { status: "rejected" }; }
    const priority = CATEGORIES[category];
    const diag = String(i.diag || "").slice(0, 60);
    if (priority === PRIORITY.LOW) { counts.suppressedLow++; record(0, category, priority, "suppressed", diag); return { status: "suppressed" }; }
    const key = String(i.key || "").slice(0, 80) || keyOf(category, text);
    const high = priority === PRIORITY.HIGH;
    const ack = high;
    const ttlMs = high ? 0 : Math.max(1500, Math.min(60000, Number(i.ttlMs) || ttlFor(text, category)));
    const actions = Array.isArray(i.actions) ? i.actions.slice(0, 2).map(a => ({ id: String(a && a.id || "").slice(0, 20), label: String(a && a.label || "").slice(0, 24), primary: Boolean(a && a.primary) })).filter(a => a.id && a.label) : [];
    // The same issue is one bubble. Same words: nothing changes. New words under the same key: the bubble updates in place.
    for (const entry of [current, ...queue]) {
      if (!entry || entry.key !== key) continue;
      if (norm(entry.text) === norm(text)) { counts.duplicate++; record(entry.id, category, priority, "duplicate", diag); if (entry === current && !high) arm(); return { status: "duplicate", id: entry.id }; }
      entry.text = text; entry.rev++; entry.diag = diag || entry.diag; counts.updated++; record(entry.id, category, priority, "updated", diag);
      if (entry === current) { if (entry.ttlMs !== 0) arm(); changed(); }
      return { status: "updated", id: entry.id };
    }
    const closedAt = recentlyClosed.get(key);
    if (closedAt !== undefined && now() - closedAt < REPEAT_QUIET_MS && !high) { counts.duplicate++; record(0, category, priority, "duplicate", diag); return { status: "duplicate" }; }
    const event = { id: ++seq, key, text, category, priority, ts: now(), ttlMs, ack, diag, actions, rev: 0 };
    if (!current) { show(event); return { status: "shown", id: event.id }; }
    if (high && current.priority !== PRIORITY.HIGH) {
      // Important beats informational: the informational note is dropped, never stacked behind or on top.
      record(current.id, current.category, current.priority, "replaced", current.diag);
      if (timer) { clearTimer(timer); timer = null; }
      show(event); return { status: "shown", id: event.id };
    }
    if (!high && current.priority !== PRIORITY.HIGH) {
      // Two informational notes: the newer one replaces the older one in the same bubble.
      record(current.id, current.category, current.priority, "replaced", current.diag);
      show(event); return { status: "shown", id: event.id };
    }
    // Something important is waiting for an answer: new notes line up behind it and never overlap it.
    if (queue.length >= MAX_QUEUE) { if (!high) { counts.rejected++; return { status: "rejected" }; } queue.shift(); }
    counts.queued++; queue.push(event); record(event.id, category, priority, "queued", diag); changed();
    return { status: "queued", id: event.id };
  }
  const dismiss = id => { const ok = close(id, "dismissed"); if (ok) counts.dismissed++; return ok; };
  const acknowledge = id => { const ok = close(id, "acknowledged"); if (ok) counts.acknowledged++; return ok; };
  // Something else settled the matter (a permission was answered in another place): remove its note.
  function resolve(key) {
    const k = String(key || "");
    let any = false;
    if (current && current.key === k) { close(current.id, "resolved"); any = true; }
    for (const entry of queue.slice()) if (entry.key === k) { close(entry.id, "resolved"); any = true; }
    if (any) counts.resolved++;
    return any;
  }
  // Session ended or restarted: informational notes go, but anything still needing an answer is not silently lost.
  function clear({ keepImportant = false } = {}) {
    queue = keepImportant ? queue.filter(entry => entry.priority === PRIORITY.HIGH) : [];
    if (current && !(keepImportant && current.priority === PRIORITY.HIGH)) close(current.id, "cleared"); else changed();
  }
  const idOf = key => (current && current.key === key ? current.id : 0);
  const snapshot = () => ({ current: view(current), queued: queue.length, counts: { ...counts }, log: log.slice(-20) });
  return { publish, dismiss, acknowledge, resolve, clear, snapshot, current: () => view(current), idOf, PRIORITY, CATEGORIES };
}

module.exports = { createCommHub, PRIORITY, CATEGORIES, MAX_TEXT, MAX_ANSWER };
