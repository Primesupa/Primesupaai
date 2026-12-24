"use strict";
const $ = id => document.getElementById(id);
let expanded = false;
let active = false;
let liveConnected = false;
let micAvailable = false;
let micEnabled = false;
let speaking = false;
let speakTimer = null;
let permissionsOpen = false;
let permissionState = null;
let pendingConfirmation = null;
let actionLog = [];
let statusNote = "";
let lastTask = "";
let setupTask = null;

function renderActionLog() {
  const section = $("action-log"), list = $("action-log-list");
  list.replaceChildren();
  for (const entry of actionLog) {
    const item = document.createElement("li");
    const status = entry.ok ? "Done" : entry.error === "cancelled" ? "Cancelled" : "Blocked";
    item.textContent = status + " · " + entry.actionType + " · " + entry.target + (entry.error && entry.error !== "cancelled" ? " · " + entry.error : "");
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
function render() {
  $("orb").hidden = expanded;
  $("panel").hidden = !expanded;
  $("bar").dataset.state = orbState();
  $("permissions").hidden = !permissionsOpen;
  $("setup").hidden = !setupTask;
  $("control-confirm").hidden = !pendingConfirmation;
  $("access").setAttribute("aria-expanded", String(permissionsOpen));
  const controlReady = Boolean(permissionState && permissionState.controlMode && permissionState.controlMode.ready);
  $("state").textContent = liveConnected ? "Live · 1 fps" + (lastTask ? " · " + lastTask : "") : active ? "Working" + (lastTask ? " · " + lastTask : "") : lastTask ? "You: " + lastTask : "Ready";
  $("hint").textContent = statusNote ? statusNote : liveConnected ? (controlReady ? "Move mouse or Stop to take over · Esc twice to stop" : "Primesupa can see your screen and guide you") : "Ctrl+0 to reopen · Esc twice to stop";
  $("live-output").hidden = !$("live-output").textContent;
  $("mic-toggle").hidden = !liveConnected;
  $("mic-toggle").disabled = !liveConnected || !micAvailable;
  $("mic-toggle").textContent = micEnabled ? "Mute" : "Mic muted";
  $("mic-toggle").classList.toggle("is-on", micEnabled);
  $("mic").classList.toggle("on", liveConnected && micEnabled);
  $("stop").hidden = !active;
  $("send").hidden = active && !$("task").value.trim();
  if (expanded) requestAnimationFrame(() => window.agentBar.resize($("panel").offsetHeight + 10));
}

function renderPermissions() {
  if (!permissionState) return;
  const labels = {
    screenRecording: "Screen",
    accessibility: "Accessibility",
    microphone: "Microphone",
    controlMode: "Control mode"
  };
  for (const [key, label] of Object.entries(labels)) {
    const state = permissionState[key];
    const button = document.querySelector('[data-permission="' + key + '"]');
    button.disabled = !state.supported || (key === "controlMode" && !permissionState.accessibility.ready);
    const value = state.ready ? "On" : key === "controlMode" && state.consented ? "Not ready" : state.consented && state.os !== "granted" && state.os !== "managed-by-app" ? "Needs OS setup" : "Off";
    button.textContent = label + " · " + value;
    button.setAttribute("aria-pressed", String(state.consented));
    button.title = state.ready ? "Revoke " + label.toLowerCase() : "Grant " + label.toLowerCase();
  }
  const access = permissionState.accessibility;
  const control = permissionState.controlMode;
  $("permission-note").textContent = !access.supported
    ? "Computer control is not available on this platform build yet. Primesupa can still see your screen and guide you."
    : !access.ready
      ? "Grant Screen and Accessibility before enabling computer control."
      : control.ready
        ? "Permissions are active. Turn any off here or press Stop at any time."
        : "Control mode lets Primesupa click and type for you. It asks before anything risky.";
}

async function refreshPermissions() {
  try {
    const result = await window.agentBar.permissions.status();
    if (result && result.ok) {
      permissionState = result.permissions;
      renderPermissions();
      render();
    }
  } catch { $("permission-note").textContent = "Permission status is temporarily unavailable."; }
}

async function grantOne(key) {
  const current = permissionState && permissionState[key];
  if (!current || !current.supported || current.ready) return;
  try {
    const result = await window.agentBar.permissions.grant(key);
    if (result && result.permissions) permissionState = result.permissions;
  } catch { /* the status refresh below shows what is still off */ }
}

function submitTask(task, voice) {
  lastTask = task;
  window.agentBar.submit({ task, voice: Boolean(voice) });
}
function expand() { expanded = true; window.agentBar.expand(); render(); $("task").focus(); }
function collapse() { expanded = false; permissionsOpen = false; window.agentBar.minimise(); render(); }

$("orb").addEventListener("click", expand);
$("min").addEventListener("click", collapse);
$("access").addEventListener("click", () => { permissionsOpen = !permissionsOpen; render(); if (permissionsOpen) refreshPermissions(); });
document.querySelectorAll("[data-permission]").forEach(button => button.addEventListener("click", async () => {
  const key = button.dataset.permission;
  const current = permissionState && permissionState[key];
  if (!current || !current.supported) return;
  button.disabled = true;
  try {
    const result = current.consented
      ? await window.agentBar.permissions.revoke(key)
      : await window.agentBar.permissions.grant(key);
    if (result && result.permissions) permissionState = result.permissions;
    if (result && result.error) {
      $("permission-note").textContent = result.error === "native-helper-unavailable"
        ? "This platform needs its native Accessibility helper before control mode can be enabled."
        : result.error === "accessibility-required"
          ? "Grant Accessibility first."
          : result.error === "os-permission-required" || result.needsOsPermission
            ? "Allow Primesupa in your operating system's privacy settings, then try again."
            : "That permission could not be granted. Check your operating system settings.";
    }
  } catch { $("permission-note").textContent = "Permission update failed. Please try again."; }
  finally { await refreshPermissions(); button.disabled = false; }
}));

$("setup-allow").addEventListener("click", async () => {
  const pending = setupTask;
  $("setup-allow").disabled = true;
  for (const key of ["screenRecording", "accessibility", "microphone", "controlMode"]) await grantOne(key);
  await refreshPermissions();
  $("setup-allow").disabled = false;
  if (permissionState && permissionState.screenRecording && permissionState.screenRecording.ready) {
    setupTask = null;
    render();
    submitTask(pending.task, pending.voice);
  } else {
    statusNote = "Screen access still needs to be allowed in your system settings.";
    permissionsOpen = true;
    render();
  }
});
$("setup-later").addEventListener("click", () => { setupTask = null; statusNote = ""; render(); });

function stopAll() {
  active = false; liveConnected = false; micEnabled = false; micAvailable = false; speaking = false;
  if (pendingConfirmation) window.agentBar.decideControl(pendingConfirmation.id, false);
  pendingConfirmation = null;
  window.agentBar.stop();
  render();
}
$("stop").addEventListener("click", stopAll);
$("control-cancel").addEventListener("click", () => { if (pendingConfirmation) window.agentBar.decideControl(pendingConfirmation.id, false); pendingConfirmation = null; render(); });
$("control-allow").addEventListener("click", () => { if (pendingConfirmation) window.agentBar.decideControl(pendingConfirmation.id, true); pendingConfirmation = null; render(); });
window.agentBar.onControlConfirmation(payload => {
  if (!payload || typeof payload.id !== "string") return;
  pendingConfirmation = payload;
  expanded = true;
  window.agentBar.expand();
  $("control-confirm-note").textContent = "Allow Primesupa to " + String(payload.action || "interact with") + " “" + String(payload.target || "selected control").slice(0, 100) + "”? This approval applies to this action only.";
  render();
  $("control-allow").focus();
});
window.agentBar.onControlResult(payload => {
  if (!payload || typeof payload !== "object") return;
  actionLog.unshift({ actionType: String(payload.actionType || "action").slice(0, 24), target: String(payload.target || "selected window").slice(0, 80), ok: payload.ok === true, error: String(payload.error || "").slice(0, 60) });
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
$("mic-toggle").addEventListener("click", () => window.agentBar.toggleMic());

window.agentBar.onToggle(() => { if (expanded) collapse(); else expand(); });
window.agentBar.onState(state => {
  state = state || {};
  statusNote = typeof state.message === "string" ? state.message.slice(0, 140) : "";
  active = Boolean(state.active);
  if (state.needsSetup) {
    setupTask = { task: String(state.pendingTask || "").slice(0, 1000), voice: Boolean(state.voice) };
    if (!expanded) { expanded = true; window.agentBar.expand(); }
    refreshPermissions();
  }
  if (!active) { liveConnected = false; micAvailable = false; micEnabled = false; speaking = false; if (!state.needsSetup) $("live-output").textContent = ""; }
  render();
});
window.agentBar.onLiveState(connected => { liveConnected = Boolean(connected); if (liveConnected) { statusNote = ""; setupTask = null; } render(); });
window.agentBar.onLiveMessage(message => {
  $("live-output").textContent = String(message || "").slice(0, 3000);
  speaking = true; clearTimeout(speakTimer); speakTimer = setTimeout(() => { speaking = false; render(); }, 1800);
  render();
});
window.agentBar.onMicState(state => { micAvailable = Boolean(state.available); micEnabled = Boolean(state.enabled); render(); });
window.agentBar.onEmergencyStop(() => { active = false; liveConnected = false; speaking = false; if (pendingConfirmation) window.agentBar.decideControl(pendingConfirmation.id, false); pendingConfirmation = null; render(); });
window.agentBar.permissions.onState(state => { if (state && state.permissions) { permissionState = state.permissions; renderPermissions(); render(); } });
refreshPermissions();
render();
