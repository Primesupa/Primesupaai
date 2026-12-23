"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const{createWindowsUiaService}=require("./windows-uia");
const good={ok:true,processName:"notepad",windowBounds:{x:1,y:2,width:800,height:600},elements:[{controlType:"Button",name:"Save",automationId:"saveButton",enabled:true,offscreen:false,bounds:{x:10,y:20,width:50,height:25}},{controlType:"Edit",name:"private text",automationId:"searchBox",enabled:true,offscreen:false,bounds:{x:1,y:1,width:10,height:10}}]};
test("Windows UIA invokes the packaged helper without a shell and returns safe control metadata",async()=>{
 let call;
 const service=createWindowsUiaService({platform:"win32",helperPath:"C:/app/windows-uia.ps1",existsSync:()=>true,systemRoot:"C:/Windows",execFile:(exe,args,options,callback)=>{call={exe,args,options};callback(null,JSON.stringify(good),"");}});
 const result=await service.inspect("Notepad");
 assert.equal(result.ok,true);assert.equal(result.elements.length,2);assert.equal(result.elements[0].name,"Save");assert.equal(result.elements[0].automationId,"saveButton");assert.equal(result.elements[1].controlType,"Edit");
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
 assert.match(script,/AutomationElement/);assert.match(script,/safeNameTypes/);
 assert.match(script,/ValuePattern\]::Pattern/);assert.match(script,/\.SetValue\(/);
 assert.doesNotMatch(script,/\.Current\.Value|Invoke-Expression|ScriptBlock/);
 assert.match(script,/control-type-not-allowed/);
 assert.match(script,/account number\|routing number\|social security/);
 assert.match(script,/\$invokeTypes/);
 assert.match(script,/allowedApps/);
 assert.match(script,/appName=\[string\]\$action\.appName/);assert.match(script,/confirmation-required/);
});
test("UIA action validator allowlists controls, applications and confirmation-sensitive actions",()=>{
 const {validateAction}=require("./windows-uia");
 assert.equal(validateAction({type:"openApp",appName:"notepad.exe"}).ok,true);
 assert.equal(validateAction({type:"openApp",appName:"notepad.exe"}).requiresConfirmation,true);
 assert.equal(validateAction({type:"openApp",appName:"powershell.exe"}).error,"app-not-allowed");
 assert.equal(validateAction({type:"setText",targetName:"Password",text:"secret"}).error,"sensitive-field-blocked");
 assert.equal(validateAction({type:"setText",targetName:"Account number",text:"123"}).error,"sensitive-field-blocked");
 assert.equal(validateAction({type:"setText",targetName:"OTP",text:"123456"}).error,"sensitive-field-blocked");
 assert.equal(validateAction({type:"setText",targetName:"SSN",text:"123"}).error,"sensitive-field-blocked");
 assert.equal(validateAction({type:"setText",targetName:"Search",text:"hello"}).ok,true);
 assert.equal(validateAction({type:"invoke",targetName:"Send"}).requiresConfirmation,true);
 assert.equal(validateAction({type:"invoke",targetName:"Save"}).requiresConfirmation,true);
 for (const type of ["toggle","select","expand","collapse"]) assert.equal(validateAction({type,targetName:"Option"}).requiresConfirmation,true);
 assert.equal(validateAction({type:"invoke",targetName:"Send",confirmed:true}).requiresConfirmation,false);
 assert.equal(validateAction({type:"pressKey",key:"CTRL+ALT+DELETE"}).error,"action-not-allowed");
});
test("UIA executor sends only base64 allowlisted actions to PowerShell",async()=>{
 let call;
 const service=createWindowsUiaService({platform:"win32",helperPath:"C:/app/windows-uia.ps1",existsSync:()=>true,systemRoot:"C:/Windows",execFile:(exe,args,options,callback)=>{call={exe,args,options};callback(null,'{"ok":true,"actionType":"invoke"}',"");}});
 const result=await service.execute("Notepad",{type:"invoke",targetName:"Save",confirmed:true});
 assert.equal(result.ok,true);assert.ok(call.args.includes("-ActionJsonBase64"));
 const encoded=call.args[call.args.indexOf("-ActionJsonBase64")+1];
 const action=JSON.parse(Buffer.from(encoded,"base64").toString("utf8"));
 assert.equal(action.type,"invoke");assert.equal(action.confirmed,true);
 assert.equal(call.options.timeout,5000);assert.notEqual(call.options.shell,true);
});
