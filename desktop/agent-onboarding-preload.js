"use strict";
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("onboarding", Object.freeze({
  info: () => ipcRenderer.invoke("agent-onboarding:info"),
  allow: microphone => ipcRenderer.invoke("agent-onboarding:allow", { microphone: Boolean(microphone) }),
  learnMore: () => ipcRenderer.send("agent-onboarding:learn-more"),
  finish: () => ipcRenderer.send("agent-onboarding:finish"),
  close: () => ipcRenderer.send("agent-onboarding:close")
}));
