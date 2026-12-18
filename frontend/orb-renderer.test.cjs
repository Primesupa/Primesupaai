"use strict";const test=require("node:test"),assert=require("node:assert/strict"),{createOrbRenderer,cleanupOrbExit}=require("./orb.js");function mock(){let id=0;const calls=[],clears=[],g={ARRAY_BUFFER:1,DYNAMIC_DRAW:2,FLOAT:3,VERTEX_SHADER:4,FRAGMENT_SHADER:5,COMPILE_STATUS:6,LINK_STATUS:7,BLEND:8,DEPTH_TEST:9,SRC_ALPHA:10,ONE:11,ONE_MINUS_SRC_ALPHA:12,COLOR_BUFFER_BIT:13,POINTS:14,createShader:()=>({id:++id}),shaderSource(){},compileShader(){},getShaderParameter:()=>true,getShaderInfoLog:()=>"",deleteShader(){},createProgram:()=>({id:++id}),attachShader(){},linkProgram(){},getProgramParameter:()=>true,getProgramInfoLog:()=>"",deleteProgram(){},useProgram(){},createBuffer:()=>({id:++id}),bindBuffer(){},bufferData(){},getAttribLocation:(_,n)=>({aPosSeed:0,aTarget:1,aColor:2}[n]),enableVertexAttribArray(){},vertexAttribPointer(){},getUniformLocation:(_,n)=>n,enable(){},disable(){},blendFunc(){},viewport(){},clearColor(){},clear(){clears.push(true);},uniform1f(){},uniform2f(){},uniformMatrix3fv(){},drawArrays(...a){calls.push(a);},deleteBuffer(){}};g.calls=calls;g.clears=clears;return g;}function canvas(g){const events={};return{getContext:()=>g,getBoundingClientRect:()=>({width:200,height:200,left:0,top:0}),addEventListener:(n,f)=>events[n]=f,removeEventListener:n=>delete events[n],events};}test("mock GL renderer draws and disposes",()=>{const ow=global.window,od=global.document,g=mock(),c=canvas(g);global.window={addEventListener(){},removeEventListener(){}};global.document={addEventListener(){},removeEventListener(){},hidden:false,hasFocus:()=>true};const o=createOrbRenderer(c,{manualRender:true});assert.equal(o.available,true);o.render(16);assert.equal(g.calls.length,1);o.setMorph(.5);o.setTheme(true);o.setPulse(.4);o.setDissolve(.2);o.dispose();global.window=ow;global.document=od;assert.equal(Object.keys(c.events).length,0);});test("reduced motion creates no context",()=>{const c=canvas(mock());let n=0;c.getContext=()=>{n++;};assert.equal(createOrbRenderer(c,{reducedMotion:true}).available,false);assert.equal(n,0);});test("missing WebGL2 returns fallback",()=>{const c=canvas(mock());c.getContext=()=>null;assert.equal(createOrbRenderer(c,{}).reason,"webgl2-unavailable");});
test("stage-area sizing controls density, CSS point size and additive alpha",()=>{
  const {computeOrbSizing}=require("./orb.js");
  function sizedCanvas(width,height,dpr,mobile){
    const mockedCanvas={getBoundingClientRect:()=>({width,height})};
    const bounds=mockedCanvas.getBoundingClientRect();
    return computeOrbSizing(bounds.width*bounds.height,dpr,mobile);
  }
  const compact=sizedCanvas(56,56,2,false);
  const desktop=sizedCanvas(72,72,2,false);
  const large=sizedCanvas(280,280,2,false);
  assert.equal(compact.pointCount,1960);
  assert.equal(desktop.pointCount,3240);
  assert.equal(large.pointCount,48000);
  assert.ok(compact.pointSize>=1&&compact.pointSize<=1.6);
  assert.ok(desktop.pointSize>=1&&desktop.pointSize<=1.6);
  assert.ok(large.pointSize>=1.3&&large.pointSize<=2);
  for(const sizing of [compact,desktop,large]){
    assert.ok(sizing.alphaScale>=0.12&&sizing.alphaScale<=0.9);
    assert.ok(sizing.expectedOverdraw<=4);
    assert.ok(sizing.effectiveOverdraw<=4);
  }
  const phone=sizedCanvas(56,56,3,true);
  assert.equal(phone.pointCount,1960);
  assert.equal(phone.pixelRatio,1.5);
});

