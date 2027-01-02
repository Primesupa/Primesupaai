"use strict";

const { app, BrowserWindow, Menu, dialog, session, shell, screen, ipcMain, desktopCapturer, systemPreferences, globalShortcut, safeStorage, nativeTheme } = require("electron");
const { autoUpdater } = require("electron-updater");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { fileURLToPath } = require("node:url");
const { Readable, Transform } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const { execFile, spawn } = require("node:child_process");
const policy = require("./url-policy");
const { createScreenService } = require("./screen-capture");
const { createLocalWorkspace } = require("./local-workspace");
const { createAgentPermissionService } = require("./agent-permissions");
const { createAgentOverlay } = require("./agent-overlay");
const { createWindowsUiaService } = require("./windows-uia");
const { createInputService, shapePoints, densify } = require("./windows-input");
const { artStrokes } = require("./svg-path");
const { compareGrids, verdict } = require("./frame-diff");
const { createTelemetry } = require("./agent-telemetry");
const { confirmControl } = require("./confirm-state");
const { createTaskState } = require("./task-state");
const { createStatusModel } = require("./status-model");
const { createModelWait } = require("./model-wait");
const { launchOrReuse } = require("./app-reuse");
const { waitForChange } = require("./watch");
const { createCommHub } = require("./comm-events");
const { createNoteOverlay } = require("./note-overlay");
const { restoreBarPosition, keepOnScreen } = require("./note-geometry");
const { assess: assessReadiness } = require("./readiness");
const { changedBox } = require("./frame-diff");
const taskState = createTaskState();
// The Supacactus bar and orb sit at the top centre and move on their own, so they are never counted as a screen change.
const BAR_AREA = { x: 300, y: 0, width: 400, height: 600 };
let lastResultGrid = null, prevTickGrid = null, watchTimer = null, watchBusy = false, waitingNow = false, consecutiveWaitTimeouts = 0;
let lastLookAt = 0, taskStartedAt = 0;
function completionGate() {
  const last = statusModel.lastFinished();
  if (last.running) return { ok: false, reason: "an action is still running. Wait for its result, then call look_now and check the finished result." };
  if (last.state === "failed" || last.state === "uncertain") return { ok: false, reason: "the last action " + (last.state === "failed" ? "failed" : "could not be confirmed") + ". Fix it or call look_now and confirm the result on screen before saying done." };
  if (last.state === "ok") return { ok: true };
  if (lastLookAt > 0 && lastLookAt >= last.at && lastLookAt >= taskStartedAt) return { ok: true };
  return { ok: false, reason: "the result has not been checked. Call look_now, compare what you see with what was asked, then call task_status done again." };
}
const PHASE_LABELS = { working: "Working on the task", waiting: "Waiting for an outside event", blocked: "Blocked", done: "Task completed" };
const telemetry = createTelemetry();
const statusModel = createStatusModel();
const modelWait = createModelWait();
// Everything Supacactus wants the person to know goes through this hub (see comm-events.js). The agent never speaks.
// Informational notes are dismissible; permission requests and critical problems stay until answered.
let noteOverlay = null;
const commHub = createCommHub({
  onChange: (note) => {
    if (!noteOverlay) return;
    try { if (note) noteOverlay.show(note); else noteOverlay.hide(); } catch { /* the overlay must never break the agent */ }
  }
});
// The confirmation id behind a permission note: its key is "perm:<id>".
function commHubKeyFor(noteId) {
  for (const id of pendingControlConfirmations.keys()) if (commHub.idOf("perm:" + id) === noteId) return id;
  return "";
}
function notify(info) { try { return commHub.publish(info); } catch { return { status: "rejected" }; } }
// The state the capsule needs (is a task running, does setup need finishing). No message text goes to the capsule any more.
function agentState(active, extra) { barSend("agent:state", { active: Boolean(active), ...(extra && extra.needsSetup ? { needsSetup: true } : {}) }); }
// Pushes the real agent state to the bar. Throttled, and only while the session is active.
let statusTimer = null, statusLast = 0, statusPending = false, lastStatus = null;
function buildStatus() {
  return statusModel.snapshot({ frames: telemetry.snapshot(), task: taskState.snapshot(), windowName: taskWindow && taskWindow.name, connected: agentLiveConnected, confirming: pendingControlConfirmations.size > 0, model: modelWait.state({ taskOpen: ["working", "waiting"].includes(taskState.snapshot().state) }) });
}
function pushStatus() {
  if (!agentBarWindow || agentBarWindow.isDestroyed()) return;
  const wait = 250 - (Date.now() - statusLast);
  if (wait > 0) { if (!statusPending) { statusPending = true; setTimeout(() => { statusPending = false; pushStatus(); }, wait); } return; }
  statusLast = Date.now();
  try { lastStatus = buildStatus(); } catch { /* diagnostics only: nothing is shown in the capsule any more */ }
}
function startStatusTimer() { if (!statusTimer) statusTimer = setInterval(pushStatus, 1000); }
function stopStatusTimer() { if (statusTimer) { clearInterval(statusTimer); statusTimer = null; } statusModel.reset(); }
const { createAgentSettings } = require("./agent-settings-store");
const { createAgentMemory } = require("./agent-memory");
const { createAppLauncher } = require("./app-launcher");
// The BUA-Dive-derived engine (see agent-engine/NOTICE.md): one source of truth for the task, cancellation generations, the action ledger,
// real-time steering, local reflexes and the session chain. It owns no desktop access; main.js feeds it and asks it.
const { createEngine: createSupaEngine } = require("./agent-engine/core");
const { createGate: createSupaGate } = require("./agent-engine/gate");
const supaSteer = require("./agent-engine/steer");
const supaReflex = require("./agent-engine/reflex");
const { createSessionChain } = require("./agent-engine/session-chain");
// A hidden window that is "occluded" by the OS stops painting, which would freeze the live screen stream. Keep it painting.
app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion");

const APP_URL = policy.resolveAppUrl(process.env.PRIMESUPA_URL);
const APP_ORIGIN = new URL(APP_URL).origin;
const UPDATE_FEED_URL = new URL("/api/desktop/updates/", APP_URL).toString();
const SAFE_PREFS = Object.freeze({ contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, spellcheck: true });
const TRUSTED_LOCAL_PAGES = new Set([
  path.resolve(path.join(__dirname, "offline.html")),
  path.resolve(path.join(__dirname, "update-window.html")),
  path.resolve(path.join(__dirname, "welcome.html"))
]);

let mainWindow = null;
let updateWindow = null;
let welcomeWindow = null;
let agentBarWindow = null;
let agentSettings = null;
let agentMemory = null;
let agentOnboardingWindow = null;
let agentSettingsWindow = null;
let registeredHotkey = "";
let agentPermissions = null;
let agentOverlay = null;
let perceptionService = null;
let inputService = null;
// Anything the model asked for before this moment is obsolete once the person stops it or gives a new instruction.
let lastCancelAt = 0;
const supaEngine = createSupaEngine();
const supaGate = createSupaGate();
let supaSession = null; // created once userData is known
function sessionChain() {
  if (!supaSession) {
    const file = path.join(app.getPath("userData"), "agent-session.json");
    supaSession = createSessionChain({ store: { read: () => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; } }, write: data => { try { fs.writeFileSync(file, JSON.stringify(data)); } catch { /* best effort */ } } } });
    supaSession.load();
  }
  return supaSession;
}
// One task in the engine per request; a request while one runs is steering, never a second task.
function beginEngineTask(text) {
  const started = supaEngine.startTask(text);
  if (started.ok) { try { sessionChain().begin(text, { taskId: started.taskId }); } catch { /* memory is best effort */ } }
  return started;
}
function endEngineTask(outcome, summary) {
  try { if (supaEngine.running) supaEngine.finish(outcome, summary || ""); } catch { /* already finished */ }
  try { sessionChain().end(outcome, summary || ""); } catch { /* memory is best effort */ }
}
// What happened to an action, as evidence: recorded in the engine's ledger and in the session (typed text in protected fields is stored as [hidden]).
function ledgerAction(kind, input, result, verification, startedAt, generation) {
  const status = !result.ok ? (result.error === "cancelled" ? "cancelled" : "failed") : verification && verification.status ? verification.status : "executed";
  const record = { id: "i" + startedAt, taskId: supaEngine.snapshot().taskId, kind, target: String(input && (input.targetName || input.window || input.appName || input.shape) || "").slice(0, 80), status, generation, args: { targetName: input && input.targetName, text: input && input.text, protected: input && input.protected === true }, verification: verification ? { status: verification.status, reason: String(verification.method || "").slice(0, 40) } : null, times: { startedAt, finishedAt: Date.now() } };
  try { supaEngine.recordAction(record); sessionChain().action(record); } catch { /* the ledger never breaks an action */ }
}
// Phases feed the optional status panel only. They are internal task events and are never shown as notes or text on the capsule.
function publishPhase() { pushStatus(); }
function cancelAgentWork() {
  lastCancelAt = Date.now();
  // A new generation: every plan, model reply and queued action stamped with the old one is dead, and the gate forgets its navigation barrier.
  try { if (supaEngine.running) supaEngine.cancel("stopped or changed by the person"); supaGate.onCancel(); } catch { /* engine is advisory here */ }
  if (inputService) void inputService.cancel();
}
let agentInputUntil = 0;
let lastControlCursor = null;
let agentDisplayCache = null;
const listedScreenDisplays = new Map();
let agentMode = "guide";
let screenService = null;
let agentActive = false;
let agentLiveConnected = false;
let agentRendererReady = false;
let agentHostWindow = null;
let agentLauncher = null;
let lastAgentWindow = null;
// The window the work is happening in: whatever was in front after the last thing Supacactus did. If the person switches away in between, it is brought back before the next action.
let taskWindow = null;
let lastInspection = null;
let agentStartTimer = null;
let lastEscape = 0;
let userActiveUntil = 0;
let pendingAgentRequest = null;
const pendingControlConfirmations = new Map();
function cancelPendingControlConfirmations() {
  for (const [id, pending] of pendingControlConfirmations) { clearTimeout(pending.timer); pending.resolve(false); pendingControlConfirmations.delete(id); commHub.resolve("perm:" + id); }
}
// A permission request is answered once, from the note's buttons, by timeout, or by stopping the task. The note goes away in every case.
function settleConfirmation(id, approved) {
  const pending = pendingControlConfirmations.get(id);
  if (!pending) return false;
  pendingControlConfirmations.delete(id);
  clearTimeout(pending.timer);
  commHub.resolve("perm:" + id);
  pushStatus();
  pending.resolve(approved === true);
  return true;
}
function hostSend(channel, payload) {
  if (!agentHostWindow || agentHostWindow.isDestroyed()) return false;
  agentHostWindow.webContents.send(channel, payload);
  return true;
}
function barSend(channel, payload) {
  if (!agentBarWindow || agentBarWindow.isDestroyed()) return false;
  agentBarWindow.webContents.send(channel, payload);
  return true;
}
function dispatchPendingAgentRequest() {
  if (!pendingAgentRequest || !agentRendererReady) return false;
  if (!hostSend("desktop-agent:request", pendingAgentRequest)) return false;
  pendingAgentRequest = null;
  return true;
}
// The live session runs in this hidden page (our own site, same preload as the app) so it never needs the main window.
function ensureAgentHost() {
  if (agentHostWindow && !agentHostWindow.isDestroyed()) return agentHostWindow;
  const win = new BrowserWindow({
    width: 360, height: 220, x: -32000, y: -32000, show: false, frame: false, skipTaskbar: true, focusable: false,
    backgroundColor: "#000000", title: "Primesupa Agent Host",
    webPreferences: { ...SAFE_PREFS, preload: path.join(__dirname, "app-preload.js"), backgroundThrottling: false, autoplayPolicy: "no-user-gesture-required" }
  });
  agentHostWindow = win;
  agentRendererReady = false;
  // Supacactus is silent: whatever the live model streams as audio is muted at the window, so no code path in the page can make a sound.
  // Microphone INPUT is not affected by this.
  try { win.webContents.setAudioMuted(true); } catch { /* not supported */ }
  win.webContents.on("did-start-loading", () => { if (agentHostWindow === win) agentRendererReady = false; });
  win.once("ready-to-show", () => { if (!win.isDestroyed()) win.showInactive(); });
  win.on("closed", () => { if (agentHostWindow === win) { agentHostWindow = null; agentRendererReady = false; } });
  win.loadURL(APP_ORIGIN + "/agent-host.html").catch(() => {});
  return win;
}
// The safety net. If the model goes quiet while the task is still open and the screen has settled on something new,
// the app tells it. Limited, so it can never loop forever.
function startWatchdog() { if (!watchTimer) watchTimer = setInterval(() => { void watchTick(); }, 2000); }
async function watchTick() {
  if (watchBusy || waitingNow || !agentActive || !agentLiveConnected || agentMode !== "control" || !screenService) return;
  const snap = taskState.snapshot();
  if (snap.state !== "working" && snap.state !== "waiting") return;
  watchBusy = true;
  try {
    const grid = await screenService.sampleGrid();
    if (!grid || !grid.ok) return;
    if (!lastResultGrid) { lastResultGrid = grid; return; }
    // Only a change that has stopped moving counts, so a video or animation does not keep waking the model.
    const stillMoving = prevTickGrid && compareGrids(prevTickGrid, grid, { exclude: [BAR_AREA] }).changed >= 8;
    prevTickGrid = grid;
    if (stillMoving) return;
    const diff = compareGrids(lastResultGrid, grid, { exclude: [BAR_AREA] });
    const decision = taskState.watchdog({ changedCells: diff.ok ? diff.changed : 0 });
    if (!decision.nudge) return;
    taskState.nudged();
    telemetry.waited("model-quiet-" + decision.reason, 0);
    publishPhase("detected", decision.reason === "screen-changed" ? "Screen changed, asking to continue" : "No progress, asking to continue");
    lastResultGrid = grid;
    hostSend("desktop-agent:live-text", { text: decision.text });
  } catch { /* try again on the next tick */ } finally { watchBusy = false; }
}
function resetAgentSession(message, category) {
  if (agentStartTimer) { clearTimeout(agentStartTimer); agentStartTimer = null; }
  cancelPendingControlConfirmations();
  try { if (supaEngine.running) supaEngine.cancel(message || "session ended"); supaGate.onCancel(); sessionChain().end("cancelled", ""); supaEngine.release(); } catch { /* engine is advisory here */ }
  agentActive = false; agentLiveConnected = false; pendingAgentRequest = null; lastInspection = null; lastAgentWindow = null; taskWindow = null; agentDisplayCache = null;
  lastCancelAt = Date.now();
  taskState.clear(); lastLookAt = 0; taskStartedAt = 0; lastResultGrid = null; prevTickGrid = null; waitingNow = false; consecutiveWaitTimeouts = 0;
  stopStatusTimer(); modelWait.reset();
  if (watchTimer) { clearInterval(watchTimer); watchTimer = null; }
  publishPhase("", "");
  if (inputService) void inputService.cancel();
  if (screenService) screenService.stop();
  if (perceptionService && typeof perceptionService.stop === "function") perceptionService.stop();
  if (agentOverlay) agentOverlay.clear();
  barSend("agent:live:state", false);
  barSend("agent:mic-state", { available: false, enabled: false });
  agentState(false);
  commHub.clear();
  if (message) notify({ text: message, category: category || "error", key: "session-end", diag: "session-reset" });
  hostSend("desktop-agent:mic-disable");
  hostSend("desktop-agent:stop");
}
let updateCheckInProgress = false;
let macInstallerPath = "";
let pendingSignIn = null;
let queuedDeepLink = process.argv.find(arg => typeof arg === "string" && arg.startsWith(policy.DEEP_LINK_SCHEME + "//")) || "";
let updateState = { status: "idle", currentVersion: app.getVersion(), version: "", notes: "", progress: 0, message: "" };

