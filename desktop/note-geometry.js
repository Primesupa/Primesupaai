"use strict";
// Where a note sits relative to the capsule, and where the capsule may sit on the screens that exist right now.
// All numbers are Electron DIPs (device-independent), so Windows display scaling is already applied by Electron.

const NOTE_SIZE = Object.freeze({ width: 380, height: 250 });
const GAP = 4, EDGE = 8;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, Math.max(lo, hi)));
const inside = (area, x, y) => x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height;

// bar: {x,y,width,height}; area: the work area of the display the capsule is on. The note goes below the capsule when there is room,
// otherwise above, centred on the capsule and kept fully on screen.
// avoid: an optional point (the mouse pointer) the note should not sit on, so it stays out of the person's way. Sides are tried in order
// below, above, right, left; the first one that fits on this display and does not cover the pointer wins, otherwise the first that fits.
function placeNote({ bar, area, size = NOTE_SIZE, avoid = null }) {
  const centre = bar.x + bar.width / 2, middle = bar.y + bar.height / 2;
  const xCentred = clamp(Math.round(centre - size.width / 2), area.x + EDGE, area.x + area.width - size.width - EDGE);
  const yMiddle = clamp(Math.round(middle - size.height / 2), area.y, area.y + area.height - size.height);
  const options = [
    { placement: "below", x: xCentred, y: bar.y + bar.height + GAP, fits: bar.y + bar.height + GAP + size.height <= area.y + area.height - EDGE },
    { placement: "above", x: xCentred, y: bar.y - size.height - GAP, fits: bar.y - size.height - GAP >= area.y + EDGE },
    { placement: "right", x: bar.x + bar.width + GAP, y: yMiddle, fits: bar.x + bar.width + GAP + size.width <= area.x + area.width - EDGE },
    { placement: "left", x: bar.x - size.width - GAP, y: yMiddle, fits: bar.x - size.width - GAP >= area.x + EDGE }
  ];
  // The window is bigger than the bubble, so only the part next to the capsule counts as covered.
  const covers = o => avoid && avoid.x >= o.x && avoid.x < o.x + size.width && avoid.y >= o.y && avoid.y < o.y + (o.placement === "below" || o.placement === "above" ? 90 : size.height);
  const pick = options.find(o => o.fits && !covers(o)) || options.find(o => o.fits) || options[0];
  const x = Math.round(clamp(pick.x, area.x, area.x + area.width - size.width)), y = Math.round(clamp(pick.y, area.y, area.y + area.height - size.height));
  return { x, y, width: size.width, height: size.height, placement: pick.placement, tailX: Math.round(clamp(centre - x, 28, size.width - 28)) };
}


// ---- Intelligent placement --------------------------------------------------------------------------------------------------------------
// A note is not attached to the capsule. It picks one of eight spots along the edges of the display where the person is working, scores each by
// how much of the bubble would cover something that must stay visible (the mouse pointer area, the control the agent last used, the capsule),
// prefers spots near where the note is relevant, and avoids repeating the last spot so it moves between notifications.
// Everything is in Electron DIPs, so Windows display scaling is already applied. `area` is the work area of one display.
const SLOTS = Object.freeze(["top-right", "bottom-right", "bottom-left", "top-left", "top-center", "bottom-center", "middle-right", "middle-left"]);
const BUBBLE = Object.freeze({ width: 340, height: 120 }); // the largest the visible bubble normally gets inside its window
const SLOT_ALIGN = Object.freeze({
  "top-right": ["end", "start"], "bottom-right": ["end", "end"], "bottom-left": ["start", "end"], "top-left": ["start", "start"],
  "top-center": ["center", "start"], "bottom-center": ["center", "end"], "middle-right": ["end", "center"], "middle-left": ["start", "center"]
});
const overlap = (a, b) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

// A square of `radius` around a point, for the mouse pointer.
const around = (point, radius = 90) => ({ x: point.x - radius, y: point.y - radius, width: radius * 2, height: radius * 2 });

