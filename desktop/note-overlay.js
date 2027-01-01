"use strict";
// The single transparent window the note bubble lives in. It is created once, the first time there is something to say, and reused after that.
// It never takes keyboard focus, lets mouse clicks fall through to the app underneath except over its own buttons, is hidden from screen capture
// so the agent never reads its own notes, and follows the capsule (including across monitors and DPI changes).
const { placeNote, placeNoteSmart, around, NOTE_SIZE } = require("./note-geometry");

function createNoteOverlay({ BrowserWindow, screen, preloadPath, htmlPath, getAnchor, getContext = null, onDismiss = () => {}, onAction = () => {}, initialTheme = "dark" }) {
  let win = null, ready = false, pending = null, theme = initialTheme, last = null, hiding = false, interactive = false, created = 0, slot = "", placed = null, placedFor = 0;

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
  // With a context the note is placed on its own: on the display the person is working on, away from the pointer, the control just used and the
  // capsule, and never in the same spot twice in a row. Without one (older callers) it sits beside the capsule as before.
  function smartGeometry(fresh) {
    const ctx = getContext() || {};
    const bar = getAnchor();
    const cursor = ctx.cursor && Number.isFinite(ctx.cursor.x) && Number.isFinite(ctx.cursor.y) ? ctx.cursor : null;
    let display = null;
    try { display = cursor ? screen.getDisplayNearestPoint(cursor) : null; } catch { display = null; }
    if (!display) display = screen.getDisplayMatching(bar);
    // A note that is already on screen stays put while it is being read, unless its display went away.
    if (!fresh && placed && (screen.getAllDisplays ? screen.getAllDisplays() : [display]).some(d => d.id === placed.displayId)) return placed;
    const avoid = [bar];
    if (cursor) avoid.push(around(cursor));
    if (ctx.target) avoid.push(ctx.target);
    const hint = ctx.target ? { x: ctx.target.x + ctx.target.width / 2, y: ctx.target.y + ctx.target.height / 2 } : cursor;
    const g = placeNoteSmart({ area: display.workArea, avoid, hint, previous: slot });
    slot = g.slot;
    placed = { ...g, displayId: display.id };
    return placed;
  }
  function geometry(fresh) {
    if (typeof getContext === "function") return smartGeometry(fresh === true);
    const bar = getAnchor();
    const display = screen.getDisplayMatching(bar);
    let avoid = null;
    try { avoid = screen.getCursorScreenPoint ? screen.getCursorScreenPoint() : null; } catch { /* no pointer position */ }
    return placeNote({ bar, area: display.workArea, avoid });
  }
  function place(fresh) {
    if (!win || win.isDestroyed()) return null;
    const g = geometry(fresh);
    const now = win.getBounds();
    if (now.x !== g.x || now.y !== g.y || now.width !== g.width || now.height !== g.height) win.setBounds({ x: g.x, y: g.y, width: g.width, height: g.height });
    return g;
  }
  function flush() {
    if (!ready || !win || win.isDestroyed() || !pending) return;
    const note = pending; pending = null;
    // A new notification picks a fresh spot; the same note being rewritten stays where it is.
    const fresh = !win.isVisible() || placedFor !== note.id;
    placedFor = note.id;
    const g = place(fresh);
    win.webContents.send("note:theme", theme);
    win.webContents.send("note:show", { note, placement: g.placement, tailX: g.tailX, alignH: g.alignH, alignV: g.alignV });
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
    const g = place(false);
    if (g && ready) win.webContents.send("note:place", { placement: g.placement, tailX: g.tailX, alignH: g.alignH, alignV: g.alignV });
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
  return { show, hide, setTheme, reposition, bind, destroy, state: () => ({ slot, windows: win && !win.isDestroyed() ? 1 : 0, created, ready, visible: Boolean(win && !win.isDestroyed() && win.isVisible()), interactive, theme }) };
}

module.exports = { createNoteOverlay };
