"use strict";
const $ = id => document.getElementById(id);
let expanded = false;
let active = false;
let liveConnected = false;
let micAvailable = false;
let micEnabled = false;
let speaking = false;
let speakTimer = null;
let pendingConfirmation = null;
let actionLog = [];
let statusNote = "";
let phaseNote = "";
let lastTask = "";
let badgeShown = null;

function renderActionLog() {
  const section = $("action-log"), list = $("action-log-list");
  list.replaceChildren();
  for (const entry of actionLog) {
    const item = document.createElement("li");
    const status = entry.ok ? "Done" : entry.error === "cancelled" ? "Cancelled" : "Blocked";
    item.textContent = status + " · " + entry.actionType + " · " + entry.target + (entry.error && entry.error !== "cancelled" ? " · " + entry.error : "") + (entry.ms > 0 ? " · " + (entry.ms / 1000).toFixed(1) + "s" : "");
    list.append(item);
  }
  section.hidden = actionLog.length === 0;
}
function orbState() {
  if (speaking) return "speaking";
  if (liveConnected && micEnabled) return "listening";
  if (active) return "thinking";
  return "idle";
}
function badgeText() {
  if (speaking) return "Speaking";
  if (liveConnected && micEnabled) return "Listening";
  if (liveConnected) return "Working";
  return "Starting";
}
function render() {
  const showBadge = !expanded && active;
  $("panel").hidden = !expanded;
  $("bar").dataset.state = orbState();
  $("badge").hidden = !showBadge;
  $("badge-text").textContent = badgeText();
  $("control-confirm").hidden = !pendingConfirmation;
  const line = statusNote || (active && phaseNote ? phaseNote : active && lastTask ? "Working · " + lastTask : "");
  $("state").textContent = line;
  $("state").hidden = !line;
  $("live-output").hidden = !$("live-output").textContent;
  const micButton = $("mic");
  micButton.classList.toggle("on", liveConnected && micEnabled);
  micButton.classList.toggle("muted", liveConnected && !micEnabled);
  micButton.disabled = liveConnected && !micAvailable;
  micButton.title = liveConnected ? (micEnabled ? "Mute microphone" : "Unmute microphone") : "Talk";
  micButton.setAttribute("aria-label", micButton.title);
  micButton.setAttribute("aria-pressed", String(liveConnected && micEnabled));
  $("stop").hidden = !active;
  $("send").hidden = active && !$("task").value.trim();
  if (!expanded && badgeShown !== showBadge) { badgeShown = showBadge; window.agentBar.badge(showBadge); }
  if (expanded) { badgeShown = null; requestAnimationFrame(() => window.agentBar.resize($("panel").offsetHeight + 80)); }
}

function submitTask(task, voice) {
  lastTask = task;
  window.agentBar.submit({ task, voice: Boolean(voice) });
}
function expand() { expanded = true; window.agentBar.expand(); render(); $("task").focus(); }
function collapse() { expanded = false; badgeShown = null; window.agentBar.minimise(active); render(); }

$("orb").addEventListener("click", () => { if (expanded) collapse(); else expand(); });
$("settings").addEventListener("click", () => window.agentBar.openSettings());
$("hide").addEventListener("click", () => { if (active) stopAll(); expanded = false; badgeShown = null; window.agentBar.hide(); render(); });

function stopAll() {
  active = false; liveConnected = false; micEnabled = false; micAvailable = false; speaking = false;
  if (pendingConfirmation) window.agentBar.decideControl(pendingConfirmation.id, false);
  pendingConfirmation = null;
  window.agentBar.stop();
  render();
}
$("stop").addEventListener("click", stopAll);
$("badge-stop").addEventListener("click", stopAll);
$("control-cancel").addEventListener("click", () => { if (pendingConfirmation) window.agentBar.decideControl(pendingConfirmation.id, false); pendingConfirmation = null; render(); });
$("control-allow").addEventListener("click", () => { if (pendingConfirmation) window.agentBar.decideControl(pendingConfirmation.id, true); pendingConfirmation = null; render(); });
window.agentBar.onControlConfirmation(payload => {
  if (!payload || typeof payload.id !== "string") return;
  pendingConfirmation = payload;
  expanded = true;
  window.agentBar.expand();
  $("control-confirm-note").textContent = "Allow Supacactus to " + String(payload.action || "interact with") + " “" + String(payload.target || "selected control").slice(0, 100) + "”? This approval applies to this action only.";
  render();
  $("control-allow").focus();
});
window.agentBar.onPhase(payload => {
  phaseNote = payload && typeof payload.label === "string" ? payload.label.slice(0, 90) : "";
  render();
});
window.agentBar.onControlResult(payload => {
  if (!payload || typeof payload !== "object") return;
  actionLog.unshift({ actionType: String(payload.actionType || "action").slice(0, 24), target: String(payload.target || "selected window").slice(0, 80), ok: payload.ok === true, error: String(payload.error || "").slice(0, 60), ms: Number(payload.ms) || 0 });
  actionLog = actionLog.slice(0, 4);
  renderActionLog();
  render();
});

function send() {
  const task = $("task").value.trim();
  if (!task) return;
  statusNote = "";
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
  statusNote = "";
  submitTask("", true);
});

window.agentBar.onToggle(() => { if (expanded) collapse(); else expand(); });
window.agentBar.onOpen(() => { if (!expanded) expand(); else $("task").focus(); });
window.agentBar.onState(state => {
  state = state || {};
  statusNote = typeof state.message === "string" ? state.message.slice(0, 140) : "";
  active = Boolean(state.active);
  if (statusNote && !expanded) { expanded = true; window.agentBar.expand(); }
  if (!active) { liveConnected = false; micAvailable = false; micEnabled = false; speaking = false; if (!state.needsSetup) $("live-output").textContent = ""; }
  render();
});
window.agentBar.onMusic(on => { $("bar").dataset.music = on ? "on" : "off"; });
window.agentBar.onVoiceLevel(level => { $("bar").dataset.voice = String(Math.max(0, Math.min(1, level)).toFixed(2)); });
window.agentBar.onLiveState(connected => { liveConnected = Boolean(connected); if (liveConnected) statusNote = ""; render(); });
window.agentBar.onLiveMessage(message => {
  $("live-output").textContent = String(message || "").slice(0, 3000);
  speaking = true; clearTimeout(speakTimer); speakTimer = setTimeout(() => { speaking = false; render(); }, 1800);
  render();
});
window.agentBar.onMicState(state => { micAvailable = Boolean(state.available); micEnabled = Boolean(state.enabled); render(); });
window.agentBar.onEmergencyStop(() => { active = false; liveConnected = false; speaking = false; if (pendingConfirmation) window.agentBar.decideControl(pendingConfirmation.id, false); pendingConfirmation = null; render(); });
render();
