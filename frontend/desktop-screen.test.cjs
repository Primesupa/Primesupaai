"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const api = require("./desktop-screen.js");
const read = f => fs.readFileSync(path.join(__dirname, f), "utf8");

test("screen requests in plain language are recognised", () => {
  for (const text of ["what is on my screen?", "What's on my screen", "look at my screen", "can you see my screen", "what am I seeing right now on my screen", "check my desktop", "describe my display"]) {
    assert.equal(api.wantsScreen(text), true, text);
  }
});

test("ordinary messages never trigger the screen picker", () => {
  for (const text of ["draw a class diagram", "how do I set a screen saver", "explain what a monitor is", "write a story about a desktop computer", "hello", ""]) {
    assert.equal(api.wantsScreen(text), false, text);
  }
});

test("file names are stable and every error code has readable text", () => {
  assert.equal(api.fileName(new Date(2026, 11, 20, 9, 5, 7)), "screen-20261220-090507.jpg");
  for (const code of ["permission", "unavailable", "expired", "too-fast", "gone", "too-large", "denied", "something-new"]) {
    assert.ok(api.describeError(code).length > 10, code);
  }
});

test("the script only runs with the desktop bridge and never sends without the Send button", () => {
  const js = read("desktop-screen.js");
  assert.match(js, /primesupaDesktop&&win\.primesupaDesktop\.screen/);
  assert.match(js, /Send to Primesupa/);
  assert.match(js, /addPendingFiles/);
  assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|eval\(|new Function|\.style\.|localStorage|sessionStorage/);
});

test("stylesheet has no !important and supports light theme and reduced motion", () => {
  const css = read("desktop-screen.css");
  assert.doesNotMatch(css, /!important/);
  assert.match(css, /:root\[data-theme="light"\] \.dsc-card/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /:focus-visible/);
});

test("page wiring uses the current version", () => {
  const version = read("../VERSION").trim();
  const html = read("index.html");
  assert.ok(html.includes("/desktop-screen.js?v=" + version));
  assert.ok(html.includes("/desktop-screen.css?v=" + version));
});

test("live sharing: button beside the mic, a fresh picture per message, and a clear way to stop", () => {
  const js = read("desktop-screen.js");
  assert.match(js, /liveScreenButton/);
  assert.match(js, /insertBefore\(toggle,mic\)/);
  assert.match(js, /bridge\.snapshot\(\)/);
  assert.match(js, /bridge\.start\(source\.id\)/);
  assert.match(js, /bridge\.stop\(\)/);
  assert.match(js, /Nothing is captured between messages/);
  assert.match(js, /live&&input\.value\.trim\(\)/);
  const css = read("desktop-screen.css");
  assert.match(css, /\.live-screen-button\.is-live/);
  assert.match(css, /\.live-screen-chip/);
});

test("an unavailable error can show the short reason, and the picker groups screens and windows", () => {
  assert.match(api.describeError("unavailable", "Failed to get sources"), /Reason: Failed to get sources/);
  assert.doesNotMatch(api.describeError("permission", "x"), /Reason/);
  const js = read("desktop-screen.js");
  assert.match(js, /"Screens"/);
  assert.match(js, /"Windows"/);
});

