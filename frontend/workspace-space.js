(function(root,factory){
 "use strict";
 const api=factory();
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 if(root&&root.document)api.mount(root);
})(typeof window!=="undefined"?window:null,function(){
 "use strict";
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 function seeded(seed){let value=seed>>>0;return()=>{value=(value+0x6D2B79F5)|0;let t=value;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
 let selectedMotionMode="full";
 const validMotionMode=mode=>mode==="full"||mode==="reduced"||mode==="off";
 function createUniverse(env){
  const win=env.window,doc=env.document,canvas=env.canvas,ctx=env.context,media=env.media||{matches:false};
  const now=env.now||(()=>win.performance.now()),rand=seeded(env.seed||0x51A7E);
  let width=1,height=1,dpr=1,raf=0,last=0,hidden=Boolean(doc.hidden),running=false,destroyed=false,motionMode=validMotionMode(env.motionMode)?env.motionMode:selectedMotionMode;
  let pointer={x:0,y:0,targetX:0,targetY:0},quality=1,glowEnabled=true,frameTimes=[],nextComet=0,comet=null,stars={far:[],mid:[],near:[]},staticCanvas=null,staticCtx=null,glowSprite=null,themeTransition=null,renderedLight=false;
  const mobile=()=>width<720;
  const light=()=>doc.documentElement?.dataset?.theme==="light";
  renderedLight=light();
  const random=(a,b)=>a+rand()*(b-a);
  function makeStar(depth){
   return{x:rand(),y:rand(),size:random(.4,1.8),depth,phase:random(0,Math.PI*2),speed:random(.65,1.35),brightness:random(.34,.86),temperature:rand(),driftX:random(.00012,.00028),driftY:random(-.000035,.000035)};
  }
  function countForArea(){return Math.max(90,Math.min(mobile()?260:620,Math.round(width*height/(mobile()?4800:3900))));}
  function ensureStars(){
   const total=Math.max(1,Math.round(countForArea()*quality*(motionMode==="reduced"?.55:1)));
   for(const [name,portion,depth] of [["far",.52,.22],["mid",.32,.56],["near",.16,1]]){
    const count=Math.max(1,Math.round(total*portion));
    while(stars[name].length<count)stars[name].push(makeStar(depth));
    if(stars[name].length>count)stars[name].length=count;
   }
  }
  function paintStatic(){
   if(!staticCanvas){staticCanvas=doc.createElement("canvas");staticCtx=staticCanvas.getContext("2d");}
   staticCanvas.width=Math.ceil(width);staticCanvas.height=Math.ceil(height);
   const s=staticCtx;s.clearRect(0,0,width,height);
   const pale=light();
   const blobs=pale?[
    [.16,.24,.58,"#9aabbc",.075],[.78,.62,.52,"#b8b2c0",.052],[.48,.04,.46,"#d8c3aa",.036],[.42,.86,.42,"#b6c8cc",.042]
   ]:[
    [.16,.24,.58,"#324a70",.075],[.78,.62,.52,"#57436f",.058],[.48,.04,.46,"#b46b38",.042],[.42,.86,.42,"#344e61",.048]
   ];
   s.save();s.globalCompositeOperation="screen";
   for(const [x,y,r,color,alpha] of blobs){
    const radius=Math.max(width,height)*r,g=s.createRadialGradient(width*x,height*y,0,width*x,height*y,radius);
    g.addColorStop(0,color.replace(")",")"));g.addColorStop(.12,color);g.addColorStop(.38,color);g.addColorStop(1,"rgba(0,0,0,0)");
    s.globalAlpha=alpha;s.fillStyle=g;s.fillRect(width*x-radius,height*y-radius,radius*2,radius*2);
   }
   const band=s.createLinearGradient(width*.12,height*.92,width*.92,height*.08);
   band.addColorStop(0,"rgba(0,0,0,0)");band.addColorStop(.45,pale?"rgba(116,132,149,.035)":"rgba(128,151,190,.045)");band.addColorStop(.56,pale?"rgba(135,147,160,.045)":"rgba(159,139,177,.055)");band.addColorStop(1,"rgba(0,0,0,0)");
   s.globalAlpha=1;s.fillStyle=band;s.fillRect(0,0,width,height);
   const vignette=s.createRadialGradient(width*.5,height*.48,Math.min(width,height)*.12,width*.5,height*.48,Math.max(width,height)*.72);
   vignette.addColorStop(0,"rgba(0,0,0,0)");vignette.addColorStop(.58,"rgba(0,0,0,.04)");vignette.addColorStop(1,pale?"rgba(35,43,52,.17)":"rgba(0,0,0,.42)");
   s.fillStyle=vignette;s.fillRect(0,0,width,height);s.restore();
   if(!glowSprite){glowSprite=doc.createElement("canvas");glowSprite.width=glowSprite.height=32;const gctx=glowSprite.getContext("2d"),g=gctx.createRadialGradient(16,16,0,16,16,16);g.addColorStop(0,"rgba(255,255,255,.32)");g.addColorStop(.22,"rgba(210,225,255,.12)");g.addColorStop(1,"rgba(255,255,255,0)");gctx.fillStyle=g;gctx.fillRect(0,0,32,32);}
  }
  function resize(){
   width=Math.max(1,win.innerWidth||1);height=Math.max(1,win.innerHeight||1);
   dpr=Math.min(win.devicePixelRatio||1,mobile()?1.25:1.5);
   canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
   canvas.style.width=width+"px";canvas.style.height=height+"px";
   ctx.setTransform(dpr,0,0,dpr,0,0);
   ensureStars();paintStatic();last=0;
   if(media.matches)draw(now(),true);
  }
  function drawStars(delta,time){
   const isLight=light(),layers=[["far",1.3],["mid",4.1],["near",7.5]];
   for(const [name,speed] of layers)for(const star of stars[name]){
    star.x=(star.x-delta*speed/width+star.driftX*delta+1)%1;
    star.y=(star.y+star.driftY*delta+1)%1;
    const pulse=.83+.17*Math.sin(time*.001*star.speed+star.phase),alpha=star.brightness*pulse*(isLight?.52:1);
    const x=star.x*width+pointer.x*star.depth,y=star.y*height+pointer.y*star.depth,r=star.size*(.58+star.depth*.42);
    const color=isLight?(star.temperature>.82?"#7b6b55":"#394550"):(star.temperature<.18?"#d9e8ff":star.temperature>.86?"#ffe1b2":"#ffffff");
    ctx.globalAlpha=alpha;ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
    if(name==="near"&&glowEnabled&&star.size>1.25){ctx.globalAlpha=alpha*.45;ctx.drawImage(glowSprite,x-16,y-16,32,32);}
   }
   ctx.globalAlpha=1;
  }
  function makeCometSprite(){
   const sprite=doc.createElement("canvas");sprite.width=128;sprite.height=8;
   const spriteContext=sprite.getContext("2d");if(!spriteContext)return null;
   const tail=spriteContext.createLinearGradient(0,0,128,0);
   tail.addColorStop(0,"rgba(255,255,255,0)");tail.addColorStop(.68,"rgba(201,218,246,.26)");tail.addColorStop(.94,"rgba(255,255,255,.75)");tail.addColorStop(1,"rgba(246,130,31,.3)");
   spriteContext.fillStyle=tail;spriteContext.fillRect(0,0,128,8);
   return sprite;
  }
  function drawComet(timestamp){
   if(media.matches||motionMode!=="full")return;
   if(!comet&&timestamp>=nextComet)comet={start:timestamp,nextAt:timestamp+random(7000,16000),duration:random(850,1250),x:random(-width*.1,width*.5),y:random(-height*.1,height*.35),vx:random(width*.34,width*.68),vy:0,sprite:makeCometSprite()};
   if(!comet)return;
   const t=clamp((timestamp-comet.start)/comet.duration,0,1),ease=t*t*(3-2*t);
   const x=comet.x+comet.vx*ease,y=comet.y+comet.vx*.55*ease,fade=Math.min(1,t*7,(1-t)*6);
   if(comet.sprite){const tailLength=comet.vx*.095;ctx.save();ctx.globalAlpha=fade;ctx.translate(x,y);ctx.rotate(Math.atan2(.052,.095));ctx.drawImage(comet.sprite,-tailLength,-4,tailLength,8);ctx.restore();}
   ctx.globalAlpha=fade;ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(x,y,1.5,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
   if(t>=1){nextComet=comet.nextAt;comet=null;}
  }
  function draw(timestamp,staticFrame){
   const delta=last?Math.min(.05,Math.max(0,(timestamp-last)/1000)):0;last=timestamp;
   pointer.x+=(pointer.targetX-pointer.x)*Math.min(1,delta*1.7);pointer.y+=(pointer.targetY-pointer.y)*Math.min(1,delta*1.7);
   ctx.clearRect(0,0,width,height);
   const breath=staticFrame?1:1+.02*Math.sin(timestamp/1000*(Math.PI*2/56));
   const hazeOpacity=staticFrame?1:1+.02*Math.sin(timestamp/1000*(Math.PI*2/56));
   const drawSky=(source,alpha)=>{ctx.save();ctx.globalAlpha=alpha*hazeOpacity;ctx.translate(width/2,height/2);ctx.scale(breath,breath);ctx.drawImage(source,-width/2,-height/2,width,height);ctx.restore();};
   if(themeTransition){const progress=clamp((timestamp-themeTransition.start)/themeTransition.duration,0,1);drawSky(themeTransition.canvas,themeTransition.alpha*(1-progress));drawSky(staticCanvas,(light()?.76:.88)*progress);if(progress>=1)themeTransition=null;}
   else drawSky(staticCanvas,light()?.76:.88);
   drawStars(staticFrame?0:delta,timestamp);
   if(!staticFrame)drawComet(timestamp);
   if(!staticFrame){frameTimes.push(delta*1000);if(frameTimes.length>60)frameTimes.shift();if(frameTimes.length===60){const avg=frameTimes.reduce((a,b)=>a+b,0)/60;if(avg>22&&quality>.75){quality=.75;glowEnabled=false;ensureStars();}else if(avg<18.5&&quality<1){quality=Math.min(1,quality+.025);if(quality>.95)glowEnabled=true;ensureStars();}}}
  }
  function tick(timestamp){
   raf=0;if(!running||hidden||destroyed||media.matches||motionMode==="off")return;
   draw(timestamp,false);raf=win.requestAnimationFrame(tick);
  }
  function pause(){running=false;if(raf)win.cancelAnimationFrame(raf);raf=0;last=0;}
  function resume(){if(destroyed||hidden)return;pause();running=true;if(media.matches||motionMode==="off"){draw(now(),true);running=false;return;}last=0;raf=win.requestAnimationFrame(tick);}
  function onVisibility(){hidden=Boolean(doc.hidden);if(hidden)pause();else resume();}
  function onMotion(){if(media.matches||motionMode==="off"){themeTransition=null;pause();draw(now(),true);}else resume();}
  function setMotionMode(mode){if(!validMotionMode(mode))return false;if(mode===motionMode)return true;motionMode=mode;ensureStars();if(mode!=="full")comet=null;if(mode==="full")nextComet=now()+random(7000,16000);if(mode==="off"||media.matches){themeTransition=null;pause();draw(now(),true);running=false;}else resume();return true;}
  function onPointer(event){pointer.targetX=clamp((event.clientX/width-.5)*12,-6,6);pointer.targetY=clamp((event.clientY/height-.5)*9,-4.5,4.5);}
  let resizeTimer=0;
  win.addEventListener("resize",onResize,{passive:true});
  function onResize(){if(resizeTimer)win.clearTimeout(resizeTimer);resizeTimer=win.setTimeout(resize,150);}
  win.addEventListener("pointermove",onPointer,{passive:true});
  win.addEventListener("deviceorientation",event=>{if(event.gamma!=null){pointer.targetX=clamp(event.gamma*.12,-5,5);pointer.targetY=clamp(event.beta*.08,-4,4);}},{passive:true});
  doc.addEventListener("visibilitychange",onVisibility);
  if(media.addEventListener)media.addEventListener("change",onMotion);else media.addListener(onMotion);
  const themeObserver=win.MutationObserver?new win.MutationObserver(()=>{
   if(resizeTimer){win.clearTimeout(resizeTimer);resizeTimer=0;}
   if(staticCanvas&&!media.matches&&!hidden){
    const previous=doc.createElement("canvas");previous.width=staticCanvas.width;previous.height=staticCanvas.height;
    const previousContext=previous.getContext("2d");
    if(previousContext){previousContext.drawImage(staticCanvas,0,0);themeTransition={canvas:previous,alpha:renderedLight?.76:.88,start:now(),duration:350};}
    else themeTransition=null;
   }else themeTransition=null;
   renderedLight=light();resize();
  }):null;
  themeObserver?.observe(doc.documentElement,{attributes:true,attributeFilter:["data-theme"]});
  resize();nextComet=now()+random(7000,16000);if(!media.matches&&!hidden)resume();
  return{pause,resume,resize,draw,drawFrame:draw,setMotionMode,getStars:()=>JSON.parse(JSON.stringify(stars)),getState:()=>({raf,running,hidden,quality,dpr,width,height,motionMode,starCounts:{far:stars.far.length,mid:stars.mid.length,near:stars.near.length}}),destroy(){destroyed=true;pause();win.removeEventListener("resize",onResize);win.removeEventListener("pointermove",onPointer);doc.removeEventListener("visibilitychange",onVisibility);if(media.removeEventListener)media.removeEventListener("change",onMotion);themeObserver?.disconnect();if(resizeTimer)win.clearTimeout(resizeTimer);canvas.remove();}};
 }
 let instance=null;
 const once=new WeakSet();
 function arriveAt(target,opts={}){
  const win=opts.window||window,doc=opts.document||document,media=opts.media||win.matchMedia("(prefers-reduced-motion: reduce)");
  if(selectedMotionMode!=="full"||media.matches||doc.hidden||!target||!target.isConnected)return Promise.resolve(false);
  if(once.has(target))return Promise.resolve(false);once.add(target);
  if(typeof target.animate!=="function")return Promise.resolve(false);
  const rect=target.getBoundingClientRect(),w=win.innerWidth,h=win.innerHeight;
  if(!rect.width||!rect.height||rect.bottom<0||rect.top>h)return Promise.resolve(false);
  const message=target.closest?.(".message")||target,box=message.getBoundingClientRect();
  if(!box.width||!box.height||box.bottom<0||box.top>h)return Promise.resolve(false);
  const smallScreen=w<=760;
  if(smallScreen){
   const dock=doc.querySelector?.(".composer-area"),topbar=doc.querySelector?.(".topbar");
   const dockTop=dock?.getBoundingClientRect?.().top??h,topbarBottom=topbar?.getBoundingClientRect?.().bottom??56;
   if(box.top<topbarBottom+8||box.bottom>dockTop-8)return Promise.resolve(false);
  }
  const layer=doc.createElement("div");layer.className="cosmic-arrival-layer";layer.setAttribute("aria-hidden","true");
  const wake=doc.createElement("div");wake.className="cosmic-arrival-wake";wake.style.left=box.left+"px";wake.style.top=box.top+"px";wake.style.width=box.width+"px";wake.style.height=box.height+"px";wake.style.willChange="transform,opacity";
  const cometNode=doc.createElement("div");cometNode.className="cosmic-arrival-comet";cometNode.style.willChange="transform,opacity";
  layer.append(wake,cometNode);doc.body.append(layer);
  const angle=smallScreen?0:30,radians=angle*Math.PI/180,ux=Math.cos(radians),uy=Math.sin(radians);
  const centerX=(box.left+box.right)/2,centerY=(box.top+box.bottom)/2;
  const halfSpan=Math.abs(ux)*box.width/2+Math.abs(uy)*box.height/2,travel=halfSpan+64,pathLength=travel*2,tailLength=smallScreen?88:176;
  const headStartX=centerX-ux*travel,headStartY=centerY-uy*travel,headEndX=centerX+ux*travel,headEndY=centerY+uy*travel;
  const startX=headStartX-ux*tailLength,startY=headStartY-uy*tailLength,endX=headEndX-ux*tailLength,endY=headEndY-uy*tailLength;
  cometNode.style.setProperty("--comet-angle",angle+"deg");
  const keyframes=[{transform:"translate3d("+startX+"px,"+startY+"px,0) rotate("+angle+"deg)",opacity:0},{transform:"translate3d("+(startX+(endX-startX)*.18)+"px,"+(startY+(endY-startY)*.18)+"px,0) rotate("+angle+"deg)",opacity:1,offset:.18},{transform:"translate3d("+(startX+(endX-startX)*.84)+"px,"+(startY+(endY-startY)*.84)+"px,0) rotate("+angle+"deg)",opacity:1,offset:.84},{transform:"translate3d("+endX+"px,"+endY+"px,0) rotate("+angle+"deg)",opacity:0}];
  const animations=[],nodes=[layer],highlightAnimations=[];let finished=false,scrollHandler,visibilityHandler,observer=null,finish=()=>{};
  const textTargets=message.querySelectorAll?.(".message-body .message-copy, .message-body li")||[];
  for(const textTarget of textTargets){
   const textRect=textTarget.getBoundingClientRect();
   if(!textRect.width||!textRect.height||textRect.bottom<0||textRect.top>h)continue;
   const corners=[[textRect.left,textRect.top],[textRect.right,textRect.top],[textRect.left,textRect.bottom],[textRect.right,textRect.bottom]];
   const along=corners.map(([x,y])=>(x-headStartX)*ux+(y-headStartY)*uy);
   const across=corners.map(([x,y])=>(x-headStartX)*-uy+(y-headStartY)*ux);
   if(Math.min(...along)>pathLength||Math.max(...along)<0||Math.min(...across)>0||Math.max(...across)<0)continue;
   const progress=clamp(Math.min(...along)/pathLength,0,1);
   const highlight=doc.createElement("span");highlight.className="cosmic-arrival-highlight";highlight.style.left=textRect.left+"px";highlight.style.top=textRect.top+"px";highlight.style.width=textRect.width+"px";highlight.style.height=textRect.height+"px";highlight.style.willChange="opacity";
   layer.append(highlight);nodes.push(highlight);
   const highlightAnimation=highlight.animate([{opacity:0},{opacity:.36,offset:.42},{opacity:0}],{duration:180,delay:Math.max(0,progress*1000-60),easing:"ease-out",fill:"forwards"});
   animations.push(highlightAnimation);highlightAnimations.push(highlightAnimation);
   highlightAnimation.finished.then(()=>{highlight.style.willChange="";},()=>{highlight.style.willChange="";});
  }
  const cleanup=()=>{if(finished)return;finished=true;win.removeEventListener("scroll",scrollHandler,true);if(visibilityHandler)doc.removeEventListener("visibilitychange",visibilityHandler);for(const animation of animations)try{animation.cancel();}catch(_){}observer?.disconnect();nodes.forEach(node=>node.remove());};
  const cancelIfOut=()=>{if(!target.isConnected){finish();return;}const r=message.getBoundingClientRect();if(r.bottom<0||r.top>h)finish();};
  scrollHandler=cancelIfOut;win.addEventListener("scroll",scrollHandler,true);
  const motion=cometNode.animate(keyframes,{duration:1000,easing:"cubic-bezier(.42,0,.58,1)",fill:"forwards"});animations.push(motion);
  const wakeMotion=wake.animate([{opacity:0,transform:"scale(.985)"},{opacity:.48,transform:"scale(1)",offset:.35},{opacity:0,transform:"scale(1.01)"}],{duration:650,easing:"ease-out"});animations.push(wakeMotion);wakeMotion.onfinish=()=>{wake.style.willChange="";wake.remove();};
  return new Promise(resolve=>{
   let resolved=false;finish=()=>{if(resolved)return;resolved=true;cleanup();resolve(true);};
   const burst=()=>{
    if(finished||!target.isConnected||doc.hidden){finish();return;}
    cometNode.remove();
    const burstAnimations=highlightAnimations.slice();
    for(let i=0;i<12;i++){const p=doc.createElement("i");p.className="cosmic-arrival-particle";p.style.left=headEndX+"px";p.style.top=headEndY+"px";p.style.willChange="transform,opacity";layer.append(p);const dx=(randUnit(i)*42-21),dy=(randUnit(i+19)*42-21);const a=p.animate([{transform:"translate3d(0,0,0) scale(.8)",opacity:.82},{transform:"translate3d("+dx+"px,"+dy+"px,0) scale(.2)",opacity:0}],{duration:450,easing:"ease-out",fill:"forwards"});animations.push(a);burstAnimations.push(a);a.finished.then(()=>{p.style.willChange="";},()=>{p.style.willChange="";});}
    const previousLogoWillChange=target.style.willChange;target.style.willChange="transform,opacity";
    const pulse=target.animate([{transform:"scale(1)",opacity:1},{transform:"scale(1.06)",opacity:1,offset:.45},{transform:"scale(1)",opacity:1}],{duration:420,delay:120,easing:"cubic-bezier(.2,.8,.2,1)"});animations.push(pulse);burstAnimations.push(pulse);
    pulse.finished.then(()=>{target.style.willChange=previousLogoWillChange;},()=>{target.style.willChange=previousLogoWillChange;});
    Promise.all(burstAnimations.map(a=>a.finished.catch(()=>{}))).then(finish);
   };
   motion.finished.then(burst,finish);
   visibilityHandler=()=>{if(doc.hidden)finish();};doc.addEventListener("visibilitychange",visibilityHandler);
   if(win.IntersectionObserver){observer=new win.IntersectionObserver(entries=>{if(!entries[0]?.isIntersecting)finish();});observer.observe(message);}
  });
 }
 function randUnit(n){const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);}
 function mount(win){
  const host=win.document.querySelector(".workspace-space");if(!host||instance)return;
  const canvas=win.document.createElement("canvas");canvas.className="workspace-space__canvas";canvas.setAttribute("aria-hidden","true");host.append(canvas);
  const context=canvas.getContext("2d",{alpha:true,desynchronized:true});if(!context){canvas.remove();return;}
  const media=win.matchMedia("(prefers-reduced-motion: reduce)");
  instance=createUniverse({window:win,document:win.document,canvas,context,media,now:()=>win.performance.now()});
  win.PrimesupaSpace={arriveAt:(el,opts)=>arriveAt(el,{window:win,document:win.document,media,...opts}),pause:()=>instance?.pause(),resume:()=>instance?.resume(),setMotionMode};
  win.PrimesupaWorkspaceSpace=win.PrimesupaSpace;
 }
 function setMotionMode(mode){if(!validMotionMode(mode))return false;selectedMotionMode=mode;instance?.setMotionMode(mode);return true;}
 return{createUniverse,mount,arriveAt,setMotionMode};
});