function stateFile() { return path.join(app.getPath("userData"), "window-state.json"); }

function readState() {
  try {
    const raw = JSON.parse(fs.readFileSync(stateFile(), "utf8"));
    const width = Number(raw.width), height = Number(raw.height);
    if (width >= 480 && height >= 480 && width <= 10000 && height <= 10000) return { width, height, maximized: raw.maximized === true };
  } catch { /* first run or unreadable state */ }
  const area = screen.getPrimaryDisplay().workAreaSize;
  return { width: Math.min(1280, area.width), height: Math.min(840, area.height), maximized: false };
}

function saveState(win) {
  try {
    const bounds = win.isMaximized() ? (win.getNormalBounds ? win.getNormalBounds() : win.getBounds()) : win.getBounds();
    fs.writeFileSync(stateFile(), JSON.stringify({ width: bounds.width, height: bounds.height, maximized: win.isMaximized() }));
  } catch { /* non-critical */ }
}

function openExternal(url) {
  const kind = policy.classifyUrl(url, APP_ORIGIN);
  if (kind === "external") shell.openExternal(url).catch(() => {});
}

function isTrustedLocalPage(value) {
  try {
    const url = new URL(value);
    return url.protocol === "file:" && TRUSTED_LOCAL_PAGES.has(path.resolve(fileURLToPath(url)));
  } catch {
    return false;
  }
}

function welcomeFlagFile() { return path.join(app.getPath("userData"), "welcome-seen"); }
function hasSeenWelcome() { try { return fs.existsSync(welcomeFlagFile()); } catch { return true; } }
function markWelcomeSeen() { try { fs.writeFileSync(welcomeFlagFile(), String(Date.now())); } catch { /* shown again next launch */ } }

// First launch only: a short branded welcome before the app itself opens.
function showWelcome() {
  const win = new BrowserWindow({
    width: 620, height: 700, minWidth: 520, minHeight: 640, show: false, frame: false, resizable: false,
    backgroundColor: "#09090c", title: "Welcome to Primesupa", autoHideMenuBar: true,
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: { ...SAFE_PREFS, preload: path.join(__dirname, "welcome-preload.js") }
  });
  welcomeWindow = win;
  win.once("ready-to-show", () => win.show());
  win.on("closed", () => { if (welcomeWindow === win) welcomeWindow = null; });
  win.loadFile(path.join(__dirname, "welcome.html")).catch(() => {
    welcomeWindow = null;
    win.destroy();
    createWindow();
  });
}

function isWelcomeSender(event) {
  return Boolean(welcomeWindow) && event.sender === welcomeWindow.webContents && isTrustedLocalPage(event.senderFrame && event.senderFrame.url);
}

// Only the signed-in app page itself (top frame, our own origin) may use the desktop bridge.
// A short, safe description of an error: its name and message only (never arguments or user text). The stack is added in development builds.
function describeError(error) {
  const name = error && error.name ? String(error.name) : "Error", message = error && error.message ? String(error.message) : String(error || "");
  const text = (name + ": " + message).replace(/[\r\n]+/g, " ").slice(0, 240);
  if (app.isPackaged) return text;
  return (text + " | " + String(error && error.stack || "").split("\n").slice(1, 4).map(line => line.trim()).join(" <- ")).slice(0, 600);
}

// One sentence about how an action really ended. "Verified" is only said when the screen check confirmed the result.
function describeOutcome(result) {
  const r = result && typeof result === "object" ? result : {};
  if (r.ok !== true) return "Failed: " + String(r.error || "unknown").slice(0, 40);
  const status = r.verification && r.verification.status;
  if (status === "verified") return "Verified: the screen changed as expected";
  if (status === "failed") return "Not verified: no visible change";
  if (status === "uncertain") return "Not verified: could not confirm the result";
  return "Sent, not checked";
}

function isAppSender(event) {
  try {
    const frame = event.senderFrame;
    return Boolean(frame) && frame === event.sender.mainFrame && new URL(frame.url).origin === APP_ORIGIN;
  } catch {
    return false;
  }
}

// Resize the bar around its centre and keep it fully visible on screen.
function resizeAgentBar(width, height) {
  const win = agentBarWindow;
  if (!win || win.isDestroyed()) return;
  const before = win.getBounds();
  const area = screen.getDisplayMatching(before).workArea;
  let x = before.x + Math.round((before.width - width) / 2);
  let y = before.y;
  x = Math.max(area.x + 8, Math.min(x, area.x + area.width - width - 8));
  y = Math.max(area.y + 4, Math.min(y, area.y + area.height - height - 8));
  win.setResizable(true);
  win.setBounds({ x: Math.round(x), y: Math.round(y), width, height });
  win.setResizable(false);
}
function isAgentBarSender(event) {
  return Boolean(agentBarWindow) && !agentBarWindow.isDestroyed() && event.sender === agentBarWindow.webContents;
}
function windowsUiaHelperPath() {
  return app.isPackaged ? path.join(process.resourcesPath, "windows-uia.ps1") : path.join(__dirname, "windows-uia.ps1");
}
function windowsInputHelperPath() {
  return app.isPackaged ? path.join(process.resourcesPath, "windows-input.ps1") : path.join(__dirname, "windows-input.ps1");
}
function configureAgentPermissions() {
  agentPermissions = createAgentPermissionService({
    platform: process.platform, systemPreferences,
    accessibilityHelperAvailable: process.platform === "win32" && fs.existsSync(windowsUiaHelperPath()),
    controlExecutorAvailable: process.platform === "win32" && fs.existsSync(windowsUiaHelperPath()),
    filePath: path.join(app.getPath("userData"), "agent-permissions.json")
  });
  agentSettings = createAgentSettings({ filePath: path.join(app.getPath("userData"), "agent-settings.json") });
  agentMemory = createAgentMemory({ filePath: path.join(app.getPath("userData"), "agent-memory.bin"), safeStorage });
}
// What Supacactus did recently stays on this computer only, and is never stored when the person turned memory off.
function remember(text) { try { if (agentMemory && agentSettings && agentSettings.get().memory !== false) agentMemory.add(text); } catch { /* memory is optional */ } }

const OWN_WINDOW = /^Primesupa Agent/i;
async function agentWindowSources() {
  try {
    // Names and ids only (no thumbnails), so this takes milliseconds instead of seconds.
    const sources = await desktopCapturer.getSources({ types: ["window"], thumbnailSize: { width: 0, height: 0 }, fetchWindowIcons: false });
    return sources.map(source => ({ id: String(source.id), name: String(source.name || "").slice(0, 120), kind: "window" })).filter(item => item && item.kind === "window" && typeof item.name === "string" && item.name.trim() && !OWN_WINDOW.test(item.name));
  } catch { return []; }
}
async function agentWindowTitles() { return (await agentWindowSources()).map(item => item.name.slice(0, 120)).slice(0, 30); }
async function waitForNewWindow(before, timeoutMs) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    await new Promise(resolve => setTimeout(resolve, 150));
    const fresh = (await agentWindowSources()).find(item => !before.has(item.id));
    if (fresh) return fresh;
  }
  return null;
}
const windowHandle = source => Number(String(source.id).split(":")[1]);
// If the person pressed Alt+Tab or clicked another window since the last action, put the task window back in front so keys and clicks never land in the wrong app.
async function guardTaskWindow() {
  if (!taskWindow || !inputService) return "";
  const sources = await agentWindowSources();
  const front = sources[0];
  if (!front || windowHandle(front) === taskWindow.nativeWindowHandle) return "";
  if (!sources.some(item => windowHandle(item) === taskWindow.nativeWindowHandle)) { taskWindow = { name: front.name, nativeWindowHandle: windowHandle(front) }; return ""; }
  let result;
  try { result = await inputService.run([{ t: "focus", handle: taskWindow.nativeWindowHandle }]); } catch { result = { ok: false }; }
  if (!result || result.ok !== true) return "";
  await new Promise(resolve => setTimeout(resolve, 90));
  return taskWindow.name;
}
// After a close request, wait for the result: closed cleanly, a new window (such as "Save changes?") appeared, or nothing changed.
function boundsOfPoints(points) {
  const xs = points.map(point => Number(point.x)).filter(Number.isFinite), ys = points.map(point => Number(point.y)).filter(Number.isFinite);
  if (!xs.length || !ys.length) return null;
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x: x - 10, y: y - 10, width: Math.max(...xs) - x + 20, height: Math.max(...ys) - y + 20 };
}
async function settleAfterClose(handle, before) {
  const until = Date.now() + 1400;
  let stillOpen = true, fresh = null, windows = [];
  while (Date.now() < until) {
    await new Promise(resolve => setTimeout(resolve, 140));
    const sources = await agentWindowSources();
    windows = sources.map(item => item.name.slice(0, 120)).slice(0, 30);
    stillOpen = sources.some(item => windowHandle(item) === handle);
    fresh = sources.find(item => !before.has(item.id)) || null;
    if (fresh) break;
    if (!stillOpen) { await new Promise(resolve => setTimeout(resolve, 260)); const again = (await agentWindowSources()).find(item => !before.has(item.id)); if (again) fresh = again; windows = (await agentWindowTitles()); break; }
  }
  return { closed: !stillOpen && !fresh, dialog: fresh ? fresh.name.slice(0, 120) : null, windows };
}
async function adoptFrontWindow() {
  try {
    const front = (await agentWindowSources())[0];
    if (front) taskWindow = { name: front.name, nativeWindowHandle: windowHandle(front) };
    return front ? front.name : "";
  } catch { return ""; }
}
// Picks the window a tool should act on: by (part of) its title, else the last one used, else the top-most.
async function resolveAgentWindow(title) {
  const sources = await agentWindowSources();
  const wanted = typeof title === "string" ? title.trim().toLowerCase().slice(0, 180) : "";
  let match = null;
  if (wanted) match = sources.find(item => item.name.toLowerCase() === wanted) || sources.find(item => item.name.toLowerCase().includes(wanted));
  else if (lastAgentWindow) match = sources.find(item => Number(String(item.id).split(":")[1]) === lastAgentWindow.nativeWindowHandle);
  if (!match && !wanted) match = sources[0];
  if (!match) return null;
  const handle = Number(String(match.id).split(":")[1]);
  return Number.isSafeInteger(handle) && handle > 0 ? { name: match.name, nativeWindowHandle: handle } : null;
}
function findInspectedElement(handle, action) {
  if (!lastInspection || lastInspection.handle !== handle) return null;
  const id = String(action.targetAutomationId || ""), name = String(action.targetName || "").toLowerCase();
  const list = lastInspection.elements.filter(item => item && item.bounds && !item.offscreen);
  return (id && list.find(item => item.automationId === id)) || (name && (list.find(item => item.name.toLowerCase() === name) || list.find(item => item.name.toLowerCase().includes(name)))) || null;
}
async function moveAgentCursor(target, action, click) {
  if (!agentOverlay || !["invoke", "toggle", "select", "expand", "collapse", "setText", "scroll"].includes(action.type)) return;
  const element = findInspectedElement(target.nativeWindowHandle, action);
  if (!element) return;
  rememberActionTarget(element.bounds);
  const physical = { x: Math.round(element.bounds.x + element.bounds.width / 2), y: Math.round(element.bounds.y + element.bounds.height / 2) };
  let dip = physical;
  try { if (typeof screen.screenToDipPoint === "function") dip = screen.screenToDipPoint(physical); } catch { dip = physical; }
  let display = null;
  try { display = screen.getDisplayNearestPoint(dip); } catch { display = null; }
  agentOverlay.cursor({ x: dip.x, y: dip.y, displayId: display && display.id, click, label: click ? "" : String(action.targetName || "").slice(0, 30) });
  if (!click) await new Promise(resolve => setTimeout(resolve, 260));
}


