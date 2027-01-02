"use strict";
// How the pointer moves. Ported from BUA Dive's input layer: eased motion split into integer steps whose sum is EXACTLY the distance,
// a timed press-hold and a "kick" past the OS drag threshold so File Explorer and canvases start a real drag, and frame-paced steps.
const EASE = Object.freeze({
  linear: t => t,
  easeInOut: t => t * t * (3 - 2 * t),
  easeOut: t => 1 - (1 - t) * (1 - t)
});
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Splits (dx, dy) into `steps` integer deltas along an easing curve. The deltas always add up to exactly (dx, dy): no drift.
function easedRelativeSteps(dx, dy, steps, curve = "linear") {
  const ease = EASE[curve] || EASE.linear, n = Math.max(1, Math.round(steps));
  const out = []; let ax = 0, ay = 0;
  for (let i = 1; i <= n; i++) {
    const u = ease(i / n), tx = i === n ? dx : Math.round(dx * u), ty = i === n ? dy : Math.round(dy * u);
    out.push({ dx: tx - ax, dy: ty - ay }); ax = tx; ay = ty;
  }
  return out;
}
// A timed glide between two points as absolute positions (for moves, hovers and the overlay cursor).
function glidePath(from, to, { durationMs = 220, stepMs = 12, curve = "easeInOut" } = {}) {
  const ms = clamp(Number(durationMs) || 0, 16, 4000), step = clamp(Number(stepMs) || 12, 4, 40);
  const n = clamp(Math.round(ms / step), 2, 120), dx = to.x - from.x, dy = to.y - from.y;
  const deltas = easedRelativeSteps(dx, dy, n, curve);
  let x = from.x, y = from.y; const points = [];
  for (const d of deltas) { x += d.dx; y += d.dy; points.push({ x, y, wait: Math.round(ms / n) }); }
  return points;
}
// Moving further takes a little longer, but never feels slow: 140ms close up, up to 420ms across the screen.
function glideDuration(from, to) { return Math.round(clamp(140 + Math.hypot(to.x - from.x, to.y - from.y) * 0.22, 140, 420)); }

// A real drag: hover, press and hold, kick past the drag threshold (about 24px, at least 12, at most a quarter of the distance), eased travel, land, settle, release.
function planDrag(from, to, { holdMs = 85, durationMs, curve = "easeInOut", threshold = 24 } = {}) {
  const dx = to.x - from.x, dy = to.y - from.y, dist = Math.max(1, Math.hypot(dx, dy)), ux = dx / dist, uy = dy / dist;
  const kick = Math.max(12, Math.min(threshold, dist * 0.25));
  const steps = [{ t: "move", x: from.x, y: from.y, wait: 18 }, { t: "down", x: from.x, y: from.y, wait: holdMs }];
  for (let i = 1; i <= 6; i++) steps.push({ t: "move", x: Math.round(from.x + ux * kick * (i / 6)), y: Math.round(from.y + uy * kick * (i / 6)), wait: 10 });
  const start = steps[steps.length - 1], total = clamp(Number(durationMs) || Math.round(dist * 0.9), 60, 4000);
  const n = clamp(Math.round(total / 12), 4, 120), rest = easedRelativeSteps(to.x - start.x, to.y - start.y, n, curve);
  let x = start.x, y = start.y;
  for (const d of rest) { x += d.dx; y += d.dy; steps.push({ t: "move", x, y, wait: Math.round(total / n) }); }
  steps.push({ t: "move", x: to.x, y: to.y, wait: 40 }, { t: "up", x: to.x, y: to.y, wait: 0 });
  return steps;
}
// Gives an existing list of drag points the same eased, evenly paced motion (no point is skipped, so shapes keep their form).
function densify(points, maxStepPx = 10) {
  if (!Array.isArray(points) || points.length < 2) return points || [];
  const out = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / maxStepPx));
    for (let k = 1; k <= n; k++) out.push({ x: Math.round(a.x + (b.x - a.x) * k / n), y: Math.round(a.y + (b.y - a.y) * k / n) });
  }
  return out;
}
module.exports = { easedRelativeSteps, glidePath, glideDuration, planDrag, densify, EASE };
