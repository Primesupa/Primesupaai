"use strict";
// Real mouse and keyboard input for the desktop agent (Windows). Model text only ever travels as base64 JSON
// into a fixed script, never into a command line, and every value is validated here first.
const fs = require("node:fs");
const path = require("node:path");

const MODIFIERS = { ctrl: 0x11, control: 0x11, alt: 0x12, shift: 0x10 };
const NAMED_KEYS = {
  enter: 0x0d, return: 0x0d, tab: 0x09, esc: 0x1b, escape: 0x1b, backspace: 0x08, delete: 0x2e, del: 0x2e, space: 0x20,
  up: 0x26, down: 0x28, left: 0x25, right: 0x27, home: 0x24, end: 0x23, pageup: 0x21, pagedown: 0x22,
  plus: 0xbb, minus: 0xbd, equals: 0xbb, f4: 0x73
};
for (let n = 1; n <= 12; n++) NAMED_KEYS["f" + n] = 0x6f + n;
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
  let vk = NAMED_KEYS[key];
  if (vk === undefined && /^[a-z]$/.test(key)) vk = key.toUpperCase().charCodeAt(0);
  if (vk === undefined && /^[0-9]$/.test(key)) vk = key.charCodeAt(0);
  return vk === undefined ? null : { t: "keys", mods, vk };
}

function validate(op) {
  if (!op || typeof op !== "object") return null;
  const num = value => (typeof value === "number" && Number.isFinite(value) && Math.abs(value) < 100000 ? Math.round(value) : null);
  switch (op.t) {
    case "click": {
      const x = num(op.x), y = num(op.y);
      if (x === null || y === null) return null;
      return { t: "click", x, y, button: BUTTONS.has(op.button) ? op.button : "left", count: op.count === 2 ? 2 : 1 };
    }
    case "drag": {
      if (!Array.isArray(op.points) || op.points.length < 2 || op.points.length > 80) return null;
      const points = [];
      for (const point of op.points) {
        const x = num(point && point.x), y = num(point && point.y);
        if (x === null || y === null) return null;
        points.push({ x, y });
      }
      return { t: "drag", points };
    }
    case "scroll": {
      const x = num(op.x), y = num(op.y);
      if (x === null || y === null || !DIRECTIONS.has(op.direction)) return null;
      return { t: "scroll", x, y, direction: op.direction, amount: Math.max(1, Math.min(15, num(op.amount) || 3)) };
    }
    case "type": {
      if (typeof op.text !== "string" || !op.text || op.text.length > 1000) return null;
      // eslint-disable-next-line no-control-regex
      if (/[\u0000-\u0009\u000b\u000c\u000e-\u001f]/.test(op.text)) return null;
      return { t: "type", text: op.text };
    }
    case "keys": return parseKeys(op.keys);
    case "close": case "focus": {
      const handle = num(op.handle);
      return handle !== null && handle > 0 && handle <= 2147483647 ? { t: op.t, handle } : null;
    }
    case "wait": return { t: "wait", ms: Math.max(0, Math.min(2000, num(op.ms) || 0)) };
    default: return null;
  }
}

function createInputService({ platform, helperPath, execFile, existsSync = fs.existsSync, systemRoot = process.env.SystemRoot || "" }) {
  const children = new Set();
  function stop() {
    for (const child of children) { try { child.kill(); } catch { /* already gone */ } }
    children.clear();
    return { ok: true };
  }
  async function run(rawOps) {
    if (platform !== "win32") return { ok: false, error: "unsupported-platform" };
    if (!helperPath || !existsSync(helperPath)) return { ok: false, error: "native-helper-unavailable" };
    const ops = [];
    for (const raw of Array.isArray(rawOps) ? rawOps : []) {
      const checked = validate(raw);
      if (!checked) return { ok: false, error: "invalid-input" };
      ops.push(checked);
    }
    if (!ops.length || ops.length > 8) return { ok: false, error: "invalid-input" };
    const executable = systemRoot ? path.join(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe") : "powershell.exe";
    const encoded = Buffer.from(JSON.stringify(ops), "utf8").toString("base64");
    const args = ["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", helperPath, "-OpsJsonBase64", encoded];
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
        child = execFile(executable, args, { windowsHide: true, timeout: 20000, maxBuffer: 16 * 1024, encoding: "utf8" }, done);
        if (child && !settled) children.add(child);
      } catch (error) { done(error, ""); }
    });
  }
  return Object.freeze({ run, stop });
}

module.exports = { createInputService, validate, parseKeys };
