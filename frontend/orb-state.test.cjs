"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {createState,transition,phaseText,tick,isActive,createSketchDeadline}=require("./orb-state.js");
const {cleanupOrbExit}=require("./orb.js");
const fs=require("node:fs"),path=require("node:path");
const ev=(s,type,extra={},t=100)=>transition(s,{type,...extra},t);
test("complete thinking-to-image state machine sequence",()=>{
 let s=createState();s=ev(s,"START",{},0);assert.equal(s.status,"thinking");
 s=ev(s,"IMAGE_START");assert.equal(s.status,"imageStage");
 s=ev(s,"SKETCH_READY",{sketch:{label:"Temple",primitives:[]}});assert.equal(s.status,"morphing");
 s=ev(s,"MORPH_COMPLETE");assert.equal(s.status,"holding");
 s=ev(s,"IMAGE_READY");assert.equal(s.status,"revealing");
 s=ev(s,"REVEAL_COMPLETE");assert.equal(s.status,"done");assert.equal(isActive(s),false);
});
test("text response, phase selection and streamed chunk pulse",()=>{
 let s=ev(createState(),"START",{},0);s=tick(s,900);assert.equal(s.phase,"understanding");
 s=tick(s,1800);assert.equal(s.phase,"");
 s=ev(s,"TOOL_PHASE",{phase:"search"});assert.equal(phaseText(s),"Searching the web…");
 s=ev(s,"TOOL_PHASE",{phase:"work"});assert.equal(phaseText(s),"Working it out…");
 s=ev(s,"TOOL_PHASE",{phase:"image"});assert.equal(phaseText(s),"Creating your image…");
 s=ev(s,"TOOL_PHASE",{phase:"unknown"});assert.equal(phaseText(s),"Thinking…");
 s=ev(s,"CHUNK");assert.equal(s.pulse,1);s=ev(s,"TEXT_START");assert.equal(s.status,"writing");
 s=ev(s,"COMPLETE");assert.equal(s.status,"done");
});
test("late or missing sketch leaves the blob stage intact",()=>{
 let s=ev(ev(createState(),"START"),"IMAGE_START");
 const timed=ev(s,"SKETCH_TIMEOUT");assert.equal(timed.status,"imageStage");assert.equal(timed.sketch,null);
 const late=ev(timed,"SKETCH_READY",{sketch:{label:"late",primitives:[]}});assert.equal(late.status,"imageStage");assert.equal(late.sketch,null);
});
test("double start is a no-op; terminal states can start a new request",()=>{
 let s=ev(createState(),"START");assert.equal(ev(s,"START"),s);
 s=ev(s,"FAIL",{message:"no"});assert.equal(s.status,"failed");const next=ev(s,"START");assert.equal(next.status,"thinking");assert.equal(next.requestId,2);
});
test("failure and cancel terminate active work cleanly",()=>{
 let s=ev(createState(),"START");s=ev(s,"FAIL",{message:"provider unavailable"});assert.equal(s.error,"provider unavailable");assert.equal(isActive(s),false);
 s=ev(createState(),"START");s=ev(s,"CANCEL");assert.equal(s.status,"cancelled");assert.equal(isActive(s),false);
});
test("invalid transitions are ignored and settings flags persist across starts",()=>{
 let s=createState({background:"off",reducedMotion:true});s=ev(s,"IMAGE_START");assert.equal(s.status,"idle");
 s=ev(s,"START");assert.equal(s.background,"off");assert.equal(s.reducedMotion,true);
});

test("done, failed, cancelled and chat switch always clear and detach the orb",()=>{
 const terminalEvents=["COMPLETE","FAIL","CANCEL","CHAT_SWITCH"];
 for(const event of terminalEvents){
  let s=ev(createState(),"START",{},0);
  if(event==="COMPLETE")s=ev(s,"COMPLETE");
  else s=ev(s,event);
  assert.equal(isActive(s),false,event+" must leave the active state");
  let raf=41,removed=false,cleared=0;
  const classes=new Set(["is-active"]);
  const canvas={hidden:false,classList:{remove(name){classes.delete(name);}},
   style:{visibility:"visible"},remove(){removed=true;}};
  cleanupOrbExit({frameId:raf,cancelFrame:id=>{if(id===raf)raf=0;},
   renderer:{stop(){},clear(){cleared++;},dispose(){}},canvas,
   status:{remove(){}},stage:{remove(){}}});
  assert.equal(raf,0,event+" must cancel rAF");
  assert.equal(canvas.hidden,true,event+" must hide canvas");
  assert.equal(canvas.style.visibility,"hidden");
  assert.equal(classes.has("is-active"),false);
  assert.equal(removed,true,event+" must detach canvas");
  assert.equal(cleared,1,event+" must clear GL");
 }
});
test("idle state cannot retain an active canvas class in any terminal cleanup path",()=>{
 const source=fs.readFileSync(path.join(__dirname,"app.js"),"utf8");
 const orbSource=fs.readFileSync(path.join(__dirname,"orb.js"),"utf8");
 assert.match(orbSource,/classList\?\.remove\("is-active"\)/);
 const stop=source.slice(source.indexOf("function stopThinkingOrb"),source.indexOf("function startThinkingOrb"));
 assert.match(stop,/cleanupOrbExit/);
 assert.match(stop,/remove\("is-active"\)/);
 const open=source.slice(source.indexOf("async function openSavedChat"),source.indexOf("const commandPalette"));
 assert.match(open,/stopThinkingOrb\(\{reason:"chatSwitch"\}\)/,"switching chats must stop the previous orb before replacing messages");
});