const FILE_FOLDERS = { desktop: "desktop", documents: "documents", downloads: "downloads" };
const FILE_NAME = /^[^\\/:*?"<>|\u0000-\u001f]{1,100}$/;
const BLOCKED_EXTENSIONS = new Set([".exe", ".bat", ".cmd", ".com", ".msi", ".ps1", ".vbs", ".scr", ".lnk", ".dll", ".jar", ".reg", ".js", ".mjs", ".hta", ".wsf", ".appref-ms", ".url"]);
const TEXT_EXTENSIONS = new Set([".txt", ".md", ".json", ".csv", ".html", ".css", ".py", ".log", ".xml", ".yml", ".yaml", ".sql", ".java", ".c", ".cpp", ".ts"]);
function safeFileName(name, fallbackExtension) {
  const value = String(name || "").trim();
  if (!FILE_NAME.test(value) || value.startsWith(".") || /[. ]$/.test(value) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(value)) return null;
  const extension = path.extname(value).toLowerCase();
  if (BLOCKED_EXTENSIONS.has(extension)) return null;
  return extension || !fallbackExtension ? value : value + fallbackExtension;
}
async function agentFiles(input) {
  const folderKey = FILE_FOLDERS[String(input.folder || "desktop")];
  if (!folderKey) return { ok: false, error: "invalid-folder" };
  const folder = app.getPath(folderKey);
  const inside = name => path.join(folder, name);
  const action = String(input.action || "");
  try {
    if (action === "list") {
      const entries = await fs.promises.readdir(folder, { withFileTypes: true });
      return { ok: true, folder: folderKey, items: entries.filter(entry => !entry.name.startsWith(".") && entry.name.toLowerCase() !== "desktop.ini").slice(0, 80).map(entry => ({ name: entry.name, type: entry.isDirectory() ? "folder" : "file" })) };
    }
    if (action === "create") {
      const name = safeFileName(input.name, ".txt");
      const content = typeof input.content === "string" ? input.content : "";
      if (!name || !TEXT_EXTENSIONS.has(path.extname(name).toLowerCase()) || Buffer.byteLength(content, "utf8") > 262144) return { ok: false, error: "invalid-file" };
      const base = path.basename(name, path.extname(name)), extension = path.extname(name);
      for (let attempt = 0; attempt < 50; attempt++) {
        const candidate = attempt === 0 ? name : base + " (" + (attempt + 1) + ")" + extension;
        try { await fs.promises.writeFile(inside(candidate), content, { encoding: "utf8", flag: "wx" }); if (input.open === true) await shell.openPath(inside(candidate)); return { ok: true, name: candidate, folder: folderKey }; }
        catch (error) { if (!error || error.code !== "EEXIST") throw error; }
      }
      return { ok: false, error: "name-taken" };
    }
    if (action === "rename") {
      const from = safeFileName(input.name), stat0 = from ? await fs.promises.lstat(inside(from)).catch(() => null) : null;
      if (!from || !stat0 || !stat0.isFile() || stat0.isSymbolicLink()) return { ok: false, error: "file-not-found" };
      let to = safeFileName(input.newName, path.extname(from));
      if (!to) return { ok: false, error: "invalid-file" };
      if (await fs.promises.lstat(inside(to)).then(() => true, () => false)) return { ok: false, error: "name-taken" };
      await fs.promises.rename(inside(from), inside(to));
      return { ok: true, name: to, folder: folderKey };
    }
    if (action === "open") {
      const name = safeFileName(input.name), stat = name ? await fs.promises.lstat(inside(name)).catch(() => null) : null;
      if (!name || !stat || stat.isSymbolicLink() || (!stat.isFile() && !stat.isDirectory())) return { ok: false, error: "file-not-found" };
      const failure = await shell.openPath(inside(name));
      return failure ? { ok: false, error: "open-failed" } : { ok: true, name };
    }
  } catch { return { ok: false, error: "file-operation-failed" }; }
  return { ok: false, error: "invalid-input" };
}

// The screen picture the assistant sees maps to the whole captured display on a 0..1000 grid.
async function agentCaptureDisplay() {
  // Remembered when the screen was chosen; the primary display is the safe default.
  if (!agentDisplayCache) agentDisplayCache = screen.getPrimaryDisplay();
  return agentDisplayCache;
}
const FAST_SITES = {
  youtube: "https://www.youtube.com/", google: "https://www.google.com/", gmail: "https://mail.google.com/", github: "https://github.com/", netflix: "https://www.netflix.com/",
  reddit: "https://www.reddit.com/", twitter: "https://x.com/", instagram: "https://www.instagram.com/", facebook: "https://www.facebook.com/",
  "google maps": "https://www.google.com/maps", maps: "https://www.google.com/maps", "google drive": "https://drive.google.com/", whatsapp: "https://web.whatsapp.com/", chatgpt: "https://chatgpt.com/", amazon: "https://www.amazon.com/", wikipedia: "https://www.wikipedia.org/"
};
const FAST_MEDIA = [
  [/^(?:pause|resume|play|stop)(?: the)?(?: music| song| video| track)?$/i, "playpause", "Play/pause"],
  [/^(?:next|skip)(?: the)?(?: song| track| one)?$/i, "nexttrack", "Next track"],
  [/^(?:previous|prev|last|go back)(?: the)?(?: song| track| one)?$/i, "prevtrack", "Previous track"],
  [/^(?:volume up|louder|turn it up|turn (?:the )?volume up)$/i, "volumeup", "Volume up"],
  [/^(?:volume down|quieter|turn it down|turn (?:the )?volume down)$/i, "volumedown", "Volume down"],
  [/^(?:mute|unmute)(?: it| the sound)?$/i, "volumemute", "Mute"]
];
async function runFastCommand(task) {
  try {
    const text = String(task || "").trim().replace(/[.!?]+$/, "").replace(/^(?:please|hey|can you|could you)\s+/i, "");
    if (!text || text.length > 80) return false;
    for (const [pattern, key, label] of FAST_MEDIA) {
      if (!pattern.test(text) || !inputService) continue;
      const result = await inputService.run([{ t: "keys", keys: key }]);
      if (!result.ok) return false;
      notify({ text: label + " done.", category: "explanation", key: "quick" });
      return true;
    }
    const search = /^(?:google|search(?: google)?(?: for)?|search youtube for|youtube search|search on youtube for)\s+(.{2,70})$/i.exec(text);
    if (search) {
      const onYoutube = /youtube/i.test(text.split(/\s+/).slice(0, 4).join(" "));
      const url = (onYoutube ? "https://www.youtube.com/results?search_query=" : "https://www.google.com/search?q=") + encodeURIComponent(search[1].trim());
      await shell.openExternal(url);
      remember("Searched " + (onYoutube ? "YouTube" : "Google") + " for " + search[1].trim().slice(0, 50));
      notify({ text: "Searching for " + search[1].trim().slice(0, 40) + ".", category: "explanation", key: "quick" });
      return true;
    }
    const site = FAST_SITES[text.replace(/^(?:open|go to|launch|start)\s+/i, "").trim().toLowerCase()];
    if (site && /^(?:open|go to|launch|start)\s+/i.test(text)) {
      await shell.openExternal(site);
      remember("Opened website " + new URL(site).hostname);
      notify({ text: "Opened " + new URL(site).hostname.replace(/^www\./, "") + ".", category: "explanation", key: "quick" });
      return true;
    }
    const reflex = supaReflex.match(text);
    if (reflex && inputService && ["keys", "scroll", "window"].includes(reflex.type) && supaReflex.mayRunNow(reflex, { window: taskWindow || { title: "front" } }).ok) {
      const op = reflex.type === "scroll" ? { t: "scroll", x: 500, y: 500, direction: reflex.direction, amount: reflex.amount } : { t: "keys", keys: reflex.type === "window" ? (reflex.state === "minimize" ? "win+down" : "win+up") : reflex.keys };
      if (reflex.type === "scroll") { const display = await agentCaptureDisplay(); const p = mapAgentPoint(display, 500, 500); op.x = p.physical.x; op.y = p.physical.y; }
      const result = await inputService.run([op]);
      if (!result.ok) return false;
      notify({ text: "Done.", category: "explanation", key: "quick" });
      return true;
    }
    const open = /^(?:open|launch|start)\s+(?:the\s+)?([\w][\w .+&'-]{0,50})$/i.exec(text);
    if (!open || !agentLauncher || /\b(?:and|then|to|in|on|for|search|play|with)\b/i.test(open[1])) return false;
    const target = open[1].trim();
    if (/\.(?:com|net|org|io|app|tv|gg|dev|ai)$/i.test(target) && !/\s/.test(target)) {
      await shell.openExternal("https://" + target.toLowerCase());
      remember("Opened website " + target.slice(0, 50));
      notify({ text: "Opened " + target + ".", category: "explanation", key: "quick" });
      return true;
    }
    const result = await agentLauncher.launch(target);
    if (!result || !result.ok) return false;
    remember("Opened app " + String(result.appName || target).slice(0, 60));
    notify({ text: "Opened " + String(result.appName || target).slice(0, 40) + ".", category: "explanation", key: "quick" });
    return true;
  } catch { return false; }
}

function mapAgentPoint(display, nx, ny) {
  const clamp = value => Math.max(0, Math.min(1000, Number.isFinite(Number(value)) ? Number(value) : 0));
  const b = display.bounds;
  const dip = { x: b.x + Math.round(clamp(nx) / 1000 * (b.width - 1)), y: b.y + Math.round(clamp(ny) / 1000 * (b.height - 1)) };
  let physical = dip;
  try { if (typeof screen.dipToScreenPoint === "function") physical = screen.dipToScreenPoint(dip); } catch { physical = dip; }
  return { dip, physical: { x: Math.round(physical.x), y: Math.round(physical.y) } };
}

function configureScreenShare() {
  screenService = createScreenService({ desktopCapturer, systemPreferences, platform: process.platform });
  perceptionService = createWindowsUiaService({ platform: process.platform, helperPath: windowsUiaHelperPath(), execFile });
  inputService = createInputService({ platform: process.platform, helperPath: windowsInputHelperPath(), execFile, spawn, getSpeed: () => (agentSettings ? agentSettings.get().mouseSpeed : "default") });
  agentLauncher = createAppLauncher({ platform: process.platform, execFile, cacheFile: path.join(app.getPath("userData"), "apps-cache.json") });
  // Build the app list in the background so the first "open Spotify" does not have to wait for it.
  setTimeout(() => { agentLauncher.list().catch(() => {}); }, 3000);
  ipcMain.handle("agent:perception:status", event => {
    if (!isAppSender(event)) return { ok: false, error: "denied" };
    const permissions = agentPermissions.status().permissions;
    return { ok: true, supported: process.platform === "win32" && permissions.accessibility.supported, ready: process.platform === "win32" && permissions.accessibility.ready };
  });
  ipcMain.handle("agent:perception:inspect", async (event, windowTitle) => {
    if (!isAppSender(event) || !agentActive || !["guide", "control"].includes(agentMode) || !agentPermissions.isGranted("screenRecording") || !agentPermissions.isGranted("accessibility")) return { ok: false, error: "permission-required" };
    const target = await resolveAgentWindow(windowTitle);
    if (!target) return { ok: false, error: "window-not-found", windows: await agentWindowTitles() };
    lastAgentWindow = target;
    const result = await perceptionService.inspect(target.name, target.nativeWindowHandle);
    if (result && result.ok) lastInspection = { handle: target.nativeWindowHandle, elements: Array.isArray(result.elements) ? result.elements : [] };
    return result && result.ok ? { ...result, window: target.name } : result;
  });
  ipcMain.on("agent:control:decision", (event, payload) => {
    if (!isAgentBarSender(event) || !payload || typeof payload.id !== "string") return;
    settleConfirmation(payload.id, payload.approved === true);
  });
  ipcMain.handle("agent:control:execute", async (event, action) => {
    if (!isAppSender(event) || !agentActive || agentMode !== "control" || !agentLiveConnected) return { ok: false, error: "control-session-required" };
    const permissions = agentPermissions.status().permissions;
    if (!permissions.screenRecording.ready || !permissions.accessibility.ready || !permissions.controlMode.ready) return { ok: false, error: "permission-required" };
    const target = await resolveAgentWindow(action && action.window);
    if (!target) return { ok: false, error: "window-not-found", windows: await agentWindowTitles() };
    lastAgentWindow = target;
    // Never fight the person for the computer: wait until they pause the mouse.
    const waitUntil = Date.now() + 8000;
    while (Date.now() < userActiveUntil && Date.now() < waitUntil) await new Promise(resolve => setTimeout(resolve, 250));
    if (Date.now() < userActiveUntil) return { ok: false, error: "user-is-using-the-computer" };
    const checked = perceptionService.validateAction(action);
    if (!checked.ok) return checked;
    // Glide the visible cursor to the control first, so the person can see what is about to happen.
    await moveAgentCursor(target, checked.action, false);
    let approved = false;
    if (checked.requiresConfirmation) {
      if (!agentBarWindow || agentBarWindow.isDestroyed()) return { ok: false, error: "confirmation-unavailable" };
      const id = crypto.randomUUID();
      const label = String(checked.action.targetName || checked.action.appName || checked.action.key || "selected control").slice(0, 100);
      const decision = new Promise(resolve => {
        const timer = setTimeout(() => { pendingControlConfirmations.delete(id); commHub.resolve("perm:" + id); resolve(false); }, 30000);
        pendingControlConfirmations.set(id, { resolve, timer }); pushStatus();
      });
      // The request is a persistent note beside the capsule with its own buttons; the capsule itself does not open.
      notify({ text: "Allow Supacactus to " + String(checked.action.type || "use").slice(0, 24) + " “" + label.slice(0, 80) + "”? This applies to this action only.", category: "permission", key: "perm:" + id, diag: "confirm-" + String(checked.action.type || "").slice(0, 20), actions: [{ id: "deny", label: "Not now" }, { id: "allow", label: "Allow once", primary: true }] }); pushStatus();
      approved = await decision;
      if (!approved || !agentActive || agentMode !== "control" || !agentLiveConnected) {
        const cancelled = { ok: false, error: "cancelled" };
        return cancelled;
      }
    }
    let result;
    try {
      result = await perceptionService.execute(target.name, { ...checked.action, confirmed: approved || checked.action.confirmed === true }, target.nativeWindowHandle);
    } catch {
      result = { ok: false, error: "action-failed" };
    }
    if (result && result.ok) await moveAgentCursor(target, checked.action, true);
    // Read the control again: only a control that now shows the intended state counts as a confirmed result.
    if (result && result.ok && ["select", "toggle", "invoke", "expand", "collapse"].includes(checked.action.type)) {
      const verifyStarted = Date.now();
      let confirmation = { level: "action-confirmed", note: "The action was accepted but the control could not be read afterwards. Look at the screen." };
      try {
        await new Promise(resolve => setTimeout(resolve, 120));
        const after = await perceptionService.inspect(target.name, target.nativeWindowHandle);
        if (after && after.ok) {
          const names = (checked.action.targetName || "").toLowerCase();
          const earlier = lastInspection && lastInspection.handle === target.nativeWindowHandle ? lastInspection.elements.find(item => String(item.name || "").toLowerCase() === names) : null;
          confirmation = confirmControl(checked.action, earlier || null, after.elements);
          lastInspection = { handle: target.nativeWindowHandle, elements: Array.isArray(after.elements) ? after.elements : [] };
        }
      } catch { /* keep the action-confirmed default */ }
      telemetry.action({ name: checked.action.type, ms: 0, verifyMs: Date.now() - verifyStarted, status: confirmation.level === "result-confirmed" ? "verified" : confirmation.level === "unconfirmed" ? "failed" : "uncertain", reason: confirmation.level === "unconfirmed" ? confirmation.note.slice(0, 60) : "" });
      return { ...result, confirmation: { level: confirmation.level, ...(confirmation.state ? { state: confirmation.state } : {}) }, note: confirmation.note };
    }
    return result;
  });
  // Notes about apps the agent learned from the web (shortcut hints only), kept in a small file on this computer for 30 days.
  const learnedPath = () => path.join(app.getPath("userData"), "learned-apps.json");
  const readLearned = () => {
    try {
      const raw = JSON.parse(fs.readFileSync(learnedPath(), "utf8")), now = Date.now(), out = {};
      for (const key of Object.keys(raw).slice(0, 60)) if (raw[key] && typeof raw[key].text === "string" && now - Number(raw[key].t) < 30 * 24 * 3600 * 1000) out[key] = { t: Number(raw[key].t), text: raw[key].text.slice(0, 1500) };
      return out;
    } catch { return {}; }
  };
  // notify_user: the model's structured way to tell the person something. It picks a kind; the app decides priority, de-duplication and whether to show.
  // Completion and "blocked" are not available here: they come from task_status so they can be checked first.
  const MODEL_KINDS = new Set(["discovery", "approach", "question", "error", "explanation", "answer"]);
  ipcMain.handle("agent:notify", (event, payload) => {
    if (!isAppSender(event) || !agentActive) return { ok: false, error: "denied" };
    const p = payload && typeof payload === "object" ? payload : {};
    const kind = String(p.kind || "");
    if (!MODEL_KINDS.has(kind)) return { ok: false, error: "kind-not-allowed", note: "Use kind answer, discovery, approach, question, error or explanation. Finish a task with task_status done, and report a dead end with task_status blocked." };
    const category = kind === "error" && p.critical === true ? "critical" : kind;
    const result = notify({ text: String(p.text || ""), category, diag: "model-" + kind });
    if (result.status === "rejected") return { ok: false, error: "empty-text" };
    return { ok: true, note: result.status === "duplicate" ? "The person already has this note. Do not repeat it." : "The person has been told. Do not narrate; carry on working." };
  });
  // Notices from the app's own windows (a failed send, a missing microphone). Never model text.
  ipcMain.on("agent:notice", (event, payload) => {
    if (!isAppSender(event) || !payload || typeof payload !== "object") return;
    const category = ["error", "explanation", "intervention", "blocked"].includes(payload.category) ? payload.category : "error";
    notify({ text: String(payload.text || ""), category, key: String(payload.key || "").slice(0, 60) || undefined, diag: "app-notice" });
  });
  // Frame and model-wait numbers come from the agent window. Only numbers are accepted.
  ipcMain.on("agent:telemetry:report", (event, payload) => {
    if (!isAppSender(event) || !payload || typeof payload !== "object") return;
    const n = value => (Number.isFinite(Number(value)) ? Number(value) : 0);
    if (payload.type === "gap") taskState.touch();
    if (payload.type === "frame") telemetry.frame({ seq: n(payload.seq), capturedAt: n(payload.capturedAt), captureMs: n(payload.captureMs), delivered: payload.delivered !== false });
    else if (payload.type === "gap") telemetry.gap(n(payload.ms));
    else if (payload.type === "stale") telemetry.stale();
    else if (payload.type === "model-request") modelWait.requested(payload.kind);
    else if (payload.type === "model-response") modelWait.responded();
    else if (payload.type === "look") lastLookAt = Date.now();
  });
  ipcMain.handle("agent:telemetry:snapshot", event => (isAppSender(event) || isAgentBarSender(event) ? { ok: true, ...telemetry.snapshot() } : { ok: false }));
  // The model declares what it is doing, so the app (not the model's memory) knows whether a quiet model has finished or is stuck.
  ipcMain.handle("agent:task", (event, payload) => {
    if (!isAppSender(event) || !agentActive) return { ok: false, error: "denied" };
    const p = payload && typeof payload === "object" ? payload : {};
    let requested = String(p.state || "");
    // "Done" is accepted only after the result was verified: nothing still running, the last action did not fail, and either the screen check confirmed it or the model looked at the screen after it.
    let refused = "";
    if (requested === "done") { const gate = completionGate(); if (!gate.ok) { requested = "working"; refused = gate.reason; } }
    const snap = taskState.set({ state: requested, objective: String(p.objective || ""), note: String(p.note || ""), plan: p.plan, completed: p.completed });
    publishPhase(snap.state, (PHASE_LABELS[snap.state] || "Working") + (snap.note ? ": " + snap.note : ""));
    if (snap.state === "done") notify({ text: snap.note || "Done. I checked the result on screen.", category: "completion", key: "completion", diag: "task-done-verified" });
    else if (snap.state === "blocked") notify({ text: snap.note || "I can't continue with this task.", category: "blocked", key: "task-blocked", diag: "task-blocked" });
    if (refused) return { ok: true, state: snap.state, objective: snap.objective, note: "Not marked done yet: " + refused };
    return { ok: true, state: snap.state, objective: snap.objective, note: snap.state === "done" ? "Marked done and the person has been told. Do not narrate; nothing more is needed." : snap.state === "blocked" ? "Marked blocked and the person has been told. Wait for their answer." : "Recorded. The app will tell you if the screen changes while you are quiet." };
  });
  // Active waiting: watches the screen and the window list until something real changes and settles, instead of ending the turn.
  ipcMain.handle("agent:wait-change", async (event, payload) => {
    if (!isAppSender(event) || !agentActive || agentMode !== "control" || !agentLiveConnected || !screenService) return { ok: false, error: "control-session-required" };
    if (waitingNow) return { ok: false, error: "already-waiting" };
    const p = payload && typeof payload === "object" ? payload : {};
    const num = value => (Number.isFinite(Number(value)) ? Number(value) : null);
    const seconds = Math.max(2, Math.min(90, num(p.seconds) || 30));
    const reason = String(p.reason || "the screen to change").replace(/[\r\n\t]+/g, " ").slice(0, 80);
    const region = p.region && [num(p.region.x), num(p.region.y), num(p.region.width), num(p.region.height)].every(v => v !== null) ? { x: num(p.region.x), y: num(p.region.y), width: num(p.region.width), height: num(p.region.height) } : null;
    const begun = Date.now(), before = taskState.snapshot();
    waitingNow = true; statusModel.waitStarted(reason);
    taskState.set({ state: "waiting", note: reason });
    publishPhase("waiting", "Waiting for " + reason);
    let result;
    try {
      result = await waitForChange({
        sample: async () => { const grid = await screenService.sampleGrid(); return grid && grid.ok ? grid : null; },
        compare: (a, b) => compareGrids(a, b, { region, exclude: [BAR_AREA] }),
        box: (a, b) => changedBox(a, b, { exclude: [BAR_AREA] }),
        windows: async () => { try { return await agentWindowTitles(); } catch { return []; } },
        timeoutMs: seconds * 1000, minCells: p.sensitivity === "high" ? 8 : 20, settleMs: 600,
        isCancelled: () => begun < lastCancelAt || !agentActive
      });
    } finally { waitingNow = false; statusModel.waitEnded(); pushStatus(); }
    const waited = Date.now() - begun;
    telemetry.waited("external-event", waited);
    if (result.status === "cancelled") return { ok: false, error: "cancelled", note: "The person stopped or changed the task. Follow their newest instruction." };
    taskState.set({ state: before.state === "waiting" || before.state === "idle" ? "working" : before.state, note: "" });
    if (result.grid) { lastResultGrid = result.grid; prevTickGrid = null; }
    delete result.grid;
    let note;
    if (result.status === "changed") {
      consecutiveWaitTimeouts = 0;
      publishPhase("detected", "Change detected, checking");
      note = "Something changed and has settled" + (result.windowsOpened.length ? " (new window: " + result.windowsOpened.join(", ") + ")" : "") + (result.windowsClosed.length ? " (closed: " + result.windowsClosed.join(", ") + ")" : "") + ". Call look_now, work out what it is, and continue the task. A change does not tell you it is the change you wanted.";
    } else if (result.status === "unavailable") note = "The screen could not be sampled. Call look_now.";
    else {
      consecutiveWaitTimeouts++;
      publishPhase("working", "Nothing changed, reassessing");
      note = result.moving ? "The screen kept changing and never settled (animation or video?). Call look_now and decide." : "Nothing changed in " + Math.round(waited / 1000) + " seconds." + (consecutiveWaitTimeouts >= 4 ? " This is the " + consecutiveWaitTimeouts + "th wait in a row with no change: stop waiting, look at the screen, and tell the person what you are waiting for." : " If you still expect something, call look_now, then wait again.");
    }
    return { ok: true, ...result, waitedSeconds: Math.round(waited / 100) / 10, note };
  });
  // Says whether what is on screen is usable, from pixels and the window title. The model uses it instead of guessing "still loading".
  ipcMain.handle("agent:ready", async event => {
    if (!isAppSender(event) || !agentActive || agentMode !== "control" || !agentLiveConnected || !screenService) return { ok: false, error: "control-session-required" };
    const grids = [], startedAt = Date.now();
    for (let i = 0; i < 3; i++) {
      let grid = null;
      try { grid = await screenService.sampleGrid(); } catch { grid = null; }
      if (grid && grid.ok) grids.push(grid);
      if (i < 2) await new Promise(resolve => setTimeout(resolve, 250));
    }
    let title = "";
    try { const front = (await agentWindowSources())[0]; title = front ? front.name : taskWindow ? taskWindow.name : ""; } catch { title = ""; }
    const result = assessReadiness({ grids, title, exclude: [BAR_AREA], startedAt });
    publishPhase(result.state === "ready" ? "detected" : "waiting", result.state === "ready" ? "Screen content is ready" : "Screen is " + result.state);
    taskState.touch();
    return { ok: true, ...result, activeWindow: title.slice(0, 120), samples: grids.length };
  });
  ipcMain.handle("agent:learned:load", event => (isAppSender(event) ? { ok: true, notes: readLearned() } : { ok: false }));
  ipcMain.handle("agent:learned:save", (event, key, text) => {
    if (!isAppSender(event) || typeof key !== "string" || typeof text !== "string" || !key || key.length > 60) return { ok: false };
    try {
      const notes = readLearned();
      notes[key] = { t: Date.now(), text: text.slice(0, 1500) };
      const keep = Object.keys(notes).sort((a, b) => notes[b].t - notes[a].t).slice(0, 40), out = {};
      for (const k of keep) out[k] = notes[k];
      fs.writeFileSync(learnedPath(), JSON.stringify(out));
      return { ok: true };
    } catch { return { ok: false }; }
  });
  ipcMain.handle("agent:files", async (event, input) => {
    if (!isAppSender(event) || !agentActive || agentMode !== "control" || !agentLiveConnected) return { ok: false, error: "control-session-required" };
    const permissions = agentPermissions.status().permissions;
    if (!permissions.controlMode.ready) return { ok: false, error: "permission-required" };
    if (!input || typeof input !== "object") return { ok: false, error: "invalid-input" };
    const result = await agentFiles(input);
    return result;
  });
  async function handleAgentInput(event, input) {
    if (!isAppSender(event) || !agentActive || agentMode !== "control" || !agentLiveConnected || !inputService) return { ok: false, error: "control-session-required" };
    const permissions = agentPermissions.status().permissions;
    if (!permissions.screenRecording.ready || !permissions.accessibility.ready || !permissions.controlMode.ready) return { ok: false, error: "permission-required" };
    if (!input || typeof input !== "object") return { ok: false, error: "invalid-input" };
    const startedAt = Date.now();
    // The cancellation generation this action was accepted under. It is checked again immediately before anything is sent.
    const engineGeneration = supaEngine.generation;
    if (supaEngine.state === "paused") return { ok: false, error: "paused", note: "The person paused you. Do nothing until they tell you to continue." };
    if (!supaEngine.running) beginEngineTask("the person's current request");
    if (Number(input.issuedAt) > 0 && Number(input.issuedAt) < lastCancelAt) { telemetry.action({ name: String(input.kind || "input"), ok: false, reason: "cancelled-obsolete" }); return { ok: false, error: "cancelled", note: "The person stopped or changed the task after you asked for this, so it was NOT run. Follow their newest instruction." }; }
    const kind = String(input.kind || "");
    let artChunks = null;
    let beforeCloseIds = new Set();
    // Clicks and scrolls go straight to the window and leave the person's pointer alone, unless the person chose "your mouse" or a retry asked for the real pointer.
    const background = agentSettings.get().pointerMode === "background" && input.realPointer !== true;
    const pointerFree = ["keys", "type", "hold", "sequence", "focus", "close"].includes(kind) || (background && ["click", "scroll", "batch"].includes(kind));
    if (!pointerFree) {
      // Never fight the person for the computer: wait until they pause the mouse.
      const waitUntil = Date.now() + 8000;
      const waitStarted = Date.now();
      while (Date.now() < userActiveUntil && Date.now() < waitUntil) await new Promise(resolve => setTimeout(resolve, 150));
      if (Date.now() - waitStarted > 200) telemetry.waited("user-is-using-the-mouse", Date.now() - waitStarted);
      if (Date.now() < userActiveUntil) return { ok: false, error: "user-is-using-the-computer" };
    }
    // Alt+Tab and the Windows key are how the person (or the model) moves between windows on purpose, so they are never undone.
    const switching = kind === "keys" && /(^|\+)(alt\+tab|win|windows|super)(\+|$)|alt\+tab/i.test(String(input.keys || ""));
    let refocused = "";
    if (!["focus", "close"].includes(kind) && !switching) refocused = await guardTaskWindow();
    let ops = null, label = kind, glide = null, endGlide = null, display = null;
    if (["click", "drag", "scroll", "shape", "batch"].includes(kind)) display = await agentCaptureDisplay();
    if (kind === "click") {
      const p = mapAgentPoint(display, input.x, input.y);
      ops = [{ t: "click", x: p.physical.x, y: p.physical.y, button: input.button, count: input.double === true ? 2 : 1, restore: true, bg: background }];
      glide = p.dip;
    } else if (kind === "drag") {
      if (!Array.isArray(input.points)) return { ok: false, error: "invalid-input" };
      const clean = input.points.slice(0, 80).filter(point => point && Number.isFinite(point.x) && Number.isFinite(point.y));
      if (clean.length < 2) return { ok: false, error: "invalid-input" };
      const mapped = densify(clean).map(point => mapAgentPoint(display, point.x, point.y));
      ops = [{ t: "drag", points: mapped.map(item => item.physical), restore: true }];
      glide = mapped[0] && mapped[0].dip; endGlide = mapped.length ? mapped[mapped.length - 1].dip : null;
    } else if (kind === "shape") {
      const outline = shapePoints(String(input.shape || ""), input.x, input.y, input.width, input.height);
      if (!outline) return { ok: false, error: "unknown-shape" };
      const mapped = outline.map(point => mapAgentPoint(display, point.x, point.y));
      ops = [{ t: "drag", points: mapped.map(item => item.physical), restore: true }];
      glide = mapped[0].dip; endGlide = mapped[mapped.length - 1].dip; label = String(input.shape).slice(0, 20);
    } else if (kind === "art") {
      // Freehand artwork: SVG paths are flattened to strokes and traced with the real mouse, a run of strokes at a time.
      const strokes = artStrokes(input.paths, input.box, { vw: input.vw, vh: input.vh, center: input.center === true, aspect: display.bounds.width / Math.max(1, display.bounds.height) });
      if (!strokes) return { ok: false, error: "invalid-art" };
      const mapped = strokes.map(stroke => {
        const pts = [];
        for (const point of stroke) {
          const m = mapAgentPoint(display, point.x, point.y);
          const last = pts[pts.length - 1];
          if (!last || last.p.x !== m.physical.x || last.p.y !== m.physical.y) pts.push({ p: m.physical, d: m.dip });
        }
        return pts;
      }).filter(pts => pts.length >= 2);
      if (!mapped.length) return { ok: false, error: "invalid-art" };
      const dragOps = mapped.map(pts => ({ t: "drag", points: pts.map(item => item.p), restore: false }));
      dragOps[dragOps.length - 1].restore = true;
      artChunks = [];
      for (let i = 0; i < dragOps.length; i += 12) artChunks.push({ ops: dragOps.slice(i, i + 12), first: mapped[i][0].d, last: mapped[Math.min(i + 11, mapped.length - 1)].slice(-1)[0].d });
      ops = artChunks[0].ops; glide = artChunks[0].first; label = "drawing " + mapped.length + " strokes";
      endGlide = artChunks[artChunks.length - 1].last;
    } else if (kind === "hold") {
      ops = [{ t: "hold", key: input.keys, ms: input.amount }]; label = "hold " + String(input.keys || "").slice(0, 12);
    } else if (kind === "batch") {
      // Several steps in one call: no model round trip between them, so multi-step jobs finish much faster.
      if (!Array.isArray(input.actions) || !input.actions.length) return { ok: false, error: "invalid-input" };
      ops = [];
      for (const step of input.actions.slice(0, 12)) {
        const action = String((step && step.action) || "");
        if (["click", "double_click", "right_click"].includes(action)) {
          const p = mapAgentPoint(display, step.x, step.y);
          ops.push({ t: "click", x: p.physical.x, y: p.physical.y, button: action === "right_click" ? "right" : "left", count: action === "double_click" ? 2 : 1, restore: true, bg: background });
          glide = glide || p.dip; endGlide = p.dip;
        } else if (action === "scroll") {
          const p = mapAgentPoint(display, step.x === undefined ? 500 : step.x, step.y === undefined ? 500 : step.y);
          ops.push({ t: "scroll", x: p.physical.x, y: p.physical.y, direction: step.direction, amount: step.amount, restore: true, bg: background });
          glide = glide || p.dip;
        } else if (action === "type") ops.push({ t: "type", text: step.text });
        else if (action === "keys") ops.push({ t: "keys", keys: step.shortcut });
        else if (action === "wait") ops.push({ t: "wait", ms: step.ms });
        else return { ok: false, error: "invalid-input" };
      }
      label = "batch of " + ops.length;
    } else if (kind === "sequence") {
      if (!Array.isArray(input.steps)) return { ok: false, error: "invalid-input" };
      ops = [{ t: "seq", steps: input.steps }]; label = "play sequence";
    } else if (kind === "scroll") {
      const p = mapAgentPoint(display, input.x === undefined ? 500 : input.x, input.y === undefined ? 500 : input.y);
      ops = [{ t: "scroll", x: p.physical.x, y: p.physical.y, direction: input.direction, amount: input.amount, restore: true, bg: background }];
      glide = p.dip;
    } else if (kind === "type") {
      ops = [{ t: "type", text: input.text }]; label = "type text";
      // Long text appears piece by piece, a sentence or line at a time, so the person watches it being written
      // instead of seeing one big paste at the end.
      const full = typeof input.text === "string" ? input.text : "";
      if (full.length > 160) {
        const pieces = full.match(/[^\n.!?؟。]*[.!?؟。]+["')\]]*\s*|[^\n]*\n|[^\n.!?؟。]+$/g) || [full];
        const merged = [];
        for (const piece of pieces) { const last = merged[merged.length - 1]; if (last !== undefined && last.length < 70 && !/\n$/.test(last)) merged[merged.length - 1] = last + piece; else merged.push(piece); }
        const runs = [];
        for (const piece of merged) for (let k = 0; k < piece.length; k += 900) if (piece.slice(k, k + 900)) runs.push({ t: "paste", text: piece.slice(k, k + 900) });
        if (runs.length > 1 && runs.length <= 400) {
          if (input.submit === true) runs.push({ t: "keys", keys: "enter" });
          artChunks = [];
          for (let i = 0; i < runs.length; i += 14) artChunks.push({ ops: runs.slice(i, i + 14), first: null, last: null });
          ops = artChunks[0].ops;
        }
      }
      if (!artChunks && input.submit === true) ops.push({ t: "keys", keys: "enter" });
    } else if (kind === "keys") {
      ops = [{ t: "keys", keys: input.keys }]; label = String(input.keys || "keys").slice(0, 30);
    } else if (kind === "close" || kind === "focus") {
      const target = await resolveAgentWindow(input.window);
      if (!target) return { ok: false, error: "window-not-found", windows: await agentWindowTitles() };
      ops = [{ t: kind, handle: target.nativeWindowHandle }]; label = target.name.slice(0, 60);
      if (kind === "close") beforeCloseIds = new Set((await agentWindowSources()).map(item => item.id));
      if (kind === "focus" && ["maximize", "minimize", "restore"].includes(input.state)) { ops = [{ t: "winstate", handle: target.nativeWindowHandle, state: input.state }]; label = input.state + " " + label; }
      if (kind === "focus") lastAgentWindow = target;
      else if (lastAgentWindow && lastAgentWindow.nativeWindowHandle === target.nativeWindowHandle) { lastAgentWindow = null; lastInspection = null; }
    } else return { ok: false, error: "invalid-input" };
    agentInputUntil = Date.now() + 15000;
    if (glide && agentOverlay) {
      let displayId = null;
      try { displayId = screen.getDisplayNearestPoint(glide).id; } catch { displayId = null; }
      agentOverlay.cursor({ x: glide.x, y: glide.y, displayId, click: false, label: "" });
    }
    // Closed loop: look at the screen before the action, so the result can say whether the action really changed it.
    const verifyKinds = ["click", "drag", "shape", "art"];
    const verifyRegion = kind === "art" ? input.box : kind === "shape" ? { x: Number(input.x), y: Number(input.y), width: Number(input.width), height: Number(input.height) }
      : kind === "drag" && Array.isArray(input.points) && input.points.length ? boundsOfPoints(input.points) : null;
    let beforeGrid = null;
    if (verifyKinds.includes(kind) && screenService) { try { beforeGrid = await screenService.sampleGrid(); } catch { beforeGrid = null; } }
    let result;
    if (supaEngine.generation !== engineGeneration || supaEngine.state === "paused") { telemetry.action({ name: kind, ok: false, reason: "cancelled-before-send" }); return { ok: false, error: "cancelled", note: "The person stopped or changed the task before this was sent. Nothing was done." }; }
    try { result = await inputService.run(ops); } catch (error) { result = { ok: false, error: "input-exception", detail: describeError(error) }; }
    if (artChunks) {
      for (let i = 1; i < artChunks.length && result.ok && startedAt >= lastCancelAt; i++) {
        if (agentOverlay && artChunks[i].first) { try { agentOverlay.cursor({ x: artChunks[i].first.x, y: artChunks[i].first.y, displayId: screen.getDisplayNearestPoint(artChunks[i].first).id, click: false, label: "" }); } catch { /* cosmetic */ } }
        agentInputUntil = Date.now() + 15000;
        try { result = await inputService.run(artChunks[i].ops); } catch (error) { result = { ok: false, error: "input-exception", detail: describeError(error) }; }
      }
    }
    if (result.ok && endGlide && agentOverlay) {
      let displayId = null;
      try { displayId = screen.getDisplayNearestPoint(endGlide).id; } catch { displayId = null; }
      agentOverlay.cursor({ x: endGlide.x, y: endGlide.y, displayId, click: true, label: "" });
    } else if (result.ok && glide && agentOverlay && ["click"].includes(kind)) {
      let displayId = null;
      try { displayId = screen.getDisplayNearestPoint(glide).id; } catch { displayId = null; }
      agentOverlay.cursor({ x: glide.x, y: glide.y, displayId, click: true, label: "" });
    }
    agentInputUntil = Date.now() + 700;
    lastControlCursor = null;
    if (startedAt < lastCancelAt || supaEngine.generation !== engineGeneration) { result = { ok: false, error: "cancelled" }; void inputService.cancel(); }
    if (result.ok && ["focus", "close"].includes(kind)) remember((kind === "focus" ? "Switched to window " : "Closed window ") + label);
    if (switching && result.ok) await new Promise(resolve => setTimeout(resolve, 250));
    const activeWindow = await adoptFrontWindow();
    if (kind === "close") taskWindow = null;
    let closeInfo = null;
    if (kind === "close" && result.ok) closeInfo = await settleAfterClose(ops[0].handle, beforeCloseIds);
    let verification = null;
    const verifyStartedAt = Date.now();
    if (result.ok && beforeGrid && beforeGrid.ok && screenService) {
      await new Promise(resolve => setTimeout(resolve, kind === "click" ? 200 : 150));
      let afterGrid = null;
      try { afterGrid = await screenService.sampleGrid(); } catch { afterGrid = null; }
      // The Supacactus bar and orb live at the top centre of the screen and move on their own, so they are ignored.
      const diff = afterGrid && afterGrid.ok ? compareGrids(beforeGrid, afterGrid, { region: verifyRegion, exclude: [BAR_AREA] }) : null;
      verification = verdict(kind, diff);
      if (afterGrid && afterGrid.ok) { lastResultGrid = afterGrid; prevTickGrid = null; }
    }
    ledgerAction(kind, input, result, verification, startedAt, engineGeneration);
    if (taskState.snapshot().state === "idle") taskState.start("the person's current request");
    consecutiveWaitTimeouts = 0;
    if (verification && ["click", "drag", "shape", "art"].includes(kind)) {
      const guard = taskState.record(kind, input, verification.status);
      if (guard.advice) { verification.note += " " + guard.advice; verification.repeated = guard.repeat; telemetry.retry(); }
    } else taskState.touch();
    taskState.resultSent();
    publishPhase("verifying", "Checking the screen");
    telemetry.action({ name: kind, ms: verifyStartedAt - startedAt, verifyMs: verification ? Date.now() - verifyStartedAt : 0, status: verification ? verification.status : "executed", ok: result.ok, reason: result.ok ? (verification && verification.status === "failed" ? verification.note.slice(0, 60) : "") : String(result.error || "input failed") });
    const planAsk = taskState.needsPlan() ? " The person cannot see your plan yet. Call task_status with state working and a plan of short steps, and completed set to the steps already done." : "";
    const guardNote = refocused ? " The person had switched away, so " + refocused + " was brought back to the front before this action." : "";
    const guardNoteFull = guardNote + planAsk;
    if (closeInfo) {
      const note = closeInfo.dialog
        ? "NOT FINISHED: closing opened a window titled \"" + closeInfo.dialog + "\" (usually a Save changes question). Read it on screen. If the person did not say whether to save, ask them: save, do not save, or cancel. Do not choose Do not save for them."
        : closeInfo.closed ? "The window closed cleanly. No dialog appeared." : "The window is still open, so something is blocking it. Look at the screen: there may be a dialog or the app is busy.";
      return { ok: true, closed: closeInfo.closed, dialog: closeInfo.dialog || null, activeWindow, windows: closeInfo.windows, note };
    }
    if (verification) return result.ok ? { ok: true, executed: true, verification: { status: verification.status, changedPercent: verification.changedPercent, method: verification.method, ...(verification.repeated ? { repeated: verification.repeated } : {}) }, activeWindow, ...(refocused ? { refocused } : {}), note: verification.note + guardNoteFull } : { ...result, activeWindow };
    return result.ok ? { ok: true, executed: true, verification: { status: "executed" }, activeWindow, ...(refocused ? { refocused } : {}), note: "Sent. Check the next frame to confirm the screen really changed, then carry straight on with the next step without asking. activeWindow is the front window now." + guardNoteFull } : { ...result, activeWindow };
  }
  ipcMain.handle("agent:input", async (event, input) => {
    const kind = input && typeof input === "object" ? String(input.kind || "input") : "input";
    const id = statusModel.actionStarted(kind, input && (input.targetName || input.window || input.appName));
    telemetry.begin(kind); startStatusTimer(); pushStatus();
    let result = { ok: false, error: "failed" };
    try { result = await handleAgentInput(event, input); return result; }
    catch (error) {
      // Never let the failure turn into the generic "Error invoking remote method": give the model and the person the real reason.
      result = { ok: false, error: "internal-error", detail: describeError(error), channel: "agent:input", action: kind };
      try { telemetry.action({ name: kind, ok: false, reason: "internal-error" }); } catch { /* diagnostics must not throw */ }
      console.error("[agent:input] " + kind + " failed: " + result.detail);
      return result;
    }
    finally {
      statusModel.actionFinished(id, result); pushStatus();
      // The header text comes from the same final result that the action list and the counts use, so they can never disagree.
      try { publishPhase("verifying", describeOutcome(result)); } catch { /* the bar may be closed */ }
    }
  });
  ipcMain.handle("agent:windows:list", async event => {
    if (!isAppSender(event) || !agentActive) return { ok: false, error: "denied" };
    const windows = await agentWindowTitles();
    return { ok: true, activeWindow: windows[0] || "", windows, note: "The list is front to back. The first one is the window the user is looking at; several windows of one app are told apart by their titles." };
  });
  ipcMain.handle("agent:launch", async (event, name, opts) => {
    if (!isAppSender(event) || !agentActive || agentMode !== "control" || !agentLiveConnected || !agentPermissions.status().permissions.controlMode.ready) return { ok: false, error: "control-session-required" };
    const existing = await agentWindowSources();
    const startedAt = Date.now();
    // An app that is already open is reused. Opening a second copy is what produced extra Notepad windows and files.
    const outcome = await launchOrReuse({
      name, newWindow: opts && opts.newWindow === true, windows: existing,
      focus: async item => { if (!inputService) return { ok: false }; const handle = windowHandle(item); const r = await inputService.run([{ t: "focus", handle }]); if (r && r.ok === true) { lastAgentWindow = { name: item.name, nativeWindowHandle: handle }; taskWindow = { ...lastAgentWindow }; } return r; },
      launch: value => agentLauncher.launch(value)
    });
    if (outcome.mode === "reused") {
      return { ok: true, reused: true, appName: String(name || ""), window: outcome.window.name, windows: await agentWindowTitles(), note: "That app was already open, so its window was brought to the front instead of starting another copy. Work in this window. Only call open_application again with new_window true if you truly need a second window." };
    }
    const before = new Set(existing.map(item => item.id));
    const result = outcome.result;
    if (!result.ok) return { ...result, note: "That app was not found on this computer. Do not give up and do not ask: call app_help for it, open its download page or a web based alternative with open_website, and tell the person in one sentence, with one or two alternatives." };
    remember("Opened app " + String(result.appName || name || "").slice(0, 60));
    const fresh = await waitForNewWindow(before, 6000);
    if (fresh) { lastAgentWindow = { name: fresh.name, nativeWindowHandle: Number(String(fresh.id).split(":")[1]) }; taskWindow = { ...lastAgentWindow }; }
    else await adoptFrontWindow();
    return { ok: true, appName: result.appName, newWindow: fresh ? fresh.name : null, windows: await agentWindowTitles() };
  });
  ipcMain.handle("agent:open-website", async (event, url) => {
    if (!isAppSender(event) || !agentActive || agentMode !== "control" || !agentLiveConnected || !agentPermissions.status().permissions.controlMode.ready) return { ok: false, error: "control-session-required" };
    let parsed;
    try { parsed = new URL(String(url || "")); } catch { return { ok: false, error: "invalid-url" }; }
    if (!["https:", "http:"].includes(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password || parsed.href.length > 500) return { ok: false, error: "invalid-url" };
    const before = new Set((await agentWindowSources()).map(item => item.id));
    try { await shell.openExternal(parsed.href); } catch { return { ok: false, error: "open-failed" }; }
    remember("Opened website " + parsed.hostname + (parsed.pathname && parsed.pathname !== "/" ? parsed.pathname.slice(0, 50) : ""));
    const fresh = await waitForNewWindow(before, 4000);
    if (fresh) { lastAgentWindow = { name: fresh.name, nativeWindowHandle: Number(String(fresh.id).split(":")[1]) }; taskWindow = { ...lastAgentWindow }; }
    else await adoptFrontWindow();
    return { ok: true, opened: parsed.hostname, newWindow: fresh ? fresh.name : null, windows: await agentWindowTitles() };
  });
  const allowed = event => isAppSender(event) && agentPermissions && agentPermissions.isGranted("screenRecording");
  ipcMain.handle("screen:list", async event => {
    if (!allowed(event)) return { ok: false, error: isAppSender(event) ? "consent-required" : "denied" };
    const listed = await screenService.list();
    if (listed && listed.ok && Array.isArray(listed.sources)) for (const item of listed.sources) if (item.kind === "screen") listedScreenDisplays.set(item.id, item.displayId);
    return listed;
  });
  ipcMain.handle("screen:capture", (event, id) => allowed(event) ? screenService.capture(id) : { ok: false, error: isAppSender(event) ? "consent-required" : "denied" });
  const startScreen = async id => {
    const started = await screenService.start(id);
    if (started && started.ok !== false && listedScreenDisplays.has(id)) {
      const match = screen.getAllDisplays().find(item => String(item.id) === String(listedScreenDisplays.get(id)));
      if (match) agentDisplayCache = match;
    }
    return started;
  };
  ipcMain.handle("screen:start", (event, id) => allowed(event) ? startScreen(id) : { ok: false, error: isAppSender(event) ? "consent-required" : "denied" });
  ipcMain.handle("screen:stop", event => (isAppSender(event) ? screenService.stop() : { ok: false, error: "denied" }));
  ipcMain.handle("screen:status", event => (isAppSender(event) ? screenService.status() : { ok: false, error: "denied" }));
  ipcMain.handle("screen:snapshot", event => allowed(event) ? screenService.snapshot() : { ok: false, error: isAppSender(event) ? "consent-required" : "denied" });
  ipcMain.handle("screen:snapshot-live", event => allowed(event) ? screenService.snapshotLive() : { ok: false, error: isAppSender(event) ? "consent-required" : "denied" });
}


// ---- Supacactus: opening, welcome tour, settings, hotkey ----
function centredWindow(existing, { file, preload, width, height, title }) {
  if (existing && !existing.isDestroyed()) { existing.show(); existing.focus(); return existing; }
  const area = screen.getPrimaryDisplay().workArea;
  const win = new BrowserWindow({
    width, height, x: Math.round(area.x + (area.width - width) / 2), y: Math.round(area.y + (area.height - height) / 2),
    show: false, frame: false, transparent: true, backgroundColor: "#00000000", resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
    hasShadow: false, autoHideMenuBar: true, title, icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, preload) }
  });
  win.setAlwaysOnTop(true, "floating");
  win.once("ready-to-show", () => { if (!win.isDestroyed()) { win.show(); win.focus(); } });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.loadFile(path.join(__dirname, file)).catch(() => win.destroy());
  return win;
}
const fromWindow = (win, event) => Boolean(win) && !win.isDestroyed() && event.sender === win.webContents;
function showAgentOnboarding(options = {}) {
  agentOnboardingWindow = centredWindow(agentOnboardingWindow, { file: "agent-onboarding.html", preload: "agent-onboarding-preload.js", width: 600, height: 560, title: "Welcome to Supacactus" });
  agentOnboardingWindow.startAtPermissions = options.startAtPermissions === true;
  const win = agentOnboardingWindow;
  win.on("closed", () => { if (agentOnboardingWindow === win) agentOnboardingWindow = null; });
}
function showAgentSettings() {
  agentSettingsWindow = centredWindow(agentSettingsWindow, { file: "agent-settings.html", preload: "agent-settings-preload.js", width: 600, height: 760, title: "Supacactus settings" });
  const win = agentSettingsWindow;
  win.on("closed", () => { if (agentSettingsWindow === win) agentSettingsWindow = null; });
}
// Free hosting sleeps when idle. A tiny request to the health address wakes it while the person is still getting ready,
// so the first command does not wait. It carries no personal data and fails silently when offline.
let lastWarmAt = 0;
function warmServer(force) {
  const now = Date.now();
  if (!force && now - lastWarmAt < 4 * 60 * 1000) return;
  lastWarmAt = now;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 70000);
    fetch(APP_ORIGIN + "/api/health", { method: "GET", cache: "no-store", signal: controller.signal }).catch(() => {}).finally(() => clearTimeout(timer));
  } catch { /* offline or unavailable: nothing to do */ }
}
function showAgentBar(expand) {
  warmServer();
  if (!agentBarWindow || agentBarWindow.isDestroyed()) createAgentBar();
  const win = agentBarWindow;
  const reveal = () => { if (win.isDestroyed()) return; win.showInactive(); if (expand) win.webContents.send("agent:open"); };
  if (win.webContents.isLoading()) win.webContents.once("did-finish-load", reveal); else reveal();
}
// Opens Supacactus. The first time, the welcome tour and its one-time permission screen come first.
function openAgent() {
  if (!agentSettings || !agentSettings.get().onboarded) { showAgentOnboarding(); return; }
  showAgentBar(true);
}
function toggleAgent() {
  if (!agentSettings || !agentSettings.get().onboarded) { showAgentOnboarding(); return; }
  if (!agentBarWindow || agentBarWindow.isDestroyed() || !agentBarWindow.isVisible()) { showAgentBar(true); return; }
  agentBarWindow.webContents.send("agent:toggle");
}
function registerAgentHotkey() {
  const wanted = agentSettings ? agentSettings.accelerator() : "CommandOrControl+0";
  if (registeredHotkey) { try { globalShortcut.unregister(registeredHotkey); } catch { /* already gone */ } registeredHotkey = ""; }
  let ok = false;
  try { ok = globalShortcut.register(wanted, toggleAgent); } catch { ok = false; }
  if (ok) registeredHotkey = wanted;
  return ok;
}
function grantAgentKeys(keys) {
  return keys.reduce((chain, key) => chain.then(() => agentPermissions.grant(key)), Promise.resolve());
}
function revokeAgentKey(key) {
  const result = agentPermissions.revoke(key);
  if (key === "screenRecording" && screenService) screenService.stop();
  if (key === "microphone") {
    hostSend("desktop-agent:mic-disable");
    barSend("agent:mic-state", { available: false, enabled: false });
  }
  if (["screenRecording", "controlMode", "accessibility"].includes(key) && agentActive) resetAgentSession("Access turned off, so Supacactus stopped.", "blocked");
  return result;
}
function configureSupacactusWindows() {
  const openPrivacy = () => { shell.openExternal(APP_ORIGIN + "/privacy.html").catch(() => {}); };
  ipcMain.handle("agent-onboarding:info", event => {
    if (!fromWindow(agentOnboardingWindow, event)) return null;
    return { hotkey: agentSettings.hotkeyLabel(), permissions: agentPermissions.status().permissions, startAtPermissions: agentOnboardingWindow.startAtPermissions === true };
  });
  ipcMain.handle("agent-onboarding:allow", async (event, payload) => {
    if (!fromWindow(agentOnboardingWindow, event)) return { ok: false, error: "denied" };
    const wantsMic = Boolean(payload && payload.microphone === true);
    const result = await grantAgentKeys(wantsMic ? ["microphone"] : ["screenRecording", "accessibility", "controlMode"]);
    if (process.platform === "darwin" && result && (result.needsOsPermission || result.error === "os-permission-required" || result.error === "os-permission-denied")) {
      shell.openExternal("x-apple.systempreferences:com.apple.preference.security?" + (wantsMic ? "Privacy_Microphone" : "Privacy_ScreenCapture")).catch(() => {});
    }
    return { ...(result || {}), permissions: agentPermissions.status().permissions };
  });
  ipcMain.on("agent-onboarding:learn-more", event => { if (fromWindow(agentOnboardingWindow, event) || fromWindow(agentSettingsWindow, event)) openPrivacy(); });
  ipcMain.on("agent-onboarding:finish", event => {
    if (!fromWindow(agentOnboardingWindow, event)) return;
    if (!agentPermissions.status().permissions.screenRecording.ready) return;
    agentSettings.set({ onboarded: true });
    agentOnboardingWindow.close();
    showAgentBar(true);
  });
  ipcMain.on("agent-onboarding:close", event => { if (fromWindow(agentOnboardingWindow, event)) agentOnboardingWindow.close(); });
  const settingsState = () => ({ settings: agentSettings.get(), permissions: agentPermissions.status().permissions, options: agentSettings.options() });
  ipcMain.handle("agent-settings:get", event => (fromWindow(agentSettingsWindow, event) ? settingsState() : null));
  ipcMain.handle("agent-settings:set", (event, patch) => {
    if (!fromWindow(agentSettingsWindow, event)) return { ok: false, error: "denied" };
    const before = agentSettings.get().hotkey;
    agentSettings.set(patch);
    let hotkeyError = false;
    if (agentSettings.get().hotkey !== before && !registerAgentHotkey()) {
      agentSettings.set({ hotkey: before });
      registerAgentHotkey();
      hotkeyError = true;
    }
    return { ok: true, settings: agentSettings.get(), hotkeyError };
  });
  ipcMain.handle("agent-settings:access", async (event, payload) => {
    if (!fromWindow(agentSettingsWindow, event) || !payload) return { ok: false, error: "denied" };
    const keys = payload.key === "computer" ? ["screenRecording", "accessibility", "controlMode"] : payload.key === "mic" ? ["microphone"] : null;
    if (!keys) return { ok: false, error: "unknown-permission" };
    if (payload.allowed === true) await grantAgentKeys(keys);
    else for (const key of [...keys].reverse()) revokeAgentKey(key);
    return { ok: true, permissions: agentPermissions.status().permissions };
  });
  ipcMain.handle("agent-settings:clear-memory", event => {
    if (!fromWindow(agentSettingsWindow, event)) return { ok: false, error: "denied" };
    return { ok: true, ...(agentMemory ? agentMemory.clear() : {}), count: 0 };
  });
  ipcMain.on("agent-settings:tour", event => {
    if (!fromWindow(agentSettingsWindow, event)) return;
    agentSettingsWindow.close();
    showAgentOnboarding();
  });
  ipcMain.on("agent-settings:close", event => { if (fromWindow(agentSettingsWindow, event)) agentSettingsWindow.close(); });
  // The Supacactus button in the app (bottom left, next to the profile) opens it on request.
  ipcMain.on("agent:open", event => { if (isAppSender(event)) openAgent(); });
  ipcMain.on("agent:open-settings", event => { if (isAgentBarSender(event)) showAgentSettings(); });
}

// ---- Note overlay support: theme, capsule position memory, and following the capsule across monitors ----
let appTheme = "";
const themePath = () => path.join(app.getPath("userData"), "note-theme.json");
const barPosPath = () => path.join(app.getPath("userData"), "agent-bar-pos.json");
function loadAppTheme() { try { const t = JSON.parse(fs.readFileSync(themePath(), "utf8")).theme; if (t === "light" || t === "dark") appTheme = t; } catch { /* first run */ } }
function setAppTheme(theme) {
  const next = theme === "light" ? "light" : "dark";
  if (next === appTheme) return;
  appTheme = next;
  try { fs.writeFileSync(themePath(), JSON.stringify({ theme: next })); } catch { /* not critical */ }
  if (noteOverlay) noteOverlay.setTheme(next); // applies at once, even while a note is on screen
}
const currentNoteTheme = () => appTheme || (nativeTheme.shouldUseDarkColors === false ? "light" : "dark");
function noteAnchor() {
  if (agentBarWindow && !agentBarWindow.isDestroyed() && agentBarWindow.isVisible()) return agentBarWindow.getBounds();
  const a = screen.getPrimaryDisplay().workArea;
  return { x: Math.round(a.x + (a.width - 84) / 2), y: a.y + 8, width: 84, height: 84 };
}
// What the note placement needs to know: where the pointer is, and the control the agent last used (only while that is recent). Both are DIPs.
let lastActionTarget = null;
function rememberActionTarget(bounds) {
  try {
    const toDip = point => (typeof screen.screenToDipPoint === "function" ? screen.screenToDipPoint(point) : point);
    const a = toDip({ x: Math.round(bounds.x), y: Math.round(bounds.y) }), b = toDip({ x: Math.round(bounds.x + bounds.width), y: Math.round(bounds.y + bounds.height) });
    lastActionTarget = { rect: { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) }, at: Date.now() };
  } catch { lastActionTarget = null; }
}
function noteContext() {
  let cursor = null;
  try { cursor = screen.getCursorScreenPoint(); } catch { cursor = null; }
  const recent = lastActionTarget && Date.now() - lastActionTarget.at < 20000 && lastActionTarget.rect.width > 0 ? lastActionTarget.rect : null;
  return { cursor, target: recent };
}
let barSaveTimer = null;
function saveBarPosition() {
  if (barSaveTimer) clearTimeout(barSaveTimer);
  barSaveTimer = setTimeout(() => {
    barSaveTimer = null;
    if (!agentBarWindow || agentBarWindow.isDestroyed()) return;
    const b = agentBarWindow.getBounds();
    try { fs.writeFileSync(barPosPath(), JSON.stringify({ cx: Math.round(b.x + b.width / 2), y: b.y })); } catch { /* not critical */ }
  }, 500);
}
function readBarPosition() {
  try { const v = JSON.parse(fs.readFileSync(barPosPath(), "utf8")); return Number.isFinite(v.cx) && Number.isFinite(v.y) ? { cx: v.cx, y: v.y } : null; } catch { return null; }
}
// A monitor was unplugged or its resolution/scale changed: bring the capsule back onto a screen and move the note with it.
function onDisplaysChanged() {
  try {
    if (agentBarWindow && !agentBarWindow.isDestroyed()) {
      const fix = keepOnScreen({ bounds: agentBarWindow.getBounds(), displays: screen.getAllDisplays(), primary: screen.getPrimaryDisplay() });
      if (fix) agentBarWindow.setPosition(fix.x, fix.y);
    }
    if (noteOverlay) noteOverlay.reposition();
  } catch { /* displays are changing; the next event will try again */ }
}
let displayWatchBound = false;
function watchDisplays() {
  if (displayWatchBound) return;
  displayWatchBound = true;
  for (const name of ["display-added", "display-removed", "display-metrics-changed"]) screen.on(name, onDisplaysChanged);
  nativeTheme.on("updated", () => { if (!appTheme && noteOverlay) noteOverlay.setTheme(currentNoteTheme()); });
}

function createAgentBar() {
  const area = screen.getPrimaryDisplay().workArea;
  const spot = restoreBarPosition({ saved: readBarPosition(), displays: screen.getAllDisplays(), primary: screen.getPrimaryDisplay() });
  const win = new BrowserWindow({
    width: 84, height: 84, minWidth: 84, minHeight: 84, maxWidth: 520, maxHeight: 640,
    x: spot.x, y: spot.y,
    show: false, frame: false, transparent: true, backgroundColor: "#00000000",
    resizable: false, movable: true, alwaysOnTop: true, skipTaskbar: false,
    hasShadow: false, autoHideMenuBar: true, title: "Primesupa Agent",
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true,
      preload: path.join(__dirname, "agent-bar-preload.js") }
  });
  agentBarWindow = win;
  win.setAlwaysOnTop(true, "floating");
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  // The bar stays hidden until the person opens Supacactus (hotkey or the button in the app).
  win.on("closed", () => { if (agentBarWindow === win) { agentBarWindow = null; if (noteOverlay) noteOverlay.reposition(); } });
  // The note follows the capsule while it is dragged, resized or hidden, and the capsule remembers where it was left.
  for (const name of ["move", "resize", "show", "hide"]) win.on(name, () => { if (noteOverlay) noteOverlay.reposition(); if (name === "move" || name === "resize") saveBarPosition(); });
  win.loadFile(path.join(__dirname, "agent-bar.html")).catch(() => win.destroy());
}
function configureAgentBar() {
  const workspace = createLocalWorkspace({ root: path.join(app.getPath("userData"), "agent-workspace") });
  loadAppTheme();
  noteOverlay = createNoteOverlay({
    BrowserWindow, screen, preloadPath: path.join(__dirname, "agent-note-preload.js"), htmlPath: path.join(__dirname, "agent-note.html"), getAnchor: noteAnchor, getContext: noteContext, initialTheme: currentNoteTheme(),
    // The close button: an informational note just goes away; for a permission request it means "not now". Neither touches the running task.
    onDismiss: id => { const note = commHub.current(); if (note && note.id === id && note.category === "permission") { const key = commHubKeyFor(id); if (key) settleConfirmation(key, false); } commHub.dismiss(id); },
    onAction: (id, action) => {
      const key = commHubKeyFor(id);
      if (key && (action === "allow" || action === "deny")) { settleConfirmation(key, action === "allow"); return; }
      commHub.acknowledge(id);
    }
  });
  noteOverlay.bind(ipcMain);
  watchDisplays();
  agentOverlay = createAgentOverlay({ BrowserWindow, screen, preloadPath: path.join(__dirname, "agent-overlay-preload.js"), htmlPath: path.join(__dirname, "agent-overlay.html") });
  ipcMain.handle("agent:overlay:show", (event, payload) => {
    if (!isAppSender(event) || !agentActive || !agentPermissions.isGranted("screenRecording")) return { ok: false, error: "guide-session-required" };
    return agentOverlay.show(payload || {});
  });
  ipcMain.handle("agent:overlay:clear", event => isAppSender(event) ? agentOverlay.clear() : { ok: false, error: "denied" });
  ipcMain.handle("agent:workspace:list", event => isAgentBarSender(event) ? workspace.list() : { ok: false, error: "denied" });
  ipcMain.handle("agent:workspace:read", (event, relativePath) => isAgentBarSender(event) ? workspace.read(relativePath) : { ok: false, error: "denied" });
  ipcMain.handle("agent:workspace:write", (event, relativePath, content) => isAgentBarSender(event) ? workspace.write(relativePath, content) : { ok: false, error: "denied" });
  ipcMain.handle("agent:workspace:search", (event, query) => isAgentBarSender(event) ? workspace.search(query) : { ok: false, error: "denied" });
  const agentWorkspaceAllowed = event => {
    if (!isAppSender(event) || !agentActive || agentMode !== "control" || !agentLiveConnected) return false;
    try { return Boolean(agentPermissions.status().permissions.controlMode.ready); } catch { return false; }
  };
  ipcMain.handle("agent:workspace:agent-list", async event => {
    if (!agentWorkspaceAllowed(event)) return { ok: false, error: "permission-required" };
    try { return await workspace.list(); } catch { return { ok: false, error: "workspace-unavailable" }; }
  });
  ipcMain.handle("agent:workspace:agent-read", async (event, relativePath) => {
    if (!agentWorkspaceAllowed(event)) return { ok: false, error: "permission-required" };
    if (typeof relativePath !== "string" || relativePath.length > 200) return { ok: false, error: "invalid-path" };
    try { return await workspace.read(relativePath); } catch { return { ok: false, error: "file-not-readable" }; }
  });
  ipcMain.handle("agent:workspace:agent-search", async (event, query) => {
    if (!agentWorkspaceAllowed(event)) return { ok: false, error: "permission-required" };
    if (typeof query !== "string" || query.length > 200) return { ok: false, error: "invalid-query" };
    try { return await workspace.search(query); } catch { return { ok: false, error: "workspace-search-failed" }; }
  });
  ipcMain.handle("agent:workspace:agent-write", async (event, relativePath, content) => {
    if (!agentWorkspaceAllowed(event)) return { ok: false, error: "permission-required" };
    if (typeof relativePath !== "string" || relativePath.length > 200 || typeof content !== "string" || Buffer.byteLength(content, "utf8") > 262144) return { ok: false, error: "invalid-file" };
    try { return await workspace.write(relativePath, content); } catch { return { ok: false, error: "file-not-writable" }; }
  });
  ipcMain.handle("agent:permissions:status", event => isAgentBarSender(event) || isAppSender(event) ? agentPermissions.status() : { ok: false, error: "denied" });
  const fromBar = event => Boolean(agentBarWindow) && !agentBarWindow.isDestroyed() && event.sender === agentBarWindow.webContents;
  const fromHost = event => Boolean(agentHostWindow) && !agentHostWindow.isDestroyed() && event.sender === agentHostWindow.webContents;
  ipcMain.on("agent:expand", event => {
    if (!fromBar(event)) return;
    resizeAgentBar(420, 130);
    agentBarWindow.show(); agentBarWindow.focus();
  });
  ipcMain.on("agent:resize", (event, height) => {
    if (!fromBar(event)) return;
    const h = Math.round(Number(height));
    if (!Number.isFinite(h) || h < 100) return;
    const [w, current] = agentBarWindow.getSize();
    if (w < 200) return; // collapsed orb
    const next = Math.min(640, h);
    if (next === current) return;
    resizeAgentBar(420, next);
  });
  ipcMain.on("agent:minimise", (event, badge) => {
    if (!fromBar(event)) return;
    resizeAgentBar(84, 84); // the capsule keeps one size; no badge
    agentBarWindow.showInactive();
  });
  ipcMain.on("agent:voice-level", (event, level) => {
    if (!fromHost(event) || !agentActive || !Number.isFinite(level)) return;
    barSend("agent:voice-level", Math.max(0, Math.min(1, level)));
  });
  ipcMain.on("agent:hide", event => {
    if (!fromBar(event)) return;
    // The X quits from the capsule itself: anything running is stopped first, then the capsule hides (the tray restores it).
    if (agentActive) { try { resetAgentSession(""); } catch { /* already stopping */ } }
    commHub.clear();
    resizeAgentBar(84, 84);
    agentBarWindow.hide();
  });
  ipcMain.on("agent:ready", event => {
    if (!fromHost(event)) return;
    agentRendererReady = true;
    dispatchPendingAgentRequest();
  });
  ipcMain.on("agent:request-state", (event, payload) => {
    if (!fromHost(event) || !payload || payload.active !== false) return;
    resetAgentSession(String(payload.message || "Primesupa couldn't start. Please try again.").slice(0, 160), "blocked");
  });
  ipcMain.on("agent:live:state", (event, connected) => {
    if (!fromHost(event)) return;
    const wasConnected = agentLiveConnected;
    agentLiveConnected = Boolean(connected) && agentActive;
    if (agentLiveConnected) {
      if (agentStartTimer) { clearTimeout(agentStartTimer); agentStartTimer = null; }
      barSend("agent:live:state", true);
      startStatusTimer(); pushStatus();
      agentState(true);
      return;
    }
    if (agentActive && wasConnected) resetAgentSession("The session ended unexpectedly.", "error");
    else barSend("agent:live:state", false);
  });
  // Moving the real mouse hands control back to the person immediately.
  setInterval(() => {
    if (!agentActive || agentMode !== "control" || !agentLiveConnected) { lastControlCursor = null; return; }
    let cursor;
    try { cursor = screen.getCursorScreenPoint(); } catch { return; }
    if (!cursor || !Number.isFinite(cursor.x) || !Number.isFinite(cursor.y)) return;
    if (pendingControlConfirmations.size > 0 || Date.now() < agentInputUntil) { lastControlCursor = cursor; return; }
    if (!lastControlCursor) { lastControlCursor = cursor; return; }
    const dx = cursor.x - lastControlCursor.x, dy = cursor.y - lastControlCursor.y;
    lastControlCursor = cursor;
    if (dx * dx + dy * dy <= 400) return;
    // The person is using the mouse: hold off any action until they pause, then carry on.
    userActiveUntil = Date.now() + 2500;
  }, 150);
  ipcMain.on("agent:mic-state", (event, state) => {
    if (!fromHost(event) || !agentActive) return;
    const available = Boolean(state && state.available), enabled = available && Boolean(state && state.enabled);
    barSend("agent:mic-state", { available, enabled });
  });
  ipcMain.on("agent:mic-toggle", event => {
    if (!fromBar(event) || !agentActive || !agentLiveConnected) return;
    hostSend("desktop-agent:mic-toggle");
  });
  ipcMain.on("agent:live:message", (event, message) => {
    if (!fromHost(event) || !agentActive) return;
    // The model's own words are never displayed or spoken. Only the fact that it answered is used (for the quiet-model timer).
    if (typeof message === "string" && message) modelWait.responded();
  });
  ipcMain.on("agent:stop", event => {
    if (!fromBar(event)) return;
    resetAgentSession("");
  });
  ipcMain.on("agent:submit", async (event, payload) => {
    if (!fromBar(event) || !payload || typeof payload.task !== "string") return;
    let task = payload.task.trim().slice(0, 1000);
    const voice = payload.voice === true;
    if (!task && voice) task = "The user will talk to you by voice. Stay quiet until they speak, then help them.";
    if (!task) return;
    // Typing "diagnostics" shows how the agent is really performing. It is numbers only.
    if (!voice && /^\/?(diagnostics|diag|agent stats)$/i.test(task)) { notify({ text: telemetry.report().split("\n").join(" · "), category: "explanation", key: "diagnostics", ttlMs: 15000, diag: "diagnostics-command" }); return; }
    const permissions = agentPermissions.status().permissions;
    if (!permissions.screenRecording.ready) {
      showAgentOnboarding({ startAtPermissions: true });
      agentState(false, { needsSetup: true });
      notify({ text: "Finish the one-time setup, then ask again.", category: "intervention", key: "setup", diag: "setup-required" });
      return;
    }
    if (agentLiveConnected) {
      // Typing while it works: steer the running session instead of starting a new one.
      if (voice) { hostSend("desktop-agent:mic-toggle"); return; }
      // Real-time steering: what the person says is classified and applied to the ONE running task. It never starts a second one.
      const steering = supaSteer.classify(task);
      if (steering.kind === "stop") { resetAgentSession("Stopped.", "explanation"); return; }
      if (steering.kind === "pause") { supaEngine.steer({ kind: "pause" }); hostSend("desktop-agent:live-text", { text: "The person paused you. Do nothing until they say to continue." }); return; }
      if (steering.kind === "resume") { supaEngine.steer({ kind: "resume" }); hostSend("desktop-agent:live-text", { text: "The person said to continue. Look at the screen again, then carry on." }); return; }
      cancelAgentWork();
      // cancelAgentWork moved the generation on; the task itself continues with an amended objective.
      if (!beginEngineTask(task).ok) { try { supaEngine.release(); beginEngineTask(task); } catch { /* keep going */ } }
      try { sessionChain().correction(task); } catch { /* memory is best effort */ }
      taskState.start(task); taskStartedAt = Date.now(); lastLookAt = 0; statusModel.clearError(); consecutiveWaitTimeouts = 0; publishPhase("working", steering.kind === "replace" ? "New instruction received" : "Correction received");
      await adoptFrontWindow();
      hostSend("desktop-agent:live-text", { text: steering.kind === "queue" ? "The person added: " + steering.text + ". Finish the current work first, then do this." : steering.kind === "replace" ? "The person replaced the task. New task: " + steering.text + ". Forget the earlier instruction." : "The person corrected the current task: " + steering.text + ". Keep the same goal, change what they asked, and check the screen before acting." });
      return;
    }
    if (agentActive) return; // still starting: the capsule already shows it is working
    // Typed commands that need no thinking run straight away, without waiting for the model.
    if (!voice && !agentActive && permissions.controlMode.ready && process.platform === "win32" && await runFastCommand(task)) return;
    agentActive = true;
    telemetry.reset();
    try { supaEngine.release(); beginEngineTask(task); } catch { /* the engine is advisory for the live session */ }
    taskState.start(task); taskStartedAt = Date.now(); lastLookAt = 0; lastResultGrid = null; prevTickGrid = null; consecutiveWaitTimeouts = 0;
    publishPhase("working", "Starting");
    startWatchdog();
    agentMode = permissions.controlMode.ready ? "control" : "guide";
    const prefs = agentSettings.get();
    if (agentMode === "control" && inputService && typeof inputService.warm === "function") inputService.warm();
    const recent = prefs.memory !== false && agentMemory ? agentMemory.summary() : "";
    // The window the person was in when they asked, so "this window" and "maximize it" mean the right one when several are open.
    let active = "";
    try { const front = (await agentWindowSources())[0]; active = front ? front.name : ""; if (front) taskWindow = { name: front.name, nativeWindowHandle: windowHandle(front) }; } catch { active = ""; }
    if (!agentActive) return;
    if (agentLauncher) agentLauncher.list().catch(() => {});
    pendingAgentRequest = { task, mode: agentMode, voice, speed: prefs.modelSpeed, instructions: prefs.customInstructions, memory: recent, active };
    if (!voice || task.length < 80) remember("Asked: " + task);
    ensureAgentHost();
    agentState(true);
    dispatchPendingAgentRequest();
    if (!agentRendererReady) { try { agentHostWindow.webContents.reloadIgnoringCache(); } catch { /* it will load on its own */ } }
    if (agentStartTimer) clearTimeout(agentStartTimer);
    agentStartTimer = setTimeout(() => {
      agentStartTimer = null;
      if (agentActive && !agentLiveConnected) resetAgentSession("Primesupa couldn't connect. Check your internet connection and try again.", "blocked");
    }, 25000);
  });
  registerAgentHotkey();
  // Escape is only claimed while a session is running, and it takes two presses within a second so a stray key can't stop work.
  const escapeStop = () => {
    if (!agentActive) return;
    const now = Date.now();
    if (now - lastEscape <= 1000) { lastEscape = 0; resetAgentSession("Stopped.", "explanation"); return; }
    lastEscape = now;
    notify({ text: "Press Esc again to stop.", category: "explanation", key: "esc", ttlMs: 2500 });
  };
  let escapeRegistered = false;
  setInterval(() => {
    const want = agentActive;
    if (want && !escapeRegistered) { try { escapeRegistered = globalShortcut.register("Escape", escapeStop); } catch { escapeRegistered = false; } }
    else if (!want && escapeRegistered) { try { globalShortcut.unregister("Escape"); } catch {} escapeRegistered = false; }
  }, 200);
}

