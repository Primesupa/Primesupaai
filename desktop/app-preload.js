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
  }),
  agent: Object.freeze({
    onRequest(fn) {
      if (typeof fn !== "function") return () => {};
      const listener = (_event, payload) => fn(payload);
      ipcRenderer.on("desktop-agent:request", listener);
      return () => ipcRenderer.removeListener("desktop-agent:request", listener);
    },
    onStop(fn) {
      if (typeof fn !== "function") return () => {};
      const listener = () => fn();
      ipcRenderer.on("desktop-agent:stop", listener);
      return () => ipcRenderer.removeListener("desktop-agent:stop", listener);
    },
    overlay: Object.freeze({
      show(payload) { return ipcRenderer.invoke("agent:overlay:show", payload); },
      clear() { return ipcRenderer.invoke("agent:overlay:clear"); }
    }),
    perception: Object.freeze({
      status() { return ipcRenderer.invoke("agent:perception:status"); },
      inspect(windowTitle) { return ipcRenderer.invoke("agent:perception:inspect", String(windowTitle || "")); }
    })
  })
}));
