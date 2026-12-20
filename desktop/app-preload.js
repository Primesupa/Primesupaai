"use strict";

const { contextBridge, ipcRenderer } = require("electron");

// The only things the website can ask the desktop app to do. Every call is checked again in the main process.
contextBridge.exposeInMainWorld("primesupaDesktop", Object.freeze({
  screen: Object.freeze({
    list() { return ipcRenderer.invoke("screen:list"); },
    capture(id) { return ipcRenderer.invoke("screen:capture", String(id)); }
  })
}));
