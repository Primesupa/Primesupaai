"use strict";
// Real mouse and keyboard input for the desktop agent (Windows). Model text only ever travels as base64 JSON
// into a fixed script, never into a command line, and every value is validated here first.
const fs = require("node:fs");
const path = require("node:path");

const MODIFIERS = { ctrl: 0x11, control: 0x11, alt: 0x12, shift: 0x10, win: 0x5b, windows: 0x5b, super: 0x5b };
const NAMED_KEYS = {
  shift: 0x10, ctrl: 0x11, win: 0x5b, windows: 0x5b, alt: 0x12,
  enter: 0x0d, return: 0x0d, tab: 0x09, esc: 0x1b, escape: 0x1b, backspace: 0x08, delete: 0x2e, del: 0x2e, space: 0x20,
  up: 0x26, down: 0x28, left: 0x25, right: 0x27, home: 0x24, end: 0x23, pageup: 0x21, pagedown: 0x22,
  playpause: 0xb3, nexttrack: 0xb0, prevtrack: 0xb1, volumeup: 0xaf, volumedown: 0xae, volumemute: 0xad, plus: 0xbb, minus: 0xbd, equals: 0xbb, comma: 0xbc, period: 0xbe, slash: 0xbf
};
for (let n = 1; n <= 12; n++) NAMED_KEYS["f" + n] = 0x6f + n;
const WIN_COMBOS = new Set(["win", "win+d", "win+e", "win+up", "win+down", "win+left", "win+right", "win+tab", "win+shift+left", "win+shift+right"]);
const DIRECTIONS = new Set(["up", "down", "left", "right"]);
const BUTTONS = new Set(["left", "right", "middle"]);

function parseKeys(value) {
  const parts = String(value || "").toLowerCase().split("+").map(part => part.trim()).filter(Boolean);
  if (!parts.length || parts.length > 4) return null;
  const key = parts.pop();
  const mods = [];
  for (const part of parts) {
    if (!(part in MODIFIERS)) return null;
    const code = MODIFIERS[part];
    if (!mods.includes(code)) mods.push(code);
  }
  // The Windows key is limited to window management and Start. Win+R (Run), Win+X and Win+L are not allowed.
  if (mods.includes(0x5b) || key === "win" || key === "windows" || key === "super") {
    const canon = [...parts, key].map(part => (part === "windows" || part === "super" ? "win" : part)).join("+");
    if (!WIN_COMBOS.has(canon)) return null;
  }
  let vk = NAMED_KEYS[key];
  if (vk === undefined && /^[a-z]$/.test(key)) vk = key.toUpperCase().charCodeAt(0);
  if (vk === undefined && /^[0-9]$/.test(key)) vk = key.charCodeAt(0);
  return vk === undefined ? null : { t: "keys", mods, vk };
}

