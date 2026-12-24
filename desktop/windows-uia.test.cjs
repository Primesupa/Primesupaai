"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const{createWindowsUiaService}=require("./windows-uia");
const good={ok:true,processId:42,nativeWindowHandle:123,processName:"notepad",windowBounds:{x:1,y:2,width:800,height:600},elements:[{controlType:"Button",name:"Save",automationId:"saveButton",enabled:true,offscreen:false,toggleState:"On",selected:true,bounds:{x:10,y:20,width:50,height:25}},{controlType:"Edit",name:"private text",automationId:"searchBox",enabled:true,offscreen:false,bounds:{x:1,y:1,width:10,height:10}}]};
test("Windows UIA invokes the packaged helper without a shell and returns safe control metadata",async()=>{
 let call;
 const service=createWindowsUiaService({platform:"win32",helperPath:"C:/app/windows-uia.ps1",existsSync:()=>true,systemRoot:"C:/Windows",execFile:(exe,args,options,callback)=>{call={exe,args,options};callback(null,JSON.stringify(good),"");}});
 const result=await service.inspect("Notepad",123);
 assert.equal(result.ok,true);assert.equal(result.elements.length,2);assert.equal(result.elements[0].name,"Save");assert.equal(result.elements[0].automationId,"saveButton");assert.equal(result.elements[0].toggleState,"On");assert.equal(result.elements[0].selected,true);assert.equal(result.elements[1].controlType,"Edit");
 assert.equal(require("node:path").normalize(call.exe),require("node:path").normalize("C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe"));assert.ok(call.args.includes("-NoProfile"));assert.equal(call.args[call.args.indexOf("-WindowTitle")+1],"Notepad");assert.equal(call.args[call.args.indexOf("-WindowHandle")+1],"123");assert.equal(result.nativeWindowHandle,123);assert.equal(call.options.windowsHide,true);assert.equal(call.args[call.args.indexOf("-WindowHandle")+1],"123");assert.equal(call.options.timeout,5000);assert.notEqual(call.options.shell,true);
});
test("Windows UIA rejects missing permission helper, invalid titles and unsupported platforms",async()=>{
 const missing=createWindowsUiaService({platform:"win32",helperPath:"missing",existsSync:()=>false,execFile:()=>{}});
 assert.equal((await missing.inspect("Notepad",123)).error,"native-helper-unavailable");
 assert.equal((await missing.inspect("")).error,"native-helper-unavailable");
 const mac=createWindowsUiaService({platform:"darwin",helperPath:"x",existsSync:()=>true,execFile:()=>{}});
 assert.equal((await mac.inspect("Notepad",123)).error,"unsupported-platform");
});
test("Windows UIA bounds malformed helper output and handles timeouts",async()=>{
 const bad=createWindowsUiaService({platform:"win32",helperPath:"x",existsSync:()=>true,execFile:(e,a,o,cb)=>cb(null,"not json","")});
 assert.equal((await bad.inspect("Window",123)).error,"invalid-helper-response");
 const timeout=createWindowsUiaService({platform:"win32",helperPath:"x",existsSync:()=>true,execFile:(e,a,o,cb)=>{const err=new Error("timeout");err.killed=true;cb(err,"","");}});
 assert.equal((await timeout.inspect("Window",123)).error,"timeout");
 const invalid=createWindowsUiaService({platform:"win32",helperPath:"x",existsSync:()=>true,execFile:()=>{throw new Error("must not execute");}});
 assert.equal((await invalid.inspect("Window")).error,"invalid-window");
 assert.equal((await invalid.inspect("Window",0)).error,"invalid-window");
});
test("Windows helper never reads edit values or password contents",()=>{
 const fs=require("node:fs"),path=require("node:path");
 const script=fs.readFileSync(path.join(__dirname,"windows-uia.ps1"),"utf8");
 assert.match(script,/AutomationElement/);assert.match(script,/safeNameTypes/);assert.match(script,/TogglePattern/);assert.match(script,/SelectionItemPattern/);assert.match(script,/WindowHandle/);assert.match(script,/NativeWindowHandleProperty/);assert.match(script,/AndCondition/);assert.match(script,/invalid-window-handle/);
 assert.match(script,/ValuePattern\]::Pattern/);assert.match(script,/\.SetValue\(/);
 assert.doesNotMatch(script,/\.Current\.Value|Invoke-Expression|ScriptBlock/);
 assert.match(script,/control-type-not-allowed/);assert.match(script,/FindAll\(/);assert.match(script,/VerticallyScrollable/);assert.match(script,/scroll-control-not-found/);
 assert.match(script,/account number\|routing number\|social security/);
 assert.match(script,/\$invokeTypes/);
 assert.match(script,/SendWait/);
 assert.match(script,/SetForegroundWindow/);
 assert.match(script,/selected-window-not-foreground/);
 assert.match(script,/FocusedElement/);
 assert.match(script,/focus-outside-selected-window/);
 assert.match(script,/focusedCurrent\.IsPassword/);
 assert.match(script,/allowedApps/);
 assert.match(script,/msedge\.exe.*chrome\.exe.*firefox\.exe/);
 assert.match(script,/appName=\[string\]\$action\.appName/);assert.match(script,/if \(-not \$action\.confirmed\)/);assert.match(script,/Start-Process -FilePath \(\[string\]\$action\.appName\) -PassThru/);assert.match(script,/MainWindowHandle/);assert.match(script,/nativeWindowHandle=\$windowHandle/);assert.match(script,/confirmation-required/);assert.match(script,/\$actionType -in @\("invoke","toggle","select","expand","collapse"\)/);
});
test("UIA action validator allowlists controls, applications and confirmation-sensitive actions",()=>{
 const {validateAction}=require("./windows-uia");
 assert.equal(validateAction({type:"openApp",appName:"notepad.exe"}).ok,true);
 assert.equal(validateAction({type:"openApp",appName:"notepad.exe"}).requiresConfirmation,true);
 assert.equal(validateAction({type:"openApp",appName:"notepad.exe",confirmed:true}).requiresConfirmation,false);
 assert.equal(validateAction({type:"openApp",appName:"chrome.exe"}).ok,true);
 assert.equal(validateAction({type:"openApp",appName:"msedge.exe"}).ok,true);
 assert.equal(validateAction({type:"openApp",appName:"powershell.exe"}).error,"app-not-allowed");
 assert.equal(validateAction({type:"openApp",appName:"powershell.exe"}).error,"app-not-allowed");
 assert.equal(validateAction({type:"setText",targetName:"Password",text:"secret"}).error,"sensitive-field-blocked");
 assert.equal(validateAction({type:"setText",targetName:"Account number",text:"123"}).error,"sensitive-field-blocked");
 assert.equal(validateAction({type:"setText",targetName:"OTP",text:"123456"}).error,"sensitive-field-blocked");
 assert.equal(validateAction({type:"setText",targetName:"SSN",text:"123"}).error,"sensitive-field-blocked");
 assert.equal(validateAction({type:"setText",targetName:"Search",text:"hello"}).ok,true);
 assert.equal(validateAction({type:"scroll",direction:"down",amount:"small"}).ok,true);
 assert.equal(validateAction({type:"scroll",direction:"diagonal",amount:"small"}).error,"invalid-scroll");
 assert.equal(validateAction({type:"invoke",targetName:"Send"}).requiresConfirmation,false);
 assert.equal(validateAction({type:"invoke",targetName:"Save"}).requiresConfirmation,false);
 assert.equal(validateAction({type:"invoke",targetName:"Send"}).requiresConfirmation,false);
 assert.equal(validateAction({type:"invoke",targetName:"Pay now"}).requiresConfirmation,true);
 for (const type of ["toggle","select","expand","collapse","invoke"]) assert.equal(validateAction({type,targetName:"Option"}).requiresConfirmation,false);
 assert.equal(validateAction({type:"toggle",targetName:"Delete all history"}).requiresConfirmation,true);
 assert.equal(validateAction({type:"pressKey",key:"PLUS"}).requiresConfirmation,false);
 assert.equal(validateAction({type:"pressKey",key:"MINUS"}).ok,true);
 assert.equal(validateAction({type:"invoke",targetName:"Delete",confirmed:true}).requiresConfirmation,false);
 assert.equal(validateAction({type:"pressKey",key:"ENTER"}).requiresConfirmation,false);
 assert.equal(validateAction({type:"pressKey",key:"ENTER",confirmed:true}).requiresConfirmation,false);
 assert.equal(validateAction({type:"pressKey",key:"CTRL+V"}).error,"action-not-allowed");
 assert.equal(validateAction({type:"pressKey",key:"DELETE"}).error,"action-not-allowed");
 assert.equal(validateAction({type:"pressKey",key:"CTRL+ALT+DELETE"}).error,"action-not-allowed");
});
test("UIA executor sends only base64 allowlisted actions to PowerShell",async()=>{
 let call;
 const service=createWindowsUiaService({platform:"win32",helperPath:"C:/app/windows-uia.ps1",existsSync:()=>true,systemRoot:"C:/Windows",execFile:(exe,args,options,callback)=>{call={exe,args,options};callback(null,'{"ok":true,"actionType":"invoke"}',"");}});
 const result=await service.execute("Notepad",{type:"invoke",targetName:"Delete",confirmed:true},123);
 assert.equal(result.ok,true);assert.ok(call.args.includes("-ActionJsonBase64"));
 const encoded=call.args[call.args.indexOf("-ActionJsonBase64")+1];
 const action=JSON.parse(Buffer.from(encoded,"base64").toString("utf8"));
 assert.equal(action.type,"invoke");assert.equal(action.confirmed,true);
 assert.equal(call.options.timeout,5000);assert.notEqual(call.options.shell,true);
});

test("opening an approved app returns its exact native window handle for safe live-source selection",async()=>{
 const service=createWindowsUiaService({platform:"win32",helperPath:"C:/app/windows-uia.ps1",existsSync:()=>true,execFile:(exe,args,options,callback)=>callback(null,JSON.stringify({ok:true,actionType:"openApp",appName:"notepad.exe",processId:42,nativeWindowHandle:123,windowTitle:"Untitled - Notepad"}),"")});
 const result=await service.execute("Current",{type:"openApp",appName:"notepad.exe",confirmed:true},123);
 assert.equal(result.ok,true);assert.equal(result.processId,42);assert.equal(result.nativeWindowHandle,123);assert.equal(result.windowTitle,"Untitled - Notepad");
});

test("emergency stop kills an in-flight Windows UI Automation helper",async()=>{
 let callback=null,killed=false;
 const service=createWindowsUiaService({platform:"win32",helperPath:"C:/app/windows-uia.ps1",existsSync:()=>true,execFile:(exe,args,options,done)=>{callback=done;return{kill(){killed=true;done(Object.assign(new Error("terminated"),{killed:true}),"");}};}});
 const pending=service.inspect("Notepad",123);
 assert.equal(service.stop().ok,true);
 assert.equal(killed,true);
 assert.equal((await pending).error,"timeout");
});
