"use strict";
// Waiting for the screen. Ported from BUA Dive's settle.rs: ignore things that always change (clocks, counters, playback timers, blinking cursors) so the
// agent neither waits forever nor mistakes an animation for progress, and watch adaptively: quickly while it moves, slowly while nothing happens.

function isClockLikeText(s) {
  const t = String(s || "").trim();
  if (!t || t.length > 24) return false;
  const stripped = t.toLowerCase().replace(/am|pm/g, "").replace(/[\/-]/g, " ");
  const parts = stripped.split(/\s+/).filter(Boolean);
  if (!parts.length) return false;
  for (const part of parts) {
    if (!part.includes(":")) return false;
    const segs = part.split(":");
    if (segs.length < 2 || segs.length > 3) return false;
    if (segs.some(seg => !seg || seg.length > 2 || !/^\d+$/.test(seg))) return false;
  }
  return true;
}
const TIME_UNITS = new Set(["s", "sec", "secs", "second", "seconds", "min", "mins", "minute", "minutes", "hr", "hours"]);
// Blanks times and countdowns inside a label ("0:54 remaining" reads the same a second later) while "tailwind 6 kt" still reads as new.
function withoutTicks(input) {
  const c = Array.from(String(input || ""));
  const isDigit = ch => ch >= "0" && ch <= "9", isAlnum = ch => /[\p{L}\p{N}]/u.test(ch);
  const digitsEnd = from => { let i = from; while (i < c.length && isDigit(c[i])) i++; return i; };
  let out = "", i = 0;
  while (i < c.length) {
    if (!isDigit(c[i]) || (i > 0 && isAlnum(c[i - 1]))) { out += c[i]; i++; continue; }
    let end = digitsEnd(i), clock = false;
    while (end + 1 < c.length && (c[end] === ":" || c[end] === ".") && isDigit(c[end + 1])) { clock = clock || c[end] === ":"; end = digitsEnd(end + 1); }
    const wordStart = end + (c[end] === " " ? 1 : 0);
    let wordEnd = wordStart; while (wordEnd < c.length && isAlnum(c[wordEnd])) wordEnd++;
    const word = c.slice(wordStart, wordEnd).join("").toLowerCase();
    if (clock && (word === "am" || word === "pm")) { out += "~"; i = wordEnd; }
    else if (clock || TIME_UNITS.has(word)) { out += "~"; i = clock ? end : wordEnd; }
    else { out += c.slice(i, end).join(""); i = end; }
  }
  return out;
}
// Blanks bare whole numbers (counter badges); prices, decimals and codes like "19R" keep their digits.
function withoutCounters(input) {
  const s = String(input || ""), edge = ch => ch === undefined || /\s|["()\/]/.test(ch);
  let out = "", i = 0;
  while (i < s.length) {
    let end = i; while (end < s.length && s[end] >= "0" && s[end] <= "9") end++;
    if (end > i && edge(s[i - 1]) && edge(s[end])) { out += "#"; i = end; }
    else { const stop = Math.max(end, i + 1); out += s.slice(i, stop); i = stop; }
  }
  return out;
}

// A UIA-like node: { role, name, value, state, focus, interactive, protected }
function nodeSignature(n, { ignoreCounters = false } = {}) {
  const value = n.protected ? "[P]" : String(n.value || "");
  if (!n.interactive && isClockLikeText(n.name) && (!value || isClockLikeText(value))) return null;
  const v = isClockLikeText(value) ? "" : value;
  let sig = [n.role || "", withoutTicks(String(n.name || "").trim()), withoutTicks(v.trim()), n.state || "", n.focus ? 1 : 0].join("|");
  if (ignoreCounters) sig = withoutCounters(sig);
  return sig;
}
// True when the current snapshot differs meaningfully from the previous one (window switch, controls added/removed, focus/state/value changes).
function hasMeaningfulUiChange(prev, curr, options) {
  if (!prev || !curr) return true;
  const a = prev.window || {}, b = curr.window || {};
  if ((a.hwnd || 0) !== (b.hwnd || 0) || (a.title || "") !== (b.title || "")) return true;
  const sigs = snap => (snap.nodes || []).map(n => nodeSignature(n, options)).filter(Boolean);
  const x = sigs(prev), y = sigs(curr);
  return x.length !== y.length || x.some((sig, i) => sig !== y[i]);
}

// Adaptive watching. `capture()` returns a frame/snapshot or null (unavailable); `changed(prev,curr)` says whether it moved meaningfully.
// Outcomes: stable (it changed, then held still), unchanged (nothing happened), timeout (still moving), cancelled, unavailable.
async function waitForSettle({ capture, changed, isCancelled = () => false, sleep = ms => new Promise(r => setTimeout(r, ms)), now = Date.now, timeoutMs = 3000, stableMs = 350, minIntervalMs = 60, maxIntervalMs = 400, expectChange = true }) {
  const started = now();
  let prev = await capture();
  if (!prev) return { result: "unavailable", ms: 0, frames: 0 };
  let frames = 1, sawChange = false, lastChangeAt = started, interval = minIntervalMs;
  while (now() - started < timeoutMs) {
    if (isCancelled()) return { result: "cancelled", ms: now() - started, frames };
    await sleep(interval);
    if (isCancelled()) return { result: "cancelled", ms: now() - started, frames };
    const curr = await capture();
    if (!curr) return { result: "unavailable", ms: now() - started, frames };
    frames++;
    if (changed(prev, curr)) { sawChange = true; lastChangeAt = now(); interval = minIntervalMs; prev = curr; continue; } // moving: look often
    interval = Math.min(maxIntervalMs, Math.round(interval * 1.6));                                                     // still: back off
    if (sawChange && now() - lastChangeAt >= stableMs) return { result: "stable", ms: now() - started, frames, final: curr };
    if (!expectChange && !sawChange && now() - started >= stableMs) return { result: "unchanged", ms: now() - started, frames, final: curr };
    prev = curr;
  }
  return { result: sawChange ? "timeout" : "unchanged", ms: now() - started, frames, moving: sawChange };
}
module.exports = { isClockLikeText, withoutTicks, withoutCounters, nodeSignature, hasMeaningfulUiChange, waitForSettle };
