"use strict";
// Supacactus preferences: a small JSON file in the app's own data folder. Every value is checked against a fixed list or a length cap
// before it is stored, so a renderer can never save anything unexpected.
const fs = require("node:fs");
const path = require("node:path");

const HOTKEYS = Object.freeze([
  { id: "ctrl-0", label: "Ctrl + 0", accelerator: "CommandOrControl+0" },
  { id: "ctrl-shift-space", label: "Ctrl + Shift + Space", accelerator: "CommandOrControl+Shift+Space" },
  { id: "ctrl-alt-space", label: "Ctrl + Alt + Space", accelerator: "CommandOrControl+Alt+Space" },
  { id: "ctrl-shift-a", label: "Ctrl + Shift + A", accelerator: "CommandOrControl+Shift+A" },
  { id: "ctrl-shift-s", label: "Ctrl + Shift + S", accelerator: "CommandOrControl+Shift+S" }
]);
const MODEL_SPEEDS = Object.freeze(["fastest", "balanced", "thorough"]);
const MOUSE_SPEEDS = Object.freeze(["slow", "default", "fast"]);
const MAX_INSTRUCTIONS = 600;
const POINTER_MODES = Object.freeze(["background", "shared"]);
const DEFAULTS = Object.freeze({ onboarded: false, hotkey: "ctrl-0", modelSpeed: "fastest", mouseSpeed: "default", pointerMode: "shared", memory: true, customInstructions: "", version: 4 });

function clean(input) {
  const out = {};
  if (!input || typeof input !== "object") return out;
  if (Number.isInteger(input.version)) out.version = input.version;
  if (typeof input.memory === "boolean") out.memory = input.memory;
  if (typeof input.onboarded === "boolean") out.onboarded = input.onboarded;
  if (HOTKEYS.some(item => item.id === input.hotkey)) out.hotkey = input.hotkey;
  if (MODEL_SPEEDS.includes(input.modelSpeed)) out.modelSpeed = input.modelSpeed;
  if (MOUSE_SPEEDS.includes(input.mouseSpeed)) out.mouseSpeed = input.mouseSpeed;
  if (POINTER_MODES.includes(input.pointerMode)) out.pointerMode = input.pointerMode;
  if (typeof input.customInstructions === "string") {
    // eslint-disable-next-line no-control-regex
    out.customInstructions = input.customInstructions.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " ").slice(0, MAX_INSTRUCTIONS);
  }
  return out;
}

function createAgentSettings({ filePath }) {
  let values = { ...DEFAULTS };
  try {
    const saved = clean(JSON.parse(fs.readFileSync(filePath, "utf8")));
    // Version 3 made Fastest the default again (lower delay): an older file only holds an old default, so it is not carried over.
    if (saved.version !== 3 && saved.version !== 4) delete saved.modelSpeed;
    // Version 4: background clicks were ignored by modern apps such as Paint, so older files go back to the reliable real pointer.
    if (saved.version !== 4) delete saved.pointerMode;
    values = { ...DEFAULTS, ...saved, version: 4 };
  } catch { /* first run: defaults */ }
  function persist() {
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
      const temporary = filePath + ".tmp";
      fs.writeFileSync(temporary, JSON.stringify(values), { encoding: "utf8", mode: 0o600 });
      fs.renameSync(temporary, filePath);
    } catch { /* the setting still applies for this run */ }
  }
  return Object.freeze({
    get: () => ({ ...values }),
    set(patch) { values = { ...values, ...clean(patch) }; persist(); return { ...values }; },
    accelerator() { return (HOTKEYS.find(item => item.id === values.hotkey) || HOTKEYS[0]).accelerator; },
    hotkeyLabel() { return (HOTKEYS.find(item => item.id === values.hotkey) || HOTKEYS[0]).label; },
    options: () => ({ hotkeys: HOTKEYS.map(({ id, label }) => ({ id, label })), modelSpeeds: [...MODEL_SPEEDS], mouseSpeeds: [...MOUSE_SPEEDS], pointerModes: [...POINTER_MODES], maxInstructions: MAX_INSTRUCTIONS })
  });
}

module.exports = { createAgentSettings, HOTKEYS, MODEL_SPEEDS, MOUSE_SPEEDS, MAX_INSTRUCTIONS };
