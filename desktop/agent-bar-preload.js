"use strict";
const {contextBridge,ipcRenderer}=require("electron");
contextBridge.exposeInMainWorld("agentBar",Object.freeze({
 expand:()=>ipcRenderer.send("agent:expand"),resize:height=>ipcRenderer.send("agent:resize",Number(height)),minimise:badge=>ipcRenderer.send("agent:minimise",Boolean(badge)),
 hide:()=>ipcRenderer.send("agent:hide"),openSettings:()=>ipcRenderer.send("agent:open-settings"),
 stop:()=>ipcRenderer.send("agent:stop"),submit:payload=>ipcRenderer.send("agent:submit",payload),
 onToggle:fn=>ipcRenderer.on("agent:toggle",()=>fn()),
 onOpen:fn=>ipcRenderer.on("agent:open",()=>fn()),
 onState:fn=>ipcRenderer.on("agent:state",(_e,s)=>fn(s)),
 onEmergencyStop:fn=>ipcRenderer.on("agent:emergency-stop",()=>fn()),
 onLiveState:fn=>ipcRenderer.on("agent:live:state",(_e,connected)=>fn(Boolean(connected))),
 toggleMic:()=>ipcRenderer.send("agent:mic-toggle"),
 onVoiceLevel:fn=>ipcRenderer.on("agent:voice-level",(_e,level)=>fn(Number(level)||0)),
 onMicState:fn=>ipcRenderer.on("agent:mic-state",(_e,state)=>fn(state||{}))
}));
