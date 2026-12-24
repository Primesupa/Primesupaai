"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const read=f=>fs.readFileSync(path.join(__dirname,f),"utf8");
test("agent bar is a compact local-only orb that picks Guide or Control automatically from granted access",()=>{
 const html=read("agent-bar.html"),js=read("agent-bar.js"),css=read("agent-bar.css"),preload=read("agent-bar-preload.js");
 assert.match(html,/id="orb"/);assert.match(html,/id="setup"/);assert.doesNotMatch(html,/id="mode"/);assert.doesNotMatch(js,/Guide mode|Control mode ·/);assert.match(html,/data-permission="screenRecording"/);assert.match(html,/id="permissions"/);assert.match(js,/setup-allow/);assert.match(js,/submitTask\(pending\.task,pending\.voice\)|submitTask\(pending\.task, pending\.voice\)/);
 assert.match(js,/window\.agentBar\.stop/);assert.match(js,/controlMode/);assert.match(js,/permissions\.grant/);assert.match(js,/onEmergencyStop/);assert.match(css,/backdrop-filter/);
 assert.match(html,/Content-Security-Policy/);assert.doesNotMatch(html,/https?:\/\//);
 assert.match(preload,/contextBridge\.exposeInMainWorld/);assert.doesNotMatch(preload,/child_process|node:fs|shell\./);
});

test("floating bar renders live session state and model captions through narrow preload listeners",()=>{
 const html=read("agent-bar.html");
 const js=read("agent-bar.js");
 const preload=read("agent-bar-preload.js");
 assert.match(html,/id="live-output"/);
 assert.match(js,/Live · 1 fps/);
 assert.match(js,/onLiveMessage/);
 assert.match(preload,/agent:live:message/);
 assert.match(preload,/agent:live:state/);
});

test("floating bar exposes a visible, permission-gated microphone toggle",()=>{
 const html=read("agent-bar.html"),js=read("agent-bar.js"),preload=read("agent-bar-preload.js");
 assert.match(html,/id="mic-toggle"/);
 assert.match(js,/Mic muted/);
 assert.match(js,/Mute/);
 assert.match(js,/micAvailable/);
 assert.match(preload,/agent:mic-toggle/);
 assert.match(preload,/agent:mic-state/);
});

test("floating agent exposes a per-action Control Mode confirmation and cancellation surface",()=>{
 const html=read("agent-bar.html"),js=read("agent-bar.js"),preload=read("agent-bar-preload.js");
 assert.match(html,/id="control-confirm"/);
 assert.match(html,/id="control-allow"/);
 assert.match(html,/id="control-cancel"/);
 assert.match(js,/onControlConfirmation/);
 assert.match(js,/Move mouse or Stop to take over/);
 assert.match(js,/decideControl\(pendingConfirmation\.id, ?true\)/);
 assert.match(js,/decideControl\(pendingConfirmation\.id, ?false\)/);
 assert.match(preload,/agent:control:decision/);
});

test("Control confirmation copy is scoped to the approved action, not just screen clicks",()=>{
 const js=read("agent-bar.js");
 assert.match(js,/This approval applies to this action only/);
 assert.doesNotMatch(js,/in the selected window/);
});

test("Control Mode shows a local-only recent action log without recording entered text",()=>{
 const html=read("agent-bar.html"),css=read("agent-bar.css"),js=read("agent-bar.js"),preload=read("agent-bar-preload.js"),main=read("main.js");
 assert.match(html,/id="action-log"/);
 assert.match(html,/id="action-log-list"/);
 assert.match(js,/onControlResult/);
 assert.match(js,/actionLog\.slice\(0, ?4\)/);
 assert.match(js,/item\.textContent/);
 assert.match(preload,/agent:control:result/);
 assert.match(main,/publishControlResult/);
 assert.match(main,/agent:control:result/);
 assert.match(main,/const target = String\(action && \(action\.targetName \|\| action\.appName\)/);
 assert.doesNotMatch(main.slice(main.indexOf("function publishControlResult"),main.indexOf("function stateFile")),/action\.text|action\.content/);
 assert.match(css,/\.action-log/);
});

test("orb UI keeps typed text visible, supports voice start and follow-up typing, and collapses with Esc",()=>{
 const js=read("agent-bar.js"),css=read("agent-bar.css");
 assert.match(js,/"You: " \+ lastTask/);
 assert.match(js,/submitTask\("", true\)/);
 assert.match(js,/event\.key === "Escape" && !active/);
 assert.match(js,/data-state|dataset\.state/);
 for (const state of ["listening","thinking","speaking"]) assert.ok(css.includes("data-state="+state),state+" orb style missing");
 assert.match(css,/prefers-reduced-motion/);
 assert.doesNotMatch(js,/innerHTML/);
});
