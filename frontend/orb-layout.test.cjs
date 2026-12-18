"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {computeSpacerHeight,orbSizeForHost,scrollToPromptTarget,dimSet,rectsIntersect,overlapAlphaScale,createOrbSpacerLifecycle}=require("./orb-layout.js");

test("spacer height reserves the remaining conversation area after composer and header",()=>{
  assert.equal(computeSpacerHeight(900,180,48,220),428);
  assert.equal(computeSpacerHeight(600,180,48,220),128);
  assert.equal(computeSpacerHeight(400,220,64,180),0);
  assert.equal(computeSpacerHeight(900,0,0,0),876);
  assert.equal(computeSpacerHeight(NaN,100,20,30),0);
});

test("orb size is bounded by host height, viewport width and device cap",()=>{
  assert.equal(orbSizeForHost({height:500},1440,false),320);
  assert.equal(orbSizeForHost({height:300},1200,false),234);
  assert.equal(orbSizeForHost({height:500},390,true),240);
  assert.equal(orbSizeForHost({height:100},390,true),78);
  assert.equal(orbSizeForHost({height:500},320,true),224);
});

test("prompt scroll target places the user message at the requested top margin",()=>{
  assert.equal(scrollToPromptTarget(420,100,16),304);
  assert.equal(scrollToPromptTarget(100,100,16),0);
  assert.equal(scrollToPromptTarget(420,100),304);
});

function node(...classes){
  return {className:classes.join(" "),classList:{contains(name){return classes.includes(name);}}};
}
test("dim set excludes newest user message and pending assistant reply",()=>{
  const olderUser=node("message","user"),olderAssistant=node("message","assistant");
  const newestUser=node("message","user"),pending=node("message","assistant","pending");
  assert.deepEqual(dimSet([olderUser,olderAssistant,newestUser,pending]),[olderUser,olderAssistant]);
  assert.deepEqual(dimSet([olderUser,newestUser]),[olderUser]);
  assert.deepEqual(dimSet([olderAssistant,pending]),[olderAssistant]);
  assert.deepEqual(dimSet([]),[]);
});

test("orb spacer lifecycle is idempotent across finish, failure, cancel and chat switch",()=>{
  for(const terminal of ["finish","fail","cancel","chatSwitch"]){
    const lifecycle=createOrbSpacerLifecycle();
    assert.equal(lifecycle.isActive(),false);
    assert.equal(lifecycle.begin(),1);
    assert.equal(lifecycle.begin(),false,"a spacer cannot be duplicated");
    assert.equal(lifecycle.isActive(),true);
    assert.equal(lifecycle[terminal](),true);
    assert.equal(lifecycle.isActive(),false);
    assert.equal(lifecycle[terminal](),false);
    assert.equal(lifecycle.begin(),2,"a later turn can create a fresh spacer");
  }
});

test("orb overlap safety reduces alpha only when content intersects the orb rectangle",()=>{
 const orb={left:100,top:100,right:300,bottom:300};
 assert.equal(rectsIntersect(orb,{left:280,top:150,right:340,bottom:220}),true);
 assert.equal(rectsIntersect(orb,{left:301,top:150,right:340,bottom:220}),false);
 assert.equal(rectsIntersect(orb,{left:100,top:300,right:200,bottom:360}),false);
 assert.equal(overlapAlphaScale(true),0.85);
 assert.equal(overlapAlphaScale(false),1);
});
