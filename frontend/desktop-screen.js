(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  if(root)root.PrimesupaDesktopScreen=api;
  if(root&&root.document&&typeof root.document.addEventListener==="function"){
    const start=()=>api.init(root);
    if(root.document.readyState==="loading")root.document.addEventListener("DOMContentLoaded",start);
    else start();
  }
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  // Typing something like "what is on my screen?" offers to share it; nothing is captured until the user presses Send.
  const SCREEN_REQUEST=/\b(?:look(?:ing)?\s+at|see|check|view|read|analy[sz]e|describe|what(?:'s|\s+is)\s+on|what\s+(?:am\s+i|i'?m)\s+(?:seeing|looking\s+at))\b[^.?!\n]{0,40}\b(?:my|the|this)?\s*(?:screen|monitor|display|desktop)\b/i;
  const ERRORS={
    permission:"Primesupa needs permission to record your screen. Open System Settings, then Privacy & Security, then Screen Recording, turn on Primesupa, and try again.",
    unavailable:"Your screen couldn't be read right now. Please try again.",
    expired:"That choice expired. Please pick it again.",
    "too-fast":"One moment, then try again.",
    gone:"That window is no longer available. Please pick another.",
    "too-large":"That capture is too large to send. Try a single window instead of the whole screen.",
    denied:"Screen sharing is only available in the Primesupa desktop app."
  };

  function wantsScreen(text){return SCREEN_REQUEST.test(String(text||""));}
  function describeError(code,detail){
    const text=ERRORS[code]||ERRORS.unavailable;
    const reason=String(detail||"").trim();
    return reason&&(!ERRORS[code]||code==="unavailable")?text+" (Reason: "+reason+")":text;
  }
  function fileName(now){
    const d=now instanceof Date?now:new Date();
    const p=n=>String(n).padStart(2,"0");
    return "screen-"+d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+"-"+p(d.getHours())+p(d.getMinutes())+p(d.getSeconds())+".jpg";
  }

  function el(doc,tag,className,text){
    const node=doc.createElement(tag);
    if(className)node.className=className;
    if(text!==undefined)node.textContent=text;
    return node;
  }

  // Turns the capture's data: URL into a Blob without fetch(), which the page's content policy blocks.
  function dataUrlToBlob(win,dataUrl){
    const parts=String(dataUrl||"").split(",");
    const mime=(parts[0].match(/^data:([^;,]+)/)||[])[1]||"image/jpeg";
    const binary=win.atob(parts.slice(1).join(","));
    const bytes=new win.Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
    return new win.Blob([bytes],{type:mime});
  }

  function init(win){
    const doc=win&&win.document;
    const bridge=win&&win.primesupaDesktop&&win.primesupaDesktop.screen;
    if(!doc||!bridge)return;
    const form=doc.getElementById("chatForm"),input=doc.getElementById("message"),menu=doc.getElementById("attachMenu");
    const agentBridge=win.primesupaDesktop&&win.primesupaDesktop.agent;
    let skipNext=false,dialog=null,lastFocus=null,agentTaskPending=false,agentTaskStarted=false,agentTaskMode="guide";

    function close(){
      if(agentTaskPending&&!agentTaskStarted&&agentBridge&&typeof agentBridge.setRequestState==="function")agentBridge.setRequestState(false,"Task cancelled before starting.");
      agentTaskPending=false;agentTaskStarted=false;
      if(!dialog)return;
      dialog.remove();dialog=null;
      doc.removeEventListener("keydown",onKey,true);
      if(lastFocus&&lastFocus.focus)lastFocus.focus();
    }
    function onKey(event){if(event.key==="Escape"){event.stopPropagation();close();}}

    function shell(title,lead){
      const overlay=el(doc,"div","dsc-overlay");
      const card=el(doc,"section","dsc-card");
      card.setAttribute("role","dialog");card.setAttribute("aria-modal","true");card.setAttribute("aria-labelledby","dscTitle");
      const heading=el(doc,"h2","dsc-title",title);heading.id="dscTitle";
      card.append(heading);
      if(lead)card.append(el(doc,"p","dsc-lead",lead));
      overlay.append(card);
      return {overlay,card};
    }
    function mount(parts){
      if(dialog)dialog.remove();
      dialog=parts.overlay;
      doc.body.appendChild(dialog);
      const focusable=dialog.querySelector("button");
      if(focusable)focusable.focus();
    }

    function showMessage(text,onRetry){
      const parts=shell("Share your screen");
      parts.card.append(el(doc,"p","dsc-note",text));
      const actions=el(doc,"div","dsc-actions");
      const closeButton=el(doc,"button","dsc-secondary","Close");closeButton.type="button";closeButton.addEventListener("click",close);
      actions.append(closeButton);
      if(onRetry){const retry=el(doc,"button","dsc-primary","Try again");retry.type="button";retry.addEventListener("click",onRetry);actions.append(retry);}
      parts.card.append(actions);
      mount(parts);
    }

    async function pick(afterSend,onChoose){
      const parts=shell("Share your screen",onChoose?"Choose the screen or window Primesupa may look at while you chat.":"Choose a screen or window. You'll see a preview before anything is sent.");
      const status=el(doc,"p","dsc-note","Looking for screens and windows…");
      status.setAttribute("role","status");
      const grid=el(doc,"div","dsc-grid");
      const actions=el(doc,"div","dsc-actions");
      const cancel=el(doc,"button","dsc-secondary","Cancel");cancel.type="button";cancel.addEventListener("click",close);
      actions.append(cancel);
      parts.card.append(status,grid,actions);
      mount(parts);
      let result;
      try{result=await bridge.list();}catch(error){result={ok:false,error:"unavailable",detail:String(error&&error.message||"").slice(0,90)};}
      if(dialog!==parts.overlay)return;
      if(!result||!result.ok){showMessage(describeError(result&&result.error,result&&result.detail),()=>pick(afterSend,onChoose));return;}
      status.textContent=result.sources.length?"Pick what Primesupa should look at.":"No screens or windows were found.";
      const groups=[["Screens",result.sources.filter(item=>item.kind==="screen")],["Windows",result.sources.filter(item=>item.kind!=="screen")]];
      for(const [label,items] of groups){
        if(!items.length)continue;
        parts.card.insertBefore(el(doc,"h3","dsc-group",label),actions);
        const section=el(doc,"div","dsc-grid");
        parts.card.insertBefore(section,actions);
        for(const source of items){
          const button=el(doc,"button","dsc-source");button.type="button";
          const thumb=doc.createElement("img");thumb.src=source.thumbnail;thumb.alt="";thumb.width=180;thumb.height=112;
          button.append(thumb,el(doc,"span","dsc-source-name",source.name));
          button.addEventListener("click",()=>(onChoose?onChoose(source):preview(source,afterSend)));
          section.append(button);
        }
      }
      grid.remove();
    }

    async function preview(source,afterSend){
      const parts=shell(agentTaskPending&&agentTaskMode==="control"?"Confirm Control Mode window":"Review before sending");
      const status=el(doc,"p","dsc-note","Capturing…");status.setAttribute("role","status");
      parts.card.append(status);
      mount(parts);
      let result;
      try{result=await bridge.capture(source.id);}catch(error){result={ok:false,error:"unavailable",detail:String(error&&error.message||"").slice(0,90)};}
      if(dialog!==parts.overlay)return;
      if(!result||!result.ok){showMessage(describeError(result&&result.error,result&&result.detail),()=>pick(afterSend));return;}
      status.remove();
      const frame=el(doc,"div","dsc-preview");
      const img=doc.createElement("img");img.src=result.dataUrl;img.alt="Preview of "+source.name;
      frame.append(img);
      const note=el(doc,"p","dsc-note",agentTaskPending&&agentTaskMode==="control"?"Control Mode can interact only with this selected window using Windows Accessibility. Each click requires your approval. Passwords and authentication codes are blocked. Move the mouse, press STOP or Escape to take control.":"Only this image is sent, once, to answer your question. It is not saved on this computer. If it shows passwords, banking or other private details, go back and choose a different window.");
      if(agentTaskPending&&agentTaskMode==="control"&&source.kind!=="window"){showMessage("Control Mode needs one selected application window. Choose a window rather than an entire screen.",()=>pick(afterSend));return;}
      const options=el(doc,"div","dsc-options");
      let includeControls=null,liveVision=null,includeMic=null;
      const perception=win.primesupaDesktop&&win.primesupaDesktop.agent&&win.primesupaDesktop.agent.perception;
      if(agentTaskPending&&source.kind==="window"&&input&&perception&&typeof perception.status==="function"&&typeof perception.inspect==="function"){
        let accessState=null;
        try{accessState=await perception.status();}catch{}
        if(dialog!==parts.overlay)return;
        if(accessState&&accessState.ready){
          const option=el(doc,"label","dsc-note");
          includeControls=doc.createElement("input");includeControls.type="checkbox";
          option.append(includeControls,el(doc,"span",""," Also include accessible control labels for this window (no typed field or password values)."));
          options.append(option);
        }else if(accessState&&accessState.supported){
          options.append(el(doc,"p","dsc-note","To include accessible control labels, grant ACCESSIBILITY in the floating agent bar first."));
        }
      }
      const desktopBridge=win.primesupaDesktop;
      if(agentTaskPending&&win.PrimesupaLiveAgent&&win.PrimesupaLiveBundle&&win.PrimesupaLiveBundle.LiveVisionClient&&desktopBridge&&desktopBridge.screen&&typeof desktopBridge.screen.snapshotLive==="function"){
        const liveOption=el(doc,"label","dsc-note");
        liveVision=doc.createElement("input");liveVision.type="checkbox";
        if(agentTaskPending){liveVision.checked=true;}
        if(agentTaskPending&&agentTaskMode==="control"){liveVision.disabled=true;}
        liveOption.append(liveVision,el(doc,"span","",agentTaskPending&&agentTaskMode==="control"?" Start Control Mode · live view of this window. Primesupa can use safe UI controls, with your confirmation before every click.":" Start Live Vision · stream this selected screen at about 1 frame/second until you press STOP. Frames are not saved."));
        options.append(liveOption);
        if(desktopBridge.agent.permissions&&typeof desktopBridge.agent.permissions.status==="function"){
          let permissionState=null;try{permissionState=await desktopBridge.agent.permissions.status();}catch{}
          if(dialog!==parts.overlay)return;
          if(permissionState&&permissionState.permissions&&permissionState.permissions.microphone&&permissionState.permissions.microphone.ready){
            const micOption=el(doc,"label","dsc-note");
            includeMic=doc.createElement("input");includeMic.type="checkbox";
            micOption.append(includeMic,el(doc,"span",""," Include microphone input (optional). You can mute it with MUTE; STOP ends microphone capture."));
            options.append(micOption);
          }else{
            options.append(el(doc,"p","dsc-note","To enable voice input, grant MICROPHONE in the floating agent Access panel first."));
          }
        }
      }
      const actions=el(doc,"div","dsc-actions");
      const back=el(doc,"button","dsc-secondary","Choose again");back.type="button";back.addEventListener("click",()=>pick(afterSend));
      const cancel=el(doc,"button","dsc-secondary","Cancel");cancel.type="button";cancel.addEventListener("click",close);
      const send=el(doc,"button","dsc-primary","Send to Primesupa");send.type="button";
      send.addEventListener("click",async()=>{
        send.disabled=true;
        const originalText=input?input.value:"";
        try{
          if(liveVision&&liveVision.checked){
            send.textContent="Starting Live Vision…";
            await win.PrimesupaLiveAgent.start({
              window:win,document:doc,bridge:win.primesupaDesktop,source,task:originalText,mode:agentTaskMode,
              includeControls:Boolean(includeControls&&includeControls.checked),
              includeMic:Boolean(includeMic&&includeMic.checked),
              onError:message=>notice("Live vision stopped: "+String(message||"connection ended").slice(0,180))
            });
            agentTaskStarted=true;
            close();
            return;
          }
          if(includeControls&&includeControls.checked){
            send.textContent="Reading controls…";
            const tree=await perception.inspect(source.name);
            if(!tree||!tree.ok){
              note.textContent="The controls could not be read. Uncheck the option to send the screenshot only.";
              send.textContent="Send to Primesupa";send.disabled=false;return;
            }
            const rows=(Array.isArray(tree.elements)?tree.elements:[]).slice(0,60).map(item=>{
              const label=item.name?" · "+item.name:"";
              const bounds=item.bounds?" [x "+Math.round(item.bounds.x)+", y "+Math.round(item.bounds.y)+", w "+Math.round(item.bounds.width)+", h "+Math.round(item.bounds.height)+"]":"";
              return "- "+String(item.controlType||"Control").slice(0,40)+label+bounds;
            });
            const context="\n\n[Accessible UI map for the selected window. Control labels only; typed field values and password contents were not collected.]\nApplication: "+String(tree.processName||"unknown").slice(0,80)+"\n"+rows.join("\n");
            if(input){input.value=(originalText+context).slice(0,9000);input.dispatchEvent(new win.Event("input",{bubbles:true}));}
          }
          const blob=dataUrlToBlob(win,result.dataUrl);
          const file=new win.File([blob],fileName(new Date()),{type:"image/jpeg"});
          if(typeof win.addPendingFiles!=="function")throw new Error("attach");
          await win.addPendingFiles([file]);
          if(agentTaskPending&&agentBridge&&typeof agentBridge.setRequestState==="function")agentBridge.setRequestState(false,"Task sent to chat.");
          agentTaskStarted=true;
          close();
          if(afterSend)afterSend();else if(input)input.focus();
        }catch(error){
          if(input){input.value=originalText;input.dispatchEvent(new win.Event("input",{bubbles:true}));}
          send.textContent="Send to Primesupa";send.disabled=false;note.textContent=error instanceof Error?String(error.message).slice(0,220):"The image or accessibility context couldn't be attached. Please try again.";
        }
      });
      actions.append(back,cancel,send);
      parts.card.append(frame,note,options,actions);
      mount(parts);
      send.focus();
    }

    function open(afterSend){
      lastFocus=doc.activeElement;
      doc.addEventListener("keydown",onKey,true);
      pick(afterSend);
    }

    // Attach menu entry.
    if(menu){
      const item=el(doc,"button","attach-menu-item");
      item.id="shareScreenItem";item.type="button";item.setAttribute("role","menuitem");
      const icon=el(doc,"span","attach-menu-icon","▭");
      const text=el(doc,"span");
      text.append(el(doc,"b","","Share my screen"),el(doc,"small","","Pick a screen or window and review it first"));
      item.append(icon,text);
      item.addEventListener("click",()=>{menu.hidden=true;open(null);});
      const note=menu.querySelector(".attach-menu-note");
      menu.insertBefore(item,note||null);
    }


    // Live sharing: pick one screen or window; while it is on, a fresh image of just that source is attached
    // each time a message is sent. Nothing is captured between messages.
    let live=false,busy=false,toggle=null,chip=null,chipName=null;
    const svgNs="http://www.w3.org/2000/svg";
    function monitorIcon(){
      const svg=doc.createElementNS(svgNs,"svg");
      svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");
      const rect=doc.createElementNS(svgNs,"rect");
      rect.setAttribute("x","3");rect.setAttribute("y","4");rect.setAttribute("width","18");rect.setAttribute("height","12");rect.setAttribute("rx","2");
      const stand=doc.createElementNS(svgNs,"path");
      stand.setAttribute("d","M8 20h8M12 16v4");
      svg.append(rect,stand);
      return svg;
    }
    function setLive(on,name){
      live=on;
      if(toggle){
        toggle.classList.toggle("is-live",on);
        toggle.setAttribute("aria-pressed",on?"true":"false");
        toggle.setAttribute("aria-label",on?"Stop sharing my screen":"Share my screen with Primesupa");
        toggle.title=on?"Stop sharing your screen":"Share your screen while you chat";
      }
      if(chip){chip.hidden=!on;if(on&&chipName)chipName.textContent=name||"your screen";}
    }
    async function stopLive(){
      try{if(win.primesupaVoice)win.primesupaVoice.setTalk(false);}catch{}
      try{await bridge.stop();}catch{}
      setLive(false);
    }
    function notice(text){
      lastFocus=doc.activeElement;
      doc.addEventListener("keydown",onKey,true);
      showMessage(text);
    }
    function confirmLive(source){
      const parts=shell("Let Primesupa look while you chat?");
      parts.card.append(el(doc,"p","dsc-lead","Sharing: "+(source.kind==="screen"?"Screen · ":"")+source.name));
      parts.card.append(el(doc,"p","dsc-note","Each time you send a message, Primesupa takes a fresh picture of this "+(source.kind==="screen"?"screen":"window")+" and sends it with your question, so it can see what you are doing right now. Nothing is captured between messages and nothing is saved on this computer. Stop any time with the button next to the microphone."));
      const actions=el(doc,"div","dsc-actions");
      const back=el(doc,"button","dsc-secondary","Choose again");back.type="button";back.addEventListener("click",()=>pick(null,confirmLive));
      const cancel=el(doc,"button","dsc-secondary","Cancel");cancel.type="button";cancel.addEventListener("click",close);
      const go=el(doc,"button","dsc-primary","Start sharing");go.type="button";
      go.addEventListener("click",async()=>{
        go.disabled=true;
        let result;
        try{result=await bridge.start(source.id);}catch(error){result={ok:false,error:"unavailable",detail:String(error&&error.message||"").slice(0,90)};}
        if(!result||!result.ok){showMessage(describeError(result&&result.error,result&&result.detail),()=>pick(null,confirmLive));return;}
        setLive(true,result.name);
        close();
        if(input)input.focus();
      });
      actions.append(back,cancel,go);
      parts.card.append(actions);
      mount(parts);
    }
    function openLive(){
      lastFocus=doc.activeElement;
      doc.addEventListener("keydown",onKey,true);
      pick(null,confirmLive);
    }
    function wait(ms){return new Promise(resolve=>win.setTimeout(resolve,ms));}
    async function attachLive(){
      let result;
      for(let attempt=0;attempt<2;attempt++){
        try{result=await bridge.snapshot();}catch(error){result={ok:false,error:"unavailable",detail:String(error&&error.message||"").slice(0,90)};}
        if(result&&result.ok)break;
        if(result&&result.error==="too-fast"){await wait(1700);continue;}
        break;
      }
      if(!result||!result.ok){
        const code=result&&result.error;
        if(code==="gone"||code==="permission"||code==="no-session"){
          setLive(false);
          notice(code==="gone"?"The window you were sharing was closed, so sharing stopped. Your message is still here. Start sharing again, or press send to continue without it.":describeError(code,result&&result.detail));
        }else{
          notice(describeError(code,result&&result.detail));
        }
        return false;
      }
      try{
        const blob=dataUrlToBlob(win,result.dataUrl);
        const file=new win.File([blob],fileName(new Date()),{type:"image/jpeg"});
        if(typeof win.addPendingFiles!=="function")throw new Error("attach");
        const added=await win.addPendingFiles([file],{live:true,replaceLive:true});
        if(!added){
          notice("The picture of your screen couldn't be attached. Remove other attached images or files, or choose a smaller screen, then try again.");
          return false;
        }
        return true;
      }catch{
        notice("The picture of your screen couldn't be attached. Please try again.");
        return false;
      }
    }
    const actionsRow=doc.querySelector(".composer-actions"),mic=doc.getElementById("dictationButton");
    if(actionsRow&&mic){
      chip=el(doc,"span","live-screen-chip");chip.hidden=true;chip.setAttribute("role","status");
      chip.append(el(doc,"i","live-screen-dot"));
      chipName=el(doc,"span","live-screen-name","your screen");
      const chipStop=el(doc,"button","live-screen-stop","Stop");chipStop.type="button";chipStop.setAttribute("aria-label","Stop sharing my screen");
      chipStop.addEventListener("click",stopLive);
      const talk=el(doc,"button","live-screen-talk","Talk");talk.type="button";talk.setAttribute("aria-pressed","false");
      talk.title="Hands-free: speak, it sends with a fresh picture of your screen, and the reply is read aloud";
      talk.addEventListener("click",()=>{
        const voice=win.primesupaVoice;
        if(!voice)return;
        const on=!voice.isTalk();
        voice.setTalk(on);
        talk.setAttribute("aria-pressed",on?"true":"false");
        talk.classList.toggle("is-on",on);
        talk.textContent=on?"Talking":"Talk";
      });
      win.addEventListener("primesupa-talk-change",event=>{
        const on=Boolean(event.detail&&event.detail.on);
        talk.setAttribute("aria-pressed",on?"true":"false");talk.classList.toggle("is-on",on);talk.textContent=on?"Talking":"Talk";
      });
      chip.append(el(doc,"span","live-screen-label","Sharing"),chipName,talk,chipStop);
      toggle=el(doc,"button","live-screen-button");toggle.id="liveScreenButton";toggle.type="button";
      toggle.append(monitorIcon());
      toggle.addEventListener("click",()=>{if(live)stopLive();else openLive();});
      actionsRow.insertBefore(chip,mic);
      actionsRow.insertBefore(toggle,mic);
      setLive(false);
      Promise.resolve().then(()=>bridge.status()).then(state=>{if(state&&state.ok&&state.active)setLive(true,state.name);}).catch(()=>{});
    }

    // "What's on my screen?" offers the share instead of answering blind.
    if(form&&input){
      form.addEventListener("submit",event=>{
        if(skipNext){skipNext=false;return;}
        if(live&&input.value.trim()){
          event.preventDefault();event.stopImmediatePropagation();
          if(busy)return;
          busy=true;
          attachLive().then(ok=>{busy=false;if(ok){skipNext=true;form.requestSubmit();}},()=>{busy=false;});
          return;
        }
        if(!wantsScreen(input.value))return;
        event.preventDefault();event.stopImmediatePropagation();
        open(()=>{skipNext=true;form.requestSubmit();});
      },true);
    }

    // Guided inspection remains user-controlled: select, review and explicitly send the capture.
    if(agentBridge&&typeof agentBridge.onRequest==="function"){
      agentBridge.onRequest(payload=>{
        const task=String(payload&&payload.task||"").trim().slice(0,1000);
        if(!task||!form||!input||!payload||!["guide","control"].includes(payload.mode))return;
        const begin=()=>{
          agentTaskMode=payload.mode;
          agentTaskPending=true;
          agentTaskStarted=false;
          input.value=task;
          input.dispatchEvent(new win.Event("input",{bubbles:true}));
          if(live){void stopLive().then(()=>open(()=>{skipNext=true;form.requestSubmit();}));return;}
          open(()=>{skipNext=true;form.requestSubmit();});
        };
        if(payload.mode==="control"){
          const permissionBridge=agentBridge.permissions;
          Promise.resolve(permissionBridge&&permissionBridge.status?permissionBridge.status():null).then(state=>{
            if(!state||!state.permissions||!state.permissions.controlMode||!state.permissions.controlMode.ready){if(agentBridge.setRequestState)agentBridge.setRequestState(false,"Control Mode permissions are not ready.");notice("Control Mode is not ready. Open Supacactus settings and turn on screen and computer access first.");return;}
            begin();
          }).catch(()=>{if(agentBridge.setRequestState)agentBridge.setRequestState(false,"Control Mode permissions could not be checked.");notice("Control Mode permissions could not be checked. Please try again.");});
          return;
        }
        begin();
      });
    }
    if(agentBridge&&typeof agentBridge.onLiveText==="function"){
      agentBridge.onLiveText(payload=>{
        const text=String(payload&&payload.text||"").trim();
        if(text&&win.PrimesupaLiveAgent)win.PrimesupaLiveAgent.sendText(text).catch(()=>(agentBridge.publishNotice?agentBridge.publishNotice({text:"The live session could not send that message.",category:"error",key:"send-failed"}):0));
      });
    }
    if(agentBridge&&typeof agentBridge.onMicToggle==="function"){
      agentBridge.onMicToggle(()=>{if(win.PrimesupaLiveAgent)win.PrimesupaLiveAgent.toggleMic();});
    }
    if(agentBridge&&typeof agentBridge.onMicDisable==="function"){
      agentBridge.onMicDisable(()=>{if(win.PrimesupaLiveAgent)win.PrimesupaLiveAgent.disableMic();});
    }
    if(agentBridge&&typeof agentBridge.onStop==="function"){
      agentBridge.onStop(()=>{if(win.PrimesupaLiveAgent)win.PrimesupaLiveAgent.stop();stopLive();close();});
    }
    win.addEventListener("beforeunload",()=>{if(win.PrimesupaLiveAgent)win.PrimesupaLiveAgent.stop();},{once:true});
  }

  return {wantsScreen,describeError,fileName,SCREEN_REQUEST,init};
});