function placeNoteSmart({ area, size = NOTE_SIZE, avoid = [], hint = null, previous = "" }) {
  const w = Math.min(size.width, area.width - EDGE * 2), h = Math.min(size.height, area.height - EDGE * 2);
  const left = area.x + EDGE, right = area.x + area.width - w - EDGE, centreX = Math.round(area.x + (area.width - w) / 2);
  const top = area.y + EDGE, bottom = area.y + area.height - h - EDGE, centreY = Math.round(area.y + (area.height - h) / 2);
  const origin = {
    "top-right": [right, top], "bottom-right": [right, bottom], "bottom-left": [left, bottom], "top-left": [left, top],
    "top-center": [centreX, top], "bottom-center": [centreX, bottom], "middle-right": [right, centreY], "middle-left": [left, centreY]
  };
  const diagonal = Math.hypot(area.width, area.height) || 1;
  const rects = (avoid || []).filter(r => r && Number.isFinite(r.x) && Number.isFinite(r.y) && r.width > 0 && r.height > 0);
  let best = null;
  SLOTS.forEach((slot, order) => {
    const [x, y] = origin[slot], [alignH, alignV] = SLOT_ALIGN[slot];
    const bw = Math.min(BUBBLE.width, w), bh = Math.min(BUBBLE.height, h);
    // Where the visible bubble sits inside the window for this slot.
    const foot = { x: alignH === "start" ? x : alignH === "end" ? x + w - bw : x + Math.round((w - bw) / 2), y: alignV === "start" ? y : alignV === "end" ? y + h - bh : y + Math.round((h - bh) / 2), width: bw, height: bh };
    let score = 0;
    for (const r of rects) score += (overlap(foot, r) / (bw * bh)) * 100;
    if (hint && Number.isFinite(hint.x) && Number.isFinite(hint.y)) score += (Math.hypot(foot.x + bw / 2 - hint.x, foot.y + bh / 2 - hint.y) / diagonal) * 8;
    if (slot === previous) score += 3;
    score += order * 0.01; // a stable order settles ties
    if (!best || score < best.score) best = { score, slot, x, y, alignH, alignV };
  });
  return {
    x: Math.round(best.x), y: Math.round(best.y), width: w, height: h, slot: best.slot, alignH: best.alignH, alignV: best.alignV,
    // Kept for the note window's older field names: which edge of the window the bubble hugs vertically.
    placement: best.alignV === "end" ? "above" : "below", tailX: 0, score: Math.round(best.score * 100) / 100
  };
}

// Where to put the capsule: the remembered spot if a display still shows it, otherwise the top centre of the primary display.
// saved: {cx, y} (centre x, top y). displays: [{workArea}] ; primary: {workArea}.
function restoreBarPosition({ saved, displays, primary, width = 84, height = 84 }) {
  const fallback = () => ({ x: Math.round(primary.workArea.x + (primary.workArea.width - width) / 2), y: primary.workArea.y + 8 });
  if (!saved || !Number.isFinite(saved.cx) || !Number.isFinite(saved.y)) return fallback();
  const display = (displays || []).find(d => inside(d.workArea, saved.cx, saved.y + height / 2));
  if (!display) return fallback();
  const a = display.workArea;
  return { x: Math.round(clamp(saved.cx - width / 2, a.x + EDGE, a.x + a.width - width - EDGE)), y: Math.round(clamp(saved.y, a.y, a.y + a.height - height - EDGE)) };
}

// After a display is removed or resized: is the capsule still on a screen? If not, where should it go?
function keepOnScreen({ bounds, displays, primary }) {
  const cx = bounds.x + bounds.width / 2, cy = bounds.y + bounds.height / 2;
  const home = (displays || []).find(d => inside(d.workArea, cx, cy));
  if (home) {
    const a = home.workArea;
    const x = clamp(bounds.x, a.x, a.x + a.width - bounds.width), y = clamp(bounds.y, a.y, a.y + a.height - bounds.height);
    return x === bounds.x && y === bounds.y ? null : { x: Math.round(x), y: Math.round(y) };
  }
  const a = primary.workArea;
  return { x: Math.round(a.x + (a.width - bounds.width) / 2), y: a.y + 8 };
}

module.exports = { placeNote, placeNoteSmart, around, restoreBarPosition, keepOnScreen, NOTE_SIZE, SLOTS };
