"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {seededRandom,fibonacciSphere,samplePrimitives,surfaceArea,validateSpec}=require("./orb-shapes.js");
const box={type:"box",pos:[0,0,0],size:[1,1,1],rot:[0,0,0],color:"#F4D35E"};
test("seeded PRNG and Fibonacci sphere are deterministic",()=>{const a=seededRandom(42),b=seededRandom(42);for(let i=0;i<20;i++)assert.equal(a(),b());assert.deepEqual(fibonacciSphere(128,7),fibonacciSphere(128,7));});
test("Fibonacci sphere returns exactly N bounded points and per-point seeds",()=>{const p=fibonacciSphere(257,99);assert.equal(p.length,257*4);for(let i=0;i<p.length;i+=4){const length=Math.hypot(p[i],p[i+1],p[i+2]);assert.ok(Math.abs(length-1)<1e-5);assert.ok(p[i+3]>=0&&p[i+3]<=1);}});
test("primitive sampler returns exactly N points with stable colours",()=>{const spec={label:"Temple",primitives:[box,{...box,type:"cone",size:[.5,1,.5],color:"#FF4FA3"}]};const a=samplePrimitives(spec,500,12),b=samplePrimitives(spec,500,12);assert.deepEqual(a.positions,b.positions);assert.deepEqual(a.colors,b.colors);assert.equal(a.positions.length,2000);assert.ok(a.colors.some(c=>c.startsWith("#F4D35E")));assert.ok(a.colors.some(c=>c.startsWith("#FF4FA3")));for(let i=0;i<a.positions.length;i++)assert.ok(Number.isFinite(a.positions[i]));});
test("surface-area weights favour larger primitives",()=>{const large={...box,size:[4,4,4]},small={...box,size:[.2,.2,.2],color:"#000000"};const sampled=samplePrimitives({primitives:[large,small]},5000,3);const count=sampled.colors.filter(c=>c.startsWith("#F4D35E")).length;assert.ok(count>4600);assert.ok(surfaceArea(large)>surfaceArea(small));});
test("invalid primitive schemas and excessive primitive counts are rejected",()=>{assert.throws(()=>validateSpec({primitives:[{...box,type:"dragon"}]}),TypeError);assert.throws(()=>validateSpec({primitives:Array(37).fill(box)}),TypeError);assert.throws(()=>samplePrimitives({primitives:[{...box,color:"red"}]},20,1),TypeError);assert.throws(()=>samplePrimitives({primitives:[{...box,pos:[NaN,0,0]}]},20,1),TypeError);assert.throws(()=>fibonacciSphere(-1,1),RangeError);});

function assertBalancedPrefix(points,count){
  let x=0,y=0,z=0;
  let xp=0,xn=0,yp=0,yn=0,zp=0,zn=0;
  for(let i=0;i<count;i++){
    const px=points[i*4],py=points[i*4+1],pz=points[i*4+2];
    x+=px;y+=py;z+=pz;
    if(px>0)xp++;else if(px<0)xn++;
    if(py>0)yp++;else if(py<0)yn++;
    if(pz>0)zp++;else if(pz<0)zn++;
  }
  for(const mean of [x/count,y/count,z/count])assert.ok(Math.abs(mean)<=0.03,"prefix axis mean is balanced");
  for(const side of [xp,xn,yp,yn,zp,zn]){
    const share=side/count;
    assert.ok(share>=0.47&&share<=0.53,"prefix hemisphere share is balanced");
  }
}
test("seeded shuffle keeps 60% and 35% sphere prefixes spatially uniform",()=>{
  const points=fibonacciSphere(48000,424242);
  assert.deepEqual(points,fibonacciSphere(48000,424242));
  assertBalancedPrefix(points,Math.floor(48000*0.60));
  assertBalancedPrefix(points,Math.floor(48000*0.35));
});
test("seeded shuffle keeps primitive-shape target prefixes spatially uniform",()=>{
  const sphere={type:"sphere",pos:[0,0,0],size:[2,2,2],rot:[0,0,0],color:"#8C77FF"};
  const target=samplePrimitives({primitives:[sphere]},48000,24681357).positions;
  assertBalancedPrefix(target,Math.floor(48000*0.60));
  assertBalancedPrefix(target,Math.floor(48000*0.35));
});

