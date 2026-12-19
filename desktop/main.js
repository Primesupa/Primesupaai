"use strict";

const { app, BrowserWindow, Menu, session, shell, screen } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const policy = require("./url-policy");

const APP_URL = policy.resolveAppUrl(process.env.PRIMESUPA_URL);
const APP_ORIGIN = new URL(APP_URL).origin;
const SAFE_PREFS = Object.freeze({ contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, spellcheck: true });

let mainWindow = null;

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
  // Some identity providers reject embedded browsers that identify as Electron.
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
    if (kind === "app" || kind === "auth") return;
    if (!/^file:/i.test(url)) event.preventDefault();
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
    app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
  app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
}
