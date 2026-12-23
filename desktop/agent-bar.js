"use strict";
const $ = id => document.getElementById(id);
let expanded = false;
let mode = "guide";
let active = false;
let liveConnected = false;
let micAvailable = false;
let micEnabled = false;
let permissionsOpen = false;
let permissionState = null;
let pendingConfirmation = null;
let actionLog = [];
let statusNote = "";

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
function render() {
  $("orb").hidden = expanded;
  $("panel").hidden = !expanded;
  $("permissions").hidden = !permissionsOpen;
  $("control-confirm").hidden = !pendingConfirmation;
  $("access").setAttribute("aria-expanded", String(permissionsOpen));
  $("mode").textContent = mode === "guide" ? "Guide mode" : "Control mode";
  $("mode").setAttribute("aria-pressed", String(mode === "control"));
  $("state").textContent = liveConnected ? "Live · 1 fps" : active ? "Session active" : "Ready";
  $("hint").textContent = statusNote ? statusNote : liveConnected ? (mode === "control" ? "Control mode · Move mouse or Stop to take over" : "Live vision · selected window only") : mode === "guide" ? "Guide mode · No computer input" : "Control mode · Permission gated";
  $("live-output").hidden = !liveConnected && !$("live-output").textContent;
  $("mic-toggle").disabled = !liveConnected || !micAvailable;
  $("mic-toggle").textContent = micEnabled ? "Mute" : "Mic muted";
  $("mic-toggle").classList.toggle("is-on", micEnabled);
  $("stop").disabled = !active;
  if (expanded) requestAnimationFrame(() => window.agentBar.resize($("panel").offsetHeight + 4));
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
    ? "Native Accessibility integration is not available on this platform build yet. Control Mode stays locked."
    : !access.ready
      ? "Grant Screen Recording and Accessibility before enabling computer control."
      : control.ready
        ? "Permissions are active. You can revoke any permission here or press STOP at any time."
        : "Windows UI Automation is available. Control Mode asks before each click or consequential action.";
}

async function refreshPermissions() {
  try {
    const result = await window.agentBar.permissions.status();
    if (result && result.ok) {
      permissionState = result.permissions;
      if (!permissionState.controlMode.ready) mode = "guide";
      renderPermissions();
      render();
    }
  } catch { $("permission-note").textContent = "Permission status is temporarily unavailable."; }
}

$("orb").addEventListener("click", () => { expanded = true; window.agentBar.expand(); render(); $("task").focus(); });
$("min").addEventListener("click", () => { expanded = false; window.agentBar.minimise(); render(); });
$("close").addEventListener("click", () => { active = false; window.agentBar.stop(); expanded = false; window.agentBar.minimise(); render(); });
$("access").addEventListener("click", () => { permissionsOpen = !permissionsOpen; render(); if (permissionsOpen) refreshPermissions(); });
$("mode").addEventListener("click", () => {
  if (active) { $("hint").textContent = "Stop the current session before changing modes."; return; }
  if (mode === "guide" && !permissionState?.controlMode?.ready) {
    permissionsOpen = true;
    render();
    refreshPermissions();
    return;
  }
  mode = mode === "guide" ? "control" : "guide";
  render();
});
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
        ? "This platform needs its native Accessibility helper before Control Mode can be enabled."
        : result.error === "accessibility-required"
          ? "Grant Accessibility first."
          : result.error === "os-permission-required" || result.needsOsPermission
            ? "Allow Primesupa in your operating system's privacy settings, then refresh."
            : "That permission could not be granted. Check your operating system settings.";
    }
  } catch { $("permission-note").textContent = "Permission update failed. Please try again."; }
  finally { await refreshPermissions(); button.disabled = false; }
}));
$("stop").addEventListener("click", () => { active = false; if(pendingConfirmation)window.agentBar.decideControl(pendingConfirmation.id,false); pendingConfirmation=null; window.agentBar.stop(); render(); });
$("control-cancel").addEventListener("click",()=>{if(pendingConfirmation)window.agentBar.decideControl(pendingConfirmation.id,false);pendingConfirmation=null;render();});
$("control-allow").addEventListener("click",()=>{if(pendingConfirmation)window.agentBar.decideControl(pendingConfirmation.id,true);pendingConfirmation=null;render();});
window.agentBar.onControlConfirmation(payload=>{if(!payload||typeof payload.id!=="string")return;pendingConfirmation=payload;expanded=true;window.agentBar.expand();$("control-confirm-note").textContent="Allow Primesupa to "+String(payload.action||"interact with")+" “"+String(payload.target||"selected control").slice(0,100)+"”? This approval applies to this action only.";render();$("control-allow").focus();});
window.agentBar.onControlResult(payload=>{
  if(!payload||typeof payload!=="object")return;
  actionLog.unshift({actionType:String(payload.actionType||"action").slice(0,24),target:String(payload.target||"selected window").slice(0,80),ok:payload.ok===true,error:String(payload.error||"").slice(0,60)});
  actionLog=actionLog.slice(0,4);
  renderActionLog();
});
$("send").addEventListener("click", () => {
  const task = $("task").value.trim();
  if (!task) return;
  if (mode === "control" && !permissionState?.controlMode?.ready) {
    permissionsOpen = true; render(); refreshPermissions(); return;
  }
  window.agentBar.submit({ task, mode });
  $("task").value = "";
});
$("task").addEventListener("keydown", event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); $("send").click(); } });
window.agentBar.onToggle(() => { expanded = !expanded; if (expanded) window.agentBar.expand(); else window.agentBar.minimise(); render(); });
window.agentBar.onState(state => { statusNote = state && typeof state.message === "string" ? state.message.slice(0, 140) : ""; active = Boolean(state.active); if (!active) { liveConnected = false; micAvailable = false; micEnabled = false; $("live-output").textContent = ""; } render(); });
window.agentBar.onLiveState(connected => { liveConnected = Boolean(connected); if (liveConnected) statusNote = ""; render(); });
window.agentBar.onLiveMessage(message => { $("live-output").textContent = String(message || "").slice(0, 3000); render(); });
window.agentBar.onMicState(state => { micAvailable = Boolean(state.available); micEnabled = Boolean(state.enabled); render(); });
$("mic-toggle").addEventListener("click", () => window.agentBar.toggleMic());
window.agentBar.onEmergencyStop(() => { active = false; if(pendingConfirmation)window.agentBar.decideControl(pendingConfirmation.id,false); pendingConfirmation=null; render(); });
window.agentBar.permissions.onState(state => { if (state && state.permissions) { permissionState = state.permissions; if (!permissionState.controlMode.ready) mode = "guide"; renderPermissions(); render(); } });
refreshPermissions();
render();
