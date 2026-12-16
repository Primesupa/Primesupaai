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
