"use strict";
const{contextBridge,ipcRenderer}=require("electron");
contextBridge.exposeInMainWorld("agentOverlay",Object.freeze({
 onAnnotations(fn){if(typeof fn!=="function")return()=>{};const listener=(_e,data)=>fn(data);ipcRenderer.on("agent-overlay:annotations",listener);return()=>ipcRenderer.removeListener("agent-overlay:annotations",listener);},
 onCursor(fn){if(typeof fn!=="function")return()=>{};const listener=(_e,data)=>fn(data);ipcRenderer.on("agent-overlay:cursor",listener);return()=>ipcRenderer.removeListener("agent-overlay:cursor",listener);},
 onClear(fn){if(typeof fn!=="function")return()=>{};const listener=()=>fn();ipcRenderer.on("agent-overlay:clear",listener);return()=>ipcRenderer.removeListener("agent-overlay:clear",listener);}
}));