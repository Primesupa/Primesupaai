"use strict";

const { contextBridge, ipcRenderer } = require("electron");

// The only things the website can ask the desktop app to do. Every call is checked again in the main process.
contextBridge.exposeInMainWorld("primesupaDesktop", Object.freeze({
  screen: Object.freeze({
    list() { return ipcRenderer.invoke("screen:list"); },
    capture(id) { return ipcRenderer.invoke("screen:capture", String(id)); },
    start(id) { return ipcRenderer.invoke("screen:start", String(id)); },
    stop() { return ipcRenderer.invoke("screen:stop"); },
    status() { return ipcRenderer.invoke("screen:status"); },
    snapshot() { return ipcRenderer.invoke("screen:snapshot"); }
  })
}));
