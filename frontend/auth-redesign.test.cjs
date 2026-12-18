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
test("primary auth button uses a high-contrast chromatic glass finish",()=>{
 assert.match(css,/Chromatic liquid-glass finish/);
 assert.match(css,/\.auth-screen \.auth-actions \.auth-submit[^{}]*\{[^}]*linear-gradient\(112deg/);
 assert.match(css,/\.auth-screen:is\(:root\[data-theme="light"\] \*\) \.auth-actions \.auth-submit[^{}]*\{[^}]*color:#fff/);
 assert.match(css,/\.auth-screen \.auth-actions \.auth-submit:before[^{}]*\{[^}]*conic-gradient/);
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
 assert.match(refresh,/\.auth-screen \.oauth-providers\.is-single-provider\{grid-template-columns:1fr\}/);
 assert.match(refresh,/\.auth-screen \.auth-field label\.sr-only\{position:absolute;width:auto;height:auto/);
 assert.match(refresh,/\.auth-screen \.auth-field label\.sr-only\{top:25px;transform:translateY\(-50%\)/);
 assert.match(refresh,/\.auth-screen \.auth-field:focus-within label\.sr-only/);
 assert.match(refresh,/@media\(max-width:339px\)[\s\S]*?\.auth-screen \.oauth-providers\{grid-template-columns:1fr\}/);
});
test("spotlight follows a fine pointer without running on touch or reduced motion",()=>{
 assert.match(app,/\(hover:hover\) and \(pointer:fine\)/);
 assert.match(app,/prefers-reduced-motion: reduce/);
 assert.match(app,/requestAnimationFrame\(drawAuthSpot\)/);
});

test("auth screen has no orange shadow or glow; only the small link hover underline may use orange",()=>{
 const declarations=[...css.matchAll(/(?:box-shadow|text-shadow|filter)\s*:\s*([^;}]+)/gi)].map(match=>match[1]);
 for(const value of declarations)assert.doesNotMatch(value,/(?:#f6821f|rgba?\(\s*246\s*,\s*130\s*,\s*31)/i);
 assert.doesNotMatch(css,/box-shadow\s*:[^;}]*rgba\(\s*(?:2(?:1[5-5]|2[0-5])|255)\s*,\s*(?:[5-9]\d|1\d\d)\s*,\s*(?:[0-9]\d?)\s*,/i);
 assert.match(css,/text-decoration-color:#f6821f/i);
});
test("provider labels, sizing and accessibility names are concise and stable",()=>{
 const github=html.slice(html.indexOf('data-oauth-provider="github"'),html.indexOf("</a>",html.indexOf('data-oauth-provider="github"'))+4);
 const discord=html.slice(html.indexOf('data-oauth-provider="discord"'),html.indexOf("</a>",html.indexOf('data-oauth-provider="discord"'))+4);
 assert.match(github,/aria-label="Continue with GitHub"/);assert.match(github,/>GitHub<\/span>/);assert.doesNotMatch(github,/Continue with GitHub<\/span>/);
 assert.match(discord,/aria-label="Continue with Discord"/);assert.match(discord,/>Discord<\/span>/);assert.doesNotMatch(discord,/Continue with Discord<\/span>/);
 assert.match(refresh,/\.auth-screen \.oauth-provider-button\{[^}]*height:48px[^}]*border-radius:12px[^}]*white-space:nowrap/);
 assert.match(refresh,/\.auth-screen \.google-custom-button\{[^}]*height:48px[^}]*border-radius:12px/);
 assert.match(refresh,/@media\(max-width:339px\)[\s\S]*?\.auth-screen \.oauth-providers\{grid-template-columns:1fr\}/);
 assert.match(app,/oauthHost\.classList\.toggle\("is-single-provider",enabledCount===1\)/);
});
test("subtitle is centred as a constrained block and labels remain vertically centred",()=>{
 assert.match(refresh,/\.auth-screen \.auth-intro\{[^}]*max-width:34ch[^}]*margin:8px auto 0[^}]*text-align:center/);
 assert.match(refresh,/\.auth-screen \.auth-field label:not\(\.sr-only\)\{[^}]*top:25px[^}]*transform:translateY\(-50%\)/);
 assert.match(refresh,/\.auth-screen \.auth-field input\{[^}]*height:50px[^}]*padding:0 44px 0 15px[^}]*font-size:16px/);
});
test("auth reuses the workspace universe canvas and respects its motion preference",()=>{
 assert.match(html,/class="workspace-space" aria-hidden="true"/);
 assert.doesNotMatch(html.slice(html.indexOf('<section class="auth-screen"'),html.indexOf('<section class="auth-loading"')),/workspace-space__canvas|<canvas/);
 assert.match(css,/\.auth-screen\{background:transparent/);
 assert.match(app,/window\.PrimesupaSpace\?\.setMotionMode\(effectiveBackgroundAnimation\(\)\)/);
 assert.match(app,/prefers-reduced-motion: reduce/);
});
test("signup name row expands through grid-template-rows and mode labels crossfade",()=>{
 assert.match(html,/class="auth-name-row"><div id="authNameWrap" class="auth-field"/);
 assert.match(refresh,/\.auth-screen \.auth-name-row\{display:grid;grid-template-rows:0fr/);
 assert.match(refresh,/\.auth-screen \.auth-form\[data-mode="signup"\] \.auth-name-row\{grid-template-rows:1fr/);
 assert.match(app,/form\.dataset\.mode=registerMode\?"signup":"login"/);
 assert.match(app,/element\.animate\(\[\{opacity:1,transform:"translateY\(0\)"\},\{opacity:0,transform:"translateY\(3px\)"\}\]/);
});
test("entrance stagger uses 60ms steps and is disabled for reduced motion",()=>{
 for(const delay of ["animation-delay:0ms","animation-delay:60ms","animation-delay:120ms","animation-delay:180ms","animation-delay:240ms","animation-delay:300ms","animation-delay:360ms","animation-delay:420ms","animation-delay:480ms"])assert.ok(refresh.includes(delay),"missing "+delay);
 assert.match(refresh,/@media\(prefers-reduced-motion:reduce\)[\s\S]*?\.auth-screen \.auth-panel-brand[\s\S]*?animation:none/);
});

test("auth loading overlay retains neutral surfaces in both themes",()=>{
 const loading=css.slice(css.lastIndexOf("Keep the auth loading overlay neutral"));
 assert.match(loading,/\.auth-screen \.auth-loading\{background:rgba\(248,249,250,.97\)\}/);
 assert.match(css,/\.auth-screen:is\(:root\[data-theme="dark"\] \*\) \.auth-loading\s*\{\s*background:rgba\(10,10,9,.97\)/);
});


test("Primesupa mark keeps its original SVG silhouette and gains glass reflections",()=>{
 const mark=fs.readFileSync(path.join(root,"brand-mark.svg"),"utf8");
 assert.match(mark,/linearGradient id="liquidGlass"/);
 assert.match(mark,/linearGradient id="glassReflection"/);
 assert.match(mark,/filter id="glassDepth"/);
 assert.match(html,/class="auth-panel-brand"[\s\S]*?data-text="Primesupa"/);
 assert.match(css,/\.auth-screen \.auth-panel-brand span:after\{content:attr\(data-text\)/);
});

test("all Primesupa SVG logo placements preserve the liquid-glass artwork",()=>{
 const workspace=fs.readFileSync(path.join(root,"styles.css"),"utf8");
 assert.doesNotMatch(workspace,/filter:\s*brightness\(0\)\s*invert\(1\)/);
 assert.match(workspace,/img\[src="\\/brand-mark\\.svg"\]\{filter:drop-shadow/);
 assert.match(css,/\.auth-screen \.auth-panel:before\{display:none;content:none\}/);
 assert.match(css,/\.auth-screen \.auth-brand img,\.auth-screen \.auth-panel-brand img\{filter:drop-shadow/);
 assert.match(css,/\.auth-screen \.auth-brand span:after\{content:attr\(data-text\)/);
 assert.match(html,/class="auth-brand"[\\s\\S]*?data-text="Primesupa"/);
 assert.match(html,/class="auth-panel-brand"[\\s\\S]*?data-text="Primesupa"/);
});
