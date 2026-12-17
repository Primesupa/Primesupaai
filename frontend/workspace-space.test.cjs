"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const api=require("./workspace-space.js");
const source=fs.readFileSync(path.join(__dirname,"workspace-space.js"),"utf8");
function makeRuntime({reduced=false,hidden=false}={}){
 const queue=new Map();let nextId=0,gradients=0,cancelled=[];
 const gradient={addColorStop(){}};
 const drawImages=[];const context={globalAlpha:1,save(){},restore(){},setTransform(){},clearRect(){},translate(){},rotate(){},scale(){},drawImage(...args){drawImages.push({alpha:this.globalAlpha,args});},createRadialGradient(){gradients++;return gradient;},createLinearGradient(){gradients++;return{addColorStop(){}};},fillRect(){},beginPath(){},arc(){},fill(){},stroke(){},moveTo(){},lineTo(){}};
 const makeCanvas=()=>({width:0,height:0,style:{},className:"",setAttribute(){},getContext(){return context;},remove(){this.removed=true;}});
 const canvas=makeCanvas(),listeners={};
 const document={hidden,documentElement:{dataset:{theme:"dark"}},createElement:makeCanvas,addEventListener(type,fn){(listeners[type]??=[]).push(fn);},removeEventListener(){},dispatch(type){for(const fn of listeners[type]||[])fn();}};
 const media={matches:reduced,addEventListener(){},removeEventListener(){},addListener(){}};let observer=null;
 const window={innerWidth:1280,innerHeight:800,devicePixelRatio:2,performance:{now:()=>1000},matchMedia:()=>media,MutationObserver:class{constructor(callback){observer={callback};}observe(){}disconnect(){}},addEventListener(type,fn){(listeners["window:"+type]??=[]).push(fn);},removeEventListener(){},requestAnimationFrame(fn){const id=++nextId;queue.set(id,fn);return id;},cancelAnimationFrame(id){cancelled.push(id);queue.delete(id);},setTimeout(fn){fn();return 1;},clearTimeout(){}};
 const instance=api.createUniverse({window,document,canvas,context,media,now:()=>1000,seed:12345});
 return{instance,queue,window,document,media,canvas,drawImages,themeChanged(){observer?.callback();},get gradients(){return gradients;},cancelled};
}
test("seeded star positions remain stable across a debounced viewport resize",()=>{
 const env=makeRuntime();const before=env.instance.getStars();env.window.innerWidth=1440;env.window.innerHeight=900;env.instance.resize();const after=env.instance.getStars();
 for(const layer of ["far","mid","near"]){assert.deepEqual(after[layer].slice(0,Math.min(before[layer].length,after[layer].length)).map(({x,y})=>[x,y]),before[layer].slice(0,Math.min(before[layer].length,after[layer].length)).map(({x,y})=>[x,y]));}
 assert.equal(env.instance.getState().dpr,1.5);
});
test("static gradients are pre-rendered and comet tail gradients are created once per comet",()=>{
 const env=makeRuntime();const initial=env.gradients;
 env.instance.drawFrame(20000,false);
 const afterCometStart=env.gradients;
 assert.equal(afterCometStart,initial+1,"a comet should create exactly one offscreen tail gradient");
 env.instance.drawFrame(20016,false);env.instance.drawFrame(20032,false);
 assert.equal(env.gradients,afterCometStart,"subsequent comet frames must reuse the sprite without creating gradients");
 const cometDraw=source.slice(source.indexOf("function drawComet"),source.indexOf("function draw(timestamp"));
 assert.doesNotMatch(cometDraw,/createLinearGradient/,"the per-frame comet path must not create gradients");
 assert.match(source,/function makeCometSprite\(\)/);
 assert.match(source,/nextAt:timestamp\+random\(7000,16000\)/);
});
test("animation pauses when the document becomes hidden and resumes visibly",()=>{
 const env=makeRuntime();assert.equal(env.queue.size,1);env.document.hidden=true;env.document.dispatch("visibilitychange");assert.equal(env.queue.size,0);assert.ok(env.cancelled.length>0);env.document.hidden=false;env.document.dispatch("visibilitychange");assert.equal(env.queue.size,1);
});
test("reduced motion paints one static frame and schedules no animation frame",()=>{
 const env=makeRuntime({reduced:true});assert.equal(env.queue.size,0);assert.equal(env.instance.getState().running,false);
});
test("theme changes crossfade the old and new pre-rendered skies over 350ms",()=>{
 const env=makeRuntime();env.document.documentElement.dataset.theme="light";env.themeChanged();
 env.drawImages.length=0;env.instance.drawFrame(1000,false);
 assert.ok(env.drawImages[0].alpha>.8,"the old sky starts fully visible");
 assert.equal(env.drawImages[1].alpha,0,"the new sky starts transparent");
 env.drawImages.length=0;env.instance.drawFrame(1175,false);
 assert.ok(Math.abs(env.drawImages[0].alpha-.44)<.02,"the old sky fades halfway at 175ms");
 assert.ok(Math.abs(env.drawImages[1].alpha-.38)<.02,"the new sky fades in halfway at 175ms");
 env.drawImages.length=0;env.instance.drawFrame(1350,false);
 assert.equal(env.drawImages[0].alpha,0,"the old sky is fully faded at 350ms");
 assert.ok(Math.abs(env.drawImages[1].alpha-.76)<.02,"the new sky is fully visible at 350ms");
});
test("background animation Full, Reduced and Off modes apply live",()=>{
 const env=makeRuntime();const full=env.instance.getState().starCounts;const fullCount=full.far+full.mid+full.near;
 assert.equal(env.instance.getState().motionMode,"full");
 const initialGradients=env.gradients;
 assert.equal(env.instance.setMotionMode("reduced"),true);
 const reduced=env.instance.getState().starCounts;
 assert.equal(env.instance.getState().motionMode,"reduced");
 assert.ok(reduced.far+reduced.mid+reduced.near<fullCount,"Reduced uses fewer stars");
 env.instance.drawFrame(20000,false);
 assert.equal(env.gradients,initialGradients,"Reduced does not create shooting-star sprites");
 assert.equal(env.queue.size,1,"Reduced keeps the ambient background loop");
 assert.equal(env.instance.setMotionMode("off"),true);
 assert.equal(env.instance.getState().running,false);
 assert.equal(env.queue.size,0,"Off cancels the animation frame loop");
 env.instance.drawFrame(40000,false);
 assert.equal(env.gradients,initialGradients,"Off does not create shooting stars");
 assert.equal(env.instance.setMotionMode("full"),true);
 assert.equal(env.instance.getState().motionMode,"full");
 assert.equal(env.queue.size,1,"Full resumes the animation loop live");
 const restored=env.instance.getState().starCounts;
 assert.equal(restored.far+restored.mid+restored.near,fullCount);
});
test("Reduced and Off modes suppress the falling-star reply effect",async()=>{
 const win={matchMedia:()=>({matches:false})},doc={hidden:false},media={matches:false};
 api.setMotionMode("reduced");assert.equal(await api.arriveAt(null,{window:win,document:doc,media}),false);
 api.setMotionMode("off");assert.equal(await api.arriveAt(null,{window:win,document:doc,media}),false);
 api.setMotionMode("full");
});
test("Off clears an in-progress theme crossfade and Reduced discards an active comet",()=>{
 const env=makeRuntime();
 env.document.documentElement.dataset.theme="light";env.themeChanged();env.drawImages.length=0;
 env.instance.setMotionMode("off");
 const skyLayers=env.drawImages.filter(item=>item.args[0]?.width===1280&&item.args[0]?.height===800);
 assert.equal(skyLayers.length,1,"Off must paint one static sky, not freeze a partially crossfaded pair");
 env.instance.setMotionMode("full");
 env.drawImages.length=0;env.instance.drawFrame(20000,false);
 assert.ok(env.drawImages.some(item=>item.args[0]?.width===128&&item.args[0]?.height===8),"Full starts a comet sprite");
 env.instance.setMotionMode("reduced");env.instance.setMotionMode("full");
 env.drawImages.length=0;env.instance.drawFrame(1001,false);
 assert.equal(env.drawImages.some(item=>item.args[0]?.width===128&&item.args[0]?.height===8),false,"a comet from before Reduced must not reappear after Full is restored");
});
test("frame delta is clamped to 50ms regardless of a long scheduling pause",()=>{
 const env=makeRuntime();const before=env.instance.getStars().far[0].x;env.instance.drawFrame(1000,false);env.instance.drawFrame(3000,false);const after=env.instance.getStars().far[0].x;const moved=(before-after+1)%1;assert.ok(moved<.001,"a two-second gap must advance no more than a 50ms frame");
});
test("arrival burst precedes the delayed logo pulse and finish removes listeners and every temporary node",async()=>{
 const nodes=[],cancelledAnimations=[],animationCalls=[];
 const makeNode=()=>{const node={style:{setProperty(){}},children:[],isConnected:true,removed:false,className:"",setAttribute(){},append(...items){this.children.push(...items);for(const item of items)item.parentElement=this;},remove(){this.removed=true;this.isConnected=false;if(this.parentElement){const i=this.parentElement.children.indexOf(this);if(i>=0)this.parentElement.children.splice(i,1);}},animate(frames,options){const animation={frames,options,finished:Promise.resolve(),cancel(){cancelledAnimations.push(this);}};animationCalls.push({node:this,frames,options,animation});return animation;},getBoundingClientRect(){return{left:100,top:120,right:600,bottom:420,width:500,height:300};},closest(){return this;},querySelectorAll(){return[];}};nodes.push(node);return node;};
 const body={children:[],append(node){this.children.push(node);node.parentElement=this;}};
 const listeners={};const document={hidden:false,body,createElement:makeNode,addEventListener(type,fn){(listeners[type]??=[]).push(fn);},removeEventListener(type,fn){listeners[type]=(listeners[type]||[]).filter(item=>item!==fn);},dispatch(type){for(const fn of [...(listeners[type]||[])])fn();}};
 const window={innerWidth:1000,innerHeight:800,matchMedia:()=>({matches:false}),addEventListener(){},removeEventListener(){},IntersectionObserver:null};
 const target=makeNode();target.closest=()=>target;const textNode=makeNode();textNode.className="message-copy";textNode.getBoundingClientRect=()=>({left:200,top:220,right:500,bottom:300,width:300,height:80});target.querySelectorAll=()=>[textNode];
 const result=await api.arriveAt(target,{window,document,media:{matches:false}});
 assert.equal(result,true);
 assert.equal(body.children.length,0);
 assert.ok(nodes.some(node=>node.removed));
 assert.equal((listeners.visibilitychange||[]).length,0,"finish must remove its visibilitychange listener");
 const comet=animationCalls.find(call=>call.node.className==="cosmic-arrival-comet");
 assert.ok(comet,"the comet animation must cross the message");
 assert.equal(comet.options.duration,1000);
 assert.equal(comet.options.easing,"cubic-bezier(.42,0,.58,1)");
 assert.ok(comet.frames.every(frame=>frame.transform.includes("rotate(30deg)")),"the comet path must enter at 30 degrees");
 const highlights=animationCalls.filter(call=>call.node.className==="cosmic-arrival-highlight");
 assert.equal(highlights.length,1,"text crossed by the comet receives one temporary highlight");
 assert.equal(highlights[0].options.duration,180);
 assert.ok(highlights[0].frames.every(frame=>Object.keys(frame).every(key=>key==="opacity"||key==="offset")),"text highlight animates opacity only; offset controls timing");
 const particles=animationCalls.filter(call=>call.node.className==="cosmic-arrival-particle");
 assert.equal(particles.length,12,"the burst must create 10–16 particles");
 assert.ok(particles.every(call=>call.options.duration===450),"particle burst should last about 450ms");
 const pulse=animationCalls.find(call=>call.node===target&&call.options.delay===120);
 assert.ok(pulse,"logo pulse must begin about 120ms after the burst starts");
 assert.equal(pulse.options.duration,420);
 assert.ok(cancelledAnimations.length>=15,"finish must cancel comet, wake, highlight, pulse and particle animations");
 const before=nodes.length;const noMotion=await api.arriveAt(target,{window,document,media:{matches:true}});assert.equal(noMotion,false);assert.equal(nodes.length,before);
});
test("browser mount exposes the supported PrimesupaSpace controls",()=>{
 assert.match(source,/win\.PrimesupaSpace=/);assert.match(source,/arriveAt:/);assert.match(source,/pause:/);assert.match(source,/resume:/);
 const starDraw=source.slice(source.indexOf("function drawStars"),source.indexOf("function drawComet"));
 assert.doesNotMatch(starDraw,/createRadialGradient/);
});


