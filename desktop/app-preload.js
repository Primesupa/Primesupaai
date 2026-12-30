"use strict";

const { contextBridge, ipcRenderer } = require("electron");
let issuedAt = 0;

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
    // Structured, user-facing notes only. The model's own words are never shown or spoken.
    notify(payload) { return ipcRenderer.invoke("agent:notify", payload && typeof payload === "object" ? { kind: String(payload.kind || "").slice(0, 20), text: String(payload.text || "").slice(0, 220), critical: payload.critical === true } : {}); },
    publishNotice(payload) { ipcRenderer.send("agent:notice", payload && typeof payload === "object" ? { text: String(payload.text || "").slice(0, 220), category: String(payload.category || "error").slice(0, 20), key: String(payload.key || "").slice(0, 60) } : {}); },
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
    open() { ipcRenderer.send("agent:open"); },
    launch(name, opts) { return ipcRenderer.invoke("agent:launch", String(name || "").slice(0, 60), { newWindow: Boolean(opts && opts.newWindow === true) }); },
    input(payload) {
      const p = payload && typeof payload === "object" ? payload : {};
      const num = value => (typeof value === "number" && Number.isFinite(value) ? value : undefined);
      const clean = {
        kind: String(p.kind || "").slice(0, 12), x: num(p.x), y: num(p.y), button: String(p.button || "left").slice(0, 8), double: p.double === true,
        direction: String(p.direction || "").slice(0, 6), amount: num(p.amount), text: typeof p.text === "string" ? p.text.slice(0, 8000) : undefined,
        keys: String(p.keys || "").slice(0, 40), window: String(p.window || "").slice(0, 120),
        shape: String(p.shape || "").slice(0, 16), width: num(p.width), height: num(p.height), submit: p.submit === true,
        realPointer: p.realPointer === true, state: String(p.state || "").slice(0, 10),
        actions: Array.isArray(p.actions) ? p.actions.slice(0, 12).map(step => ({
          action: String((step && step.action) || "").slice(0, 14), x: num(step && step.x), y: num(step && step.y),
          direction: String((step && step.direction) || "").slice(0, 6), amount: num(step && step.amount),
          text: String((step && step.text) || "").slice(0, 1000), shortcut: String((step && step.shortcut) || "").slice(0, 30), ms: num(step && step.ms)
        })) : undefined,
        steps: Array.isArray(p.steps) ? p.steps.slice(0, 24).map(step => ({
          keys: Array.isArray(step && step.keys) ? step.keys.slice(0, 4).map(key => String(key).slice(0, 12)) : [],
          ms: num(step && step.ms), dx: num(step && step.dx), dy: num(step && step.dy), button: String((step && step.button) || "").slice(0, 8)
        })) : undefined,
        points: Array.isArray(p.points) ? p.points.slice(0, 80).map(point => ({ x: num(point && point.x), y: num(point && point.y) })) : undefined,
        vw: num(p.vw), vh: num(p.vh), center: p.center === true,
        paths: Array.isArray(p.paths) ? p.paths.slice(0, 48).map(item => String(item || "").slice(0, 4000)) : undefined,
        box: p.box && typeof p.box === "object" ? { x: num(p.box.x), y: num(p.box.y), width: num(p.box.width), height: num(p.box.height) } : undefined
      };
      clean.issuedAt = issuedAt;
      return ipcRenderer.invoke("agent:input", clean);
    },
    // The agent window says when the model asked for the tool now running, so a stop or new instruction can discard older requests.
    stamp(value) { issuedAt = Number.isFinite(Number(value)) ? Number(value) : 0; },
    task(payload) {
      const p = payload && typeof payload === "object" ? payload : {};
      return ipcRenderer.invoke("agent:task", { state: String(p.state || "").slice(0, 12), objective: String(p.objective || "").slice(0, 300), note: String(p.note || "").slice(0, 200), plan: Array.isArray(p.plan) ? p.plan.slice(0, 8).map(item => String(item || "").slice(0, 90)) : undefined, completed: Number.isFinite(Number(p.completed)) ? Number(p.completed) : undefined });
    },
    checkReady() { return ipcRenderer.invoke("agent:ready"); },
    waitChange(payload) {
      const p = payload && typeof payload === "object" ? payload : {};
      const n = value => (Number.isFinite(Number(value)) ? Number(value) : undefined);
      const r = p.region && typeof p.region === "object" ? { x: n(p.region.x), y: n(p.region.y), width: n(p.region.width), height: n(p.region.height) } : undefined;
      return ipcRenderer.invoke("agent:wait-change", { seconds: n(p.seconds), reason: String(p.reason || "").slice(0, 80), sensitivity: p.sensitivity === "high" ? "high" : "normal", region: r });
    },
    telemetry: {
      report(event) {
        const e = event && typeof event === "object" ? event : {};
        const n = value => (Number.isFinite(Number(value)) ? Number(value) : 0);
        const type = ["frame", "gap", "stale", "model-request", "model-response"].includes(e.type) ? e.type : "";
        if (type) ipcRenderer.send("agent:telemetry:report", { type, seq: n(e.seq), capturedAt: n(e.capturedAt), captureMs: n(e.captureMs), ms: n(e.ms), delivered: e.delivered !== false, kind: String(e.kind || "").slice(0, 16) });
      },
      snapshot() { return ipcRenderer.invoke("agent:telemetry:snapshot"); }
    },
    learned: {
      load() { return ipcRenderer.invoke("agent:learned:load"); },
      save(key, text) { return ipcRenderer.invoke("agent:learned:save", String(key || "").slice(0, 60), String(text || "").slice(0, 1500)); }
    },
    files(payload) {
      const p = payload && typeof payload === "object" ? payload : {};
      return ipcRenderer.invoke("agent:files", {
        action: String(p.action || "").slice(0, 10), folder: String(p.folder || "desktop").slice(0, 10), name: String(p.name || "").slice(0, 120),
        newName: String(p.newName || "").slice(0, 120), content: typeof p.content === "string" ? p.content.slice(0, 262144) : undefined, open: p.open === true
      });
    },
    openWebsite(url) { return ipcRenderer.invoke("agent:open-website", String(url || "").slice(0, 500)); },
    setVoiceLevel(level) { ipcRenderer.send("agent:voice-level", Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0); },
    setMusic(playing) { ipcRenderer.send("agent:music", playing === true); },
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
