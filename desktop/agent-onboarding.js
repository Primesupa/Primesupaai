"use strict";
const $ = id => document.getElementById(id);
const slides = [...document.querySelectorAll(".slide")];
const dots = [...document.querySelectorAll(".dots i")];
let step = 0;
let computerAllowed = false;

function render() {
  slides.forEach((slide, index) => { slide.hidden = index !== step; });
  dots.forEach((dot, index) => dot.classList.toggle("on", index === step));
  $("back").hidden = step === 0;
  const last = step === slides.length - 1;
  $("next").textContent = last ? "Get started" : "Continue";
  $("next").disabled = last && !computerAllowed;
}
function go(delta) { step = Math.max(0, Math.min(slides.length - 1, step + delta)); render(); }

async function allow(kind, button) {
  button.disabled = true;
  $("perm-note").textContent = "";
  try {
    const result = await window.onboarding.allow(kind === "mic");
    const state = result && result.permissions;
    const ok = kind === "mic" ? Boolean(state && state.microphone && state.microphone.consented) : Boolean(state && state.screenRecording && state.screenRecording.ready);
    if (kind === "computer") computerAllowed = ok;
    if (ok) { button.textContent = "Allowed"; button.classList.add("on"); }
    else {
      button.disabled = false;
      $("perm-note").textContent = result && result.needsOsPermission
        ? "Allow Supacactus in your system privacy settings, then press Allow again."
        : "That could not be turned on. Check your system settings and try again.";
    }
  } catch {
    button.disabled = false;
    $("perm-note").textContent = "That could not be turned on. Please try again.";
  }
  render();
}

$("back").addEventListener("click", () => go(-1));
$("next").addEventListener("click", () => { if (step === slides.length - 1) window.onboarding.finish(); else go(1); });
$("close").addEventListener("click", () => window.onboarding.close());
$("allow-computer").addEventListener("click", event => allow("computer", event.currentTarget));
$("allow-mic").addEventListener("click", event => allow("mic", event.currentTarget));
$("learn").addEventListener("click", event => { event.preventDefault(); window.onboarding.learnMore(); });
document.addEventListener("keydown", event => {
  if (event.key === "Escape") window.onboarding.close();
  if (event.key === "ArrowRight" && step < slides.length - 1) go(1);
  if (event.key === "ArrowLeft" && step > 0) go(-1);
});
window.onboarding.info().then(info => {
  if (!info) return;
  if (info.hotkey) $("hotkey-label").textContent = String(info.hotkey).slice(0, 40);
  if (info.startAtPermissions) { step = slides.length - 1; }
  const state = info.permissions;
  if (state && state.screenRecording && state.screenRecording.ready) { computerAllowed = true; $("allow-computer").textContent = "Allowed"; $("allow-computer").classList.add("on"); $("allow-computer").disabled = true; }
  if (state && state.microphone && state.microphone.consented) { $("allow-mic").textContent = "Allowed"; $("allow-mic").classList.add("on"); $("allow-mic").disabled = true; }
  render();
}).catch(() => {});
render();
