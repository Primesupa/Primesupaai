"use strict";
// Compares two small grayscale grids of the screen to check whether an action really changed it.
// Regions use the same 0 to 1000 screen grid the agent uses. Nothing here keeps or sends screen content.

function cellRange(box, size) {
  const x0 = Math.max(0, Math.floor(box.x / 1000 * size.width)), x1 = Math.min(size.width, Math.ceil((box.x + box.width) / 1000 * size.width));
  const y0 = Math.max(0, Math.floor(box.y / 1000 * size.height)), y1 = Math.min(size.height, Math.ceil((box.y + box.height) / 1000 * size.height));
  return { x0, x1, y0, y1 };
}

function compareGrids(before, after, options) {
  const o = options || {};
  if (!before || !after || !before.luma || !after.luma || before.width !== after.width || before.height !== after.height) return { ok: false, error: "incomparable" };
  const { width, height } = before, threshold = o.threshold || 14;
  const region = o.region && [o.region.x, o.region.y, o.region.width, o.region.height].every(Number.isFinite) ? cellRange(o.region, { width, height }) : { x0: 0, x1: width, y0: 0, y1: height };
  const skip = (o.exclude || []).map(box => cellRange(box, { width, height }));
  let cells = 0, changed = 0;
  for (let y = region.y0; y < region.y1; y++) {
    for (let x = region.x0; x < region.x1; x++) {
      if (skip.some(r => x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1)) continue;
      cells++;
      if (Math.abs(before.luma[y * width + x] - after.luma[y * width + x]) > threshold) changed++;
    }
  }
  const percent = cells ? Math.round(changed / cells * 10000) / 100 : 0;
  return { ok: true, cells, changed, percent };
}

// Where did the change happen? Returns the box around the changed cells on the 0 to 1000 screen grid, or null.
function changedBox(before, after, options) {
  const o = options || {};
  if (!before || !after || !before.luma || !after.luma || before.width !== after.width || before.height !== after.height) return null;
  const { width, height } = before, threshold = o.threshold || 14;
  const skip = (o.exclude || []).map(box => cellRange(box, { width, height }));
  let minX = width, minY = height, maxX = -1, maxY = -1, count = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (skip.some(r => x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1)) continue;
    if (Math.abs(before.luma[y * width + x] - after.luma[y * width + x]) > threshold) { count++; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  }
  if (!count) return null;
  return { x: Math.round(minX / width * 1000), y: Math.round(minY / height * 1000), width: Math.round((maxX - minX + 1) / width * 1000), height: Math.round((maxY - minY + 1) / height * 1000), cells: count };
}

// Level is always screen-changed here: a pixel change proves something moved, never that the intended result happened.
// status: executed (input sent, nothing to compare), verified (the screen changed as expected),
// uncertain (could not tell, or a click that changed nothing), failed (a drawing that left no marks).
function verdict(kind, diff, minCells) {
  const need = minCells || (kind === "click" ? 6 : 8);
  if (!diff || !diff.ok) return { status: "uncertain", note: "The screen could not be compared. Call look_now and check by eye." };
  const changed = diff.changed >= need;
  const base = { level: "screen-changed", method: "pixel-diff", changedCells: diff.changed, changedPercent: diff.percent };
  if (["drag", "shape", "art"].includes(kind)) {
    return changed
      ? { status: "verified", ...base, note: "Marks appeared in the drawing area. That does not prove the right tool or colour: call look_now to check they look right." }
      : { status: "failed", ...base, note: "NOTHING APPEARED in the drawing area. The wrong tool is probably selected (Select, Eraser or Fill), or the canvas is somewhere else. Do not keep drawing. Use inspect_controls to check the tool, call look_now, fix it, and redraw." };
  }
  return changed
    ? { status: "verified", ...base, note: "The screen changed after the click. That shows something happened, not that it was the intended result: look and confirm." }
    : { status: "uncertain", ...base, note: "The screen did not change after the click. It may have missed, or the target was already in that state. Call look_now before you report anything." };
}

// How much visible detail the picture has: the share of cells that differ from their right-hand neighbour. A blank page is near 0, a page with text or a board is well above.
function textureOf(grid, options) {
  const o = options || {};
  if (!grid || !grid.luma) return { ok: false, error: "no-grid" };
  const { width, height } = grid, threshold = o.threshold || 12;
  const skip = (o.exclude || []).map(box => cellRange(box, { width, height }));
  let cells = 0, edges = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width - 1; x++) {
      if (skip.some(r => x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1)) continue;
      cells++;
      if (Math.abs(grid.luma[y * width + x] - grid.luma[y * width + x + 1]) > threshold) edges++;
    }
  }
  return { ok: true, cells, edges, ratio: cells ? Math.round(edges / cells * 10000) / 10000 : 0 };
}

module.exports = { textureOf, compareGrids, changedBox, verdict };
