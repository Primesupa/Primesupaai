"use strict";
// Visual and accessibility verification. An action is never "done" because an input call returned; it is verified only when fresh evidence shows the effect.
// Outcomes: verified (evidence supports the effect) / uncertain (it ran, evidence cannot establish the effect) / failed (it demonstrably did not happen).
// Evidence ladder (cheapest first, as in BUA Dive's verify.rs): local state -> targeted UIA subtree -> target region pixels -> changed crop -> full scene.
const LEVEL = Object.freeze({ localState: 0, targetedSubtree: 1, targetRegion: 2, dirtyCrop: 3, fullScene: 4 });
const result = (status, reason, evidence = [], level = LEVEL.fullScene, extra = {}) => ({ status, reason, evidence, level, needsEscalation: status === "uncertain", ...extra });

// Minimum percentage of changed cells that counts as a reaction, per kind (small UI changes are enough for clicks, drawing needs real marks).
const MIN_CHANGE = Object.freeze({ click: 0.25, drag: 0.4, shape: 0.5, art: 0.5, scroll: 1, key: 0.2, type: 0.1 });

// The after-frame must be NEWER than the frame the action was planned on. Otherwise the "evidence" is the old screen.
function freshness(before, after) {
  if (!after) return { ok: false, reason: "no-new-frame", note: "No new screen image was captured after the action." };
  if (before && !(after.seq > before.seq)) return { ok: false, reason: "stale-frame", note: "The screen image after the action is not newer than the one it was planned on." };
  if (before && Number.isFinite(after.at) && Number.isFinite(before.at) && after.at < before.at) return { ok: false, reason: "stale-frame", note: "The screen image is older than the planning image." };
  return { ok: true };
}
const pct = diff => (diff && diff.ok !== false && Number.isFinite(diff.percent) ? diff.percent : null);
const has = (haystack, needle) => Boolean(needle) && String(haystack || "").toLowerCase().includes(String(needle).toLowerCase());
const colourDistance = (a, b) => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);

