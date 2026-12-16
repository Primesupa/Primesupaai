(()=>{"use strict";
const layers=[...document.querySelectorAll(".workspace-space__stars,.workspace-space__nebula,.workspace-space__dust")];
const media=window.matchMedia("(prefers-reduced-motion: reduce)");
let pointerX=0,pointerY=0,frame=0,active=!document.hidden&&!media.matches;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const apply=()=>{frame=0;if(!active)return;layers.forEach((layer,index)=>{const depth=(index+1)*.55;layer.style.translate=(pointerX*depth).toFixed(2)+"px "+(pointerY*depth).toFixed(2)+"px";});};
const move=event=>{if(!active||!window.matchMedia("(min-width:760px)").matches)return;pointerX=clamp((event.clientX/window.innerWidth-.5)*15,-9,9);pointerY=clamp((event.clientY/window.innerHeight-.5)*11,-7,7);if(!frame)frame=requestAnimationFrame(apply);};
const reset=()=>{pointerX=0;pointerY=0;if(!frame)frame=requestAnimationFrame(()=>{frame=0;layers.forEach(layer=>{layer.style.translate="";});});};
const sync=()=>{active=!document.hidden&&!media.matches;if(!active)reset();};
function arriveAt(target){
 return new Promise(resolve=>{
  if(media.matches||document.hidden||!target||!target.isConnected||typeof Element==="undefined"||!Element.prototype.animate){resolve();return;}
  let layer,star,animation,settled=false,visibilityHandler;
  const finish=()=>{
   if(settled)return;settled=true;
   if(visibilityHandler)document.removeEventListener("visibilitychange",visibilityHandler);
   try{animation?.cancel();}catch(_){}
   layer?.remove();
   if(!document.hidden&&target.isConnected){
    target.classList.add("cosmic-impact");
    const message=target.closest(".message");
    message?.classList.add("cosmic-arrival-impact");
    window.setTimeout(()=>{target.classList.remove("cosmic-impact");message?.classList.remove("cosmic-arrival-impact");},850);
   }
   resolve();
  };
  try{
   const rect=target.getBoundingClientRect(),width=window.innerWidth,height=window.innerHeight;
   if(!rect.width||!rect.height||!width||!height){resolve();return;}
   const endX=rect.left+rect.width/2,endY=rect.top+rect.height/2;
   const fromRight=endX<width*.55,startX=fromRight?width+34:-34;
   const startY=clamp(endY+(Math.random()-.5)*height*.42,height*.12,height*.88);
   const bendX=(startX+endX)/2+(startY-endY)*.22;
   const bendY=(startY+endY)/2-(startX-endX)*.12;
   const angle=Math.atan2(endY-startY,endX-startX)*180/Math.PI;
   layer=document.createElement("div");layer.className="cosmic-arrival-layer";layer.setAttribute("aria-hidden","true");
   star=document.createElement("span");star.className="cosmic-arrival-star";star.style.setProperty("--arrival-angle",angle+"deg");layer.append(star);document.body.append(layer);
   const keyframes=Array.from({length:25},(_,index)=>{
    const t=index/24,u=1-t,x=u*u*startX+2*u*t*bendX+t*t*endX,y=u*u*startY+2*u*t*bendY+t*t*endY;
    const opacity=t<.1?t/.1:t>.9?(1-t)/.1:1,scale=.55+Math.sin(t*Math.PI)*.55;
    return {transform:"translate3d("+(x-12)+"px,"+(y-12)+"px,0) rotate("+angle+"deg) scale("+scale+")",opacity};
   });
   animation=star.animate(keyframes,{duration:860,easing:"cubic-bezier(.16,.78,.2,1)",fill:"forwards"});
   visibilityHandler=()=>{if(document.hidden)finish();};
   document.addEventListener("visibilitychange",visibilityHandler);
   animation.finished.then(finish,finish);
  }catch(_){layer?.remove();resolve();}
 });
}
document.addEventListener("pointermove",move,{passive:true});
document.addEventListener("pointerleave",reset,{passive:true});
document.addEventListener("visibilitychange",sync);
if(media.addEventListener)media.addEventListener("change",sync);else media.addListener(sync);
sync();window.PrimesupaWorkspaceSpace={arriveAt};
})();