function configureWelcome() {
  ipcMain.on("welcome:start", event => {
    if (!isWelcomeSender(event)) return;
    markWelcomeSeen();
    const win = welcomeWindow;
    welcomeWindow = null;
    createWindow();
    if (win && !win.isDestroyed()) win.close();
  });
  ipcMain.on("welcome:close", event => {
    if (!isWelcomeSender(event)) return;
    welcomeWindow.close();
  });
}

function loadApp(win) {
  win.loadURL(APP_URL).catch(() => { /* did-fail-load shows the retry page */ });
}

const OVERLAY_HEIGHT = 48;

// The window buttons sit on top of the page, so their icon colour must follow the page's light or dark theme.
function keepOverlayInSyncWithTheme(win) {
  if (process.platform === "darwin" || typeof win.setTitleBarOverlay !== "function") return;
  let last = "";
  const apply = async () => {
    if (win.isDestroyed()) return;
    try {
      const theme = await win.webContents.executeJavaScript('document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark"', true);
      setAppTheme(theme);
      if (theme === last) return;
      last = theme;
      win.setTitleBarOverlay({ color: "#00000000", symbolColor: theme === "light" ? "#1c1b20" : "#f6f5f8", height: OVERLAY_HEIGHT });
    } catch { /* page still loading */ }
  };
  const timer = setInterval(apply, 1200);
  win.on("closed", () => clearInterval(timer));
}