test("preserveOrder returns raw sampled targets for the renderer shared sphere permutation",()=>{
 const spec={label:"Temple",primitives:[box]};
 const raw=samplePrimitives(spec,64,123,{preserveOrder:true});
 const shuffled=samplePrimitives(spec,64,123);
 assert.notDeepEqual(raw.positions,shuffled.positions);
 assert.equal(raw.positions.length,shuffled.positions.length);
});
test("requestShapeSketch posts same-origin CSRF and validates successful specs",async()=>{
 const oldFetch=global.fetch,oldWindow=global.window;
 global.window={primesupaCsrfToken:"test-csrf"};
 let captured;
 global.fetch=async(url,options)=>{captured={url,options};return{ok:true,json:async()=>({sketch:{label:"Temple",primitives:[box]}})};};
 try{
  const {requestShapeSketch}=require("./orb-shapes.js");
  const result=await requestShapeSketch("  a   temple ");
  assert.equal(captured.url,"/api/shape-sketch");
  assert.equal(captured.options.credentials,"same-origin");
  assert.equal(captured.options.headers["X-CSRF-Token"],"test-csrf");
  assert.equal(JSON.parse(captured.options.body).prompt,"a temple");
  assert.equal(result.label,"Temple");
 }finally{global.fetch=oldFetch;global.window=oldWindow;}
});
test("requestShapeSketch returns null for invalid and overlong requests",async()=>{
 const oldFetch=global.fetch;let calls=0;
 global.fetch=async()=>{calls++;return{ok:true,json:async()=>({sketch:{label:"bad",primitives:[{type:"dragon"}]}})};};
 try{
  const {requestShapeSketch}=require("./orb-shapes.js");
  assert.equal(await requestShapeSketch("temple"),null);
  assert.equal(await requestShapeSketch("x".repeat(501)),null);
  assert.equal(calls,1);
 }finally{global.fetch=oldFetch;}
});
test("requestShapeSketch aborts after six seconds and returns null",async t=>{
 t.mock.timers.enable({apis:["setTimeout"]});
 const oldFetch=global.fetch;
 global.fetch=(_,options)=>new Promise((resolve,reject)=>{
  options.signal.addEventListener("abort",()=>reject(new Error("aborted")),{once:true});
 });
 try{
  const {requestShapeSketch}=require("./orb-shapes.js");
  const pending=requestShapeSketch("temple");
  t.mock.timers.tick(24000);
  assert.equal(await pending,null);
 }finally{global.fetch=oldFetch;t.mock.timers.reset();}
});

test("image presentation uses the orb only with full motion and WebGL2",()=>{
 const {imagePresentationMode}=require("./orb-shapes.js");
 assert.equal(imagePresentationMode("full",true),"orb");
 assert.equal(imagePresentationMode("reduced",true),"panel");
 assert.equal(imagePresentationMode("off",true),"panel");
 assert.equal(imagePresentationMode("full",false),"panel");
});
test("image aspect ratio reserves the requested canvas shape",()=>{
 const {imageAspectRatioForPrompt}=require("./orb-shapes.js");
 assert.equal(imageAspectRatioForPrompt("create a 16:9 temple image"),"16 / 9");
 assert.equal(imageAspectRatioForPrompt("portrait 9:16 poster"),"9 / 16");
 assert.equal(imageAspectRatioForPrompt("wide landscape"),"16 / 9");
 assert.equal(imageAspectRatioForPrompt("make an image"),"1 / 1");
});
test("image arrival gate supports sketch-first, image-first and no-sketch order",()=>{
 const {createImageArrivalGate}=require("./orb-shapes.js");
 const calls=[];
 const first=createImageArrivalGate(sketch=>calls.push(["sketch",sketch.label]),(image,sketch)=>calls.push(["image",image,sketch?.label||null]));
 assert.equal(first.sketchReady({label:"Temple"}),true);
 assert.equal(first.imageReady("bytes"),true);
 assert.deepEqual(calls,[["sketch","Temple"],["image","bytes","Temple"]]);
 assert.equal(first.sketchReady({label:"late"}),false);
 const secondCalls=[];
 const second=createImageArrivalGate(sketch=>secondCalls.push(["sketch",sketch]),(image,sketch)=>secondCalls.push(["image",image,sketch]));
 second.imageReady("bytes");
 assert.equal(second.sketchReady({label:"late"}),false);
 assert.deepEqual(secondCalls,[["image","bytes",null]]);
 const neverCalls=[];
 const never=createImageArrivalGate(null,(image,sketch)=>neverCalls.push([image,sketch]));
 never.imageReady("bytes");
 assert.deepEqual(neverCalls,[["bytes",null]]);
});
test("image arrival cleanup is idempotent and retry callback runs once",()=>{
 const {createImageArrivalGate,createRetryOnce}=require("./orb-shapes.js");
 let cleaned=0,retried=0;
 const gate=createImageArrivalGate(null,null);
 assert.equal(gate.cleanup(),true);assert.equal(gate.cleanup(),false);
 assert.equal(gate.imageReady("late"),false);cleaned++;
 const retry=createRetryOnce(()=>retried++);
 assert.equal(retry(),true);assert.equal(retry(),false);
 assert.equal(retried,1);assert.equal(cleaned,1);
});

