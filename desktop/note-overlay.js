"use strict";
// The single transparent window the note bubble lives in. It is created once, the first time there is something to say, and reused after that.
// It never takes keyboard focus, lets mouse clicks fall through to the app underneath except over its own buttons, is hidden from screen capture
// so the agent never reads its own notes, and follows the capsule (including across monitors and DPI changes).
const { placeNote, NOTE_SIZE } = require("./note-geometry");

function createNoteOverlay({ BrowserWindow, screen, preloadPath, htmlPath, getAnchor, onDismiss = () => {}, onAction = () => {}, initialTheme = "dark" }) {
  let win = null, ready = false, pending = null, theme = initialTheme, last = null, hiding = false, interactive = false, created = 0;

  function ensure() {
    if (win && !win.isDestroyed()) return win;
    created++;
    ready = false; interactive = false;
    win = new BrowserWindow({
      width: NOTE_SIZE.width, height: NOTE_SIZE.height, show: false, frame: false, transparent: true, backgroundColor: "#00000000",
      resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false, focusable: false, skipTaskbar: true,
      hasShadow: false, alwaysOnTop: true, title: "Supacactus note",
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: preloadPath, backgroundThrottling: false }
    });
    const mine = win;
    try { mine.setAlwaysOnTop(true, "screen-saver"); } catch { /* older Electron */ }
    try { mine.setIgnoreMouseEvents(true, { forward: true }); } catch { /* not supported */ }
    // Keep the note out of screenshots: the agent should see the app, not its own bubble.
    try { if (typeof mine.setContentProtection === "function") mine.setContentProtection(true); } catch { /* not supported */ }
    mine.on("closed", () => { if (win === mine) { win = null; ready = false; } });
    mine.loadFile(htmlPath).catch(() => { try { mine.destroy(); } catch { /* gone */ } });
    return mine;
  }
  function geometry() {
    const bar = getAnchor();
    const display = screen.getDisplayMatching(bar);
    let avoid = null;
    try { avoid = screen.getCursorScreenPoint ? screen.getCursorScreenPoint() : null; } catch { /* no pointer position */ }
    return placeNote({ bar, area: display.workArea, avoid });
  }
  function place() {
    if (!win || win.isDestroyed()) return null;
    const g = geometry();
    const now = win.getBounds();
    if (now.x !== g.x || now.y !== g.y || now.width !== g.width || now.height !== g.height) win.setBounds({ x: g.x, y: g.y, width: g.width, height: g.height });
    return g;
  }
  function flush() {
    if (!ready || !win || win.isDestroyed() || !pending) return;
    const note = pending; pending = null;
    const g = place();
    win.webContents.send("note:theme", theme);
    win.webContents.send("note:show", { note, placement: g.placement, tailX: g.tailX });
    if (!win.isVisible()) win.showInactive();
    hiding = false;
  }
  function show(note) {
    last = note; pending = note;
    ensure();
    if (ready) flush();
  }
  function hide() {
    last = null; pending = null;
    if (!win || win.isDestroyed() || !ready || hiding) return;
    hiding = true;
    win.webContents.send("note:hide");
  }
  function setTheme(next) {
    theme = next === "light" ? "light" : "dark";
    if (win && !win.isDestroyed() && ready) win.webContents.send("note:theme", theme);
  }
  // Called when the capsule moves or resizes, or when the displays change.
  function reposition() {
    if (!win || win.isDestroyed() || !win.isVisible()) return;
    const g = place();
    if (g && ready) win.webContents.send("note:place", { placement: g.placement, tailX: g.tailX });
  }
  const own = event => Boolean(win) && !win.isDestroyed() && event.sender === win.webContents;
  function bind(ipcMain) {
    ipcMain.on("note:ready", event => { if (!own(event)) return; ready = true; if (pending) flush(); else win.webContents.send("note:theme", theme); });
    ipcMain.on("note:interactive", (event, on) => {
      if (!own(event)) return;
      interactive = on === true;
      try { win.setIgnoreMouseEvents(!interactive, { forward: true }); } catch { /* window going away */ }
    });
    ipcMain.on("note:dismiss", (event, payload) => { if (own(event) && payload && Number.isInteger(payload.id)) onDismiss(payload.id); });
    ipcMain.on("note:act", (event, payload) => { if (own(event) && payload && Number.isInteger(payload.id) && typeof payload.action === "string") onAction(payload.id, payload.action); });
    ipcMain.on("note:hidden", event => {
      if (!own(event)) return;
      hiding = false;
      if (pending) { flush(); return; }
      try { win.setIgnoreMouseEvents(true, { forward: true }); win.hide(); } catch { /* window going away */ }
    });
  }
  function destroy() { if (win && !win.isDestroyed()) win.destroy(); win = null; ready = false; }
  return { show, hide, setTheme, reposition, bind, destroy, state: () => ({ windows: win && !win.isDestroyed() ? 1 : 0, created, ready, visible: Boolean(win && !win.isDestroyed() && win.isVisible()), interactive, theme }) };
}

module.exports = { createNoteOverlay };