function createWindow() {
  const state = readState();
  const win = new BrowserWindow({
    width: state.width, height: state.height, minWidth: 480, minHeight: 560,
    show: false, backgroundColor: "#0a0a09", title: "Primesupa", autoHideMenuBar: true,
    icon: path.join(__dirname, "build", "icon.png"),
    // The app draws edge to edge; the system minimise/maximise/close buttons float over its top right corner.
    titleBarStyle: "hidden",
    ...(process.platform === "darwin" ? { trafficLightPosition: { x: 16, y: 16 } } : { titleBarOverlay: { color: "#00000000", symbolColor: "#f6f5f8", height: OVERLAY_HEIGHT } }),
    webPreferences: { ...SAFE_PREFS, preload: path.join(__dirname, "app-preload.js") }
  });
  mainWindow = win;
  keepOverlayInSyncWithTheme(win);
  if (state.maximized) win.maximize();
  win.once("ready-to-show", () => win.show());
  win.on("close", () => saveState(win));
  win.on("closed", () => { mainWindow = null; });
  win.webContents.on("did-fail-load", (_event, code, _description, failedUrl, isMainFrame) => {
    if (!isMainFrame || code === -3 || failedUrl.startsWith("file:")) return;
    if (pendingAgentRequest) {
      pendingAgentRequest = null;
      agentActive = false;
      agentLiveConnected = false;
      notify({ text: "Primesupa could not open the workspace. Reconnect and try again.", category: "blocked", key: "workspace", diag: "workspace-open-failed" });
    }
    win.loadFile(path.join(__dirname, "offline.html"), { query: { u: APP_URL } }).catch(() => {});
  });
  loadApp(win);
}

