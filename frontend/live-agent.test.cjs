"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const read=file=>fs.readFileSync(path.join(__dirname,file),"utf8");
test("Live desktop client uses the server token endpoint and never embeds a Gemini API key",()=>{
 const source=read("live-agent.js");
 assert.match(source,/\/api\/desktop\/agent\/live-session/);
 assert.match(source,/X-CSRF-Token/);
 assert.match(source,/credentials:"same-origin"/);
 assert.match(source,/snapshotLive\(\)/);
 assert.match(source,/new win\.PrimesupaLiveBundle\.LiveVisionClient/);
 assert.doesNotMatch(source,/AIza[0-9A-Za-z_-]{20,}|GEMINI_API_KEY|localStorage|sessionStorage/);
});
test("Live vision is stoppable, streams only the selected source and exposes Guide overlay tools",()=>{
 const source=read("live-agent.js");
 assert.match(source,/bridge\.screen\.start\(options\.source\.id\)/);
 assert.match(source,/bridge\.screen\.stop\(\)/);
 assert.match(source,/draw_guide_annotations/);
 assert.match(source,/clear_guide_annotations/);
 assert.match(source,/await stop\(\)/);
});
test("Live WebRTC client sends user text and returns function results without arbitrary tool dispatch",()=>{
 const source=read("live-agent-entry.mjs");
 assert.match(source,/InteractionWebRTCTransport/);
 assert.match(source,/this\.session\.send\(value\)/);
 assert.match(source,/event_type:"function_result"/);
 assert.doesNotMatch(source,/eval\(|new Function|child_process|exec\(/);
});
test("optional microphone input is consent-gated and can be muted without renegotiating",()=>{
 const live=read("live-agent.js");
 const client=read("live-agent-entry.mjs");
 assert.match(live,/options\.includeMic/);
 assert.match(live,/permissions\.microphone\.ready/);
 assert.match(live,/getUserMedia\(\{audio:/);
 assert.match(live,/toggleMic/);
 assert.match(live,/disableMic/);
 assert.match(client,/setAudioEnabled\(Boolean\(enabled\)\)/);
});

test("Live Vision forwards the selected mode and dispatches only declared Control tools through the narrow bridge",()=>{
 const live=read("live-agent.js"),preload=fs.readFileSync(path.join(__dirname,"../desktop/app-preload.js"),"utf8");
 assert.match(live,/mode:options\.mode==="control"\?"control":"guide"/);
 assert.match(live,/name==="inspect_controls"/);
 assert.match(live,/name==="invoke_control"/);
 assert.match(live,/name==="set_text"/);
 assert.match(live,/name==="scroll_control"/);
 assert.match(live,/name==="open_application"/);
 assert.match(live,/name==="press_key"/);
 for (const name of ["workspace_list","workspace_read","workspace_search","workspace_write"]) assert.ok(live.includes('name==="'+name+'"'),name+" dispatch missing");
 assert.match(live,/bridge\.screen\.list\(\)/);
 assert.match(live,/bridge\.screen\.start\(source\.id\)/);
 assert.match(live,/Number\(String\(item\.id\|\|""\)\.split\(":"\)\[1\]\)===handle/);
 assert.match(live,/opened\.nativeWindowHandle/);
 assert.match(live,/options\.source=source/);
 assert.match(live,/new-window-not-found/);
 assert.match(live,/opened\.nativeWindowHandle/);
 assert.doesNotMatch(live,/matchers=|matcher\.test/);
 for (const name of ["toggle_control","select_control","expand_control","collapse_control"]) assert.ok(live.includes('name==="'+name+'"'),name+" dispatch missing");
 assert.match(preload,/agent:control:execute/);
});

test("Control Mode requires a ready local permission grant and only accepts a selected application window",()=>{
 const screen=read("desktop-screen.js"),main=fs.readFileSync(path.join(__dirname,"../desktop/main.js"),"utf8");
 assert.match(screen,/payload\.mode==="control"/);
 assert.match(screen,/permissions\.controlMode\.ready/);
 assert.match(screen,/source\.kind!==\"window\"/);
 assert.match(screen,/mode:agentTaskMode/);
 assert.match(main,/screenService\.status\(\)/);
 assert.match(main,/checked\.action\.type === \"invoke\"/);
 assert.match(main,/pendingControlConfirmations/);
 assert.match(read("live-agent.js"),/ensureActive\(\)/);
 assert.match(read("live-agent.js"),/get mode\(\)/);
});

test("Guide annotations are routed to the selected display when the source provides one",()=>{
 const live=read("live-agent.js");
 assert.match(live,/displayId:options\.source&&options\.source\.displayId/);
});

test("Control Mode automatically inspects after every native action without reading field values",()=>{
 const live=read("live-agent.js"),uia=fs.readFileSync(path.join(__dirname,"../desktop/windows-uia.js"),"utf8");
 assert.match(live,/const inspectAfterAction=async result/);
 assert.match(live,/postActionInspection/);
 assert.match(live,/executeControl\(\{\.\.\.args,type:"invoke"\}\)/);
 assert.match(live,/executeControl\(\{\.\.\.args,type:"setText"\}\)/);
 assert.match(live,/field values were intentionally not read back/i);
 assert.match(uia,/toggleState,selected/);
 assert.doesNotMatch(live,/\.Current\.Value|\.ValuePattern/);
});
