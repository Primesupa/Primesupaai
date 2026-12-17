"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const files=["index.html","help.html","privacy.html","terms.html","404.html","500.html","admin.html"];
test("frontend HTML contains no inline event handlers or javascript URLs",()=>{
 for(const file of files){
  const source=fs.readFileSync(path.join(__dirname,file),"utf8");
  assert.doesNotMatch(source, /\son[a-z][a-z0-9_-]*\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, file+" contains inline event handler");
  assert.doesNotMatch(source, /javascript\s*:/i, file+" contains javascript URL");
  assert.doesNotMatch(source, /\sstyle\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, file+" contains inline style");
  assert.doesNotMatch(source, /<script(?![^>]*\bsrc=)[^>]*>/i, file+" contains an inline script");
 }
});
test("service status banner dismiss button is wired externally",()=>{
 const html=fs.readFileSync(path.join(__dirname,"index.html"),"utf8");
 const app=fs.readFileSync(path.join(__dirname,"app.js"),"utf8");
 assert.match(html,/id="serviceStatusDismiss"/);
 assert.doesNotMatch(html,/onclick\s*=/i);
 assert.match(app,/serviceStatusDismiss\?\.addEventListener\("click"/);
});
