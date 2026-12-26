"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createAgentSettings, MAX_INSTRUCTIONS } = require("./agent-settings-store");

const temp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "supacactus-")), "agent-settings.json");

test("a first run uses safe defaults and is not onboarded", () => {
  const settings = createAgentSettings({ filePath: temp() });
  assert.deepEqual(settings.get(), { onboarded: false, hotkey: "ctrl-0", modelSpeed: "fastest", mouseSpeed: "default", pointerMode: "shared", memory: true, customInstructions: "", version: 4 });
  assert.equal(settings.accelerator(), "CommandOrControl+0");
});

test("only listed values are stored and they survive a restart", () => {
  const file = temp();
  const settings = createAgentSettings({ filePath: file });
  settings.set({ onboarded: true, hotkey: "ctrl-shift-space", modelSpeed: "thorough", mouseSpeed: "fast", pointerMode: "background", memory: true, customInstructions: "Keep it short.", version: 4 });
  settings.set({ hotkey: "Alt+F4", modelSpeed: "turbo", mouseSpeed: 9, pointerMode: "teleport", onboarded: "yes", extra: "x" });
  const again = createAgentSettings({ filePath: file }).get();
  assert.deepEqual(again, { onboarded: true, hotkey: "ctrl-shift-space", modelSpeed: "thorough", mouseSpeed: "fast", pointerMode: "background", memory: true, customInstructions: "Keep it short.", version: 4 });
  assert.equal(createAgentSettings({ filePath: file }).accelerator(), "CommandOrControl+Shift+Space");
  assert.equal(again.extra, undefined);
});

test("custom instructions are capped and stripped of control characters", () => {
  const settings = createAgentSettings({ filePath: temp() });
  const saved = settings.set({ customInstructions: "a\u0007b" + "x".repeat(2000) });
  assert.equal(saved.customInstructions.length, MAX_INSTRUCTIONS);
  assert.ok(!saved.customInstructions.includes("\u0007"));
});

test("a damaged settings file falls back to defaults", () => {
  const file = temp();
  fs.writeFileSync(file, "{not json");
  assert.equal(createAgentSettings({ filePath: file }).get().hotkey, "ctrl-0");
});

test("an older settings file keeps its other choices but moves to the new Fastest default", () => {
  const file = temp();
  fs.writeFileSync(file, JSON.stringify({ onboarded: true, hotkey: "ctrl-alt-space", modelSpeed: "fastest", mouseSpeed: "slow", customInstructions: "Hi" }));
  const loaded = createAgentSettings({ filePath: file }).get();
  assert.equal(loaded.modelSpeed, "fastest");
  assert.equal(loaded.hotkey, "ctrl-alt-space");
  assert.equal(loaded.mouseSpeed, "slow");
  assert.equal(loaded.onboarded, true);
});

test("an older settings file goes back to the real pointer, because background clicks were ignored by modern apps", () => {
  const file = temp();
  fs.writeFileSync(file, JSON.stringify({ onboarded: true, pointerMode: "background", version: 3 }));
  assert.equal(createAgentSettings({ filePath: file }).get().pointerMode, "shared");
});
