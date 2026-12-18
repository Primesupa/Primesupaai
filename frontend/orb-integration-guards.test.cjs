"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const js = fs.readFileSync(path.join(__dirname, "orb.js"), "utf8");
const version = fs.readFileSync(path.join(__dirname, "..", "VERSION"), "utf8").trim();

test("orb assets use the current VERSION and no inline handlers", () => {
  assert.match(version, /^\d+\.\d+\.\d+$/);
  assert.ok(html.includes(`href="/orb.css?v=${version}"`), "orb.css cache version must match VERSION");
  assert.ok(html.includes(`src="/orb.js?v=${version}"`), "orb.js cache version must match VERSION");
  assert.doesNotMatch(html, /<[^>]+\son[a-z]+\s*=/i);
});

test("single WebGL2 creation site and no render-loop array allocations", () => {
  assert.equal((js.match(/getContext\("webgl2"/g) || []).length, 1);
  const drawStart = js.indexOf("function draw(");
  const stopStart = js.indexOf("function stop()", drawStart);
  assert.ok(drawStart >= 0 && stopStart > drawStart, "renderer loop boundaries must exist");
  const draw = js.slice(drawStart, stopStart);
  assert.doesNotMatch(draw, /new (?:Float32Array|Array)\s*\(/);
  assert.doesNotMatch(js, /\beval\s*\(|new Function\s*\(/);
});

test("orb density and alpha are sized from stage area",()=>{
  assert.match(fs.readFileSync(path.join(__dirname,"orb.js"),"utf8"),/uniform float uAlphaScale/);
  assert.match(jsForGuard(),/computeOrbSizing/);
});
function jsForGuard(){
  return fs.readFileSync(path.join(__dirname,"orb.js"),"utf8");
}

test("orb layout asset is versioned and spacer/clip layering remains non-interactive",()=>{
  assert.ok(html.includes(`src="/orb-layout.js?v=${version}"`),"orb-layout.js cache version must match VERSION");
  const css=fs.readFileSync(path.join(__dirname,"orb.css"),"utf8");
  const clip=css.match(/\.orb-clip\s*\{([^}]*)\}/);
  const spacer=css.match(/\.orb-spacer\s*\{([^}]*)\}/);
  assert.ok(clip,"fixed clip wrapper rule exists");
  assert.ok(spacer,"in-flow spacer rule exists");
  assert.match(clip[1],/position\s*:\s*fixed/);
  assert.match(clip[1],/overflow\s*:\s*hidden/);
  assert.match(clip[1],/pointer-events\s*:\s*none/);
  assert.match(spacer[1],/flex\s*:\s*0 0 auto/);
});

test("shader arrival replaces canvas flight and resolves the rendered assistant logo",()=>{
  const app=fs.readFileSync(path.join(__dirname,"app.js"),"utf8");
  const start=app.indexOf("function finishThinkingOrb");
  const end=app.indexOf("function refreshThinkingOrbPreference",start);
  assert.ok(start>=0&&end>start,"arrival lifecycle exists");
  const finish=app.slice(start,end);
  assert.match(finish,/arrivalTimeline/);
  assert.match(finish,/logoTargetToNdc/);
  assert.match(finish,/querySelector\("\.assistant-message-mark"\)/);
  assert.match(finish,/revealAssistantAnswer/);
  assert.doesNotMatch(finish,/canvas\.animate\(/);
  assert.match(js,/uniform float uAttract/);
  assert.match(js,/uniform vec2 uAttractTarget/);
  assert.match(js,/vec2 bezier =/);
  assert.match(js,/mix\(1\.0, 0\.4, arrivalTail\)/);
  const css=fs.readFileSync(path.join(__dirname,"orb.css"),"utf8");
  assert.match(css,/\.orb-canvas\s*\{[^}]*position:absolute/s);
  assert.match(css,/\.orb-canvas\s*\{[^}]*width:100%;height:100%/s);
  const styles=fs.readFileSync(path.join(__dirname,"styles.css"),"utf8");
  assert.match(styles,/message-meta\.is-orb-arrival::before/);
  assert.match(styles,/message-meta\.is-orb-arrival::after/);
});

test("renderer shuffles every per-point attribute and removes canvas filters",()=>{
  assert.match(js,/seededPermutation\(maxPointCount/);
  assert.match(js,/positions = permutePointAttributes\(positions, 4, permutation\)/);
  assert.match(js,/targets = permutePointAttributes\(targets, 3, permutation\)/);
  assert.match(js,/colors = permutePointAttributes\(colors, 3, permutation\)/);
  assert.match(js,/permutePointAttributes\(pointData, 3, permutation, pointCount\)/);
  const css=fs.readFileSync(path.join(__dirname,"orb.css"),"utf8");
  assert.doesNotMatch(css,/drop-shadow\(/);
});
test("adaptive quality has warm-up and a desktop quality floor",()=>{
  assert.match(js,/warmupFrames < 90/);
  assert.match(js,/rawDelta <= 100/);
  assert.match(js,/Math\.max\(mobile \? 0\.35 : 0\.6/);
  assert.match(js,/Math\.pow\(1 \/ quality, 0\.35\)/);
  assert.match(js,/Math\.pow\(1 \/ quality, 0\.5\)/);
});

test("image creation uses a reserved orb slot with the old panel as the capability fallback",()=>{
  const app=fs.readFileSync(path.join(__dirname,"app.js"),"utf8");
  const shapes=fs.readFileSync(path.join(__dirname,"orb-shapes.js"),"utf8");
  const css=fs.readFileSync(path.join(__dirname,"orb.css"),"utf8");
  assert.match(app,/createImageOrbPanel/);
  assert.match(app,/requestShapeSketch\(messageText,sketchPanel\.signal\)/);
  assert.match(app,/startThinkingOrb\(pending,userMessage,imageOrbPanel\)/);
  assert.match(app,/imageOrbPanel&&!orbStarted/);
  assert.match(app,/createImageGenerationPanel\(messageText,retryImageGeneration\)/);
  assert.match(app,/imageAspectRatioForPrompt\(prompt\)/);
  assert.match(css,/\.image-orb-slot\s*\{[^}]*width:min\(520px,100%\)/s);
  assert.match(shapes,/function imagePresentationMode/);
});
test("image reveal and cleanup preserve the slot until the image is promoted",()=>{
  const app=fs.readFileSync(path.join(__dirname,"app.js"),"utf8");
  assert.match(app,/image\.style\.filter="blur\(18px\)"/);
  assert.match(app,/morphController\?\.reveal/);
  assert.match(app,/stopThinkingOrb\(\{reason:"finish",keepSpacer:true\}\)/);
  assert.match(app,/activeOrbDimmedMessages\.forEach\(message=>message\.classList\.remove\("orb-dimmed"\)\)/);
  assert.match(app,/sharedOrbCanvas\?\.remove\(\)/);
  assert.match(app,/activeImageOrbPanel=null;imagePanel\?\.dispose/);
});

test("Living Orb polish keeps emissive rim, six-percent dust and breathing active",()=>{
  const shapes=fs.readFileSync(path.join(__dirname,"orb-shapes.js"),"utf8");
  assert.match(js,/vec3 emissiveRim = gradient \* fresnelRim/);
  assert.match(js,/1\.0 \+ 0\.02 \* sin\(uTime \* 1\.7\)/);
  assert.match(shapes,/Math\.round\(count\*\.06\)/);
  assert.match(js,/float shimmer = .*0\.012/);
  assert.match(js,/float noiseFade = 1\.0 - uMorph \* 0\.985/);
});
test("image status sequence and morph lock watchdog are provider-neutral",()=>{
  const app=fs.readFileSync(path.join(__dirname,"app.js"),"utf8");
  assert.match(app,/Understanding your request…/);
  assert.match(app,/Shaping a /);
  assert.match(app,/Creating your image…/);
  assert.match(app,/},2500\)/);
  assert.match(app,/lockRipple\(\)/);
  const start=app.indexOf("function createImageOrbPanel");
  const end=app.indexOf("function preloadGeneratedImage",start);
  assert.ok(start>=0&&end>start);
  assert.doesNotMatch(app.slice(start,end),/Gemini|Cloudflare|OpenAI|provider name/i);
});
test("help center includes the 1.4.0 Living Orb release note",()=>{
  const content=fs.readFileSync(path.join(__dirname,"help-content.js"),"utf8");
  const help=fs.readFileSync(path.join(__dirname,"help.html"),"utf8");
  assert.match(content,/2026-12-18/);
  assert.match(content,/Living Orb image creation/);
  assert.match(content,/point-cloud silhouette/);
  assert.ok(help.includes(`help-content.js?v=${version}`),"help-content cache version must match VERSION");
});

test("shape-only Living Orb slot is connected before renderer layout",()=>{
  const app=fs.readFileSync(path.join(__dirname,"app.js"),"utf8");
  const pendingMount=app.indexOf("messages.append(pending);");
  const shapeSlot=app.indexOf("if(orbShapeOnly&&imageOrbPanel)pending.append(imageOrbPanel.element);",pendingMount);
  const rendererStart=app.indexOf("const orbStarted=startThinkingOrb(pending,userMessage,imageOrbPanel);",pendingMount);
  assert.ok(pendingMount>=0,"pending assistant message is mounted");
  assert.ok(shapeSlot>pendingMount,"shape-only panel is attached to the live message");
  assert.ok(rendererStart>shapeSlot,"renderer starts only after the shape panel is connected");
});
