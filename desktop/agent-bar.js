"use strict";
const $ = id => document.getElementById(id);
let expanded = false;
let active = false;
let liveConnected = false;
let micAvailable = false;
let micEnabled = false;

// No words and no dashboard while it works. The capsule only tells the indicator two separate facts: is the microphone open, and is a task running.
// The indicator itself decides "speaking" from the real microphone level (see indicator-model.js).
function render() {
  $("panel").hidden = !expanded;
  $("bar").dataset.mic = liveConnected && micEnabled ? "on" : "off";
  $("bar").dataset.busy = active ? "on" : "off";
  // Quick stop in the capsule's top-left corner while a task runs and the typing bar is closed.
  $("badge-stop").hidden = !(active && !expanded);
  const micButton = $("mic");
  micButton.classList.toggle("on", liveConnected && micEnabled);
  micButton.classList.toggle("muted", liveConnected && !micEnabled);
  micButton.disabled = liveConnected && !micAvailable;
  micButton.title = liveConnected ? (micEnabled ? "Mute microphone" : "Unmute microphone") : "Talk";
  micButton.setAttribute("aria-label", micButton.title);
  micButton.setAttribute("aria-pressed", String(liveConnected && micEnabled));
  $("stop").hidden = !active;
  $("send").hidden = active && !$("task").value.trim();
  if (expanded) { requestAnimationFrame(() => window.agentBar.resize($("panel").offsetHeight + 80)); }
}

function submitTask(task, voice) {
  window.agentBar.submit({ task, voice: Boolean(voice) });
}
function expand() { expanded = true; window.agentBar.expand(); render(); $("task").focus(); }
function collapse() { expanded = false; window.agentBar.minimise(active); render(); }

$("orb").addEventListener("click", () => { if (expanded) collapse(); else expand(); });
$("settings").addEventListener("click", () => window.agentBar.openSettings());
$("hide").addEventListener("click", () => { if (active) stopAll(); expanded = false; window.agentBar.hide(); render(); });

function stopAll() {
  active = false; liveConnected = false; micEnabled = false; micAvailable = false;
  window.agentBar.stop();
  render();
}
$("stop").addEventListener("click", stopAll);
$("badge-stop").addEventListener("click", stopAll);
function send() {
  const task = $("task").value.trim();
  if (!task) return;
  submitTask(task, false);
  $("task").value = "";
  render();
}
$("send").addEventListener("click", send);
$("task").addEventListener("input", render);
$("task").addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); send(); }
  if (event.key === "Escape" && !active) collapse();
});
$("mic").addEventListener("click", () => {
  if (liveConnected) { window.agentBar.toggleMic(); return; }
  submitTask("", true);
});

window.agentBar.onToggle(() => { if (expanded) collapse(); else expand(); });
window.agentBar.onOpen(() => { if (!expanded) expand(); else $("task").focus(); });
window.agentBar.onState(state => {
  state = state || {};
  active = Boolean(state.active);
  if (!active) { liveConnected = false; micAvailable = false; micEnabled = false; }
  render();
});
window.agentBar.onVoiceLevel(level => { $("bar").dataset.voice = String(Math.max(0, Math.min(1, level)).toFixed(2)); });
window.agentBar.onLiveState(connected => { liveConnected = Boolean(connected); render(); });
window.agentBar.onMicState(state => { micAvailable = Boolean(state.available); micEnabled = Boolean(state.enabled); render(); });
window.agentBar.onEmergencyStop(() => { active = false; liveConnected = false; render(); });
render();
