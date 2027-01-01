"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const read=f=>fs.readFileSync(path.join(__dirname,f),"utf8");
test("agent bar is only the orb until it is clicked, then a small typing pill, with no permission clutter",()=>{
 const html=read("agent-bar.html"),js=read("agent-bar.js"),css=read("agent-bar.css"),preload=read("agent-bar-preload.js");
 assert.match(html,/id="orb"/);assert.match(html,/id="panel" class="panel" hidden/);assert.match(html,/id="indicator"/);
 assert.doesNotMatch(html,/data-permission|id="permissions"|id="setup"|id="access"/);
 assert.doesNotMatch(js,/permissions\.grant|permissions\.revoke|refreshPermissions/);
 assert.match(js,/window\.agentBar\.stop/);assert.match(js,/onEmergencyStop/);assert.match(css,/backdrop-filter/);
 assert.match(js,/\$\("orb"\)\.addEventListener\("click"/);
 assert.match(html,/Content-Security-Policy/);assert.doesNotMatch(html,/https?:\/\//);assert.doesNotMatch(html,/ style="/);
 assert.match(preload,/contextBridge\.exposeInMainWorld/);assert.doesNotMatch(preload,/child_process|node:fs|shell\./);
 assert.doesNotMatch(preload,/agent:permissions/);
});

test("the capsule is one indicator with no status panel, no words, and a quick stop that only appears while a task runs",()=>{
 const html=read("agent-bar.html"),js=read("agent-bar.js"),preload=read("agent-bar-preload.js"),css=read("agent-bar.css");
 assert.match(html,/id="badge-stop"/);assert.match(html,/id="indicator"/);
 assert.doesNotMatch(html,/status-panel|st-sees|st-understands|st-plan|st-doing|id="think"|id="badge"|action-log|orb-canvas/);
 assert.doesNotMatch(css,/\.status-|\.action-log|\.think|\.badge/);
 for (const word of ["Listening","Speaking","Working","Starting","SEES","DOING","UNDERSTANDS"]) assert.ok(!js.includes('"'+word+'"'),word);
 assert.doesNotMatch(js,/onLiveMessage|live-output|renderStatus|renderActionLog|onStatus|onControlResult/);
 assert.doesNotMatch(preload,/agent:live:message|onStatus|onControlResult|onMusic|agent:badge/);assert.match(preload,/agent:live:state/);
 assert.match(js,/badge-stop"\)\.hidden = !\(active && !expanded\)/);
});
test("microphone and processing are two separate facts, and the indicator reads the real microphone level",()=>{
 const js=read("agent-bar.js"),ind=read("agent-bar-indicator.js");
 assert.match(js,/dataset\.mic = liveConnected && micEnabled/);assert.match(js,/dataset\.busy = active/);
 assert.match(js,/onVoiceLevel/);assert.match(js,/dataset\.voice/);
 assert.match(ind,/bar\.dataset\.mic/);assert.match(ind,/bar\.dataset\.busy/);assert.match(ind,/bar\.dataset\.voice/);
 assert.match(ind,/document\.hidden/);
});
test("the exit X sits in the capsule's top-right corner, fades in on hover or focus, and keeps the existing exit behaviour",()=>{
 const html=read("agent-bar.html"),css=read("agent-bar.css"),js=read("agent-bar.js");
 assert.match(html,/corner corner-exit"><button id="hide"/);
 assert.doesNotMatch(html.slice(html.indexOf('<div class="pill">')),/id="hide"/,"not beside the microphone, send or stop controls");
 assert.match(css,/\.corner-btn\{[^}]*opacity:0/);assert.match(css,/\.corner:hover \.corner-btn,\.corner-btn:focus-visible\{opacity:1\}/);
 assert.match(css,/\.corner-exit\{right:/);
 assert.match(js,/\$\("hide"\)\.addEventListener\("click", \(\) => \{ if \(active\) stopAll\(\); expanded = false; window\.agentBar\.hide\(\)/);
});

test("the microphone button doubles as the mute control and is gated on availability",()=>{
 const html=read("agent-bar.html"),js=read("agent-bar.js"),preload=read("agent-bar-preload.js");
 assert.match(html,/id="mic"/);
 assert.match(js,/Mute microphone/);assert.match(js,/Unmute microphone/);assert.match(js,/micAvailable/);
 assert.match(js,/if \(liveConnected\) \{ window\.agentBar\.toggleMic\(\)/);
 assert.match(preload,/agent:mic-toggle/);assert.match(preload,/agent:mic-state/);
});

test("Control Mode confirmation is a persistent note beside the capsule with Allow once and Not now buttons",()=>{
 const html=read("agent-bar.html"),main=read("main.js");
 assert.doesNotMatch(html,/control-confirm/);
 assert.match(main,/category: "permission"/);
 assert.match(main,/id: "allow", label: "Allow once"/);assert.match(main,/id: "deny", label: "Not now"/);
 assert.match(main,/ipcMain\.on\("agent:control:decision"/);
});

test("Control confirmation copy is scoped to the approved action, not just screen clicks",()=>{
 const js=read("main.js");
 assert.match(js,/This applies to this action only/);
 assert.doesNotMatch(js,/in the selected window/);
});

test("the recent action log is gone from the capsule and nothing sends it any more",()=>{
 const html=read("agent-bar.html"),js=read("agent-bar.js"),preload=read("agent-bar-preload.js"),main=read("main.js");
 assert.doesNotMatch(html,/action-log/);assert.doesNotMatch(js,/actionLog/);assert.doesNotMatch(preload,/agent:control:result/);
 assert.doesNotMatch(main,/publishControlResult|agent:control:result/);
});

test("orb UI supports voice start and follow-up typing, opens settings, hides, and collapses with Esc",()=>{
 const js=read("agent-bar.js"),css=read("agent-bar.css"),html=read("agent-bar.html");
 assert.match(html,/id="settings"/);assert.match(html,/id="hide"/);assert.match(js,/openSettings/);assert.match(js,/agentBar\.hide/);
 assert.match(js,/submitTask\("", true\)/);
 assert.match(js,/event\.key === "Escape" && !active/);
 assert.match(js,/dataset\.mic/);
 assert.match(css,/prefers-reduced-motion/);
 assert.doesNotMatch(js,/innerHTML/);
});
