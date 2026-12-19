"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("primesupaUpdater", Object.freeze({
  onState(callback) {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, state) => callback(state);
    ipcRenderer.on("updater:state", listener);
    return () => ipcRenderer.removeListener("updater:state", listener);
  },
  download() { return ipcRenderer.invoke("updater:download"); },
  install() { return ipcRenderer.invoke("updater:install"); },
  openRelease() { return ipcRenderer.invoke("updater:open-release"); },
  close() { ipcRenderer.send("updater:close"); }
}));