test("mobile arrival stays clear of the topbar and fixed composer",async()=>{
 const nodes=[],calls=[];
 const makeNode=()=>{const node={style:{setProperty(){}},children:[],isConnected:true,removed:false,className:"",setAttribute(){},append(...items){this.children.push(...items);for(const item of items)item.parentElement=this;},remove(){this.removed=true;this.isConnected=false;if(this.parentElement){const i=this.parentElement.children.indexOf(this);if(i>=0)this.parentElement.children.splice(i,1);}},animate(frames,options){const animation={frames,options,finished:Promise.resolve(),cancel(){}};calls.push({node:this,frames,options,animation});return animation;},getBoundingClientRect(){return{left:20,top:180,right:370,bottom:420,width:350,height:240};},closest(){return this;},querySelectorAll(){return[];}};nodes.push(node);return node;};
 const body={children:[],append(node){this.children.push(node);node.parentElement=this;}};
 const listeners={};
 const document={hidden:false,body,createElement:makeNode,querySelector(selector){if(selector===".composer-area")return{getBoundingClientRect:()=>({top:720})};if(selector===".topbar")return{getBoundingClientRect:()=>({bottom:56})};return null;},addEventListener(type,fn){(listeners[type]??=[]).push(fn);},removeEventListener(type,fn){listeners[type]=(listeners[type]||[]).filter(item=>item!==fn);}};
 const window={innerWidth:390,innerHeight:844,matchMedia:()=>({matches:false}),addEventListener(){},removeEventListener(){}};
 const target=makeNode();target.closest=()=>target;target.querySelectorAll=()=>[];
 assert.equal(await api.arriveAt(target,{window,document,media:{matches:false}}),true);
 const comet=calls.find(call=>call.node.className==="cosmic-arrival-comet");
 assert.ok(comet);assert.ok(comet.frames.every(frame=>frame.transform.includes("rotate(0deg)")),"mobile comet path must remain horizontal");
 assert.equal(body.children.length,0,"arrival overlay is cleaned up after its animation");
});

test("mobile arrival skips a message that reaches into the composer dock",async()=>{
 const body={children:[],append(node){this.children.push(node);}};
 const document={hidden:false,body,createElement(){throw new Error("must not create an overlay for an obscured message");},querySelector(selector){if(selector===".composer-area")return{getBoundingClientRect:()=>({top:700})};if(selector===".topbar")return{getBoundingClientRect:()=>({bottom:56})};return null;}};
 const window={innerWidth:390,innerHeight:844,matchMedia:()=>({matches:false})};
 const target={isConnected:true,animate(){throw new Error("an obscured mobile message must be skipped before animation");},closest(){return this;},getBoundingClientRect(){return{left:20,top:500,right:370,bottom:710,width:350,height:210};}};
 assert.equal(await api.arriveAt(target,{window,document,media:{matches:false}}),false);
 assert.equal(body.children.length,0);
});
