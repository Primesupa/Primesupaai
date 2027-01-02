"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = f => fs.readFileSync(path.join(__dirname, f), "utf8");

test("main process keeps Electron's security defaults", () => {
  const main = read("main.js");
  assert.match(main, /contextIsolation: true/);
  assert.match(main, /nodeIntegration: false/);
  assert.match(main, /sandbox: true/);
  assert.match(main, /webSecurity: true/);
  assert.doesNotMatch(main, /nodeIntegration: true|contextIsolation: false|sandbox: false|webviewTag|--no-sandbox|disable-web-security|allowRunningInsecureContent|enableRemoteModule/);
  assert.match(main, /will-attach-webview/);
  assert.match(main, /setPermissionRequestHandler/);
  assert.match(main, /requestSingleInstanceLock/);
});

test("package files and build config are complete and secret-free", () => {
  const pkg = JSON.parse(read("package.json"));
  for (const file of pkg.build.files) if (file !== "package.json") assert.ok(fs.existsSync(path.join(__dirname, file)), file);
  assert.equal(pkg.main, "main.js");
  assert.ok(fs.existsSync(path.join(__dirname, pkg.build.win.icon)));
  assert.ok(fs.statSync(path.join(__dirname, "build", "icon.png")).size > 1000);
  assert.equal(pkg.dependencies["electron-updater"], "6.8.11");
  // electron-builder rejects unknown top-level options and the whole release build fails.
  const allowedBuildKeys = ["releaseInfo", "appId", "productName", "copyright", "directories", "files", "publish", "artifactName", "win", "nsis", "mac", "dmg", "linux", "protocols", "asar", "extraMetadata", "extraResources", "afterPack", "compression"];
  for (const key of Object.keys(pkg.build)) assert.ok(allowedBuildKeys.includes(key), "unsupported electron-builder option: " + key);
  assert.equal(pkg.build.publish[0].provider, "generic");
  assert.equal(pkg.build.artifactName, "Primesupa-${os}-${arch}.${ext}");
  assert.equal(pkg.build.publish[0].url, "https://primesupa.onrender.com/api/desktop/updates/");
  assert.ok(pkg.build.mac.target.some(target => target.target === "zip"));
  for (const f of ["main.js", "url-policy.js", "offline.js", "offline.html", "package.json", "update-preload.js", "update-ui.js", "update-window.html", "windows-uia.js"]) {
    assert.doesNotMatch(read(f), /(api[_-]?key|secret|token)\s*[:=]\s*["'][^"']{8,}/i, f);
  }
});

test("updater is opt-in, packaged-only and uses a narrow IPC bridge", () => {
  const main = read("main.js");
  const preload = read("update-preload.js");
  assert.match(main, /if \(!app\.isPackaged\) return/);
  assert.match(main, /autoUpdater\.autoDownload = false/);
  assert.match(main, /autoUpdater\.autoInstallOnAppQuit = false/);
  assert.match(main, /autoUpdater\.crossOriginHeaders = \(\) => \[\]/);
  assert.match(main, /api\/desktop\/updates/);
  assert.match(main, /primesupa_session/);
  assert.match(main, /autoUpdater\.requestHeaders/);
  assert.match(main, /cookies\.on\("changed"/);
  assert.doesNotMatch(main, /api\.github\.com\/repos\/Primesupa\/Primesupaai\/releases/);
  assert.match(main, /autoUpdater\.downloadUpdate\(\)/);
  assert.match(main, /autoUpdater\.quitAndInstall\(false, true\)/);
  assert.match(main, /6 \* 60 \* 60 \* 1000/);
  assert.match(preload, /contextBridge\.exposeInMainWorld/);
  assert.doesNotMatch(preload, /require\(["']electron["']\)\.ipcRenderer/);
  assert.match(main, /isTrustedLocalPage/);
});

test("update window uses safe text rendering and a restrictive content policy", () => {
  const html = read("update-window.html");
  const ui = read("update-ui.js");
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /script-src 'self'/);
  assert.match(ui, /textContent/);
  assert.doesNotMatch(ui, /\.innerHTML\s*=/);
  assert.doesNotMatch(ui, /eval\s*\(/);
});

test("offline page has a strict CSP and no inline script", () => {
  const html = read("offline.html");
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /script-src 'self'/);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i);
  assert.doesNotMatch(html, /\son[a-z]+=/i);
});
test("desktop release workflow uses valid GitHub Actions expressions", () => {
  const workflow = fs.readFileSync(path.join(__dirname, "../.github/workflows/desktop.yml"), "utf8");
  assert.ok(workflow.includes("runs-on: ${{ matrix.os }}"));
  assert.ok(workflow.includes("name: primesupa-desktop-${{ matrix.os }}"));
  assert.ok(workflow.includes("GH_TOKEN: ${{ github.token }}"));
  assert.ok(workflow.includes('--title "Primesupa desktop ${GITHUB_REF_NAME#desktop-v}"'));
  assert.doesNotMatch(workflow, /\\\\?\\$\\{["']\\$["']\\}/);
});

test("browser sign-in is PKCE based and never puts a session in a URL", () => {
  const main = read("main.js");
  assert.match(main, /createHash\("sha256"\)/);
  assert.match(main, /pending\.expiresAt < Date\.now\(\) \|\| link\.state !== pending\.state/);
  assert.match(main, /\/api\/auth\/desktop\/exchange/);
  assert.match(main, /credentials: "include"/);
  assert.match(main, /isStartSignInUrl\(url\)/);
  assert.match(main, /isAppPage\(contents\)/);
  assert.match(main, /PrimesupaBrowserSignIn\/1/);
  assert.match(main, /setAsDefaultProtocolClient\("primesupa"\)/);
  assert.match(main, /app\.on\("open-url"/);
  assert.doesNotMatch(main, /primesupa_session=.*openExternal/);
  const pkg = JSON.parse(read("package.json"));
  assert.deepEqual(pkg.build.protocols[0].schemes, ["primesupa"]);
});

test("first-launch welcome window is local, sandboxed and shown once", () => {
  const main = read("main.js");
  const pkg = JSON.parse(read("package.json"));
  for (const file of ["welcome.html", "welcome.css", "welcome.js", "welcome-preload.js", "welcome-mark.svg"]) {
    assert.ok(pkg.build.files.includes(file), file + " must ship in the installer");
    assert.ok(fs.existsSync(path.join(__dirname, file)), file);
  }
  assert.match(read("welcome.html"), /default-src 'none'/);
  assert.doesNotMatch(read("welcome.html"), /<style|\son[a-z]+=|style=|https?:\/\//i);
  assert.equal(read("welcome-mark.svg"), fs.readFileSync(path.join(__dirname, "..", "frontend", "brand-mark.svg"), "utf8"));
  assert.match(main, /welcome-seen/);
  assert.match(main, /isWelcomeSender/);
  assert.equal(pkg.build.nsis.oneClick, true);
});

test("update window is local, markup-free for notes, and ships its logo", () => {
  const html = read("update-window.html");
  const ui = read("update-ui.js");
  assert.match(html, /default-src 'none'/);
  assert.match(html, /img-src 'self'/);
  assert.doesNotMatch(html, /https?:\/\/|\son[a-z]+=/i);
  assert.doesNotMatch(ui, /innerHTML|outerHTML|insertAdjacentHTML|eval\(|new Function/);
  assert.match(ui, /renderNotes/);
});

test("main window is frameless with window buttons inside the page", () => {
  const main = read("main.js");
  assert.match(main, /titleBarStyle: "hidden"/);
  assert.match(main, /titleBarOverlay/);
  assert.match(main, /PrimesupaFrameless\/1/);
  assert.match(main, /setTitleBarOverlay/);
  assert.match(read("offline.html"), /-webkit-app-region:drag/);
});

test("desktop bridge is minimal and every call is checked against the app origin", () => {
  const main = read("main.js");
  const preload = read("app-preload.js");
  assert.match(preload, /exposeInMainWorld\("primesupaDesktop"/);
  assert.match(preload, /screen:list/);
  assert.match(preload, /screen:capture/);
  for (const channel of ["screen:start", "screen:stop", "screen:status", "screen:snapshot"]) {
    assert.match(preload, new RegExp(channel));
    assert.match(main, new RegExp('ipcMain\\.handle\\("' + channel + '", [^\\n]*isAppSender\\(event\\)'));
  }
  assert.doesNotMatch(preload, /require\("(fs|child_process|node:fs|node:child_process)"\)|shell\.|(?:^|[^\w.])exec(?:File|Sync)?\s*\(/);
  assert.match(preload, /agent:control:execute/);
  assert.match(preload, /agent:workspace:agent-list/);
  assert.match(preload, /agent:workspace:agent-write/);
  assert.match(main, /agentWorkspaceAllowed/);
  assert.match(main, /agent:workspace:agent-write/);
  assert.match(main, /ipcMain\.handle\("agent:control:execute"/);
  // Permission requests are persistent notes beside the capsule (comm hub), answered through the note window's own buttons.
  assert.match(main, /category: "permission"/);
  assert.match(main, /settleConfirmation\(/);
  assert.match(main, /agent:control:decision/);
  assert.match(main, /controlExecutorAvailable: process\.platform === "win32"/);
  assert.match(main, /agentMode = permissions\.controlMode\.ready \? "control" : "guide"/);
  assert.match(main, /agentMode !== "control" \|\| !agentLiveConnected/);
  assert.match(main, /screen\.getCursorScreenPoint\(\)/);
  assert.match(main, /pendingControlConfirmations\.size > 0/);
  assert.match(main, /userActiveUntil = Date\.now\(\) \+ 2500/);
  assert.match(main, /user-is-using-the-computer/);
  assert.match(main, /function isAppSender/);
  assert.match(main, /isAppSender\(event\)/);
  assert.match(main, /frame === event\.sender\.mainFrame/);
  assert.match(main, /preload: path\.join\(__dirname, "app-preload\.js"\)/);
  const pkg = JSON.parse(read("package.json"));
  assert.ok(pkg.build.files.includes("app-preload.js"));
  assert.ok(pkg.build.files.includes("screen-capture.js"));
  assert.ok(pkg.build.extraResources.some(resource => resource.from === "windows-uia.ps1" && resource.to === "windows-uia.ps1"));
});

test("microphone access works on every platform: macOS asks once, checks without a media type stay audio-only, usage text is declared", () => {
  const main = fs.readFileSync(path.join(__dirname, "main.js"), "utf8");
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, "package.json"), "utf8"));
  assert.match(main, /askForMediaAccess\("microphone"\)/);
  assert.match(main, /const mediaTypes = type && type !== "unknown" \? \[type\] : \["audio"\]/);
  assert.match(main, /needsMicrophoneConsent = permission === "media"/);
  assert.match(pkg.build.mac.extendInfo.NSMicrophoneUsageDescription, /microphone/i);
});

test("desktop package includes the Windows UIA helper and authenticated generic update feed",()=>{
 const pkg=JSON.parse(fs.readFileSync(path.join(__dirname,"package.json"),"utf8"));
 assert.ok(pkg.build.files.includes("windows-uia.js"));
 assert.ok(pkg.build.files.includes("local-workspace.js"));
 assert.ok(pkg.build.extraResources.some(item=>item.from==="windows-uia.ps1"&&item.to==="windows-uia.ps1"));
 assert.equal(pkg.build.publish[0].provider,"generic");
 assert.equal(pkg.build.publish[0].url,"https://primesupa.onrender.com/api/desktop/updates/");
});

test("Control Mode binds UI Automation to an exact native window handle resolved from a title, never title alone",()=>{
 const main=read("main.js"),capture=read("screen-capture.js"),uia=read("windows-uia.js"),script=read("windows-uia.ps1");
 assert.match(capture,/nativeWindowHandle = kind === "window" \? Number\(wanted\.split\(":"\)\[1\]\) : null/);
 assert.match(main,/async function resolveAgentWindow\(title\)/);
 assert.match(main,/OWN_WINDOW/);
 assert.match(main,/perceptionService\.inspect\(target\.name, target\.nativeWindowHandle\)/);
 assert.match(main,/perceptionService\.execute\(target\.name,[\s\S]*target\.nativeWindowHandle\)/);
 assert.match(uia,/window-identity-mismatch/);
 assert.match(script,/NativeWindowHandleProperty/);
 assert.match(script,/AndCondition/);
});

test("desktop agent request bridge queues tasks until the hosted app renderer registers its listener",()=>{
 const main=read("main.js"),preload=read("app-preload.js");
 assert.match(main,/agentRendererReady/);
 assert.match(main,/pendingAgentRequest/);
 assert.match(main,/dispatchPendingAgentRequest/);
 assert.match(main,/ipcMain\.on\("agent:ready"/);
 assert.match(preload,/ipcRenderer\.send\("agent:ready"\)/);
});

test("all desktop emergency stop paths terminate a running native UI Automation child",()=>{
 const main=read("main.js"),uia=read("windows-uia.js");
 assert.match(uia,/function stop\(\)/);
 assert.match(uia,/child\.kill\(\)/);
 assert.match(uia,/return Object\.freeze\(\{inspect,execute,validateAction,stop\}\)/);
 assert.match(main,/perceptionService && typeof perceptionService\.stop === "function"/);
 const reset=main.slice(main.indexOf("function resetAgentSession"),main.indexOf("function resetAgentSession")+1500);
 assert.match(reset,/agentOverlay\.clear\(\)/);
 assert.match(reset,/perceptionService\.stop\(\)/);
 assert.match(main,/ipcMain\.on\("agent:stop"[\s\S]{0,200}resetAgentSession/);
});

test("agent bar confirmations, Escape key and overlay stay wired correctly", () => {
  const main = read("main.js");
  // The Allow/Cancel handler runs outside configureAgentBar, so the sender check must live at module scope.
  assert.match(main, /^function isAgentBarSender\(event\)/m);
  assert.doesNotMatch(main, /const isAgentBarSender/);
  // Escape may only be claimed while a session runs; a permanent global Escape breaks every other app.
  assert.doesNotMatch(main, /globalShortcut\.register\("Escape", \(\) =>/);
  assert.match(main, /globalShortcut\.unregister\("Escape"\)/);
  // The bar grows with its content so the confirmation prompt can never be clipped.
  assert.match(main, /ipcMain\.on\("agent:resize"/);
  assert.match(read("agent-bar-preload.js"), /agent:resize/);
  assert.match(read("agent-bar.js"), /agentBar\.resize\(/);
  // Overlay is drawn in real pixels, so labels are readable and circles stay round.
  const renderer = read("agent-overlay-renderer.js");
  assert.match(renderer, /innerWidth/);
  assert.doesNotMatch(read("agent-overlay.html"), /preserveAspectRatio="none"/);
});

test("page security policy lets the live session reach the model service", () => {
  const server = fs.readFileSync(path.join(__dirname, "..", "backend", "src", "main", "java", "studio", "uml", "ChatServer.java"), "utf8");
  const csp = server.match(/connect-src[^"]*/)[0];
  assert.match(csp, /https:\/\/generativelanguage\.googleapis\.com/);
});

test("agent bar stays on screen and uses Ctrl+0", () => {
  const main = read("main.js");
  assert.match(main, /function resizeAgentBar\(/);
  assert.match(main, /getDisplayMatching/);
  assert.doesNotMatch(main, /agentBarWindow\.setSize\(/);
  assert.match(main, /function registerAgentHotkey\(/);
  assert.match(main, /globalShortcut\.register\(wanted, toggleAgent\)/);
  assert.match(read("agent-settings-store.js"), /accelerator: "CommandOrControl\+0"/);
});

test("every release ships readable What's new notes in the updater feed", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.build.releaseInfo.releaseNotesFile, "release-notes.md");
  const notes = fs.readFileSync(path.join(__dirname, "build", "release-notes.md"), "utf8");
  assert.match(notes, /^## .+/m);
  assert.match(notes, /^### New/m);
  assert.match(notes, /^- \*\*.+\*\* — .+/m);
  // The update window renders sections as tagged groups and must keep using text nodes only.
  assert.match(read("update-ui.js"), /className = "tag"/);
  assert.match(read("update-window.html"), /class="planet"/);
});

test("real mouse and keyboard input is gated by the live Control session and ships its fixed helper", () => {
  const main = read("main.js"), preload = read("app-preload.js");
  const pkg = JSON.parse(read("package.json"));
  // The IPC handler wraps handleAgentInput (for the live status), and the gate lives at the top of that function.
  assert.match(main, /ipcMain\.handle\("agent:input"[\s\S]{0,700}await handleAgentInput\(event, input\)/);
  assert.match(main, /async function handleAgentInput\(event, input\) \{[\s\S]{0,400}agentMode !== "control" \|\| !agentLiveConnected/);
  assert.match(main, /agentInputUntil/);
  assert.match(main, /dipToScreenPoint/);
  assert.match(preload, /agent:input/);
  assert.ok(pkg.build.files.includes("windows-input.js"));
  assert.ok(pkg.build.files.includes("app-launcher.js"));
  assert.ok(pkg.build.files.includes("agent-bar-indicator.js"));
  assert.ok(pkg.build.files.includes("indicator-model.js"));
  assert.ok(!pkg.build.files.includes("agent-bar-orb.js"), "the old orb is gone");
  assert.ok(pkg.build.extraResources.some(item => item.from === "windows-input.ps1" && item.to === "windows-input.ps1"));
});

test("desktop files are limited to three folders, never overwrite or delete, and the workspace needs no approval prompt", () => {
  const main = read("main.js");
  assert.match(main, /const FILE_FOLDERS = \{ desktop: "desktop", documents: "documents", downloads: "downloads" \}/);
  assert.match(main, /flag: "wx"/);
  assert.match(main, /BLOCKED_EXTENSIONS/);
  assert.doesNotMatch(main.slice(main.indexOf("async function agentFiles"), main.indexOf("// The screen picture")), /unlink|rm\(|rmdir/);
  assert.match(main, /ipcMain\.handle\("agent:files"[\s\S]{0,300}agentMode !== "control"/);
  const write = main.slice(main.indexOf('"agent:workspace:agent-write"'), main.indexOf('"agent:workspace:agent-write"') + 900);
  assert.doesNotMatch(write, /confirmation/);
});
