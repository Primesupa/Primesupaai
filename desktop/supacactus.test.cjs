"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = file => fs.readFileSync(path.join(__dirname, file), "utf8");
const readRoot = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("Supacactus stays closed until the hotkey or the sidebar button opens it", () => {
  const main = read("main.js");
  const bar = main.slice(main.indexOf("function createAgentBar()"), main.indexOf("function configureAgentBar()"));
  assert.doesNotMatch(bar, /ready-to-show/);
  assert.match(bar, /show: false/);
  assert.match(main, /ipcMain\.on\("agent:open", event => \{ if \(isAppSender\(event\)\) openAgent\(\); \}\)/);
  assert.match(main, /function openAgent\(\)[\s\S]*onboarded[\s\S]*showAgentOnboarding\(\)/);
});

test("the first open shows the welcome tour and one permission screen, and only then the orb", () => {
  const main = read("main.js");
  assert.match(main, /agent-onboarding:allow/);
  assert.match(main, /agent-onboarding:finish[\s\S]*screenRecording\.ready[\s\S]*onboarded: true/);
  assert.match(main, /grantAgentKeys\(wantsMic \? \["microphone"\] : \["screenRecording", "accessibility", "controlMode"\]\)/);
  // every onboarding and settings handler checks which window is asking
  for (const channel of ["agent-onboarding:allow", "agent-settings:set", "agent-settings:access", "agent-settings:get"]) {
    const at = main.indexOf('"' + channel + '"');
    assert.ok(at > 0, channel);
    assert.match(main.slice(at, at + 260), /fromWindow\(/, channel + " must check its sender");
  }
  const html = read("agent-onboarding.html");
  assert.match(html, /Welcome to Supacactus/);
  assert.match(html, /id="allow-computer"/);
  assert.match(html, /id="learn"/);
  assert.match(html, /Content-Security-Policy/);
  assert.doesNotMatch(html, / style="| onclick=/);
  assert.match(read("agent-onboarding.js"), /learnMore/);
  assert.match(main, /shell\.openExternal\(APP_ORIGIN \+ "\/privacy\.html"\)/);
});

test("the bar never asks for permissions itself", () => {
  const main = read("main.js");
  assert.doesNotMatch(main, /"agent:permissions:grant"/);
  assert.doesNotMatch(main, /"agent:permissions:revoke"/);
  assert.match(main, /showAgentOnboarding\(\{ startAtPermissions: true \}\)/);
});

test("settings offer hotkey, model speed, mouse speed and custom instructions", () => {
  const html = read("agent-settings.html");
  for (const id of ["hotkey", "modelSpeed", "mouseSpeed", "edit-instructions", "instructions"]) assert.ok(html.includes('id="' + id + '"'), id);
  assert.doesNotMatch(html, / style="| onclick=/);
  const main = read("main.js");
  assert.match(main, /registerAgentHotkey\(\)/);
  assert.match(main, /hotkeyError/);
  assert.match(main, /speed: prefs\.modelSpeed, instructions: prefs\.customInstructions/);
  assert.match(main, /getSpeed: \(\) => \(agentSettings \? agentSettings\.get\(\)\.mouseSpeed : "default"\)/);
});

test("the sidebar button is desktop-only and sits next to the profile", () => {
  const html = readRoot("frontend/index.html");
  const row = html.slice(html.indexOf('<div class="account-row">'));
  assert.ok(row.indexOf('id="accountMenuButton"') < row.indexOf('id="supacactusButton"'));
  assert.match(html, /id="supacactusButton"[^>]*hidden/);
  const script = readRoot("frontend/supacactus-launcher.js");
  assert.match(script, /desktop\.agent\.open\(\)/);
  assert.match(read("app-preload.js"), /open\(\) \{ ipcRenderer\.send\("agent:open"\); \}/);
});

test("every new window file is packaged", () => {
  const files = JSON.parse(read("package.json")).build.files;
  for (const file of ["agent-onboarding.html", "agent-onboarding.css", "agent-onboarding.js", "agent-onboarding-preload.js", "agent-settings.html", "agent-settings.css", "agent-settings-window.js", "agent-settings-preload.js", "agent-settings-store.js"]) {
    assert.ok(files.includes(file), file + " must be in build.files");
  }
});

test("pointer input uses real absolute SendInput moves so Paint strokes and hover clicks register", () => {
  const ps = read("windows-input.ps1");
  assert.match(ps, /public static void MoveAbs/);
  assert.match(ps, /0x0001u \| 0x8000u \| 0x4000u/);
  assert.doesNotMatch(ps.slice(ps.indexOf("function Glide")), /SetCursorPos/);
  assert.doesNotMatch(ps.slice(ps.indexOf("function Run-Ops")), /mouse_event\(/);
});

test("the orb is sky blue and black, and the game sequence tool is wired end to end", () => {
  const orb = read("agent-bar-orb.js");
  assert.match(orb, /sky blue and black/);
  assert.doesNotMatch(orb, /magenta|236, 72, 200/);
  const ps = read("windows-input.ps1");
  assert.match(ps, /\$kind -eq "seq"/);
  assert.match(ps, /finally \{[\s\S]*ScanKey\(\[uint16\]\$k, \$true\)/);
  assert.match(read("main.js"), /kind === "sequence"/);
  assert.match(read("app-preload.js"), /steps: Array\.isArray\(p\.steps\)/);
  assert.match(readRoot("frontend/live-agent.js"), /name==="play_sequence"/);
  assert.match(read("agent-overlay-renderer.js"), /classList\.add\("idle"\)/);
});

test("background pointer mode: direct-to-window clicks, batching, and a real-pointer retry", () => {
  const ps = read("windows-input.ps1");
  assert.match(ps, /public static bool BgClick/);
  assert.match(ps, /public static bool BgWheel/);
  assert.match(ps, /\$op\.bg -eq \$true/);
  const main = read("main.js");
  assert.match(main, /pointerMode === "background" && input\.realPointer !== true/);
  assert.match(main, /kind === "batch"/);
  assert.match(main, /bg: background/);
  assert.match(read("agent-settings.html"), /id="pointerMode"/);
  assert.match(read("app-preload.js"), /realPointer: p\.realPointer === true/);
  const live = readRoot("frontend/live-agent.js");
  assert.match(live, /name==="run_actions"/);
  assert.match(live, /real_pointer===true/);
});
