"use strict";
(()=>{
 let active=null;
 const wait=ms=>new Promise(resolve=>window.setTimeout(resolve,ms));
 function csrfToken(){
  const pair=document.cookie.split(";").map(value=>value.trim()).find(value=>value.startsWith("primesupa_csrf="));
  if(!pair)return "";try{return decodeURIComponent(pair.slice("primesupa_csrf=".length));}catch{return "";}
 }
 function drawFrame(win,canvas,dataUrl){
  return new Promise((resolve,reject)=>{
   const image=new win.Image();
   image.onload=()=>{const context=canvas.getContext("2d");if(!context)return reject(new Error("Canvas is unavailable."));context.drawImage(image,0,0,canvas.width,canvas.height);resolve();};
   image.onerror=()=>reject(new Error("The live screen frame could not be decoded."));
   image.src=dataUrl;
  });
 }
 function formatControls(tree){
  const rows=(Array.isArray(tree.elements)?tree.elements:[]).slice(0,60).map(item=>{
   const label=item.name?" · "+String(item.name).slice(0,80):"",b=item.bounds;
   const bounds=b?" [x "+Math.round(b.x)+", y "+Math.round(b.y)+", w "+Math.round(b.width)+", h "+Math.round(b.height)+"]":"";
   return "- "+String(item.controlType||"Control").slice(0,40)+label+bounds;
  });
  return "\n\n[Accessible UI map for the selected window. Control labels only; typed field values and password contents were not collected.]\nApplication: "+String(tree.processName||"unknown").slice(0,80)+"\n"+rows.join("\n");
 }
 async function start(options){
  await stop();
  const win=options.window||window,doc=options.document||document,bridge=options.bridge;
  if(!bridge||!bridge.screen||!bridge.agent)throw new Error("Desktop bridge is unavailable.");
  if(!win.PrimesupaLiveBundle||!win.PrimesupaLiveBundle.LiveVisionClient)throw new Error("Live vision is not included in this build.");
  let screenStarted=false,audio=null,client=null;
  const canvas=doc.createElement("canvas");canvas.width=640;canvas.height=360;
  const session={active:true,client:null,bridge,audio,canvas,win};active=session;
  try{
   const started=await bridge.screen.start(options.source.id);
   if(!started||!started.ok)throw new Error("Screen access could not be started. Check the screen permission and try again.");
   screenStarted=true;
   let task=String(options.task||"").trim().slice(0,1000);
   if(options.includeControls){
    const tree=await bridge.agent.perception.inspect(options.source.name);
    if(!tree||!tree.ok)throw new Error("The selected window's accessible controls could not be read.");
    task+=formatControls(tree);
   }
   const first=await bridge.screen.snapshotLive();
   if(!first||!first.ok||!first.dataUrl)throw new Error("The first live screen frame could not be captured.");
   await drawFrame(win,canvas,first.dataUrl);
   const response=await win.fetch("/api/desktop/agent/live-session",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json","X-CSRF-Token":csrfToken()},body:"{}"});
   const token=await response.json().catch(()=>({}));
   if(!response.ok||!token.interactionId||!token.authToken)throw new Error(token.error||"Live vision could not start. Please try again.");
   audio=doc.createElement("audio");audio.autoplay=true;audio.playsInline=true;audio.setAttribute("aria-hidden","true");audio.style.cssText="position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:-10px;bottom:-10px";doc.body.append(audio);session.audio=audio;
   client=new win.PrimesupaLiveBundle.LiveVisionClient({
    onMessage:text=>bridge.agent.publishLiveMessage(text),
    onStatus:status=>{bridge.agent.setLiveState(status==="connected");if(status==="ended"||status==="offline")void stop();},
    onError:message=>{bridge.agent.publishLiveMessage("Live vision: "+String(message).slice(0,300));void stop();},
    onToolCall:async(name,args)=>{
     if(name==="draw_guide_annotations")return bridge.agent.overlay.show(args);
     if(name==="clear_guide_annotations")return bridge.agent.overlay.clear();
     return{ok:false,error:"Unknown Guide tool."};
    }
   });
   session.client=client;
   await client.connect({interactionId:token.interactionId,authToken:token.authToken,canvas,audioElement:audio});
   await client.sendText(task);
   bridge.agent.setLiveState(true);
   session.pump=(async()=>{
    while(session.active&&active===session){
     await wait(1000);if(!session.active||active!==session)break;
     const frame=await bridge.screen.snapshotLive();
     if(!frame||!frame.ok){if(frame&&frame.error==="too-fast")continue;throw new Error("Live screen capture stopped. Press STOP and start again.");}
     await drawFrame(win,canvas,frame.dataUrl);
    }
   })().catch(async error=>{if(session.active&&active===session){if(options.onError)options.onError(error);await stop();}});
   if(options.onStatus)options.onStatus("connected");
   return true;
  }catch(error){
   session.active=false;if(client)await client.stop();if(screenStarted)await bridge.screen.stop();
   if(bridge.agent.overlay)await bridge.agent.overlay.clear();if(audio&&audio.parentNode)audio.remove();
   if(active===session)active=null;bridge.agent.setLiveState(false);throw error;
  }
 }
 async function stop(){
  const session=active;if(!session)return;active=null;session.active=false;
  try{if(session.client)await session.client.stop();}catch{}
  try{await session.bridge.screen.stop();}catch{}
  try{await session.bridge.agent.overlay.clear();}catch{}
  try{session.bridge.agent.setLiveState(false);}catch{}
  if(session.audio&&session.audio.parentNode)session.audio.remove();
 }
 async function sendText(text){if(!active||!active.client)return false;return active.client.sendText(text);}
 window.PrimesupaLiveAgent=Object.freeze({start,stop,sendText,get connected(){return Boolean(active&&active.client);}});
})();