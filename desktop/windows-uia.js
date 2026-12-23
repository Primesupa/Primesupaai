"use strict";
const fs = require("node:fs");
const path = require("node:path");
const MAX_ELEMENTS = 120;
const SAFE_TYPES = new Set(["Button","CheckBox","RadioButton","TabItem","MenuItem","Hyperlink","ListItem","ComboBox","TreeItem"]);
function cleanBounds(value) {
  if (!value || typeof value !== "object") return null;
  const numbers = [value.x,value.y,value.width,value.height];
  if (!numbers.every(n => typeof n === "number" && Number.isFinite(n)) || Math.abs(value.x)>32768 || Math.abs(value.y)>32768 || value.width<0 || value.height<0 || value.width>10000 || value.height>10000) return null;
  return { x:value.x, y:value.y, width:value.width, height:value.height };
}
function createWindowsUiaService({ platform, helperPath, execFile, existsSync = fs.existsSync, systemRoot = process.env.SystemRoot || "" }) {
  async function inspect(windowTitle) {
    const title = typeof windowTitle === "string" ? windowTitle.trim() : "";
    if (platform !== "win32") return { ok:false, error:"unsupported-platform" };
    if (!helperPath || !existsSync(helperPath)) return { ok:false, error:"native-helper-unavailable" };
    if (!title || title.length > 180) return { ok:false, error:"invalid-window" };
    const executable = systemRoot ? path.join(systemRoot,"System32","WindowsPowerShell","v1.0","powershell.exe") : "powershell.exe";
    const args = ["-NoLogo","-NoProfile","-NonInteractive","-ExecutionPolicy","Bypass","-File",helperPath,"-WindowTitle",title];
    return new Promise(resolve => {
      execFile(executable,args,{windowsHide:true,timeout:5000,maxBuffer:256*1024,encoding:"utf8"},(error,stdout) => {
        if (error || typeof stdout !== "string" || stdout.length > 256*1024) return resolve({ok:false,error:error && error.killed ? "timeout" : "accessibility-unavailable"});
        let data;
        try { data = JSON.parse(stdout.replace(/^\uFEFF/,"").trim()); } catch { return resolve({ok:false,error:"invalid-helper-response"}); }
        if (!data || data.ok !== true || !Array.isArray(data.elements)) return resolve({ok:false,error:data && data.error === "selected-window-not-found" ? data.error : "accessibility-unavailable"});
        const elements = [];
        for (const item of data.elements.slice(0,MAX_ELEMENTS)) {
          if (!item || typeof item.controlType !== "string" || !SAFE_TYPES.has(item.controlType)) continue;
          const name = typeof item.name === "string" ? item.name.slice(0,80) : "";
          elements.push({controlType:item.controlType,name,enabled:item.enabled === true,offscreen:item.offscreen === true,bounds:cleanBounds(item.bounds)});
        }
        const processName = typeof data.processName === "string" ? data.processName.replace(/[^a-zA-Z0-9_.-]/g,"").slice(0,80) : "unknown";
        return resolve({ok:true,processName,windowBounds:cleanBounds(data.windowBounds),elements});
      });
    });
  }
  return Object.freeze({inspect});
}
module.exports = { createWindowsUiaService, cleanBounds, MAX_ELEMENTS, SAFE_TYPES };