test("Jarvis projection keeps the unit-sphere radius in the requested screen range",()=>{
  const {orbScreenRadiusFraction}=require("./orb.js");
  const focal=0.44*3.1;
  const fraction=orbScreenRadiusFraction(focal,3.1);
  assert.ok(fraction>=0.40&&fraction<=0.46);
  assert.ok(Math.abs(fraction-0.44)<1e-9);
});
test("Jarvis stage size follows desktop and phone viewport constraints",()=>{
  const {computeOrbStageSize}=require("./orb.js");
  assert.equal(computeOrbStageSize(1440,900,false),320);
  assert.equal(computeOrbStageSize(1024,600,false),252);
  assert.equal(computeOrbStageSize(390,844,true),240);
  assert.equal(computeOrbStageSize(360,640,true),217);
  assert.equal(computeOrbStageSize(320,568,true),193);
});

test("displacement bound keeps the animated surface inside the canvas",()=>{
  const {maxDisplacedRadius}=require("./orb.js");
  assert.ok(maxDisplacedRadius(0.075)<=0.92);
  assert.ok(maxDisplacedRadius(0.075)>0.85);
  assert.ok(maxDisplacedRadius(0.28)>0.92);
});
test("adaptive quality ignores warm-up and isolated long frames, with desktop floor",()=>{
  const originalWindow=global.window,originalDocument=global.document;
  const g=mock(),c=canvas(g);
  global.window={addEventListener(){},removeEventListener(){}};
  global.document={addEventListener(){},removeEventListener(){},hidden:false,hasFocus:()=>true};
  try{
    const renderer=createOrbRenderer(c,{manualRender:true});
    for(let frame=1;frame<=90;frame++)renderer.render(frame*30);
    assert.equal(renderer.quality,1);
    renderer.render(90*30+150);
    assert.equal(renderer.quality,1);
    for(let frame=1;frame<=60;frame++)renderer.render(90*30+150+frame*30);
    assert.equal(renderer.quality,0.6);
    for(let frame=1;frame<=60;frame++)renderer.render(90*30+150+60*30+frame*30);
    assert.equal(renderer.quality,0.6);
    renderer.dispose();
  }finally{
    global.window=originalWindow;global.document=originalDocument;
  }
});

