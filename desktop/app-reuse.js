"use strict";
// Decides whether open_application should reuse a window that is already open or start the app.
// Reuse only counts when the window really came to the front. A failed focus never turns into a success.

function findOpenWindow(windows, name) {
  const wanted = String(name || "").trim().toLowerCase();
  if (wanted.length < 3) return null;
  return (Array.isArray(windows) ? windows : []).find(item => item && typeof item.name === "string" && item.name.toLowerCase().includes(wanted)) || null;
}

// focus(window) -> { ok }, launch(name) -> { ok, ... }. Returns { mode: "reused" | "launched", window?, result?, reuseFailed? }.
async function launchOrReuse({ name, newWindow = false, windows = [], focus, launch }) {
  const match = newWindow === true ? null : findOpenWindow(windows, name);
  let reuseFailed = false;
  if (match) {
    let focused = null;
    try { focused = await focus(match); } catch { focused = null; }
    if (focused && focused.ok === true) return { mode: "reused", window: match };
    reuseFailed = true;
  }
  const result = await launch(name);
  return { mode: "launched", result, ...(reuseFailed ? { reuseFailed: true } : {}) };
}

module.exports = { findOpenWindow, launchOrReuse };
