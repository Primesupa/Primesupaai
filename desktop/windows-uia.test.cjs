"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const{createWindowsUiaService}=require("./windows-uia");
const good={ok:true,processName:"notepad",windowBounds:{x:1,y:2,width:800,height:600},elements:[{controlType:"Button",name:"Save",enabled:true,offscreen:false,bounds:{x:10,y:20,width:50,height:25}},{controlType:"Edit",name:"private text",enabled:true,offscreen:false,bounds:{x:1,y:1,width:10,height:10}}]};
test("Windows UIA invokes the packaged helper without a shell and returns only safe control metadata",async()=>{
 let call;
 const service=createWindowsUiaService({platform:"win32",helperPath:"C:/app/windows-uia.ps1",existsSync:()=>true,systemRoot:"C:/Windows",execFile:(exe,args,options,callback)=>{call={exe,args,options};callback(null,JSON.stringify(good),"");}});
 const result=await service.inspect("Notepad");
 assert.equal(result.ok,true);assert.equal(result.elements.length,1);assert.equal(result.elements[0].name,"Save");
 assert.equal(call.exe,"C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe");assert.ok(call.args.includes("-NoProfile"));assert.equal(call.args.at(-1),"Notepad");assert.equal(call.options.windowsHide,true);assert.equal(call.options.timeout,5000);assert.notEqual(call.options.shell,true);
});
test("Windows UIA rejects missing permission helper, invalid titles and unsupported platforms",async()=>{
 const missing=createWindowsUiaService({platform:"win32",helperPath:"missing",existsSync:()=>false,execFile:()=>{}});
 assert.equal((await missing.inspect("Notepad")).error,"native-helper-unavailable");
 assert.equal((await missing.inspect("")).error,"native-helper-unavailable");
 const mac=createWindowsUiaService({platform:"darwin",helperPath:"x",existsSync:()=>true,execFile:()=>{}});
 assert.equal((await mac.inspect("Notepad")).error,"unsupported-platform");
});
test("Windows UIA bounds malformed helper output and handles timeouts",async()=>{
 const bad=createWindowsUiaService({platform:"win32",helperPath:"x",existsSync:()=>true,execFile:(e,a,o,cb)=>cb(null,"not json","")});
 assert.equal((await bad.inspect("Window")).error,"invalid-helper-response");
 const timeout=createWindowsUiaService({platform:"win32",helperPath:"x",existsSync:()=>true,execFile:(e,a,o,cb)=>{const err=new Error("timeout");err.killed=true;cb(err,"","");}});
 assert.equal((await timeout.inspect("Window")).error,"timeout");
});

test("Windows helper never reads edit values or password contents",()=>{
 const fs=require("node:fs"),path=require("node:path");
 const script=fs.readFileSync(path.join(__dirname,"windows-uia.ps1"),"utf8");
 assert.match(script,/AutomationElement/);
 assert.match(script,/safeNameTypes/);
 assert.doesNotMatch(script,/ValuePattern|\.Current\.Value|GetCurrentPattern/);
});