test("arrival helpers cover the timeline, target mapping and seeded stagger",()=>{
  const {bezierPoint,arrivalTimeline,logoTargetToNdc,pointDelay}=require("./orb.js");
  const p0=[-0.7,0.2],control=[0.1,0.9],target=[0.8,-0.4];
  assert.deepEqual(bezierPoint(0,p0,control,target),p0);
  assert.deepEqual(bezierPoint(1,p0,control,target),target);
  const start=1000;
  assert.equal(arrivalTimeline(start,start).statusOpacity,1);
  assert.equal(arrivalTimeline(start+150,start).statusOpacity,0);
  assert.equal(arrivalTimeline(start+450,start).reveal,true);
  assert.equal(arrivalTimeline(start+800,start).attract,1);
  assert.ok(arrivalTimeline(start+110,start).pulse>0.9);
  assert.equal(arrivalTimeline(start+850,start).pulse,0);
  assert.equal(arrivalTimeline(start+900,start).cleanup,true);
  const ndc=logoTargetToNdc(
    {left:60,top:40,width:20,height:20},
    {left:0,top:0,width:200,height:100,right:200,bottom:100}
  );
  assert.ok(Math.abs(ndc.x+0.3)<1e-9);
  assert.equal(ndc.y,0);
  assert.equal(logoTargetToNdc(
    {left:220,top:40,width:20,height:20},
    {left:0,top:0,width:200,height:100,right:200,bottom:100}
  ),null);
  assert.equal(pointDelay(0),0);
  assert.equal(pointDelay(1),240);
  assert.ok(pointDelay(0.5)>=119&&pointDelay(0.5)<=121);
});
test("arrival cleanup cancels RAF, clears mock GL and releases all nodes/listeners",t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const oldWindow=global.window,oldDocument=global.document;
  const oldRequest=global.requestAnimationFrame,oldCancel=global.cancelAnimationFrame;
  const cancelled=[],windowListeners=new Map(),documentListeners=new Map();
  global.requestAnimationFrame=()=>17;
  global.cancelAnimationFrame=id=>cancelled.push(id);
  global.window={
    addEventListener:(name,fn)=>windowListeners.set(name,fn),
    removeEventListener:(name)=>windowListeners.delete(name)
  };
  global.document={
    addEventListener:(name,fn)=>documentListeners.set(name,fn),
    removeEventListener:(name)=>documentListeners.delete(name),
    hidden:false,hasFocus:()=>true
  };
  const g=mock(),c=canvas(g);
  c.style={transform:"translate3d(20px,20px,0) scale(.08)",opacity:"0"};
  c.hidden=false;c.getAnimations=()=>[{cancel(){c.animationCancelled=true;}}];
  const classes=new Set(["is-active"]);
  c.classList={remove(name){classes.delete(name);},contains(name){return classes.has(name);}};
  c.remove=()=>{c.removed=true;};
  let statusRemoved=false,stageRemoved=false,externalRemoved=false;
  const target={removeEventListener:(name)=>{if(name==="resize")externalRemoved=true;}};
  try{
    const renderer=createOrbRenderer(c,{manualRender:true});
    renderer.start();
    cleanupOrbExit({
      frameId:23,cancelFrame:global.cancelAnimationFrame,renderer,canvas:c,
      status:{remove(){statusRemoved=true;}},stage:{remove(){stageRemoved=true;}},
      listeners:[{target,type:"resize",handler:()=>{}}]
    });
    assert.ok(cancelled.includes(17));
    assert.ok(cancelled.includes(23));
    assert.equal(c.hidden,true);
    assert.equal(c.style.visibility,"hidden");
    assert.equal(c.classList.contains("is-active"),false);
    assert.equal(c.removed,true);
    assert.equal(c.style.transform,"");
    assert.equal(c.style.opacity,"");
    assert.equal(c.animationCancelled,true);
    assert.equal(statusRemoved,true);
    assert.equal(stageRemoved,true);
    assert.equal(externalRemoved,true);
    assert.equal(Object.keys(c.events).length,0);
    assert.equal(windowListeners.size,0);
    assert.equal(documentListeners.size,0);
    assert.ok(g.clears.length>=1,"cleanup clears the WebGL framebuffer");
  }finally{
    global.window=oldWindow;global.document=oldDocument;
    global.requestAnimationFrame=oldRequest;global.cancelAnimationFrame=oldCancel;
  }
});

test("orb host is an in-flow messages spacer while the shared canvas follows a fixed clipped overlay",()=>{
 const fs=require("node:fs"),path=require("node:path");
 const app=fs.readFileSync(path.join(__dirname,"app.js"),"utf8");
 const orbCss=fs.readFileSync(path.join(__dirname,"orb.css"),"utf8");
 const styles=fs.readFileSync(path.join(__dirname,"styles.css"),"utf8");
 assert.match(app,/messages\.append\(spacer\)/);
 assert.match(app,/document\.body\.append\(stage\)/);
 assert.match(app,/activeOrbSpacer\.getBoundingClientRect\(\)/);
 assert.doesNotMatch(app,/conversation\.append\(stage\)/);
 assert.match(orbCss,/\.orb-clip\{[^}]*position:fixed/s);
 assert.match(orbCss,/\.orb-clip\{[^}]*overflow:hidden/s);
 assert.match(orbCss,/\.orb-clip\{[^}]*pointer-events:none/s);
 assert.match(orbCss,/\.orb-spacer\{[^}]*flex:0 0 auto/s);
 assert.match(styles,/\.composer-area\{position:relative;z-index:10\}/);
});

