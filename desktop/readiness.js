"use strict";
// Is what is on the screen ready to use? Decided from the pixels and the window title, not from load events or fixed delays.
// Generic: it says nothing about chess or any one site. States: unavailable, blank, loading, ready (with a moving flag).
const { compareGrids, textureOf } = require("./frame-diff");

const LOADING_TITLE = /^\s*$|^(?:loading|connecting|about:blank|new tab|just a moment|attention required)\b|^https?:\/\/\S+$|\bloading\.{0,3}\s*$/i;

// Keeps only samples that are really new: captured after startedAt (when given) and with a sequence number not seen before.
// A repeated or older sample is dropped, so three copies of one picture can never pass as three observations.
function freshOnly(grids, startedAt) {
  const seen = new Set();
  let lastAt = -Infinity;
  const out = [];
  for (const grid of grids) {
    if (!grid || !grid.luma) continue;
    if (Number.isFinite(startedAt) && Number.isFinite(grid.capturedAt) && grid.capturedAt < startedAt) continue;
    if (Number.isFinite(grid.seq)) { if (seen.has(grid.seq)) continue; seen.add(grid.seq); }
    if (Number.isFinite(grid.capturedAt)) { if (grid.capturedAt < lastAt) continue; lastAt = grid.capturedAt; }
    out.push(grid);
  }
  return out;
}

function assess({ grids, title = "", exclude = [], startedAt } = {}) {
  const offered = (Array.isArray(grids) ? grids : []).filter(grid => grid && grid.luma).length;
  const good = freshOnly(Array.isArray(grids) ? grids : [], startedAt);
  if (!good.length) return { state: "unavailable", moving: false, movementKnown: false, freshSamples: 0, droppedSamples: offered, spanMs: null, textureRatio: 0, changePercent: 0, titleLooksLoading: false, note: "The screen could not be sampled. Call look_now; if that also fails, tell the person the screen cannot be read." };
  const last = good[good.length - 1];
  const texture = textureOf(last, { exclude });
  let change = 0;
  for (let i = 1; i < good.length; i++) { const diff = compareGrids(good[i - 1], good[i], { exclude }); if (diff.ok) change = Math.max(change, diff.percent); }
  const titleLoading = LOADING_TITLE.test(String(title || ""));
  const ratio = texture.ok ? texture.ratio : 0;
  const moving = change >= 2;
  const movementKnown = good.length >= 2;
  const first = good[0], spanMs = Number.isFinite(first.capturedAt) && Number.isFinite(last.capturedAt) ? last.capturedAt - first.capturedAt : null;
  let state, note;
  if (ratio < 0.012) {
    state = titleLoading || moving ? "loading" : "blank";
    note = state === "loading" ? "Almost nothing is drawn yet and it is still changing. Use wait_for_change (reason: the page to appear), then check again." : "The window is almost blank. If you just opened something, use wait_for_change once. If it stays blank, tell the person.";
  } else if (titleLoading && ratio < 0.06 && moving) {
    state = "loading"; note = "The page is still drawing. Use wait_for_change, then check again.";
  } else {
    state = "ready";
    note = "Visible content is on screen" + (moving ? " (parts of it are still moving, such as an animation, a clock or a video)" : " and it is steady") + ". Do not say it is still loading. Read the newest picture and act on what you see. If the thing you need is not visible, say what is visible instead.";
  }
  if (!movementKnown) note += " Only one fresh sample was available, so whether it is still changing is unknown.";
  return { state, moving, movementKnown, freshSamples: good.length, droppedSamples: offered - good.length, spanMs, textureRatio: ratio, changePercent: Math.round(change * 100) / 100, titleLooksLoading: titleLoading, note };
}

module.exports = { assess, freshOnly, LOADING_TITLE };
