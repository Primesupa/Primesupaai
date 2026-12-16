(()=>{"use strict";
const layers=[...document.querySelectorAll(".workspace-space__stars,.workspace-space__nebula,.workspace-space__dust")];
const media=window.matchMedia("(prefers-reduced-motion: reduce)");
let pointerX=0,pointerY=0,frame=0,active=!document.hidden&&!media.matches;

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
function mountUniverseCanvas(){
 const host=document.querySelector(".workspace-space");
 if(!host||host.querySelector(".workspace-space__canvas"))return;
 const canvas=document.createElement("canvas");
 canvas.className="workspace-space__canvas";
 canvas.setAttribute("aria-hidden","true");
 host.append(canvas);
 const ctx=canvas.getContext("2d",{alpha:true,desynchronized:true});
 if(!ctx){canvas.remove();return;}
 let width=0,height=0,dpr=1,stars=[],raf=0,last=0,streak=null,nextStreak=0,enabled=false;
 const random=(min,max)=>min+Math.random()*(max-min);
 const reduced=()=>media.matches;
 function resize(){
  width=Math.max(1,window.innerWidth);height=Math.max(1,window.innerHeight);
  dpr=Math.min(window.devicePixelRatio||1,1.5);
  canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  canvas.style.width=width+"px";canvas.style.height=height+"px";
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const count=Math.min(width<700?105:190,Math.round(width*height/(width<700?6200:5200)));
  stars=Array.from({length:count},()=>({x:random(0,width),y:random(0,height),size:random(.35,1.35),depth:random(.25,1),phase:random(0,Math.PI*2),twinkle:random(.5,1.6),hue:Math.random()<.22?random(205,225):random(0,0)}));
  streak=null;nextStreak=performance.now()+random(6500,11500);
  if(reduced())draw(performance.now(),true);
 }
 function drawNebula(time){
  const light=document.documentElement.dataset.theme==="light";
  const strength=light?.075:.2;
  const clouds=[
   {x:.2,y:.34,r:.48,c:light?"92,132,171":"83,111,185",a:strength},
   {x:.78,y:.68,r:.43,c:light?"160,117,158":"119,76,155",a:strength*.72},
   {x:.53,y:.08,r:.38,c:light?"190,133,91":"246,130,31",a:strength*.34},
   {x:.43,y:.88,r:.34,c:light?"78,143,157":"47,137,157",a:strength*.56}
  ];
  ctx.globalCompositeOperation="screen";
  for(let i=0;i<clouds.length;i++){
   const cloud=clouds[i],x=width*(cloud.x+Math.sin(time*.055+i*1.7)*.035),y=height*(cloud.y+Math.cos(time*.047+i*1.3)*.045),radius=Math.max(width,height)*cloud.r;
   const gradient=ctx.createRadialGradient(x,y,0,x,y,radius);
   gradient.addColorStop(0,"rgba("+cloud.c+","+cloud.a+")");
   gradient.addColorStop(.38,"rgba("+cloud.c+","+(cloud.a*.46)+")");
   gradient.addColorStop(1,"rgba("+cloud.c+",0)");
   ctx.fillStyle=gradient;ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
  }
  ctx.globalCompositeOperation="source-over";
 }
 function drawStars(delta,time){
  const light=document.documentElement.dataset.theme==="light";
  for(const star of stars){
   star.x-=delta*(2.2+star.depth*5.4);
   star.y+=delta*(.45+star.depth*1.25);
   if(star.x< -3){star.x=width+3;star.y=random(0,height);}
   if(star.y>height+3)star.y=-3;
   const pulse=.68+.32*Math.sin(time*star.twinkle+star.phase);
   const alpha=(.28+star.depth*.55)*pulse*(light?.54:1);
   ctx.globalAlpha=alpha;
   ctx.fillStyle=star.hue?"rgba(188,211,255,.95)":"rgba(239,244,255,.96)";
   ctx.beginPath();ctx.arc(star.x,star.y,star.size*(.7+star.depth*.55),0,Math.PI*2);ctx.fill();
   if(star.size>1.12&&!light){
    ctx.globalAlpha=alpha*.38;ctx.fillRect(star.x-.45,star.y-3, .9,6);ctx.fillRect(star.x-3,star.y-.45,6,.9);
   }
  }
  ctx.globalAlpha=1;
 }
 function drawStreak(now,delta){
  if(!streak&&now>=nextStreak){streak={x:random(-width*.15,width*.45),y:random(height*.08,height*.48),vx:random(470,660),vy:random(170,260),age:0,life:random(1.05,1.55)};}
  if(!streak)return;
  streak.age+=delta;streak.x+=streak.vx*delta;streak.y+=streak.vy*delta;
  const progress=streak.age/streak.life,fade=Math.min(1,progress*7,(1-progress)*5);
  const tail=ctx.createLinearGradient(streak.x-streak.vx*.2,streak.y-streak.vy*.2,streak.x,streak.y);
  tail.addColorStop(0,"rgba(190,211,255,0)");tail.addColorStop(.72,"rgba(190,211,255,"+(.38*fade)+")");tail.addColorStop(1,"rgba(255,255,255,"+(.95*fade)+")");
  ctx.strokeStyle=tail;ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(streak.x-streak.vx*.2,streak.y-streak.vy*.2);ctx.lineTo(streak.x,streak.y);ctx.stroke();
  ctx.fillStyle="rgba(255,255,255,"+fade+")";ctx.beginPath();ctx.arc(streak.x,streak.y,1.8,0,Math.PI*2);ctx.fill();
  if(progress>=1){streak=null;nextStreak=now+random(7200,14000);}
 }
 function draw(now,staticFrame=false){
  const delta=last?Math.min(.04,(now-last)/1000):0;last=now;
  ctx.clearRect(0,0,width,height);
  drawNebula(now/1000);drawStars(staticFrame?0:delta,now/1000);
  if(!staticFrame&&!reduced())drawStreak(now,delta);
  if(!staticFrame&&enabled&&!document.hidden&&!reduced())raf=requestAnimationFrame(draw);
 }
 function stop(){enabled=false;if(raf)cancelAnimationFrame(raf);raf=0;last=0;}
 function start(){
  stop();if(document.hidden)return;
  enabled=true;last=0;
  if(reduced()){draw(performance.now(),true);return;}
  raf=requestAnimationFrame(draw);
 }
 function sync(){if(document.hidden||reduced())start();else start();}
 window.addEventListener("resize",resize,{passive:true});
 document.addEventListener("visibilitychange",sync);
 if(media.addEventListener)media.addEventListener("change",sync);else media.addListener(sync);
 resize();start();
}
mountUniverseCanvas();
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