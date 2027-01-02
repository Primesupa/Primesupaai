"use strict";
// What the agent sees. Hybrid: a fresh screen capture, the Windows UI Automation tree, and window identity, combined into one observation with a
// frame id, a sequence number and a time. Nothing here decides; it only reports, and it labels what it reports with how fresh it is.
// (Concepts: BUA Dive's observer + UIA snapshots + compact tree; coordinate handling follows Primesupa's 0..1000 screen grid.)

// Primesupa addresses the screen on a 0..1000 grid. Pixels depend on the display: bounds are in DIPs, scale is the Windows display scaling.
function toPixels(point, display) {
  const b = display && display.bounds || { x: 0, y: 0, width: 1000, height: 1000 }, scale = display && display.scaleFactor || 1;
  return { x: Math.round((b.x + point.x / 1000 * b.width) * scale), y: Math.round((b.y + point.y / 1000 * b.height) * scale) };
}
function fromPixels(point, display) {
  const b = display && display.bounds || { x: 0, y: 0, width: 1000, height: 1000 }, scale = display && display.scaleFactor || 1;
  return { x: Math.round(((point.x / scale) - b.x) / b.width * 1000), y: Math.round(((point.y / scale) - b.y) / b.height * 1000) };
}
const insideDisplay = (pixel, display) => {
  const b = display.bounds, s = display.scaleFactor || 1;
  return pixel.x >= b.x * s && pixel.x < (b.x + b.width) * s && pixel.y >= b.y * s && pixel.y < (b.y + b.height) * s;
};

// Short text the model can read: interactive and named controls first, capped, values of protected fields never included.
function compactTree(uia, { maxNodes = 60, maxText = 60 } = {}) {
  if (!uia || !Array.isArray(uia.elements)) return { window: uia && uia.window || null, lines: [], truncated: 0 };
  const usable = uia.elements.filter(e => e && !e.offscreen && (e.name || e.value));
  usable.sort((a, b) => (b.interactive ? 1 : 0) - (a.interactive ? 1 : 0));
  const lines = usable.slice(0, maxNodes).map((e, i) => {
    const value = e.protected ? "" : String(e.value || "").slice(0, maxText);
    return (e.automationId || "e" + i) + " " + (e.role || "control") + " \"" + String(e.name || "").slice(0, maxText) + "\"" + (value ? " = \"" + value + "\"" : "") + (e.state ? " (" + e.state + ")" : "");
  });
  return { window: uia.window || null, lines, truncated: Math.max(0, usable.length - lines.length) };
}

// services: { capture(): grid|null, inspect(): {window, elements}|null, foreground(): {title, process, hwnd}|null }
function createPerception({ engine, capture, inspect, foreground, now = Date.now }) {
  let last = null;
  async function observe({ needUia = true } = {}) {
    const started = now();
    let grid = null, uia = null, fg = null;
    try { grid = capture ? await capture() : null; } catch { grid = null; }
    try { fg = foreground ? await foreground() : null; } catch { fg = null; }
    if (needUia) { try { uia = inspect ? await inspect() : null; } catch { uia = null; } }
    const window = (uia && uia.window) || fg || null;
    const frame = engine.noteFrame({ at: now(), window, source: grid ? "capture" : "uia-only" });
    last = { frame, grid, uia, window, compact: compactTree(uia), capturedMs: now() - started, sources: { capture: Boolean(grid && grid.ok !== false), uia: Boolean(uia), foreground: Boolean(fg) } };
    return last;
  }
  // True only if the foreground window is still the one an action was planned on. If not, the caller must observe again before acting.
  async function sameWindow(bound) {
    if (!bound) return true;
    let fg = null; try { fg = foreground ? await foreground() : null; } catch { fg = null; }
    if (!fg) return true;
    return (!bound.hwnd || !fg.hwnd || bound.hwnd === fg.hwnd) && (!bound.title || !fg.title || String(bound.title).toLowerCase() === String(fg.title).toLowerCase());
  }
  return { observe, sameWindow, last: () => last };
}
module.exports = { createPerception, compactTree, toPixels, fromPixels, insideDisplay };
