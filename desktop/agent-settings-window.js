"use strict";
const $ = id => document.getElementById(id);
let state = null;
let savedTimer = null;

function flash(text) {
  $("saved").textContent = text;
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => { $("saved").textContent = ""; }, 2200);
}
function summarise(text) {
  const value = String(text || "").trim();
  return value ? (value.length > 70 ? value.slice(0, 70) + "…" : value) : "Tell Supacactus how you like things done.";
}
function render() {
  if (!state) return;
  const { settings, permissions, options } = state;
  const hotkey = $("hotkey");
  if (!hotkey.options.length) for (const item of options.hotkeys) hotkey.add(new Option(item.label, item.id));
  hotkey.value = settings.hotkey;
  $("modelSpeed").value = settings.modelSpeed;
  $("mouseSpeed").value = settings.mouseSpeed;
  $("pointerMode").value = settings.pointerMode;
  $("memory").value = settings.memory === false ? "off" : "on";
  $("instructions-summary").textContent = summarise(settings.customInstructions);
  const computer = Boolean(permissions && permissions.screenRecording && permissions.screenRecording.ready);
  const mic = Boolean(permissions && permissions.microphone && permissions.microphone.consented);
  $("access-note").textContent = computer ? "Supacactus can see your screen and use your mouse and keyboard while it is working." : "Off. Supacactus cannot see or control anything.";
  $("access").textContent = computer ? "Turn off" : "Allow";
  $("mic-note").textContent = mic ? "Voice is allowed. You can mute it from the orb at any time." : "Off. You can still type to Supacactus.";
  $("mic").textContent = mic ? "Turn off" : "Allow";
}
async function load() {
  try { state = await window.supacactus.get(); render(); } catch { flash("Settings are unavailable right now."); }
}
async function save(patch) {
  try {
    const result = await window.supacactus.set(patch);
    if (result && result.settings) { state.settings = result.settings; if (result.hotkeyError) flash("That shortcut is already used by another app."); else flash("Saved"); }
  } catch { flash("That could not be saved."); }
  await load();
}

for (const id of ["hotkey", "modelSpeed", "mouseSpeed", "pointerMode"]) $(id).addEventListener("change", event => save({ [id]: event.target.value }));
$("memory").addEventListener("change", event => save({ memory: event.target.value === "on" }));
$("clear-memory").addEventListener("click", async () => {
  try { await window.supacactus.clearMemory(); $("memory-note").textContent = "Cleared."; } catch { $("memory-note").textContent = "That could not be cleared."; }
});
$("edit-instructions").addEventListener("click", () => {
  $("instructions").value = state ? state.settings.customInstructions : "";
  $("count").textContent = $("instructions").value.length + " / 600";
  $("instructions-editor").hidden = false;
  $("instructions").focus();
});
$("instructions").addEventListener("input", () => { $("count").textContent = $("instructions").value.length + " / 600"; });
$("cancel-instructions").addEventListener("click", () => { $("instructions-editor").hidden = true; });
$("save-instructions").addEventListener("click", async () => { await save({ customInstructions: $("instructions").value }); $("instructions-editor").hidden = true; });
async function toggleAccess(key, button) {
  button.disabled = true;
  const permissions = state && state.permissions;
  const on = key === "computer" ? Boolean(permissions && permissions.screenRecording && permissions.screenRecording.ready) : Boolean(permissions && permissions.microphone && permissions.microphone.consented);
  try { await window.supacactus.access(key, !on); } catch { flash("That could not be changed."); }
  await load();
  button.disabled = false;
}
$("access").addEventListener("click", event => toggleAccess("computer", event.currentTarget));
$("mic").addEventListener("click", event => toggleAccess("mic", event.currentTarget));
$("tour").addEventListener("click", () => window.supacactus.replayTour());
$("privacy").addEventListener("click", () => window.supacactus.privacy());
$("close").addEventListener("click", () => window.supacactus.close());
document.addEventListener("keydown", event => { if (event.key === "Escape") window.supacactus.close(); });
load();