function validate(op) {
  if (!op || typeof op !== "object") return null;
  // Window handles are real Windows HWND values, often in the millions, so they must not go through the small-number limit used for coordinates.
  const handleOf = value => (typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 4294967295 ? value : null);
  const num = value => (typeof value === "number" && Number.isFinite(value) && Math.abs(value) < 100000 ? Math.round(value) : null);
  switch (op.t) {
    case "click": {
      const x = num(op.x), y = num(op.y);
      if (x === null || y === null) return null;
      return { t: "click", x, y, button: BUTTONS.has(op.button) ? op.button : "left", count: op.count === 2 ? 2 : 1, restore: op.restore === true, bg: op.bg === true };
    }
    case "drag": {
      if (!Array.isArray(op.points) || op.points.length < 2 || op.points.length > 600) return null;
      const points = [];
      for (const point of op.points) {
        const x = num(point && point.x), y = num(point && point.y);
        if (x === null || y === null) return null;
        points.push({ x, y });
      }
      return { t: "drag", points, restore: op.restore === true };
    }
    case "scroll": {
      const x = num(op.x), y = num(op.y);
      if (x === null || y === null || !DIRECTIONS.has(op.direction)) return null;
      return { t: "scroll", x, y, direction: op.direction, amount: Math.max(1, Math.min(15, num(op.amount) || 3)), restore: op.restore === true, bg: op.bg === true };
    }
    case "type": {
      if (typeof op.text !== "string" || !op.text || op.text.length > 1000) return null;
      // eslint-disable-next-line no-control-regex
      if (/[\u0000-\u0009\u000b\u000c\u000e-\u001f]/.test(op.text)) return null;
      return { t: "type", text: op.text };
    }
    case "keys": return parseKeys(op.keys);
    case "paste": {
      if (typeof op.text !== "string" || !op.text || op.text.length > 1000) return null;
      if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(op.text)) return null;
      return { t: "paste", text: op.text };
    }
    case "hold": {
      const parsed = parseKeys(op.key);
      const ms = num(op.ms);
      if (!parsed || parsed.mods.length || ms === null) return null;
      return { t: "hold", vk: parsed.vk, ms: Math.max(50, Math.min(5000, ms)) };
    }
    case "seq": {
      if (!Array.isArray(op.steps) || !op.steps.length || op.steps.length > 24) return null;
      const steps = [];
      let total = 0;
      for (const step of op.steps) {
        if (!step || typeof step !== "object") return null;
        const keys = Array.isArray(step.keys) ? step.keys : [];
        if (keys.length > 4) return null;
        const vks = [];
        for (const key of keys) {
          const parsed = parseKeys(key);
          if (!parsed || parsed.mods.length) return null;
          if (!vks.includes(parsed.vk)) vks.push(parsed.vk);
        }
        const ms = num(step.ms);
        if (ms === null) return null;
        const duration = Math.max(30, Math.min(3000, ms));
        total += duration;
        const clamp = value => Math.max(-3000, Math.min(3000, num(value) || 0));
        steps.push({ vks, ms: duration, dx: clamp(step.dx), dy: clamp(step.dy), btn: BUTTONS.has(step.button) ? step.button : "" });
      }
      return total <= 12000 ? { t: "seq", steps } : null;
    }
    case "close": case "focus": {
      const handle = handleOf(op.handle);
      return handle !== null ? { t: op.t, handle } : null;
    }
    case "winstate": {
      const handle = handleOf(op.handle);
      if (handle === null || !["maximize", "minimize", "restore"].includes(op.state)) return null;
      return { t: "winstate", handle, state: op.state };
    }
    case "release": return { t: "release" };
    case "wait": return { t: "wait", ms: Math.max(0, Math.min(2000, num(op.ms) || 0)) };
    default: return null;
  }
}

