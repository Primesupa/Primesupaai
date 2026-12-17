"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=__dirname;
const css=fs.readFileSync(path.join(root,"auth.css"),"utf8");
const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
const app=fs.readFileSync(path.join(root,"app.js"),"utf8");
const marker=css.lastIndexOf("Premium auth refresh:");
const refresh=css.slice(css.indexOf("*/",marker)+2);
test("auth stylesheet contains no important declarations and refresh selectors are scoped",()=>{
 assert.doesNotMatch(css,/!important/i);
 const source=refresh.replace(/\/\*[\s\S]*?\*\//g,"").replace(/@keyframes[^{}]*\{(?:[^{}]|\{[^{}]*\})*\}/g,"");
 for(const match of source.matchAll(/([^{}]+)\{[^{}]*\}/g)){
  const selector=match[1].trim();
  if(selector.startsWith("@"))continue;
  for(const item of selector.split(","))assert.ok(item.trim().startsWith(".auth-screen"),"unscoped auth selector: "+item.trim());
 }
});
test("primary auth button has solid neutral fills and no gradient fill",()=>{
 const blocks=[...refresh.matchAll(/([^{}]*auth-submit[^{}]*)\{([^{}]*)\}/g)].map(m=>({selector:m[1],body:m[2]}));
 const fills=blocks.filter(x=>/background\s*:/.test(x.body));
 assert.ok(fills.length>0);
 for(const fill of fills)assert.doesNotMatch(fill.body,/background\s*:[^;]*linear-gradient/i);
 assert.match(refresh,/\.auth-screen \.auth-actions \.auth-submit[^{}]*\{[^}]*background:#f5f5f4/);
 assert.match(refresh,/\.auth-screen:is\(:root\[data-theme="light"\] \*\)[^{}]*\.auth-actions \.auth-submit[^{}]*\{[^}]*background:#111/);
});
test("provider links are inert and hidden until their provider is enabled",()=>{
 for(const provider of ["github","discord"]){
  const at=html.indexOf('data-oauth-provider="'+provider+'"');
  assert.ok(at>=0);
  const start=html.lastIndexOf("<a ",at),end=html.indexOf("</a>",at);
  const anchor=html.slice(start,end+4);
  assert.match(anchor,/\shidden(?:\s|>)/);
  assert.doesNotMatch(anchor,/\shref\s*=/i);
 }
 assert.match(app,/provider==="github"\?githubEnabled:provider==="discord"\?discordEnabled:false/);
 assert.match(app,/if\(enabled\)\{link\.setAttribute\("href","\/api\/auth\/"\+provider\+"\/start"\)/);
 assert.match(app,/else link\.removeAttribute\("href"\)/);
 assert.match(app,/googleConfigured=Boolean\(config\.googleEnabled&&config\.googleClientId\)/);
});
test("reduced motion disables all auth animations and transitions",()=>{
 const block=refresh.slice(refresh.lastIndexOf("@media(prefers-reduced-motion:reduce)"));
 assert.match(block,/animation:none/);
 assert.match(block,/transition:none/);
});
test("auth markup has no escaped literal newlines or inline handlers",()=>{
 const markup=html.slice(html.indexOf('<section class="auth-screen"'),html.indexOf('<section class="auth-loading"'));
 assert.doesNotMatch(markup,/\\n/);
 assert.doesNotMatch(markup,/\son[a-z][a-z0-9_-]*\s*=/i);
});
test("provider actions use equal columns, single-provider full width and narrow stacking",()=>{
 assert.match(refresh,/\.auth-screen \.oauth-providers\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(refresh,/\.auth-screen \.oauth-providers:has\(\.oauth-provider-button:not\(\[hidden\]\):only-child\)/);
 assert.match(refresh,/\.auth-screen \.auth-field label\.sr-only\{position:absolute;width:auto;height:auto/);
 assert.match(refresh,/\.auth-screen \.auth-field:focus-within label\.sr-only/);
 assert.match(refresh,/@media\(max-width:359px\)[\s\S]*?\.auth-screen \.oauth-providers\{grid-template-columns:1fr\}/);
});
test("spotlight follows a fine pointer without running on touch or reduced motion",()=>{
 assert.match(app,/\(hover:hover\) and \(pointer:fine\)/);
 assert.match(app,/prefers-reduced-motion: reduce/);
 assert.match(app,/requestAnimationFrame\(drawAuthSpot\)/);
});
