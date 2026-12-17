"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=__dirname;
const space=fs.readFileSync(path.join(root,"workspace-space.js"),"utf8");
const app=fs.readFileSync(path.join(root,"app.js"),"utf8");
const css=fs.readFileSync(path.join(root,"styles.css"),"utf8");
const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
test("workspace universe has layered motion, restrained comets and reduced-motion handling",()=>{
 assert.match(html,/workspace-space__dust/);assert.match(html,/workspace-space__comets/);
 assert.match(css,/@keyframes workspaceDustDrift/);assert.match(css,/@keyframes workspaceCometOne/);assert.match(css,/@keyframes workspaceCometTwo/);
 assert.match(css,/@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.workspace-space__dust[\s\S]*?animation:none/);
});
test("assistant response arrival launches a guarded star toward the Primesupa mark",()=>{
 assert.match(space,/window\.PrimesupaWorkspaceSpace=\{arriveAt\}/);assert.match(space,/function arriveAt\(target\)/);
 assert.match(space,/media\.matches\|\|document\.hidden/);assert.match(space,/animation\.finished\.then\(finish,finish\)/);
 assert.match(app,/await window\.PrimesupaWorkspaceSpace\?\.arriveAt\(pending\.querySelector\("\.assistant-message-mark"\)\)/);
 assert.match(app,/assistantMessage\.classList\.add\("cosmic-response-enter"\)/);
 assert.match(css,/\.cosmic-arrival-star:before/);assert.match(css,/@keyframes cosmicLogoImpact/);assert.match(css,/@keyframes cosmicResponseEnter/);
});

test("the visible chat backdrop mounts a continuously moving universe canvas",()=>{
 assert.match(space,/function mountUniverseCanvas\(\)/);
 assert.match(space,/canvas\.className="workspace-space__canvas"/);
 assert.match(space,/drawNebula\(now\/1000\);drawStars/);
 assert.match(space,/requestAnimationFrame\(draw\)/);
 assert.match(space,/if\(document\.hidden\)return/);
 assert.match(css,/\.main-panel,\s*\.workspace\s*\{\s*background:\s*transparent\s*!important/s);
 assert.match(css,/\.workspace-space__canvas\s*\{/);
});

test("the universe canvas mounts and paints animated frames in a browser-like runtime",()=>{
 const vm=require("node:vm");
 const queued=[];let paintCalls=0;
 const gradient={addColorStop(){}};
 const context={
  setTransform(){},clearRect(){},createRadialGradient(){return gradient},createLinearGradient(){return gradient},
  fillRect(){paintCalls+=1},beginPath(){},arc(){},fill(){paintCalls+=1},stroke(){},moveTo(){},lineTo(){}
 };
 const canvas={className:"",style:{},setAttribute(){},getContext(){return context},remove(){}};
 const host={canvas:null,querySelector(){return null},append(node){this.canvas=node}};
 const document={
  hidden:false,documentElement:{dataset:{theme:"dark"}},
  querySelector(selector){return selector===".workspace-space"?host:null},
  querySelectorAll(){return []},createElement(){return canvas},
  addEventListener(){},removeEventListener(){}
 };
 const media={matches:false,addEventListener(){},addListener(){}};
 const requestAnimationFrame=callback=>{queued.push(callback);return queued.length+1};
 const cancelAnimationFrame=()=>{};
 const window={
  innerWidth:1280,innerHeight:800,devicePixelRatio:1,matchMedia(){return media},
  addEventListener(){},requestAnimationFrame,cancelAnimationFrame,setTimeout(){}
 };
 vm.runInNewContext(space,{
  window,document,Element:function(){},Math,Promise,
  performance:{now(){return 1000}},requestAnimationFrame,cancelAnimationFrame
 });
 assert.equal(host.canvas.className,"workspace-space__canvas");
 assert.equal(queued.length,1,"the visible page should schedule its first animation frame");
 queued.shift()(1016);
 assert.ok(paintCalls>0,"the renderer should paint nebula and star particles");
 assert.equal(queued.length,1,"the renderer should schedule the next frame");
});


test("dark universe renderer is monochrome with a pure-black base",()=>{
 assert.doesNotMatch(space,/119,76,155|83,111,185|47,137,157/);
 assert.match(space,/c:"190,195,202"/);
 assert.match(space,/ctx\.fillStyle="rgba\(255,255,255,\.96\)"/);
 assert.match(css,/:root\[data-theme="dark"\] \.workspace-space,[\s\S]*?background:#000000 !important/);
});