function configureSession() {
  const ses = session.defaultSession;
  const ua = ses.getUserAgent().replace(/\s*Electron\/\S+/i, "").replace(/\s*primesupa-desktop\/\S+/i, "").replace(/\s*PrimesupaDesktop\/\S+/g, "").replace(/\s*PrimesupaBrowserSignIn\/\S+/g, "").replace(/\s*PrimesupaFrameless\/\S+/g, "");
  ses.setUserAgent(ua + " PrimesupaDesktop/" + app.getVersion() + " PrimesupaBrowserSignIn/1 PrimesupaFrameless/1");
  ses.setPermissionRequestHandler((contents, permission, callback, details) => {
    const mediaTypes = details && Array.isArray(details.mediaTypes) ? details.mediaTypes : [];
    const needsMicrophoneConsent = permission === "media" && (!mediaTypes.length || mediaTypes.includes("audio"));
    const consented = !needsMicrophoneConsent || Boolean(agentPermissions && agentPermissions.isGranted("microphone"));
    const allowed = consented && policy.isPermissionAllowed(permission, (details && details.requestingUrl) || contents.getURL(), APP_ORIGIN, details);
    // macOS asks the person once for microphone access; without this call it silently refuses.
    if (allowed && permission === "media" && process.platform === "darwin" && systemPreferences.askForMediaAccess) {
      systemPreferences.askForMediaAccess("microphone").then(callback, () => callback(false));
      return;
    }
    callback(allowed);
  });
  // Permission checks often arrive without a media type; treat those as the microphone-only case we allow.
  ses.setPermissionCheckHandler((contents, permission, requestingOrigin, details) => {
    const type = details && details.mediaType;
    const mediaTypes = type && type !== "unknown" ? [type] : ["audio"];
    const needsMicrophoneConsent = permission === "media" && mediaTypes.includes("audio");
    return (!needsMicrophoneConsent || Boolean(agentPermissions && agentPermissions.isGranted("microphone")))
      && policy.isPermissionAllowed(permission, requestingOrigin, APP_ORIGIN, { mediaTypes });
  });
}

