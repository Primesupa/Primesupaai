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
 for (const name of ["list_windows","inspect_controls","invoke_control","set_text","scroll_control","open_application","open_website","mouse_click","mouse_drag","mouse_scroll","type_text","press_keys","close_application","draw_shape","hold_key","desktop_files","focus_window","press_key","toggle_control","select_control","expand_control","collapse_control"]) assert.ok(live.includes('name==="'+name+'"'),name+" dispatch missing");
 for (const name of ["workspace_list","workspace_read","workspace_search","workspace_write"]) assert.ok(live.includes('name==="'+name+'"'),name+" dispatch missing");
 assert.match(live,/bridge\.screen\.start\(options\.source\.id\)/);
 assert.match(live,/bridge\.agent\.launch\(String\(args\.appName/);
 assert.match(live,/bridge\.agent\.openWebsite\(String\(args\.url/);
 assert.match(live,/perception\.inspect\(args\.window/);
 assert.doesNotMatch(live,/matchers=|matcher\.test/);
 for (const channel of ["agent:control:execute","agent:launch","agent:open-website","agent:windows:list"]) assert.ok(preload.includes(channel),channel+" missing from preload");
});

test("Control Mode requires a ready local permission grant and targets windows by title",()=>{
 const main=fs.readFileSync(path.join(__dirname,"../desktop/main.js"),"utf8");
 assert.match(main,/controlMode/);
 assert.match(main,/pendingControlConfirmations/);
 assert.match(main,/requiresConfirmation/);
 assert.match(main,/resolveAgentWindow/);
 assert.match(main,/user-is-using-the-computer/);
 assert.match(main,/\^https\?:|http:|https:/);
 assert.match(read("live-agent.js"),/ensureActive\(\)/);
 assert.match(read("live-agent.js"),/get mode\(\)/);
});

test("Guide annotations are routed to the selected display when the source provides one",()=>{
 const live=read("live-agent.js");
 assert.match(live,/displayId:options\.source&&options\.source\.displayId/);
});

test("Control Mode automatically inspects after every native action without reading field values",()=>{
 const live=read("live-agent.js"),uia=fs.readFileSync(path.join(__dirname,"../desktop/windows-uia.js"),"utf8");
 assert.match(live,/const inspectAfterAction=async \(result,windowTitle\)/);
 assert.match(live,/executeControl\(\{\.\.\.args,type:"invoke"\}\)/);
 assert.match(live,/executeControl\(\{\.\.\.args,type:"setText"\}\)/);
 assert.match(live,/field values were intentionally not read back/i);
 assert.match(uia,/toggleState,selected/);
 assert.doesNotMatch(live,/\.Current\.Value|\.ValuePattern/);
});

test("tool calls run one at a time and a failing tool reports an error instead of ending the session",()=>{
 const live=read("live-agent.js");
 // A rejected tool call is turned into an error result, so the post-action frame and the model reply still happen.
 assert.match(live,/\.then\(\(\)=>Promise\.race\(\[Promise\.resolve\(\)\.then\(\(\)=>runTool\(name,args\|\|\{\}\)\)\.catch\(error=>\(\{ok:false,error:"tool-exception"/);
 assert.match(live,/run\.catch\(error=>\(\{ok:false/);
});
test("every drawn frame is pushed to the model instead of a fixed one frame per second",()=>{
 const client=read("live-agent-entry.mjs"),live=read("live-agent.js");
 assert.doesNotMatch(client,/captureStream\(1\)/);
 assert.match(client,/captureStream\(0\)/);
 assert.match(client,/requestFrame/);
 assert.match(client,/pushFrame\(\)/);
 assert.match(live,/client\.pushFrame\(\)/);
 assert.match(live,/name==="look_now"/);
});
test("diagnostics: frames, model wait and stale-frame refreshes are reported as numbers only",()=>{
 const live=read("live-agent.js");
 assert.match(live,/type:"frame",seq:frame\.seq,capturedAt:frame\.capturedAt/);
 assert.match(live,/type:"gap"/);
 assert.match(live,/type:"stale"/);
 assert.match(live,/Date\.now\(\)-session\.lastFrameAt>freshLimit\(name\)/);
 assert.match(live,/mouse_drag\|draw_[^?]*\?800/);
 assert.match(live,/bridge\.agent\.stamp\(issuedAt\)/);
 assert.doesNotMatch(live,/telemetry\.report\(\{[^}]*dataUrl/);
});
