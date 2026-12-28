"use strict";
// Separates three different claims about an action:
//   screen-changed   - pixels changed after the action (proves nothing about WHY)
//   action-confirmed - the operating system accepted the action on the named control
//   result-confirmed - the control now reads as the intended state (selected, toggled on, expanded)
// Only result-confirmed says the intended result happened. Everything else must be described as unconfirmed.

const norm = value => String(value || "").trim().toLowerCase();

function findTarget(elements, action) {
  const list = Array.isArray(elements) ? elements : [];
  const id = norm(action && action.targetAutomationId), name = norm(action && action.targetName);
  const byId = id ? list.filter(item => norm(item.automationId) === id) : [];
  if (byId.length === 1) return byId[0];
  const byName = name ? list.filter(item => norm(item.name) === name) : [];
  if (byName.length === 1) return byName[0];
  return byName.length > 1 || byId.length > 1 ? "ambiguous" : null;
}

// before: the same control as it was before the action (or null). after: elements inspected after the action.
function confirmControl(action, before, after) {
  const type = String(action && action.type || "");
  const label = String(action && (action.targetName || action.targetAutomationId) || "the control").slice(0, 60);
  const target = findTarget(after, action);
  if (target === "ambiguous") return { level: "action-confirmed", note: "More than one control is called " + label + ", so the new state could not be read. Look at the screen." };
  if (!target) return { level: "action-confirmed", note: label + " is no longer listed after the action. It may have opened something. Look at the screen before you say it worked." };
  if (type === "select") {
    return target.selected === true
      ? { level: "result-confirmed", state: "selected", note: label + " now reads as selected." }
      : { level: "unconfirmed", state: target.selected === false ? "not selected" : "unknown", note: label + " does NOT read as selected after the action. Do not continue as if it were. Try again or choose it another way." };
  }
  if (type === "toggle") {
    const was = before && before.toggleState, now = target.toggleState;
    if (!now) return { level: "action-confirmed", note: label + " exposes no on/off state, so the result cannot be read." };
    if (was && was === now) return { level: "unconfirmed", state: now, note: label + " is still " + now + ", so the toggle did not change it." };
    return { level: "result-confirmed", state: now, note: label + " is now " + now + "." };
  }
  if (type === "expand" || type === "collapse") {
    return { level: "action-confirmed", note: "The " + type + " request was accepted. Look at the screen to confirm the section changed." };
  }
  if (type === "invoke") {
    if (target.selected === true || target.toggleState === "On") return { level: "result-confirmed", state: target.selected === true ? "selected" : "on", note: label + " now reads as active." };
    return { level: "action-confirmed", note: label + " was activated, but the result of pressing it is not readable from the control. Look at the screen to confirm the intended effect." };
  }
  return { level: "action-confirmed", note: "The action was accepted." };
}

module.exports = { confirmControl, findTarget };
