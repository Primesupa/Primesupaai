"use strict";
// Draws the one note. It is only text. While the words are being written a tiny dot travels along the bubble's edge;
// when the last word lands the dot glides to its resting place beside the note and stays still. One animation loop, only while writing.
const $ = id => document.getElementById(id);
const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let current = null, shownId = 0, raf = 0, closeTimer = null, interactiveNow = false, dotS = 0, geo = null;

function setInteractive(on) { if (interactiveNow !== on) { interactiveNow = on; window.agentNote.interactive(on); } }

// ---- the edge: a rounded rectangle walked clockwise from the top-left corner's end ----
function makeEdge(w, h, r) {
  r = Math.max(2, Math.min(r, h / 2, w / 2));
  const arc = Math.PI * r / 2, top = w - 2 * r, side = h - 2 * r;
  const parts = [["l", top], ["a", arc], ["l", side], ["a", arc], ["l", top], ["a", arc], ["l", side], ["a", arc]];
  const perimeter = parts.reduce((n, p) => n + p[1], 0);
  const at = s0 => {
    let s = ((s0 % perimeter) + perimeter) % perimeter;
    // pieces in order: top (→), TR arc, right (↓), BR arc, bottom (←), BL arc, left (↑), TL arc
    if (s <= top) return { x: r + s, y: 0 }; s -= top;
    if (s <= arc) { const a = s / r; return { x: w - r + Math.sin(a) * r, y: r - Math.cos(a) * r }; } s -= arc;
    if (s <= side) return { x: w, y: r + s }; s -= side;
    if (s <= arc) { const a = s / r; return { x: w - r + Math.cos(a) * r, y: h - r + Math.sin(a) * r }; } s -= arc;
    if (s <= top) return { x: w - r - s, y: h }; s -= top;
    if (s <= arc) { const a = s / r; return { x: r - Math.sin(a) * r, y: h - r + Math.cos(a) * r }; } s -= arc;
    if (s <= side) return { x: 0, y: h - r - s }; s -= side;
    const a = s / r; return { x: r - Math.cos(a) * r, y: r - Math.sin(a) * r };
  };
  // resting place: the middle of the left edge
  const rest = perimeter - arc - side / 2;
  return { perimeter, at, rest };
}
function measure() {
  const b = $("body"); const w = b.offsetWidth, h = b.offsetHeight;
  geo = makeEdge(w, h, 15); return geo;
}
function placeDot(s) { dotS = s; const p = geo.at(s); $("dot").style.transform = "translate(" + p.x.toFixed(1) + "px," + p.y.toFixed(1) + "px)"; }

const easeOut = t => 1 - Math.pow(1 - t, 3);
function write(note, keepDot) {
  cancelAnimationFrame(raf);
  const text = String(note.text);
  $("shown").textContent = ""; $("rest").textContent = text;
  $("actions").replaceChildren(); $("actions").hidden = true;
  const showActions = () => {
    for (const a of note.actions || []) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "hit" + (a.primary ? " primary" : ""); b.textContent = a.label;
      b.addEventListener("click", ev => { ev.stopPropagation(); window.agentNote.act(note.id, a.id); });
      $("actions").append(b);
    }
    $("actions").hidden = !(note.actions && note.actions.length);
    measure(); placeDot(dotS);
  };
  // Actions take room, so they are laid out first (invisible) to keep the bubble one size, then revealed with the end of the text.
  if (note.actions && note.actions.length) { $("actions").style.visibility = "hidden"; showActions(); }
  measure();
  if (reduced()) { $("shown").textContent = text; $("rest").textContent = ""; $("actions").style.visibility = ""; placeDot(geo.rest); return; }
  if (!keepDot) dotS = geo.rest - geo.perimeter * 0.5; // starts on the far side of the bubble so the first sweep is visible
  const perChar = Math.max(14, Math.min(34, 3400 / Math.max(1, text.length)));
  const start = performance.now(); let last = start, settleFrom = 0, settleStart = 0, settleDist = 0, settleDur = 0, writing = true;
  const frame = now => {
    const dt = Math.min(48, now - last); last = now;
    if (writing) {
      const elapsed = now - start;
      const n = Math.min(text.length, Math.floor(elapsed / perChar));
      $("shown").textContent = text.slice(0, n); $("rest").textContent = text.slice(n);
      const ramp = Math.min(1, elapsed / 320); // the dot eases into motion
      placeDot(dotS + 0.17 * dt * (0.25 + 0.75 * ramp));
      if (n >= text.length) {
        writing = false; settleFrom = dotS; settleStart = now;
        let d = ((geo.rest - settleFrom) % geo.perimeter + geo.perimeter) % geo.perimeter; if (d < 60) d += geo.perimeter;
        settleDist = d; settleDur = Math.max(420, Math.min(1200, d * 2.2));
        $("actions").style.visibility = "";
      }
    } else {
      const t = Math.min(1, (now - settleStart) / settleDur);
      placeDot(settleFrom + settleDist * easeOut(t));
      if (t >= 1) { placeDot(geo.rest); raf = 0; return; }
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
}

// The bubble hugs the corner or edge of its window that the placement chose (alignH / alignV), so it sits exactly where it was placed.
function applyPlacement(payload) {
  const stage = $("stage");
  stage.dataset.placement = ["above", "below", "left", "right"].includes(payload.placement) ? payload.placement : "below";
  stage.dataset.h = ["start", "center", "end"].includes(payload.alignH) ? payload.alignH : "";
  stage.dataset.v = ["start", "center", "end"].includes(payload.alignV) ? payload.alignV : "";
}
function show(payload) {
  if (!payload || !payload.note) return;
  const note = payload.note, el = $("note");
  applyPlacement(payload);
  clearTimeout(closeTimer);
  const wasOpen = !el.hidden && el.dataset.phase !== "out";
  current = note; shownId = note.id;
  el.hidden = false; el.dataset.important = String(note.persistent === true);
  // A note whose words change is written again in the same bubble; the dot carries on from where it is. Nothing is stacked.
  if (!wasOpen) { el.dataset.phase = "in"; dotS = 0; }
  write(note, wasOpen);
}
function hide() {
  const el = $("note");
  cancelAnimationFrame(raf); raf = 0;
  if (el.hidden) { window.agentNote.hidden(); return; }
  setInteractive(false); el.dataset.phase = "out";
  closeTimer = setTimeout(() => { el.hidden = true; shownId = 0; current = null; el.dataset.phase = ""; window.agentNote.hidden(); }, reduced() ? 0 : 220);
}

// Clicks fall through to whatever is under the note except on the bubble itself (a click on it dismisses an information note).
document.addEventListener("pointerover", event => {
  const el = event.target instanceof Element ? event.target : null;
  setInteractive(Boolean(el && (el.closest(".hit") || el.closest(".body"))));
});
document.addEventListener("pointerleave", () => setInteractive(false));
$("body").addEventListener("click", () => { if (shownId && current && !(current.actions && current.actions.length)) window.agentNote.dismiss(shownId); });

window.agentNote.onPlace(payload => { if (payload) applyPlacement(payload); });
window.agentNote.onShow(show);
window.agentNote.onHide(hide);
window.agentNote.onTheme(theme => { document.documentElement.dataset.appTheme = theme === "light" ? "light" : "dark"; });
window.agentNote.ready();
