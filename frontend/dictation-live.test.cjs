"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const live=require("./dictation-live.js");
function started(now=0){return live.transition(live.createSchedulerState(),{type:"start",now}).state;}
function request(state,now=3000,chunks=3){return live.transition(state,{type:"tick",now,chunkCount:chunks});}

test("scheduler is single-flight and skips audio growth below one timeslice",()=>{
  let state=started();let step=request(state,3000,0);assert.equal(step.effect,"schedule");state=step.state;
  step=request(state,6000,1);assert.equal(step.effect,"transcribe");state=step.state;assert.equal(state.inFlight,true);
  step=request(state,9000,4);assert.equal(step.effect,"schedule");assert.equal(step.state.inFlight,true);
  state=live.transition(state,{type:"success"}).state;assert.equal(state.inFlight,false);
  step=request(state,12000,4);assert.equal(step.effect,"transcribe");
});
test("scheduler stops live requests at sixty seconds even while a request is in flight",()=>{
  let state=request(started(),3000,3).state;
  const step=live.transition(state,{type:"tick",now:60000,chunkCount:60});
  assert.equal(step.state.status,"paused");assert.equal(step.state.reason,"duration");assert.equal(step.effect,"abort");
});
test("scheduler backs off and pauses after three consecutive failures",()=>{
  let state=request(started(),3000,3).state;let step=live.transition(state,{type:"failure"});state=step.state;
  assert.equal(state.nextDelayMs,1000);assert.equal(state.failures,1);
  state=request(state,4000,4).state;step=live.transition(state,{type:"failure"});state=step.state;
  assert.equal(state.nextDelayMs,2000);assert.equal(state.failures,2);
  state=request(state,6000,5).state;step=live.transition(state,{type:"failure"});
  assert.equal(step.state.status,"paused");assert.equal(step.state.reason,"failures");assert.equal(step.effect,"paused");
});
test("confirm and cancel stop scheduling and abort the current live request",()=>{
  for(const type of ["confirm","cancel"]){const state=request(started(),3000,3).state;const step=live.transition(state,{type});
    assert.equal(step.state.status,"stopped");assert.equal(step.state.inFlight,false);assert.equal(step.state.reason,type);assert.equal(step.effect,"abort");}
});
test("transcript planner preserves common prefix and appends grouped words",()=>{
  const plan=live.planTranscriptUpdate("Hello","Hello world, this is live dictation.");
  assert.equal(plan.mode,"append");assert.equal(plan.commonPrefix,5);assert.equal(plan.chunks.join("")," world, this is live dictation.");
  assert.ok(plan.chunks.length<=16);assert.equal(plan.fadeMs,0);
});
test("transcript planner supports Arabic RTL and keeps emoji code points intact",()=>{
  const arabic=live.planTranscriptUpdate("مرحبا","مرحبا بالعالم اليوم");
  assert.equal(arabic.mode,"append");assert.equal(arabic.chunks.join("")," بالعالم اليوم");
  const emoji=live.planTranscriptUpdate("Hello","Hello 👋🌍");
  assert.equal(emoji.mode,"append");assert.equal(emoji.chunks.join("")," 👋🌍");
  const unpaired=Array.from(emoji.chunks.join("")).some(ch=>ch.length===1&&/[\uD800-\uDFFF]/u.test(ch));
  assert.equal(unpaired,false);
});
test("middle corrections use a smooth replacement instead of deleting characters",()=>{
  const plan=live.planTranscriptUpdate("The cat sat","The dog sat");
  assert.equal(plan.mode,"replace");assert.equal(plan.text,"The dog sat");assert.equal(plan.fadeMs,120);
});
test("cleanup clears timers, aborts requests, releases tracks and closes AudioContext",()=>{
  const cleared=[],aborted=[],stopped=[],closed=[],frames=[];
  live.cleanupResources({timers:[1,2],clearTimeoutFn:value=>cleared.push(value),
    abortControllers:[{abort:()=>aborted.push(1)},{abort:()=>aborted.push(2)}],
    stream:{getTracks:()=>[{stop:()=>stopped.push(1)},{stop:()=>stopped.push(2)}]},
    audioContext:{state:"running",close:()=>{closed.push(1);return Promise.resolve();}},
    animationFrame:9,cancelAnimationFrameFn:value=>frames.push(value)});
  assert.deepEqual(cleared,[1,2]);assert.deepEqual(aborted,[1,2]);assert.deepEqual(stopped,[1,2]);
  assert.deepEqual(closed,[1]);assert.deepEqual(frames,[9]);
});
test("app uses rolling MediaRecorder blobs, same-origin live endpoint and resource cleanup",()=>{
  const app=fs.readFileSync(path.join(__dirname,"app.js"),"utf8"),html=fs.readFileSync(path.join(__dirname,"index.html"),"utf8");
  const version=fs.readFileSync(path.join(__dirname,"..","VERSION"),"utf8").trim();
  assert.ok(html.includes(`dictation-live.js?v=${version}`));
  assert.match(app,/mediaRecorder\.start\(1000\)/);
  assert.match(app,/new Blob\(audioChunks\.slice\(\)/);
  assert.match(app,/\/api\/transcribe\?live=1/);
  assert.match(app,/stopDictationLive\("confirm"\)/);assert.match(app,/stopDictationLive\("cancel"\)/);
  assert.match(html,/dictationLivePreview/);assert.match(html,/dir="auto" aria-live="polite"/);
  assert.doesNotMatch(app,/webkitSpeechRecognition|SpeechRecognition/);
  assert.match(app,/window\.addEventListener\("pagehide",\(\)=>\{resetDictation\(false\);stopAssistantSpeech\(\);\}\)/);
});
