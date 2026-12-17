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
