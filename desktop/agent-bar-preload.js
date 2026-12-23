"use strict";
const {contextBridge,ipcRenderer}=require("electron");
contextBridge.exposeInMainWorld("agentBar",Object.freeze({
 expand:()=>ipcRenderer.send("agent:expand"),resize:height=>ipcRenderer.send("agent:resize",Number(height)),minimise:()=>ipcRenderer.send("agent:minimise"),
 stop:()=>ipcRenderer.send("agent:stop"),submit:payload=>ipcRenderer.send("agent:submit",payload),
 permissions:Object.freeze({
  status:()=>ipcRenderer.invoke("agent:permissions:status"),
  grant:key=>ipcRenderer.invoke("agent:permissions:grant",String(key)),
  revoke:key=>ipcRenderer.invoke("agent:permissions:revoke",String(key)),
  onState:fn=>ipcRenderer.on("agent:permissions:state",(_e,s)=>fn(s))
 }),
 workspace:Object.freeze({list:()=>ipcRenderer.invoke("agent:workspace:list"),read:relativePath=>ipcRenderer.invoke("agent:workspace:read",String(relativePath)),write:(relativePath,content)=>ipcRenderer.invoke("agent:workspace:write",String(relativePath),String(content)),search:query=>ipcRenderer.invoke("agent:workspace:search",String(query))}),
 onToggle:fn=>ipcRenderer.on("agent:toggle",()=>fn()),
 onState:fn=>ipcRenderer.on("agent:state",(_e,s)=>fn(s)),
 onEmergencyStop:fn=>ipcRenderer.on("agent:emergency-stop",()=>fn()),
 onControlConfirmation:fn=>ipcRenderer.on("agent:control:confirmation",(_e,payload)=>fn(payload)),
 onControlResult:fn=>ipcRenderer.on("agent:control:result",(_e,payload)=>fn(payload)),
 decideControl:(id,approved)=>ipcRenderer.send("agent:control:decision",{id:String(id),approved:Boolean(approved)}),
 onLiveMessage:fn=>ipcRenderer.on("agent:live:message",(_e,text)=>fn(text)),
 onLiveState:fn=>ipcRenderer.on("agent:live:state",(_e,connected)=>fn(Boolean(connected))),
 toggleMic:()=>ipcRenderer.send("agent:mic-toggle"),
 onMicState:fn=>ipcRenderer.on("agent:mic-state",(_e,state)=>fn(state||{}))
}));