"use strict";
const fs = require("node:fs");
const path = require("node:path");
const MAX_ELEMENTS = 120;
const SAFE_TYPES = new Set(["Button","CheckBox","RadioButton","TabItem","MenuItem","Hyperlink","ListItem","ComboBox","TreeItem","Edit"]);
const APP_ALLOWLIST = new Set(["notepad.exe","calc.exe","mspaint.exe","explorer.exe","msedge.exe","chrome.exe","firefox.exe"]);
const SENSITIVE_FIELD = /password|passcode|security code|verification code|one.?time|\botp\b|cvv|card number|account number|routing number|social security|\bssn\b|iban|sort code|security answer|recovery phrase|private key|secret/i;
const CONFIRM_ACTION = /delete|remove|send|submit|pay|purchase|buy|checkout|place order|confirm|\bsave\b|discard|close without|log ?out|sign ?out|uninstall|install|reply|post|publish/i;
const SCROLL_DIRECTIONS = new Set(["up","down","left","right"]);
const SCROLL_AMOUNTS = new Set(["small","large"]);
const KEY_ALLOWLIST = new Set(["ENTER","TAB","ESC","BACKSPACE","SPACE","UP","DOWN","LEFT","RIGHT","HOME","END","PAGEUP","PAGEDOWN","PLUS","MINUS"]);
function cleanBounds(value) {
  if (!value || typeof value !== "object") return null;
  const numbers = [value.x,value.y,value.width,value.height];
  if (!numbers.every(n => typeof n === "number" && Number.isFinite(n)) || Math.abs(value.x)>32768 || Math.abs(value.y)>32768 || value.width<0 || value.height<0 || value.width>10000 || value.height>10000) return null;
  return { x:value.x, y:value.y, width:value.width, height:value.height };
}
function createWindowsUiaService({ platform, helperPath, execFile, existsSync = fs.existsSync, systemRoot = process.env.SystemRoot || "" }) {
  const activeChildren = new Set();
  function runHelper(executable, args, options) {
    return new Promise(resolve => {
      let child = null, settled = false;
      const done = (error, stdout) => {
        if (settled) return;
        settled = true;
        if (child) activeChildren.delete(child);
        resolve({ error, stdout });
      };
      try {
        child = execFile(executable, args, options, done);
        if (child && typeof child.kill === "function" && !settled) activeChildren.add(child);
      } catch (error) { done(error, ""); }
    });
  }
  function stop() {
    for (const child of activeChildren) { try { child.kill(); } catch { } }
    activeChildren.clear();
    return { ok: true };
  }
  async function inspect(windowTitle, nativeWindowHandle) {
    const title = typeof windowTitle === "string" ? windowTitle.trim() : "";
    const handle = Number(nativeWindowHandle);
    if (platform !== "win32") return { ok:false, error:"unsupported-platform" };
    if (!helperPath || !existsSync(helperPath)) return { ok:false, error:"native-helper-unavailable" };
    if (!title || title.length > 180 || !Number.isSafeInteger(handle) || handle < 1 || handle > 2147483647) return { ok:false, error:"invalid-window" };
    const executable = systemRoot ? path.join(systemRoot,"System32","WindowsPowerShell","v1.0","powershell.exe") : "powershell.exe";
    const args = ["-NoLogo","-NoProfile","-NonInteractive","-ExecutionPolicy","Bypass","-File",helperPath,"-WindowTitle",title,"-WindowHandle",String(handle)];
    const { error, stdout } = await runHelper(executable,args,{windowsHide:true,timeout:5000,maxBuffer:256*1024,encoding:"utf8"});
    if (error || typeof stdout !== "string" || stdout.length > 256*1024) return {ok:false,error:error && error.killed ? "timeout" : "accessibility-unavailable"};
    let data;
    try { data = JSON.parse(stdout.replace(/^\uFEFF/,"").trim()); } catch { return {ok:false,error:"invalid-helper-response"}; }
    if (!data || data.ok !== true || !Array.isArray(data.elements)) return {ok:false,error:data && data.error === "selected-window-not-found" ? data.error : "accessibility-unavailable"};
    if (data.nativeWindowHandle !== handle) return {ok:false,error:"window-identity-mismatch"};
    const elements = [];
    for (const item of data.elements.slice(0,MAX_ELEMENTS)) {
      if (!item || typeof item.controlType !== "string" || !SAFE_TYPES.has(item.controlType)) continue;
      const name = typeof item.name === "string" ? item.name.slice(0,80) : "";
      const automationId = typeof item.automationId === "string" ? item.automationId.slice(0,100) : "";
      const toggleState = ["On","Off","Indeterminate"].includes(item.toggleState) ? item.toggleState : null;
      const selected = typeof item.selected === "boolean" ? item.selected : null;
      elements.push({controlType:item.controlType,name,automationId,enabled:item.enabled === true,offscreen:item.offscreen === true,toggleState,selected,bounds:cleanBounds(item.bounds)});
    }
    const processName = typeof data.processName === "string" ? data.processName.replace(/[^a-zA-Z0-9_.-]/g,"").slice(0,80) : "unknown";
    return {ok:true,processName,nativeWindowHandle:handle,processId:Number.isSafeInteger(data.processId)?data.processId:null,windowBounds:cleanBounds(data.windowBounds),elements};
  }

  function validateAction(input) {
    if (!input || typeof input !== "object" || Array.isArray(input)) return {ok:false,error:"invalid-action"};
    const type = typeof input.type === "string" ? input.type : "";
    if (type === "openApp") {
      const appName = typeof input.appName === "string" ? input.appName.toLowerCase() : "";
      const confirmed = input.confirmed === true;
      return APP_ALLOWLIST.has(appName) ? {ok:true,requiresConfirmation:!confirmed,action:{type,appName,confirmed}} : {ok:false,error:"app-not-allowed"};
    }
    if (type === "pressKey") {
    const key = typeof input.key === "string" ? input.key.toUpperCase() : "";
    if (!KEY_ALLOWLIST.has(key)) return {ok:false,error:"action-not-allowed"};
    const confirmed = input.confirmed === true;
    // Enter can submit or send, so it asks first; navigation and zoom keys do not.
    return {ok:true,requiresConfirmation:key === "ENTER" && !confirmed,action:{type,key,confirmed}};
  }
  if (!["setText","scroll","invoke","toggle","select","expand","collapse"].includes(type)) return {ok:false,error:"action-not-allowed"};
    const targetName = typeof input.targetName === "string" ? input.targetName.trim().slice(0,120) : "";
    const targetAutomationId = typeof input.targetAutomationId === "string" ? input.targetAutomationId.trim().slice(0,100) : "";
    if (!targetName && !targetAutomationId && type !== "scroll") return {ok:false,error:"target-required"};
    if (type === "setText") {
      if (!targetName && !targetAutomationId) return {ok:false,error:"target-required"};
      if (SENSITIVE_FIELD.test(targetName)) return {ok:false,error:"sensitive-field-blocked"};
      if (typeof input.text !== "string" || input.text.length > 2000) return {ok:false,error:"invalid-text"};
      return {ok:true,action:{type,targetName,targetAutomationId,text:input.text}};
    }
    if (type === "scroll") {
      const direction = typeof input.direction === "string" ? input.direction.toLowerCase() : "";
      const amount = typeof input.amount === "string" ? input.amount.toLowerCase() : "small";
      if (!SCROLL_DIRECTIONS.has(direction) || !SCROLL_AMOUNTS.has(amount)) return {ok:false,error:"invalid-scroll"};
      return {ok:true,action:{type,targetName,targetAutomationId,direction,amount}};
    }
    if (!["invoke","toggle","select","expand","collapse"].includes(type)) return {ok:false,error:"action-not-allowed"};
    const controlType = typeof input.controlType === "string" ? input.controlType : "";
    if (controlType && !SAFE_TYPES.has(controlType)) return {ok:false,error:"control-type-not-allowed"};
    // Ordinary clicks run straight away (the user asked for them and sees the cursor); risky wording asks first.
    const requiresConfirmation = CONFIRM_ACTION.test(targetName);
    const confirmed = input.confirmed === true;
    return {ok:true,requiresConfirmation:requiresConfirmation&&!confirmed,action:{type,targetName,targetAutomationId,controlType,confirmed}};
  }

  async function execute(windowTitle, input, nativeWindowHandle) {
    if (platform !== "win32") return {ok:false,error:"unsupported-platform"};
    if (!helperPath || !existsSync(helperPath)) return {ok:false,error:"native-helper-unavailable"};
    const checked = validateAction(input);
    if (!checked.ok) return checked;
    if (checked.requiresConfirmation) return {ok:false,error:"confirmation-required",actionLabel:String(checked.action.targetName || checked.action.appName || checked.action.key || "computer action").slice(0,80)};
    const title = typeof windowTitle === "string" ? windowTitle.trim() : "";
    const handle = Number(nativeWindowHandle);
    if (checked.action.type !== "openApp" && (!title || title.length > 180 || !Number.isSafeInteger(handle) || handle < 1 || handle > 2147483647)) return {ok:false,error:"invalid-window"};
    const executable = systemRoot ? path.join(systemRoot,"System32","WindowsPowerShell","v1.0","powershell.exe") : "powershell.exe";
    const encoded = Buffer.from(JSON.stringify(checked.action),"utf8").toString("base64");
    const args = ["-NoLogo","-NoProfile","-NonInteractive","-ExecutionPolicy","Bypass","-File",helperPath,"-WindowTitle",title || "Desktop"];
    if (checked.action.type !== "openApp") args.push("-WindowHandle",String(handle));
    args.push("-ActionJsonBase64",encoded);
    const { error, stdout } = await runHelper(executable,args,{windowsHide:true,timeout:5000,maxBuffer:64*1024,encoding:"utf8"});
    if (error || typeof stdout !== "string" || stdout.length > 64*1024) return {ok:false,error:error && error.killed ? "timeout" : "action-failed"};
    let data;
    try { data = JSON.parse(stdout.replace(/^\uFEFF/,"").trim()); } catch { return {ok:false,error:"invalid-helper-response"}; }
    if (!data || data.ok !== true) return {ok:false,error:data && typeof data.error === "string" ? data.error : "action-failed"};
    return {ok:true,actionType:checked.action.type,...(checked.action.appName?{appName:checked.action.appName}:{}),...(checked.action.type==="openApp"?{processId:Number.isSafeInteger(data.processId)?data.processId:null,nativeWindowHandle:Number.isSafeInteger(data.nativeWindowHandle)?data.nativeWindowHandle:null,windowTitle:typeof data.windowTitle==="string"?data.windowTitle.slice(0,120):""}:{})};
  }

  return Object.freeze({inspect,execute,validateAction,stop});
}
module.exports = { createWindowsUiaService, cleanBounds, validateAction: input => createWindowsUiaService({platform:"win32",helperPath:"x",execFile:()=>{},existsSync:()=>true}).validateAction(input), MAX_ELEMENTS, SAFE_TYPES, APP_ALLOWLIST };