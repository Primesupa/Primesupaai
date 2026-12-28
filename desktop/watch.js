"use strict";
// Active waiting. Instead of ending its turn when something outside its control must happen (an opponent moves, a page loads,
// a download finishes), the agent watches the screen and the window list and is told once something meaningful has changed.
// A change counts only after it has settled, so a blinking cursor or a small animation is not mistaken for a new state.
//
// Rule: report "changed" when the screen differs from the starting picture by at least minCells AND has stopped moving for settleMs.
// If it differs but never stops moving, report "timeout" with moving:true. If nothing differs, report "timeout".

const sleepDefault = ms => new Promise(resolve => setTimeout(resolve, ms));

// sample() -> grid or null. compare(a, b) -> { ok, changed, percent }. windows() -> titles (optional). box(a, b) -> region (optional).
async function waitForChange(options) {
  const o = options || {};
  const now = o.now || Date.now, sleep = o.sleep || sleepDefault;
  const timeoutMs = Math.max(1000, Math.min(120000, Number(o.timeoutMs) || 30000));
  const minCells = Math.max(1, Number(o.minCells) || 12);
  const settleMs = Number.isFinite(Number(o.settleMs)) ? Math.max(0, Number(o.settleMs)) : 600;
  const steady = Math.max(2, Math.floor(minCells / 4));
  let interval = Math.max(100, Number(o.intervalMs) || 500);
  const maxInterval = Math.max(interval, Number(o.maxIntervalMs) || 1500);
  const cancelled = () => (typeof o.isCancelled === "function" && o.isCancelled());
  const startedAt = now();
  const baseline = await o.sample();
  if (!baseline) return { status: "unavailable", waitedMs: 0, samples: 0 };
  const titlesBefore = typeof o.windows === "function" ? await o.windows() : null;
  let previous = baseline, stableSince = null, samples = 1, everDiffered = false;

  const finish = async (status, grid, extra) => {
    const titlesAfter = typeof o.windows === "function" ? await o.windows() : null;
    const total = grid ? o.compare(baseline, grid) : null;
    return {
      status, waitedMs: now() - startedAt, samples,
      changedPercent: total && total.ok ? total.percent : 0,
      changedBox: grid && typeof o.box === "function" ? o.box(baseline, grid) : null,
      windowsOpened: titlesBefore && titlesAfter ? titlesAfter.filter(title => !titlesBefore.includes(title)).slice(0, 5) : [],
      windowsClosed: titlesBefore && titlesAfter ? titlesBefore.filter(title => !titlesAfter.includes(title)).slice(0, 5) : [],
      ...(extra || {})
    };
  };

  while (now() - startedAt < timeoutMs) {
    if (cancelled()) return { status: "cancelled", waitedMs: now() - startedAt, samples };
    await sleep(interval);
    if (cancelled()) return { status: "cancelled", waitedMs: now() - startedAt, samples };
    const grid = await o.sample(); samples++;
    if (!grid) continue;
    const fromBase = o.compare(baseline, grid), fromPrev = o.compare(previous, grid);
    if (!fromBase || !fromBase.ok || !fromPrev || !fromPrev.ok) { previous = grid; continue; }
    if (fromBase.changed >= minCells) {
      everDiffered = true;
      if (fromPrev.changed < steady) {
        if (stableSince === null) stableSince = now();
        if (now() - stableSince >= settleMs) return finish("changed", grid);
      } else stableSince = null;
      interval = 250; // watch a changing screen more closely
    } else {
      stableSince = null;
      interval = Math.min(maxInterval, Math.round(interval * 1.2)); // quiet screen: back off
    }
    previous = grid;
  }
  const last = previous;
  const final = await finish("timeout", last, { moving: everDiffered });
  // A new or closed window is a meaningful change even if the picture itself looks the same.
  if (final.windowsOpened.length || final.windowsClosed.length) return { ...final, status: "changed" };
  return final;
}

module.exports = { waitForChange };
