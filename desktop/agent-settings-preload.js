"use strict";
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("supacactus", Object.freeze({
  get: () => ipcRenderer.invoke("agent-settings:get"),
  set: patch => ipcRenderer.invoke("agent-settings:set", patch && typeof patch === "object" ? patch : {}),
  access: (key, allowed) => ipcRenderer.invoke("agent-settings:access", { key: String(key), allowed: Boolean(allowed) }),
  clearMemory: () => ipcRenderer.invoke("agent-settings:clear-memory"),
  replayTour: () => ipcRenderer.send("agent-settings:tour"),
  privacy: () => ipcRenderer.send("agent-onboarding:learn-more"),
  close: () => ipcRenderer.send("agent-settings:close")
}));
