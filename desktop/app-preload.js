"use strict";

const { contextBridge, ipcRenderer } = require("electron");

// The only things the website can ask the desktop app to do. Every call is checked again in the main process.
contextBridge.exposeInMainWorld("primesupaDesktop", Object.freeze({
  workspace: Object.freeze({
    list() { return ipcRenderer.invoke("agent:workspace:agent-list"); },
    read(relativePath) { return ipcRenderer.invoke("agent:workspace:agent-read", String(relativePath)); },
    search(query) { return ipcRenderer.invoke("agent:workspace:agent-search", String(query)); },
    write(relativePath, content) { return ipcRenderer.invoke("agent:workspace:agent-write", String(relativePath), String(content)); }
  }),
  screen: Object.freeze({
    list() { return ipcRenderer.invoke("screen:list"); },
    capture(id) { return ipcRenderer.invoke("screen:capture", String(id)); },
    start(id) { return ipcRenderer.invoke("screen:start", String(id)); },
    stop() { return ipcRenderer.invoke("screen:stop"); },
    status() { return ipcRenderer.invoke("screen:status"); },
    snapshot() { return ipcRenderer.invoke("screen:snapshot"); },
    snapshotLive() { return ipcRenderer.invoke("screen:snapshot-live"); }
  }),
  agent: Object.freeze({
    onRequest(fn) {
      if (typeof fn !== "function") return () => {};
      const listener = (_event, payload) => fn(payload);
      ipcRenderer.on("desktop-agent:request", listener);
      ipcRenderer.send("agent:ready");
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
    }),
    publishLiveMessage(message) { ipcRenderer.send("agent:live:message", String(message || "").slice(0, 3000)); },
    setLiveState(connected) { ipcRenderer.send("agent:live:state", Boolean(connected)); },
    setRequestState(active, message) { ipcRenderer.send("agent:request-state", { active: Boolean(active), message: String(message || "").slice(0, 120) }); },
    onLiveText(fn) {
      if (typeof fn !== "function") return () => {};
      const listener = (_event, payload) => fn(payload);
      ipcRenderer.on("desktop-agent:live-text", listener);
      return () => ipcRenderer.removeListener("desktop-agent:live-text", listener);
    },
    permissions: Object.freeze({
      status() { return ipcRenderer.invoke("agent:permissions:status"); }
    }),
    control: Object.freeze({
      execute(action) { return ipcRenderer.invoke("agent:control:execute", action); }
    }),
    windows: Object.freeze({ list() { return ipcRenderer.invoke("agent:windows:list"); } }),
    launch(name) { return ipcRenderer.invoke("agent:launch", String(name || "").slice(0, 60)); },
    openWebsite(url) { return ipcRenderer.invoke("agent:open-website", String(url || "").slice(0, 500)); },
    setMicState(available, enabled) { ipcRenderer.send("agent:mic-state", { available: Boolean(available), enabled: Boolean(enabled) }); },
    onMicToggle(fn) {
      if (typeof fn !== "function") return () => {};
      const listener = () => fn();
      ipcRenderer.on("desktop-agent:mic-toggle", listener);
      return () => ipcRenderer.removeListener("desktop-agent:mic-toggle", listener);
    },
    onMicDisable(fn) {
      if (typeof fn !== "function") return () => {};
      const listener = () => fn();
      ipcRenderer.on("desktop-agent:mic-disable", listener);
      return () => ipcRenderer.removeListener("desktop-agent:mic-disable", listener);
    }
  })
}));
