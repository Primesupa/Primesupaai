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
  function describeError(code){return ERRORS[code]||ERRORS.unavailable;}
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

  function init(win){
    const doc=win&&win.document;
    const bridge=win&&win.primesupaDesktop&&win.primesupaDesktop.screen;
    if(!doc||!bridge)return;
    const form=doc.getElementById("chatForm"),input=doc.getElementById("message"),menu=doc.getElementById("attachMenu");
    let skipNext=false,dialog=null,lastFocus=null;

    function close(){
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

    async function pick(afterSend){
      const parts=shell("Share your screen","Choose a screen or window. You'll see a preview before anything is sent.");
      const status=el(doc,"p","dsc-note","Looking for screens and windows…");
      status.setAttribute("role","status");
      const grid=el(doc,"div","dsc-grid");
      const actions=el(doc,"div","dsc-actions");
      const cancel=el(doc,"button","dsc-secondary","Cancel");cancel.type="button";cancel.addEventListener("click",close);
      actions.append(cancel);
      parts.card.append(status,grid,actions);
      mount(parts);
      let result;
      try{result=await bridge.list();}catch{result={ok:false,error:"unavailable"};}
      if(dialog!==parts.overlay)return;
      if(!result||!result.ok){showMessage(describeError(result&&result.error),()=>pick(afterSend));return;}
      status.textContent=result.sources.length?"Pick what Primesupa should look at.":"No screens or windows were found.";
      for(const source of result.sources){
        const button=el(doc,"button","dsc-source");button.type="button";
        const thumb=doc.createElement("img");thumb.src=source.thumbnail;thumb.alt="";thumb.width=180;thumb.height=112;
        button.append(thumb,el(doc,"span","dsc-source-name",(source.kind==="screen"?"Screen · ":"")+source.name));
        button.addEventListener("click",()=>preview(source,afterSend));
        grid.append(button);
      }
    }

    async function preview(source,afterSend){
      const parts=shell("Review before sending");
      const status=el(doc,"p","dsc-note","Capturing…");status.setAttribute("role","status");
      parts.card.append(status);
      mount(parts);
      let result;
      try{result=await bridge.capture(source.id);}catch{result={ok:false,error:"unavailable"};}
      if(dialog!==parts.overlay)return;
      if(!result||!result.ok){showMessage(describeError(result&&result.error),()=>pick(afterSend));return;}
      status.remove();
      const frame=el(doc,"div","dsc-preview");
      const img=doc.createElement("img");img.src=result.dataUrl;img.alt="Preview of "+source.name;
      frame.append(img);
      const note=el(doc,"p","dsc-note","Only this image is sent, once, to answer your question. It is not saved on this computer. If it shows passwords, banking or other private details, go back and choose a different window.");
      const actions=el(doc,"div","dsc-actions");
      const back=el(doc,"button","dsc-secondary","Choose again");back.type="button";back.addEventListener("click",()=>pick(afterSend));
      const cancel=el(doc,"button","dsc-secondary","Cancel");cancel.type="button";cancel.addEventListener("click",close);
      const send=el(doc,"button","dsc-primary","Send to Primesupa");send.type="button";
      send.addEventListener("click",async()=>{
        send.disabled=true;
        try{
          const blob=await(await win.fetch(result.dataUrl)).blob();
          const file=new win.File([blob],fileName(new Date()),{type:"image/jpeg"});
          if(typeof win.addPendingFiles!=="function")throw new Error("attach");
          await win.addPendingFiles([file]);
          close();
          if(afterSend)afterSend();else if(input)input.focus();
        }catch{send.disabled=false;note.textContent="The image couldn't be attached. Please try again.";}
      });
      actions.append(back,cancel,send);
      parts.card.append(frame,note,actions);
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

    // "What's on my screen?" offers the share instead of answering blind.
    if(form&&input){
      form.addEventListener("submit",event=>{
        if(skipNext){skipNext=false;return;}
        if(!wantsScreen(input.value))return;
        event.preventDefault();event.stopImmediatePropagation();
        open(()=>{skipNext=true;form.requestSubmit();});
      },true);
    }
  }

  return {wantsScreen,describeError,fileName,SCREEN_REQUEST,init};
});
