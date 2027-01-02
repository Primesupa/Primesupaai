"use strict";
// Every desktop action passes this gate immediately before it runs. (Port of BUA Dive's ExecutionGate: same order of checks.)
// 1 stale cancel generation -> 2 duplicate -> 3 not ready -> 4 window changed -> 5 stale element ids after navigation -> 6 consequential authorisation, never replayed.
const CONSEQUENTIAL_WORDS = /\b(send|submit|buy|purchase|pay|checkout|order|delete|remove|erase|format|publish|post|tweet|confirm|place order|transfer|wipe|uninstall)\b/i;
const NAVIGATION_TOOLS = new Set(["open_url", "open-website", "navigate", "back", "forward", "reload"]);

function isConsequential(tool, args = {}) {
  const text = [args.targetName, args.label, args.name, args.text && String(args.text).length < 40 ? args.text : "", args.intent].filter(Boolean).join(" ");
  if (args.consequential === true) return true;
  if (tool === "key" || tool === "keys") return /\b(ctrl\+)?(enter|return)\b/i.test(String(args.keys || "")) && CONSEQUENTIAL_WORDS.test(text);
  return ["click", "invoke", "press", "select"].includes(tool) && CONSEQUENTIAL_WORDS.test(text);
}
const isNavigation = tool => NAVIGATION_TOOLS.has(tool);

function windowMatches(bound, current) {
  if (!bound || !current) return true;
  if (bound.hwnd && current.hwnd && bound.hwnd !== current.hwnd) return false;
  if (bound.process && current.process && String(bound.process).toLowerCase() !== String(current.process).toLowerCase()) return false;
  if (bound.title && current.title && String(bound.title).toLowerCase() !== String(current.title).toLowerCase()) return false;
  return true;
}

function createGate() {
  const executed = new Set(), attemptedConsequential = new Set();
  let domGeneration = 0, navDirty = false;
  const stats = { allowed: 0, stale: 0, duplicate: 0, unauthorized: 0, navigationHeld: 0, windowChanged: 0, notReady: 0 };
  const verdict = (kind, extra = {}) => ({ allow: kind === "allow", kind, ...extra });

  // req: { key:{run,revision,seq}, actionGeneration, currentGeneration, actionDom, ready, tool, args, boundWindow, currentWindow, authorized }
  function check(req) {
    if (req.actionGeneration !== req.currentGeneration) { stats.stale++; return verdict("stale-generation", { expected: req.currentGeneration, got: req.actionGeneration }); }
    const id = req.key.run + ":" + req.key.revision + ":" + req.key.seq;
    if (executed.has(id)) { stats.duplicate++; return verdict("duplicate", { key: id }); }
    if (req.ready === false) { stats.notReady++; return verdict("not-ready"); }
    if (req.boundWindow && req.currentWindow && !windowMatches(req.boundWindow, req.currentWindow)) {
      stats.windowChanged++;
      return verdict("window-changed", { expected: (req.boundWindow.title || "") + " (" + (req.boundWindow.process || "") + ")", actual: (req.currentWindow.title || "") + " (" + (req.currentWindow.process || "") + ")" });
    }
    const usesElementId = typeof (req.args || {}).id === "string" && req.args.id.trim() !== "" || typeof (req.args || {}).targetAutomationId === "string" && req.args.targetAutomationId !== "";
    if (usesElementId && (navDirty || (req.actionDom || 0) < domGeneration)) { stats.navigationHeld++; return verdict("navigation-barrier", { reason: "A navigation changed the page, so earlier element ids are stale. Read the screen again before clicking." }); }
    if (isConsequential(req.tool, req.args)) {
      if (!req.authorized) { stats.unauthorized++; return verdict("authorization-required", { reason: "This looks like a send, buy, delete or publish action. It needs the person's confirmation for this exact control." }); }
      const signature = [req.key.run, req.boundWindow && req.boundWindow.title || "", req.tool, JSON.stringify(req.args || {})].join(":");
      if (attemptedConsequential.has(signature)) { stats.duplicate++; return verdict("uncertain-delivery", { reason: "This action was already sent once. Look at the screen for evidence instead of sending it again." }); }
      attemptedConsequential.add(signature);
    }
    executed.add(id);
    if (isNavigation(req.tool)) navDirty = true;
    stats.allowed++;
    return verdict("allow");
  }
  return {
    check, stats: () => ({ ...stats }),
    refreshed() { domGeneration++; navDirty = false; },
    get domGeneration() { return domGeneration; },
    alreadyExecuted: key => executed.has(key.run + ":" + key.revision + ":" + key.seq),
    onCancel() { navDirty = false; }
  };
}
module.exports = { createGate, isConsequential, isNavigation, windowMatches };
