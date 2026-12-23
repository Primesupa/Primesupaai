"use strict";

const { app, BrowserWindow, Menu, dialog, session, shell, screen, ipcMain, desktopCapturer, systemPreferences, globalShortcut } = require("electron");
const { autoUpdater } = require("electron-updater");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { fileURLToPath } = require("node:url");
const { Readable, Transform } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const { execFile } = require("node:child_process");
const policy = require("./url-policy");
const { createScreenService } = require("./screen-capture");
const { createLocalWorkspace } = require("./local-workspace");
const { createAgentPermissionService } = require("./agent-permissions");
const { createAgentOverlay } = require("./agent-overlay");
const { createWindowsUiaService } = require("./windows-uia");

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
let agentPermissions = null;
let agentOverlay = null;
let perceptionService = null;
let agentMode = "guide";
let screenService = null;
let agentActive = false;
let agentLiveConnected = false;
let agentRendererReady = false;
let pendingAgentRequest = null;
const pendingControlConfirmations = new Map();
function cancelPendingControlConfirmations() {
  for (const [id, pending] of pendingControlConfirmations) { clearTimeout(pending.timer); pending.resolve(false); pendingControlConfirmations.delete(id); }
}
function dispatchPendingAgentRequest() {
  if (!pendingAgentRequest || !agentRendererReady || !mainWindow || mainWindow.isDestroyed()) return false;
  mainWindow.webContents.send("desktop-agent:request", pendingAgentRequest);
  pendingAgentRequest = null;
  return true;
}
function publishControlResult(action, result) {
  if (!agentBarWindow || agentBarWindow.isDestroyed()) return;
  const target = String(action && (action.targetName || action.appName) || "selected window").replace(/[\r\n\t]+/g, " ").slice(0, 80);
  const actionType = String(action && action.type || "action").slice(0, 24);
  const error = result && result.ok === true ? "" : String(result && result.error || "action-failed").slice(0, 60);
  agentBarWindow.webContents.send("agent:control:result", { actionType, target, ok: Boolean(result && result.ok === true), error });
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
function isAppSender(event) {
  try {
    const frame = event.senderFrame;
    return Boolean(frame) && frame === event.sender.mainFrame && new URL(frame.url).origin === APP_ORIGIN;
  } catch {
    return false;
  }
}

// Resize the bar but keep it fully visible: it grows leftwards/upwards from the edge instead of running off the screen.
function resizeAgentBar(width, height, keepRightEdge) {
  const win = agentBarWindow;
  if (!win || win.isDestroyed()) return;
  const before = win.getBounds();
  const area = screen.getDisplayMatching(before).workArea;
  let x = keepRightEdge ? before.x + before.width - width : before.x;
  let y = before.y;
  x = Math.max(area.x + 8, Math.min(x, area.x + area.width - width - 8));
  y = Math.max(area.y + 8, Math.min(y, area.y + area.height - height - 8));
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
function configureAgentPermissions() {
  agentPermissions = createAgentPermissionService({
    platform: process.platform, systemPreferences,
    accessibilityHelperAvailable: process.platform === "win32" && fs.existsSync(windowsUiaHelperPath()),
    controlExecutorAvailable: process.platform === "win32" && fs.existsSync(windowsUiaHelperPath()),
    filePath: path.join(app.getPath("userData"), "agent-permissions.json")
  });
}

function configureScreenShare() {
  screenService = createScreenService({ desktopCapturer, systemPreferences, platform: process.platform });
  perceptionService = createWindowsUiaService({ platform: process.platform, helperPath: windowsUiaHelperPath(), execFile });
  ipcMain.handle("agent:perception:status", event => {
    if (!isAppSender(event)) return { ok: false, error: "denied" };
    const permissions = agentPermissions.status().permissions;
    return { ok: true, supported: process.platform === "win32" && permissions.accessibility.supported, ready: process.platform === "win32" && permissions.accessibility.ready };
  });
  ipcMain.handle("agent:perception:inspect", event => {
    if (!isAppSender(event) || !agentActive || !["guide", "control"].includes(agentMode) || !agentPermissions.isGranted("screenRecording") || !agentPermissions.isGranted("accessibility")) return { ok: false, error: "permission-required" };
    const selected = screenService.status();
    if (!selected || !selected.active || selected.kind !== "window" || !selected.name || !selected.nativeWindowHandle) return { ok: false, error: "selected-window-required" };
    return perceptionService.inspect(selected.name, selected.nativeWindowHandle);
  });
  ipcMain.on("agent:control:decision", (event, payload) => {
    if (!isAgentBarSender(event) || !payload || typeof payload.id !== "string") return;
    const pending = pendingControlConfirmations.get(payload.id);
    if (!pending) return;
    pendingControlConfirmations.delete(payload.id);
    clearTimeout(pending.timer);
    pending.resolve(payload.approved === true);
  });
  ipcMain.handle("agent:control:execute", async (event, action) => {
    if (!isAppSender(event) || !agentActive || agentMode !== "control" || !agentLiveConnected) return { ok: false, error: "control-session-required" };
    const permissions = agentPermissions.status().permissions;
    if (!permissions.screenRecording.ready || !permissions.accessibility.ready || !permissions.controlMode.ready) return { ok: false, error: "permission-required" };
    const selected = screenService.status();
    if (!selected || !selected.active || selected.kind !== "window" || !selected.name || !selected.nativeWindowHandle) return { ok: false, error: "selected-window-required" };
    const checked = perceptionService.validateAction(action);
    if (!checked.ok) return checked;
    let approved = false;
    if (checked.requiresConfirmation || checked.action.type === "invoke") {
      if (!agentBarWindow || agentBarWindow.isDestroyed()) return { ok: false, error: "confirmation-unavailable" };
      const id = crypto.randomUUID();
      const target = String(checked.action.targetName || checked.action.appName || "selected control").slice(0, 100);
      const decision = new Promise(resolve => {
        const timer = setTimeout(() => { pendingControlConfirmations.delete(id); resolve(false); }, 30000);
        pendingControlConfirmations.set(id, { resolve, timer });
      });
      agentBarWindow.webContents.send("agent:control:confirmation", { id, action: checked.action.type, target });
      approved = await decision;
      if (!approved || !agentActive || agentMode !== "control" || !agentLiveConnected) {
        const cancelled = { ok: false, error: "cancelled" };
        publishControlResult(checked.action, cancelled);
        return cancelled;
      }
    }
    let result;
    try {
      result = await perceptionService.execute(selected.name, { ...checked.action, confirmed: approved || checked.action.confirmed === true }, selected.nativeWindowHandle);
    } catch {
      result = { ok: false, error: "action-failed" };
    }
    publishControlResult(checked.action, result);
    return result;
  });
  const allowed = event => isAppSender(event) && agentPermissions && agentPermissions.isGranted("screenRecording");
  ipcMain.handle("screen:list", event => allowed(event) ? screenService.list() : { ok: false, error: isAppSender(event) ? "consent-required" : "denied" });
  ipcMain.handle("screen:capture", (event, id) => allowed(event) ? screenService.capture(id) : { ok: false, error: isAppSender(event) ? "consent-required" : "denied" });
  ipcMain.handle("screen:start", (event, id) => allowed(event) ? screenService.start(id) : { ok: false, error: isAppSender(event) ? "consent-required" : "denied" });
  ipcMain.handle("screen:stop", event => (isAppSender(event) ? screenService.stop() : { ok: false, error: "denied" }));
  ipcMain.handle("screen:status", event => (isAppSender(event) ? screenService.status() : { ok: false, error: "denied" }));
  ipcMain.handle("screen:snapshot", event => allowed(event) ? screenService.snapshot() : { ok: false, error: isAppSender(event) ? "consent-required" : "denied" });
  ipcMain.handle("screen:snapshot-live", event => allowed(event) ? screenService.snapshotLive() : { ok: false, error: isAppSender(event) ? "consent-required" : "denied" });
}


function createAgentBar() {
  const area = screen.getPrimaryDisplay().workArea;
  const win = new BrowserWindow({
    width: 62, height: 62, minWidth: 62, minHeight: 62, maxWidth: 440, maxHeight: 640,
    x: Math.max(12, area.x + area.width - 86), y: area.y + Math.round(area.height * 0.45),
    show: false, frame: false, transparent: true, backgroundColor: "#00000000",
    resizable: false, movable: true, alwaysOnTop: true, skipTaskbar: true,
    hasShadow: false, autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true,
      preload: path.join(__dirname, "agent-bar-preload.js") }
  });
  agentBarWindow = win;
  win.setAlwaysOnTop(true, "floating");
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  win.once("ready-to-show", () => win.showInactive());
  win.on("closed", () => { if (agentBarWindow === win) agentBarWindow = null; });
  win.loadFile(path.join(__dirname, "agent-bar.html")).catch(() => win.destroy());
}
function configureAgentBar() {
  const workspace = createLocalWorkspace({ root: path.join(app.getPath("userData"), "agent-workspace") });
  agentOverlay = createAgentOverlay({ BrowserWindow, screen, preloadPath: path.join(__dirname, "agent-overlay-preload.js"), htmlPath: path.join(__dirname, "agent-overlay.html") });
  ipcMain.handle("agent:overlay:show", (event, payload) => {
    if (!isAppSender(event) || !agentActive || agentMode !== "guide" || !agentPermissions.isGranted("screenRecording")) return { ok: false, error: "guide-session-required" };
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
    if (!agentBarWindow || agentBarWindow.isDestroyed()) return { ok: false, error: "confirmation-unavailable" };
    const id = crypto.randomUUID();
    const decision = new Promise(resolve => {
      const timer = setTimeout(() => { pendingControlConfirmations.delete(id); resolve(false); }, 30000);
      pendingControlConfirmations.set(id, { resolve, timer });
    });
    agentBarWindow.webContents.send("agent:control:confirmation", { id, action: "write file", target: relativePath });
    const approved = await decision;
    if (!approved || !agentWorkspaceAllowed(event)) return { ok: false, error: "cancelled" };
    try { return await workspace.write(relativePath, content); } catch { return { ok: false, error: "file-not-writable" }; }
  });
  ipcMain.handle("agent:permissions:status", event => isAgentBarSender(event) || isAppSender(event) ? agentPermissions.status() : { ok: false, error: "denied" });
  ipcMain.handle("agent:permissions:grant", async (event, key) => {
    if (!isAgentBarSender(event)) return { ok: false, error: "denied" };
    const result = await agentPermissions.grant(String(key || ""));
    if (process.platform === "darwin" && (result.needsOsPermission || result.error === "os-permission-required" || result.error === "os-permission-denied")) {
      const privacyPane = key === "accessibility" ? "Privacy_Accessibility"
        : key === "microphone" ? "Privacy_Microphone" : "Privacy_ScreenCapture";
      shell.openExternal("x-apple.systempreferences:com.apple.preference.security?" + privacyPane).catch(() => {});
    }
    if (agentBarWindow && !agentBarWindow.isDestroyed()) agentBarWindow.webContents.send("agent:permissions:state", agentPermissions.status());
    return { ...result, permissions: agentPermissions.status().permissions };
  });
  ipcMain.handle("agent:permissions:revoke", (event, key) => {
    if (!isAgentBarSender(event)) return { ok: false, error: "denied" };
    const result = agentPermissions.revoke(String(key || ""));
    if (key === "screenRecording" && screenService) screenService.stop();
    if (key === "microphone") {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("desktop-agent:mic-disable");
      if (agentBarWindow && !agentBarWindow.isDestroyed()) agentBarWindow.webContents.send("agent:mic-state", { available: false, enabled: false });
    }
    if (key === "screenRecording") {
      cancelPendingControlConfirmations();
      agentActive = false; agentLiveConnected = false; pendingAgentRequest = null;
      if (agentOverlay) agentOverlay.clear();
      if (screenService) screenService.stop();
      if (perceptionService && typeof perceptionService.stop === "function") perceptionService.stop();
      if (agentBarWindow && !agentBarWindow.isDestroyed()) agentBarWindow.webContents.send("agent:live:state", false);
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("desktop-agent:stop");
    }
    if (key === "controlMode" || key === "accessibility") {
      cancelPendingControlConfirmations();
      agentActive = false; agentLiveConnected = false; pendingAgentRequest = null;
      if (screenService) screenService.stop();
      if (perceptionService && typeof perceptionService.stop === "function") perceptionService.stop();
      if (agentBarWindow && !agentBarWindow.isDestroyed()) agentBarWindow.webContents.send("agent:live:state", false);
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("desktop-agent:stop");
    }
    if (agentBarWindow && !agentBarWindow.isDestroyed()) agentBarWindow.webContents.send("agent:permissions:state", agentPermissions.status());
    return { ...result, permissions: agentPermissions.status().permissions };
  });
  ipcMain.on("agent:expand", event => {
    if (!agentBarWindow || event.sender !== agentBarWindow.webContents) return;
    resizeAgentBar(420, 238, true);
    agentBarWindow.show(); agentBarWindow.focus();
  });
  ipcMain.on("agent:resize", (event, height) => {
    if (!agentBarWindow || agentBarWindow.isDestroyed() || event.sender !== agentBarWindow.webContents) return;
    const h = Math.round(Number(height));
    if (!Number.isFinite(h) || h < 120) return;
    const [w, current] = agentBarWindow.getSize();
    if (w < 200) return; // collapsed pill
    const next = Math.min(640, h);
    if (next === current) return;
    resizeAgentBar(420, next, true);
  });
  ipcMain.on("agent:minimise", event => {
    if (!agentBarWindow || event.sender !== agentBarWindow.webContents) return;
    resizeAgentBar(62, 62, true);
    agentBarWindow.showInactive();
  });
  ipcMain.on("agent:ready", event => {
    if (!isAppSender(event)) return;
    agentRendererReady = true;
    dispatchPendingAgentRequest();
  });
  ipcMain.on("agent:request-state", (event, payload) => {
    if (!isAppSender(event) || !payload || payload.active !== false || agentLiveConnected) return;
    agentActive = false;
    agentLiveConnected = false;
    pendingAgentRequest = null;
    lastControlCursor = null;
    cancelPendingControlConfirmations();
    if (screenService) screenService.stop();
      if (perceptionService && typeof perceptionService.stop === "function") perceptionService.stop();
    if (agentOverlay) agentOverlay.clear();
    if (agentBarWindow && !agentBarWindow.isDestroyed()) {
      agentBarWindow.webContents.send("agent:live:state", false);
      agentBarWindow.webContents.send("agent:state", { active: false, message: String(payload.message || "Task cancelled before starting.").slice(0, 120) });
    }
  });
  ipcMain.on("agent:live:state", (event, connected) => {
    if (!isAppSender(event)) return;
    agentLiveConnected = Boolean(connected) && agentActive;
    if (!agentLiveConnected && agentActive) {
      agentActive = false;
      pendingAgentRequest = null;
      lastControlCursor = null;
      cancelPendingControlConfirmations();
      if (screenService) screenService.stop();
      if (perceptionService && typeof perceptionService.stop === "function") perceptionService.stop();
      if (agentOverlay) agentOverlay.clear();
      if (agentBarWindow && !agentBarWindow.isDestroyed()) agentBarWindow.webContents.send("agent:state", { active: false, message: "Live session ended." });
    }
    if (agentBarWindow && !agentBarWindow.isDestroyed()) agentBarWindow.webContents.send("agent:live:state", agentLiveConnected);
  });
  let lastControlCursor = null;
  setInterval(() => {
    if (!agentActive || agentMode !== "control" || !agentLiveConnected) { lastControlCursor = null; return; }
    let cursor;
    try { cursor = screen.getCursorScreenPoint(); } catch { return; }
    if (!cursor || !Number.isFinite(cursor.x) || !Number.isFinite(cursor.y)) return;
    if (pendingControlConfirmations.size > 0) { lastControlCursor = cursor; return; }
    if (!lastControlCursor) { lastControlCursor = cursor; return; }
    const dx = cursor.x - lastControlCursor.x, dy = cursor.y - lastControlCursor.y;
    lastControlCursor = cursor;
    if (dx * dx + dy * dy <= 196) return;
    cancelPendingControlConfirmations();
    agentActive = false; agentLiveConnected = false; pendingAgentRequest = null; lastControlCursor = null;
    if (screenService) screenService.stop();
      if (perceptionService && typeof perceptionService.stop === "function") perceptionService.stop();
    if (agentOverlay) agentOverlay.clear();
    if (agentBarWindow && !agentBarWindow.isDestroyed()) {
      agentBarWindow.webContents.send("agent:live:state", false);
      agentBarWindow.webContents.send("agent:state", { active: false });
      agentBarWindow.webContents.send("agent:live:message", "Control Mode stopped because the mouse moved. Start a new session when you're ready.");
      agentBarWindow.webContents.send("agent:emergency-stop");
    }
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("desktop-agent:stop");
  }, 150);
  ipcMain.on("agent:mic-state", (event, state) => {
    if (!isAppSender(event) || !agentActive || !agentBarWindow || agentBarWindow.isDestroyed()) return;
    const available = Boolean(state && state.available), enabled = available && Boolean(state && state.enabled);
    agentBarWindow.webContents.send("agent:mic-state", { available, enabled });
  });
  ipcMain.on("agent:mic-toggle", event => {
    if (!agentBarWindow || event.sender !== agentBarWindow.webContents || !agentActive || !agentLiveConnected || !mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.webContents.send("desktop-agent:mic-toggle");
  });
  ipcMain.on("agent:live:message", (event, message) => {
    if (!isAppSender(event) || !agentActive || !agentBarWindow || agentBarWindow.isDestroyed()) return;
    const safeMessage = typeof message === "string" ? message.slice(0, 3000) : "";
    if (safeMessage) agentBarWindow.webContents.send("agent:live:message", safeMessage);
  });
  ipcMain.on("agent:stop", event => {
    if (!agentBarWindow || event.sender !== agentBarWindow.webContents) return;
    cancelPendingControlConfirmations();
    agentActive = false;
    agentLiveConnected = false;
    pendingAgentRequest = null;
    if (screenService) screenService.stop();
      if (perceptionService && typeof perceptionService.stop === "function") perceptionService.stop();
    if (agentOverlay) agentOverlay.clear();
    agentBarWindow.webContents.send("agent:live:state", false);
    agentBarWindow.webContents.send("agent:mic-state", { available: false, enabled: false });
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("desktop-agent:mic-disable");
    if (agentOverlay) agentOverlay.clear();
    agentBarWindow.webContents.send("agent:state", { active: false });
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("desktop-agent:stop");
  });
  ipcMain.on("agent:submit", (event, payload) => {
    if (!agentBarWindow || event.sender !== agentBarWindow.webContents || !payload || typeof payload.task !== "string") return;
    const task = payload.task.trim().slice(0, 1000);
    if (!task || !["guide", "control"].includes(payload.mode)) return;
    if (payload.mode === "control" && !agentPermissions.status().permissions.controlMode.ready) {
      if (agentBarWindow && !agentBarWindow.isDestroyed()) agentBarWindow.webContents.send("agent:state", { active: false, message: "Grant the required local permissions before starting Control Mode." });
      return;
    }
    if (agentLiveConnected && mainWindow && !mainWindow.isDestroyed()) {
        if (payload.mode !== agentMode) {
          agentBarWindow.webContents.send("agent:state", { active: true, message: "Stop the current session before changing modes." });
          return;
        }
        if (agentRendererReady) mainWindow.webContents.send("desktop-agent:live-text", { text: task });
        else agentBarWindow.webContents.send("agent:state", { active: true, message: "The app is reconnecting. Please try that message again in a moment." });
        return;
    }
    agentActive = true;
    agentMode = payload.mode;
    pendingAgentRequest = { task, mode: payload.mode };
    // The window picker opens inside the main Primesupa window, so bring it forward; otherwise the task looks like it did nothing.
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
    agentBarWindow.webContents.send("agent:state", { active: true, message: payload.mode === "control" ? "Choose the window to control in the Primesupa app, then confirm to start." : "Choose the window to look at in the Primesupa app, then confirm to start." });
    dispatchPendingAgentRequest();
  });
  globalShortcut.register("CommandOrControl+0", () => {
    if (!agentBarWindow || agentBarWindow.isDestroyed()) return;
    agentBarWindow.webContents.send("agent:toggle"); agentBarWindow.show();
  });
  // Escape is only claimed while a session is running, so it keeps working normally in every other app.
  const escapeStop = () => {
    if (!agentActive || !agentBarWindow || agentBarWindow.isDestroyed()) return;
    cancelPendingControlConfirmations(); agentActive = false; agentLiveConnected = false; pendingAgentRequest = null; if (screenService) screenService.stop();
      if (perceptionService && typeof perceptionService.stop === "function") perceptionService.stop(); if (agentOverlay) agentOverlay.clear(); agentBarWindow.webContents.send("agent:live:state", false); agentBarWindow.webContents.send("agent:mic-state", { available: false, enabled: false }); if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("desktop-agent:mic-disable"); agentBarWindow.webContents.send("agent:emergency-stop");
    agentBarWindow.webContents.send("agent:state", { active: false });
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("desktop-agent:stop");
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
  agentRendererReady = false;
  win.webContents.on("did-start-loading", () => { if (mainWindow === win) agentRendererReady = false; });
  keepOverlayInSyncWithTheme(win);
  if (state.maximized) win.maximize();
  win.once("ready-to-show", () => win.show());
  win.on("close", () => saveState(win));
  win.on("closed", () => { mainWindow = null; agentRendererReady = false; });
  win.webContents.on("did-fail-load", (_event, code, _description, failedUrl, isMainFrame) => {
    if (!isMainFrame || code === -3 || failedUrl.startsWith("file:")) return;
    if (pendingAgentRequest) {
      pendingAgentRequest = null;
      agentActive = false;
      agentLiveConnected = false;
      if (agentBarWindow && !agentBarWindow.isDestroyed()) agentBarWindow.webContents.send("agent:state", { active: false, message: "Primesupa could not open the workspace. Reconnect and try again." });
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
    configureAgentPermissions();
    configureSession();
    buildMenu();
    configureWelcome();
    configureScreenShare();
    createAgentBar();
    configureAgentBar();
    if (hasSeenWelcome()) createWindow(); else showWelcome();
    configureAutoUpdates();
    if (app.isPackaged) app.setAsDefaultProtocolClient("primesupa");
    if (queuedDeepLink) { const link = queuedDeepLink; queuedDeepLink = ""; setTimeout(() => handleDeepLink(link), 1500); }
    app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) { if (hasSeenWelcome()) createWindow(); else showWelcome(); } });
  });
  app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
}