function createInputService({ platform, helperPath, execFile, spawn, existsSync = fs.existsSync, systemRoot = process.env.SystemRoot || "", getSpeed = () => "default" }) {
  const children = new Set();
  let worker = null, nextId = 1, buffer = "", workerBroken = false;
  const pending = new Map();
  const executable = () => (systemRoot ? path.join(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe") : "powershell.exe");
  const baseArgs = ["-STA", "-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File"];

  function failAll(error) {
    for (const [, entry] of pending) { clearTimeout(entry.timer); entry.resolve({ ok: false, error }); }
    pending.clear();
  }
  function startWorker() {
    if (worker && !worker.child.killed) return worker;
    const child = spawn(executable(), [...baseArgs, helperPath, "-Server"], { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
    const state = { child, ready: false };
    worker = state;
    buffer = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", chunk => {
      buffer += chunk;
      let index;
      while ((index = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, index).replace(/^\uFEFF/, "").trim();
        buffer = buffer.slice(index + 1);
        if (!line) continue;
        let data = null;
        try { data = JSON.parse(line); } catch { continue; }
        if (data.ready) { state.ready = true; continue; }
        if (data.fatal) { workerBroken = true; failAll("worker-failed"); continue; }
        const entry = pending.get(data.id);
        if (!entry) continue;
        pending.delete(data.id);
        clearTimeout(entry.timer);
        const result = data.result;
        entry.resolve(result && result.ok === true ? { ok: true } : { ok: false, error: result && typeof result.error === "string" ? result.error.slice(0, 40) : "input-failed" });
      }
    });
    const gone = () => { if (worker === state) worker = null; if (!state.ready) workerBroken = true; failAll("worker-failed"); };
    child.on("exit", gone);
    child.on("error", gone);
    return state;
  }
  function stop() {
    for (const child of children) { try { child.kill(); } catch { /* already gone */ } }
    children.clear();
    if (worker) { try { worker.child.kill(); } catch { /* already gone */ } worker = null; }
    failAll("cancelled");
    return { ok: true };
  }
  function prepare(rawOps) {
    const ops = [];
    for (const raw of Array.isArray(rawOps) ? rawOps : []) {
      // Short text is typed key by key; longer text is pasted, which cannot drop letters.
      const source = raw && raw.t === "type" && typeof raw.text === "string" && (raw.text.length > 6 || /\n/.test(raw.text)) ? { ...raw, t: "paste" } : raw;
      const checked = validate(source);
      if (!checked) return null;
      if ((checked.t === "click" || checked.t === "drag" || checked.t === "scroll") && !checked.bg) {
        let speed = "default";
        try { speed = String(getSpeed()); } catch { /* keep the default */ }
        checked.speed = ["slow", "default", "fast"].includes(speed) ? speed : "default";
      }
      ops.push(checked);
    }
    return ops.length && ops.length <= 16 ? ops : null;
  }
  // Rough time the helper needs for these ops, so a long action is never mistaken for a hung helper.
  function estimate(ops) {
    let ms = 0;
    for (const op of ops) {
      if (op.t === "seq") ms += op.steps.reduce((total, step) => total + step.ms, 0);
      else if (op.t === "hold" || op.t === "wait") ms += op.ms;
      else if (op.t === "drag") ms += Math.min(op.points.length, 80) * 60 + Math.max(0, op.points.length - 80) * 25 + 400;
      else if (op.t === "type") ms += op.text.length * 40 + 300;
      else if (op.t === "scroll") ms += op.amount * 40 + 600;
      else ms += 700;
    }
    return ms;
  }
  // Starts the helper ahead of the first action, so compiling it happens while the person is still speaking.
  function warm() {
    if (platform !== "win32" || typeof spawn !== "function" || workerBroken || !helperPath || !existsSync(helperPath)) return;
    try { startWorker(); } catch { workerBroken = true; }
  }
  async function run(rawOps) {
    if (platform !== "win32") return { ok: false, error: "unsupported-platform" };
    if (!helperPath || !existsSync(helperPath)) return { ok: false, error: "native-helper-unavailable" };
    const ops = prepare(rawOps);
    if (!ops) return { ok: false, error: "invalid-input" };
    const encoded = Buffer.from(JSON.stringify(ops), "utf8").toString("base64");
    if (typeof spawn === "function" && !workerBroken) {
      const viaWorker = await new Promise(resolve => {
        let state;
        try { state = startWorker(); } catch { workerBroken = true; return resolve({ ok: false, error: "worker-failed" }); }
        const id = nextId++;
        // The first request also waits for the helper to compile; if it never answers, fall back to one process per action.
        const limit = (state.ready ? 6000 : 12000) + estimate(ops);
        const timer = setTimeout(() => { pending.delete(id); workerBroken = true; try { state.child.kill(); } catch { /* ignore */ } worker = null; resolve({ ok: false, error: "worker-failed" }); }, limit);
        pending.set(id, { resolve, timer });
        try { state.child.stdin.write(JSON.stringify({ id, ops: encoded }) + "\n"); } catch { pending.delete(id); clearTimeout(timer); workerBroken = true; resolve({ ok: false, error: "worker-failed" }); }
      });
      if (viaWorker.error !== "worker-failed") return { ...viaWorker, via: "worker" };
    }
    const args = [...baseArgs, helperPath, "-OpsJsonBase64", encoded];
    return new Promise(resolve => {
      let child = null, settled = false;
      const done = (error, stdout) => {
        if (settled) return;
        settled = true;
        if (child) children.delete(child);
        if (error) return resolve({ ok: false, error: error.killed ? "timeout" : "input-failed" });
        try {
          const data = JSON.parse(String(stdout).replace(/^\uFEFF/, "").trim());
          resolve(data && data.ok === true ? { ok: true } : { ok: false, error: data && typeof data.error === "string" ? data.error.slice(0, 40) : "input-failed" });
        } catch { resolve({ ok: false, error: "input-failed" }); }
      };
      try {
        child = execFile(executable(), args, { windowsHide: true, timeout: 12000 + estimate(ops), maxBuffer: 16 * 1024, encoding: "utf8" }, done);
        if (child && !settled) children.add(child);
      } catch (error) { done(error, ""); }
    });
  }
  // Cancels whatever is running, then lets go of every mouse button and modifier key. Killing the helper mid-stroke would otherwise leave a button held down.
  async function cancel() {
    stop();
    try { return await run([{ t: "release" }]); } catch { return { ok: false, error: "release-failed" }; }
  }
  return Object.freeze({ run, stop, warm, cancel });
}

// Evenly spaced outline of a shape on the 0..1000 screen grid, so a drag draws the real shape.
function shapePoints(shape, cx, cy, w, h) {
  const clamp = value => Math.max(0, Math.min(1000, value));
  const rx = Math.max(10, Math.min(500, Number(w) || 120)) / 2, ry = Math.max(10, Math.min(500, Number(h) || Number(w) || 120)) / 2;
  const x0 = Number.isFinite(Number(cx)) ? Number(cx) : 500, y0 = Number.isFinite(Number(cy)) ? Number(cy) : 500;
  const out = [];
  const poly = (corners, closed = true) => {
    const list = closed ? [...corners, corners[0]] : corners;
    for (let i = 0; i < list.length - 1; i++) {
      for (let step = 0; step < 8; step++) out.push({ x: list[i].x + (list[i + 1].x - list[i].x) * step / 8, y: list[i].y + (list[i + 1].y - list[i].y) * step / 8 });
    }
    out.push(list[list.length - 1]);
  };
  switch (shape) {
    case "circle": case "ellipse": case "oval":
      for (let i = 0; i <= 72; i++) { const a = -Math.PI / 2 + (i / 72) * Math.PI * 2; out.push({ x: x0 + Math.cos(a) * rx, y: y0 + Math.sin(a) * ry }); }
      break;
    case "square": case "rectangle":
      poly([{ x: x0 - rx, y: y0 - ry }, { x: x0 + rx, y: y0 - ry }, { x: x0 + rx, y: y0 + ry }, { x: x0 - rx, y: y0 + ry }]);
      break;
    case "triangle": poly([{ x: x0, y: y0 - ry }, { x: x0 + rx, y: y0 + ry }, { x: x0 - rx, y: y0 + ry }]); break;
    case "diamond": poly([{ x: x0, y: y0 - ry }, { x: x0 + rx, y: y0 }, { x: x0, y: y0 + ry }, { x: x0 - rx, y: y0 }]); break;
    case "star": {
      const corners = [];
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 === 0 ? 1 : 0.42; corners.push({ x: x0 + Math.cos(a) * rx * r, y: y0 + Math.sin(a) * ry * r }); }
      poly(corners);
      break;
    }
    case "heart":
      for (let i = 0; i <= 80; i++) { const t = (i / 80) * Math.PI * 2; out.push({ x: x0 + (16 * Math.sin(t) ** 3) / 16 * rx, y: y0 - ((13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16) * ry }); }
      break;
    case "line": poly([{ x: x0 - rx, y: y0 }, { x: x0 + rx, y: y0 }], false); break;
    default: return null;
  }
  return out.map(point => ({ x: Math.round(clamp(point.x)), y: Math.round(clamp(point.y)) })).slice(0, 80);
}

// Fill in extra points on long straight segments so a hand-drawn path stays smooth.
function densify(points) {
  const out = [];
  for (let i = 0; i < points.length; i++) {
    out.push(points[i]);
    const next = points[i + 1];
    if (!next) break;
    const distance = Math.hypot(next.x - points[i].x, next.y - points[i].y);
    const extra = Math.min(6, Math.floor(distance / 40));
    for (let step = 1; step <= extra; step++) out.push({ x: points[i].x + (next.x - points[i].x) * step / (extra + 1), y: points[i].y + (next.y - points[i].y) * step / (extra + 1) });
  }
  return out.slice(0, 80);
}

module.exports = { createInputService, validate, parseKeys, shapePoints, densify };
