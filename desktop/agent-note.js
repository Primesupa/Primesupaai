"use strict";
// Draws the one note bubble. States: idle (nothing shown), typing (three dots), open (message, revealed word by word),
// swapping (the text of the same bubble changing), closing. The main process decides WHAT to show; this file only draws it.
const $ = id => document.getElementById(id);
const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let shownId = 0, phaseTimer = null, swapTimer = null, closeTimer = null, interactiveNow = false;

function setInteractive(on) { if (interactiveNow !== on) { interactiveNow = on; window.agentNote.interactive(on); } }
function words(text) {
  const out = document.createDocumentFragment();
  String(text).split(/(\s+)/).forEach((part, i, all) => {
    if (!part) return;
    if (/^\s+$/.test(part)) { out.append(document.createTextNode(part)); return; }
    const span = document.createElement("span");
    span.className = "w"; span.style.setProperty("--i", String(Math.min(40, Math.floor(i / 2)))); span.textContent = part;
    out.append(span);
  });
  return out;
}
function fill(note) {
  $("text").replaceChildren(words(note.text));
  $("note").dataset.important = String(note.persistent === true);
  const actions = $("actions");
  actions.replaceChildren();
  actions.hidden = !(note.actions && note.actions.length);
  for (const a of note.actions || []) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "hit" + (a.primary ? " primary" : ""); b.textContent = a.label;
    b.addEventListener("click", () => window.agentNote.act(note.id, a.id));
    actions.append(b);
  }
}
function setPhase(phase) { $("note").dataset.phase = phase; $("stage").dataset.phase = phase; }

function show(payload) {
  if (!payload || !payload.note) return;
  const note = payload.note;
  $("stage").dataset.placement = payload.placement === "above" ? "above" : "below";
  $("note").style.setProperty("--tail-x", (Number(payload.tailX) || 180) + "px");
  clearTimeout(closeTimer);
  const el = $("note");
  const visible = !el.hidden && el.dataset.phase !== "closing";
  if (visible && el.dataset.phase !== "typing") {
    // Already on screen: change the words in place. One bubble, no flash.
    clearTimeout(swapTimer);
    if (reduced()) { fill(note); shownId = note.id; el.dataset.phase = "open"; return; }
    el.dataset.swap = "out";
    swapTimer = setTimeout(() => { fill(note); shownId = note.id; el.dataset.swap = ""; setPhase("open"); }, 200);
    return;
  }
  clearTimeout(phaseTimer);
  el.hidden = false; shownId = note.id;
  fill(note);
  if (reduced()) { setPhase("open"); return; }
  // Typing dots first, then the message grows out of them. Important notes spend less time typing.
  setPhase("typing");
  const pause = note.persistent ? 380 : Math.min(950, 420 + String(note.text).length * 5);
  phaseTimer = setTimeout(() => growIntoMessage(), pause + 220);
}
// The dots pill grows into the message: the bubble's size is animated from the pill to its final size, so nothing jumps.
function growIntoMessage() {
  const body = $("body"), el = $("note");
  const w0 = body.offsetWidth, h0 = body.offsetHeight;
  setPhase("open");
  const w1 = body.offsetWidth, h1 = body.offsetHeight;
  if (reduced() || (w0 === w1 && h0 === h1)) return;
  body.style.transition = "none"; body.style.width = w0 + "px"; body.style.height = h0 + "px"; body.style.overflow = "hidden";
  void body.offsetWidth;
  body.style.transition = "width .46s cubic-bezier(.22,1,.36,1),height .46s cubic-bezier(.22,1,.36,1)";
  body.style.width = w1 + "px"; body.style.height = h1 + "px";
  setTimeout(() => { body.style.transition = ""; body.style.width = ""; body.style.height = ""; body.style.overflow = ""; }, 520);
}
function hide() {
  const el = $("note");
  clearTimeout(phaseTimer); clearTimeout(swapTimer);
  if (el.hidden) { window.agentNote.hidden(); return; }
  setInteractive(false);
  setPhase("closing");
  closeTimer = setTimeout(() => { el.hidden = true; shownId = 0; setPhase("idle"); window.agentNote.hidden(); }, reduced() ? 0 : 280);
}

// Clicks pass straight through the bubble to whatever is under it. Only the close button, action buttons and an important note take the mouse.
document.addEventListener("pointerover", event => {
  const el = event.target instanceof Element ? event.target : null;
  const important = $("note").dataset.important === "true";
  setInteractive(Boolean(el && (el.closest(".hit") || (important && el.closest(".body")))));
});
document.addEventListener("pointerleave", () => setInteractive(false));
$("close").addEventListener("click", () => { if (shownId) window.agentNote.dismiss(shownId); });

// The capsule moved: only the side and the tail change, never the words, so nothing restarts.
window.agentNote.onPlace(payload => {
  if (!payload) return;
  $("stage").dataset.placement = payload.placement === "above" ? "above" : "below";
  $("note").style.setProperty("--tail-x", (Number(payload.tailX) || 180) + "px");
});
window.agentNote.onShow(show);
window.agentNote.onHide(hide);
window.agentNote.onTheme(theme => { document.documentElement.dataset.appTheme = theme === "light" ? "light" : "dark"; });
window.agentNote.ready();