test("fallback silhouettes are normalized and sampled inside the unit cube",()=>{
 const fallback=require("./orb-fallback-shapes.js"),api=require("./orb-shapes.js");
 for(const entry of [...fallback.library,{key:"generic",sketch:fallback.generic}]){
  const normalized=api.normalizeSpec(entry.sketch),bounds=api.specBounds(normalized);
  for(let axis=0;axis<3;axis++){assert.ok(bounds.min[axis]>=-1&&bounds.max[axis]<=1,entry.key);assert.ok(Math.abs((bounds.min[axis]+bounds.max[axis])/2)<1e-8,entry.key+" centered");}
  const sampled=samplePrimitives(entry.sketch,5000,1234,{preserveOrder:true}),min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<sampled.kinds.length;i++){if(sampled.kinds[i]==="dust")continue;for(let axis=0;axis<3;axis++){min[axis]=Math.min(min[axis],sampled.positions[i*4+axis]);max[axis]=Math.max(max[axis],sampled.positions[i*4+axis]);}}
  for(let axis=0;axis<3;axis++){assert.ok(min[axis]>=-1.001&&max[axis]<=1.001,entry.key+" sampled bounds");assert.ok(Math.abs((min[axis]+max[axis])/2)<.2,entry.key+" sampled center");}
 }
});
test("shape sampling allocates 84% surface, 10% volume and 6% dust",()=>{
 const sampled=samplePrimitives({label:"Box",primitives:[box]},1000,77,{preserveOrder:true});
 assert.equal(sampled.kinds.filter(k=>k==="surface").length,840);
 assert.equal(sampled.kinds.filter(k=>k==="volume").length,100);
 assert.equal(sampled.kinds.filter(k=>k==="dust").length,60);
});

test("custom low-poly meshes validate and sample their triangle surfaces",()=>{const mesh={type:"mesh",pos:[0,0,0],size:[1,1,1],rot:[0,0,0],color:"#8C77FF",vertices:[[0,.5,0],[-.5,-.5,-.5],[.5,-.5,-.5],[0,-.5,.5]],triangles:[[0,2,1],[0,1,3],[0,3,2],[1,2,3]]};const spec={label:"Tetrahedron",primitives:[mesh]};assert.doesNotThrow(()=>validateSpec(spec));assert.ok(surfaceArea(mesh)>0);const sampled=samplePrimitives(spec,2048,77,{preserveOrder:true});assert.equal(sampled.positions.length,8192);assert.ok(sampled.positions.every(Number.isFinite));assert.throws(()=>validateSpec({primitives:[{...mesh,triangles:[[0,1,99],[0,1,2],[0,2,3],[1,2,3]]}]}),TypeError);});
test("Morton matching returns deterministic source-index to target-index correspondence",()=>{const api=require("./orb-shapes.js"),a=new Float32Array([-.9,0,0,.9,0,0,0,.9,0,0,-.9,0]),b=new Float32Array([.9,0,0,-.9,0,0,0,-.9,0,0,.9,0]),order=api.matchPointClouds(a,b);assert.equal(order.length,4);assert.deepEqual(order,api.matchPointClouds(a,b));assert.equal(new Set(order).size,4);});

test("shape-only requests fall back to the matching curated subject when remote geometry is unavailable",()=>{
 const fallback=require("./orb-fallback-shapes.js");
 const matched=fallback.matchFallback("Generate me a tample with orbs");
 assert.equal(matched.key,"temple");
 assert.equal(matched.sketch.label,"Temple");
 let scheduled=null,cleared=false,accepted=null;
 const gate=fallback.createSketchFallbackGate(matched.sketch,sketch=>{accepted=sketch;},{
  delayMs:6500,setTimeout:callback=>{scheduled=callback;return 1;},clearTimeout:()=>{cleared=true;}
 });
 assert.equal(gate.state,"waiting");
 assert.equal(gate.unavailable(),true);
 assert.equal(gate.state,"fallback");
 assert.equal(accepted.label,"Temple");
 assert.equal(cleared,true);
 assert.equal(gate.resolve({label:"Late remote",primitives:[box]}),false);
 assert.equal(typeof scheduled,"function");
});
test("explicit Living Orb creation requests are routed to particle geometry",()=>{
 const {isOrbShapeRequest}=require("./orb-shapes.js");
 for(const prompt of ["Generate me a temple with orbs","Make a 3D house using particle orbs","Create a whale with the Living Orb","حوّلها إلى شكل باستخدام الأجرام"])assert.equal(isOrbShapeRequest(prompt),true,prompt);
 assert.equal(isOrbShapeRequest("Generate me a picture of a temple"),false);
 assert.equal(isOrbShapeRequest("Generate a photo of a whale"),false);
 assert.equal(isOrbShapeRequest("Generate me a picture of a temple with orbs"),true);
 assert.equal(isOrbShapeRequest("Generate me a whale"),true);
 assert.equal(isOrbShapeRequest("Generate a temple"),true);
 assert.equal(isOrbShapeRequest("Generate a UML class diagram"),false);
 assert.equal(isOrbShapeRequest("What are orbs?"),false);
});