test("branching, deleting the active chat and starting a new chat stop the orb first",()=>{
 const source=fs.readFileSync(path.join(__dirname,"app.js"),"utf8");
 const branch=source.slice(source.indexOf("async function branchMessageInNewChat"),source.indexOf("async function exportChatAsPdf"));
 assert.match(branch,/stopThinkingOrb\(\{reason:"chatSwitch"\}\)/);
 const history=source.slice(source.indexOf("function createHistoryRow"),source.indexOf("function renderChatHistory"));
 assert.match(history,/if \(activeChatId === chat\.id\).*stopThinkingOrb\(\{reason:"chatSwitch"\}\)/s);
 const newChat=source.slice(source.indexOf('document.querySelector("#newChat").addEventListener'),source.indexOf("function returnToWorkspaceHome"));
 assert.match(newChat,/stopThinkingOrb\(\{reason:"chatSwitch"\}\)/);
});

test("spacer lifecycle is connected to active turns and terminal cleanup",()=>{
 const source=fs.readFileSync(path.join(__dirname,"app.js"),"utf8");
 const start=source.slice(source.indexOf("function startThinkingOrb"),source.indexOf("function revealAssistantAnswer"));
 const collapse=source.slice(source.indexOf("function collapseOrbSpacer"),source.indexOf("function stopThinkingOrb"));
 const stop=source.slice(source.indexOf("function stopThinkingOrb"),source.indexOf("function startThinkingOrb"));
 assert.match(start,/createOrbSpacerLifecycle/);
 assert.match(start,/activeOrbSpacerLifecycle\?\.begin\(\)/);
 assert.match(stop,/activeOrbSpacerLifecycle\[terminal\]\(\)/);
 assert.match(stop,/collapseOrbSpacer\(options\.collapseSpacer===false\)/);
 assert.match(collapse,/activeOrbSpacerCollapseTimer/);
});

test("arrival retains its header for overlap checks without keeping the turn pending",()=>{
 const source=fs.readFileSync(path.join(__dirname,"app.js"),"utf8");
 const finish=source.slice(source.indexOf("function finishThinkingOrb"),source.indexOf("function failThinkingOrb"));
 const stop=source.slice(source.indexOf("function stopThinkingOrb"),source.indexOf("function startThinkingOrb"));
 assert.match(source,/activeOrbPendingHeader/);
 assert.match(finish,/activeOrbPending=null/);
 assert.match(stop,/activeOrbPendingHeader=null/);
 assert.match(source,/orbElementIntersects\(activeOrbPendingHeader,orbRect\)/);
});

test("early sketch cancels its six-second deadline and enters morphing",async t=>{
 t.mock.timers.enable({apis:["setTimeout"]});
 let s=ev(ev(createState(),"START"),"IMAGE_START");
 const cancel=createSketchDeadline(()=>{s=ev(s,"SKETCH_TIMEOUT");});
 s=ev(s,"SKETCH_READY",{sketch:{label:"Temple",primitives:[]}});
 cancel();await t.mock.timers.tickAsync(6000);
 assert.equal(s.status,"morphing");assert.equal(s.sketchStatus,"ready");
 t.mock.timers.reset();
});
test("late sketch after the deadline is ignored and the orb remains a blob",async t=>{
 t.mock.timers.enable({apis:["setTimeout"]});
 let s=ev(ev(createState(),"START"),"IMAGE_START");
 createSketchDeadline(()=>{s=ev(s,"SKETCH_TIMEOUT");});
 await t.mock.timers.tickAsync(6001);
 s=ev(s,"SKETCH_READY",{sketch:{label:"late",primitives:[]}});
 assert.equal(s.status,"imageStage");assert.equal(s.sketch,null);assert.equal(s.sketchStatus,"unavailable");
 t.mock.timers.reset();
});
test("a sketch that never arrives leaves the image stage alive",async t=>{
 t.mock.timers.enable({apis:["setTimeout"]});
 let s=ev(ev(createState(),"START"),"IMAGE_START");
 createSketchDeadline(()=>{s=ev(s,"SKETCH_TIMEOUT");});
 await t.mock.timers.tickAsync(6001);
 assert.equal(s.status,"imageStage");assert.equal(s.sketchStatus,"unavailable");
 t.mock.timers.reset();
});
test("invalid sketch output is ignored without leaving the living blob",()=>{
 let s=ev(ev(createState(),"START"),"IMAGE_START");
 s=ev(s,"SKETCH_READY",{sketch:{label:"x",primitives:Array(19).fill({})}});
 assert.equal(s.status,"imageStage");assert.equal(s.sketch,null);assert.equal(s.sketchStatus,"unavailable");
});
test("cancel during morph, failure and reveal all reach terminal states",()=>{
 let s=ev(ev(ev(createState(),"START"),"IMAGE_START"),"SKETCH_READY",{sketch:{label:"Temple",primitives:[]}});
 assert.equal(s.status,"morphing");
 assert.equal(ev(s,"CANCEL").status,"cancelled");
 assert.equal(ev(s,"FAIL",{message:"failed"}).status,"failed");
 s=ev(s,"MORPH_COMPLETE");assert.equal(s.status,"holding");
 s=ev(s,"IMAGE_READY");assert.equal(s.status,"revealing");
 s=ev(s,"REVEAL_COMPLETE");assert.equal(s.status,"done");
});
