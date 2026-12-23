"use strict";
const {contextBridge,ipcRenderer}=require("electron");
contextBridge.exposeInMainWorld("agentBar",Object.freeze({
 expand:()=>ipcRenderer.send("agent:expand"),minimise:()=>ipcRenderer.send("agent:minimise"),
 stop:()=>ipcRenderer.send("agent:stop"),submit:payload=>ipcRenderer.send("agent:submit",payload),
 onToggle:fn=>ipcRenderer.on("agent:toggle",()=>fn()),
 onState:fn=>ipcRenderer.on("agent:state",(_e,s)=>fn(s)),
 onEmergencyStop:fn=>ipcRenderer.on("agent:emergency-stop",()=>fn())
}));