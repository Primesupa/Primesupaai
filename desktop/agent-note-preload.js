"use strict";
const { contextBridge, ipcRenderer } = require("electron");
// One listener per channel for the life of this window. The page can only dismiss, answer or report; it cannot reach the agent.
contextBridge.exposeInMainWorld("agentNote", Object.freeze({
  onShow: fn => ipcRenderer.on("note:show", (_e, payload) => fn(payload)),
  onPlace: fn => ipcRenderer.on("note:place", (_e, payload) => fn(payload)),
  onTheme: fn => ipcRenderer.on("note:theme", (_e, theme) => fn(String(theme))),
  onHide: fn => ipcRenderer.on("note:hide", () => fn()),
  dismiss: id => ipcRenderer.send("note:dismiss", { id: Number(id) }),
  act: (id, action) => ipcRenderer.send("note:act", { id: Number(id), action: String(action).slice(0, 20) }),
  interactive: on => ipcRenderer.send("note:interactive", Boolean(on)),
  hidden: () => ipcRenderer.send("note:hidden"),
  ready: () => ipcRenderer.send("note:ready")
}));
