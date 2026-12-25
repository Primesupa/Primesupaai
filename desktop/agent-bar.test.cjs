"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const read=f=>fs.readFileSync(path.join(__dirname,f),"utf8");
test("agent bar is only the orb until it is clicked, then a small typing pill, with no permission clutter",()=>{
 const html=read("agent-bar.html"),js=read("agent-bar.js"),css=read("agent-bar.css"),preload=read("agent-bar-preload.js");
 assert.match(html,/id="orb"/);assert.match(html,/id="panel" class="panel" hidden/);assert.match(html,/id="badge"/);
 assert.doesNotMatch(html,/data-permission|id="permissions"|id="setup"|id="access"/);
 assert.doesNotMatch(js,/permissions\.grant|permissions\.revoke|refreshPermissions/);
 assert.match(js,/window\.agentBar\.stop/);assert.match(js,/onEmergencyStop/);assert.match(css,/backdrop-filter/);
 assert.match(js,/\$\("orb"\)\.addEventListener\("click"/);
 assert.match(html,/Content-Security-Policy/);assert.doesNotMatch(html,/https?:\/\//);assert.doesNotMatch(html,/ style="/);
 assert.match(preload,/contextBridge\.exposeInMainWorld/);assert.doesNotMatch(preload,/child_process|node:fs|shell\./);
 assert.doesNotMatch(preload,/agent:permissions/);
});

test("the orb shows a Listening badge with a stop button while Supacactus is working",()=>{
 const html=read("agent-bar.html"),js=read("agent-bar.js"),preload=read("agent-bar-preload.js");
 assert.match(html,/id="badge-stop"/);
 for (const word of ["Listening","Speaking","Working"]) assert.ok(js.includes('"'+word+'"'),word);
 assert.match(js,/onLiveMessage/);
 assert.match(preload,/agent:live:message/);assert.match(preload,/agent:live:state/);assert.match(preload,/agent:badge/);
});

test("the microphone button doubles as the mute control and is gated on availability",()=>{
 const html=read("agent-bar.html"),js=read("agent-bar.js"),preload=read("agent-bar-preload.js");
 assert.match(html,/id="mic"/);
 assert.match(js,/Mute microphone/);assert.match(js,/Unmute microphone/);assert.match(js,/micAvailable/);
 assert.match(js,/if \(liveConnected\) \{ window\.agentBar\.toggleMic\(\)/);
 assert.match(preload,/agent:mic-toggle/);assert.match(preload,/agent:mic-state/);
});

test("floating agent exposes a per-action Control Mode confirmation and cancellation surface",()=>{
 const html=read("agent-bar.html"),js=read("agent-bar.js"),preload=read("agent-bar-preload.js");
 assert.match(html,/id="control-confirm"/);
 assert.match(html,/id="control-allow"/);
 assert.match(html,/id="control-cancel"/);
 assert.match(js,/onControlConfirmation/);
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

test("orb UI supports voice start and follow-up typing, opens settings, hides, and collapses with Esc",()=>{
 const js=read("agent-bar.js"),css=read("agent-bar.css"),html=read("agent-bar.html");
 assert.match(html,/id="settings"/);assert.match(html,/id="hide"/);assert.match(js,/openSettings/);assert.match(js,/agentBar\.hide/);
 assert.match(js,/submitTask\("", true\)/);
 assert.match(js,/event\.key === "Escape" && !active/);
 assert.match(js,/data-state|dataset\.state/);
 for (const state of ["listening","thinking","speaking"]) assert.ok(css.includes("data-state="+state),state+" orb style missing");
 assert.match(css,/prefers-reduced-motion/);
 assert.doesNotMatch(js,/innerHTML/);
});
