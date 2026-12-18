"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {createState,transition,phaseText,tick,isActive}=require("./orb-state.js");
const ev=(s,type,extra={},t=100)=>transition(s,{type,...extra},t);
test("complete thinking-to-image state machine sequence",()=>{
 let s=createState();s=ev(s,"START",{},0);assert.equal(s.status,"thinking");
 s=ev(s,"IMAGE_START");assert.equal(s.status,"imageStage");
 s=ev(s,"SKETCH_READY",{sketch:{label:"Temple",primitives:[]}});assert.equal(s.status,"morph");
 s=ev(s,"MORPH_COMPLETE");assert.equal(s.status,"hold");
 s=ev(s,"IMAGE_READY");assert.equal(s.status,"dissolve");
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
 const late=ev(timed,"SKETCH_READY",{sketch:{label:"late",primitives:[]}});assert.equal(late.status,"morph");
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
