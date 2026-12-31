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
