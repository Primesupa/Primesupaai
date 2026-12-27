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

test("background clicks skip modern apps that would silently ignore them", () => {
  const ps = read("windows-input.ps1");
  assert.match(ps, /static bool Modern\(IntPtr h\)/);
  assert.match(ps, /h == IntPtr\.Zero \|\| Modern\(h\)/);
  assert.match(ps, /timeBeginPeriod\(1\)/);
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

test("the overlay cursor exists before its script runs, and teaching notes are supported", () => {
  const html = read("agent-overlay.html");
  assert.ok(html.indexOf('id="cursor"') < html.indexOf("agent-overlay-renderer.js"), "the renderer must load after the cursor element");
  assert.match(read("agent-overlay.css"), /\.ai-cursor\.click svg\{animation:press/);
  assert.match(read("agent-overlay.js"), /"note"/);
  assert.match(read("agent-overlay-renderer.js"), /item\.type==="note"/);
});

test("lag fixes: the helper is warmed up, timeouts follow the action length, and chips show timings", () => {
  const input = read("windows-input.js");
  assert.match(input, /function warm\(\)/);
  assert.match(input, /\(state\.ready \? 6000 : 12000\) \+ estimate\(ops\)/);
  const main = read("main.js");
  assert.match(main, /inputService\.warm\(\)/);
  assert.match(main, /Date\.now\(\) - startedAt/);
  assert.match(read("agent-bar.js"), /toFixed\(1\)/);
});

test("memory stays local, can be turned off and cleared, and only reaches the opening message", () => {
  const main = read("main.js");
  assert.match(main, /safeStorage/);
  assert.match(main, /agentSettings\.get\(\)\.memory !== false/);
  assert.match(main, /agent-settings:clear-memory/);
  const settings = read("agent-settings.html");
  assert.match(settings, /id="memory"/);
  assert.match(settings, /id="clear-memory"/);
  assert.match(readRoot("frontend/live-agent.js"), /RECENT ACTIVITY on this computer/);
});

test("macOS builds in its own workflow so the main desktop run never waits for the macOS queue", () => {
  const main = fs.readFileSync(path.join(__dirname, "../.github/workflows/desktop.yml"), "utf8");
  const mac = fs.readFileSync(path.join(__dirname, "../.github/workflows/desktop-mac.yml"), "utf8");
  assert.doesNotMatch(main, /macos/);
  assert.match(main, /needs: \[build\]/);
  assert.match(mac, /macos-latest/);
  assert.match(mac, /gh release upload/);
});

test("windows, apps and orb: win key, maximize, desktop shortcuts, active window, wave line, music notes", () => {
  const input = require("./windows-input");
  assert.deepEqual(input.validate({ t: "keys", keys: "win+up" }).mods, [0x5b]);
  assert.equal(input.validate({ t: "keys", keys: "alt+tab" }).vk, 9);
  assert.deepEqual(input.validate({ t: "winstate", handle: 9, state: "maximize" }), { t: "winstate", handle: 9, state: "maximize" });
  assert.equal(input.validate({ t: "winstate", handle: 9, state: "explode" }), null);
  assert.match(read("windows-input.ps1"), /kind -eq "winstate"/);
  assert.match(read("app-launcher.js"), /CommonDesktopDirectory/);
  const main = read("main.js");
  assert.match(main, /activeWindow/);
  assert.match(main, /agent:voice-level/);
  assert.match(main, /agent:music/);
  assert.match(main, /state: input\.state|input\.state/);
  const orb = read("agent-bar-orb.js");
  assert.match(orb, /drawWave/);
  assert.match(orb, /drawMusic/);
  assert.match(read("../frontend/live-agent.js"), /ACTIVE WINDOW when the user asked/);
  assert.match(read("../frontend/live-agent.js"), /set_music_playing/);
});

test("stopping while it is still starting never blocks the next start", () => {
  const host = read("../frontend/agent-host.js");
  assert.match(host, /generation/);
  assert.doesNotMatch(host, /if \(starting/);
});

test("window guard, key settle, instant app list, quick frames and the look_up tool", () => {
  const main = read("main.js"), ps = read("windows-input.ps1"), live = read("../frontend/live-agent.js");
  assert.match(main, /async function guardTaskWindow/);
  assert.match(main, /refocused = await guardTaskWindow\(\)/);
  assert.match(main, /const switching = kind === "keys"/);
  assert.match(main, /taskWindow = \{ \.\.\.lastAgentWindow \}/);
  assert.match(main, /apps-cache\.json/);
  assert.match(ps, /public static void ForceFront/);
  assert.match(ps, /\$kind -eq "keys" -and \(\$script:Prev -eq "click" -or \$script:Prev -eq "drag"\)/);
  assert.match(ps, /bool ext = \(vk >= 0x21 && vk <= 0x28\)/);
  assert.match(live, /canvas\.width=768;canvas\.height=432/);
  assert.match(live, /wait\(400\)/);
  assert.match(live, /const nudge=async/);
  assert.match(live, /\/api\/desktop\/agent\/lookup/);
  assert.match(live, /name==="look_up"/);
  assert.match(read("screen-capture.js"), /width: 768, height: 432/);
  assert.match(read("agent-overlay.html"), /cursor-fill/);
});

test("closing a window waits for a Save dialog and reports it", () => {
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "main.js"), "utf8");
  assert.match(src, /async function settleAfterClose/);
  assert.match(src, /NOT FINISHED: closing opened a window/);
});
test("late looks after every action are scheduled in the live agent", () => {
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "frontend", "live-agent.js"), "utf8");
  assert.match(src, /lateLooks/);
  assert.match(src, /too-fast/);
});

test("the desktop app wakes the server early with a tiny health request", () => {
  const src = fs.readFileSync(path.join(__dirname, "main.js"), "utf8");
  assert.match(src, /function warmServer/);
  assert.match(src, /\/api\/health/);
  assert.match(src, /warmServer\(true\)/);
});
