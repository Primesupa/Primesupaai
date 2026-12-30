"use strict";
const $ = id => document.getElementById(id);
let expanded = false;
let active = false;
let liveConnected = false;
let micAvailable = false;
let micEnabled = false;
let actionLog = [];
let badgeShown = null;
let status = null;

function renderActionLog() {
  const section = $("action-log"), list = $("action-log-list");
  list.replaceChildren();
  for (const entry of actionLog) {
    const item = document.createElement("li");
    const status = entry.ok ? "Done" : entry.error === "cancelled" ? "Cancelled" : "Blocked";
    item.textContent = status + " · " + entry.actionType + " · " + entry.target + (entry.error && entry.error !== "cancelled" ? " · " + entry.error : "") + (entry.ms > 0 ? " · " + (entry.ms / 1000).toFixed(1) + "s" : "");
    list.append(item);
  }
  section.hidden = actionLog.length === 0 || Boolean(status);
}
function orbState() {
  if (liveConnected && micEnabled) return "listening";
  if (active) return "thinking";
  return "idle";
}
// No words while it works: a quiet animated indicator on the capsule's badge is the only sign (see agent-bar.css .think).
function render() {
  const showBadge = !expanded && active;
  $("panel").hidden = !expanded;
  $("bar").dataset.state = orbState();
  $("badge").hidden = !showBadge;
  const micButton = $("mic");
  micButton.classList.toggle("on", liveConnected && micEnabled);
  micButton.classList.toggle("muted", liveConnected && !micEnabled);
  micButton.disabled = liveConnected && !micAvailable;
  micButton.title = liveConnected ? (micEnabled ? "Mute microphone" : "Unmute microphone") : "Talk";
  micButton.setAttribute("aria-label", micButton.title);
  micButton.setAttribute("aria-pressed", String(liveConnected && micEnabled));
  $("stop").hidden = !active;
  renderStatus();
  $("send").hidden = active && !$("task").value.trim();
  if (!expanded && badgeShown !== showBadge) { badgeShown = showBadge; window.agentBar.badge(showBadge); }
  if (expanded) { badgeShown = null; requestAnimationFrame(() => window.agentBar.resize($("panel").offsetHeight + 80)); }
}

function submitTask(task, voice) {
  window.agentBar.submit({ task, voice: Boolean(voice) });
}
function expand() { expanded = true; window.agentBar.expand(); render(); $("task").focus(); }
function collapse() { expanded = false; badgeShown = null; window.agentBar.minimise(active); render(); }

$("orb").addEventListener("click", () => { if (expanded) collapse(); else expand(); });
$("settings").addEventListener("click", () => window.agentBar.openSettings());
$("hide").addEventListener("click", () => { if (active) stopAll(); expanded = false; badgeShown = null; window.agentBar.hide(); render(); });

function stopAll() {
  active = false; liveConnected = false; micEnabled = false; micAvailable = false;
  window.agentBar.stop();
  render();
}
$("stop").addEventListener("click", stopAll);
$("badge-stop").addEventListener("click", stopAll);
window.agentBar.onControlResult(payload => {
  if (!payload || typeof payload !== "object") return;
  actionLog.unshift({ actionType: String(payload.actionType || "action").slice(0, 24), target: String(payload.target || "selected window").slice(0, 80), ok: payload.ok === true, error: String(payload.error || "").slice(0, 60), ms: Number(payload.ms) || 0 });
  actionLog = actionLog.slice(0, 4);
  renderActionLog();
  render();
});

const STATE_LABEL = { running: "Running", waiting: "Waiting", ok: "Verified", sent: "Sent", uncertain: "Unsure", failed: "Failed", cancelled: "Cancelled" };
function setRow(id, text, dotState) {
  const row = $(id);
  row.querySelector(".txt").textContent = text || "—";
  const dot = row.querySelector(".dot");
  if (dot) dot.dataset.s = dotState || "idle";
}
function renderPlan(plans, taskState) {
  const list = $("st-plan"), steps = plans && Array.isArray(plans.steps) ? plans.steps : [];
  list.replaceChildren();
  list.hidden = steps.length === 0;
  $("st-plans").hidden = steps.length === 0 && !(plans && plans.text) && taskState !== "working" && taskState !== "waiting";
  setRow("st-plans", steps.length ? steps.filter(step => step.status === "done").length + " of " + steps.length + " steps done" : plans && plans.text || "Asking the model for a plan");
  for (const step of steps) {
    const item = document.createElement("li");
    item.dataset.s = step.status;
    item.textContent = step.text;
    list.append(item);
  }
}
function renderStatus() {
  const panel = $("status-panel");
  panel.hidden = !status || !active;
  if (panel.hidden) return;
  setRow("st-sees", status.sees && status.sees.text, status.sees && status.sees.state);
  const objective = status.understands && status.understands.objective;
  setRow("st-understands", objective || "Waiting for a task");
  renderPlan(status.plans, status.understands && status.understands.taskState);
  setRow("st-doing", status.doing && status.doing.text, status.doing && status.doing.state);
  const p = status.progress || {}, progress = $("st-progress");
  progress.hidden = !p.total;
  progress.textContent = p.total ? p.total + " action" + (p.total === 1 ? "" : "s") + " · " + p.verified + " verified" + (p.sent ? " · " + p.sent + " not checked" : "") + (p.uncertain ? " · " + p.uncertain + " unsure" : "") + (p.failed ? " · " + p.failed + " failed" : "") : "";
  const list = $("st-actions");
  list.replaceChildren();
  for (const entry of (status.actions || []).slice(0, 5)) {
    const item = document.createElement("li");
    item.dataset.s = entry.state;
    const label = document.createElement("span"); label.className = "chip"; label.textContent = STATE_LABEL[entry.state] || entry.state;
    const text = document.createElement("span"); text.className = "what";
    text.textContent = entry.name + (entry.target ? " · " + entry.target : "") + (entry.detail && entry.state !== "ok" ? " · " + entry.detail : "") + (entry.ms > 0 && entry.state !== "running" ? " · " + (entry.ms / 1000).toFixed(1) + "s" : "");
    item.append(label, text);
    list.append(item);
  }
  const error = $("st-error");
  error.hidden = !status.error;
  error.textContent = status.error || "";
}
window.agentBar.onStatus(payload => {
  status = payload && typeof payload === "object" ? payload : null;
  renderStatus();
  if (expanded) requestAnimationFrame(() => window.agentBar.resize($("panel").offsetHeight + 80));
});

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
  if (!active) { status = null; liveConnected = false; micAvailable = false; micEnabled = false; }
  render();
});
window.agentBar.onMusic(on => { $("bar").dataset.music = on ? "on" : "off"; });
window.agentBar.onVoiceLevel(level => { $("bar").dataset.voice = String(Math.max(0, Math.min(1, level)).toFixed(2)); });
window.agentBar.onLiveState(connected => { liveConnected = Boolean(connected); render(); });
window.agentBar.onMicState(state => { micAvailable = Boolean(state.available); micEnabled = Boolean(state.enabled); render(); });
window.agentBar.onEmergencyStop(() => { active = false; liveConnected = false; render(); });
render();
