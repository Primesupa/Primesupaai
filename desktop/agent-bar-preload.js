"use strict";
const {contextBridge,ipcRenderer}=require("electron");
contextBridge.exposeInMainWorld("agentBar",Object.freeze({
 expand:()=>ipcRenderer.send("agent:expand"),resize:height=>ipcRenderer.send("agent:resize",Number(height)),minimise:badge=>ipcRenderer.send("agent:minimise",Boolean(badge)),
 badge:on=>ipcRenderer.send("agent:badge",Boolean(on)),hide:()=>ipcRenderer.send("agent:hide"),openSettings:()=>ipcRenderer.send("agent:open-settings"),
 stop:()=>ipcRenderer.send("agent:stop"),submit:payload=>ipcRenderer.send("agent:submit",payload),
 onToggle:fn=>ipcRenderer.on("agent:toggle",()=>fn()),
 onOpen:fn=>ipcRenderer.on("agent:open",()=>fn()),
 onState:fn=>ipcRenderer.on("agent:state",(_e,s)=>fn(s)),
 onEmergencyStop:fn=>ipcRenderer.on("agent:emergency-stop",()=>fn()),
 onControlConfirmation:fn=>ipcRenderer.on("agent:control:confirmation",(_e,payload)=>fn(payload)),
 onPhase:fn=>ipcRenderer.on("agent:phase",(_e,payload)=>fn(payload)),
 onStatus:fn=>ipcRenderer.on("agent:status",(_e,payload)=>fn(payload)),
 onControlResult:fn=>ipcRenderer.on("agent:control:result",(_e,payload)=>fn(payload)),
 decideControl:(id,approved)=>ipcRenderer.send("agent:control:decision",{id:String(id),approved:Boolean(approved)}),
 onLiveMessage:fn=>ipcRenderer.on("agent:live:message",(_e,text)=>fn(text)),
 onLiveState:fn=>ipcRenderer.on("agent:live:state",(_e,connected)=>fn(Boolean(connected))),
 toggleMic:()=>ipcRenderer.send("agent:mic-toggle"),
 onMusic:fn=>ipcRenderer.on("agent:music",(_e,on)=>fn(on===true)),
 onVoiceLevel:fn=>ipcRenderer.on("agent:voice-level",(_e,level)=>fn(Number(level)||0)),
 onMicState:fn=>ipcRenderer.on("agent:mic-state",(_e,state)=>fn(state||{}))
}));