function guardContents(contents) {
  contents.on("will-attach-webview", event => event.preventDefault());
  const guard = (event, url) => {
    if (policy.isStartSignInUrl(url)) {
      event.preventDefault();
      if (isAppPage(contents)) startBrowserSignIn((policy.parseStartSignIn(url) || {}).provider);
      return;
    }
    const kind = policy.classifyUrl(url, APP_ORIGIN);
    if (kind === "app" || kind === "auth" || isTrustedLocalPage(url)) return;
    event.preventDefault();
    if (kind === "external") openExternal(url);
  };
  contents.on("will-navigate", guard);
  contents.on("will-redirect", guard);
  contents.setWindowOpenHandler(({ url }) => {
    const kind = policy.classifyUrl(url, APP_ORIGIN);
    if (kind === "app" || kind === "auth") {
      return { action: "allow", overrideBrowserWindowOptions: { autoHideMenuBar: true, backgroundColor: "#0a0a09", webPreferences: { ...SAFE_PREFS } } };
    }
    if (kind === "external") openExternal(url);
    return { action: "deny" };
  });
}

function isAppPage(contents) {
  try { return new URL(contents.getURL()).origin === APP_ORIGIN; } catch { return false; }
}

function base64Url(buffer) {
  return buffer.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// Opens the user's default browser to sign in; the result returns through a primesupa:// link.
function startBrowserSignIn(provider) {
  const verifier = base64Url(crypto.randomBytes(32));
  const challenge = base64Url(crypto.createHash("sha256").update(verifier).digest());
  const state = base64Url(crypto.randomBytes(16));
  pendingSignIn = { verifier, state, expiresAt: Date.now() + 15 * 60 * 1000 };
  const url = new URL("/", APP_URL);
  url.searchParams.set("desktop_signin", "1");
  url.searchParams.set("challenge", challenge);
  url.searchParams.set("state", state);
  if (policy.SIGN_IN_PROVIDERS.includes(provider)) url.searchParams.set("provider", provider);
  shell.openExternal(url.toString()).catch(() => {});
}

async function handleDeepLink(raw) {
  const link = policy.parseSignInLink(raw);
  const pending = pendingSignIn;
  if (!link || !pending || pending.expiresAt < Date.now() || link.state !== pending.state) return;
  pendingSignIn = null;
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
  try {
    const response = await session.defaultSession.fetch(new URL("/api/auth/desktop/exchange", APP_URL).toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: link.code, verifier: pending.verifier }),
      credentials: "include"
    });
    if (!response.ok) throw new Error("exchange failed");
    if (mainWindow) loadApp(mainWindow);
  } catch {
    dialog.showMessageBox(mainWindow || undefined, {
      type: "error", title: "Primesupa", message: "Sign-in could not be completed.",
      detail: "The sign-in link expired or was already used. Choose Continue in browser to try again."
    }).catch(() => {});
  }
}

