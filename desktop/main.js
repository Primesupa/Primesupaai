"use strict";

const { app, BrowserWindow, Menu, session, shell, screen, ipcMain } = require("electron");
const { autoUpdater } = require("electron-updater");
const fs = require("node:fs");
const path = require("node:path");
const { fileURLToPath } = require("node:url");
const policy = require("./url-policy");

const APP_URL = policy.resolveAppUrl(process.env.PRIMESUPA_URL);
const APP_ORIGIN = new URL(APP_URL).origin;
const RELEASES_URL = "https://github.com/Primesupa/Ai-Agent/releases/latest";
const SAFE_PREFS = Object.freeze({ contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, spellcheck: true });
const TRUSTED_LOCAL_PAGES = new Set([
  path.resolve(path.join(__dirname, "offline.html")),
  path.resolve(path.join(__dirname, "update-window.html"))
]);

let mainWindow = null;
let updateWindow = null;
let updateCheckInProgress = false;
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

function loadApp(win) {
  win.loadURL(APP_URL).catch(() => { /* did-fail-load shows the retry page */ });
}

function createWindow() {
  const state = readState();
  const win = new BrowserWindow({
    width: state.width, height: state.height, minWidth: 480, minHeight: 560,
    show: false, backgroundColor: "#0a0a09", title: "Primesupa", autoHideMenuBar: true,
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: { ...SAFE_PREFS }
  });
  mainWindow = win;
  if (state.maximized) win.maximize();
  win.once("ready-to-show", () => win.show());
  win.on("close", () => saveState(win));
  win.on("closed", () => { mainWindow = null; });
  win.webContents.on("did-fail-load", (_event, code, _description, failedUrl, isMainFrame) => {
    if (!isMainFrame || code === -3 || failedUrl.startsWith("file:")) return;
    win.loadFile(path.join(__dirname, "offline.html"), { query: { u: APP_URL } }).catch(() => {});
  });
  loadApp(win);
}

function configureSession() {
  const ses = session.defaultSession;
  const ua = ses.getUserAgent().replace(/\s*Electron\/\S+/i, "").replace(/\s*primesupa-desktop\/\S+/i, "");
  ses.setUserAgent(ua + " PrimesupaDesktop/" + app.getVersion());
  ses.setPermissionRequestHandler((contents, permission, callback, details) => {
    callback(policy.isPermissionAllowed(permission, (details && details.requestingUrl) || contents.getURL(), APP_ORIGIN, details));
  });
  ses.setPermissionCheckHandler((contents, permission, requestingOrigin, details) =>
    policy.isPermissionAllowed(permission, requestingOrigin, APP_ORIGIN, { mediaTypes: details && details.mediaType ? [details.mediaType] : [] }));
}

function guardContents(contents) {
  contents.on("will-attach-webview", event => event.preventDefault());
  const guard = (event, url) => {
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
    width: 500, height: 560, minWidth: 420, minHeight: 500, resizable: false, show: false,
    modal: Boolean(mainWindow), parent: mainWindow || undefined, title: "Primesupa Update",
    backgroundColor: "#0b0b0d", autoHideMenuBar: true,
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

async function checkMacRelease() {
  try {
    const response = await fetch("https://api.github.com/repos/Primesupa/Ai-Agent/releases/latest", {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "PrimesupaDesktop" },
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) return;
    const release = await response.json();
    const version = String(release.tag_name || "").replace(/^desktop-v/, "");
    if (!compareVersions(version, app.getVersion())) return;
    updateState = {
      status: "manual", currentVersion: app.getVersion(), version,
      notes: String(release.body || ""), progress: 0,
      message: "Automatic macOS installation is unavailable until this app is code-signed."
    };
    showUpdateWindow();
  } catch { /* offline or GitHub temporarily unavailable */ }
}

function configureAutoUpdates() {
  if (!app.isPackaged) return;

  ipcMain.handle("updater:open-release", () => {
    shell.openExternal(RELEASES_URL).catch(() => {});
    return true;
  });
  ipcMain.on("updater:close", () => {
    if (updateWindow && !updateWindow.isDestroyed()) updateWindow.close();
  });

  if (process.platform === "darwin") {
    setTimeout(checkMacRelease, 5000);
    setInterval(checkMacRelease, 6 * 60 * 60 * 1000);
    return;
  }
  if (process.platform === "linux" && !process.env.APPIMAGE) return;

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
      progress: 100, message: "The update is ready. Restart Primesupa to install it."
    };
    showUpdateWindow();
  });

  autoUpdater.on("error", () => {
    if (!updateWindow || updateWindow.isDestroyed()) return;
    updateState = { ...updateState, status: "error", message: "The update could not be completed. Check your internet connection and try again." };
    sendUpdateState();
  });

  ipcMain.handle("updater:download", async () => {
    if (updateState.status !== "available") return false;
    updateState = { ...updateState, status: "downloading", progress: 0, message: "Downloading securely from the Primesupa release feed…" };
    sendUpdateState();
    try {
      await autoUpdater.downloadUpdate();
      return true;
    } catch {
      updateState = { ...updateState, status: "error", message: "The download failed. Please try again when your connection is stable." };
      sendUpdateState();
      return false;
    }
  });

  ipcMain.handle("updater:install", () => {
    if (updateState.status !== "downloaded") return false;
    autoUpdater.quitAndInstall(false, true);
    return true;
  });

  const check = () => {
    if (updateCheckInProgress) return;
    updateCheckInProgress = true;
    Promise.resolve(autoUpdater.checkForUpdates()).catch(() => {}).finally(() => { updateCheckInProgress = false; });
  };
  setTimeout(check, 5000);
  setInterval(check, 6 * 60 * 60 * 1000);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.setAppUserModelId("com.primesupa.desktop");
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
  app.on("web-contents-created", (_event, contents) => guardContents(contents));
  app.whenReady().then(() => {
    configureSession();
    buildMenu();
    createWindow();
    configureAutoUpdates();
    app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
  app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
}
