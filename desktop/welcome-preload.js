"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("primesupaWelcome", Object.freeze({
  start() { ipcRenderer.send("welcome:start"); },
  close() { ipcRenderer.send("welcome:close"); }
}));