// input: { action:{kind,...}, beforeFrame, afterFrame, diff, uia:{before,after}, expect:{...}, sample:{r,g,b} }
function verifyAction(input) {
  const { action = {}, beforeFrame, afterFrame, diff, uia = {}, expect = {} } = input;
  const kind = String(action.kind || "");
  const fresh = freshness(beforeFrame, afterFrame);
  if (!fresh.ok) return result("uncertain", fresh.reason, [fresh.note], LEVEL.localState);
  const change = pct(diff), min = MIN_CHANGE[kind] === undefined ? 0.25 : MIN_CHANGE[kind];
  const after = uia.after || {}, before = uia.before || {};

  switch (kind) {
    case "launch": case "open": {
      const title = String(after.title || ""), proc = String(after.process || "");
      if (expect.needle && (has(title, expect.needle) || has(proc, expect.needle))) return result("verified", "window-appeared", ["Foreground window is \"" + title.slice(0, 60) + "\"."], LEVEL.localState);
      if (expect.needle) return result(change !== null && change < 0.05 ? "failed" : "uncertain", "expected-window-missing", ["Expected a window matching \"" + expect.needle + "\" but the foreground is \"" + title.slice(0, 60) + "\"."], LEVEL.localState);
      return result("uncertain", "no-expectation", ["No window name to check was given."], LEVEL.localState);
    }
    case "navigate": {
      if (expect.needle && (has(after.title, expect.needle) || has(after.url, expect.needle))) return result("verified", "destination-reached", ["The page title or address shows \"" + expect.needle + "\"."], LEVEL.targetedSubtree);
      return result(change !== null && change > min ? "uncertain" : "failed", "destination-not-confirmed", ["The page changed but does not show \"" + String(expect.needle || "") + "\"."], LEVEL.fullScene);
    }
    case "type": case "setText": {
      const wanted = String(expect.text || "");
      if (after.protected) return result("uncertain", "protected-field", ["The field is protected, so its content cannot be read back."], LEVEL.localState);
      if (wanted && after.value !== undefined) {
        if (has(after.value, wanted.slice(-Math.min(40, wanted.length)))) return result("verified", "text-present", ["The field now contains the typed text."], LEVEL.targetedSubtree);
        return result(String(after.value).length === String(before.value || "").length ? "failed" : "uncertain", "text-not-found", ["The typed text was not found in the focused field."], LEVEL.targetedSubtree);
      }
      return result(change !== null && change >= min ? "uncertain" : "failed", "text-unreadable", [change !== null && change >= min ? "The screen changed but the text could not be read back." : "Nothing on screen changed after typing."], LEVEL.targetRegion);
    }
    case "click": case "invoke": case "toggle": case "select": {
      if (expect.state !== undefined && after.state !== undefined) return result(has(after.state, expect.state) ? "verified" : "failed", has(after.state, expect.state) ? "control-state" : "control-state-wrong", ["Control state is \"" + after.state + "\" (wanted \"" + expect.state + "\")."], LEVEL.targetedSubtree);
      if (before.title !== undefined && after.title !== undefined && before.title !== after.title && expect.windowChange !== false) return result("verified", "window-changed", ["The window changed from \"" + String(before.title).slice(0, 40) + "\" to \"" + String(after.title).slice(0, 40) + "\"."], LEVEL.localState);
      if (change === null) return result("uncertain", "no-comparison", ["The before and after images could not be compared."], LEVEL.fullScene);
      if (change >= min) return result("verified", "screen-reacted", ["The target region changed by " + change + "%."], LEVEL.targetRegion);
      return result(expect.changeRequired ? "failed" : "uncertain", "no-visible-reaction", ["The click ran but nothing visible changed (" + change + "%)."], LEVEL.targetRegion);
    }
    case "drag": {
      if (change === null) return result("uncertain", "no-comparison", ["The before and after images could not be compared."]);
      if (change >= min) return result("verified", "object-moved", ["The dragged area changed by " + change + "%."], LEVEL.targetRegion);
      return result(expect.moved === false ? "uncertain" : "failed", "nothing-moved", ["The drag ran but the area did not change (" + change + "%)."], LEVEL.targetRegion);
    }
    case "shape": case "art": case "draw": {
      // Drawing is only verified when the right tool was confirmed AND the canvas really changed (and the colour matches when one was asked for).
      if (expect.tool) {
        if (after.tool === undefined) return result("uncertain", "tool-not-confirmed", ["Could not confirm that the \"" + expect.tool + "\" tool is selected."], LEVEL.targetedSubtree);
        if (!has(after.tool, expect.tool)) return result("failed", "wrong-tool", ["The selected tool is \"" + after.tool + "\", not \"" + expect.tool + "\"."], LEVEL.targetedSubtree);
      }
      if (change === null) return result("uncertain", "no-comparison", ["The canvas could not be compared."]);
      if (change < min) return result("failed", "canvas-unchanged", ["The canvas did not change (" + change + "%), so nothing was drawn."], LEVEL.targetRegion);
      if (expect.colour && input.sample) {
        const dist = colourDistance(expect.colour, input.sample);
        if (dist > 70) return result("failed", "wrong-colour", ["The drawn colour is off by " + Math.round(dist) + " from the requested colour."], LEVEL.dirtyCrop);
        return result("verified", "canvas-changed-right-colour", ["The canvas changed by " + change + "% and the colour matches."], LEVEL.dirtyCrop);
      }
      return result(expect.colour ? "uncertain" : "verified", expect.colour ? "colour-not-sampled" : "canvas-changed", ["The canvas changed by " + change + "%."], LEVEL.targetRegion);
    }
    case "save": {
      if (expect.fileExists === true) return result("verified", "file-exists", ["The file exists on disk."], LEVEL.localState);
      if (expect.fileExists === false) return result("failed", "file-missing", ["The file was not found on disk."], LEVEL.localState);
      if (before.title && after.title && /\*|unsaved|modified/i.test(before.title) && !/\*|unsaved|modified/i.test(after.title)) return result("verified", "unsaved-marker-cleared", ["The unsaved marker left the window title."], LEVEL.localState);
      return result("uncertain", "save-not-confirmed", ["No file or title evidence of a save."], LEVEL.localState);
    }
    case "scroll": {
      if (change === null) return result("uncertain", "no-comparison", []);
      return change >= min ? result("verified", "content-moved", ["The content moved (" + change + "%)."], LEVEL.targetRegion) : result("uncertain", "no-movement", ["The content did not visibly move; it may already be at the end."], LEVEL.targetRegion);
    }
    case "key": case "keys": case "focus": {
      if (kind === "focus" && expect.needle) return result(has(after.title, expect.needle) ? "verified" : "failed", has(after.title, expect.needle) ? "window-focused" : "wrong-window", ["Foreground is \"" + String(after.title || "").slice(0, 60) + "\"."], LEVEL.localState);
      if (change !== null && change >= min) return result("verified", "screen-reacted", ["The screen reacted (" + change + "%)."], LEVEL.fullScene);
      return result("uncertain", "no-visible-reaction", ["The keys were sent but the screen did not visibly react."], LEVEL.fullScene);
    }
    default: return result("uncertain", "no-strategy", ["There is no check for \"" + kind + "\" yet; it ran but is not verified."], LEVEL.localState);
  }
}

// Retries: only idempotent, non-consequential actions may be tried again, at most once, and never after a "uncertain" (it may have worked).
const IDEMPOTENT = new Set(["scroll", "focus", "click", "select", "key"]);
function mayRetry(action, verdict, attempts, consequential) {
  if (consequential) return false;
  if (!IDEMPOTENT.has(String(action.kind))) return false;
  if (!verdict || verdict.status !== "failed") return false;
  return attempts < 2;
}
module.exports = { verifyAction, freshness, mayRetry, LEVEL, MIN_CHANGE };