test("screenshots are decoded without fetch(), so the page's content policy cannot block them", () => {
  const js = read("desktop-screen.js");
  assert.doesNotMatch(js, /win\.fetch\(/);
  assert.match(js, /dataUrlToBlob\(win,result\.dataUrl\)/);
  assert.match(js, /replaceLive:true/);
  assert.match(js, /if\(!added\)/);
});

test("chat requests never re-send old attachment data, and talk mode is wired end to end", () => {
  const app = read("app.js");
  assert.match(app, /function compactHistoryForRequest/);
  assert.match(app, /history: requestHistory/);
  assert.match(app, /compactHistoryForRequest\(retryOptions\?\.history/);
  assert.match(app, /form\.requestSubmit\(\);\}/, "voice send goes through the form so a fresh screenshot is attached");
  assert.match(app, /window\.primesupaVoice=/);
  assert.match(app, /talkAfterReply\(\);/);
  assert.match(app, /if\(!talkMode\)startDictationLive\(\)/);
  const screen = read("desktop-screen.js");
  assert.match(screen, /primesupaVoice/);
  assert.match(screen, /live-screen-talk/);
});

test("floating agent bar routes Guide tasks through the reviewed screen picker and STOP bridge",()=>{
  const screen=read("desktop-screen.js");
  const preload=fs.readFileSync(path.join(__dirname,"../desktop/app-preload.js"),"utf8");
  const main=fs.readFileSync(path.join(__dirname,"../desktop/main.js"),"utf8");
  assert.match(preload,/onRequest\(fn\)/);
  assert.match(preload,/ipcRenderer\.on\("desktop-agent:request"/);
  assert.match(preload,/onStop\(fn\)/);
  assert.match(main,/payload\.mode === "control"/);
  assert.match(main,/agentActive = true/);
  assert.match(screen,/agentBridge\.onRequest/);
  assert.match(screen,/!\["guide","control"\]\.includes\(payload\.mode\)/);
  assert.match(screen,/agentTaskMode=payload\.mode/);
  assert.match(screen,/mode:agentTaskMode/);
  assert.match(screen,/Move the mouse, press STOP or Escape to take control/);
  assert.match(screen,/open\(\(\)=>\{skipNext=true;form\.requestSubmit\(\);\}\)/);
  assert.match(screen,/agentBridge\.onStop/);
});

test("Guide screen review offers optional Windows UIA context only with explicit checkbox consent",()=>{
  const js=read("desktop-screen.js");
  assert.match(js,/agentTaskPending&&source\.kind==="window"/);
  assert.match(js,/includeControls\.checked/);
  assert.match(js,/perception\.inspect\(source\.name\)/);
  assert.match(js,/typed field values and password contents were not collected/);
  assert.match(js,/grant ACCESSIBILITY in the floating agent bar/);
});

test("Live Vision is explicit opt-in and starts only the selected source",()=>{
  const js=read("desktop-screen.js");
  assert.match(js,/Start Live Vision/);
  assert.match(js,/liveVision&&liveVision\.checked/);
  assert.match(js,/PrimesupaLiveAgent\.start/);
  assert.match(js,/about 1 frame\/second/);
  assert.match(js,/agentBridge\.onLiveText/);
  assert.match(js,/agentBridge\.onStop/);
});

test("microphone input is optional, permission-gated, and can be muted from the floating bar",()=>{
 const js=read("desktop-screen.js");
 assert.match(js,/permissions\.microphone\.ready/);
 assert.match(js,/Include microphone input \(optional\)/);
 assert.match(js,/includeMic:Boolean\(includeMic&&includeMic\.checked\)/);
 assert.match(js,/agentBridge\.onMicToggle/);
 assert.match(js,/agentBridge\.onMicDisable/);
});

test("floating agent requests wait for the app renderer listener and survive first-launch welcome",()=>{
 const main=read("../desktop/main.js"),preload=fs.readFileSync(path.join(__dirname,"../desktop/app-preload.js"),"utf8");
 assert.match(preload,/ipcRenderer\.send\("agent:ready"\)/);
 assert.match(main,/let agentRendererReady = false/);
 assert.match(main,/let pendingAgentRequest = null/);
 assert.match(main,/function dispatchPendingAgentRequest\(\)/);
 assert.match(main,/ipcMain\.on\("agent:ready"/);
 assert.match(main,/dispatchPendingAgentRequest\(\)/);
 assert.match(main,/pendingAgentRequest = \{ task, mode: payload\.mode \}/);
 assert.match(main,/pendingAgentRequest = null/);
 assert.match(main,/Primesupa could not open the workspace/);
});

test("floating agent cancellation and one-shot handoff release the active state",()=>{
 const screen=read("desktop-screen.js"),main=fs.readFileSync(path.join(__dirname,"../desktop/main.js"),"utf8"),preload=fs.readFileSync(path.join(__dirname,"../desktop/app-preload.js"),"utf8");
 assert.match(screen,/agentTaskPending&&!agentTaskStarted/);
 assert.match(screen,/setRequestState\(false,"Task cancelled before starting\."/);
 assert.match(screen,/setRequestState\(false,"Task sent to chat\."/);
 assert.match(screen,/agentTaskStarted=true/);
 assert.match(preload,/agent:request-state/);
 assert.match(main,/ipcMain\.on\("agent:request-state"/);
 assert.match(main,/message: "Live session ended\."/);
});
