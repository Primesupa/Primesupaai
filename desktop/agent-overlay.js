"use strict";
const MAX_ANNOTATIONS=20, MAX_DURATION_MS=15000;
const COLORS=new Set(["#d7e5d5","#e8c67b","#ff8e86","#f5f4f1"]);
function finiteUnit(v){return typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1;}
function validateAnnotations(input){
 if(!Array.isArray(input)||input.length<1||input.length>MAX_ANNOTATIONS)return{ok:false,error:"invalid-annotations"};
 const annotations=[];
 for(const item of input){
  if(!item||typeof item!=="object"||!["circle","arrow","label","note"].includes(item.type))return{ok:false,error:"invalid-annotation"};
  const color=COLORS.has(item.color)?item.color:"#d7e5d5";
  if(item.type==="circle"){
   if(!finiteUnit(item.x)||!finiteUnit(item.y)||typeof item.radius!=="number"||!Number.isFinite(item.radius)||item.radius<.005||item.radius>.5)return{ok:false,error:"invalid-circle"};
   annotations.push({type:"circle",x:item.x,y:item.y,radius:item.radius,color});
  }else if(item.type==="arrow"){
   if(![item.x,item.y,item.x2,item.y2].every(finiteUnit))return{ok:false,error:"invalid-arrow"};
   annotations.push({type:"arrow",x:item.x,y:item.y,x2:item.x2,y2:item.y2,color});
  }else if(item.type==="note"){
   if(!finiteUnit(item.x)||!finiteUnit(item.y)||typeof item.text!=="string"||!item.text.trim()||item.text.length>160)return{ok:false,error:"invalid-note"};
   annotations.push({type:"note",x:item.x,y:item.y,text:item.text.replace(/[\r\n\t]+/g," ").trim(),color});
  }else{
   if(!finiteUnit(item.x)||!finiteUnit(item.y)||typeof item.text!=="string"||!item.text.trim()||item.text.length>100)return{ok:false,error:"invalid-label"};
   annotations.push({type:"label",x:item.x,y:item.y,text:item.text.trim(),color});
  }
 }
 return{ok:true,annotations};
}
function createAgentOverlay({BrowserWindow,screen,preloadPath,htmlPath,setTimer=setTimeout,clearTimer=clearTimeout}){
 let win=null,timer=null,pending=null,pendingCursor=null;
 function clear(){
  if(timer)clearTimer(timer);timer=null;pending=null;pendingCursor=null;
  if(win&&!win.isDestroyed()){win.webContents.send("agent-overlay:clear");win.webContents.send("agent-overlay:cursor",{hidden:true});win.hide();}
  return{ok:true};
 }
 function ensureWindow(display){
  if(win&&!win.isDestroyed()){win.setBounds(display.bounds);return win;}
  const current=new BrowserWindow({...display.bounds,show:false,frame:false,transparent:true,backgroundColor:"#00000000",resizable:false,movable:false,focusable:false,alwaysOnTop:true,skipTaskbar:true,hasShadow:false,autoHideMenuBar:true,webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true,preload:preloadPath}});
  win=current;current.setIgnoreMouseEvents(true,{forward:true});
  try{current.setAlwaysOnTop(true,"screen-saver");}catch{current.setAlwaysOnTop(true,"floating");}
  if(typeof current.setVisibleOnAllWorkspaces==="function")current.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:true});
  current.on("closed",()=>{if(win===current)win=null;});
  current.webContents.on("did-finish-load",()=>{if(win!==current||current.isDestroyed())return;if(pending)current.webContents.send("agent-overlay:annotations",pending);if(pendingCursor)current.webContents.send("agent-overlay:cursor",pendingCursor);});
  current.loadFile(htmlPath).catch(()=>{if(!current.isDestroyed())current.destroy();});
  return current;
 }
 function show(payload){
  const checked=validateAnnotations(payload&&payload.annotations);if(!checked.ok)return checked;
  const displays=screen.getAllDisplays(),display=displays.find(d=>String(d.id)===String(payload.displayId))||screen.getPrimaryDisplay();
  if(!display||!display.bounds)return{ok:false,error:"display-unavailable"};
  const duration=Number.isInteger(payload.durationMs)?Math.max(1000,Math.min(MAX_DURATION_MS,payload.durationMs)):8000;
  pending=checked.annotations;const current=ensureWindow(display);
  if(!current.isDestroyed()){current.setBounds(display.bounds);current.showInactive();current.webContents.send("agent-overlay:annotations",pending);}
  if(timer)clearTimer(timer);timer=setTimer(clear,duration);
  return{ok:true,count:pending.length,displayId:String(display.id),durationMs:duration};
 }
 // Moves the visible AI cursor. x/y are device-independent pixels inside the display's bounds.
 function cursor(payload){
  const p=payload&&typeof payload==="object"?payload:{};
  if(![p.x,p.y].every(n=>typeof n==="number"&&Number.isFinite(n)))return{ok:false,error:"invalid-cursor"};
  const displays=screen.getAllDisplays(),display=displays.find(d=>String(d.id)===String(p.displayId))||screen.getPrimaryDisplay();
  if(!display||!display.bounds)return{ok:false,error:"display-unavailable"};
  const b=display.bounds,x=Math.max(0,Math.min(b.width,p.x-b.x)),y=Math.max(0,Math.min(b.height,p.y-b.y));
  const label=typeof p.label==="string"?p.label.replace(/[\r\n\t]+/g," ").slice(0,40):"";
  pendingCursor={x,y,click:p.click===true,label};
  const current=ensureWindow(display);
  if(!current.isDestroyed()){current.setBounds(display.bounds);current.showInactive();current.webContents.send("agent-overlay:cursor",pendingCursor);}
  if(timer)clearTimer(timer);timer=setTimer(clear,12000);
  return{ok:true,displayId:String(display.id)};
 }
 return Object.freeze({show,clear,cursor});
}
module.exports={createAgentOverlay,validateAnnotations,MAX_ANNOTATIONS,MAX_DURATION_MS};