(()=>{
 "use strict";
 const rail=document.querySelector("#chatScrollRail");
 const messages=document.querySelector("#messages");
 if(!rail||!messages)return;
 const track=rail.querySelector("#chatScrollTrack");
 const progress=rail.querySelector("#chatScrollProgress");
 const thumb=rail.querySelector("#chatScrollMarker");
 if(!track||!progress||!thumb)return;
 let dragging=false,dragOffset=0,frame=0;
 const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
 const maxScroll=()=>Math.max(0,messages.scrollHeight-messages.clientHeight);
 const maxTravel=()=>Math.max(0,rail.clientHeight-thumb.offsetHeight);
 function render(){
  frame=0;
  const range=maxScroll(),ratio=range?clamp(messages.scrollTop/range,0,1):0;
  thumb.style.setProperty("--marker-y",(maxTravel()*ratio)+"px");
  progress.style.transform="scaleY("+ratio+")";
  thumb.setAttribute("aria-valuenow",String(Math.round(ratio*100)));
  rail.hidden=range<=1;
 }
 function scheduleRender(){if(!frame)frame=window.requestAnimationFrame(render);}
 function scrollToRatio(ratio,behavior="auto"){
  messages.scrollTo({top:clamp(ratio,0,1)*maxScroll(),behavior});
  render();
 }
 function ratioFromPointer(clientY){
  const rect=rail.getBoundingClientRect(),travel=maxTravel();
  return travel?clamp((clientY-rect.top-dragOffset)/travel,0,1):0;
 }
 thumb.addEventListener("pointerdown",event=>{
  if(event.button!==0&&event.pointerType==="mouse")return;
  dragging=true;dragOffset=event.clientY-thumb.getBoundingClientRect().top;
  thumb.classList.add("is-dragging");thumb.setPointerCapture(event.pointerId);event.preventDefault();
 });
 thumb.addEventListener("pointermove",event=>{if(dragging)scrollToRatio(ratioFromPointer(event.clientY));});
 function stopDragging(){dragging=false;thumb.classList.remove("is-dragging");}
 thumb.addEventListener("pointerup",stopDragging);
 thumb.addEventListener("pointercancel",stopDragging);
 thumb.addEventListener("lostpointercapture",stopDragging);
 track.addEventListener("pointerdown",event=>{
  if(event.target===thumb||thumb.contains(event.target))return;
  dragOffset=thumb.offsetHeight/2;scrollToRatio(ratioFromPointer(event.clientY),"smooth");
 });
 thumb.addEventListener("keydown",event=>{
  const page=messages.clientHeight*.85;let target=null;
  if(event.key==="ArrowDown")target=messages.scrollTop+48;
  else if(event.key==="ArrowUp")target=messages.scrollTop-48;
  else if(event.key==="PageDown")target=messages.scrollTop+page;
  else if(event.key==="PageUp")target=messages.scrollTop-page;
  else if(event.key==="Home")target=0;
  else if(event.key==="End")target=maxScroll();
  if(target===null)return;event.preventDefault();
  messages.scrollTo({top:clamp(target,0,maxScroll()),behavior:"smooth"});
 });
 messages.addEventListener("scroll",scheduleRender,{passive:true});
 window.addEventListener("resize",scheduleRender,{passive:true});
 if(window.ResizeObserver){const observer=new ResizeObserver(scheduleRender);observer.observe(messages);observer.observe(rail);}
 if(window.MutationObserver){const mutations=new MutationObserver(scheduleRender);mutations.observe(messages,{childList:true,subtree:true,characterData:true});}
 render();
})();