test("light theme uses saturated palette and accounts for the 35% alpha lift",()=>{
 const source=require("node:fs").readFileSync(require("node:path").join(__dirname,"orb.js"),"utf8");
 assert.match(source,/#E0A800/);
 assert.match(source,/#C2185B/);
 assert.match(source,/#2D5BFF/);
 assert.match(source,/min\(0\.95, mix\(0\.55, 0\.95, seed\) \* 1\.35\)/);
 const {computeOrbSizing}=require("./orb.js");
 for(const [w,h,mobile] of [[56,56,true],[72,72,false],[280,280,false],[360,360,false]]){
  const sizing=computeOrbSizing(w*h,2,mobile);
  assert.ok(sizing.effectiveOverdraw<=4);
  assert.ok(sizing.alphaScale>=0.12&&sizing.alphaScale<=0.9);
 }
});
test("light orb core sprite and status text use accessible dark-violet contrast",()=>{
 const app= require("node:fs").readFileSync(require("node:path").join(__dirname,"app.js"),"utf8");
 const css= require("node:fs").readFileSync(require("node:path").join(__dirname,"orb.css"),"utf8");
 assert.match(app,/rgba\(45,34,105,\.075\)/);
 assert.match(css,/:root\[data-theme="light"\] \.orb-status/);
 assert.match(css,/#342545/);
});

test("send scrolls the newest prompt into place, dims only older messages and observes the composer",()=>{
 const fs=require("node:fs"),path=require("node:path");
 const app=fs.readFileSync(path.join(__dirname,"app.js"),"utf8");
 const css=fs.readFileSync(path.join(__dirname,"styles.css"),"utf8");
 assert.match(app,/scrollToPromptTarget/);
 assert.match(app,/messages\.scrollHeight<=messages\.clientHeight/);
 assert.match(app,/new ResizeObserver\(refreshOrbLayout\)/);
 assert.match(app,/activeOrbLayoutObserver\.observe\(messages\)/);
 assert.match(app,/activeOrbLayoutObserver\.observe\(composerArea\)/);
 assert.match(app,/dimSet\(messages\)/);
 assert.match(css,/\.message\.orb-dimmed\{opacity:\.35\}/);
 assert.match(css,/transition:opacity \.25s ease/);
});

test("finish waits for answer reveal, collapses spacer, pauses off-screen and attenuates overlap",()=>{
 const fs=require("node:fs"),path=require("node:path");
 const app=fs.readFileSync(path.join(__dirname,"app.js"),"utf8");
 const orb=fs.readFileSync(path.join(__dirname,"orb.js"),"utf8");
 const css=fs.readFileSync(path.join(__dirname,"orb.css"),"utf8");
 assert.match(app,/timeline\.reveal/);
 assert.match(app,/stopThinkingOrb\(\{reason:"finish"\}\)/);
 assert.match(app,/activeOrbSpacerCollapseTimer=window\.setTimeout/);
 assert.match(app,/spacer\.style\.height="0px"/);
 assert.match(app,/new IntersectionObserver/);
 assert.match(app,/activeOrbRenderer\?\.stop\(\)/);
 assert.match(app,/activeOrbRenderer\?\.start\(\)/);
 assert.match(app,/activeOrbExitStart\+=performance\.now\(\)-activeOrbPauseStarted/);
 assert.match(app,/setAlphaScaleMultiplier/);
 assert.match(orb,/setAlphaScaleMultiplier\(value\)/);
 assert.match(orb,/alphaScale \* alphaScaleMultiplier/);
 assert.match(css,/transition:height \.4s ease/);
 assert.match(css,/overflow-anchor:none/);
 assert.ok(css.includes(':root[data-theme="light"] .orb-fallback-status{color:#342545}'));
});

test("spacer scroll compensation never clamps a negative target and arrival keeps the pending header reference",()=>{
 const fs=require("node:fs"),path=require("node:path");
 const app=fs.readFileSync(path.join(__dirname,"app.js"),"utf8");
 assert.match(app,/if\(nextScrollTop>=0\)messages\.scrollTop=nextScrollTop/);
 assert.match(app,/activeOrbPendingHeader=pending/);
});

test("shape morph controller samples raw targets and uses the sphere shared shuffle",async()=>{
 const {createShapeMorphController}=require("./orb.js");
 const shapes=require("./orb-shapes.js");
 const calls=[];
 const renderer={available:true,pointCount:32,setTargets:(p,c)=>calls.push(["targets",p.length,c.length]),
  setMorph:v=>calls.push(["morph",v]),setDissolve:v=>calls.push(["dissolve",v]),
  setRotationSpeed:v=>calls.push(["speed",v])};
 let time=0,queue=[],next=0;
 const controller=createShapeMorphController(renderer,shapes,{seed:7,now:()=>time,
  requestAnimationFrame:cb=>{queue.push({id:++next,cb});return next;},
  cancelAnimationFrame:id=>{queue=queue.filter(item=>item.id!==id);}});
 const pending=controller.morphToSketch({label:"Temple",primitives:[{type:"box",pos:[0,0,0],size:[1,1,1],rot:[0,0,0],color:"#D45A2A"}]});
 while(queue.length){const item=queue.shift();time+=200;item.cb(time);}
 assert.equal(await pending,true);
 assert.deepEqual(calls[0],["targets",96,96]);
 assert.ok(calls.some(call=>call[0]==="morph"&&call[1]===1));
 assert.ok(calls.some(call=>call[0]==="speed"&&call[1]===.18));
});
test("shape morph controller relaxes over 600ms and dissolves over 700ms",async()=>{
 const {createShapeMorphController}=require("./orb.js");
 const shapes=require("./orb-shapes.js");
 const calls=[];const renderer={available:true,pointCount:16,setTargets(){},setMorph:v=>calls.push(["m",v]),
  setDissolve:v=>calls.push(["d",v]),setRotationSpeed(){}};
 let time=0,queue=[],id=0;
 const controller=createShapeMorphController(renderer,shapes,{now:()=>time,
  requestAnimationFrame:cb=>{queue.push({id:++id,cb});return id;},cancelAnimationFrame:n=>{queue=queue.filter(x=>x.id!==n);}});
 const run=promise=>{while(queue.length){const item=queue.shift();time+=100;item.cb(time);}return promise;};
 const sketch={label:"Temple",primitives:[{type:"box",pos:[0,0,0],size:[1,1,1],rot:[0,0,0],color:"#D45A2A"}]};
 assert.equal(await run(controller.morphToSketch(sketch)),true);
 assert.equal(await run(controller.relax()),true);
 assert.ok(calls.some(call=>call[0]==="m"&&call[1]===0));
 assert.equal(await run(controller.morphToSketch(sketch)),true);
 assert.equal(await run(controller.reveal()),true);
 assert.ok(calls.some(call=>call[0]==="d"&&call[1]===1));
 controller.dispose();
});
test("shape morph controller cancellation stops an in-flight morph",async()=>{
 const {createShapeMorphController}=require("./orb.js");
 const shapes=require("./orb-shapes.js");
 const calls=[];const renderer={available:true,pointCount:8,setTargets(){},setMorph:v=>calls.push(v),
  setDissolve(){},setRotationSpeed(){}};
 let time=0,queue=[],id=0;
 const controller=createShapeMorphController(renderer,shapes,{now:()=>time,
  requestAnimationFrame:cb=>{queue.push({id:++id,cb});return id;},cancelAnimationFrame:n=>{queue=queue.filter(x=>x.id!==n);}});
 const pending=controller.morphToSketch({label:"Temple",primitives:[{type:"box",pos:[0,0,0],size:[1,1,1],rot:[0,0,0],color:"#D45A2A"}]});
 const first=queue.shift();time+=250;first.cb(time);controller.cancel();
 assert.equal(await pending,false);assert.equal(queue.length,0);
});

test("holding cancels any in-flight morph and locks the target without stopping animation",async()=>{
 const {createShapeMorphController}=require("./orb.js");
 const shapes=require("./orb-shapes.js");
 const calls=[];const renderer={available:true,pointCount:8,setTargets(){},setMorph:v=>calls.push(["m",v]),
  setDissolve(){},setRotationSpeed(){},setPulse(){}};
 let time=0,queue=[],id=0;
 const controller=createShapeMorphController(renderer,shapes,{now:()=>time,
  requestAnimationFrame:cb=>{queue.push({id:++id,cb});return id;},cancelAnimationFrame:n=>{queue=queue.filter(x=>x.id!==n);}});
 const pending=controller.morphToSketch({label:"Temple",primitives:[{type:"box",pos:[0,0,0],size:[1,1,1],rot:[0,0,0],color:"#D45A2A"}]});
 const first=queue.shift();time+=200;first.cb(time);
 controller.hold();
 assert.equal(await pending,false);
 assert.equal(controller.morph,1);
 assert.ok(calls.some(call=>call[0]==="m"&&call[1]===1));
 assert.equal(queue.length,0);
 controller.dispose();
});

test("shape hold increases point size by 1.2x and resets on reveal or relax",async()=>{
 const {createShapeMorphController}=require("./orb.js"),shapes=require("./orb-shapes.js"),sizes=[];
 const renderer={available:true,pointCount:8,setTargets(){},setMorph(){},setDissolve(){},setRotationSpeed(){},setPointSizeMultiplier:v=>sizes.push(v)};
 let time=0,queue=[],id=0;
 const controller=createShapeMorphController(renderer,shapes,{now:()=>time,requestAnimationFrame:cb=>{queue.push({id:++id,cb});return id;},cancelAnimationFrame:n=>{queue=queue.filter(x=>x.id!==n);}});
 const run=promise=>{while(queue.length){const item=queue.shift();time+=200;item.cb(time);}return promise;};
 const sketch={label:"Temple",primitives:[{type:"box",pos:[0,0,0],size:[1,1,1],rot:[0,0,0],color:"#D45A2A"}]};
 assert.equal(await run(controller.morphToSketch(sketch)),true);controller.hold();assert.equal(sizes.at(-1),1.2);
 await run(controller.reveal());assert.equal(sizes.at(-1),1);
 await run(controller.morphToSketch(sketch));controller.hold();await run(controller.relax());assert.equal(sizes.at(-1),1);
 controller.dispose();
});

test("shape morph matches a new target cloud to current particle positions",async()=>{const {createShapeMorphController}=require("./orb.js"),shapes=require("./orb-shapes.js"),source=new Float32Array([-.8,0,0,.8,0,0,0,.8,0,0,-.8,0,.4,.4,0,-.4,-.4,0,.4,-.4,0,-.4,.4,0]);let captured=null;const renderer={available:true,pointCount:8,getCurrentPositions:()=>source.slice(),setTargets:(...args)=>captured=args,setMorph(){},setDissolve(){},setRotationSpeed(){},setPointSizeMultiplier(){}};const controller=createShapeMorphController(renderer,shapes,{requestAnimationFrame:()=>1,cancelAnimationFrame(){}});const pending=controller.morphToSketch({label:"Temple",primitives:[{type:"box",pos:[0,0,0],size:[1,1,1],rot:[0,0,0],color:"#D45A2A"}]});assert.equal(captured.length,3);assert.deepEqual(captured[2],source);assert.equal(captured[0].length,source.length);controller.cancel();assert.equal(await pending,false);controller.dispose();});