function buildMenu() {
  const dev = !app.isPackaged;
  const template = [
    { label: "Edit", submenu: [{ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }] },
    { label: "View", submenu: [{ role: "reload" }, { role: "forceReload" }, { type: "separator" }, { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }, { type: "separator" }, { role: "togglefullscreen" }].concat(dev ? [{ type: "separator" }, { role: "toggleDevTools" }] : []) },
    { label: "Window", submenu: [{ role: "minimize" }, { role: "close" }] }
  ];
  if (process.platform === "darwin") template.unshift({ label: app.name, submenu: [{ role: "about" }, { type: "separator" }, { role: "hide" }, { role: "hideOthers" }, { role: "unhide" }, { type: "separator" }, { role: "quit" }] });
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function releaseNotesText(notes) {
  if (Array.isArray(notes)) return notes.map(item => item && (item.note || item.version) || "").filter(Boolean).join("\n\n");
  if (typeof notes === "string") return notes;
  return "";
}

function sendUpdateState() {
  if (updateWindow && !updateWindow.isDestroyed() && !updateWindow.webContents.isLoading()) {
    updateWindow.webContents.send("updater:state", updateState);
  }
}

function showUpdateWindow() {
  if (updateWindow && !updateWindow.isDestroyed()) {
    updateWindow.show();
    updateWindow.focus();
    sendUpdateState();
    return;
  }
  const win = new BrowserWindow({
    width: 640, height: 720, minWidth: 560, minHeight: 600, resizable: false, show: false,
    modal: Boolean(mainWindow), parent: mainWindow || undefined, title: "Primesupa Update",
    backgroundColor: "#000000", autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "update-preload.js"),
      contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true
    }
  });
  updateWindow = win;
  win.once("ready-to-show", () => win.show());
  win.webContents.on("did-finish-load", sendUpdateState);
  win.on("closed", () => { if (updateWindow === win) updateWindow = null; });
  win.loadFile(path.join(__dirname, "update-window.html")).catch(() => {
    if (updateWindow === win) updateWindow = null;
  });
}

function compareVersions(candidate, current) {
  const a = String(candidate).split(".").map(Number);
  const b = String(current).split(".").map(Number);
  if (a.length !== 3 || b.length !== 3 || a.some(value => !Number.isInteger(value) || value < 0) || b.some(value => !Number.isInteger(value) || value < 0)) return false;
  for (let i = 0; i < 3; i++) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return false;
}

async function getUpdateSessionCookie() {
  try {
    const cookies = await session.defaultSession.cookies.get({ url: APP_URL, name: "primesupa_session" });
    const value = cookies.find(cookie => cookie.name === "primesupa_session")?.value || "";
    return /^[A-Za-z0-9_-]{32,128}$/.test(value) ? value : "";
  } catch {
    return "";
  }
}

async function setUpdaterAuthentication() {
  const cookie = await getUpdateSessionCookie();
  autoUpdater.requestHeaders = cookie ? { Cookie: "primesupa_session=" + cookie } : {};
  return Boolean(cookie);
}

function watchForSessionSignIn(check) {
  session.defaultSession.cookies.on("changed", (_event, cookie, _cause, removed) => {
    if (!cookie || cookie.name !== "primesupa_session" || removed) return;
    setTimeout(check, 1200);
  });
}

async function checkMacRelease() {
  try {
    const cookie = await getUpdateSessionCookie();
    if (!cookie) return;
    const response = await fetch(new URL("release.json", UPDATE_FEED_URL), {
      headers: { Cookie: "primesupa_session=" + cookie },
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) return;
    const release = await response.json();
    const version = String(release.version || "");
    const arch = process.arch === "arm64" ? "arm64" : "x64";
    if (!compareVersions(version, app.getVersion())
      || !Array.isArray(release.assets)
      || !release.assets.includes("Primesupa-mac-" + arch + ".dmg")) return;
    updateState = {
      status: "manual", currentVersion: app.getVersion(), version,
      notes: String(release.body || ""), progress: 0,
      message: "Download the private installer, then open the disk image and replace Primesupa in Applications."
    };
    showUpdateWindow();
  } catch { /* offline, signed out, or update service temporarily unavailable */ }
}

async function downloadMacInstaller() {
  const cookie = await getUpdateSessionCookie();
  if (!cookie) throw new Error("Sign in to Primesupa again before downloading this update.");
  const arch = process.arch === "arm64" ? "arm64" : "x64";
  const fileName = "Primesupa-mac-" + arch + ".dmg";
  const response = await fetch(new URL(encodeURIComponent(fileName), UPDATE_FEED_URL), {
    headers: { Cookie: "primesupa_session=" + cookie },
    signal: AbortSignal.timeout(10 * 60 * 1000)
  });
  if (!response.ok || !response.body) throw new Error("The private macOS installer could not be downloaded.");
  const total = Number(response.headers.get("content-length")) || 0;
  if (total > 1024 * 1024 * 1024) throw new Error("The installer is larger than the allowed download size.");
  const safeVersion = /^\d+\.\d+\.\d+$/.test(updateState.version) ? updateState.version : "latest";
  const destination = path.join(app.getPath("downloads"), "Primesupa-" + safeVersion + "-mac-" + arch + ".dmg");
  let received = 0;
  updateState = { ...updateState, status: "downloading", progress: 0, message: "Downloading the private macOS installer…" };
  sendUpdateState();
  const progress = new Transform({
    transform(chunk, _encoding, callback) {
      received += chunk.length;
      if (received > 1024 * 1024 * 1024) return callback(new Error("Installer exceeds the allowed download size."));
      updateState = {
        ...updateState,
        status: "downloading",
        progress: total > 0 ? Math.min(99, received / total * 100) : 0,
        message: "Saving the installer to your Downloads folder…"
      };
      sendUpdateState();
      callback(null, chunk);
    }
  });
  try {
    await pipeline(Readable.fromWeb(response.body), progress, fs.createWriteStream(destination));
  } catch (error) {
    await fs.promises.rm(destination, { force: true }).catch(() => {});
    throw error;
  }
  macInstallerPath = destination;
  updateState = {
    ...updateState, status: "manual-downloaded", progress: 100,
    message: "The installer is saved in Downloads. Open it and drag Primesupa to Applications to replace this copy."
  };
  showUpdateWindow();
  return true;
}

function configureAutoUpdates() {
  if (!app.isPackaged) return;

  ipcMain.on("updater:close", () => {
    if (updateWindow && !updateWindow.isDestroyed()) updateWindow.close();
  });

  if (process.platform === "darwin") {
    ipcMain.handle("updater:open-release", async () => {
      try {
        if (updateState.status === "manual") return await downloadMacInstaller();
        if (updateState.status === "manual-downloaded" && macInstallerPath) {
          const error = await shell.openPath(macInstallerPath);
          if (error) throw new Error(error);
          return true;
        }
        return false;
      } catch {
        updateState = { ...updateState, status: "error", message: "The installer could not be opened or downloaded. Sign in again and retry." };
        sendUpdateState();
        return false;
      }
    });
    watchForSessionSignIn(checkMacRelease);
    setTimeout(checkMacRelease, 5000);
    setInterval(checkMacRelease, 6 * 60 * 60 * 1000);
    return;
  }
  if (process.platform === "linux" && !process.env.APPIMAGE) return;

  autoUpdater.setFeedURL({ provider: "generic", url: UPDATE_FEED_URL });
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.allowPrerelease = false;
  autoUpdater.allowDowngrade = false;
  autoUpdater.crossOriginHeaders = () => [];

  autoUpdater.on("update-available", info => {
    updateState = {
      status: "available", currentVersion: app.getVersion(), version: info.version || "",
      notes: releaseNotesText(info.releaseNotes), progress: 0, message: ""
    };
    showUpdateWindow();
  });

  autoUpdater.on("download-progress", progress => {
    updateState = { ...updateState, status: "downloading", progress: Math.max(0, Math.min(100, Number(progress.percent) || 0)) };
    sendUpdateState();
  });

  autoUpdater.on("update-downloaded", info => {
    updateState = {
      ...updateState, status: "downloaded", version: (info && info.version) || updateState.version,
      progress: 100, message: "The update is ready. Restart Primesupa to finish installing it."
    };
    showUpdateWindow();
  });

  autoUpdater.on("error", () => {
    if (!updateWindow || updateWindow.isDestroyed()) return;
    updateState = { ...updateState, status: "error", message: "The update could not be completed. Check your sign-in and internet connection, then try again." };
    sendUpdateState();
  });

  ipcMain.handle("updater:download", async () => {
    if (updateState.status !== "available") return false;
    if (!await setUpdaterAuthentication()) {
      updateState = { ...updateState, status: "error", message: "Sign in to Primesupa before downloading updates." };
      sendUpdateState();
      return false;
    }
    updateState = { ...updateState, status: "downloading", progress: 0, message: "Downloading securely from the private Primesupa update service…" };
    sendUpdateState();
    try {
      await autoUpdater.downloadUpdate();
      return true;
    } catch {
      updateState = { ...updateState, status: "error", message: "The download failed. Please sign in again or retry when your connection is stable." };
      sendUpdateState();
      return false;
    }
  });

  ipcMain.handle("updater:install", () => {
    if (updateState.status !== "downloaded") return false;
    autoUpdater.quitAndInstall(false, true);
    return true;
  });

  const check = async () => {
    if (updateCheckInProgress) return;
    updateCheckInProgress = true;
    try {
      if (await setUpdaterAuthentication()) await autoUpdater.checkForUpdates();
    } catch { /* signed out, offline, or update service temporarily unavailable */ }
    finally { updateCheckInProgress = false; }
  };
  watchForSessionSignIn(check);
  setTimeout(check, 5000);
  setInterval(check, 6 * 60 * 60 * 1000);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.setAppUserModelId("com.primesupa.desktop");
  app.on("second-instance", (_event, argv) => {
    const link = (argv || []).find(arg => typeof arg === "string" && arg.startsWith(policy.DEEP_LINK_SCHEME + "//"));
    if (link) handleDeepLink(link);
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
  app.on("web-contents-created", (_event, contents) => guardContents(contents));
  app.on("open-url", (event, url) => {
    event.preventDefault();
    if (app.isReady()) handleDeepLink(url); else queuedDeepLink = url;
  });
  app.whenReady().then(() => {
    warmServer(true);
    configureAgentPermissions();
    configureSession();
    buildMenu();
    configureWelcome();
    configureScreenShare();
    createAgentBar();
    configureAgentBar();
    configureSupacactusWindows();
    if (hasSeenWelcome()) createWindow(); else showWelcome();
    configureAutoUpdates();
    if (app.isPackaged) app.setAsDefaultProtocolClient("primesupa");
    if (queuedDeepLink) { const link = queuedDeepLink; queuedDeepLink = ""; setTimeout(() => handleDeepLink(link), 1500); }
    app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) { if (hasSeenWelcome()) createWindow(); else showWelcome(); } });
  });
  app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
}
