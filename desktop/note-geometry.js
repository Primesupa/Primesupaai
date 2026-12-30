"use strict";
// Where a note sits relative to the capsule, and where the capsule may sit on the screens that exist right now.
// All numbers are Electron DIPs (device-independent), so Windows display scaling is already applied by Electron.

const NOTE_SIZE = Object.freeze({ width: 360, height: 200 });
const GAP = 4, EDGE = 8;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, Math.max(lo, hi)));
const inside = (area, x, y) => x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height;

// bar: {x,y,width,height}; area: the work area of the display the capsule is on. The note goes below the capsule when there is room,
// otherwise above, centred on the capsule and kept fully on screen.
function placeNote({ bar, area, size = NOTE_SIZE }) {
  const centre = bar.x + bar.width / 2;
  const below = bar.y + bar.height + GAP, above = bar.y - size.height - GAP;
  const fitsBelow = below + size.height <= area.y + area.height - EDGE;
  const fitsAbove = above >= area.y + EDGE;
  const placement = fitsBelow || !fitsAbove ? "below" : "above";
  const x = clamp(Math.round(centre - size.width / 2), area.x + EDGE, area.x + area.width - size.width - EDGE);
  const y = clamp(Math.round(placement === "below" ? below : above), area.y, area.y + area.height - size.height);
  return { x, y, width: size.width, height: size.height, placement, tailX: Math.round(clamp(centre - x, 28, size.width - 28)) };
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

module.exports = { placeNote, restoreBarPosition, keepOnScreen, NOTE_SIZE };
