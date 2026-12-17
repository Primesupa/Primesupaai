"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=__dirname;
function files(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{const full=path.join(dir,entry.name);return entry.isDirectory()?files(full):entry.isFile()&&entry.name.endsWith(".css")?[full]:[];});}
test("frontend CSS contains no X-blue tokens",()=>{
 const violations=[];
 for(const file of files(root)){const css=fs.readFileSync(file,"utf8");if(/#1d9bf0|rgb\(\s*29\s*,\s*155\s*,\s*240\s*\)/i.test(css))violations.push(path.relative(root,file));}
 assert.deepEqual(violations,[],"remove X-blue from: "+violations.join(", "));
});
test("index HTML contains no inline event handlers, style attributes or escaped newlines",()=>{
 const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
 assert.doesNotMatch(html,/\son[a-z][a-z0-9_-]*\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i);
 assert.doesNotMatch(html,/\sstyle\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i);
 const markup=html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,"");
 assert.doesNotMatch(markup,/\\[nrt]/,"HTML markup must not contain literal escaped whitespace");
});
test("auth presentation is neutral until hover and keeps the wordmark white",()=>{
 const css=fs.readFileSync(path.join(root,"auth.css"),"utf8");
 assert.match(css,/\.auth-screen a:not\(\.auth-submit\):not\(\.auth-google\)[\s\S]*?color:var\(--auth-secondary/);
 assert.match(css,/\.auth-consent a:hover[\s\S]*?text-decoration-color:#f6821f/);
 assert.match(css,/\.auth-screen \.auth-brand span\s*\{\s*color:#fff/);
});


test("Settings dialogs only use shared glass background tokens in both themes",()=>{
 const violations=[];
 const allowed=/^(?:transparent|none|var\(\s*--glass-(?:bg|solid-bg)\s*\))$/i;
 for(const file of files(root)){
  const css=fs.readFileSync(file,"utf8");
  const rules=/([^{}]+)\{([^{}]*)\}/g;
  let match;
  while((match=rules.exec(css))){
   const selector=match[1];
   if(!/\.settings-dialog(?![\w-])|\.account-panel-card(?![\w-])/.test(selector))continue;
   for(const declaration of match[2].split(";")){
    const property=declaration.match(/^\s*(background(?:-color)?)\s*:\s*(.*?)\s*$/i);
    if(property&&!allowed.test(property[2]))violations.push(path.relative(root,file)+": "+selector.trim().replace(/\s+/g," ")+" => "+property[1]+": "+property[2]);
   }
  }
 }
 assert.deepEqual(violations,[],"Settings backgrounds must come only from glass tokens: "+violations.join("; "));
 const css=fs.readFileSync(path.join(root,"styles.css"),"utf8");
 assert.match(css,/\.settings-card,\.settings-danger-card\s*\{[^}]*background:rgba\(255,255,255,\.04\)[^}]*border-color:rgba\(255,255,255,\.08\)/);
 assert.match(css,/:root\[data-theme="light"\] \.settings-card,[\s\S]*?background:rgba\(255,255,255,\.55\)/);
 assert.match(css,/\.settings-search-wrap,\.settings-inline-form input,\.settings-delete-input\s*\{[^}]*background:rgba\(0,0,0,\.28\)/);
 assert.match(css,/:root\[data-theme="light"\] \.settings-search-wrap,[\s\S]*?background:rgba\(255,255,255,\.75\)/);
 assert.match(css,/\.account-panel-backdrop\s*\{\s*background:rgba\(0,0,0,\.28\)[^}]*backdrop-filter:blur\(10px\)/);
 assert.match(css,/:root\[data-theme="light"\] \.account-panel-backdrop\s*\{[^}]*background:rgba\(255,255,255,\.25\)/);
 assert.ok(css.includes("--color-text-primary:#f5f5f5"),"dark-theme text remains high contrast");
 assert.ok(css.includes("--color-text-primary:#111111"),"light-theme text remains high contrast");
});
