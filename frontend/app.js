(function(){
  const nativeFetch=window.fetch.bind(window);
  let sessionExpiryHandled=false;
  window.primesupaSessionExpired=false;
  window.primesupaRetryLastFailedChat=null;
  window.primesupaResetSessionExpiry=()=>{sessionExpiryHandled=false;window.primesupaSessionExpired=false;};
  window.fetch=async function(resource,options){
    const raw=typeof resource==="string"?resource:(resource&&resource.url)||"";
    const isApi=raw.startsWith("/api/")||raw.includes(window.location.origin+"/api/");
    try{
      const response=await nativeFetch(resource,options);
      const sessionError=response.status===401&&response.headers.get("content-type")?.includes("application/json")
        ?await response.clone().json().catch(()=>({})):null;
      if(isApi){
        const banner=document.getElementById("serviceStatusBanner");
        const message=document.getElementById("serviceStatusMessage");
        const retry=document.getElementById("serviceStatusRetry");
        if(banner&&message){
          if(response.status===502||response.status===503||response.status===504){
            message.textContent="Primesupa is temporarily unavailable. Your message is still here — try again in a moment.";
            if(retry)retry.hidden=false;
            banner.hidden=false;
          }else if(response.status===401&&sessionError?.errorCode==="SESSION_EXPIRED"&&document.querySelector("#authScreen")?.hidden===true){
            message.textContent="Your session expired. Your unsent draft is saved in this tab. Sign in again to continue.";
            banner.hidden=false;
            if(!sessionExpiryHandled){sessionExpiryHandled=true;window.primesupaSessionExpired=true;window.dispatchEvent(new Event("primesupa:session-expired"));}
          }else if(response.ok){
            banner.hidden=true;
            if(retry)retry.hidden=true;
            window.primesupaRetryLastFailedChat=null;
          }
        }
      }
      return response;
    }catch(error){
      // A request the app cancelled on purpose (timeouts, superseded orb sketches) is not a lost connection.
      if(error&&error.name==="AbortError")throw error;
      if(isApi){const banner=document.getElementById("serviceStatusBanner"),message=document.getElementById("serviceStatusMessage"),retry=document.getElementById("serviceStatusRetry");
        if(banner&&message){message.textContent="Connection interrupted. Your message is still here — try again in a moment.";if(retry)retry.hidden=false;banner.hidden=false;}}
      throw error;
    }
  };
})();
const form = document.querySelector("#chatForm");
const input = document.querySelector("#message");
const messages = document.querySelector("#messages");
const welcome = document.querySelector("#welcome");
const conversation = document.querySelector("#conversation");
const composerArea = document.querySelector(".composer-area");
const draftStatus = document.createElement("span");
draftStatus.className = "draft-status";
draftStatus.setAttribute("role", "status");
draftStatus.setAttribute("aria-live", "polite");
draftStatus.hidden = true;
composerArea.insertBefore(draftStatus, composerArea.querySelector(".disclaimer"));
const workspace = document.querySelector(".workspace");
const sendButton = document.querySelector(".send-button");
const themeToggle = document.querySelector("#themeToggle");
const authThemeToggle = document.querySelector("#authThemeToggle");
const authScreen=document.querySelector("#authScreen");
if(authScreen&&window.matchMedia("(hover:hover) and (pointer:fine)").matches&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches){
 let spotX=window.innerWidth/2,spotY=window.innerHeight*.35,targetX=spotX,targetY=spotY,spotFrame=0;
 const drawAuthSpot=()=>{spotX+=(targetX-spotX)*.12;spotY+=(targetY-spotY)*.12;authScreen.style.setProperty("--auth-spot-x",spotX+"px");authScreen.style.setProperty("--auth-spot-y",spotY+"px");if(Math.abs(targetX-spotX)+Math.abs(targetY-spotY)>1)spotFrame=requestAnimationFrame(drawAuthSpot);else spotFrame=0;};
 authScreen.addEventListener("pointermove",event=>{targetX=event.clientX;targetY=event.clientY;if(!spotFrame)spotFrame=requestAnimationFrame(drawAuthSpot);},{passive:true});
}
const root = document.documentElement;
const backgroundAnimationStorageKey="primesupa-background-animation";
let activeOrbRenderer=null;
let activeImageOrbPanel=null;
let activeOrbUsedForTurn=false;
let sharedOrbCanvas=null;
let activeOrbStage=null;
let activeOrbSpacer=null;
let activeOrbClip=null;
let activeOrbVisual=null;
let activeOrbFollowFrame=0;
let activeOrbLayoutObserver=null;
let activeOrbUserMessage=null;
let activeOrbDimmedMessages=[];
let activeOrbPromptScrollFrame=0;
let activeOrbPromptScrollCleanup=null;
let activeOrbSpacerLifecycle=null;
let activeOrbPendingHeader=null;
let activeOrbSpacerCollapseTimer=0;
let activeOrbCollapsingSpacer=null;
let activeOrbExitRevealTimer=0;
let activeOrbIntersectionObserver=null;
let activeOrbVisible=true;
let activeOrbArrivalCallback=null;
let activeOrbPauseStarted=0;
let activeOrbManualScroll=false;
let activeOrbManualScrollHandler=null;
let activeOrbPending=null;
let activeOrbStatusNode=null;
let activeOrbLiveStatus=null;
let activeOrbFallback=null;
let activeOrbResizeHandler=null;
let activeOrbStatusTimer=0;
let activeOrbExitFrame=0;
let activeOrbExitStart=0;
let activeOrbExitMessage=null;
let activeOrbExitMeta=null;
let activeOrbExitFallback=false;
let activeOrbExitRevealStarted=false;
let activeOrbExitResolve=null;
function orbMotionAllowed(){
  return effectiveBackgroundAnimation()==="full"
    && !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    && typeof window.PrimesupaOrb?.createOrbRenderer==="function";
}
function ensureOrbCanvas(){
  if(!sharedOrbCanvas){
    sharedOrbCanvas=document.createElement("canvas");
    sharedOrbCanvas.className="orb-canvas";
    sharedOrbCanvas.setAttribute("aria-hidden","true");
  }
  sharedOrbCanvas.hidden=false;
  sharedOrbCanvas.style.visibility="";
  sharedOrbCanvas.style.transform="";
  sharedOrbCanvas.style.opacity="";
  return sharedOrbCanvas;
}
function createOrbCoreGlow(){
  const glow=document.createElement("canvas");
  glow.className="orb-core-glow";
  glow.width=128;glow.height=128;
  glow.setAttribute("aria-hidden","true");
  const context=glow.getContext("2d");
  if(context){
    const lightTheme=root.dataset.theme==="light";
    const gradient=context.createRadialGradient(64,64,2,64,64,64);
    if(lightTheme){
      gradient.addColorStop(0,"rgba(45,34,105,.075)");
      gradient.addColorStop(.38,"rgba(50,38,112,.045)");
      gradient.addColorStop(1,"rgba(45,34,105,0)");
    }else{
      gradient.addColorStop(0,"rgba(154,145,255,.10)");
      gradient.addColorStop(.38,"rgba(126,116,255,.065)");
      gradient.addColorStop(1,"rgba(110,100,255,0)");
    }
    context.fillStyle=gradient;context.fillRect(0,0,128,128);
  }
  return glow;
}
function orbElementIntersects(element,orbRect){
  if(!element?.isConnected)return false;
  return window.PrimesupaOrbLayout.rectsIntersect(orbRect,element.getBoundingClientRect());
}
function updateOrbStageSize(){
  if(!activeOrbSpacer||!activeOrbClip||!sharedOrbCanvas)return;
  const host=activeOrbSpacer.getBoundingClientRect();
  const viewport=messages.getBoundingClientRect();
  const mobile=window.matchMedia("(max-width:760px)").matches;
  const size=activeImageOrbPanel?Math.max(1,Math.floor(Math.min(320,host.width*.7))):(window.PrimesupaOrbLayout?.orbSizeForHost(host,window.innerWidth,mobile)||0);
  activeOrbSpacer.style.setProperty("--orb-size",size+"px");
  activeOrbClip.style.left=viewport.left+"px";
  activeOrbClip.style.top=viewport.top+"px";
  activeOrbClip.style.width=viewport.width+"px";
  activeOrbClip.style.height=viewport.height+"px";
  const left=host.left+host.width/2-viewport.left-size/2;
  const top=host.top+host.height/2-viewport.top-size/2;
  sharedOrbCanvas.style.left=left+"px";
  sharedOrbCanvas.style.top=top+"px";
  sharedOrbCanvas.style.width=size+"px";
  sharedOrbCanvas.style.height=size+"px";
  const glow=activeOrbClip.querySelector(".orb-core-glow");
  if(glow){
    glow.style.left=left+"px";glow.style.top=top+"px";
    glow.style.width=size+"px";glow.style.height=size+"px";
  }
  if(activeOrbRenderer&&window.PrimesupaOrbLayout){
    const orbRect={left:viewport.left+left,top:viewport.top+top,
      right:viewport.left+left+size,bottom:viewport.top+top+size};
    let overlaps=orbElementIntersects(activeOrbUserMessage,orbRect)
      ||orbElementIntersects(activeOrbPendingHeader,orbRect)
      ||orbElementIntersects(composerArea,orbRect);
    for(let i=0;!overlaps&&i<activeOrbDimmedMessages.length;i++){
      overlaps=orbElementIntersects(activeOrbDimmedMessages[i],orbRect);
    }
    activeOrbRenderer.setAlphaScaleMultiplier(window.PrimesupaOrbLayout.overlapAlphaScale(overlaps));
  }
}
function updateOrbSpacerHeight(){
  if(!activeOrbSpacer||activeOrbSpacer.classList.contains("orb-spacer--static")||activeImageOrbPanel)return;
  const composerHeight=composerArea.getBoundingClientRect().height||0;
  const viewportHeight=messages.clientHeight+composerHeight;
  const userHeight=activeOrbUserMessage?.getBoundingClientRect().height||0;
  const headerHeight=activeOrbPendingHeader?.querySelector(".message-meta")?.getBoundingClientRect().height||0;
  const height=window.PrimesupaOrbLayout?.computeSpacerHeight(viewportHeight,userHeight,headerHeight,composerHeight)||0;
  activeOrbSpacer.style.height=height+"px";
}
function refreshOrbLayout(){
  updateOrbSpacerHeight();
  updateOrbStageSize();
}
function cancelOrbPromptScroll(){
  if(activeOrbPromptScrollFrame)window.cancelAnimationFrame(activeOrbPromptScrollFrame);
  activeOrbPromptScrollFrame=0;
  if(activeOrbPromptScrollCleanup){activeOrbPromptScrollCleanup();activeOrbPromptScrollCleanup=null;}
}
function scrollPromptToTop(userMessage){
  if(!userMessage||messages.scrollHeight<=messages.clientHeight)return;
  cancelOrbPromptScroll();
  const containerTop=messages.getBoundingClientRect().top;
  const delta=window.PrimesupaOrbLayout?.scrollToPromptTarget(
    userMessage.getBoundingClientRect().top,containerTop,16
  )||0;
  const start=messages.scrollTop;
  const target=Math.max(0,Math.min(messages.scrollHeight-messages.clientHeight,start+delta));
  if(Math.abs(target-start)<1)return;
  const started=performance.now();
  const interrupt=()=>cancelOrbPromptScroll();
  const cleanup=()=>{
    messages.removeEventListener("wheel",interrupt);
    messages.removeEventListener("touchstart",interrupt);
    messages.removeEventListener("pointerdown",interrupt);
    messages.removeEventListener("keydown",interrupt);
  };
  activeOrbPromptScrollCleanup=cleanup;
  messages.addEventListener("wheel",interrupt,{passive:true});
  messages.addEventListener("touchstart",interrupt,{passive:true});
  messages.addEventListener("pointerdown",interrupt,{passive:true});
  messages.addEventListener("keydown",interrupt);
  const step=timestamp=>{
    const progress=Math.max(0,Math.min(1,(timestamp-started)/300));
    const eased=1-Math.pow(1-progress,3);
    messages.scrollTop=start+(target-start)*eased;
    if(progress<1)activeOrbPromptScrollFrame=window.requestAnimationFrame(step);
    else cancelOrbPromptScroll();
  };
  activeOrbPromptScrollFrame=window.requestAnimationFrame(step);
}
function followOrbSpacer(){
  if(!activeOrbStage||!activeOrbVisible)return;
  updateOrbStageSize();
  activeOrbFollowFrame=window.requestAnimationFrame(followOrbSpacer);
}
function updateOrbStatus(message){
  if(activeOrbStatusNode)activeOrbStatusNode.textContent=message;
  if(activeOrbLiveStatus)activeOrbLiveStatus.textContent=message;
  const fallbackStatus=activeOrbFallback?.querySelector(".orb-fallback-status");
  if(fallbackStatus)fallbackStatus.textContent=message;
}
function mountStaticThinkingOrb(){
  if(!activeOrbPending||activeOrbFallback)return;
  const spacer=document.createElement("div");spacer.className="orb-spacer orb-spacer--static";
  spacer.setAttribute("aria-hidden","true");spacer.style.height="96px";
  const fallback=document.createElement("div");fallback.className="orb-fallback";
  const dot=document.createElement("span");dot.className="orb-fallback-dot";
  dot.setAttribute("aria-hidden","true");
  const status=document.createElement("span");status.className="orb-fallback-status";
  status.textContent="Understanding your request…";
  fallback.append(dot,status);spacer.append(fallback);messages.append(spacer);
  activeOrbSpacer=spacer;activeOrbFallback=fallback;activeOrbStatusNode=status;
  const live=document.createElement("span");live.className="orb-live-status";
  live.setAttribute("role","status");live.setAttribute("aria-live","polite");
  live.textContent=status.textContent;activeOrbPending.append(live);activeOrbLiveStatus=live;
}
function mountThinkingOrbStage(imagePanel=null){
  if(!activeOrbPending||activeOrbStage)return false;
  const spacer=imagePanel?imagePanel.element:document.createElement("div");
  if(imagePanel)spacer.classList.add("orb-spacer");
  else spacer.className="orb-spacer";
  spacer.setAttribute("aria-hidden","true");
  const status=document.createElement("span");status.className="orb-status";
  status.textContent=imagePanel?"Understanding your request…":"Understanding your request…";
  spacer.append(status);if(!imagePanel)messages.append(spacer);
  const stage=document.createElement("div");stage.className="orb-clip";
  stage.setAttribute("aria-hidden","true");
  const canvas=ensureOrbCanvas();stage.append(createOrbCoreGlow(),canvas);document.body.append(stage);
  activeOrbSpacer=spacer;activeOrbStage=stage;activeOrbClip=stage;
  activeOrbVisual=spacer;activeOrbStatusNode=status;
  const live=document.createElement("span");live.className="orb-live-status";
  live.setAttribute("role","status");live.setAttribute("aria-live","polite");
  live.textContent=status.textContent;activeOrbPending.append(live);activeOrbLiveStatus=live;
  activeOrbResizeHandler=refreshOrbLayout;
  window.addEventListener("resize",activeOrbResizeHandler,{passive:true});
  if(typeof ResizeObserver==="function"){
    activeOrbLayoutObserver=new ResizeObserver(refreshOrbLayout);
    activeOrbLayoutObserver.observe(messages);activeOrbLayoutObserver.observe(composerArea);
  }
  refreshOrbLayout();
  try{
    activeOrbRenderer=window.PrimesupaOrb.createOrbRenderer(canvas,{
      background:effectiveBackgroundAnimation(),lightTheme:root.dataset.theme==="light"
    });
  }catch(_){activeOrbRenderer=null;}
  if(!activeOrbRenderer?.available){
    activeOrbRenderer?.dispose?.();activeOrbRenderer=null;stage.remove();
    if(!imagePanel)spacer.remove();
    live.remove();status.remove();
    window.removeEventListener("resize",activeOrbResizeHandler);activeOrbResizeHandler=null;
    activeOrbLayoutObserver?.disconnect();activeOrbLayoutObserver=null;
    activeOrbStage=null;activeOrbClip=null;activeOrbSpacer=null;activeOrbVisual=null;
    activeOrbStatusNode=null;activeOrbLiveStatus=null;sharedOrbCanvas?.remove();
    if(!imagePanel)mountStaticThinkingOrb();
    return false;
  }
  imagePanel?.attachRenderer(activeOrbRenderer);
  activeOrbUsedForTurn=true;canvas.classList.add("is-active");activeOrbRenderer.start();
  canvas.animate([{opacity:0},{opacity:1}],
    {duration:350,easing:"cubic-bezier(.16,1,.3,1)",fill:"both"});
  status.animate([{transform:"translate(-50%,7px)",opacity:0},{transform:"translate(-50%,0)",opacity:1}],
    {duration:350,easing:"ease-out",fill:"both"});
  activeOrbVisible=true;
  if(typeof IntersectionObserver==="function"){
    activeOrbIntersectionObserver=new IntersectionObserver(entries=>{
      const visible=entries.some(entry=>entry.isIntersecting);
      if(visible===activeOrbVisible)return;
      activeOrbVisible=visible;
      if(!visible){
        if(activeOrbFollowFrame)window.cancelAnimationFrame(activeOrbFollowFrame);
        activeOrbFollowFrame=0;activeOrbRenderer?.stop();
        if(sharedOrbCanvas)sharedOrbCanvas.style.visibility="hidden";
        if(activeOrbExitFrame&&activeOrbArrivalCallback){
          window.cancelAnimationFrame(activeOrbExitFrame);activeOrbExitFrame=0;
          activeOrbPauseStarted=performance.now();
        }
      }else{
        if(activeOrbPauseStarted){activeOrbExitStart+=performance.now()-activeOrbPauseStarted;activeOrbPauseStarted=0;}
        updateOrbStageSize();
        if(sharedOrbCanvas)sharedOrbCanvas.style.visibility="visible";
        activeOrbRenderer?.start();activeOrbFollowFrame=window.requestAnimationFrame(followOrbSpacer);
        if(activeOrbArrivalCallback&&!activeOrbExitFrame)activeOrbExitFrame=window.requestAnimationFrame(activeOrbArrivalCallback);
      }
    },{root:messages,threshold:0});
    activeOrbIntersectionObserver.observe(spacer);
  }
  activeOrbFollowFrame=window.requestAnimationFrame(followOrbSpacer);
  return true;
}
function removeOrbManualScrollTracking(){
  if(!activeOrbManualScrollHandler)return;
  messages.removeEventListener("wheel",activeOrbManualScrollHandler);
  messages.removeEventListener("touchstart",activeOrbManualScrollHandler);
  messages.removeEventListener("pointerdown",activeOrbManualScrollHandler);
  messages.removeEventListener("keydown",activeOrbManualScrollHandler);
  activeOrbManualScrollHandler=null;
}
function collapseOrbSpacer(immediate=false){
  if(activeOrbSpacerCollapseTimer){window.clearTimeout(activeOrbSpacerCollapseTimer);activeOrbSpacerCollapseTimer=0;}
  if(activeOrbCollapsingSpacer){activeOrbCollapsingSpacer.remove();activeOrbCollapsingSpacer=null;}
  const spacer=activeOrbSpacer;activeOrbSpacer=null;
  if(!spacer){
    messages.classList.remove("orb-layout-active");
    removeOrbManualScrollTracking();
    return;
  }
  if(immediate){
    spacer.remove();messages.classList.remove("orb-layout-active");removeOrbManualScrollTracking();return;
  }
  const anchor=spacer.nextElementSibling||spacer.previousElementSibling;
  const anchorTop=anchor?.getBoundingClientRect().top;
  activeOrbCollapsingSpacer=spacer;
  spacer.classList.add("orb-spacer--collapsing");
  spacer.style.height="0px";
  spacer.style.minHeight="0px";
  activeOrbSpacerCollapseTimer=window.setTimeout(()=>{
    spacer.remove();activeOrbCollapsingSpacer=null;activeOrbSpacerCollapseTimer=0;
    if(!activeOrbManualScroll&&anchor?.isConnected&&Number.isFinite(anchorTop)){
      const delta=anchor.getBoundingClientRect().top-anchorTop;
      const nextScrollTop=messages.scrollTop+delta;
      if(nextScrollTop>=0)messages.scrollTop=nextScrollTop;
    }
    messages.classList.remove("orb-layout-active");
    removeOrbManualScrollTracking();
  },400);
}
function stopThinkingOrb(options={}){
  const reason=options.reason||"cancel";
  if(activeOrbSpacerLifecycle?.isActive()){
    const terminal=reason==="finish"?"finish":reason==="fail"?"fail":reason==="chatSwitch"?"chatSwitch":"cancel";
    activeOrbSpacerLifecycle[terminal]();
  }
  activeOrbSpacerLifecycle=null;
  const imagePanel=activeImageOrbPanel;activeImageOrbPanel=null;imagePanel?.dispose?.();
  if(activeOrbStatusTimer)window.clearInterval(activeOrbStatusTimer);
  activeOrbStatusTimer=0;
  if(activeOrbExitRevealTimer)window.clearTimeout(activeOrbExitRevealTimer);
  activeOrbExitRevealTimer=0;
  activeOrbPending?.classList.remove("has-thinking-orb");
  activeOrbPendingHeader?.classList.remove("has-thinking-orb");
  activeOrbExitMeta?.classList.remove("is-orb-arrival");
  const listeners=activeOrbResizeHandler
    ? [{target:window,type:"resize",handler:activeOrbResizeHandler}]
    : [];
  activeOrbLayoutObserver?.disconnect();activeOrbLayoutObserver=null;
  activeOrbIntersectionObserver?.disconnect();activeOrbIntersectionObserver=null;
  cancelOrbPromptScroll();
  activeOrbDimmedMessages.forEach(message=>message.classList.remove("orb-dimmed"));
  activeOrbDimmedMessages=[];
  activeOrbUserMessage=null;
  window.PrimesupaOrb?.cleanupOrbExit?.({
    frameId:activeOrbExitFrame,
    cancelFrame:window.cancelAnimationFrame.bind(window),
    renderer:activeOrbRenderer,
    canvas:sharedOrbCanvas,
    status:activeOrbStatusNode,
    stage:activeOrbStage,
    listeners
  });
  activeOrbExitFrame=0;
  if(activeOrbFollowFrame)window.cancelAnimationFrame(activeOrbFollowFrame);
  activeOrbFollowFrame=0;
  activeOrbResizeHandler=null;
  activeOrbRenderer=null;
  sharedOrbCanvas?.classList.remove("is-active");
  sharedOrbCanvas?.remove();
  activeOrbFallback?.remove();
  activeOrbLiveStatus?.remove();
  if(options.keepSpacer){
    activeOrbSpacer=null;messages.classList.remove("orb-layout-active");removeOrbManualScrollTracking();
  }else collapseOrbSpacer(options.collapseSpacer===false);
  activeOrbClip?.remove();
  activeOrbClip=null;
  activeOrbStage=null;activeOrbVisual=null;activeOrbPending=null;activeOrbPendingHeader=null;
  activeOrbStatusNode=null;activeOrbLiveStatus=null;activeOrbFallback=null;
  activeOrbExitMessage=null;activeOrbExitMeta=null;activeOrbExitFallback=false;
  activeOrbExitRevealStarted=false;activeOrbExitStart=0;
  activeOrbVisible=true;activeOrbArrivalCallback=null;activeOrbPauseStarted=0;
  if(activeOrbExitResolve){const resolve=activeOrbExitResolve;activeOrbExitResolve=null;resolve();}
}
function startThinkingOrb(pending,userMessage,imagePanel=null){
  stopThinkingOrb({collapseSpacer:false,reason:"cancel"});
  activeImageOrbPanel=imagePanel;
  activeOrbSpacerLifecycle=window.PrimesupaOrbLayout?.createOrbSpacerLifecycle?.()||null;
  activeOrbSpacerLifecycle?.begin();
  messages.classList.add("orb-layout-active");
  activeOrbManualScroll=false;
  activeOrbManualScrollHandler=()=>{activeOrbManualScroll=true;};
  messages.addEventListener("wheel",activeOrbManualScrollHandler,{passive:true});
  messages.addEventListener("touchstart",activeOrbManualScrollHandler,{passive:true});
  messages.addEventListener("pointerdown",activeOrbManualScrollHandler,{passive:true});
  messages.addEventListener("keydown",activeOrbManualScrollHandler);
  activeOrbPending=pending;activeOrbPendingHeader=pending;activeOrbUserMessage=userMessage||pending.previousElementSibling;
  scrollPromptToTop(activeOrbUserMessage);
  pending.classList.add("has-thinking-orb");
  pending.querySelector(".thinking")?.remove();activeOrbUsedForTurn=false;
  if(imagePanel){
    if(!orbMotionAllowed()||!mountThinkingOrbStage(imagePanel)){
      stopThinkingOrb({reason:"cancel",keepSpacer:true});return false;
    }
  }else if(orbMotionAllowed())mountThinkingOrbStage();else mountStaticThinkingOrb();
  activeOrbDimmedMessages=window.PrimesupaOrbLayout?.dimSet(messages)||[];
  activeOrbDimmedMessages.forEach(message=>message.classList.add("orb-dimmed"));
  if(!imagePanel){
    const phases=["Thinking…","Working it out…","Writing…"];let phase=0;
    activeOrbStatusTimer=window.setInterval(()=>{
      if(!activeOrbPending?.isConnected)return;
      phase=(phase+1)%phases.length;updateOrbStatus(phases[phase]);
    },1800);
  }
  return !imagePanel||Boolean(activeOrbRenderer?.available);
}
function revealAssistantAnswer(message){
  if(window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const body=message?.querySelector(".message-body");
  if(!body)return;
  const blocks=[...body.children];
  if(!blocks.length||blocks.length>6)return;
  blocks.forEach((block,index)=>{
    block.animate([
      {opacity:0,transform:"translateY(12px)"},
      {opacity:1,transform:"translateY(0)"}
    ],{
      duration:220,
      delay:Math.min(index*90,980),
      easing:"ease-out",
      fill:"both"
    });
  });
}
function finishThinkingOrb(message,mark){
  if(activeOrbStatusTimer)window.clearInterval(activeOrbStatusTimer);
  activeOrbStatusTimer=0;
  activeOrbPending?.classList.remove("has-thinking-orb");
  activeOrbLiveStatus?.remove();
  activeOrbLiveStatus=null;
  activeOrbPending=null;
  if(!activeOrbRenderer||!sharedOrbCanvas||!activeOrbStage||!orbMotionAllowed()){
    activeOrbStatusNode?.remove();activeOrbStatusNode=null;
    activeOrbFallback?.remove();activeOrbFallback=null;
    activeOrbExitRevealTimer=window.setTimeout(()=>{
      revealAssistantAnswer(message);
      activeOrbExitRevealTimer=window.setTimeout(()=>stopThinkingOrb({reason:"finish"}),700);
    },450);
    return;
  }

  activeOrbExitMessage=message;
  activeOrbExitMeta=mark?.closest(".message-meta")||null;
  activeOrbExitMeta?.classList.add("is-orb-arrival");
  activeOrbExitStart=performance.now();
  activeOrbExitFallback=false;
  activeOrbExitRevealStarted=false;

  const animateArrival=(timestamp)=>{
    if(!activeOrbStage||!activeOrbRenderer)return;
    if(!activeOrbVisible){activeOrbExitFrame=0;return;}
    const timeline=window.PrimesupaOrb.arrivalTimeline(timestamp,activeOrbExitStart);
    if(activeOrbStatusNode)activeOrbStatusNode.style.opacity=String(timeline.statusOpacity);

    // Re-query the new assistant logo every frame as the conversation scrolls.
    const currentMark=activeOrbExitMessage?.querySelector(".assistant-message-mark");
    const canvasRect=sharedOrbCanvas.getBoundingClientRect();
    const logoRect=currentMark?.getBoundingClientRect();
    const target=window.PrimesupaOrb.logoTargetToNdc(logoRect,canvasRect);
    if(!target)activeOrbExitFallback=true;

    if(activeOrbExitFallback){
      activeOrbRenderer.setAttract(0,{x:0,y:0});
      activeOrbRenderer.setDissolve(timeline.dissolve);
    }else{
      activeOrbRenderer.setDissolve(0);
      activeOrbRenderer.setAttract(timeline.attract,target);
    }
    activeOrbRenderer.setPulse(timeline.pulse);

    if(timeline.reveal&&!activeOrbExitRevealStarted){
      activeOrbExitRevealStarted=true;
      revealAssistantAnswer(activeOrbExitMessage);
    }
    if(timeline.cleanup){
      activeOrbExitMeta?.classList.remove("is-orb-arrival");
      stopThinkingOrb({reason:"finish"});
      return;
    }
    activeOrbExitFrame=window.requestAnimationFrame(animateArrival);
  };
  activeOrbArrivalCallback=animateArrival;
  if(activeOrbVisible)activeOrbExitFrame=window.requestAnimationFrame(animateArrival);
}
function failThinkingOrb(){
  if(!activeOrbRenderer||!activeOrbStage){
    stopThinkingOrb({reason:"fail"});
    return Promise.resolve();
  }
  if(activeOrbStatusTimer)window.clearInterval(activeOrbStatusTimer);
  activeOrbStatusTimer=0;
  activeOrbPending?.classList.remove("has-thinking-orb");
  activeOrbPending=null;
  activeOrbStatusNode?.animate([{opacity:1},{opacity:0}],{
    duration:400,easing:"ease-out",fill:"forwards"
  });
  const started=performance.now();
  return new Promise(resolve=>{
    activeOrbExitResolve=resolve;
    const fade=(timestamp)=>{
      if(!activeOrbStage||!activeOrbRenderer){stopThinkingOrb({reason:"fail"});return;}
      const progress=Math.max(0,Math.min(1,(timestamp-started)/400));
      activeOrbRenderer.setMorph(0);
      activeOrbRenderer.setPulse(0);
      activeOrbRenderer.setAttract(0,{x:0,y:0});
      activeOrbRenderer.setDissolve(progress);
      activeOrbStage.style.opacity=String(1-progress);
      if(progress>=1){stopThinkingOrb({reason:"fail"});return;}
      activeOrbExitFrame=window.requestAnimationFrame(fade);
    };
    activeOrbExitFrame=window.requestAnimationFrame(fade);
  });
}
function refreshThinkingOrbPreference(){
  if(!activeOrbPending)return;
  if(!orbMotionAllowed()){
    if(activeOrbStage){
      activeOrbRenderer?.stop();activeOrbRenderer?.dispose();activeOrbRenderer=null;
      if(activeOrbResizeHandler){window.removeEventListener("resize",activeOrbResizeHandler);activeOrbResizeHandler=null;}
      if(activeOrbFollowFrame)window.cancelAnimationFrame(activeOrbFollowFrame);activeOrbFollowFrame=0;
      activeOrbLayoutObserver?.disconnect();activeOrbLayoutObserver=null;
      activeOrbIntersectionObserver?.disconnect();activeOrbIntersectionObserver=null;
      activeOrbVisible=true;activeOrbArrivalCallback=null;activeOrbPauseStarted=0;
      activeOrbStage.remove();activeOrbStage=null;activeOrbClip=null;activeOrbVisual=null;
      activeOrbSpacer?.remove();activeOrbSpacer=null;
      activeOrbLiveStatus?.remove();activeOrbLiveStatus=null;sharedOrbCanvas?.remove();
      activeOrbStatusNode=null;
    }
    mountStaticThinkingOrb();
  }else if(!activeOrbStage){
    activeOrbFallback?.remove();activeOrbFallback=null;activeOrbSpacer?.remove();activeOrbSpacer=null;activeOrbStatusNode=null;
    mountThinkingOrbStage();
  }else if(activeOrbRenderer)activeOrbRenderer.setTheme(root.dataset.theme==="light");
}

const backgroundAnimationQuery=window.matchMedia("(prefers-reduced-motion: reduce)");
let backgroundAnimationSaved=false;
function readBackgroundAnimation(){
  try{const saved=window.localStorage.getItem(backgroundAnimationStorageKey);if(["full","reduced","off"].includes(saved)){backgroundAnimationSaved=true;return saved;}}catch(_){}
  return backgroundAnimationQuery.matches?"reduced":"full";
}
let backgroundAnimationMode=readBackgroundAnimation();
function effectiveBackgroundAnimation(){
  return backgroundAnimationQuery.matches&&backgroundAnimationMode==="full"?"reduced":backgroundAnimationMode;
}
function applyBackgroundAnimation(mode,persist=false){
  if(!["full","reduced","off"].includes(mode))return;
  backgroundAnimationMode=mode;
  if(persist){backgroundAnimationSaved=true;try{window.localStorage.setItem(backgroundAnimationStorageKey,mode);}catch(_){}}
  window.PrimesupaSpace?.setMotionMode(effectiveBackgroundAnimation());
  refreshThinkingOrbPreference();
  document.querySelectorAll('input[name="backgroundAnimation"]').forEach(radio=>{
    radio.checked=radio.value===effectiveBackgroundAnimation();
    radio.disabled=radio.value==="full"&&backgroundAnimationQuery.matches;
  });
}
function syncBackgroundAnimationPreference(event){
  if(!backgroundAnimationSaved)backgroundAnimationMode=event.matches?"reduced":"full";
  applyBackgroundAnimation(backgroundAnimationMode,false);
}
if(backgroundAnimationQuery.addEventListener)backgroundAnimationQuery.addEventListener("change",syncBackgroundAnimationPreference);
else if(backgroundAnimationQuery.addListener)backgroundAnimationQuery.addListener(syncBackgroundAnimationPreference);
applyBackgroundAnimation(backgroundAnimationMode,false);
const Startup = window.PrimesupaStartup;
const serviceStatusDismiss=document.getElementById("serviceStatusDismiss");
serviceStatusDismiss?.addEventListener("click",()=>{const banner=document.getElementById("serviceStatusBanner");if(banner)banner.hidden=true;});
const serviceStatusRetry=document.getElementById("serviceStatusRetry");
serviceStatusRetry?.addEventListener("click",()=>window.primesupaRetryLastFailedChat?.());
let sending = false;
let activeUser = null;
let conversationHistory = [];
const filePicker = document.querySelector("#filePicker");
const fileEditor = document.querySelector("#fileEditor");
const textFileEditor = document.querySelector("#textFileEditor");
const imageEditorPane = document.querySelector("#imageEditorPane");
const imageCanvas = document.querySelector("#imageCanvas");
const imageContext = imageCanvas.getContext("2d");
let activeFile = null;
let pendingAttachments = [];
let filePickerPurpose = "composer";
let activeImage = null;
let originalImage = null;
let imageFlip = false;
let imageRotation = 0;
let imageGray = false;
let imageBrightness = 100;

function applyTheme(theme, persist = true) {
  const selected = theme === "light" ? "light" : "dark";
  root.dataset.theme = selected;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.content = selected === "dark" ? "#000000" : "#fafaf9";
  const nextLabel = selected === "dark" ? "Switch to light mode" : "Switch to dark mode";
  themeToggle?.setAttribute("aria-label", nextLabel);
  if (authThemeToggle) {
    authThemeToggle.dataset.theme = selected;
    authThemeToggle.setAttribute("aria-label", nextLabel);
    authThemeToggle.setAttribute("aria-pressed", String(selected === "light"));
    authThemeToggle.querySelector(".auth-theme-label").textContent = selected === "dark" ? "Dark" : "Light";
  }
  if (persist) { try { localStorage.setItem("primesupa-theme", selected); } catch (_) {} }
}
let savedTheme = null;
try { savedTheme = localStorage.getItem("primesupa-theme"); } catch (_) {}
applyTheme(savedTheme || "dark", !savedTheme);
themeToggle.addEventListener("click", () => applyTheme(root.dataset.theme === "dark" ? "light" : "dark", true));
authThemeToggle?.addEventListener("click", () => applyTheme(root.dataset.theme === "dark" ? "light" : "dark", true));

const routeLinks = document.querySelectorAll(".side-link[href]");
function syncRouteNavigation() {
  const currentPath = window.location.pathname.replace(/\/$/, "") || "/";
  routeLinks.forEach(link => {
    const linkPath = new URL(link.href, window.location.origin).pathname.replace(/\/$/, "") || "/";
    const active = linkPath === currentPath;
    link.classList.toggle("selected", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}
syncRouteNavigation();
window.addEventListener("popstate", syncRouteNavigation);

const hour = new Date().getHours();
document.querySelector("#greeting").textContent = hour < 12 ? "Good morning." : hour < 18 ? "Good afternoon." : "Good evening.";

function showConversation() {
  welcome.hidden = true;
  conversation.hidden = false;
  workspace.append(composerArea);
}
function showWelcome() {
  conversation.hidden = true;
  welcome.hidden = false;
  welcome.append(composerArea);
}
function appendInline(parent, value) {
  const tokenPattern = /(\[[^\]\n]+\]\((?:https:\/\/[^\s)]+|#message-[a-f0-9-]+-research-source-\d+)\)|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|`[^`\n]+`|\*[^*\n]+\*)/g;
  let cursor = 0;
  let match;
  while ((match = tokenPattern.exec(value)) !== null) {
    if (match.index > cursor) parent.append(document.createTextNode(value.slice(cursor, match.index)));
    const token = match[0];
    const link = token.match(/^\[([^\]]+)\]\((https:\/\/[^\s)]+|#message-[a-f0-9-]+-research-source-\d+)\)$/);
    if (link) {
      const anchor = document.createElement("a");
      anchor.textContent = link[1];
      anchor.href = link[2];
      if (link[2].startsWith("https://")) {
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
      } else {
        anchor.addEventListener("click", event => {
          const sources = parent.closest(".message")?.querySelector(".research-sources");
          if (sources) sources.open = true;
          const target = document.querySelector(link[2]);
          if (target) { event.preventDefault(); target.scrollIntoView({ behavior: "smooth", block: "center" }); }
        });
      }
      parent.append(anchor);
    } else if (token.startsWith("`")) {
      const code = document.createElement("code");
      code.className = "message-inline-code";
      code.textContent = token.slice(1, -1);
      parent.append(code);
    } else if (token.startsWith("~~")) {
      const strike = document.createElement("del");
      strike.textContent = token.slice(2, -2);
      parent.append(strike);
    } else {
      const strong = token.startsWith("**") || token.startsWith("__");
      const node = strong ? document.createElement("strong") : document.createElement("em");
      node.textContent = strong ? token.slice(2, -2) : token.slice(1, -1);
      parent.append(node);
    }
    cursor = tokenPattern.lastIndex;
  }
  if (cursor < value.length) parent.append(document.createTextNode(value.slice(cursor)));
}
function normalizeAssistantText(text) {
  return String(text || "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map(line => {
      const trimmed = line.trimEnd();
      return trimmed.endsWith("\\") ? trimmed.slice(0, -1).trimEnd() : line;
    })
    .filter(line => line.trim() !== "\\")
    .join("\n")
    .trim();
}
function appendMarkdownTable(container, rows) {
  const cellsFor = line => {
    let value = line.trim();
    if (value.startsWith("|")) value = value.slice(1);
    if (value.endsWith("|")) value = value.slice(0, -1);
    return value.split("|").map(cell => cell.trim());
  };
  const wrap = document.createElement("div");
  wrap.className = "message-table-wrap";
  wrap.setAttribute("role", "region");
  wrap.setAttribute("aria-label", "Scrollable response table");
  wrap.tabIndex = 0;
  const table = document.createElement("table");
  table.className = "message-table";
  const head = document.createElement("thead");
  const headRow = document.createElement("tr");
  cellsFor(rows[0]).forEach(value => {
    const cell = document.createElement("th");
    cell.scope = "col";
    appendInline(cell, value);
    headRow.append(cell);
  });
  head.append(headRow);
  const body = document.createElement("tbody");
  rows.slice(2).forEach(line => {
    const values = cellsFor(line);
    if (!values.some(Boolean)) return;
    const row = document.createElement("tr");
    const count = Math.max(values.length, headRow.children.length);
    for (let index = 0; index < count; index += 1) {
      const cell = document.createElement("td");
      appendInline(cell, values[index] || "");
      row.append(cell);
    }
    body.append(row);
  });
  table.append(head, body);
  wrap.append(table);
  container.append(wrap);
}
function appendPlainText(container, value) {
  const lines = String(value).trim().split(/\n/);
  let paragraph = document.createElement("div");
  paragraph.className = "message-copy";
  let activeList = null;
  let activeListType = "";
  const flush = () => {
    if (paragraph.textContent.trim()) container.append(paragraph);
    paragraph = document.createElement("div");
    paragraph.className = "message-copy";
  };
  const closeList = () => { activeList = null; activeListType = ""; };
  const isTableLine = line => line.includes("|") && line.split("|").length >= 3;
  const isDivider = line => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
  const appendListItem = (type, content) => {
    flush();
    if (!activeList || activeListType !== type) {
      closeList();
      activeList = document.createElement(type === "ordered" ? "ol" : "ul");
      activeList.className = "message-list";
      activeListType = type;
      container.append(activeList);
    }
    const item = document.createElement("li");
    appendInline(item, content.replace(/^\\(?=[*_#>])/, ""));
    activeList.append(item);
  };
  for (let index = 0; index < lines.length; index += 1) {
    const rawLine = lines[index];
    const line = rawLine.trim();
    if (!line) { flush(); closeList(); continue; }
    if (isTableLine(rawLine) && index + 1 < lines.length && isDivider(lines[index + 1])) {
      flush(); closeList();
      const tableRows = [rawLine, lines[index + 1]];
      index += 2;
      while (index < lines.length && isTableLine(lines[index]) && !isDivider(lines[index])) {
        tableRows.push(lines[index]);
        index += 1;
      }
      index -= 1;
      appendMarkdownTable(container, tableRows);
      continue;
    }
    const heading = line.match(/^\\?(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      flush(); closeList();
      const level = heading[1].length;
      const node = document.createElement("h" + level);
      node.className = "message-heading message-heading-" + level;
      appendInline(node, heading[2].replace(/\\([*_])/g, "$1"));
      container.append(node);
      continue;
    }
    if (/^(?:\*\s*){3,}$|^(?:_\s*){3,}$|^(?:-\s*){3,}$/.test(line)) {
      flush(); closeList();
      const divider = document.createElement("hr");
      divider.className = "message-divider";
      container.append(divider);
      continue;
    }
    const quote = line.match(/^\\?>\s?(.*)$/);
    if (quote) {
      flush(); closeList();
      let block = container.lastElementChild;
      if (!block || !block.classList.contains("message-quote")) {
        block = document.createElement("blockquote");
        block.className = "message-quote";
        container.append(block);
      } else {
        block.append(document.createElement("br"));
      }
      appendInline(block, quote[1]);
      continue;
    }
    const listItem = line.match(/^(?:([-+*•])\s+|(\d+)[.)]\s+)(.*)$/);
    if (listItem) {
      appendListItem(listItem[2] ? "ordered" : "unordered", listItem[3]);
      continue;
    }
    closeList();
    if (paragraph.childNodes.length) paragraph.append(document.createElement("br"));
    appendInline(paragraph, line.replace(/\\([*_])/g, "$1"));
  }
  flush();
}
function appendTextWithCode(container, text) {
  text = normalizeAssistantText(text);
  const marker = String.fromCharCode(96).repeat(3);
  const codePattern = new RegExp(marker + "([\\w-]*)\\n([\\s\\S]*?)" + marker, "g");
  const parts = String(text || "").split(codePattern);
  for (let i = 0; i < parts.length; i += 3) {
    if (parts[i]) appendPlainText(container, parts[i]);
    if (i + 2 < parts.length) {
      const codeWrap = document.createElement("div");
      codeWrap.className = "code-block";
      const codeHead = document.createElement("div");
      codeHead.className = "code-head";
      const language = document.createElement("span");
      language.textContent = parts[i + 1] || "CODE";
      const copy = document.createElement("button");
      copy.type = "button";
      copy.className = "copy-code";
      copy.textContent = "Copy code";
      copy.setAttribute("aria-label", "Copy code block");
      const pre = document.createElement("pre");
      const code = document.createElement("code");
      code.textContent = parts[i + 2].trim();
      try { if (window.PrimesupaHighlight) code.replaceChildren(window.PrimesupaHighlight.highlight(code.textContent, parts[i + 1])); } catch (_) { /* plain text is fine */ }
      copy.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(code.textContent);
          copy.textContent = "Copied";
          window.setTimeout(() => { copy.textContent = "Copy code"; }, 1400);
        } catch (_) {
          copy.textContent = "Select code to copy";
        }
      });
      codeHead.append(language, copy);
      pre.append(code);
      codeWrap.append(codeHead, pre);
      container.append(codeWrap);
    }
  }
}
function saveAssistantText(text) {
  const date = new Date().toISOString().slice(0, 10);
  const suggestedName = `primesupa-response-${date}.txt`;
  const blob = new Blob([String(text || "")], { type: "text/plain;charset=utf-8" });

  // Chrome and Edge on HTTPS can show a real Save As dialog, letting the
  // user choose Desktop. Other browsers use their normal downloads flow.
  if (typeof window.showSaveFilePicker === "function") {
    window.showSaveFilePicker({
      suggestedName,
      startIn: "downloads",
      types: [{ description: "Text file", accept: { "text/plain": [".txt"] } }]
    }).then(async handle => {
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
    }).catch(error => {
      if (error && error.name !== "AbortError") downloadTextBlob(blob, suggestedName);
    });
    return;
  }
  downloadTextBlob(blob, suggestedName);
}
function downloadTextBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const MESSAGE_ACTION_PATHS = {
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  up: '<path d="M7 10v11H4V10h3Zm0 0 5-7a2 2 0 0 1 2 2l-1 5h5a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 2H7"/>',
  down: '<path d="M7 14V3H4v11h3Zm0 0 5 7a2 2 0 0 0 2-2l-1-5h5a2 2 0 0 0 2-2l-2-7a2 2 0 0 0-2-2H7"/>',
  retry: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
  speaker: '<path d="M3 10v4h4l5 4V6l-5 4H3Z"/><path d="M16 9a5 5 0 0 1 0 6M18.5 6.5a9 9 0 0 1 0 11"/>',
  share: '<path d="M12 16V4m-4 4 4-4 4 4"/><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5"/><path d="M5 19h14"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m21 15-5-5L5 20"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>'
};
function messageActionIcon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.75");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = MESSAGE_ACTION_PATHS[name] || MESSAGE_ACTION_PATHS.more;
  return svg;
}
function messageActionButton(name, label, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "message-action-button";
  button.dataset.action = name;
  button.setAttribute("aria-label", label);
  button.append(messageActionIcon(name));
  button.addEventListener("click", action);
  return button;
}
let messageToastTimer = null;
function showMessageToast(article, message) {
  let toast = document.querySelector(".message-action-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.className = "message-action-toast";
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    document.body.append(toast);
  }
  toast.textContent = message;
  toast.hidden = false;
  const composerRect = composerArea?.getBoundingClientRect();
  const safeBottom = composerRect && composerRect.height > 0
    ? Math.max(12, window.innerHeight - composerRect.top + 10) : 20;
  toast.style.bottom = safeBottom + "px";
  window.clearTimeout(messageToastTimer);
  messageToastTimer = window.setTimeout(() => { toast.hidden = true; }, 2000);
}
async function copyMessageText(article, value, button = null) {
  let copied = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(String(value || ""));
      copied = true;
    }
  } catch (_) {}
  if (!copied) {
    const field = document.createElement("textarea");
    field.value = String(value || "");
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.opacity = "0";
    field.style.pointerEvents = "none";
    document.body.append(field);
    field.select();
    try { copied = document.execCommand("copy"); } catch (_) { copied = false; }
    field.remove();
  }
  if (copied) {
    showMessageToast(article, "Copied");
    if (button) {
      const tooltip = button.querySelector(".message-action-tooltip");
      button.replaceChildren(messageActionIcon("check"), ...(tooltip ? [tooltip] : []));
      button.classList.add("is-copied");
      window.setTimeout(() => {
        if (button.isConnected) {
          const restoredTooltip = button.querySelector(".message-action-tooltip");
          button.replaceChildren(messageActionIcon("copy"), ...(restoredTooltip ? [restoredTooltip] : []));
          button.classList.remove("is-copied");
        }
      }, 1500);
    }
  } else showMessageToast(article, "Copy is unavailable in this browser");
  return copied;
}
function stripMarkdownForSpeech(value) {
  return String(value || "")
    .replace(/```[\s\S]*?```/g, " Code block omitted. ")
    .replace(/`[^`]*`/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/^\s*(?:[-*+] |\d+[.)] )/gm, "")
    .replace(/[*_~]{1,3}/g, "")
    .replace(/\|/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
let activeSpeechButton = null;
function stopAssistantSpeech() {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  activeSpeechButton?.classList.remove("is-active");
  activeSpeechButton = null;
}
function readAssistantMessage(article, button, onDone) {
  if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") { if (onDone) onDone(); return; }
  if (activeSpeechButton === button && (window.speechSynthesis.speaking || window.speechSynthesis.paused)) { stopAssistantSpeech(); return; }
  stopAssistantSpeech();
  const text = stripMarkdownForSpeech(article.querySelector(".message-body")?.innerText || "");
  if (!text) { if (onDone) onDone(); return; }
  const utterance = new SpeechSynthesisUtterance(text);
  const language = /[\u0600-\u06FF]/.test(text) ? "ar" : /[àâçéèêëîïôûùüÿœæ]/i.test(text) ? "fr" : "en";
  const voices = window.speechSynthesis.getVoices();
  utterance.voice = voices.find(voice => voice.lang.toLowerCase().startsWith(language)) || voices.find(voice => voice.default) || null;
  utterance.lang = utterance.voice?.lang || (language === "ar" ? "ar" : language === "fr" ? "fr-FR" : "en-US");
  utterance.onend = utterance.onerror = () => {
    if (activeSpeechButton === button) { button.classList.remove("is-active"); activeSpeechButton = null; }
    if (onDone) onDone();
  };
  activeSpeechButton = button;
  button.classList.add("is-active");
  window.speechSynthesis.speak(utterance);
}
function refreshAssistantToolbarStates() {
  const toolbars = [...messages.querySelectorAll(".message.assistant .message-toolbar")];
  toolbars.forEach(toolbar => {
    const message = toolbar.closest(".message");
    message?.classList.remove("is-latest-assistant");
    const retry = toolbar.querySelector('[data-action="retry"]');
    if (retry) { retry.hidden = true; retry.disabled = true; }
  });
  const lastMessage = messages.lastElementChild;
  const latest = lastMessage?.classList.contains("assistant") && lastMessage.querySelector(".message-toolbar")
    ? lastMessage : null;
  latest?.classList.add("is-latest-assistant");
  const latestRetry = latest?.querySelector('[data-action="retry"]');
  if (latestRetry) {
    latestRetry.hidden = false;
    latestRetry.disabled = messages.classList.contains("is-generating");
  }
}
function closeMessageMenu(menu, focus = false) {
  if (!menu) return;
  menu._trigger?.setAttribute("aria-expanded", "false");
  menu.remove();
  if (focus && menu._trigger?.isConnected) menu._trigger.focus();
}
function positionMessagePopover(popover, trigger, width = 270) {
  document.body.append(popover);
  const rect = trigger.getBoundingClientRect();
  const safeWidth = Math.min(width, window.innerWidth - 24);
  const height = Math.min(popover.scrollHeight || 240, window.innerHeight - 24);
  const left = Math.max(12, Math.min(rect.left, window.innerWidth - safeWidth - 12));
  const below = window.innerHeight - rect.bottom - 12;
  const top = below >= Math.min(height, 260) || below >= rect.top
    ? Math.min(rect.bottom + 8, window.innerHeight - height - 12)
    : Math.max(12, rect.top - height - 8);
  popover.style.width = safeWidth + "px";
  popover.style.left = left + "px";
  popover.style.top = top + "px";
}
function openMessageFeedback(article, trigger, feedback = "down") {
  const previousPopover = document.querySelector(".message-feedback-popover");
  previousPopover?._close?.();
  const popover = document.createElement("section");
  popover.className = "message-feedback-popover";
  popover.setAttribute("aria-label", "Tell us what went wrong");
  let outsideListener = null;
  const closePopover = returnFocus => {
    popover.remove();
    if (outsideListener) document.removeEventListener("pointerdown", outsideListener, true);
    if (returnFocus && trigger.isConnected) trigger.focus();
  };
  popover._close = () => closePopover(false);
  const heading = document.createElement("strong");
  heading.textContent = feedback === "down" ? "What could be better?" : "Report a problem";
  const chips = document.createElement("div");
  chips.className = "message-feedback-reasons";
  let selected = "";
  ["Not accurate", "Not helpful", "Unsafe", "Too long", "Other"].forEach(reason => {
    const chip = document.createElement("button");
    chip.type = "button"; chip.textContent = reason; chip.setAttribute("aria-pressed", "false");
    chip.addEventListener("click", () => {
      selected = selected === reason ? "" : reason;
      chips.querySelectorAll("button").forEach(item => item.setAttribute("aria-pressed", String(item.textContent === selected)));
    });
    chips.append(chip);
  });
  const detail = document.createElement("textarea");
  detail.maxLength = 500; detail.rows = 2; detail.placeholder = "Add details (optional)";
  detail.setAttribute("aria-label", "Additional feedback, optional");
  const footer = document.createElement("div"); footer.className = "message-feedback-footer";
  const skip = document.createElement("button"); skip.type = "button"; skip.textContent = "Skip";
  const submitFeedback = document.createElement("button"); submitFeedback.type = "button"; submitFeedback.textContent = "Submit";
  const finish = async includeDetails => {
    skip.disabled = submitFeedback.disabled = true;
    try {
      await sendMessageFeedback(article, feedback, includeDetails ? selected : "", includeDetails ? detail.value : "");
      closePopover(false);
    } finally { skip.disabled = submitFeedback.disabled = false; }
  };
  skip.addEventListener("click", () => finish(false));
  submitFeedback.addEventListener("click", () => finish(true));
  footer.append(skip, submitFeedback);
  popover.append(heading, chips, detail, footer);
  positionMessagePopover(popover, trigger, 300);
  popover.querySelector("button")?.focus();
  popover._trigger = trigger;
  popover.addEventListener("keydown", event => {
    if (event.key === "Escape") { event.preventDefault(); closePopover(true); }
  });
  outsideListener = event => {
    if (!popover.contains(event.target) && event.target !== trigger) closePopover(false);
  };
  document.addEventListener("pointerdown", outsideListener, true);
}
async function sendMessageFeedback(article, feedback, reason = "", text = "") {
  try {
    await chatSyncQueue;
    if (!activeChatId || !article.dataset.messageId) throw new Error("Save this conversation before sending feedback.");
    await chatApi("/api/message-feedback/" + encodeURIComponent(activeChatId) + "/" + encodeURIComponent(article.dataset.messageId),
      "POST", { feedback, reason, text });
    article.dataset.feedback = feedback || "";
    const like = article.querySelector('[data-action="up"]');
    const dislike = article.querySelector('[data-action="down"]');
    like?.classList.toggle("is-active", feedback === "up");
    dislike?.classList.toggle("is-active", feedback === "down");
    like?.setAttribute("aria-pressed", String(feedback === "up"));
    dislike?.setAttribute("aria-pressed", String(feedback === "down"));
    showMessageToast(article, feedback ? "Feedback saved" : "Feedback cleared");
  } catch (error) { showMessageToast(article, error.message || "Feedback could not be saved"); }
}
async function regenerateAssistantMessage(article) {
  if (sending || !article.classList.contains("is-latest-assistant")) return;
  const assistantId = article.dataset.messageId;
  const assistantIndex = conversationHistory.findIndex(item => item.messageId === assistantId);
  if (assistantIndex < 0) { showMessageToast(article, "This reply cannot be regenerated from this chat."); return; }
  let userIndex = assistantIndex - 1;
  while (userIndex >= 0 && conversationHistory[userIndex].role !== "user") userIndex--;
  if (userIndex < 0) return;
  const previous = conversationHistory[userIndex];
  conversationHistory = conversationHistory.slice(0, userIndex);
  const userArticle = article.previousElementSibling;
  userArticle?.remove();
  article.remove();
  stopAssistantSpeech();
  await submit(previous.content || "", previous.attachments || (previous.attachment ? [previous.attachment] : null));
}
async function branchMessageInNewChat(article) {
  try {
    await chatSyncQueue;
    if (!serverChatReady || !activeChatId) throw new Error("Save this conversation before creating a branch.");
    const id = article.dataset.messageId;
    const index = conversationHistory.findIndex(item => item.messageId === id);
    if (index < 0) throw new Error("This message is not available to branch.");
    const branchHistory = conversationHistory.slice(0, index + 1);
    const title = "Branch of " + (activeChatTitle || "chat");
    stopAssistantSpeech();
    const created = await chatApi("/api/chats", "POST", {
      title, mode: activeChatMode, branchFrom: activeChatId, throughMessageId: id
    });
    const branch = await chatApi("/api/chats/" + encodeURIComponent(created.id));
    const copied = (Array.isArray(branch.history) ? branch.history : []).map(item => ({
      ...item, messageId: item.messageId || crypto.randomUUID(), timestamp: item.timestamp || Date.now()
    }));
    activeChatId = created.id; activeChatTitle = branch.title || created.title || title; activeChatTitleSource = branch.titleSource || created.titleSource || "auto-first-message"; document.title = activeChatTitle + " · Primesupa";
    activeChatMode = branch.mode === "american" ? "american" : "general";
    conversationHistory = copied;
    savedChats = [{ id: created.id, title: activeChatTitle, titleSource: activeChatTitleSource, mode: activeChatMode, history: copied,
      updatedAt: Date.now(), pinned: false, archived: false, serverCreated: true },
      ...savedChats.filter(chat => chat.id !== created.id)].slice(0, 13);
    stopThinkingOrb({reason:"chatSwitch"});
    messages.replaceChildren();
    copied.forEach((item, indexInChat) => {
      const priorUser = [...copied.slice(0, indexInChat)].reverse().find(entry => entry.role === "user");
      addMessage(item.role, item.content, null, false, item.attachments || item.attachment || null, false, false,
        item.sources || null, item.imageIds || [], priorUser?.content || item.content,
        { messageId: item.messageId, feedback: item.feedback, timestamp: item.timestamp, mode: item.mode, model: item.model, pdf: item.pdf });
    });
    showConversation(); renderChatHistory(); saveChatCollection();
    messages.scrollTop = messages.scrollHeight;
  } catch (error) { showMessageToast(article, error.message || "Could not create a branch"); }
}


async function exportChatAsPdf(){
  if(!activeUser||!activeChatId||sending){showMessageToast(messages,"Open your own saved chat to export it.");return;}
  setBusy(true);
  const pending=document.createElement("article");pending.className="message assistant pending";
  pending.innerHTML='<div class="message-meta"><img class="assistant-message-mark" src="/brand-mark-sm.svg" alt=""><span>Primesupa</span></div><div class="pdf-creating-skeleton" role="status" aria-live="polite"><div class="pdf-creating-skeleton-art"></div><span>Creating your PDF…</span></div>';
  messages.append(pending);scrollMessagesToBottom();
  try{
    const response=await fetch("/api/chat-export-pdf",{method:"POST",credentials:"same-origin",
      headers:{"Content-Type":"application/json","X-CSRF-Token":window.primesupaCsrfToken||"","X-Requested-With":"XMLHttpRequest"},
      body:JSON.stringify({chatId:activeChatId}),signal:AbortSignal.timeout(70000)});
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(result.error||"Chat export failed.");
    pending.remove();
    const reply="Your chat export is ready.";
    const id=crypto.randomUUID();
    addMessage("assistant",reply,null,false,null,false,true,null,[],"",{messageId:id,pdf:result});
    conversationHistory.push({role:"assistant",content:reply,messageId:id,timestamp:Date.now(),mode:activeChatMode,model:"Primesupa PDF renderer",pdf:result});
    if(conversationHistory.length>16)conversationHistory=conversationHistory.slice(-16);
    persistCurrentChat();
  }catch(error){
    pending.remove();
    const failed=addMessage("assistant",error.message||"PDF export failed. Please retry.",null,false,null,false,true,null,[],"",{suppressToolbar:true});
    const retry=document.createElement("button");retry.type="button";retry.className="message-retry";retry.textContent="↻ Retry PDF export";retry.addEventListener("click",()=>{failed.remove();exportChatAsPdf();});failed.append(retry);
  }finally{setBusy(false);}
}

function createMessageMoreMenu(article, trigger, text, options) {
  const menu = document.createElement("div");
  menu.className = "message-more-menu";
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", "More message actions");
  menu._trigger = trigger;
  const addItem = (label, action) => {
    const item = document.createElement("button");
    item.type = "button"; item.className = "message-more-item";
    item.setAttribute("role", "menuitem"); item.textContent = label;
    item.addEventListener("click", () => { closeMessageMenu(menu); action(); });
    menu.append(item);
  };
  addItem("Copy as Markdown", () => copyMessageText(article, text));
  addItem("Save as text file", () => saveAssistantText(text));
  if (activeUser && activeChatId) addItem("Export this chat as PDF", () => exportChatAsPdf());
  addItem("Branch in new chat", () => branchMessageInNewChat(article));
  addItem("Report a problem", () => openMessageFeedback(article, trigger, "down"));
  const divider = document.createElement("div"); divider.className = "message-more-divider"; divider.setAttribute("role", "separator");
  const info = document.createElement("div"); info.className = "message-more-info"; info.setAttribute("role", "none");
  const date = new Date(Number(options.timestamp) || Date.now());
  const messageMode = options.mode === "american" ? "American Era" : options.mode === "general" ? "General assistant" : (activeChatMode === "american" ? "American Era" : "General assistant");
  info.textContent = date.toLocaleString() + " · " + ("Primesupa") + " · " + messageMode;
  menu.append(divider, info);
  positionMessagePopover(menu, trigger, 230);
  const items = [...menu.querySelectorAll('[role="menuitem"]')];
  items[0]?.focus();
  menu.addEventListener("keydown", event => {
    const current = items.indexOf(document.activeElement);
    if (event.key === "Escape") { event.preventDefault(); closeMessageMenu(menu, true); }
    else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = event.key === "ArrowDown" ? (current + 1) % items.length : (current - 1 + items.length) % items.length;
      items[next]?.focus();
    } else if (event.key === "Home") { event.preventDefault(); items[0]?.focus(); }
    else if (event.key === "End") { event.preventDefault(); items.at(-1)?.focus(); }
  });
  const outside = event => {
    if (!menu.contains(event.target) && event.target !== trigger) {
      closeMessageMenu(menu);
      document.removeEventListener("pointerdown", outside, true);
    }
  };
  document.addEventListener("pointerdown", outside, true);
}
function createMessageToolbar(article, text, options = {}) {
  const toolbar = document.createElement("div");
  toolbar.className = "message-toolbar";
  toolbar.setAttribute("aria-label", "Assistant message actions");
  const copy = messageActionButton("copy", "Copy", () => copyMessageText(article, text, copy));
  toolbar.append(copy);
  const like = messageActionButton("up", "Good response", () => {
    const next = article.dataset.feedback === "up" ? null : "up";
    sendMessageFeedback(article, next);
  });
  const dislike = messageActionButton("down", "Bad response", () => {
    if (article.dataset.feedback === "down") sendMessageFeedback(article, null);
    else openMessageFeedback(article, dislike, "down");
  });
  like.setAttribute("aria-pressed", String(options.feedback === "up"));
  dislike.setAttribute("aria-pressed", String(options.feedback === "down"));
  like.classList.toggle("is-active", options.feedback === "up");
  dislike.classList.toggle("is-active", options.feedback === "down");
  toolbar.append(like, dislike);
  const regenerate = messageActionButton("retry", options.image ? "Regenerate image" : "Regenerate", () => regenerateAssistantMessage(article));
  toolbar.append(regenerate);
  if ("speechSynthesis" in window) toolbar.append(messageActionButton("speaker", "Read aloud", event => readAssistantMessage(article, event.currentTarget)));
  toolbar.append(messageActionButton("share", "Share", async () => {
    if (navigator.share && window.matchMedia("(max-width:680px)").matches) {
      try { await navigator.share({ title: "Primesupa response", text: String(text || "") }); return; }
      catch (error) { if (error?.name === "AbortError") return; }
    }
    await copyMessageText(article, text);
  }));
  const more = messageActionButton("more", "More", () => {
    const existing = document.querySelector(".message-more-menu");
    if (existing) { closeMessageMenu(existing); more.setAttribute("aria-expanded", "false"); return; }
    more.setAttribute("aria-haspopup", "menu"); more.setAttribute("aria-expanded", "true");
    createMessageMoreMenu(article, more, text, options);
  });
  more.setAttribute("aria-haspopup", "menu"); more.setAttribute("aria-expanded", "false");
  toolbar.append(more);
  return toolbar;
}

function createUserToolbar(article, text) {
  const toolbar = document.createElement("div");
  toolbar.className = "message-toolbar user-toolbar";
  toolbar.setAttribute("aria-label", "Your message actions");
  const copy = messageActionButton("copy", "Copy", () => copyMessageText(article, text, copy));
  const edit = messageActionButton("edit", "Edit message", () => editUserMessage(article));
  toolbar.append(copy, edit);
  return toolbar;
}
// Editing cuts the conversation at this message, then asks again with the new text, so the reply always matches the edit.
function editUserMessage(article) {
  if (sending) { PrimesupaToast.show("Wait for the reply, or stop it, before editing.", { type: "warning" }); return; }
  if (article.classList.contains("is-editing")) return;
  const id = article.dataset.messageId;
  const index = conversationHistory.findIndex(item => item.messageId === id && item.role === "user");
  if (index < 0) { PrimesupaToast.show("This message is too old to edit here.", { type: "warning" }); return; }
  const original = conversationHistory[index];
  const body = article.querySelector(".message-body");
  if (!body) return;
  article.classList.add("is-editing");
  const editor = document.createElement("form");
  editor.className = "message-editor";
  const field = document.createElement("textarea");
  field.className = "message-editor-input"; field.value = String(original.content || ""); field.rows = 3; field.maxLength = 12000;
  field.setAttribute("aria-label", "Edit your message");
  const actions = document.createElement("div"); actions.className = "message-editor-actions";
  const cancel = document.createElement("button"); cancel.type = "button"; cancel.className = "message-editor-cancel"; cancel.textContent = "Cancel";
  const save = document.createElement("button"); save.type = "submit"; save.className = "message-editor-save"; save.textContent = "Save and submit";
  actions.append(cancel, save); editor.append(field, actions);
  body.hidden = true; article.querySelector(".user-toolbar")?.setAttribute("hidden", "");
  body.after(editor);
  const grow = () => { field.style.height = "auto"; field.style.height = Math.min(320, field.scrollHeight) + "px"; };
  const close = () => { editor.remove(); body.hidden = false; article.querySelector(".user-toolbar")?.removeAttribute("hidden"); article.classList.remove("is-editing"); };
  field.addEventListener("input", () => { grow(); save.disabled = !field.value.trim(); });
  field.addEventListener("keydown", event => {
    if (event.key === "Escape") { event.preventDefault(); close(); }
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) { event.preventDefault(); editor.requestSubmit(); }
  });
  cancel.addEventListener("click", close);
  editor.addEventListener("submit", async event => {
    event.preventDefault();
    const next = field.value.trim();
    if (!next) return;
    if (next === String(original.content || "").trim()) { close(); return; }
    if (sending) return;
    conversationHistory = conversationHistory.slice(0, index);
    let node = article; const stale = [];
    while (node) { if (node.classList?.contains("message")) stale.push(node); node = node.nextElementSibling; }
    stopAssistantSpeech();
    stale.forEach(item => item.remove());
    if (!messages.querySelector(".message")) showWelcome();
    await submit(next, original.attachments || (original.attachment ? [original.attachment] : null));
  });
  grow(); field.focus(); field.setSelectionRange(field.value.length, field.value.length);
}
function isNearMessageBottom(threshold = 180) {
  return messages.scrollHeight - messages.clientHeight - messages.scrollTop < threshold;
}
function scrollMessagesToBottom(behavior = "smooth") {
  requestAnimationFrame(() => {
    if (behavior === "instant") messages.scrollTop = messages.scrollHeight;
    else messages.scrollTo({ top: messages.scrollHeight, behavior });
  });
}
function addMessage(role, text, savedFile, saveRequested = false, imageAttachment = null, memoryUpdated = false, autoScroll = true, researchSources = null, imageIds = [], imageAltText = "", messageOptions = {}) {
  const followLatest = autoScroll && isNearMessageBottom();
  showConversation();
  const article = document.createElement("article");
  article.className = "message " + role;
  article.id = "message-" + crypto.randomUUID();
  article.dataset.messageId = messageOptions.messageId || "";
  article.dataset.feedback = messageOptions.feedback || "";
  article.dataset.timestamp = String(messageOptions.timestamp || Date.now());
  const meta = document.createElement("div");
  meta.className = "message-meta";
  const author = document.createElement("span");
  author.textContent = role === "user" ? "You" : "Primesupa";
  if (role === "assistant") {
    const mark = document.createElement("img");
    mark.className = "assistant-message-mark";
    mark.src = "/brand-mark-sm.svg";
    mark.alt = "";
    meta.append(mark);
  }
  const time = document.createElement("time");
  time.textContent = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(new Date(Number(messageOptions.timestamp) || Date.now()));
  meta.append(author);
  meta.append(time);
  const body = document.createElement("div");
  body.className = "message-body";
  const renderedText = role === "assistant" && Array.isArray(researchSources) && researchSources.length
    ? String(text).replace(/\[(\d{1,2})\](?!\()/g, "[$1](#" + article.id + "-research-source-$1)")
    : text;
  appendTextWithCode(body, renderedText);
  if (typeof window.renderMathInElement === "function") {
    try {
      window.renderMathInElement(body, {
        delimiters: [
          { left: "$", right: "$", display: true },
          { left: "\\[", right: "\\]", display: true },
          { left: "\\(", right: "\\)", display: false }
        ],
        throwOnError: false,
        strict: "ignore"
      });
    } catch (error) {
      console.warn("Math rendering skipped:", error);
    }
  }
  const messageAttachments = Array.isArray(imageAttachment) ? imageAttachment : (imageAttachment ? [imageAttachment] : []);
  if (role === "user" && messageAttachments.length) {
    const wrap=document.createElement("div");wrap.className="message-attachments";
    messageAttachments.forEach(attachment=>{
      if(attachment.data&&String(attachment.mimeType||"").startsWith("image/")){
        const card=document.createElement("div");card.className="message-image-wrap";
        const imagePreview=document.createElement("img");imagePreview.className="message-image-attachment";imagePreview.src=attachment.data;imagePreview.alt=attachment.name||"Attached image";imagePreview.loading="lazy";
        const actions=document.createElement("div");actions.className="message-image-actions";const edit=document.createElement("button");edit.type="button";edit.textContent="Edit image";edit.addEventListener("click",()=>openImageStudioFromAttachment(attachment));
        actions.append(edit);card.append(imagePreview,actions);wrap.append(card);
      }else if(attachment.mimeType==="application/pdf"){
        const chip=document.createElement("div");chip.className="message-attachment-file message-pdf-card";
        const icon=document.createElement("span");icon.className="message-pdf-icon";icon.textContent="PDF";
        const label=document.createElement("span");label.className="message-pdf-info";
        const name=document.createElement("strong");name.textContent=attachment.name||"Attached PDF";
        const details=document.createElement("small");details.textContent=[formatFileSize(attachment.size),attachment.pages?attachment.pages+" pages":""].filter(Boolean).join(" · ");
        label.append(name,details);chip.append(icon,label);wrap.append(chip);
      }else{
        const chip=document.createElement("div");chip.className="message-attachment-file";
        const icon=document.createElement("span");icon.className="attachment-file-icon";icon.textContent=/\.(java|js|jsx|ts|tsx|py|sql|css|html|xml|json|yml|yaml|sh|c|h|cpp|cs|go|rs|php|rb)$/i.test(attachment.name||"")?"</>":"▤";
        const label=document.createElement("span");label.textContent=attachment.name||"Attached file";chip.append(icon,label);wrap.append(chip);
      }
    });
    article.append(meta,wrap,body);
  } else article.append(meta,body);
  if (role === "assistant" && Array.isArray(imageIds) && imageIds.length) {
    const gallery = document.createElement("div"); gallery.className = "generated-image-gallery";
    imageIds.forEach((id, index) => {
      if (!/^[a-f0-9-]{36}$/i.test(id)) return;
      const card = document.createElement("section"); card.className = "generated-image-card";
      const image = messageOptions.preloadedImages?.[index] || document.createElement("img");
      const imageUrl = "/api/images/" + encodeURIComponent(id);
      const isPreloaded = Boolean(messageOptions.preloadedImages?.[index]);
      image.alt = String(imageAltText || text || "Generated image").slice(0, 600); image.loading = "eager"; image.decoding = "async";
      if (image.naturalWidth > 0 && image.naturalHeight > 0) card.style.setProperty("--generated-image-ratio", image.naturalWidth + " / " + image.naturalHeight);
      image.tabIndex = 0; image.setAttribute("role", "button"); image.setAttribute("aria-label", "Open generated image");
      const shimmer = document.createElement("div"); shimmer.className = "generated-image-shimmer"; shimmer.setAttribute("aria-hidden", "true");
      const loadError = document.createElement("div"); loadError.className = "generated-image-load-error"; loadError.hidden = true;
      const loadErrorText = document.createElement("span"); loadErrorText.textContent = "Image could not be loaded.";
      const reload = document.createElement("button"); reload.type = "button"; reload.textContent = "Retry";
      const updateLoadingState = ({ complete = false, failed = false } = {}) => { const presentation = window.PrimesupaGeneratedImageState.loadingPresentation({ complete, failed }); card.classList.toggle("is-image-loading", presentation.shimmer); shimmer.hidden = !presentation.shimmer; };
      const settleImage = failed => { updateLoadingState({ complete: !failed, failed }); if (failed) { image.hidden = true; loadError.hidden = false; } else { image.hidden = false; loadError.hidden = true; if (image.naturalWidth > 0 && image.naturalHeight > 0) card.style.setProperty("--generated-image-ratio", image.naturalWidth + " / " + image.naturalHeight); } };
      reload.addEventListener("click", () => { loadError.hidden = true; image.hidden = false; updateLoadingState({ complete: false }); image.src = imageUrl + "?retry=" + Date.now(); if (image.complete) settleImage(image.naturalWidth === 0); });
      loadError.append(loadErrorText, reload);
      image.addEventListener("load", () => settleImage(false));
      image.addEventListener("error", () => settleImage(true));
      updateLoadingState({ complete: isPreloaded && image.complete, failed: false });
      if (!isPreloaded) image.src = imageUrl;
      if (image.complete) settleImage(image.naturalWidth === 0);
      const open = () => openGeneratedImage(image.src, image.alt);
      image.addEventListener("click", open); image.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); open(); } });
      const promptText = String(imageAltText || text || "").slice(0, 600);
      const overlay = document.createElement("div"); overlay.className = "generated-image-overlay"; overlay.setAttribute("aria-label", "Image actions");
      const imageDownload = messageActionButton("download", "Download image", async () => {
        try {
          const response = await fetch(imageUrl, { credentials: "same-origin", signal: AbortSignal.timeout(15000) });
          if (!response.ok) throw new Error("Download failed");
          const blob = await response.blob();
          downloadTextBlob(blob, "primesupa-image-" + (index + 1) + (blob.type === "image/jpeg" ? ".jpg" : ".png"));
        } catch (_) { showMessageToast(article, "Image download failed"); }
      });
      const imageCopy = messageActionButton("image", "Copy image", async () => {
        try {
          const response = await fetch(imageUrl, { credentials: "same-origin", signal: AbortSignal.timeout(15000) });
          if (!response.ok) throw new Error("Image unavailable");
          const sourceBlob = await response.blob();
          if (!navigator.clipboard?.write || typeof window.ClipboardItem !== "function") throw new Error("Image clipboard unavailable");
          let png = sourceBlob;
          if (sourceBlob.type !== "image/png") {
            const bitmap = await createImageBitmap(sourceBlob);
            const canvas = document.createElement("canvas"); canvas.width = bitmap.width; canvas.height = bitmap.height;
            canvas.getContext("2d").drawImage(bitmap, 0, 0); bitmap.close();
            png = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
          }
          if (!png) throw new Error("Image conversion failed");
          await navigator.clipboard.write([new window.ClipboardItem({ "image/png": png })]);
          showMessageToast(article, "Image copied");
        } catch (_) {
          const copied = await copyMessageText(article, promptText);
          if (copied) showMessageToast(article, "Image unavailable to clipboard, prompt copied");
        }
      });
      const imageShare = messageActionButton("share", "Share image", async () => {
        try {
          const response = await fetch(imageUrl, { credentials: "same-origin", signal: AbortSignal.timeout(15000) });
          if (!response.ok) throw new Error("Image unavailable");
          const blob = await response.blob();
          const file = new File([blob], "primesupa-image." + (blob.type === "image/jpeg" ? "jpg" : "png"), { type: blob.type || "image/png" });
          if (navigator.share && window.matchMedia("(max-width:680px)").matches && navigator.canShare?.({ files: [file] })) {
            await navigator.share({ files: [file], title: "Generated image" });
          } else if (navigator.share && window.matchMedia("(max-width:680px)").matches) {
            await navigator.share({ title: "Generated image", text: promptText });
          } else await copyMessageText(article, promptText);
        } catch (error) {
          if (error?.name !== "AbortError") await copyMessageText(article, promptText);
        }
      });
      overlay.append(imageShare, imageCopy, imageDownload);
      const actions = document.createElement("div"); actions.className = "generated-image-actions";
      const copyPrompt = document.createElement("button"); copyPrompt.type = "button"; copyPrompt.textContent = "Copy prompt";
      copyPrompt.addEventListener("click", () => copyMessageText(article, promptText));
      actions.append(copyPrompt);
      if (index === 0 && messageOptions.generationPanel) {
        overlay.style.opacity="0";actions.style.opacity="0";
        overlay.style.transition="opacity 240ms ease";actions.style.transition="opacity 240ms ease";
        card.append(messageOptions.generationPanel.element, shimmer, image, loadError, overlay, actions);
        messageOptions.generationPanel.reveal(image, result => {
          card.insertBefore(result, loadError);
          messageOptions.generationPanel.element.remove();
          result.className = "";
          result.style.opacity="";result.style.filter="";result.style.transform="";result.style.transition="";
          window.requestAnimationFrame(()=>{overlay.style.opacity="1";actions.style.opacity="1";});
        });
      } else card.append(shimmer, image, loadError, overlay, actions);
      gallery.append(card);
    });
    if (gallery.childElementCount) article.append(gallery);
  }

  if (role === "assistant" && messageOptions.pdf && /^[a-f0-9-]{36}$/i.test(messageOptions.pdf.id || "")) {
    const pdf=messageOptions.pdf,card=document.createElement("section");card.className="message-pdf-card";
    const icon=document.createElement("span");icon.className="message-pdf-icon";icon.textContent="PDF";
    const info=document.createElement("div");info.className="message-pdf-info";
    const title=document.createElement("strong");title.textContent=pdf.title||pdf.fileName||"PDF document";
    const pageCount=Number(pdf.pages)||1,uiLanguage=(document.documentElement.lang||"en").toLowerCase().split("-")[0];
    const pageLabel=uiLanguage==="fr"?(pageCount===1?"page":"pages"):uiLanguage==="ar"?(pageCount===1?"صفحة":pageCount===2?"صفحتان":"صفحات"):uiLanguage==="es"?(pageCount===1?"página":"páginas"):(pageCount===1?"page":"pages");
    const pageDescription=uiLanguage==="ar"?(pageCount===2?"صفحتان":pageCount+" "+(pageCount===1||pageCount>10?"صفحة":"صفحات")):pageCount+" "+pageLabel;
    const details=document.createElement("small");details.textContent=[pageDescription,formatFileSize(pdf.size)].join(" · ");info.append(title,details);
    const actions=document.createElement("div");actions.className="message-pdf-actions";
    const preview=document.createElement("button");preview.type="button";preview.className="message-pdf-preview";preview.textContent="Preview";preview.addEventListener("click",()=>openPdfPreview(pdf.id,pdf.title||pdf.fileName||"PDF preview",pdf.fileName||"primesupa-document.pdf"));
    const download=document.createElement("button");download.type="button";download.className="message-pdf-download";download.textContent="Download";download.addEventListener("click",()=>triggerPdfDownload(pdf.id,pdf.fileName||"primesupa-document.pdf"));
    actions.append(preview,download);card.append(icon,info,actions);article.append(card);
  }
  if (savedFile) {
    const note = document.createElement("div");
    note.className = "saved-note";
    note.textContent = "✓ Saved to workspace: " + savedFile;
    article.append(note);
  }
  if (role === "assistant" && memoryUpdated) {
    const chip = document.createElement("button");
    chip.type = "button"; chip.className = "memory-updated-chip";
    chip.innerHTML = '<span aria-hidden="true">✦</span> Memory updated';
    chip.addEventListener("click", () => document.querySelector('[data-account-action="memory"]')?.click());
    article.append(chip);
  }
  if (role === "assistant") {
    addResearchSources(article, researchSources);
    addUmlWorkspace(article, text);
    if (!messageOptions.suppressToolbar) article.append(createMessageToolbar(article, text, {
      feedback: messageOptions.feedback || "", timestamp: messageOptions.timestamp || Date.now(), mode: messageOptions.mode,
      image: Array.isArray(imageIds) && imageIds.length > 0
    }));
  }
  if (role === "user" && messageOptions.messageId) article.append(createUserToolbar(article, text));
  messages.append(article);
  refreshAssistantToolbarStates();
  if (followLatest) scrollMessagesToBottom();
  return article;
}
function addResearchSources(article, sources) {
  if (!Array.isArray(sources) || !sources.length) return;
  const valid=sources.filter(s=>s&&/^https:\/\//i.test(s.url||"")&&s.title);if(!valid.length)return;
  const details=document.createElement("details");details.className="research-sources";
  const summary=document.createElement("summary");
  summary.innerHTML='<span class="research-sources-icon" aria-hidden="true">⌕</span><span>Sources</span><span class="research-source-count">'+valid.length+'</span><span class="research-summary-hint">View references and page previews</span>';
  details.append(summary);const list=document.createElement("div");list.className="research-source-list";
  valid.forEach((source,index)=>{
    const item=document.createElement("article");item.className="research-source-card";item.id=article.id+"-research-source-"+Number(source.index||index+1);
    const top=document.createElement("div");top.className="research-source-top";
    if(source.favicon&&/^https:\/\//i.test(source.favicon)){const icon=document.createElement("img");icon.className="research-source-favicon";icon.src=source.favicon;icon.alt="";icon.loading="lazy";icon.onerror=()=>icon.remove();top.append(icon);}
    const domain=document.createElement("span");try{domain.textContent=new URL(source.url).hostname.replace(/^www\./,"");}catch(_){domain.textContent="Web source";}top.append(domain);
    if(source.publishedDate){const date=document.createElement("time");date.textContent=String(source.publishedDate).slice(0,40);top.append(date);}
    const title=document.createElement("a");title.className="research-source-title";title.href=source.url;title.target="_blank";title.rel="noopener noreferrer";title.textContent=source.title;
    const snippet=document.createElement("p");snippet.className="research-source-preview";snippet.textContent=source.snippet||"Open the source to read the full page.";
    const open=document.createElement("a");open.className="research-source-open";open.href=source.url;open.target="_blank";open.rel="noopener noreferrer";open.textContent="Open source ↗";
    item.append(top,title,snippet,open);list.append(item);
  });details.append(list);article.append(details);
}
function extractPlantUml(text){const match=String(text||"").match(/```plantuml\s*\r?\n([\s\S]*?)\r?\n```/i);return match?match[1].trim():"";}
async function renderPlantUmlPreview(card,source,status){
  status.textContent="Rendering diagram preview…";
  try{
    const response=await fetch("/api/uml/render",{method:"POST",credentials:"same-origin",
      headers:{"Content-Type":"application/json","X-CSRF-Token":window.primesupaCsrfToken||"","X-Requested-With":"XMLHttpRequest"},
      body:JSON.stringify({source,format:"png"}),signal:AbortSignal.timeout(35000)});
    const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||"The diagram preview could not be rendered.");
    if(!String(result.imageData||"").startsWith("data:image/png;base64,"))throw new Error("The renderer returned an invalid PNG preview.");
    const raw=atob(result.imageData.split(",")[1]);
    card._diagramPngBlob=new Blob([Uint8Array.from(raw,char=>char.charCodeAt(0))],{type:"image/png"});
    card._diagramSource=source;card._diagramImageData=result.imageData;
    const preview=card.querySelector(".uml-preview-viewport");
    const image=document.createElement("img");image.className="uml-preview-image";image.alt="Rendered UML diagram";
    preview.replaceChildren(image);
    image.onload=()=>{status.hidden=true;card.querySelectorAll(".uml-preview-actions button").forEach(control=>{control.disabled=false;});};
    image.onerror=()=>{status.textContent="The diagram image could not be decoded by this browser.";status.dataset.state="error";};
    image.src=result.imageData;
    card.querySelectorAll(".uml-preview-actions button").forEach(control=>{control.disabled=false;});
  }catch(error){status.textContent=error.message||"Diagram preview unavailable. The PlantUML source is still available above.";status.dataset.state="error";}
}
function addUmlWorkspace(article,text){
  const source=extractPlantUml(text);if(!source)return;
  const card=document.createElement("section");card.className="uml-preview-card";
  const header=document.createElement("div");header.className="uml-preview-header";
  const heading=document.createElement("div");heading.innerHTML='<span class="uml-preview-kicker">UML WORKSPACE</span><h3>Diagram preview</h3>';
  const actions=document.createElement("div");actions.className="uml-preview-actions";
  const button=(label,action,title)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.title=title;b.dataset.diagramAction=action;b.disabled=true;actions.append(b);return b;};
  const zoomOut=button("−","zoom-out","Zoom out"),zoomLabel=document.createElement("span");zoomLabel.className="uml-zoom-value";zoomLabel.textContent="100%";actions.append(zoomLabel);
  const zoomIn=button("+","zoom-in","Zoom in"),fit=button("Fit","fit","Fit diagram to preview");
  const exportSvg=button("SVG","export-svg","Download vector SVG"),exportPng=button("PNG","export-png","Download PNG image");
  const exportSource=button("PUML","export-source","Download PlantUML source");
  const preview=document.createElement("div");preview.className="uml-preview-viewport";preview.tabIndex=0;preview.setAttribute("role","region");preview.setAttribute("aria-label","Scrollable UML diagram preview");
  
  const status=document.createElement("p");status.className="uml-preview-status";status.setAttribute("role","status");status.textContent="Preparing a visual preview…";
  const privacy=document.createElement("p");privacy.className="uml-preview-privacy";privacy.textContent="Diagrams are rendered by an external rendering service. Your diagram text is sent to it.";
  header.append(heading,actions);card.append(header,preview,status,privacy);article.append(card);
  let zoom=1;const setZoom=value=>{const image=preview.querySelector(".uml-preview-image");if(!image)return;zoom=Math.max(.25,Math.min(3,value));image.style.width=(zoom*100)+"%";zoomLabel.textContent=Math.round(zoom*100)+"%";};
  zoomOut.addEventListener("click",()=>setZoom(zoom-.15));zoomIn.addEventListener("click",()=>setZoom(zoom+.15));
  fit.addEventListener("click",()=>{const image=preview.querySelector(".uml-preview-image");if(image)setZoom(Math.min(1,Math.max(1,preview.clientWidth-24)/(image.naturalWidth||1)));});
  const download=(blob,name)=>{const url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download=name;link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);};
  exportSvg.addEventListener("click",async()=>{if(!card._diagramSource)return;try{const response=await fetch("/api/uml/render",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","X-CSRF-Token":window.primesupaCsrfToken||"","X-Requested-With":"XMLHttpRequest"},body:JSON.stringify({source:card._diagramSource,format:"svg"}),signal:AbortSignal.timeout(35000)});const result=await response.json().catch(()=>({}));if(!response.ok||!String(result.imageData||"").startsWith("data:image/svg+xml;base64,"))throw new Error(result.error||"SVG export is unavailable.");const raw=atob(result.imageData.split(",")[1]);download(new Blob([Uint8Array.from(raw,char=>char.charCodeAt(0))],{type:"image/svg+xml"}),"primesupa-diagram.svg");}catch(error){status.textContent=error.message||"SVG export failed.";status.dataset.state="error";}});
  exportPng.addEventListener("click",()=>{if(card._diagramPngBlob)download(card._diagramPngBlob,"primesupa-diagram.png");});
  exportSource.addEventListener("click",()=>download(new Blob([source],{type:"text/plain;charset=utf-8"}),"primesupa-diagram.puml"));
  renderPlantUmlPreview(card,source,status);
}
// While a reply is on its way, the send button becomes a Stop button.
let generationStop = null, generationStopRequested = false;
function stopGeneration() {
  if (!sending || !generationStop || generationStopRequested) return false;
  generationStopRequested = true;
  generationStop.abort();
  return true;
}
function combineSignals(...signals) {
  const live = signals.filter(Boolean);
  if (typeof AbortSignal.any === "function") return AbortSignal.any(live);
  const controller = new AbortController();
  for (const signal of live) { if (signal.aborted) { controller.abort(); break; } signal.addEventListener("abort", () => controller.abort(), { once: true }); }
  return controller.signal;
}
function updateSendButtonState() {
  sendButton.disabled = !sending && (dictationMode === "idle" && !input.value.trim() && !pendingAttachments.length);
}
function setBusy(busy) {
  sending = busy;
  updateSendButtonState();
  sendButton.setAttribute("aria-label", busy ? "Stop generating" : "Send message");
  sendButton.dataset.mode = busy ? "stop" : "send";
  sendButton.title = busy ? "Stop generating (Esc)" : "Send message (Enter)";
  form.setAttribute("aria-busy", String(busy));
}
function isExplicitSaveRequest(text) {
  const request = String(text || "").trim();
  if (!request) return false;
  const directAction = /\b(save|download|export)\b/i.test(request);
  const namedOutput = /\b(as|into|to)\s+(a\s+)?(file|document|download|attachment|pdf|docx|rtf|csv|json|html|xml|xlsx|pptx|txt|markdown)\b/i.test(request);
  const explicitObject = /\b(this|that|it|the answer|the response|the reply|the result)\b/i.test(request);
  const directFileAsk = /\b(give|send|make|create|generate)\b.{0,50}\b(me\s+)?(a\s+)?(downloadable|download|file|document|pdf|docx|txt|markdown|csv|json)\b/i.test(request);
  return (directAction && (namedOutput || explicitObject || /\b(file|document|pdf|docx|txt|markdown|csv|json)\b/i.test(request)))
    || directFileAsk
    || /\b(make|create|generate)\b.{0,45}\b(a|an)\s+\.(txt|md|pdf|docx|csv|json)\b/i.test(request);
}
function isImageCreationRequest(value) {
  const request = String(value || "").trim();
  if (!request || request.length > 12000) return false;
  const action = /\b(create|generate|draw|paint|make|render|design|illustrate|produce)\b|\b(cr[eé]e|g[eé]n[eè]re|dessine|fabrique|r[eé]alise)\b|(?:أنشئ|اصنع|ارسم|ولّد)/i;
  const subject = /\b(image|pic(?:ture)?s?|photo|photograph|illustration|drawing|sketch|painting|artwork|wallpaper|poster|avatar|logo)\b|\b(image|photo|illustration|dessin|croquis|affiche|fond\s+d['’]écran|logo)\b|(?:صورة|تصميم|رسم)/i;
  return action.test(request) && subject.test(request);
}

function createImageGenerationPanel(prompt, onRetry) {
  return window.PrimesupaGenerationLoader.create({ prompt, onRetry });
}

function createImageOrbPanel(prompt,onRetry,pending,options={}){
  const shapeOnly=Boolean(options.shapeOnly);
  const element=document.createElement("div");element.className="image-orb-slot"+(shapeOnly?" image-orb-slot--shape-only":"");
  element.style.aspectRatio=window.PrimesupaOrbShapes.imageAspectRatioForPrompt(prompt);
  let dragPointerId=null,lastDragX=0,lastDragY=0,dragRotationX=0,dragRotationY=0;
  const onDragStart=event=>{
    if(!shapeOnly||!rendererRef||event.button!==0&&event.pointerType==="mouse")return;
    dragPointerId=event.pointerId;lastDragX=event.clientX;lastDragY=event.clientY;
    element.classList.add("is-rotating");
    try{element.setPointerCapture(event.pointerId);}catch(_){}
    event.preventDefault();
  };
  const onDragMove=event=>{
    if(!shapeOnly||dragPointerId!==event.pointerId||!rendererRef)return;
    const bounds=element.getBoundingClientRect();
    if(!bounds.width||!bounds.height)return;
    dragRotationY+=(event.clientX-lastDragX)/bounds.width*Math.PI*2;
    dragRotationX+=(event.clientY-lastDragY)/bounds.height*Math.PI*2;
    lastDragX=event.clientX;lastDragY=event.clientY;
    dragRotationX=Math.max(-1.45,Math.min(1.45,dragRotationX));
    rendererRef.setDragRotation?.(dragRotationX,dragRotationY);
  };
  const onDragEnd=event=>{
    if(dragPointerId!==event.pointerId)return;
    dragPointerId=null;element.classList.remove("is-rotating");
    try{if(element.hasPointerCapture(event.pointerId))element.releasePointerCapture(event.pointerId);}catch(_){}
  };
  if(shapeOnly){
    element.addEventListener("pointerdown",onDragStart);
    element.addEventListener("pointermove",onDragMove);
    element.addEventListener("pointerup",onDragEnd);
    element.addEventListener("pointercancel",onDragEnd);
    element.addEventListener("lostpointercapture",onDragEnd);
  }
  const aborter=new AbortController();
  let morphController=null,rendererRef=null,failed=false,disposed=false,timedOut=false,stage="waiting",lockGuard=0,pulseFrame=0;
  const timeout=window.setTimeout(()=>{timedOut=true;aborter.abort();},90000);
  const arrival=window.PrimesupaOrbShapes.createImageArrivalGate(sketch=>{
    if(!morphController||failed||disposed||stage!=="waiting")return;
    stage="morphing";
    const label=String(sketch.label||"image").slice(0,40);
    updateOrbStatus("Shaping a "+label+"…");
    if(!shapeOnly)lockGuard=window.setTimeout(()=>{
      if(stage==="morphing"&&!failed&&!disposed){
        stage="holding";morphController.hold();updateOrbStatus(shapeOnly?"3D model ready · Drag to rotate":"Creating your image…");lockRipple();
      }
    },2500);
    let safeSketch=sketch;
    if(root.dataset.theme==="light"){
      safeSketch={...sketch,primitives:sketch.primitives.map(primitive=>{
        const color=primitive.color;
        const darkened="#"+[1,3,5].map(offset=>Math.round(parseInt(color.slice(offset,offset+2),16)*.75).toString(16).padStart(2,"0")).join("");
        return{...primitive,color:darkened};
      })};
    }
    morphController.morphToSketch(safeSketch).then(complete=>{
      if(lockGuard)window.clearTimeout(lockGuard);lockGuard=0;
      if(complete&&!failed&&!disposed&&stage==="morphing"){
        stage="holding";morphController.hold();updateOrbStatus(shapeOnly?"3D model ready · Drag to rotate":"Creating your image…");lockRipple();
      }
    });
  });
  // Explicit 3D-orb requests must remain usable when the remote sketch service is unavailable.
  // Prefer remote prompt-specific geometry; fall back to the curated subject library only for shape-only requests.
  const localShapeFallback=shapeOnly?window.PrimesupaOrbFallbackShapes.getFallbackSketch(prompt):null;
  const sketchGate=window.PrimesupaOrbFallbackShapes.createSketchFallbackGate(localShapeFallback,sketch=>arrival.sketchReady(sketch),{
    remoteOnly:!shapeOnly,delayMs:25000
  });
  function lockRipple(){
    if(!rendererRef?.setPulse)return;
    if(pulseFrame)window.cancelAnimationFrame(pulseFrame);
    const started=performance.now();
    const animate=()=>{
      const progress=Math.min(1,(performance.now()-started)/420);
      rendererRef.setPulse(.7*(1-progress));
      if(progress<1)pulseFrame=window.requestAnimationFrame(animate);else pulseFrame=0;
    };
    rendererRef.setPulse(.7);pulseFrame=window.requestAnimationFrame(animate);
  }
  const api={
    element,signal:aborter.signal,
    get timedOut(){return timedOut;},
    attachRenderer(renderer){
      if(disposed||!renderer?.available)return false;
      rendererRef=renderer;morphController=window.PrimesupaOrb.createShapeMorphController(renderer,window.PrimesupaOrbShapes,{seed:37});
      return Boolean(morphController?.available);
    },
    acceptSketch(sketch){return sketchGate.resolve(sketch);},
    setSketchUnavailable(){
      const result=sketchGate.unavailable();
      if(shapeOnly)updateOrbStatus("The 3D shape couldn't be generated. Please try again.");
      return result;
    },
    finishShape(){
      if(!shapeOnly||failed||disposed)return false;
      if(stage==="holding")updateOrbStatus("3D model ready");
      else if(stage==="waiting")updateOrbStatus("Waiting for 3D geometry…");
      return true;
    },
    failShape(message){
      if(!shapeOnly||failed||disposed)return false;
      failed=true;window.clearTimeout(timeout);aborter.abort();sketchGate.dispose();arrival.cleanup();
      if(lockGuard)window.clearTimeout(lockGuard);lockGuard=0;
      updateOrbStatus(message||"Couldn't create this 3D shape. Please try again.");
      return true;
    },
    reveal(image,onComplete){
      if(disposed||failed||!arrival.imageReady(image))return;
      stage="revealing";window.clearTimeout(timeout);if(lockGuard)window.clearTimeout(lockGuard);lockGuard=0;updateOrbStatus("Creating your image…");
      image.className="generation-loader-result";
      image.style.opacity="0";image.style.filter="blur(18px)";image.style.transform="scale(.98)";
      image.style.transition="opacity 800ms ease, filter 800ms ease, transform 800ms ease";
      element.append(image);
      window.requestAnimationFrame(()=>{
        image.style.opacity="1";image.style.filter="blur(0px)";image.style.transform="scale(1)";
      });
      const dissolve=morphController?.reveal?.()||Promise.resolve(true);
      Promise.all([dissolve,new Promise(resolve=>window.setTimeout(resolve,800))]).then(()=>{
        stopThinkingOrb({reason:"finish",keepSpacer:true});
        onComplete?.(image);
      });
    },
    async fail(message){
      if(failed)return null;
      failed=true;window.clearTimeout(timeout);aborter.abort();sketchGate.dispose();arrival.cleanup();
      await morphController?.relax?.();
      stopThinkingOrb({reason:"fail",keepSpacer:true});
      const fallback=createImageGenerationPanel(prompt,onRetry);
      if(element.parentNode)element.replaceWith(fallback.element);else pending?.append(fallback.element);
      fallback.fail(message);
      return fallback;
    },
    async dismiss(){
      if(failed||disposed)return;
      failed=true;window.clearTimeout(timeout);sketchGate.dispose();arrival.cleanup();
      await morphController?.relax?.();
      stopThinkingOrb({reason:"finish"});
    },
    dispose(){
      if(disposed)return;disposed=true;window.clearTimeout(timeout);sketchGate.dispose();if(lockGuard)window.clearTimeout(lockGuard);if(pulseFrame)window.cancelAnimationFrame(pulseFrame);rendererRef?.setPulse?.(0);
      if(shapeOnly){
        element.removeEventListener("pointerdown",onDragStart);element.removeEventListener("pointermove",onDragMove);
        element.removeEventListener("pointerup",onDragEnd);element.removeEventListener("pointercancel",onDragEnd);
        element.removeEventListener("lostpointercapture",onDragEnd);
      }
      if(!aborter.signal.aborted)aborter.abort();
      arrival.cleanup();morphController?.dispose?.();
    }
  };
  return api;
}
async function preloadGeneratedImage(id, altText) {
  if (!/^[a-f0-9-]{36}$/i.test(id || "")) throw new Error("The generated image could not be loaded.");
  const image = new Image(); image.alt = String(altText || "Generated image").slice(0, 600); image.decoding = "async";
  image.src = "/api/images/" + encodeURIComponent(id);
  if (typeof image.decode === "function") await image.decode();
  else await new Promise((resolve, reject) => { image.addEventListener("load", resolve, { once: true }); image.addEventListener("error", () => reject(new Error("The generated image could not be loaded.")), { once: true }); });
  return image;
}
// Earlier turns only need their text. Re-sending old screenshots or files on every message grows the request
// past the server's body limit after a couple of live screenshots.
function compactHistoryForRequest(list) {
  return (Array.isArray(list) ? list : []).map(item => {
    const source = Array.isArray(item?.attachments) ? item.attachments : item?.attachment ? [item.attachment] : null;
    if (!source || !source.length) return item;
    const compact = { ...item, attachments: source.map(a => ({ id: a.id, name: a.name, mimeType: a.mimeType, size: a.size })) };
    delete compact.attachment;
    return compact;
  });
}
async function submit(text, attachmentOverride = null, retryOptions = null) {
  const prompt = text.trim();
  let attachments = Array.isArray(attachmentOverride) ? attachmentOverride
    : attachmentOverride ? [attachmentOverride] : pendingAttachments.slice();
  const messageText = prompt || (attachments.length ? "Please analyze the attached files." : "");
  const saveRequested = isExplicitSaveRequest(messageText);
  if ((!messageText && !attachment) || sending) return;
  const userMessageId = retryOptions?.userMessageId || crypto.randomUUID();
  const userMessage = retryOptions?.userMessage || addMessage("user", messageText, null, false, attachments, false, false, null, [], "", { messageId: userMessageId });
  const requestHistory = compactHistoryForRequest(retryOptions?.history || conversationHistory.slice(-16));
  const requestMode = retryOptions?.mode || activeChatMode;
  const requestChatId = retryOptions && Object.prototype.hasOwnProperty.call(retryOptions,"chatId")
    ? retryOptions.chatId : activeChatId;
  pendingAttachments = [];
  updatePendingAttachment();
  input.value = "";
  clearDraft();
  resizeInput();
  const pending = retryOptions?.pending || document.createElement("article");
  pending.className = "message assistant pending";
  pending.removeAttribute("role");
  pending.removeAttribute("aria-live");
  pending.replaceChildren();
  const hasPdf = attachments.some(item=>item.mimeType==="application/pdf"||item.file instanceof File);
  const retryImageGeneration = window.PrimesupaOrbShapes.createRetryOnce(() => {
    const previous = pending.previousElementSibling;
    if (previous?.classList.contains("user")) previous.remove();
    pending.remove();
    submit(messageText, attachments);
  });
  const orbShapeOnly=window.PrimesupaOrbShapes.isOrbShapeRequest(messageText)&&!hasPdf;
  const imageRequested=isImageCreationRequest(messageText)&&!hasPdf&&!orbShapeOnly;
  let imageOrbPanel=(orbShapeOnly||imageRequested)&&orbMotionAllowed()?createImageOrbPanel(messageText,retryImageGeneration,pending,{shapeOnly:orbShapeOnly}):null;
  let imageGenerationPanel=orbShapeOnly?null:(imageOrbPanel||(imageRequested?createImageGenerationPanel(messageText,retryImageGeneration):null));
  pending.innerHTML = '<div class="message-meta"><img class="assistant-message-mark" src="/brand-mark-sm.svg" alt=""><span>Primesupa</span><span class="thinking-label">Thinking</span></div><div class="thinking"><i></i><i></i><i></i><span>Thinking through your question…</span></div>';
  if (imageGenerationPanel) {
    pending.querySelector(".thinking")?.remove();
    pending.querySelector(".thinking-label").textContent = imageOrbPanel ? "Creating image" : "Image Studio";
    pending.append(imageGenerationPanel.element);
  }
  messages.append(pending);
  // Shape-only panels must be connected before the shared renderer measures their layout.
  if(orbShapeOnly&&imageOrbPanel)pending.append(imageOrbPanel.element);
  const orbStarted=startThinkingOrb(pending,userMessage,imageOrbPanel);
  if(imageOrbPanel&&!orbStarted){
    imageOrbPanel.dispose();imageOrbPanel=null;
    if(!orbShapeOnly){
      imageGenerationPanel=createImageGenerationPanel(messageText,retryImageGeneration);
      pending.querySelector(".image-orb-slot")?.replaceWith(imageGenerationPanel.element);
    }
    startThinkingOrb(pending,userMessage);
  }
  if(imageOrbPanel){
    const sketchPanel=imageOrbPanel;
    window.PrimesupaOrbShapes.requestShapeSketch(messageText,sketchPanel.signal)
      .then(sketch=>{if(sketch)sketchPanel.acceptSketch(sketch);else sketchPanel.setSketchUnavailable();}).catch(()=>sketchPanel.setSketchUnavailable());
  }
  messages.classList.add("is-generating");
  refreshAssistantToolbarStates();
  setBusy(true);
  generationStop = new AbortController(); generationStopRequested = false;
  const failImageGeneration=async message=>{
    if(imageOrbPanel){
      imageGenerationPanel=await imageOrbPanel.fail(message);imageOrbPanel=null;
    }else{
      await failThinkingOrb();imageGenerationPanel?.fail(message);
    }
  };
  try {
    if (activeUser && !activeChatId && hasPdf) {
      const created = await chatApi("/api/chats", "POST", { title: messageText, mode: activeChatMode });
      if (created?.id) {
        activeChatId = created.id; activeChatTitle = created.title || summarizeConversationTitle([{role:"user",content:messageText}]); activeChatTitleSource = created.titleSource || "auto-first-message";
        savedChats = [{id:created.id,title:activeChatTitle,titleSource:activeChatTitleSource,mode:activeChatMode,history:[],updatedAt:Date.now(),serverCreated:true}, ...savedChats].slice(0,13);
      } else throw new Error("Save this chat before attaching a PDF.");
    }
    if (hasPdf) {
      if (!activeUser || !activeChatId) throw new Error("Sign in and start a saved chat before uploading a PDF.");
      const uploaded=[];
      for (const attachment of attachments) {
        if (attachment.file instanceof File) {
          const response=await fetch("/api/files/upload?chatId="+encodeURIComponent(activeChatId),{
            method:"POST",credentials:"same-origin",
            headers:{"Content-Type":"application/pdf","X-File-Name":encodeURIComponent(attachment.file.name||"document.pdf"),
              "X-CSRF-Token":window.primesupaCsrfToken||"","X-Requested-With":"XMLHttpRequest"},
            body:attachment.file,signal:AbortSignal.timeout(30000)});
          const result=await response.json().catch(()=>({}));
          if(!response.ok)throw new Error(result.error||"PDF upload failed.");
          uploaded.push(result);
        } else uploaded.push(attachment);
      }
      attachments=uploaded;
    }
    const response = await fetch("/api/chat", {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": window.primesupaCsrfToken || "", "X-Requested-With": "XMLHttpRequest" },
      body: JSON.stringify({ message: messageText, userMessageId, mode: requestMode, history: requestHistory, attachments, ...(requestChatId ? { chatId: requestChatId } : {}) }),
      signal: combineSignals(imageOrbPanel?.signal || imageGenerationPanel?.signal || AbortSignal.timeout(125000), generationStop.signal)
    });
    const data = await response.json().catch(() => ({}));
    if(data.chatId&&activeUser){
      activeChatId=data.chatId;
      activeChatTitle=activeChatTitle==="New chat"?summarizeConversationTitle([{role:"user",content:messageText}]):activeChatTitle;
      activeChatTitleSource=activeChatTitleSource||"auto-first-message";
      const known=savedChats.find(chat=>chat.id===data.chatId);
      if(known){known.serverCreated=true;}
      else savedChats=[{id:data.chatId,title:activeChatTitle,titleSource:activeChatTitleSource,mode:requestMode,history:[],updatedAt:Date.now(),serverCreated:true},...savedChats].slice(0,13);
      document.title=activeChatTitle+" · Primesupa";
    }
    if (!response.ok) throw new Error(data.error || "The request could not be completed.");
    retryOptions?.failureState?.retryFinished();
    if(data.user&&activeUser){activeUser=data.user;const accountName=document.querySelector(".auth-account-name");if(accountName){accountName.textContent=activeUser.displayName||activeUser.email;accountName.title=activeUser.email;}}
    if(data.chatId&&activeUser){
      activeChatId=data.chatId;
      activeChatTitle=data.title||activeChatTitle||"New chat";
      activeChatTitleSource=data.titleSource||"auto-first-message";
      const known=savedChats.find(chat=>chat.id===data.chatId);
      if(known){known.title=activeChatTitle;known.titleSource=activeChatTitleSource;known.serverCreated=true;}
      else savedChats=[{id:data.chatId,title:activeChatTitle,titleSource:activeChatTitleSource,mode:activeChatMode,history:[],updatedAt:Date.now(),serverCreated:true},...savedChats].slice(0,13);
      document.title=activeChatTitle+" · Primesupa";
    }
    if(data.imageToolCalled&&!orbShapeOnly){
      pending.querySelector(".thinking")?.remove();
      pending.querySelector(".thinking-label").textContent="Image Studio";
      if (!imageGenerationPanel) {
        imageGenerationPanel = createImageGenerationPanel(messageText, retryImageGeneration);
        pending.append(imageGenerationPanel.element);
      }
    }else if(data.pdfToolCalled){
      pending.querySelector(".thinking")?.remove();
      pending.querySelector(".thinking-label").textContent="Creating PDF";
      pending.insertAdjacentHTML("beforeend",'<div class="pdf-creating-skeleton" role="status" aria-live="polite"><div class="pdf-creating-skeleton-art"></div><span>Creating your PDF…</span></div>');
    }
    if(imageOrbPanel&&!data.imageToolCalled&&!orbShapeOnly){
      await imageOrbPanel.dismiss();imageOrbPanel=null;imageGenerationPanel=null;
    }
    if (data.imageError && imageGenerationPanel) {
      await failImageGeneration("We couldn't create that image just now. Please try again.");
      return;
    }
    const validImageIds = orbShapeOnly ? [] : (Array.isArray(data.imageIds) ? data.imageIds.filter(id => /^[a-f0-9-]{36}$/i.test(id || "")) : []);
    let preloadedImage = null;
    if (imageGenerationPanel && data.imageToolCalled) {
      if (!validImageIds.length) {
        await failImageGeneration("Primesupa couldn't return the finished image. Please try again.");
        return;
      }
      preloadedImage = await preloadGeneratedImage(validImageIds[0], messageText);
      if (imageGenerationPanel.signal.aborted) { stopThinkingOrb({reason:"cancel"}); pending.remove(); return; }
    }
    const reply = normalizeAssistantText(orbShapeOnly
      ? "Your interactive 3D particle model is ready. Drag it to rotate."
      : (data.imageError ? "Image creation failed: " + data.imageError : (data.pdf?.message || data.reply || "The assistant returned an empty response.")));
    if (data.pdf) pending.querySelector(".pdf-creating-skeleton")?.remove();
    const assistantMessageId = crypto.randomUUID();
    let assistantMessage;
    if(orbShapeOnly&&imageOrbPanel){
      imageOrbPanel.finishShape();
      pending.classList.remove("pending");
      pending.dataset.messageId=assistantMessageId;
      const label=pending.querySelector(".thinking-label");if(label)label.textContent="3D model";
      const time=document.createElement("time");time.textContent=new Intl.DateTimeFormat(undefined,{hour:"2-digit",minute:"2-digit"}).format(new Date());pending.querySelector(".message-meta")?.append(time);
      const body=document.createElement("div");body.className="message-body";appendTextWithCode(body,reply);pending.append(body);
      assistantMessage=pending;
      imageOrbPanel=null;imageGenerationPanel=null;
    }else{
      assistantMessage = addMessage("assistant", reply, data.savedFile, saveRequested, null, Boolean(data.memoryUpdated), true, data.researchSources || null, data.imageIds || [], messageText,
        { messageId: assistantMessageId, suppressToolbar: Boolean(data.imageError), pdf: data.pdf || null, imageToolCalled: Boolean(data.imageToolCalled),
          generationPanel: imageGenerationPanel, preloadedImages: preloadedImage ? [preloadedImage] : [] });
      const assistantMark=assistantMessage.querySelector(".assistant-message-mark");
      if(!(imageOrbPanel&&data.imageToolCalled))finishThinkingOrb(assistantMessage,assistantMark);
      pending.remove();
    }
    if (!orbShapeOnly && !activeOrbUsedForTurn && !imageGenerationPanel && !data.imageToolCalled && !data.pdfToolCalled) {
      const arrival=window.PrimesupaSpace?.arriveAt(assistantMark);
      arrival?.catch(()=>{});
    }
    if (data.imageError && !orbShapeOnly) {
      const retry = document.createElement("button"); retry.type = "button"; retry.className = "message-retry"; retry.textContent = "↻ Retry image";
      retry.addEventListener("click", () => { retry.disabled = true; const previous = assistantMessage.previousElementSibling; if (previous?.classList.contains("user")) previous.remove(); assistantMessage.remove(); submit(messageText, attachments); });
      assistantMessage.append(retry);
    }
    conversationHistory.push({ role: "user", content: messageText, messageId: userMessageId, timestamp: Date.now(), mode: activeChatMode, ...(attachments.length ? { attachments } : {}) },
      { role: "assistant", content: reply, messageId: assistantMessageId, timestamp: Date.now(), mode: activeChatMode, model: "Primesupa",
        ...(Array.isArray(data.researchSources) && data.researchSources.length ? { sources: data.researchSources } : {}),
        ...(!orbShapeOnly && Array.isArray(data.imageIds) && data.imageIds.length ? { imageIds: data.imageIds } : {}),
        ...(data.pdf ? { pdf: data.pdf } : {}) });
    if (conversationHistory.length > 16) conversationHistory = conversationHistory.slice(-16);
    persistCurrentChat();
    if(activeChatId&&activeChatTitleSource!=="user"&&activeChatTitleSource!=="ai") pollChatTitle(activeChatId);
  } catch (error) {
    if (generationStopRequested && !window.primesupaSessionExpired) {
      // The person pressed Stop: nothing is kept, and their message goes back into the box so it can be changed or sent again.
      try { stopThinkingOrb({ reason: "cancel" }); } catch { /* the orb may not be running */ }
      try { imageOrbPanel?.dispose(); } catch { /* already gone */ }
      imageGenerationPanel?.element?.remove();
      pending.remove();
      userMessage.remove();
      pendingAttachments = attachments;
      updatePendingAttachment();
      input.value = messageText; resizeInput(); persistDraft(messageText);
      if (!messages.querySelector(".message")) showWelcome();
      PrimesupaToast.show("Stopped. Your message is back in the box.", { type: "info" });
      return;
    }
    if (imageGenerationPanel && !window.primesupaSessionExpired) {
      if(imageOrbPanel?.signal.aborted&&!imageOrbPanel.timedOut){pending.remove();return;}
      await failImageGeneration(error?.name === "TimeoutError" || error?.name === "AbortError"
        ? "The image request took too long. Please try again."
        : "We couldn't finish creating that image. Please try again.");
      return;
    }
    persistDraft(messageText);
    if (window.primesupaSessionExpired) {
      retryOptions?.failureState?.retryFinished();
      await failThinkingOrb();
      pending.remove();
      pendingAttachments = attachments;
      updatePendingAttachment();
      return;
    }
    const failureState = retryOptions?.failureState || window.PrimesupaChatFailureState.create({
      message:messageText,userMessageId,mode:requestMode,history:requestHistory,
      attachments,chatId:activeChatId
    });
    failureState.retryFinished();
    const renderErrorCard = () => {
      pending.className = "message assistant message-error-card";
      pending.setAttribute("role","status");
      pending.setAttribute("aria-live","polite");
      pending.replaceChildren();
      const meta=document.createElement("div");meta.className="message-meta";
      const mark=document.createElement("img");mark.className="assistant-message-mark";mark.src="/brand-mark-sm.svg";mark.alt="";
      const author=document.createElement("span");author.textContent="Primesupa";meta.append(mark,author);
      const copy=document.createElement("p");copy.className="message-copy";copy.textContent="Primesupa couldn't answer this time.";
      const actions=document.createElement("div");actions.className="message-error-actions";
      const retry=document.createElement("button");retry.type="button";retry.className="message-retry";retry.textContent="Try again";
      const retryTurn=()=>{
        if(sending)return;
        const payload=failureState.beginRetry();
        if(!payload)return;
        window.primesupaRetryLastFailedChat=null;
        submit(payload.message,payload.attachments,{...payload,userMessage,pending,failureState});
      };
      retry.addEventListener("click",retryTurn);
      const dismiss=document.createElement("button");dismiss.type="button";dismiss.className="message-error-dismiss";dismiss.textContent="Dismiss";
      dismiss.addEventListener("click",()=>pending.remove());
      actions.append(retry,dismiss);
      pending.append(meta,copy,actions);
      window.primesupaRetryLastFailedChat=retryTurn;
    };
    await window.PrimesupaChatFailureState.failThenRender(failThinkingOrb,renderErrorCard);
  } finally {
    messages.classList.remove("is-generating");
    refreshAssistantToolbarStates();
    setBusy(false);
    input.focus();
    talkAfterReply();
  }
}
function persistDraft(value = input.value) {
  if (!draftStorageKey) return;
  try {
    const draft = typeof value === "string" ? value : input.value;
    if (draft.trim()) {
      sessionStorage.setItem(draftStorageKey, draft.slice(0, 12000));
      draftStatus.textContent = "Draft saved in this tab · not sent yet";
      draftStatus.hidden = false;
    } else {
      sessionStorage.removeItem(draftStorageKey);
      draftStatus.hidden = true;
    }
  } catch (_) { draftStatus.hidden = true; }
}
function restoreDraft() {
  if (!draftStorageKey) return;
  try {
    const draft = sessionStorage.getItem(draftStorageKey) || "";
    if (!draft) return;
    input.value = draft.slice(0, 12000);
    resizeInput();
    updateSendButtonState();
    draftStatus.textContent = "Recovered an unsent draft from this tab";
    draftStatus.hidden = false;
  } catch (_) { draftStatus.hidden = true; }
}
function clearDraft() {
  if (draftStorageKey) {
    try { sessionStorage.removeItem(draftStorageKey); } catch (_) {}
  }
  draftStatus.hidden = true;
}
let lastComposerReserve = null;
function syncComposerReserve() {
  if (!window.matchMedia("(max-width:680px)").matches) {
    root.style.removeProperty("--composer-reserve");
    lastComposerReserve = null;
    return;
  }
  const height = Math.ceil(composerArea.getBoundingClientRect().height + 24);
  if (height !== lastComposerReserve) {
    const keepLatestVisible = isNearMessageBottom(80);
    lastComposerReserve = height;
    root.style.setProperty("--composer-reserve", height + "px");
    if (keepLatestVisible) scrollMessagesToBottom("instant");
  } else {
    root.style.setProperty("--composer-reserve", height + "px");
  }
}
if (typeof ResizeObserver === "function") {
  const composerObserver = new ResizeObserver(syncComposerReserve);
  composerObserver.observe(composerArea);
}
window.addEventListener("resize", syncComposerReserve);
function resizeInput() {
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 192) + "px";
  syncComposerReserve();
}

/* Inline MediaRecorder dictation with automatic multilingual transcription. */
const dictationButton=document.querySelector("#dictationButton"),dictationInline=document.querySelector("#dictationInline"),dictationTimer=document.querySelector("#dictationTimer"),dictationError=document.querySelector("#dictationError"),dictationConfirm=document.querySelector("#dictationConfirm"),dictationCancel=document.querySelector("#dictationCancel"),dictationRetry=document.querySelector("#dictationRetry"),dictationWaveform=document.querySelector("#dictationWaveform"),dictationLivePreview=document.querySelector("#dictationLivePreview"),dictationLiveNote=document.querySelector("#dictationLiveNote");
let dictationMode="idle",dictationStream=null,mediaRecorder=null,audioChunks=[],recordedAudio=null,dictationStartedAt=0,dictationElapsed=0,dictationClock=null,dictationAnimation=0,dictationAnalyser=null,dictationAudioContext=null,dictationBase="",dictationStart=0,dictationEnd=0,dictationAbort=null,dictationPendingSend=false,dictationStopIntent="insert",dictationLiveState=window.PrimesupaDictationLive?.createSchedulerState?.()||null,dictationLiveTimer=null,dictationLiveAbort=null,dictationLiveTypingTimer=null,dictationLiveTypingToken=0;
const defaultComposerPlaceholder="Message Primesupa";
try{localStorage.removeItem("primesupa-dictation-language");}catch(_){}
function showDictation(mode,message=""){
 dictationMode=mode;const hasAudio=Boolean(recordedAudio),inlineActive=mode==="recording"||mode==="transcribing"||(mode==="error"&&hasAudio);
 form.classList.toggle("is-dictating",inlineActive);form.classList.toggle("is-transcribing",mode==="transcribing");dictationInline.hidden=!inlineActive;dictationButton.hidden=inlineActive;
 dictationButton.setAttribute("aria-label",mode==="idle"?"Start voice input":"Voice input unavailable");
 dictationConfirm.hidden=mode!=="recording";dictationCancel.hidden=!(mode==="recording"||(mode==="error"&&hasAudio));dictationRetry.hidden=!(mode==="error"&&hasAudio);
 dictationError.hidden=!message;dictationError.textContent=message;input.placeholder=mode==="recording"?"Listening…":mode==="transcribing"?"Transcribing…":defaultComposerPlaceholder;updateSendButtonState();
}
function dictationSetTimer(ms){dictationElapsed=ms;const sec=Math.floor(ms/1000);dictationTimer.textContent=String(Math.floor(sec/60)).padStart(2,"0")+":"+String(sec%60).padStart(2,"0");}
function clearDictationLiveTyping(){dictationLiveTypingToken++;if(dictationLiveTypingTimer){clearTimeout(dictationLiveTypingTimer);dictationLiveTypingTimer=null;}}
function scrollDictationLivePreview(){if(!dictationLivePreview)return;const rtl=window.getComputedStyle(dictationLivePreview).direction==="rtl";dictationLivePreview.scrollLeft=rtl?-dictationLivePreview.scrollWidth:dictationLivePreview.scrollWidth;}
function updateDictationLivePreview(nextText){
 const api=window.PrimesupaDictationLive;if(!api||!dictationLivePreview)return;
 const plan=api.planTranscriptUpdate(dictationLivePreview.textContent||"",String(nextText||""));
 if(plan.mode==="same")return;
 clearDictationLiveTyping();const token=dictationLiveTypingToken;
 if(plan.mode==="replace"){
  dictationLivePreview.style.transition="opacity 120ms ease";dictationLivePreview.style.opacity="0";
  dictationLiveTypingTimer=setTimeout(()=>{if(token!==dictationLiveTypingToken)return;dictationLivePreview.textContent=plan.text;scrollDictationLivePreview();dictationLivePreview.style.opacity="1";dictationLiveTypingTimer=null;},120);
  return;
 }
 let index=0;
 const typeBurst=()=>{if(token!==dictationLiveTypingToken)return;if(index>=plan.chunks.length){dictationLiveTypingTimer=null;return;}dictationLivePreview.append(document.createTextNode(plan.chunks[index++]));scrollDictationLivePreview();dictationLiveTypingTimer=setTimeout(typeBurst,25);};
 typeBurst();
}
function stopDictationLive(reason="cancel"){
 if(dictationLiveTimer){clearTimeout(dictationLiveTimer);dictationLiveTimer=null;}
 if(dictationLiveAbort){dictationLiveAbort.abort();dictationLiveAbort=null;}
 const api=window.PrimesupaDictationLive;
 if(api&&dictationLiveState)dictationLiveState=api.transition(dictationLiveState,{type:reason==="confirm"?"confirm":"cancel"}).state;
 clearDictationLiveTyping();
 if(dictationLivePreview){dictationLivePreview.textContent="";dictationLivePreview.style.opacity="";dictationLivePreview.style.transition="";}
 if(dictationLiveNote){dictationLiveNote.hidden=true;dictationLiveNote.textContent="Live preview paused";}
}
function scheduleDictationLiveTick(delay=3000){
 if(!dictationLiveState||dictationLiveState.status!=="running"||dictationLiveTimer)return;
 dictationLiveTimer=setTimeout(()=>{dictationLiveTimer=null;runDictationLiveTick();},Math.max(0,delay));
}
async function runDictationLiveTick(){
 const api=window.PrimesupaDictationLive;if(!api||dictationMode!=="recording"||!dictationLiveState)return;
 const step=api.transition(dictationLiveState,{type:"tick",now:Date.now(),chunkCount:audioChunks.length});
 dictationLiveState=step.state;
 if(step.effect==="abort"){
  dictationLiveAbort?.abort();dictationLiveAbort=null;
  if(step.state.reason==="duration"&&dictationLiveNote){dictationLiveNote.hidden=false;dictationLiveNote.textContent="Live preview paused";}
  return;
 }
 if(step.effect==="schedule"){scheduleDictationLiveTick(step.state.nextDelayMs);return;}
 if(step.effect!=="transcribe")return;
 const blob=new Blob(audioChunks.slice(),{type:mediaRecorder?.mimeType||"audio/webm"});
 if(!blob.size){
  const failed=api.transition(dictationLiveState,{type:"failure"});dictationLiveState=failed.state;
  if(failed.state.status==="paused"){if(dictationLiveNote)dictationLiveNote.hidden=false;}
  else scheduleDictationLiveTick(failed.state.nextDelayMs);
  return;
 }
 const controller=new AbortController();dictationLiveAbort=controller;
 scheduleDictationLiveTick(3000);
 try{
  const mimeType=(blob.type||"audio/webm").split(";")[0],csrf=(document.cookie.split("; ").find(part=>part.startsWith("primesupa_csrf="))||"").split("=").slice(1).join("=");
  const response=await fetch("/api/transcribe?live=1",{method:"POST",credentials:"same-origin",headers:{"Content-Type":mimeType,"X-CSRF-Token":csrf,"X-Audio-Duration-Ms":String(Math.max(1,Date.now()-dictationStartedAt))},body:blob,signal:controller.signal});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||"Live transcription unavailable");
  if(controller.signal.aborted||dictationMode!=="recording")return;
  const transcript=String(data.text||"").trim();if(transcript)updateDictationLivePreview(transcript);
  dictationLiveState=api.transition(dictationLiveState,{type:"success"}).state;
 }catch(error){
  if(error?.name==="AbortError"||dictationMode!=="recording")return;
  const failed=api.transition(dictationLiveState,{type:"failure"});dictationLiveState=failed.state;
  if(dictationLiveTimer){clearTimeout(dictationLiveTimer);dictationLiveTimer=null;}
  if(failed.state.status==="paused"){if(dictationLiveNote){dictationLiveNote.hidden=false;dictationLiveNote.textContent="Live preview paused";}}
  else scheduleDictationLiveTick(failed.state.nextDelayMs);
 }finally{if(dictationLiveAbort===controller)dictationLiveAbort=null;}
}
function startDictationLive(){
 const api=window.PrimesupaDictationLive;if(!api)return;
 dictationLiveState=api.transition(api.createSchedulerState(),{type:"start",now:dictationStartedAt}).state;
 if(dictationLiveNote)dictationLiveNote.hidden=true;
 if(dictationLivePreview)dictationLivePreview.textContent="";
 scheduleDictationLiveTick(3000);
}
function dictationStartClock(){dictationStartedAt=Date.now();dictationSetTimer(0);clearInterval(dictationClock);dictationClock=setInterval(()=>{const ms=Date.now()-dictationStartedAt;dictationSetTimer(ms);if(ms>=90000&&dictationMode==="recording")stopDictationRecording("insert");},150);}
function stopDictationClock(){if(dictationStartedAt&&dictationMode==="recording")dictationSetTimer(Math.min(90000,Date.now()-dictationStartedAt));clearInterval(dictationClock);dictationClock=null;}
function dictationInsert(text){const value=String(text||"").trim();if(!value)return;const current=input.value,start=Math.min(dictationStart,current.length),end=Math.min(dictationEnd,current.length),prefix=current.slice(0,start),suffix=current.slice(end),inserted=(prefix&&!/\\s$/.test(prefix)?" ":"")+value;input.value=prefix+inserted+suffix;const caret=(prefix+inserted).length;input.setSelectionRange(caret,caret);resizeInput();updateSendButtonState();persistDraft();input.focus();}
function releaseDictationStream(){const api=window.PrimesupaDictationLive;if(api)api.cleanupResources({stream:dictationStream,audioContext:dictationAudioContext,animationFrame:dictationAnimation,cancelAnimationFrameFn:window.cancelAnimationFrame.bind(window)});else{dictationStream?.getTracks().forEach(track=>track.stop());if(dictationAnimation)cancelAnimationFrame(dictationAnimation);dictationAudioContext?.close().catch(()=>{});}dictationStream=null;dictationAnimation=0;dictationAnalyser=null;dictationAudioContext=null;}
function resetDictation(restore=false){stopDictationLive("cancel");stopDictationClock();if(mediaRecorder&&mediaRecorder.state!=="inactive"){dictationMode="idle";try{mediaRecorder.stop();}catch(_){}}mediaRecorder=null;audioChunks=[];recordedAudio=null;dictationStopIntent="insert";dictationPendingSend=false;releaseDictationStream();if(dictationAbort){dictationAbort.abort();dictationAbort=null;}if(restore){input.value=dictationBase;resizeInput();updateSendButtonState();persistDraft();}showDictation("idle");dictationSetTimer(0);}
/* Hands-free talk mode for the desktop app: listen, send when you pause, read the reply aloud, listen again. */
let talkMode=false,talkHeard=false,talkLastLoud=0,talkTimer=0;
function talkTick(data){
  if(dictationMode!=="recording")return;
  let sum=0;for(let i=0;i<data.length;i++)sum+=data[i];
  const level=sum/(data.length*255),now=Date.now();
  if(level>0.1){talkHeard=true;talkLastLoud=now;}
  if(talkHeard&&now-talkLastLoud>1400&&now-dictationStartedAt>900){talkHeard=false;stopDictationRecording("send");}
  else if(!talkHeard&&now-dictationStartedAt>20000){resetDictation(false);scheduleTalkListen(400);}
}
function scheduleTalkListen(delay){
  clearTimeout(talkTimer);
  talkTimer=setTimeout(()=>{
    if(!talkMode)return;
    if(dictationMode==="error"&&!recordedAudio)showDictation("idle");
    if(dictationMode!=="idle"||sending)return;
    talkHeard=false;startDictation();
  },delay);
}
function talkAfterReply(){
  if(!talkMode)return;
  const article=[...messages.querySelectorAll(".message.assistant")].pop();
  const again=()=>scheduleTalkListen(500);
  if(!article||article.querySelector(".message-error-card")){scheduleTalkListen(1500);return;}
  const button=article.querySelector('.message-toolbar [aria-label="Read aloud"]')||document.createElement("button");
  readAssistantMessage(article,button,again);
}
function setTalkMode(on){
  talkMode=Boolean(on);clearTimeout(talkTimer);talkHeard=false;
  if(talkMode){stopAssistantSpeech();scheduleTalkListen(0);}
  else{stopAssistantSpeech();if(dictationMode==="recording")resetDictation(false);}
  window.dispatchEvent(new CustomEvent("primesupa-talk-change",{detail:{on:talkMode}}));
}
window.primesupaVoice={setTalk:setTalkMode,isTalk:()=>talkMode};
function dictationPermissionMessage(error){if(error?.name==="NotAllowedError"||error?.name==="SecurityError")return window.primesupaDesktop?"Microphone access is blocked. On Windows open Settings → Privacy & security → Microphone and turn on \"Let desktop apps access your microphone\". On Mac open System Settings → Privacy & Security → Microphone and allow Primesupa. Then try again.":"Microphone access is blocked. Allow the microphone for this site in your browser’s site settings, then try again.";if(error?.name==="NotFoundError"||error?.name==="DevicesNotFoundError")return "No microphone was found. Connect a microphone and try again.";if(error?.name==="NotReadableError")return "Your microphone is busy or unavailable. Close other apps using it and retry.";return "Microphone access could not start. Check your browser permissions and try again.";}
async function startDictation(){
 if(dictationMode!=="idle")return;const getUserMedia=navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices);
 if(!getUserMedia||typeof MediaRecorder==="undefined"){showDictation("error","Audio recording is unavailable. Use a secure HTTPS connection and a supported browser.");return;}
 dictationBase=input.value;dictationStart=input.selectionStart??input.value.length;dictationEnd=input.selectionEnd??input.value.length;
 try{dictationStream=await getUserMedia({audio:true,video:false});const candidates=["audio/webm;codecs=opus","audio/ogg;codecs=opus","audio/mp4"],mimeType=candidates.find(type=>!MediaRecorder.isTypeSupported||MediaRecorder.isTypeSupported(type))||"";mediaRecorder=mimeType?new MediaRecorder(dictationStream,{mimeType}):new MediaRecorder(dictationStream);audioChunks=[];recordedAudio=null;
  mediaRecorder.addEventListener("dataavailable",event=>{if(event.data?.size)audioChunks.push(event.data);});
  mediaRecorder.addEventListener("stop",()=>{if(dictationMode==="idle"){audioChunks=[];recordedAudio=null;releaseDictationStream();return;}const intent=dictationStopIntent;dictationStopIntent="insert";recordedAudio=new Blob(audioChunks,{type:mediaRecorder?.mimeType||mimeType||"audio/webm"});audioChunks=[];releaseDictationStream();stopDictationClock();if(!recordedAudio.size){showDictation("error","No audio was captured. Please try recording again.");return;}if(recordedAudio.size>2*1024*1024){showDictation("error","This recording is over 2 MB. Record a shorter message.");dictationRetry.hidden=true;return;}transcribeDictation(intent==="send");});
  mediaRecorder.start(1000);showDictation("recording");dictationStartClock();if(!talkMode)startDictationLive();
  try{dictationAudioContext=new AudioContext();const source=dictationAudioContext.createMediaStreamSource(dictationStream);dictationAnalyser=dictationAudioContext.createAnalyser();dictationAnalyser.fftSize=64;source.connect(dictationAnalyser);const data=new Uint8Array(dictationAnalyser.frequencyBinCount),bars=[...dictationWaveform.querySelectorAll("i")];const draw=()=>{if(!dictationAnalyser)return;dictationAnalyser.getByteFrequencyData(data);if(talkMode)talkTick(data);bars.forEach((bar,index)=>{const v=data[Math.floor(index*data.length/bars.length)]/255;bar.style.height=(2+v*9)+"px";bar.style.opacity=String(.35+v*.65);});dictationAnimation=requestAnimationFrame(draw);};draw();}catch(_){}
 }catch(error){releaseDictationStream();recordedAudio=null;showDictation("error",dictationPermissionMessage(error));}
}
function stopDictationRecording(intent="insert"){if(dictationMode!=="recording")return;dictationStopIntent=intent;stopDictationLive("confirm");stopDictationClock();showDictation("transcribing");if(mediaRecorder&&mediaRecorder.state!=="inactive"){try{mediaRecorder.stop();}catch(_){showDictation("error","The recording could not be stopped. Your audio is still available to retry.");}}}
async function transcribeDictation(sendImmediately=dictationPendingSend){
 if(!recordedAudio)return;dictationPendingSend=Boolean(sendImmediately);showDictation("transcribing");dictationAbort=new AbortController();
 try{const mimeType=(recordedAudio.type||"audio/webm").split(";")[0],csrf=(document.cookie.split("; ").find(part=>part.startsWith("primesupa_csrf="))||"").split("=").slice(1).join("=");const response=await fetch("/api/transcribe",{method:"POST",credentials:"same-origin",headers:{"Content-Type":mimeType,"X-CSRF-Token":csrf,"X-Audio-Duration-Ms":String(Math.max(1,dictationElapsed))},body:recordedAudio,signal:dictationAbort.signal});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||"Transcription failed. Please retry.");const transcript=String(data.text||"").trim();if(!transcript)throw new Error("No speech was detected. Record again or try a longer message.");const sendNow=dictationPendingSend;dictationAbort=null;recordedAudio=null;dictationPendingSend=false;
  if(sendNow){const existing=input.value.trimEnd(),message=[existing,transcript].filter(Boolean).join(existing?" ":"");showDictation("idle");dictationSetTimer(0);input.value=message;resizeInput();updateSendButtonState();form.requestSubmit();}else{dictationInsert(transcript);showDictation("idle");dictationSetTimer(0);}
 }catch(error){if(error.name==="AbortError")return;dictationAbort=null;showDictation("error",error.message||"Transcription failed. Your recording is still available to retry.");}
}
dictationButton.addEventListener("click",()=>{if(dictationMode==="error"&&!recordedAudio)showDictation("idle");startDictation();});dictationConfirm.addEventListener("click",()=>stopDictationRecording("insert"));dictationCancel.addEventListener("click",()=>resetDictation(true));dictationRetry.addEventListener("click",()=>transcribeDictation(dictationPendingSend));
document.addEventListener("keydown",event=>{if(event.ctrlKey&&event.shiftKey&&event.code==="Space"){event.preventDefault();if(dictationMode==="idle")startDictation();else if(dictationMode==="recording")stopDictationRecording("insert");}});
window.addEventListener("pagehide",()=>{resetDictation(false);stopAssistantSpeech();});

form.addEventListener("submit", event => {
  event.preventDefault();
  if (sending) { stopGeneration(); return; }
  if(dictationMode==="recording"){stopDictationRecording("send");return;}
  if(dictationMode==="transcribing"){dictationPendingSend=true;return;}
  if(dictationMode==="error"&&recordedAudio){transcribeDictation(true);return;}
  submit(input.value);
});
input.addEventListener("input", () => { resizeInput(); updateSendButtonState(); persistDraft(); });
updateSendButtonState();
// Esc stops a reply from anywhere, unless a dialog or menu is open (Esc closes those first).
document.addEventListener("keydown", event => {
  if (event.key !== "Escape" || !sending || event.defaultPrevented) return;
  if (document.querySelector(".command-palette:not([hidden]), .account-panel:not([hidden]), .message-more-menu, .mode-picker:not([hidden]), dialog[open]")) return;
  stopGeneration();
});
input.addEventListener("keydown", event => {
  if (event.key === "Escape" && sending) { event.preventDefault(); stopGeneration(); return; }
  if (event.key === "Enter" && !event.shiftKey && (dictationMode!=="idle" || window.matchMedia("(min-width:681px)").matches)) {
    event.preventDefault(); form.requestSubmit();
  }
});
const mobileCloseButton=document.querySelector("#sidebarClose");
document.querySelector(".mobile-drawer-backdrop")?.addEventListener("click",()=>setSidebarState(false,false));
mobileCloseButton?.addEventListener("click",()=>setSidebarState(false,false));
document.addEventListener("keydown",event=>{if(event.key==="Escape"&&appShell?.classList.contains("mobile-sidebar-open"))setSidebarState(false,false);});
let lastMobileKeyboardOffset = 0;
function syncMobileViewport(){
  const vv=window.visualViewport;
  const mobile=window.matchMedia("(max-width:680px)").matches;
  const keyboard=mobile&&vv?Math.max(0,window.innerHeight-vv.height-vv.offsetTop):0;
  const nextOffset=Math.round(keyboard);
  const changed=Math.abs(nextOffset-lastMobileKeyboardOffset)>1;
  const keepLatestVisible=changed&&isNearMessageBottom(80);
  lastMobileKeyboardOffset=nextOffset;
  document.documentElement.style.setProperty("--mobile-keyboard-offset",nextOffset+"px");
  syncComposerReserve();
  if(keepLatestVisible)scrollMessagesToBottom("instant");
}
window.visualViewport?.addEventListener("resize",syncMobileViewport);
window.visualViewport?.addEventListener("scroll",syncMobileViewport);
window.addEventListener("resize",syncMobileViewport);
syncMobileViewport();

function afterMobileKeyboard(target, callback){
  if(!window.matchMedia("(max-width:680px)").matches){callback();return;}
  let finished=false;
  let fallback=0;
  const finish=()=>{
    if(finished)return;
    finished=true;
    window.clearTimeout(fallback);
    window.visualViewport?.removeEventListener("resize",finish);
    if(document.activeElement===target)callback();
  };
  window.visualViewport?.addEventListener("resize",finish,{once:true});
  fallback=window.setTimeout(finish,400);
}
input.addEventListener("focus",()=>{
  if(!window.matchMedia("(max-width:680px)").matches)return;
  const keepLatestVisible=isNearMessageBottom(80);
  afterMobileKeyboard(input,()=>{
    if(keepLatestVisible)scrollMessagesToBottom("instant");
  });
});
document.addEventListener("focusin",event=>{
  const target=event.target;
  if(!window.matchMedia("(max-width:680px)").matches||target===input)return;
  if(!(target instanceof HTMLElement)||!target.matches('input:not([type="hidden"]),textarea,select,[contenteditable="true"]'))return;
  afterMobileKeyboard(target,()=>target.scrollIntoView({block:"center",behavior:"auto"}));
});
document.querySelectorAll("[data-prompt]").forEach(button => {
  button.addEventListener("click", () => submit(button.dataset.prompt));
});
const historyHost = document.querySelector("#chatHistory");
const CHAT_STORE_KEY = "primesupa-chat-history-v1";
const DRAFT_STORE_KEY = "primesupa-chat-draft-v1";
function clearLocalAccountData(userId) {
  if (!userId) return;
  try { localStorage.removeItem(CHAT_STORE_KEY + ":" + userId); } catch (_) {}
  try { sessionStorage.removeItem(DRAFT_STORE_KEY + ":" + userId); } catch (_) {}
}
let draftStorageKey = null;
let activeStoreKey = CHAT_STORE_KEY;
let savedChats = [];
let activeChatId = null;
let activeChatTitle = "New chat";
let activeChatTitleSource = "auto-first-message";
let activeChatMode = "general";
const modePickerTrigger = document.querySelector("#modePickerTrigger");
const modePicker = document.querySelector("#modePicker");
const activeModeLabel = document.querySelector("#activeModeLabel");
function setChatMode(mode, persist = true) {
  activeChatMode = mode === "american" ? "american" : "general";
  activeModeLabel.textContent = activeChatMode === "american" ? "American Era" : "General assistant";
  modePickerTrigger.classList.toggle("is-american", activeChatMode === "american");
  modePicker.querySelectorAll("[data-mode]").forEach(option => {
    const selected = option.dataset.mode === activeChatMode;
    option.classList.toggle("active", selected);
    option.setAttribute("aria-pressed", String(selected));
  });
  if (persist) persistCurrentChat();
}
function closeModePicker(returnFocus = false) {
  if (modePicker.hidden) return;
  modePicker.hidden = true;
  modePickerTrigger.setAttribute("aria-expanded", "false");
  document.body.classList.remove("mode-picker-open");
  if (returnFocus) modePickerTrigger.focus();
}
modePickerTrigger.addEventListener("click", () => {
  const opening = modePicker.hidden;
  modePicker.hidden = !opening;
  modePickerTrigger.setAttribute("aria-expanded", String(opening));
  document.body.classList.toggle("mode-picker-open", opening);
  if (opening) modePicker.querySelector('[data-mode="' + activeChatMode + '"]').focus();
});
modePicker.querySelectorAll("[data-mode]").forEach(option => option.addEventListener("click", () => {
  setChatMode(option.dataset.mode);
  closeModePicker(true);
}));
document.addEventListener("keydown", event => { if (event.key === "Escape") closeModePicker(true); });
document.addEventListener("click", event => { if (!event.target.closest(".mode-picker-wrap")) closeModePicker(); });
let showArchivedChats = false;
const historyClear = document.querySelector("#clearChatHistory");
const chatDialog = document.querySelector("#chatDialog");
const chatDialogTitle = document.querySelector("#chatDialogTitle");
const chatDialogDescription = document.querySelector("#chatDialogDescription");
const chatDialogInput = document.querySelector("#chatDialogInput");
const chatDialogCancel = document.querySelector("#chatDialogCancel");
const chatDialogConfirm = document.querySelector("#chatDialogConfirm");
let chatDialogAction = null,chatDialogReturnFocus=null;
function openChatDialog({ title, description, value = "", input = false, confirmLabel = "Confirm", danger = false, preserveLines = false, onConfirm, returnFocus = null }) {
  chatDialogReturnFocus=returnFocus||document.activeElement;
  chatDialogTitle.textContent = title;
  chatDialogDescription.textContent = description;
  chatDialogDescription.style.whiteSpace = preserveLines ? "pre-line" : "";
  chatDialogInput.hidden = !input;
  chatDialogInput.value = value;
  chatDialogConfirm.textContent = confirmLabel;
  chatDialogConfirm.classList.toggle("is-danger", danger);
  chatDialogAction = onConfirm;
  chatDialog.hidden = false;
  document.body.classList.add("chat-dialog-open");
  requestAnimationFrame(() => input ? chatDialogInput.focus() : chatDialogConfirm.focus());
}
function closeChatDialog() {
  chatDialog.hidden = true;
  document.body.classList.remove("chat-dialog-open");
  chatDialogAction = null;
  const target=chatDialogReturnFocus;chatDialogReturnFocus=null;
  if(target?.isConnected&&!target.closest("[hidden]"))requestAnimationFrame(()=>target.focus());
}
chatDialogCancel.addEventListener("click", closeChatDialog);
chatDialog.querySelector(".chat-dialog-backdrop").addEventListener("click", closeChatDialog);
chatDialogConfirm.addEventListener("click", () => {
  const action = chatDialogAction;
  const value = chatDialogInput.value.trim().slice(0, 80);
  if (chatDialogInput.hidden || value) { closeChatDialog(); action?.(value); }
  else { chatDialogInput.focus(); chatDialogInput.classList.add("invalid"); }
});
chatDialogInput.addEventListener("input", () => chatDialogInput.classList.remove("invalid"));
chatDialogInput.addEventListener("keydown", event => {
  if (event.key === "Enter") { event.preventDefault(); chatDialogConfirm.click(); }
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !chatDialog.hidden) closeChatDialog();
});

function saveChatCollection() {
  try { localStorage.setItem(activeStoreKey, JSON.stringify(savedChats)); } catch (_) {}
}
let serverChatReady = false;
let chatSyncQueue = Promise.resolve();
let chatBootstrapPromise = Promise.resolve();
async function chatApi(path, method = "GET", payload = null) {
  const options = { method, credentials: "same-origin", headers: { "X-CSRF-Token": window.primesupaCsrfToken || "", "X-Requested-With": "XMLHttpRequest" } };
  if (payload !== null) { options.headers["Content-Type"] = "application/json"; options.body = JSON.stringify(payload); }
  const response = await Startup.fetchWithTimeout(fetch, path, options, 10000);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || data.error || "Chat history request failed.");
  return data;
}
const chatHistoryStatus = document.querySelector("#chatHistoryStatus");
const retryChatHistory = document.querySelector("#retryChatHistory");
function showChatHistoryError() {
  if (chatHistoryStatus) chatHistoryStatus.hidden = false;
}
function clearChatHistoryError() {
  if (chatHistoryStatus) chatHistoryStatus.hidden = true;
}
async function migrateLegacyChats(legacyChats) {
  const existingTitles = new Set(savedChats.map(chat => String(chat.title || "").toLowerCase()));
  const available = Math.max(0, 13 - savedChats.length);
  const migration = legacyChats
    .filter(chat => chat.history.length && !existingTitles.has(chat.title.toLowerCase()))
    .sort((a,b) => b.updatedAt - a.updatedAt).slice(0, available).reverse();
  if (!migration.length) return;
  let migrated = 0;
  for (const legacy of migration) {
    const created = await chatApi("/api/chats", "POST", { title: legacy.title || "New chat" });
    if (!created?.id) throw new Error("Chat migration did not return a saved chat ID.");
    await chatApi("/api/chats/" + encodeURIComponent(created.id), "PUT", {
      title: legacy.title || "New chat", history: legacy.history.slice(-100)
    });
    savedChats.push({ ...legacy, id: created.id, serverCreated: true });
    migrated++;
  }
  if (migrated) {
    savedChats.sort((a,b) => b.updatedAt - a.updatedAt);
    savedChats = savedChats.slice(0,13);
    saveChatCollection();
    renderChatHistory();
  }
}
// Grey placeholder rows while the chat list loads, so the sidebar never looks empty or broken.
function showHistorySkeleton() {
  const host = document.querySelector("#chatHistory");
  if (!host || host.children.length) return;
  host.dataset.loading = "true";
  for (let i = 0; i < 3; i++) { const row = document.createElement("div"); row.className = "skeleton-row"; row.setAttribute("aria-hidden", "true"); host.append(row); }
}
function clearHistorySkeleton() {
  const host = document.querySelector("#chatHistory");
  if (!host || host.dataset.loading !== "true") return;
  delete host.dataset.loading; host.querySelectorAll(".skeleton-row").forEach(row => row.remove());
}
async function loadSavedChats() {
  let legacyChats = [];
  try { legacyChats = Startup.normalizeLegacyChats(localStorage.getItem(activeStoreKey) || "[]"); }
  catch (_) { legacyChats = []; }
  showHistorySkeleton();
  let data;
  try { data = await chatApi("/api/chats"); } finally { clearHistorySkeleton(); }
  const serverChats = Array.isArray(data.chats) ? data.chats : [];
  savedChats = serverChats.filter(chat => chat && typeof chat.id === "string")
    .slice(0, 13).map(chat => ({ ...chat, history: [], pinned: false, archived: false, serverCreated: true }));
  serverChatReady = true;
  clearChatHistoryError();
  renderChatHistory();
  // Migration is deliberately detached from startup. Local storage is only replaced
  // after every selected legacy chat has been confirmed saved by the server.
  if (legacyChats.length) {
    migrateLegacyChats(legacyChats).catch(error => {
      console.warn("Legacy chat migration deferred; local chats were preserved:", error.message);
    });
  }
  return savedChats;
}
retryChatHistory?.addEventListener("click", async () => {
  retryChatHistory.disabled = true;
  try { await loadSavedChats(); }
  catch (error) { showChatHistoryError(); }
  finally { if (retryChatHistory) retryChatHistory.disabled = false; }
});
function summarizeConversationTitle(history) {
  const ignored = /^(hi|hello|hey|hiya|yo|thanks|thank you|ok|okay|test|good morning|good evening|good afternoon)[.!?\s]*$/i;
  const stop = new Set("a an the and or but for to of in on at by with from about into over under is are was were be been being do does did can could would should will what why how when where who which i me my we our you your please help make create build design draw generate explain fix debug solve write show tell give".split(" "));
  const messages = (Array.isArray(history) ? history : [])
    .filter(item => item && item.role === "user")
    .map(item => String(item.content || "").replace(/\[[^\]]*\]\([^)]*\)/g, " ").replace(/https?:\/\/\S+/g, " ").replace(/```[\s\S]*?```/g, " code ").replace(/\s+/g, " ").trim())
    .filter(value => value.length > 8 && !ignored.test(value));
  const source = messages.find(value => value.length > 12) || messages[0] || "";
  if (!source) return "New conversation";
  let phrase = source.replace(/[?!.,;:]+$/g, "").trim();
  let match = phrase.match(/^(?:what is|what are|who is|who are)\s+(.+)$/i);
  if (match) phrase = match[1] + " explained";
  else if ((match = phrase.match(/^how (?:do i|to|can i|does)\s+(.+)$/i))) phrase = "How to " + match[1];
  else if ((match = phrase.match(/^(?:please\s+)?(?:create|make|build|design|draw|generate)\s+(?:me\s+)?(?:a|an|the)?\s*(.+)$/i))) phrase = match[1];
  else if ((match = phrase.match(/^(?:please\s+)?(?:fix|debug|solve)\s+(?:the\s+)?(.+)$/i))) phrase = "Fix " + match[1];
  const words = phrase.split(/\s+/).filter(Boolean);
  if (words.length > 7) {
    const meaningful = words.filter(word => !stop.has(word.toLowerCase()));
    phrase = meaningful.length >= 2 ? meaningful.slice(0, 6).join(" ") : words.slice(0, 7).join(" ");
  }
  phrase = phrase.replace(/\b(uml|api|pdf|css|html|javascript|github)\b/gi, word => word.toUpperCase());
  phrase = phrase.charAt(0).toUpperCase() + phrase.slice(1);
  return phrase.length > 38 ? phrase.slice(0, 35).trimEnd() + "…" : phrase;
}
function applyGeneratedChatTitle(chatId, title) {
  const clean = String(title || "").trim();
  if (!clean) return;
  const chat = savedChats.find(item => item.id === chatId);
  if (!chat || chat.titleSource === "user") return;
  chat.title = clean; chat.titleSource = "ai";
  const row = Array.from(historyHost?.querySelectorAll(".history-row") || [])
    .find(item => item.dataset.chatId === chatId);
  if (row) {
    const button = row.querySelector(".history-item"), label = row.querySelector(".history-title");
    if (button) button.title = clean;
    if (label) {
      label.title = clean; label.classList.remove("title-arrived");
      label.textContent = clean;
      requestAnimationFrame(() => label.classList.add("title-arrived"));
    }
  }
  if (activeChatId === chatId) {
    activeChatTitle = clean; activeChatTitleSource = "ai";
    document.title = clean + " · Primesupa";
    document.querySelectorAll("[data-active-chat-title],#activeChatTitle,#conversationTitle").forEach(node => { node.textContent = clean; node.title = clean; });
  }
  commandResults?.querySelectorAll('[data-command-action="chat:'+chatId+'"] .command-result-title')
    .forEach(node => { node.textContent = clean; node.title = clean; });
  saveChatCollection();
}
async function pollChatTitle(chatId, attempts = 6) {
  if (!serverChatReady || !chatId) return;
  for (let attempt = 0; attempt < attempts; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 1200));
    const local = savedChats.find(item => item.id === chatId);
    if (!local || local.titleSource === "user" || local.titleSource === "ai") return;
    try {
      const result = await chatApi("/api/chats/" + encodeURIComponent(chatId) + "/title");
      if (result.titleSource === "user") {
        local.title = result.title; local.titleSource = "user";
        if (activeChatId === chatId) { activeChatTitle = result.title; activeChatTitleSource = "user"; document.title = result.title + " · Primesupa"; }
        saveChatCollection(); return;
      }
      if (result.titleSource === "ai") { applyGeneratedChatTitle(chatId, result.title); return; }
    } catch (_) { return; }
  }
}

function persistCurrentChat() {
  if (!conversationHistory.length && !activeChatId) return;
  const existing = savedChats.find(item => item.id === activeChatId);
  if (existing && (existing.titleSource === "user" || existing.titleSource === "ai")) {
    activeChatTitle = existing.title; activeChatTitleSource = existing.titleSource;
  }
  const title = activeChatTitle && (activeChatTitle !== "New chat" || Boolean(activeChatId))
    ? activeChatTitle : summarizeConversationTitle(conversationHistory);
  const titleSource = activeChatTitleSource || existing?.titleSource || "auto-first-message";
  const history = conversationHistory.slice(-100).map(item => ({
    ...item, messageId: item.messageId || crypto.randomUUID(), timestamp: item.timestamp || Date.now()
  }));
  conversationHistory = history;
  const record = { id: activeChatId || crypto.randomUUID(), title, titleSource, mode: activeChatMode, history,
    updatedAt: Date.now(), pinned: existing?.pinned || false, archived: existing?.archived || false,
    serverCreated: existing?.serverCreated || false };
  activeChatId = record.id; activeChatTitle = title; activeChatTitleSource = titleSource;
  savedChats = [record, ...savedChats.filter(item => item.id !== record.id)].slice(0, 13);
  saveChatCollection(); renderChatHistory();
  chatSyncQueue = chatSyncQueue.then(async () => {
    await chatBootstrapPromise;
    if (!serverChatReady) return;
    if (!record.serverCreated) {
      const localId = record.id; const created = await chatApi("/api/chats", "POST", { title, mode: record.mode });
      if (activeChatId === localId) activeChatId = created.id;
      record.id = created.id; record.title = created.title || record.title;
      record.titleSource = created.titleSource || record.titleSource; record.serverCreated = true;
      if (activeChatId === created.id) {
        activeChatTitle = record.title; activeChatTitleSource = record.titleSource;
        document.title = activeChatTitle + " · Primesupa";
      }
    }
    await chatApi("/api/chats/" + encodeURIComponent(record.id), "PUT", {
      title: record.title, titleSource: record.titleSource, mode: record.mode, history: record.history
    });
    saveChatCollection();
  }).catch(error => console.warn("Chat sync unavailable:", error.message));
}
function exportChat(chat) {
  const lines = [chat.title || "Primesupa chat", "Exported " + new Date().toLocaleString(), ""];
  (chat.history || []).forEach(item => {
    lines.push((item.role === "user" ? "You" : "Primesupa") + ":", String(item.content || ""), "");
  });
  const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
  downloadTextBlob(blob, (chat.title || "primesupa-chat").replace(/[^\w-]+/g, "-").slice(0, 48) + ".txt");
}
function closeHistoryMenus(except) {
  document.querySelectorAll(".history-menu").forEach(menu => { if (menu !== except) menu.hidden = true; });
  document.querySelectorAll(".history-more").forEach(button => {
    if (button._historyMenu !== except) button.setAttribute("aria-expanded", "false");
  });
}
function createHistoryRow(chat) {
  const row = document.createElement("div");
  row.dataset.chatId = chat.id;
  row.className = "history-row" + (chat.id === activeChatId ? " active" : "") + (chat.pinned ? " is-pinned" : "");
  const open = document.createElement("button");
  open.type = "button"; open.className = "history-item"; open.title = chat.title || "New chat";
  const copy = document.createElement("span"); copy.className = "history-item-copy";
  const label = document.createElement("span"); label.className = "history-title"; label.textContent = chat.title || "New chat"; label.title = chat.title || "New chat";
  const date = document.createElement("small"); date.className = "history-date";
  date.textContent = new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric"}).format(new Date(chat.updatedAt || Date.now()));
  copy.append(label,date);open.append(copy);
  if (chat.pinned) {
    const pin = document.createElement("span"); pin.className = "history-pin"; pin.textContent = "◆";
    pin.setAttribute("aria-label", "Pinned chat"); open.append(pin);
  }
  open.addEventListener("click", () => openSavedChat(chat.id));
  const more = document.createElement("button");
  more.type = "button"; more.className = "history-more"; more.textContent = "···";
  more.title = "Chat options"; more.setAttribute("aria-label", "Options for " + (chat.title || "chat"));
  more.setAttribute("aria-haspopup", "menu"); more.setAttribute("aria-expanded", "false");
  const menu = document.createElement("div"); menu.className = "history-menu"; menu.setAttribute("role", "menu"); menu.hidden = true;
  const addAction = (labelText, action, danger = false) => {
    const item = document.createElement("button");
    item.type = "button"; item.className = "history-menu-item" + (danger ? " danger" : "");
    item.textContent = labelText; item.setAttribute("role", "menuitem");
    item.addEventListener("click", event => {
      event.stopPropagation(); menu.hidden = true; more.setAttribute("aria-expanded", "false"); action();
    });
    menu.append(item);
  };
  addAction(chat.pinned ? "Unpin chat" : "Pin chat", () => {
    chat.pinned = !chat.pinned; saveChatCollection(); renderChatHistory();
  });
  addAction("Rename", () => {
    openChatDialog({
      title: "Rename conversation",
      description: "Give this chat a clear name so you can find it again.",
      value: chat.title || "",
      input: true,
      confirmLabel: "Save name",
      onConfirm: clean => {
        chat.title = clean;
        chat.titleSource = "user";
        if (chat.id === activeChatId) {
          activeChatTitle = clean; activeChatTitleSource = "user"; document.title = clean + " · Primesupa";
        }
        saveChatCollection(); renderChatHistory();
        if (serverChatReady && chat.serverCreated) {
          chatApi("/api/chats/" + encodeURIComponent(chat.id) + "/title", "PATCH", { title: clean })
            .catch(error => console.warn("Could not save renamed chat title:", error.message));
        }
      }
    });
  });
  addAction(chat.archived ? "Move to recent chats" : "Archive chat", () => {
    chat.archived = !chat.archived; saveChatCollection(); renderChatHistory();
  });
  addAction("Export as .txt", () => exportChat(chat));
  addAction("Delete", () => {
    openChatDialog({
      title: "Delete conversation?",
      description: "“" + (chat.title || "This chat") + "” and its stored messages and attachments will be permanently deleted. Saved memories are kept.",
      confirmLabel: "Delete chat", danger: true,
      onConfirm: async () => {
        try {
          if (serverChatReady) await chatApi("/api/chats/" + encodeURIComponent(chat.id), "DELETE");
          savedChats = savedChats.filter(item => item.id !== chat.id);
          if (activeChatId === chat.id) { stopThinkingOrb({reason:"chatSwitch"}); activeChatId = null; activeChatTitle = "New chat"; activeChatTitleSource = "auto-first-message"; document.title = "Primesupa — AI assistant"; conversationHistory = []; messages.replaceChildren(); showWelcome(); }
          saveChatCollection(); renderChatHistory();
        } catch (error) { PrimesupaToast.alert(error.message); }
      }
    });
  }, true);
  more.addEventListener("click", event => {
    event.stopPropagation();
    const willOpen = menu.hidden; closeHistoryMenus(menu);
    if (willOpen) {
      const rect = more.getBoundingClientRect();
      const menuWidth = 190;
      const menuHeight = Math.min(menu.scrollHeight || 220, window.innerHeight - 24);
      const canOpenRight = rect.right + 10 + menuWidth <= window.innerWidth - 12;
      const left = canOpenRight ? rect.right + 8 : Math.max(12, rect.left - menuWidth - 8);
      const top = Math.max(12, Math.min(rect.top, window.innerHeight - menuHeight - 12));
      menu.style.left = left + "px";
      menu.style.top = top + "px";
      menu.style.right = "auto";
      menu.hidden = false;
    } else {
      menu.hidden = true;
    }
    more.setAttribute("aria-expanded", String(willOpen));
  });
  more._historyMenu = menu;
  menu._historyButton = more;
  document.body.append(menu);
  row.append(open, more);
  return row;
}
function renderChatHistory() {
  if (!historyHost) return;
  closeHistoryMenus();
  document.querySelectorAll(".history-menu").forEach(menu => menu.remove());
  historyHost.replaceChildren();
  const pinned = savedChats.filter(chat => chat.pinned && !chat.archived).sort((a,b) => b.updatedAt - a.updatedAt);
  const recent = savedChats.filter(chat => !chat.pinned && !chat.archived).sort((a,b) => b.updatedAt - a.updatedAt);
  const archived = savedChats.filter(chat => chat.archived).sort((a,b) => b.updatedAt - a.updatedAt);
  const section = (title, chats) => {
    if (!chats.length) return;
    const heading = document.createElement("div"); heading.className = "history-group-label"; heading.textContent = title;
    historyHost.append(heading); chats.forEach(chat => historyHost.append(createHistoryRow(chat)));
  };
  section("PINNED", pinned);
  recent.forEach(chat => historyHost.append(createHistoryRow(chat)));
  if (archived.length) {
    const toggle = document.createElement("button"); toggle.type = "button"; toggle.className = "history-archive-toggle";
    toggle.textContent = (showArchivedChats ? "▾" : "▸") + "  Archived (" + archived.length + ")";
    toggle.setAttribute("aria-expanded", String(showArchivedChats));
    toggle.addEventListener("click", () => { showArchivedChats = !showArchivedChats; renderChatHistory(); });
    historyHost.append(toggle);
    if (showArchivedChats) archived.forEach(chat => historyHost.append(createHistoryRow(chat)));
  }
  if (!pinned.length && !recent.length && (!archived.length || !showArchivedChats)) {
    const empty = document.createElement("div"); empty.className = "history-empty";
    empty.textContent = "Your recent chats will appear here"; historyHost.append(empty);
  }
}
async function openSavedChat(id) {
  closePdfPreview();
  if (sending) return;
  let chat = savedChats.find(item => item.id === id);
  if (!chat) return;
  // If the chat takes a moment to arrive, show message placeholders instead of a frozen screen.
  const skeletonTimer = window.setTimeout(() => {
    if (messages.querySelector(".messages-skeleton")) return;
    messages.replaceChildren();
    const sk = document.createElement("div"); sk.className = "messages-skeleton"; sk.setAttribute("aria-hidden", "true");
    sk.innerHTML = '<div class="skeleton-line wide"></div><div class="skeleton-line"></div><div class="skeleton-line short"></div>';
    messages.append(sk); showConversation();
  }, 180);
  try { if (serverChatReady) { const stored = await chatApi("/api/chats/" + encodeURIComponent(id)); chat = { ...chat, ...stored }; savedChats = savedChats.map(item => item.id === id ? chat : item); } }
  catch (error) { window.clearTimeout(skeletonTimer); messages.querySelector(".messages-skeleton")?.remove(); PrimesupaToast.show("Couldn't open that chat. Check your connection and try again.", { type: "error" }); return; }
  window.clearTimeout(skeletonTimer); messages.querySelector(".messages-skeleton")?.remove();
  activeChatId = chat.id; activeChatTitle = chat.title || "New chat";
  activeChatTitleSource = chat.titleSource || "auto-first-message";
  document.title = activeChatTitle + " · Primesupa";
  setChatMode(chat.mode, false);
  stopAssistantSpeech();
  stopThinkingOrb({reason:"chatSwitch"});
  conversationHistory = Array.isArray(chat.history) ? chat.history.slice(-100).map(item => ({
    ...item, messageId: item.messageId || crypto.randomUUID(), timestamp: item.timestamp || Date.now()
  })) : [];
  messages.replaceChildren(); conversationHistory.forEach((item, index) => {
    const previousUser = [...conversationHistory.slice(0, index)].reverse().find(entry => entry.role === "user");
    addMessage(item.role, item.content, null, false, Array.isArray(item.attachments) ? item.attachments : (item.attachment ? [item.attachment] : null), false, false, item.sources || null, item.imageIds || [], previousUser?.content || item.content,
      { messageId: item.messageId, feedback: item.feedback, timestamp: item.timestamp, mode: item.mode, model: item.model });
  });
  if (conversationHistory.length) { showConversation(); messages.scrollTop = messages.scrollHeight; } else showWelcome();
  refreshAssistantToolbarStates();
  renderChatHistory();
  if (activeChatTitleSource !== "user" && activeChatTitleSource !== "ai") pollChatTitle(chat.id);
}

const commandPalette=document.querySelector("#commandPalette");
const commandInput=document.querySelector("#commandInput");
const commandResults=document.querySelector("#commandResults");
let commandActiveIndex=0;
function closeCommandPalette(){if(!commandPalette)return;commandPalette.hidden=true;document.body.classList.remove("command-open");commandInput.value="";}
const generatedImageLightbox=document.querySelector("#generatedImageLightbox");
const generatedImageLightboxImg=document.querySelector("#generatedImageLightboxImage");
function openGeneratedImage(src,alt){if(!generatedImageLightbox||!generatedImageLightboxImg)return;generatedImageLightboxImg.src=src;generatedImageLightboxImg.alt=alt;generatedImageLightbox.hidden=false;document.body.classList.add("image-lightbox-open");generatedImageLightbox.querySelector("button")?.focus();}
function closeGeneratedImage(){if(!generatedImageLightbox)return;generatedImageLightbox.hidden=true;generatedImageLightboxImg.removeAttribute("src");document.body.classList.remove("image-lightbox-open");}

const pdfPreviewModal=document.querySelector("#pdfPreviewModal");
const pdfPreviewFrame=document.querySelector("#pdfPreviewFrame");
const pdfPreviewFallback=document.querySelector("#pdfPreviewFallback");
const pdfViewerRoot=document.querySelector("#pdfViewerRoot");
let pdfPreviewTimer=null,pdfViewerController=null,pdfPreviewReturnFocus=null,pdfPreviewOpenToken=0;
function triggerPdfDownload(id,fileName){
  const link=document.createElement("a");link.href="/api/files/"+encodeURIComponent(id);
  link.download=String(fileName||"primesupa-document.pdf");link.hidden=true;
  document.body.append(link);link.click();link.remove();
}
async function showPdfIframeFallback(id,fileName){
  if(!pdfViewerRoot||!pdfPreviewFrame)return;
  pdfViewerRoot.hidden=true;pdfPreviewFrame.hidden=true;pdfPreviewFallback.hidden=true;
  const url="/api/files/"+encodeURIComponent(id)+"?preview=1";
  const {shouldShowPdfFallback}=await import("/pdf-viewer-state.mjs");
  try{
    const response=await fetch(url,{credentials:"same-origin",signal:AbortSignal.timeout(15000)});
    if(!response.ok){pdfPreviewFallback.hidden=!shouldShowPdfFallback({failed:true});return;}
    response.body?.cancel();
  }catch{pdfPreviewFallback.hidden=!shouldShowPdfFallback({failed:true});return;}
  if(pdfPreviewModal.hidden)return;
  pdfPreviewFrame.dataset.loaded="";
  pdfPreviewFrame.onload=()=>{pdfPreviewFrame.dataset.loaded="true";window.clearTimeout(pdfPreviewTimer);pdfPreviewFallback.hidden=!shouldShowPdfFallback({loaded:true});};
  pdfPreviewFrame.onerror=()=>{window.clearTimeout(pdfPreviewTimer);pdfPreviewFallback.hidden=!shouldShowPdfFallback({failed:true});};
  window.clearTimeout(pdfPreviewTimer);
  pdfPreviewTimer=window.setTimeout(()=>{pdfPreviewFallback.hidden=!shouldShowPdfFallback({loaded:pdfPreviewFrame.dataset.loaded==="true",timedOut:true});},15000);
  pdfPreviewFrame.hidden=false;pdfPreviewFrame.src=url;
  const download=document.querySelector("#pdfPreviewFallbackDownload");
  if(download)download.onclick=()=>triggerPdfDownload(id,fileName);
}
async function openPdfPreview(id,title,fileName){
  if(!/^[a-f0-9-]{36}$/i.test(String(id||""))||!pdfPreviewModal||!pdfPreviewFrame)return;
  const openToken=++pdfPreviewOpenToken;
  pdfViewerController?.close();pdfViewerController=null;
  pdfPreviewReturnFocus=document.activeElement;
  const safeTitle=String(title||"PDF document").slice(0,160);
  document.querySelector("#pdfPreviewTitle").textContent=safeTitle;
  pdfPreviewModal.hidden=false;document.body.classList.add("pdf-preview-open");
  pdfPreviewModal.querySelector("[data-pdf-preview-close]")?.focus();
  pdfPreviewFrame.removeAttribute("src");pdfPreviewFrame.hidden=true;pdfPreviewFallback.hidden=true;
  pdfViewerRoot.hidden=false;
  const download=document.querySelector("#pdfPreviewDownload");
  if(download)download.onclick=()=>triggerPdfDownload(id,fileName||"primesupa-document.pdf");
  const printButton=document.querySelector("#pdfPreviewPrint");if(printButton)printButton.onclick=()=>pdfViewerController?.print();
  const openButton=document.querySelector("#pdfPreviewOpenNew");if(openButton)openButton.onclick=()=>window.open("/api/files/"+encodeURIComponent(id)+"?preview=1","_blank","noopener,noreferrer");
  const askForChanges=()=>{
    closePdfPreview();
    input.value="Update the PDF “"+safeTitle+"”: ";
    input.focus();resizeInput();
  };
  const askButton=document.querySelector("#pdfPreviewAsk");if(askButton)askButton.onclick=askForChanges;
  const moreAsk=document.querySelector("#pdfViewerMoreAsk");if(moreAsk)moreAsk.onclick=askForChanges;
  try{
    const viewer=await import("/pdf-viewer.mjs?v=20261215-pdf-viewer-1");
    if(openToken!==pdfPreviewOpenToken||pdfPreviewModal.hidden)return;
    const controller=await viewer.openPdfViewer({id,title:safeTitle,fileName:fileName||"document.pdf",modal:pdfPreviewModal,root:pdfViewerRoot,onController:instance=>{if(openToken===pdfPreviewOpenToken&&!pdfPreviewModal.hidden)pdfViewerController=instance;else instance.close();},onFallback:()=>showPdfIframeFallback(id,fileName)});
    if(openToken===pdfPreviewOpenToken&&!pdfPreviewModal.hidden)pdfViewerController=controller;else controller.close();
  }catch(error){
    if(openToken===pdfPreviewOpenToken&&!pdfPreviewModal.hidden){console.warn("Custom PDF preview unavailable:",error);showPdfIframeFallback(id,fileName);}
  }
}
function closePdfPreview(){
  pdfPreviewOpenToken++;
  if(!pdfPreviewModal)return;
  pdfViewerController?.close();pdfViewerController=null;
  pdfPreviewModal.hidden=true;document.body.classList.remove("pdf-preview-open");
  window.clearTimeout(pdfPreviewTimer);pdfPreviewFrame?.removeAttribute("src");
  if(pdfPreviewFrame)pdfPreviewFrame.hidden=true;
  if(pdfViewerRoot)pdfViewerRoot.hidden=false;
  pdfPreviewFallback.hidden=true;
  const target=pdfPreviewReturnFocus;pdfPreviewReturnFocus=null;
  if(target?.isConnected)target.focus();
}
pdfPreviewModal?.addEventListener("click",event=>{if(event.target===pdfPreviewModal||event.target.closest("[data-pdf-preview-close]"))closePdfPreview();});
document.addEventListener("keydown",event=>{if(event.key==="Escape"&&pdfPreviewModal&&!pdfPreviewModal.hidden){event.preventDefault();closePdfPreview();}});
document.querySelector("#newChat")?.addEventListener("click",closePdfPreview);

generatedImageLightbox?.addEventListener("click",event=>{if(event.target===generatedImageLightbox||event.target.closest("[data-image-lightbox-close]"))closeGeneratedImage();});
document.addEventListener("keydown",event=>{if(event.key==="Escape"&&generatedImageLightbox&&!generatedImageLightbox.hidden)closeGeneratedImage();});
function runCommand(action){
  closeCommandPalette();
  if(action==="new")document.querySelector("#newChat")?.click();
  else if(action==="image")document.querySelector("#openImageStudio")?.click();
  else if(action==="memory")document.querySelector('[data-account-action="memory"]')?.click();
  else if(action==="export-pdf")exportChatAsPdf();
  else if(action.startsWith("chat:"))openSavedChat(action.slice(5));
  else if(action.startsWith("prompt:"))submit(action.slice(7));
  else if(action.startsWith("ask:")){
    const prompt=action.slice(4);
    document.querySelector("#newChat")?.click();
    submit(prompt);
  }
}
function commandIcon(name){
  const paths={
    plus:'<path d="M12 5v14M5 12h14"/>',
    image:'<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m20.5 15-5-5-8 9.5"/>',
    memory:'<path d="M12 3.5 14.5 9.5 20.5 12 14.5 14.5 12 20.5 9.5 14.5 3.5 12 9.5 9.5 12 3.5Z"/>',
    usecase:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
    class:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 9h16M9 9v11"/>',
    sequence:'<path d="M6 4v16M18 4v16M6 8h12M6 13h12M6 18h12"/><path d="m14 10 2 3-2 3"/>',
    chat:'<path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-9.5A7.5 7.5 0 0 1 10.5 4H12a8 8 0 0 1 8 7.5Z"/>',
    ask:'<path d="M4 12h15M13 6l6 6-6 6"/>'
  };
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");
  svg.setAttribute("fill","none");svg.setAttribute("stroke","currentColor");
  svg.setAttribute("stroke-width","1.7");svg.setAttribute("stroke-linecap","round");svg.setAttribute("stroke-linejoin","round");
  svg.innerHTML=paths[name]||paths.chat;
  return svg;
}
function commandDate(value){
  if(!value)return "";
  const date=new Date(value);
  return Number.isNaN(date.getTime())?"":new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric"}).format(date);
}
function appendCommandResult(item,index){
  const button=document.createElement("button");
  button.type="button";
  button.className="command-result"+(index===commandActiveIndex?" active":"");
  button.dataset.commandAction=item.action;
  button.setAttribute("role","option");
  button.setAttribute("aria-selected",String(index===commandActiveIndex));
  const icon=document.createElement("span");
  icon.className="command-result-icon";
  icon.append(commandIcon(item.icon));
  const title=document.createElement("span");
  title.className="command-result-title";
  title.textContent=item.label;
  button.append(icon,title);
  if(item.date){
    const date=document.createElement("time");
    date.className="command-result-date";
    date.textContent=item.date;
    button.append(date);
  }
  if(index===commandActiveIndex){
    const enter=document.createElement("kbd");
    enter.className="command-result-enter";
    enter.textContent="↵";
    button.append(enter);
  }
  button.addEventListener("click",()=>runCommand(item.action));
  commandResults.append(button);
}
function renderCommandResults(){
  if(!commandResults)return;
  const query=(commandInput.value||"").trim();
  const normalized=query.toLowerCase();
  const commands=[
    {label:"Start a new chat",icon:"plus",action:"new",keywords:"new chat start conversation"},
    {label:"Open Image Studio",icon:"image",action:"image",keywords:"image studio create edit image"},
    {label:"Create image",icon:"image",action:"prompt:Generate an image of ",keywords:"generate image picture artwork create image"},
    {label:"Open saved memories",icon:"memory",action:"memory",keywords:"memory personalization saved"}
  ];
  if(activeUser&&activeChatId)commands.push({label:"Export this chat as PDF",icon:"chat",action:"export-pdf",keywords:"export chat conversation PDF report download"});
  const templates=[
    {label:"Use-case diagram",icon:"usecase",action:"prompt:Create a UML use-case diagram for an online library system. Identify actors, use cases, and their relationships.",keywords:"use case uml diagram"},
    {label:"Class diagram",icon:"class",action:"prompt:Analyse a library management system and create a detailed UML class diagram with attributes, operations, relationships and multiplicities.",keywords:"class uml diagram"},
    {label:"Sequence diagram",icon:"sequence",action:"prompt:Create a UML sequence diagram for a student logging into a university portal. Show the main participants and messages.",keywords:"sequence uml diagram"}
  ];
  const matches=item=>(item.label+" "+(item.keywords||"")).toLowerCase().includes(normalized);
  const recent=savedChats.filter(chat=>(chat.title||"New chat").toLowerCase().includes(normalized))
    .sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0)).slice(0,5);
  commandResults.replaceChildren();
  commandActiveIndex=0;
  let index=0;
  const appendSection=(heading,items)=>{
    if(!items.length)return;
    const label=document.createElement("div");
    label.className="command-section-heading";
    label.textContent=heading;
    commandResults.append(label);
    items.forEach(item=>appendCommandResult(item,index++));
  };
  appendSection("Actions",commands.filter(matches));
  appendSection("UML templates",templates.filter(matches));
  appendSection("Recent chats",recent.map(chat=>({
    label:chat.title||"New chat",icon:"chat",action:"chat:"+chat.id,date:commandDate(chat.updatedAt)
  })));
  if(!index){
    const empty=document.createElement("p");
    empty.className="command-empty";
    empty.textContent="No matches";
    commandResults.append(empty);
  }
  if(query)appendCommandResult({label:"Ask Primesupa: "+String.fromCharCode(39)+query+String.fromCharCode(39),icon:"ask",action:"ask:"+query},index);
}

function openCommandPalette(){
  if(!commandPalette||!activeUser)return;
  commandPalette.hidden=false;document.body.classList.add("command-open");
  commandInput.value="";renderCommandResults();requestAnimationFrame(()=>commandInput.focus());
}
document.querySelector("#commandTrigger")?.addEventListener("click",openCommandPalette);
document.querySelector("#commandBackdrop")?.addEventListener("click",closeCommandPalette);
commandInput?.addEventListener("input",renderCommandResults);
commandInput?.addEventListener("keydown",event=>{
  const buttons=[...commandResults.querySelectorAll(".command-result")];
  if(event.key==="ArrowDown"||event.key==="ArrowUp"){
    event.preventDefault();if(!buttons.length)return;
    commandActiveIndex=(commandActiveIndex+(event.key==="ArrowDown"?1:-1)+buttons.length)%buttons.length;
    buttons.forEach((button,index)=>{
      const selected=index===commandActiveIndex;
      button.classList.toggle("active",selected);
      button.setAttribute("aria-selected",String(selected));
      const hint=button.querySelector(".command-result-enter");
      if(selected&&!hint){
        const enter=document.createElement("kbd");
        enter.className="command-result-enter";
        enter.textContent="↵";
        button.append(enter);
      }else if(!selected&&hint){
        hint.remove();
      }
    });
    buttons[commandActiveIndex].scrollIntoView({block:"nearest"});
  }else if(event.key==="Enter"){event.preventDefault();buttons[commandActiveIndex]?.click();}
  else if(event.key==="Escape"){event.preventDefault();closeCommandPalette();}
});
document.addEventListener("keydown",event=>{
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="k"&&!event.shiftKey&&!event.altKey){
    event.preventDefault();commandPalette.hidden?openCommandPalette():closeCommandPalette();
  }
});

historyClear?.addEventListener("click", () => {
  if (!savedChats.length) return;
  openChatDialog({
    title: "Clear all conversations?",
    description: "All 13 retained chats, their messages and attachments will be permanently deleted. Saved memories are kept.",
    confirmLabel: "Clear all", danger: true,
    onConfirm: async () => {
      try {
        if (serverChatReady) await chatApi("/api/chats", "DELETE");
        savedChats = []; activeChatId = null; activeChatTitle = "New chat"; conversationHistory = [];
        messages.replaceChildren(); showWelcome();
        saveChatCollection(); renderChatHistory();
      } catch (error) { PrimesupaToast.alert(error.message); }
    }
  });
});
document.addEventListener("click", event => { if (!event.target.closest("#chatHistory")) closeHistoryMenus(); });
document.addEventListener("keydown", event => { if (event.key === "Escape") closeHistoryMenus(); });
// Account-scoped history is loaded after the authenticated identity is confirmed.
document.querySelector("#newChat").addEventListener("click", () => {
  if (sending) return;
  stopAssistantSpeech();
  stopThinkingOrb({reason:"chatSwitch"});
  messages.classList.remove("is-generating");
  messages.replaceChildren(); conversationHistory = []; activeChatId = null; activeChatTitle = "New chat"; activeChatTitleSource = "auto-first-message"; document.title = "Primesupa — AI assistant"; setChatMode("general", false);
  showWelcome(); input.value = ""; clearDraft(); resizeInput(); updateSendButtonState(); renderChatHistory(); input.focus();
});

function returnToWorkspaceHome(event) {
  event.preventDefault();
  if (!activeUser || sending) return;
  document.querySelector("#newChat")?.click();
}
document.querySelectorAll(".brand[href='/'], .side-link[href='/'], #homeButton, #homeButtonMobile")
  .forEach(control => control.addEventListener("click", returnToWorkspaceHome));
const appShell = document.querySelector(".app-shell");
const sidebarToggle=document.querySelector("#sidebarToggle"),mobileSidebarQuery=window.matchMedia("(max-width: 680px)"),mainPanel=appShell?.querySelector(".main-panel"),mobileDrawer=document.querySelector("#mainSidebar"),drawerCloseButton=document.querySelector("#sidebarClose");
function syncOrbOverlaySuppression(){
 const open=Boolean(appShell?.classList.contains("mobile-sidebar-open")||document.body.classList.contains("account-panel-open")||document.body.classList.contains("editor-open")||document.body.classList.contains("account-sheet-open")||document.querySelector("#accountMenu:not([hidden]),#accountHelpMenu:not([hidden]),#profileDialog:not([hidden]),#profileCropDialog:not([hidden]),#accountPanel:not([hidden]),#chatDialog:not([hidden]),#commandPalette:not([hidden]),#fileEditor:not([hidden]),#imageStudio:not([hidden]),#generatedImageLightbox:not([hidden]),#pdfPreviewModal:not([hidden]),#attachMenu:not([hidden]),#modePicker:not([hidden]),.history-menu:not([hidden])"));
 document.body.classList.toggle("orb-overlay-suppressed",open);
 if(activeOrbClip){activeOrbClip.style.visibility=open?"hidden":"visible";if(open)activeOrbRenderer?.stop();else if(activeOrbPending?.isConnected||activeOrbExitMessage)activeOrbRenderer?.start();}
}
const orbOverlayObserver=new MutationObserver(syncOrbOverlaySuppression);orbOverlayObserver.observe(document.documentElement,{subtree:true,attributes:true,attributeFilter:["class","hidden"]});
function setSidebarState(collapsed,mobileOpen=false,persist=true){
 if(!appShell||!sidebarToggle)return;const wasOpen=appShell.classList.contains("mobile-sidebar-open");
 if(mobileSidebarQuery.matches){
  appShell.classList.remove("sidebar-collapsed");appShell.classList.toggle("mobile-sidebar-open",mobileOpen);document.body.style.overflow=mobileOpen?"hidden":"";
  if(mainPanel){mainPanel.inert=mobileOpen;if(mobileOpen)mainPanel.setAttribute("aria-hidden","true");else mainPanel.removeAttribute("aria-hidden");}
  if(mobileOpen){if(mobileDrawer)mobileDrawer.scrollTop=0;const recent=document.querySelector("#chatHistory");if(recent)recent.scrollTop=0;requestAnimationFrame(()=>drawerCloseButton?.focus());}else if(wasOpen)requestAnimationFrame(()=>sidebarToggle.focus());
  sidebarToggle.setAttribute("aria-label",mobileOpen?"Close sidebar":"Open sidebar");sidebarToggle.setAttribute("aria-expanded",String(mobileOpen));sidebarToggle.title=mobileOpen?"Close sidebar":"Open sidebar";
 }else{
  document.body.style.overflow="";appShell.classList.remove("mobile-sidebar-open");if(mainPanel){mainPanel.inert=false;mainPanel.removeAttribute("aria-hidden");}
  appShell.classList.toggle("sidebar-collapsed",collapsed);sidebarToggle.setAttribute("aria-label",collapsed?"Expand sidebar":"Collapse sidebar");sidebarToggle.setAttribute("aria-expanded",String(!collapsed));sidebarToggle.title=collapsed?"Expand sidebar":"Collapse sidebar";
  if(persist){try{localStorage.setItem("primesupa-sidebar-collapsed",String(collapsed));}catch(_){}}if(wasOpen)requestAnimationFrame(()=>sidebarToggle.focus());
 }syncOrbOverlaySuppression();
}
let desktopSidebarCollapsed=false;try{desktopSidebarCollapsed=localStorage.getItem("primesupa-sidebar-collapsed")==="true";}catch(_){}
setSidebarState(desktopSidebarCollapsed,false,false);
sidebarToggle?.addEventListener("click",()=>{if(mobileSidebarQuery.matches)setSidebarState(false,!appShell.classList.contains("mobile-sidebar-open"));else{desktopSidebarCollapsed=!appShell.classList.contains("sidebar-collapsed");setSidebarState(desktopSidebarCollapsed);}});
document.querySelector("#sidebarCollapseBottom")?.addEventListener("click",()=>sidebarToggle?.click());
function shouldCloseDrawerFromTarget(target){if(!mobileSidebarQuery.matches||!appShell?.classList.contains("mobile-sidebar-open"))return false;const inside=Boolean(mobileDrawer?.contains(target)),toggle=Boolean(sidebarToggle?.contains(target));return window.PrimesupaMobileDrawer?.shouldCloseForOutsideTarget(true,inside,toggle)??(!inside&&!toggle);}
appShell?.addEventListener("click",event=>{if(shouldCloseDrawerFromTarget(event.target))setSidebarState(false,false);});
document.addEventListener("pointerdown",event=>{if(shouldCloseDrawerFromTarget(event.target))setSidebarState(false,false);},{capture:true,passive:true});
document.addEventListener("touchstart",event=>{if(shouldCloseDrawerFromTarget(event.target))setSidebarState(false,false);},{capture:true,passive:true});
let drawerTouchOrigin=null;
mobileDrawer?.addEventListener("touchstart",event=>{const t=event.touches?.[0];drawerTouchOrigin=t?{x:t.clientX,y:t.clientY}:null;},{passive:true});
mobileDrawer?.addEventListener("touchmove",event=>{if(!drawerTouchOrigin||!appShell?.classList.contains("mobile-sidebar-open"))return;const t=event.touches?.[0];if(!t)return;const close=window.PrimesupaMobileDrawer?.shouldCloseForSwipe(drawerTouchOrigin.x,drawerTouchOrigin.y,t.clientX,t.clientY)??(drawerTouchOrigin.x-t.clientX>60&&Math.abs(drawerTouchOrigin.x-t.clientX)>Math.abs(drawerTouchOrigin.y-t.clientY));if(close){drawerTouchOrigin=null;setSidebarState(false,false);}},{passive:true});
mobileDrawer?.addEventListener("touchend",()=>{drawerTouchOrigin=null;},{passive:true});
mobileSidebarQuery.addEventListener?.("change",()=>setSidebarState(desktopSidebarCollapsed,false,false));
document.addEventListener("keydown",event=>{if(window.PrimesupaMobileDrawer?.shouldCloseForEscape(event.key,appShell?.classList.contains("mobile-sidebar-open")))setSidebarState(false,false);});
document.addEventListener("keydown", event => {
  if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === "o") {
    event.preventDefault();
    document.querySelector("#newChat").click();
  }
});
const newChatShortcut = document.querySelector("#newChat kbd");
if (newChatShortcut && /Mac|iPhone|iPad/i.test(navigator.userAgentData?.platform || navigator.platform || "")) {
  newChatShortcut.textContent = "⌘ ⇧ O";
}

document.querySelector("#newChatMobile").addEventListener("click", () => document.querySelector("#newChat").click());

const imageStudio=document.querySelector("#imageStudio");
function showFileEditor(){fileEditor.hidden=false;document.body.classList.add("editor-open");requestAnimationFrame(()=>document.querySelector("#closeFileEditor")?.focus());}
function closeFileEditor(){fileEditor.hidden=true;document.body.classList.remove("editor-open");filePicker.value="";}
function saveBlobAs(blob,fileName,mimeType){if(typeof window.showSaveFilePicker==="function"){window.showSaveFilePicker({suggestedName:fileName,startIn:"downloads",types:[{description:"File",accept:{[mimeType]:["."+fileName.split(".").pop()]}}]}).then(async handle=>{const writable=await handle.createWritable();await writable.write(blob);await writable.close();}).catch(error=>{if(error&&error.name!=="AbortError")downloadTextBlob(blob,fileName);});}else downloadTextBlob(blob,fileName);}
let imageContrast=100,imageSaturation=100,imageFilter="none",imageHistory=[],imageHistoryIndex=-1;
function redrawImage(){if(!originalImage)return;const rotated=Math.abs(imageRotation%180)===90,width=rotated?originalImage.height:originalImage.width,height=rotated?originalImage.width:originalImage.height;imageCanvas.width=width;imageCanvas.height=height;const filters={none:"",grayscale:"grayscale(1)",sepia:"sepia(1)",warm:"sepia(.32) saturate(1.25)",invert:"invert(1)"};imageContext.save();imageContext.translate(width/2,height/2);imageContext.rotate(imageRotation*Math.PI/180);imageContext.scale(imageFlip?-1:1,1);imageContext.filter=[filters[imageFilter]||"","brightness("+imageBrightness+"%)","contrast("+imageContrast+"%)","saturate("+imageSaturation+"%)"].filter(Boolean).join(" ");imageContext.drawImage(originalImage,-originalImage.width/2,-originalImage.height/2);imageContext.restore();}
function captureImageHistory(){if(!originalImage||!imageCanvas.width)return;const snapshot=imageCanvas.toDataURL("image/webp",.82);if(imageHistory[imageHistoryIndex]===snapshot)return;imageHistory=imageHistory.slice(0,imageHistoryIndex+1);imageHistory.push(snapshot);if(imageHistory.length>20)imageHistory.shift();imageHistoryIndex=imageHistory.length-1;updateImageHistoryControls();}
function restoreImageSnapshot(index){const snapshot=imageHistory[index];if(!snapshot)return;const restored=new Image();restored.onload=()=>{originalImage=restored;imageRotation=0;imageFlip=false;imageGray=false;imageBrightness=100;imageContrast=100;imageSaturation=100;imageFilter="none";document.querySelector("#imageBrightness").value="100";document.querySelector("#imageContrast").value="100";document.querySelector("#imageSaturation").value="100";document.querySelector("#imageFilter").value="none";redrawImage();updateImageHistoryControls();};restored.src=snapshot;}
function updateImageHistoryControls(){document.querySelector("#undoImage").disabled=imageHistoryIndex<=0;document.querySelector("#redoImage").disabled=imageHistoryIndex<0||imageHistoryIndex>=imageHistory.length-1;}
function showImageStudio(){imageStudio.hidden=false;document.body.classList.add("editor-open");requestAnimationFrame(()=>document.querySelector("#closeImageStudio")?.focus());}
function closeImageStudio(){imageStudio.hidden=true;document.body.classList.remove("editor-open");}
function loadImageIntoStudio(file){if(!file||!file.type.startsWith("image/"))return;if(file.size>3*1024*1024){PrimesupaToast.alert("Please choose an image smaller than 3 MB.");return;}activeFile=file;activeImage=true;if(window.PrimesupaStudio)window.PrimesupaStudio.transparent=false;document.querySelector("#imageStudioFileName").textContent=file.name||"Attached image";const url=URL.createObjectURL(file),image=new Image();image.onload=()=>{const scale=Math.min(1,1800/Math.max(image.naturalWidth,image.naturalHeight)),source=document.createElement("canvas");source.width=Math.max(1,Math.round(image.naturalWidth*scale));source.height=Math.max(1,Math.round(image.naturalHeight*scale));source.getContext("2d").drawImage(image,0,0,source.width,source.height);originalImage=new Image();originalImage.onload=()=>{imageRotation=0;imageFlip=false;imageGray=false;imageBrightness=100;imageContrast=100;imageSaturation=100;imageFilter="none";document.querySelector("#imageBrightness").value="100";document.querySelector("#imageContrast").value="100";document.querySelector("#imageSaturation").value="100";document.querySelector("#imageFilter").value="none";redrawImage();imageHistory=[imageCanvas.toDataURL("image/webp",.82)];imageHistoryIndex=0;updateImageHistoryControls();document.querySelector("#imageStudioEmpty").hidden=true;imageEditorPane.hidden=false;document.querySelector("#saveEditedFile").disabled=false;document.querySelector("#attachEditedImage").disabled=false;URL.revokeObjectURL(url);};originalImage.src=source.toDataURL("image/png");};image.onerror=()=>{URL.revokeObjectURL(url);PrimesupaToast.alert("This image could not be opened.");};image.src=url;showImageStudio();}
async function openImageStudioFromAttachment(attachment){try{const blob=await(await fetch(attachment.data)).blob();loadImageIntoStudio(new File([blob],attachment.name||"chat-image.png",{type:attachment.mimeType||blob.type||"image/png"}));}catch(_){PrimesupaToast.show("This image could not be opened in Image Studio.",{type:"error"});}}
const attachMenu=document.querySelector("#attachMenu"),attachTrigger=document.querySelector("#openFileEditor");
function closeAttachMenu(){attachMenu.hidden=true;attachTrigger.setAttribute("aria-expanded","false");}
attachTrigger.addEventListener("click",event=>{event.stopPropagation();attachMenu.hidden=!attachMenu.hidden;attachTrigger.setAttribute("aria-expanded",String(!attachMenu.hidden));});
document.querySelector("#chooseLocalFile").addEventListener("click",()=>{closeAttachMenu();filePickerPurpose="composer";filePicker.multiple=true;filePicker.click();});
document.querySelector("#chooseImageStudio").addEventListener("click",()=>{closeAttachMenu();showImageStudio();});
document.addEventListener("click",event=>{if(!event.target.closest(".attach-menu-wrap"))closeAttachMenu();});
document.addEventListener("keydown",event=>{if(event.key==="Escape")closeAttachMenu();});
filePicker.addEventListener("change",async()=>{
  const files=Array.from(filePicker.files||[]);
  if(!files.length)return;
  if(filePickerPurpose==="composer"){
    await addPendingFiles(files);
    filePicker.value="";
    return;
  }
  const file=files[0];
  if(file.size>3*1024*1024){PrimesupaToast.alert("Please choose a file smaller than 3 MB.");filePicker.value="";return;}
  activeFile=file;
  if(file.type.startsWith("image/")){loadImageIntoStudio(file);filePicker.value="";return;}
  if(/^(text\/|application\/(json|xml|javascript))/.test(file.type)||/\.(txt|md|json|csv|xml|html|css|js|jsx|ts|tsx|java|py|sql|yml|yaml|toml|log|properties|sh|c|h|cpp|cs|go|rs|php|rb)$/i.test(file.name)){
    textFileEditor.value=await file.text();activeImage=false;document.querySelector("#fileEditorTitle").textContent=file.name;document.querySelector("#sendFileToAI").hidden=false;showFileEditor();
  }else{PrimesupaToast.alert("Primesupa can edit text files and common images (PNG, JPG, WebP, GIF).");filePicker.value="";}
});
document.querySelector("#closeFileEditor").addEventListener("click",closeFileEditor);document.querySelector("#closeImageStudio").addEventListener("click",closeImageStudio);document.querySelector("#openImageStudio").addEventListener("click",showImageStudio);
function openImageStudioFilePicker(){filePickerPurpose="studio";filePicker.multiple=false;filePicker.click();}
document.querySelector("#imageStudioOpenFile").addEventListener("click",openImageStudioFilePicker);document.querySelector("#imageStudioEmptyChoose").addEventListener("click",openImageStudioFilePicker);
document.querySelector("#rotateImageLeft").addEventListener("click",()=>{imageRotation-=90;redrawImage();captureImageHistory();});document.querySelector("#rotateImageRight").addEventListener("click",()=>{imageRotation+=90;redrawImage();captureImageHistory();});document.querySelector("#flipImage").addEventListener("click",()=>{imageFlip=!imageFlip;redrawImage();captureImageHistory();});
document.querySelector("#imageFilter").addEventListener("change",event=>{imageFilter=event.target.value;redrawImage();captureImageHistory();});
for(const id of ["imageBrightness","imageContrast","imageSaturation"]){const control=document.querySelector("#"+id);control.addEventListener("input",event=>{if(id==="imageBrightness")imageBrightness=Number(event.target.value);if(id==="imageContrast")imageContrast=Number(event.target.value);if(id==="imageSaturation")imageSaturation=Number(event.target.value);redrawImage();});control.addEventListener("change",captureImageHistory);}
document.querySelector("#undoImage").addEventListener("click",()=>{if(imageHistoryIndex>0)restoreImageSnapshot(--imageHistoryIndex);});document.querySelector("#redoImage").addEventListener("click",()=>{if(imageHistoryIndex<imageHistory.length-1)restoreImageSnapshot(++imageHistoryIndex);});
document.querySelector("#resetImage").addEventListener("click",()=>{if(!imageHistory.length)return;restoreImageSnapshot(0);imageHistory=[imageHistory[0]];imageHistoryIndex=0;});
document.querySelector("#cropImage").addEventListener("click",()=>{if(!imageCanvas.width||!imageCanvas.height)return;const ratioText=document.querySelector("#imageCropRatio").value;let ratio=imageCanvas.width/imageCanvas.height;if(ratioText!=="free"){const[w,h]=ratioText.split(":").map(Number);ratio=w/h;}let width=imageCanvas.width,height=imageCanvas.height;if(width/height>ratio)width=Math.round(height*ratio);else height=Math.round(width/ratio);const left=Math.floor((imageCanvas.width-width)/2),top=Math.floor((imageCanvas.height-height)/2),crop=document.createElement("canvas");crop.width=width;crop.height=height;crop.getContext("2d").drawImage(imageCanvas,left,top,width,height,0,0,width,height);const cropped=new Image();cropped.onload=()=>{originalImage=cropped;imageRotation=0;imageFlip=false;imageBrightness=100;imageContrast=100;imageSaturation=100;imageFilter="none";redrawImage();captureImageHistory();};cropped.src=crop.toDataURL("image/png");});
/* The editor's drawing tools (image-studio-tools.js) work on the visible canvas and hand the result back here, so every tool shares the same undo history. */
window.PrimesupaStudio={canvas:imageCanvas,ready:()=>Boolean(originalImage&&imageCanvas.width),
  commit(source){return new Promise(resolve=>{const image=new Image();image.onload=()=>{originalImage=image;imageRotation=0;imageFlip=false;imageBrightness=100;imageContrast=100;imageSaturation=100;imageFilter="none";document.querySelector("#imageBrightness").value="100";document.querySelector("#imageContrast").value="100";document.querySelector("#imageSaturation").value="100";document.querySelector("#imageFilter").value="none";redrawImage();captureImageHistory();resolve(true);};image.onerror=()=>resolve(false);image.src=source.toDataURL("image/png");});},
  fileName:()=>activeFile?.name||"image",pendingPrompt:null,takePrompt(){const p=this.pendingPrompt;this.pendingPrompt=null;return p;}};
document.querySelector("#saveEditedFile").addEventListener("click",()=>{if(!activeImage)return;imageCanvas.toBlob(blob=>{if(blob)saveBlobAs(blob,(activeFile?.name.replace(/\.[^.]+$/,"")||"edited-image")+".png","image/png");},"image/png");});
document.querySelector("#saveTextFile").addEventListener("click",()=>{if(!activeFile)return;const type=activeFile.type||"text/plain";saveBlobAs(new Blob([textFileEditor.value],{type}),activeFile.name,type.split(";")[0]);});
const MAX_PENDING_ATTACHMENTS=5;
const MAX_ATTACHMENT_FILE_BYTES=3*1024*1024;
const MAX_ATTACHMENT_TOTAL_BYTES=3*1024*1024;
const MAX_PDF_FILE_BYTES=10*1024*1024;
const MAX_PDF_ATTACHMENTS=3;
const MAX_PDF_TOTAL_BYTES=30*1024*1024;
const SUPPORTED_IMAGE_MIMES=new Set(["image/png","image/jpeg","image/webp","image/gif"]);
const SUPPORTED_TEXT_EXTENSIONS=new Set(["txt","md","json","csv","xml","html","css","js","jsx","ts","tsx","java","py","sql","yml","yaml","toml","log","properties","sh","c","h","cpp","cs","go","rs","php","rb"]);
function attachmentExtension(name){return String(name||"").toLowerCase().split(".").pop();}
function attachmentIsPdf(file){return String(file.name||"").toLowerCase().endsWith(".pdf")||String(file.type||"").toLowerCase()==="application/pdf";}
function formatFileSize(bytes){const size=Math.max(0,Number(bytes)||0);return size>=1024*1024?(size/(1024*1024)).toFixed(1)+" MB":Math.max(1,Math.round(size/1024))+" KB";}
function attachmentIsImage(file){return SUPPORTED_IMAGE_MIMES.has(String(file.type||"").toLowerCase());}
function attachmentIsText(file){const mime=String(file.type||"").toLowerCase();return mime.startsWith("text/")||["application/json","application/xml","application/javascript"].includes(mime)||SUPPORTED_TEXT_EXTENSIONS.has(attachmentExtension(file.name));}
function readAttachmentDataUrl(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||""));reader.onerror=()=>reject(new Error("Could not read "+file.name));reader.readAsDataURL(file);});}
function updateAttachmentStatus(messages=[]){
  const status=document.querySelector("#attachmentStatus");if(!status)return;
  status.textContent=messages.join(" · ");status.hidden=!messages.length;
}
const liveAttachmentIds=new Set();
async function addPendingFiles(files,options={}){
  const errors=[];let added=0;
  if(options.replaceLive)pendingAttachments=pendingAttachments.filter(item=>!liveAttachmentIds.has(item.id));
  for(const file of Array.from(files||[])){
    if(pendingAttachments.length>=MAX_PENDING_ATTACHMENTS){errors.push("You can attach up to 5 files per message.");continue;}
    let pdfHeader=false;
    try{const header=new Uint8Array(await file.slice(0,5).arrayBuffer());pdfHeader=header.length===5&&String.fromCharCode(...header)==="%PDF-";}catch(_){}
    const declaredPdf=attachmentIsPdf(file),pdf=pdfHeader||declaredPdf,image=attachmentIsImage(file),text=attachmentIsText(file);
    if(pdf&&!pdfHeader){errors.push((file.name||"This file")+" does not contain a valid PDF header.");continue;}
    if(!pdf&&!image&&!text){errors.push((file.name||"This file")+" isn't supported yet. Choose a PDF, image or text file.");continue;}
    if(pdf){
      if(file.size>MAX_PDF_FILE_BYTES){errors.push((file.name||"This PDF")+" is larger than 10 MB.");continue;}
      const pdfCount=pendingAttachments.filter(item=>item.mimeType==="application/pdf").length;
      const pdfBytes=pendingAttachments.filter(item=>item.mimeType==="application/pdf").reduce((sum,item)=>sum+(Number(item.size)||0),0);
      if(pdfCount>=MAX_PDF_ATTACHMENTS){errors.push("You can attach up to 3 PDFs per message.");continue;}
      if(pdfBytes+file.size>MAX_PDF_TOTAL_BYTES){errors.push("PDF attachments must total 30 MB or less.");continue;}
      const rawName=file.name||"document";
      const pdfName=rawName.toLowerCase().endsWith(".pdf")?rawName:rawName.replace(/\.[^.]+$/,"")+".pdf";
      pendingAttachments.push({id:crypto.randomUUID(),name:pdfName,mimeType:"application/pdf",size:file.size,file});
      added++;
      continue;
    }
    if(file.size>MAX_ATTACHMENT_FILE_BYTES){errors.push((file.name||"This file")+" is larger than 3 MB.");continue;}
    const currentBytes=pendingAttachments.filter(item=>item.mimeType!=="application/pdf").reduce((sum,item)=>sum+(Number(item.size)||0),0);
    if(currentBytes+file.size>MAX_ATTACHMENT_TOTAL_BYTES){errors.push("Images and text attachments must total 3 MB or less.");continue;}
    try{
      const attachment={id:crypto.randomUUID(),name:file.name||"attachment",mimeType:image?file.type:(file.type||"text/plain"),size:file.size};
      if(image)attachment.data=await readAttachmentDataUrl(file);
      else attachment.text=(await file.text()).slice(0,10000);
      pendingAttachments.push(attachment);
      added++;
      if(options.live&&image)liveAttachmentIds.add(attachment.id);
    }catch(_){errors.push("Could not read "+(file.name||"this file")+".");}
  }
  updatePendingAttachment();
  updateAttachmentStatus(errors);
  input.focus();
  return added;
}
function updatePendingAttachment(){
  const wrap=document.querySelector("#pendingAttachment"),list=document.querySelector("#pendingAttachmentList");
  if(!wrap||!list)return;
  wrap.hidden=!pendingAttachments.length;list.replaceChildren();
  pendingAttachments.forEach((attachment,index)=>{
    const chip=document.createElement("div");chip.className="pending-attachment-chip";
    if(attachment.data&&String(attachment.mimeType||"").startsWith("image/")){
      const preview=document.createElement("img");preview.src=attachment.data;preview.alt="";if(index===0)preview.id="pendingAttachmentPreview";chip.append(preview);
    }else if(attachment.mimeType==="application/pdf"){
      const icon=document.createElement("span");icon.className="pending-attachment-pdf-icon";icon.textContent="PDF";chip.append(icon);
    }else{
      const icon=document.createElement("span");icon.className="pending-attachment-file-icon";
      icon.textContent=/\.(java|js|jsx|ts|tsx|py|sql|css|html|xml|json|yml|yaml|sh|c|h|cpp|cs|go|rs|php|rb)$/i.test(attachment.name)?"</>":"▤";chip.append(icon);
    }
    const name=document.createElement("b");name.textContent=attachment.name;if(index===0)name.id="pendingAttachmentName";chip.append(name);
    if(attachment.mimeType==="application/pdf"){const size=document.createElement("small");size.className="pending-attachment-size";size.textContent=formatFileSize(attachment.size);chip.append(size);}
    const remove=document.createElement("button");remove.type="button";remove.className="pending-attachment-remove";remove.textContent="×";remove.setAttribute("aria-label","Remove "+attachment.name);remove.title="Remove file";
    if(index===0)remove.id="removePendingAttachment";
    remove.addEventListener("click",()=>{pendingAttachments=pendingAttachments.filter(item=>item.id!==attachment.id);updatePendingAttachment();input.focus();});
    chip.append(remove);list.append(chip);
  });
  updateSendButtonState();
}
input.addEventListener("paste",async event=>{
  const items=Array.from(event.clipboardData?.items||[]);
  const files=items.filter(item=>item.kind==="file").map(item=>item.getAsFile()).filter(Boolean);
  if(!files.length)return;
  event.preventDefault();
  const supported=[];
  for(const file of files){
    let pdfHeader=false;
    try{const header=new Uint8Array(await file.slice(0,5).arrayBuffer());pdfHeader=header.length===5&&String.fromCharCode(...header)==="%PDF-";}catch(_){}
    if(pdfHeader||attachmentIsPdf(file)||attachmentIsText(file)){supported.push(file);continue;}
    if(attachmentIsImage(file)){
      try{
        const bitmap=await createImageBitmap(file),canvas=document.createElement("canvas");
        canvas.width=bitmap.width;canvas.height=bitmap.height;canvas.getContext("2d").drawImage(bitmap,0,0);bitmap.close();
        const png=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
        supported.push(new File([png||file],"pasted-image-"+Date.now()+".png",{type:png?"image/png":(file.type||"image/png")}));
      }catch(_){supported.push(new File([file],"pasted-image-"+Date.now()+".png",{type:file.type||"image/png"}));}
    }else supported.push(file);
  }
  await addPendingFiles(supported);
});
const dropOverlay=document.querySelector("#dropOverlay");
// Keep the drag surface outside the app shell so it can never participate in its flex/grid layout.
if(dropOverlay&&dropOverlay.parentElement!==document.body)document.body.appendChild(dropOverlay);
let fileDragDepth=0,dropOverlayHideTimer=null;
function dragContainsFiles(event){const transfer=event.dataTransfer;if(!transfer)return false;const hasFilesType=Array.from(transfer.types||[]).some(type=>String(type).toLowerCase()==="files");const items=Array.from(transfer.items||[]);return hasFilesType&&(items.some(item=>item.kind==="file")||Array.from(transfer.files||[]).length>0);}
function touchDevice(){return window.matchMedia("(pointer: coarse)").matches;}
function showDropOverlay(){
  if(!dropOverlay||touchDevice())return;
  window.clearTimeout(dropOverlayHideTimer);dropOverlay.hidden=false;dropOverlay.classList.remove("is-dropping");
  dropOverlay.setAttribute("aria-hidden","false");
  requestAnimationFrame(()=>dropOverlay.classList.add("is-visible"));
}
function hideDropOverlay(){
  if(!dropOverlay)return;
  dropOverlay.classList.remove("is-visible","is-dropping");dropOverlay.setAttribute("aria-hidden","true");
  window.clearTimeout(dropOverlayHideTimer);
  if(touchDevice()){dropOverlay.hidden=true;return;}
  dropOverlayHideTimer=window.setTimeout(()=>{if(!dropOverlay.classList.contains("is-visible"))dropOverlay.hidden=true;},160);
}
function animateDropOverlayAway(){
  if(!dropOverlay)return;
  const composer=document.querySelector(".composer"),source=dropOverlay.querySelector(".drop-file-cluster");
  if(composer&&source){
    const from=source.getBoundingClientRect(),to=composer.getBoundingClientRect();
    dropOverlay.style.setProperty("--drop-x",(to.left+to.width/2-from.left-from.width/2)+"px");
    dropOverlay.style.setProperty("--drop-y",(to.top+to.height/2-from.top-from.height/2)+"px");
  }
  dropOverlay.classList.add("is-dropping");
  window.setTimeout(hideDropOverlay,200);
}
window.addEventListener("dragenter",event=>{
  if(touchDevice()){fileDragDepth=0;hideDropOverlay();return;}
  if(!dragContainsFiles(event))return;
  event.preventDefault();fileDragDepth++;showDropOverlay();
});
window.addEventListener("dragover",event=>{
  if(touchDevice()){fileDragDepth=0;hideDropOverlay();return;}
  if(!dragContainsFiles(event))return;
  event.preventDefault();if(event.dataTransfer)event.dataTransfer.dropEffect="copy";
});
window.addEventListener("dragleave",event=>{
  if(touchDevice()){fileDragDepth=0;hideDropOverlay();return;}
  if(!dragContainsFiles(event))return;
  event.preventDefault();fileDragDepth=Math.max(0,fileDragDepth-1);
  if(event.relatedTarget===null||fileDragDepth===0){fileDragDepth=0;hideDropOverlay();}
});
window.addEventListener("drop",event=>{
  if(touchDevice()){fileDragDepth=0;hideDropOverlay();return;}
  if(!dragContainsFiles(event))return;
  event.preventDefault();const files=Array.from(event.dataTransfer?.files||[]);
  fileDragDepth=0;animateDropOverlayAway();if(files.length)addPendingFiles(files);
});
window.addEventListener("keydown",event=>{
  if(event.key==="Escape"&&dropOverlay&&!dropOverlay.hidden){fileDragDepth=0;hideDropOverlay();}
},true);
document.querySelector("#sendFileToAI").addEventListener("click",()=>{const fileText=textFileEditor.value.slice(0,10000),prompt="Please read and help me with this file: "+activeFile.name+"\n\n<FILE CONTENT>\n"+fileText+"\n</FILE CONTENT>";closeFileEditor();submit(prompt);});
document.querySelector("#attachEditedImage").addEventListener("click",()=>{
  if(!originalImage||!imageCanvas.width)return;
  imageCanvas.toBlob(async blob=>{
    if(!blob)return;
    const png=window.PrimesupaStudio.transparent===true;
    const name=(activeFile?.name||"image").replace(/\.[^.]+$/,"")+(png?"-edited.png":"-edited.jpg");
    await addPendingFiles([new File([blob],name,{type:png?"image/png":"image/jpeg"})]);
    closeImageStudio();input.focus();input.placeholder="Ask Primesupa about this image…";
    const studioPrompt=window.PrimesupaStudio.takePrompt();if(studioPrompt&&studioPrompt.text){input.value=studioPrompt.text;resizeInput();updateSendButtonState();form.requestSubmit();}
  },window.PrimesupaStudio.transparent===true?"image/png":"image/jpeg",.86);
});
imageStudio.addEventListener("click",event=>{if(event.target===imageStudio)closeImageStudio();});document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!imageStudio.hidden)closeImageStudio();});

/* Keep keyboard focus inside the active modal surface and make Escape consistent. */
(() => {
  const layers = [
    { root: "#chatDialog", panel: ".chat-dialog-panel", close: "#chatDialogCancel" },
    { root: "#profileDialog", panel: ".profile-dialog-panel", close: "#profileCancel" },
    { root: "#accountPanel", panel: ".account-panel-card", close: "#accountPanelClose" },
    { root: "#imageStudio", panel: ".studio-dialog", close: "#closeImageStudio" },
    { root: "#fileEditor", panel: ".file-editor-dialog", close: "#closeFileEditor" },
    { root: "#commandPalette", panel: ".command-dialog", close: "#commandBackdrop" }
  ];
  document.addEventListener("keydown", event => {
    const layer = layers.find(item => {
      const root = document.querySelector(item.root);
      return root && !root.hidden;
    });
    if (!layer) return;
    const panel = document.querySelector(layer.root + " " + layer.panel);
    if (!panel) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopImmediatePropagation();
      document.querySelector(layer.close)?.click();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = [...panel.querySelectorAll(
      'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),iframe,[tabindex]:not([tabindex="-1"])'
    )].filter(element => element.getClientRects().length && !element.closest("[hidden]"));
    if (!focusable.length) {
      event.preventDefault();
      panel.setAttribute("tabindex", "-1");
      panel.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
      event.preventDefault();
      first.focus();
    }
  }, true);
})();


/* Authentication bootstrap: chat tools remain covered until the server confirms an account. */
(() => {
  const screen=document.querySelector("#authScreen"),form=document.querySelector("#authForm");
  const heading=document.querySelector("#authHeading"),intro=document.querySelector("#authIntro");
  const nameWrap=document.querySelector("#authNameWrap"),emailInput=document.querySelector("#authEmail");
  const emailField=document.querySelector("#authEmailField");
  const passwordField=document.querySelector("#authPasswordField");
  const passwordInput=document.querySelector("#authPassword"),submitButton=document.querySelector("#authSubmit");
  const authTabs=document.querySelector(".auth-tabs"),loginTab=document.querySelector("#authLoginTab"),signupTab=document.querySelector("#authSignupTab");
  const authNameInput=document.querySelector("#authName"),capsLockHint=document.querySelector("#authCapsLockHint");
  let pendingGoogle=false;
  const errorBox=document.querySelector("#authError"),googleError=document.querySelector("#googleError"),switchButton=document.querySelector("#authSwitch");
  const switchRow=switchButton.closest(".auth-switch");
  const emailError=document.querySelector("#authEmailError"),passwordError=document.querySelector("#authPasswordError");
  const passwordToggle=document.querySelector("#togglePassword"),captchaStatus=document.querySelector("#captchaStatus");
  const switchText=document.querySelector("#authSwitchText"),googleHost=document.querySelector("#googleSignIn");
  const googleUnavailable=document.querySelector("#googleUnavailable"),divider=document.querySelector("#authDivider");
  const oauthHost=document.querySelector("#oauthProviders"),oauthLinks=[...document.querySelectorAll("[data-oauth-provider]")];
  const oauthError=document.querySelector("#oauthError");
  const authQuery=new URLSearchParams(window.location.search),oauthErrorCode=authQuery.get("auth_error");
  if(oauthErrorCode){
    if(oauthError){
      oauthError.textContent=oauthErrorCode==="no_verified_email"
        ?"Your GitHub/Discord account has no verified email. Verify it there and try again."
        :"Sign-in was cancelled or failed. Please try again.";
      oauthError.hidden=false;
    }
    authQuery.delete("auth_error");
    const remainingQuery=authQuery.toString();
    history.replaceState(history.state,"",window.location.pathname+(remainingQuery?"?"+remainingQuery:"")+window.location.hash);
  }
  const captchaContainer=document.querySelector("#authTurnstile");
  const captchaRetry=document.querySelector("#captchaRetry");
  let turnstileWidgetId=null,turnstileLoadFailed=false;
  const authLoading=document.querySelector("#authLoading");
  const authLoadingTitle=document.querySelector("#authLoadingTitle");
  const authLoadingMessage=document.querySelector("#authLoadingMessage");
  form.noValidate=true;
  const captchaMount=document.querySelector("#captchaMount"),resetEmailInput=document.querySelector("#authResetEmail");
  const resetEmailSuggestion=document.querySelector("#authResetEmailSuggestion");
  const verifyPanel=document.querySelector("#authVerifyPanel"),verifyForm=document.querySelector("#authVerifyForm");
  const verifyCode=document.querySelector("#authVerifyCode"),verifyMessage=document.querySelector("#authVerifyMessage");
  const resetPanel=document.querySelector("#authResetPanel"),resetRequestForm=document.querySelector("#authResetRequestForm");
  const resetConfirmForm=document.querySelector("#authResetConfirmForm"),resetCode=document.querySelector("#authResetCode");
  const newPassword=document.querySelector("#authNewPassword"),confirmPassword=document.querySelector("#authConfirmPassword");
  const newPasswordControl=newPassword?.closest(".auth-reset-password-control");
  const confirmPasswordControl=document.querySelector("#authConfirmPasswordControl");
  const confirmPasswordHint=document.querySelector("#authConfirmPasswordHint");
  const resetSubmit=document.querySelector("#authResetSubmit"),resetMessage=document.querySelector("#authResetMessage");
  const resetDelivery=document.querySelector("#authResetDelivery"),resetSentTo=document.querySelector("#authResetSentTo");
  const resetResendButton=document.querySelector("#authResetResend"),resetDifferentEmail=document.querySelector("#authResetDifferentEmail");
  const forgotButton=document.querySelector("#forgotPasswordButton"),resendExistingButton=document.querySelector("#resendExistingButton");
  let pendingEmail="",resetResendUntil=0,resetResendTimer=null;
  function setAuthMessage(element,message,state="info"){
    if(!element)return;
    element.textContent=message;
    element.dataset.state=state;
  }
  function maskRecoveryEmail(value){
    const [local,domain]=String(value||"").split("@");
    return local&&domain?local.charAt(0)+"•••@"+domain:"your email address";
  }
  const commonEmailDomainCorrections={"gmaic.com":"gmail.com","gmial.com":"gmail.com","gmai.com":"gmail.com","gmail.con":"gmail.com","gmail.co":"gmail.com","hotnail.com":"hotmail.com","hotmai.com":"hotmail.com","hotmail.con":"hotmail.com","yaho.com":"yahoo.com","yahoo.con":"yahoo.com","outlook.con":"outlook.com","outlok.com":"outlook.com"};
  function emailDomainSuggestion(value){
    const parts=String(value||"").trim().toLowerCase().split("@");
    if(parts.length!==2||!parts[0]||!parts[1])return "";
    const corrected=commonEmailDomainCorrections[parts[1]];
    return corrected?parts[0]+"@"+corrected:"";
  }
  function updateResetEmailSuggestion(){
    if(!resetEmailSuggestion)return "";
    const suggestion=emailDomainSuggestion(resetEmailInput.value);
    resetEmailSuggestion.replaceChildren();resetEmailSuggestion.hidden=!suggestion;
    if(suggestion){
      resetEmailSuggestion.append(document.createTextNode("Did you mean "));
      const accept=document.createElement("button");accept.type="button";accept.className="auth-email-suggestion-action";accept.textContent=suggestion;
      accept.addEventListener("click",()=>{resetEmailInput.value=suggestion;resetEmailInput.dispatchEvent(new Event("input",{bubbles:true}));resetEmailInput.focus();});
      resetEmailSuggestion.append(accept,document.createTextNode("? Check the address before continuing."));
    }
    return suggestion;
  }
  function updateResetPasswordFeedback(){
    const password=newPassword?.value||"",confirmation=confirmPassword?.value||"";
    const strongEnough=password.length>=12;
    const matches=Boolean(confirmation)&&password===confirmation&&strongEnough;
    const mismatch=Boolean(confirmation)&&password!==confirmation;
    if(newPasswordControl){
      newPasswordControl.dataset.passwordState=strongEnough?(matches?"valid":"typing"):(password?"typing":"idle");
    }
    if(confirmPasswordControl){
      confirmPasswordControl.dataset.passwordState=matches?"valid":mismatch?"invalid":confirmation?"typing":"idle";
    }
    if(confirmPasswordHint){
      confirmPasswordHint.textContent=matches?"Passwords match. You're all set.":mismatch?"Those passwords don't match yet.":confirmation?"Keep typing to confirm your password.":"Re-enter the password to confirm it.";
      confirmPasswordHint.dataset.state=matches?"success":mismatch?"error":"info";
    }
    if(resetSubmit)resetSubmit.disabled=!matches||!resetCode?.validity.valid;
    return matches;
  }
  function updateResetResendCooldown(){
    const remaining=Math.max(0,resetResendUntil-Date.now());
    resetResendButton.disabled=remaining>0;
    resetResendButton.textContent=remaining>0?"Resend code ("+Math.ceil(remaining/1000)+"s)":"Resend code";
    if(remaining===0&&resetResendTimer!==null){
      window.clearInterval(resetResendTimer);resetResendTimer=null;
    }
  }
  function startResetResendCooldown(){
    resetResendUntil=Date.now()+60000;
    if(resetResendTimer!==null)window.clearInterval(resetResendTimer);
    updateResetResendCooldown();
    resetResendTimer=window.setInterval(updateResetResendCooldown,250);
  }
  const profileDialog=document.querySelector("#profileDialog"),profileForm=document.querySelector("#profileForm");
  const profileNameInput=document.querySelector("#profileDisplayName"),profileError=document.querySelector("#profileError");
  const profileEmailValue=document.querySelector("#profileEmailValue"),profileRemovePhoto=document.querySelector("#profileRemovePhoto");
  const accountMenu=document.querySelector("#accountMenu"),accountMenuButton=document.querySelector("#accountMenuButton");
  const accountMenuBackdrop=document.querySelector("#accountMenuBackdrop"),accountHelpMenu=document.querySelector("#accountHelpMenu");
  document.body.append(accountMenuBackdrop,accountMenu,accountHelpMenu);
  const accountMenuShortcut=document.querySelector(".account-menu-shortcut");
  if(accountMenuShortcut){const isMac=/Mac|iPhone|iPad/.test(navigator.platform||"");accountMenuShortcut.textContent=isMac?"⌘⇧,":"Ctrl+Shift+,";}
  const accountPanel=document.querySelector("#accountPanel"),accountPanelContent=document.querySelector("#settingsContent"),settingsDialog=accountPanel.querySelector(".settings-dialog");
  const accountPanelTitle=document.querySelector("#settingsTitle"),settingsNav=document.querySelector("#settingsNav");
  const settingsSearch=document.querySelector("#settingsSearch"),settingsMobileBack=document.querySelector("#settingsMobileBack");
  const settingsVersionLabel=document.querySelector("#settingsVersion");
  fetch("/api/public-config",{credentials:"same-origin",cache:"no-store"}).then(response=>response.ok?response.json():null).then(publicConfig=>{
    if(settingsVersionLabel&&typeof publicConfig?.version==="string"&&publicConfig.version)settingsVersionLabel.textContent="Primesupa v"+publicConfig.version;
  }).catch(()=>{});
  let settingsPreviousHash="",settingsSectionView=false;
  const photoInput=document.querySelector("#profilePhotoInput"),photoPreview=document.querySelector("#profilePhotoPreview");
  const cropDialog=document.querySelector("#profileCropDialog"),cropCanvas=document.querySelector("#profileCropCanvas");
  const cropContext=cropCanvas.getContext("2d"),cropZoomInput=document.querySelector("#profileCropZoom");
  let cropSourceImage=null,cropObjectUrl="",cropZoom=1,cropOffsetX=0,cropOffsetY=0,cropPointers=new Map(),cropPinchDistance=0,cropPinchZoom=1,cropDragPoint=null;
  let config=null,csrfToken="",registerMode=false,captchaToken="",pendingPicture=null,googleAvailable=false,googleConfigured=false,githubEnabled=false,discordEnabled=false,googleCodeClient=null,googleBusy=false,turnstileAvailable=false,turnstileLoadPromise=null,authModeTransitionTimer=null;
  let authConfigReady=false;
  const authStartupStatus=document.querySelector("#authStartupStatus");
  const authStartupMessage=document.querySelector("#authStartupMessage");
  const authStartupRetry=document.querySelector("#authStartupRetry");
  const authConsent=document.querySelector("#authConsent");
  const termsAcceptedInput=document.querySelector("#authTermsAccepted");
  const privacyAcceptedInput=document.querySelector("#authPrivacyAccepted");
  const legalDocumentVersion="2026-12-17-revision-1";
  function setAuthStartupWaiting(waiting,showRetry=false){
    if(authStartupStatus)authStartupStatus.hidden=!waiting;
    if(authStartupMessage)authStartupMessage.textContent=showRetry
      ?"Still not available. Try again":"Primesupa is starting up. This usually takes under a minute.";
    if(authStartupRetry)authStartupRetry.hidden=!showRetry;
    if(authConsent)authConsent.hidden=waiting||!registerMode;
    if(form)form.hidden=waiting;
    if(switchRow)switchRow.hidden=waiting;
    if(submitButton)submitButton.disabled=waiting||!authConfigReady;
    if(switchButton)switchButton.disabled=waiting||!authConfigReady;
    if(googleHost)googleHost.hidden=waiting||registerMode||pendingGoogle||!googleAvailable;
    updateOAuthProviderVisibility(waiting);
    if(divider)divider.hidden=waiting||!((!registerMode&&!pendingGoogle&&googleAvailable)||(!pendingGoogle&&(githubEnabled||discordEnabled)));
    if(googleUnavailable&&waiting)googleUnavailable.hidden=true;
    if(googleError&&waiting)googleError.textContent="";
  }
  function updateOAuthProviderVisibility(waiting=false){
    let enabledCount=0;
    for(const link of oauthLinks){
      const provider=link.dataset.oauthProvider;
      const enabled=!waiting&&(provider==="github"?githubEnabled:provider==="discord"?discordEnabled:false);
      link.hidden=!enabled;
      if(enabled){link.setAttribute("href","/api/auth/"+provider+"/start");enabledCount++;}
      else link.removeAttribute("href");
    }
    if(oauthHost){oauthHost.hidden=waiting||enabledCount===0;oauthHost.classList.toggle("is-single-provider",enabledCount===1);}
    return enabledCount>0;
  }
  function delay(ms){return new Promise(resolve=>window.setTimeout(resolve,ms));}
  async function fetchAuthConfigWithRetry(){
    setAuthStartupWaiting(true,false);
    while(true){
      const deadline=Date.now()+60000;
      let payload=null;
      while(Date.now()<deadline){
        const requestStarted=Date.now();
        try{
          const response=await fetch("/api/auth/config",{credentials:"same-origin",cache:"no-store",signal:AbortSignal.timeout(2500)});
          payload=await response.json().catch(()=>({}));
          if(response.ok&&payload.ready===true&&payload.csrfToken)break;
        }catch(_){}
        const retryDelay=Math.max(0,3000-(Date.now()-requestStarted));
        if(Date.now()+retryDelay<deadline)await delay(retryDelay);
      }
      if(payload?.ready===true&&payload.csrfToken){
        authConfigReady=true;
        setAuthStartupWaiting(false);
        return payload;
      }
      setAuthStartupWaiting(true,true);
      await new Promise(resolve=>{if(authStartupRetry)authStartupRetry.addEventListener("click",resolve,{once:true});});
      setAuthStartupWaiting(true,false);
    }
  }
  function showAuthLoading(title,message){
    if(authLoadingTitle)authLoadingTitle.textContent=title;
    if(authLoadingMessage)authLoadingMessage.textContent=message;
    if(authLoading)authLoading.hidden=false;
  }
  function hideAuthLoading(){if(authLoading)authLoading.hidden=true;}
  function animateAuthCard(update,after=()=>{}){
    const card=document.querySelector("#authCard");
    if(!card||screen.hidden||window.matchMedia("(prefers-reduced-motion: reduce)").matches){update();after();return;}
    const start=card.getBoundingClientRect().height;
    card.style.height=start+"px";card.style.overflow="hidden";update();
    requestAnimationFrame(()=>{card.style.height=card.scrollHeight+"px";});
    let finished=false;
    const finish=()=>{
      card.style.height="auto";card.style.overflow="visible";
      if(!finished){finished=true;after();}
    };
    card.addEventListener("transitionend",event=>{if(event.propertyName==="height")finish();},{once:true});
    window.setTimeout(finish,290);
  }
  function scheduleTurnstileRender(){
    requestAnimationFrame(()=>window.setTimeout(()=>{
      if(captchaMount.hidden)return;
      if(turnstileAvailable)renderTurnstileWidget();
      else loadTurnstile().catch(()=>{
        turnstileLoadFailed=Boolean(config?.captchaEnabled&&config.turnstileSiteKey);
        captchaStatus.textContent=turnstileLoadFailed
          ?"Security check couldn't load. Turn off your ad blocker for this site or refresh."
          :"Security verification is not configured. Please try again later.";
        captchaRetry.hidden=!turnstileLoadFailed;submitButton.disabled=true;
      });
    },290));
  }
  function setMode(register,options={}){
    registerMode=Boolean(register);pendingGoogle=false;
    if(termsAcceptedInput)termsAcceptedInput.required=registerMode;
    if(privacyAcceptedInput)privacyAcceptedInput.required=registerMode;
    if(authConsent)authConsent.hidden=!registerMode||!authConfigReady;
    if(!registerMode){if(termsAcceptedInput)termsAcceptedInput.checked=false;if(privacyAcceptedInput)privacyAcceptedInput.checked=false;}
    captchaToken="";captchaRetry.hidden=true;captchaStatus.textContent="";
    if(turnstileWidgetId!==null&&window.turnstile){try{window.turnstile.reset(turnstileWidgetId);}catch(_){}}
    const modeHash=PrimesupaAuthMode.hashForMode(registerMode);
    if(options.history!==false&&window.location.hash!==modeHash)history.pushState({authMode:registerMode?"signup":"login"},"",modeHash);
    if(authTabs){
      authTabs.hidden=false;authTabs.dataset.mode=registerMode?"signup":"login";
      loginTab.classList.toggle("is-active",!registerMode);signupTab.classList.toggle("is-active",registerMode);
      loginTab.setAttribute("aria-selected",String(!registerMode));signupTab.setAttribute("aria-selected",String(registerMode));
    }
    form.dataset.mode=registerMode?"signup":"login";
    const nextHeading=registerMode?"Welcome to Primesupa":"Login to Primesupa";
    const nextIntro=registerMode
      ?"Enter your details to create a secure Primesupa account, or continue with a provider."
      :"Enter your email and password, or continue with a provider.";
    const modeLabels=[heading,intro,submitButton];
    const fadeModeLabels=authConfigReady&&!form.hidden&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches&&modeLabels.every(element=>typeof element.animate==="function");
    if(authModeTransitionTimer!==null){window.clearTimeout(authModeTransitionTimer);authModeTransitionTimer=null;}
    if(fadeModeLabels){
      modeLabels.forEach(element=>element.animate([{opacity:1,transform:"translateY(0)"},{opacity:0,transform:"translateY(3px)"}],{duration:90,easing:"ease-out",fill:"forwards"}));
      authModeTransitionTimer=window.setTimeout(()=>{
        heading.textContent=nextHeading;intro.textContent=nextIntro;submitButton.textContent=registerMode?"Create account":"Sign in";
        modeLabels.forEach(element=>element.animate([{opacity:0,transform:"translateY(3px)"},{opacity:1,transform:"translateY(0)"}],{duration:160,easing:"ease-out"}));
        authModeTransitionTimer=null;
      },90);
    }else{
      heading.textContent=nextHeading;intro.textContent=nextIntro;submitButton.textContent=registerMode?"Create account":"Sign in";
    }
    authNameInput.required=registerMode;
    passwordInput.autocomplete=registerMode?"new-password":"current-password";
    passwordInput.minLength=registerMode?12:1;
    emailField.hidden=false;passwordField.hidden=false;passwordInput.required=true;
    emailError.textContent="";passwordError.textContent="";errorBox.textContent="";
    passwordInput.type="password";passwordToggle.setAttribute("aria-label","Show password");passwordToggle.setAttribute("aria-pressed","false");
    forgotButton.hidden=registerMode;resendExistingButton.hidden=true;
    form.hidden=!authConfigReady;verifyPanel.hidden=true;resetPanel.hidden=true;
    if(switchRow)switchRow.hidden=!authConfigReady;
    if(switchText)switchText.textContent=registerMode?"Already have an account?":"Don't have an account yet?";
    switchButton.textContent=registerMode?"Sign in":"Create an account";switchButton.hidden=false;
    captchaMount.hidden=false;captchaMount.classList.remove("is-expanded");captchaMount.setAttribute("aria-hidden","true");captchaRetry.hidden=!turnstileLoadFailed;
    googleHost.hidden=pendingGoogle||!authConfigReady||!googleAvailable;
    updateOAuthProviderVisibility(!authConfigReady||pendingGoogle);
    divider.hidden=!authConfigReady||pendingGoogle||!(googleAvailable||githubEnabled||discordEnabled);
    googleUnavailable.hidden=registerMode||!config||googleAvailable||googleConfigured||githubEnabled||discordEnabled;
    if(registerMode)googleError.textContent="";
    submitButton.disabled=true;
    if(!turnstileAvailable&&config?.captchaEnabled&&config.turnstileSiteKey){
      captchaStatus.textContent=turnstileLoadFailed
        ?"Security check couldn't load. Turn off your ad blocker for this site or refresh."
        :"Loading security check…";
      if(!turnstileLoadFailed)loadTurnstile().catch(()=>{
        turnstileLoadFailed=true;captchaStatus.textContent="Security check couldn't load. Turn off your ad blocker for this site or refresh.";
        captchaRetry.hidden=false;submitButton.disabled=true;
      });
    }else if(turnstileAvailable){captchaStatus.textContent="";scheduleTurnstileRender();}
    else captchaStatus.textContent="Security verification is not configured. Please try again later.";
    if(options.focus)requestAnimationFrame(()=>{(registerMode?authNameInput:emailInput)?.focus();});
  }
  function captchaPayload(){return captchaToken;}
  function captchaLabel(){return registerMode?"Create account":"Sign in";}
  function renderTurnstileWidget(){
    if(!config?.captchaEnabled||!config.turnstileSiteKey||!turnstileAvailable||!captchaContainer||!window.turnstile)return;
    captchaMount.hidden=false;
    if(!captchaContainer.isConnected)return;
    if(turnstileWidgetId!==null)return;
    try{
      turnstileWidgetId=window.turnstile.render(captchaContainer,{
        sitekey:config.turnstileSiteKey,
        theme:root.dataset.theme==="light"?"light":"dark",
        size:"flexible",
        appearance:"interaction-only",
        "before-interactive-callback":()=>{captchaMount.hidden=false;captchaMount.classList.add("is-expanded");captchaMount.setAttribute("aria-hidden","false");},
        "after-interactive-callback":()=>captchaMount.classList.add("is-expanded"),
        language:"en",
        retry:"never",
        "refresh-expired":"manual",
        "refresh-timeout":"manual",
        "response-field":false,
        callback:token=>{
          captchaToken=typeof token==="string"?token:"";
          captchaStatus.textContent="";
          captchaRetry.hidden=true;
          captchaMount.classList.remove("is-expanded");captchaMount.setAttribute("aria-hidden","true");
          submitButton.disabled=!captchaToken;
          submitButton.textContent=registerMode?"Create account":"Sign in";submitButton.classList.toggle("is-captcha-pending",!captchaToken);
        },
        "expired-callback":()=>{
          captchaToken="";
          submitButton.disabled=true;
          submitButton.textContent=registerMode?"Create account":"Sign in";
          captchaStatus.textContent="Your security check expired. Please verify again.";
          captchaRetry.hidden=false;
          try{window.turnstile.reset(turnstileWidgetId);}catch(_){}
        },
        "error-callback":()=>{
          captchaToken="";
          submitButton.disabled=true;
          submitButton.textContent=registerMode?"Create account":"Sign in";
          captchaStatus.textContent="We couldn't verify your browser. Please retry the security check.";
          captchaRetry.hidden=false;
        },
        "timeout-callback":()=>{
          captchaToken="";
          submitButton.disabled=true;
          submitButton.textContent=registerMode?"Create account":"Sign in";
          captchaStatus.textContent="The security check timed out. Please try again.";
          captchaRetry.hidden=false;
        }
      });
    }catch(_){
      turnstileWidgetId=null;
      captchaToken="";
      submitButton.disabled=true;
      captchaStatus.textContent="Security verification couldn't load. Please retry.";
      captchaRetry.hidden=false;
    }
  }
  function resetCaptcha(){
    captchaToken="";
    captchaRetry.hidden=true;
    if(turnstileWidgetId!==null&&window.turnstile){
      try{window.turnstile.reset(turnstileWidgetId);}catch(_){}
    }
    captchaMount.hidden=false;captchaMount.classList.remove("is-expanded");captchaMount.setAttribute("aria-hidden","true");
    submitButton.disabled=true;submitButton.classList.add("is-captcha-pending");
    submitButton.textContent=registerMode?"Create account":"Sign in";
    if(turnstileAvailable)captchaStatus.textContent="";
    else if(turnstileLoadFailed)captchaStatus.textContent="Security check couldn't load. Turn off your ad blocker for this site or refresh.";
    captchaRetry.hidden=!turnstileLoadFailed;
  }
  async function loadTurnstile(){
    if(turnstileAvailable)return;
    if(!config?.captchaEnabled||!config.turnstileSiteKey)
      throw new Error("Security verification is not configured. Please try again later.");
    if(turnstileLoadPromise)return turnstileLoadPromise;
    turnstileLoadPromise=(async()=>{
      await loadExternalScript("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit","cloudflare-turnstile-api",false,8000);
      if(!window.turnstile||typeof window.turnstile.render!=="function")
        throw new Error("The security check did not initialise.");
      turnstileAvailable=true;turnstileLoadFailed=false;captchaStatus.textContent="";
      captchaRetry.hidden=true;
      scheduleTurnstileRender();
    })();
    try{await turnstileLoadPromise;}
    catch(error){turnstileLoadFailed=true;turnstileLoadPromise=null;throw error;}
  }
  captchaRetry.addEventListener("click",async()=>{
    captchaToken="";captchaRetry.hidden=true;captchaStatus.textContent="Loading security check…";
    submitButton.disabled=true;submitButton.textContent=registerMode?"Create account":"Sign in";
    if(turnstileWidgetId!==null&&window.turnstile){
      try{window.turnstile.reset(turnstileWidgetId);captchaStatus.textContent="";return;}catch(_){}
    }
    try{await loadTurnstile();}
    catch(_){captchaStatus.textContent="Security check couldn't load. Turn off your ad blocker for this site or refresh.";captchaRetry.hidden=false;}
  });
  function loadExternalScript(src,id,module=false,timeoutMs=8000){return new Promise((resolve,reject)=>{
    if(id==="cloudflare-turnstile-api"&&window.turnstile){resolve();return;}
    const existing=document.getElementById(id);
    if(existing){
      if(existing.dataset.loaded==="true"){resolve();return;}
      existing.remove();
    }
    const script=document.createElement("script");
    let settled=false;
    const finish=(error)=>{
      if(settled)return;settled=true;clearTimeout(timer);
      if(error){script.remove();reject(error);}else{script.dataset.loaded="true";resolve();}
    };
    const timer=setTimeout(()=>finish(new Error("External script timed out: "+id)),timeoutMs);
    script.id=id;script.src=src;script.async=true;if(module)script.type="module";else script.defer=true;
    script.onload=()=>finish();script.onerror=()=>finish(new Error("External script failed: "+id));
    document.head.append(script);
  });}
  async function authRequest(path,payload={}){let response;
    try{response=await fetch(path,{method:"POST",credentials:"same-origin",
      headers:{"Content-Type":"application/json","X-CSRF-Token":csrfToken,"X-Requested-With":"XmlHttpRequest"},body:JSON.stringify(payload),signal:AbortSignal.timeout(18000)});}
    catch(error){if(error.name==="TimeoutError"||error.name==="AbortError")throw new Error("The sign-in request timed out. Your account service may be busy. Please try again.");throw new Error("Could not reach the account service. Check your connection and try again.");}
    const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.message||data.error||"Authentication failed. Please try again.");return data;}
  function renderAvatar(container,picture,initials){
    if(!container)return;
    const fallback=()=>{
      container.replaceChildren();
      container.classList.add("has-initials");
      const label=document.createElement("span");
      label.className="profile-initials";
      label.textContent=(initials||"P").trim().charAt(0).toUpperCase()||"P";
      container.append(label);
    };
    container.replaceChildren();
    if(!picture){fallback();return;}
    container.classList.remove("has-initials");
    const image=document.createElement("img");
    image.alt="";
    image.decoding="async";
    image.loading="eager";
    image.addEventListener("error",()=>{if(image.parentElement===container)fallback();},{once:true});
    container.append(image);
    image.src=picture;
  }
  function renderSidebarAvatar(user){
    const initials=(user?.displayName||user?.email||"P").trim().charAt(0).toUpperCase()||"P";
    renderAvatar(document.querySelector("#sidebarAvatar"),user?.picture,initials);
  }
  function renderAccountMenuAvatar(user){
    const initials=(user?.displayName||user?.email||"P").trim().charAt(0).toUpperCase()||"P";
    renderAvatar(document.querySelector("#accountMenuAvatar"),user?.picture,initials);
  }
  function clearAuthHash(){
    if(window.location.hash==="#login"||window.location.hash==="#signup")history.replaceState(null,"",window.location.pathname+window.location.search);
  }
  function activateAccount(user,showGreeting=false,deferChatLoad=false){
    clearAuthHash();
    window.primesupaResetSessionExpiry?.();
    activeUser=user;
    draftStorageKey=DRAFT_STORE_KEY+":"+user.id;
    restoreDraft();
    activeStoreKey=CHAT_STORE_KEY+":"+user.id;savedChats=[];activeChatId=null;activeChatTitle="New chat";activeChatTitleSource="auto-first-message";activeChatMode="general";document.title="Primesupa — AI assistant";
    const firstName=(user.displayName||"there").trim().split(/\s+/)[0];
    document.querySelector("#greeting").textContent="Welcome back, "+firstName+".";
    conversationHistory=[];messages.replaceChildren();showWelcome();chatBootstrapPromise=Promise.resolve();screen.hidden=true;
    if(!deferChatLoad){chatBootstrapPromise=loadSavedChats().catch(error=>{savedChats=[];serverChatReady=false;renderChatHistory();showChatHistoryError();console.warn("Chat history unavailable:",error.message);});}
    if(showGreeting){
      const firstName=(user.displayName||"there").trim().split(/\s+/)[0];
      document.querySelector("#greeting").textContent="Welcome back, "+firstName+".";
      document.querySelector(".welcome-subtitle").textContent="What would you like to work on today?";
    }
    renderSidebarAvatar(user);updateAccountPill(user);
    const settingsRoute=window.location.hash.match(/^#settings\/(account|appearance|personalization|memory|data-controls|usage|privacy-legal)$/);
    if(settingsRoute)openAccountPanel(settingsRoute[1],{mobileView:true});
  }
  window.addEventListener("primesupa:session-expired",()=>{
    if(!activeUser)return;
    persistDraft();
    activeUser=null;savedChats=[];conversationHistory=[];messages.replaceChildren();
    document.querySelector("#accountMenu")?.setAttribute("hidden","");document.querySelector("#accountMenuBackdrop")?.setAttribute("hidden","");document.querySelector("#accountHelpMenu")?.setAttribute("hidden","");
    document.querySelector("#accountPanel")?.setAttribute("hidden","");
    document.querySelector("#profileDialog")?.setAttribute("hidden","");
    document.querySelector("#accountMenuButton")?.setAttribute("aria-expanded","false");document.querySelector("#accountMenuButton")?.classList.remove("is-open");document.body.classList.remove("account-sheet-open");
    document.querySelector("#accountMenuBackdrop")?.setAttribute("hidden","");
    document.body.classList.remove("account-menu-open","account-panel-open","profile-dialog-open");
    document.querySelector(".auth-account")?.remove();resetCaptcha();showAuthScreen();setMode(false);
    errorBox.textContent="Your session expired. Your unsent draft has been saved. Sign in again to continue.";
    emailInput.focus();
  });
  async function submitAuth(event){
    event.preventDefault();errorBox.textContent="";emailError.textContent="";passwordError.textContent="";resendExistingButton.hidden=true;
    if(!emailInput.validity.valid){emailError.textContent="Enter a valid email address.";emailInput.focus();return;}
    if(!passwordInput.value){passwordError.textContent="Enter your password.";passwordInput.focus();return;}
    if(registerMode&&passwordInput.value.length<12){passwordError.textContent="Use at least 12 characters.";passwordInput.focus();return;}
    if(registerMode&&(!termsAcceptedInput?.checked||!privacyAcceptedInput?.checked)){
      errorBox.textContent="Please read and accept both the Terms of Service and Privacy Policy before creating your account.";
      (termsAcceptedInput?.checked?privacyAcceptedInput:termsAcceptedInput)?.focus();return;
    }
    submitButton.disabled=true;submitButton.classList.remove("is-captcha-pending");submitButton.classList.add("is-busy");submitButton.textContent=registerMode?"Creating account…":"Signing in…";form.setAttribute("aria-busy","true");
    try{
      if(!config||!csrfToken)throw new Error("Account setup is still loading. Refresh the page and try again.");
      if(!config.captchaEnabled||!turnstileAvailable)throw new Error("Security check couldn't load. Turn off your ad blocker for this site or refresh.");
      const token=captchaPayload();
      if(!token)throw new Error("Please complete the security check before continuing.");
      const payload={email:emailInput.value.trim(),password:passwordInput.value,name:document.querySelector("#authName").value.trim(),captchaToken:token};
      if(registerMode)Object.assign(payload,{acceptTerms:termsAcceptedInput.checked,acceptPrivacy:privacyAcceptedInput.checked,termsVersion:legalDocumentVersion,privacyVersion:legalDocumentVersion});
      const result=await authRequest(registerMode?"/api/auth/register":"/api/auth/login",payload);
      passwordInput.value="";resetCaptcha();
      if(registerMode&&result.verificationRequired){
        pendingEmail=emailInput.value.trim();form.hidden=true;googleHost.hidden=true;oauthHost.hidden=true;divider.hidden=true;switchButton.hidden=true;if(switchRow)switchRow.hidden=true;
        verifyPanel.hidden=false;if(authTabs)authTabs.hidden=true;captchaMount.hidden=true;heading.textContent="Check your email";intro.textContent="Enter the six-digit code we sent to "+pendingEmail+".";
        setAuthMessage(verifyMessage,"The code expires in 10 minutes.","info");verifyCode.focus();return;
      }
      activateAccount(result.user,true);
    }catch(error){
      errorBox.textContent=error.message;resendExistingButton.hidden=!/verify your email/i.test(error.message);
      if(/timed out|could not reach the account service/i.test(error.message)){
        try{const check=await fetch("/api/auth/me",{credentials:"same-origin",cache:"no-store",signal:AbortSignal.timeout(7000)});const session=await check.json().catch(()=>({}));
          if(check.ok&&session.authenticated&&session.user){activateAccount(session.user,true);return;}}
        catch(_){}
      }
      resetCaptcha();
    }
    finally{hideAuthLoading();form.setAttribute("aria-busy","false");submitButton.classList.remove("is-busy");submitButton.disabled=!csrfToken||!config?.captchaEnabled||!turnstileAvailable||!captchaToken;submitButton.classList.toggle("is-captcha-pending",!captchaToken);submitButton.textContent=registerMode?"Create account":"Sign in";}
  }
  function setGoogleButtonBusy(busy,label){
    googleBusy=busy;
    const button=googleHost.querySelector("button");
    if(!button)return;
    button.disabled=busy;
    const text=button.querySelector("span");
    if(text)text.textContent=label||(busy?"Connecting to Google":"Continue with Google");
  }
  async function finishGoogleCode(response){
    if(!response?.code){
      setGoogleButtonBusy(false);
      if(response?.error)googleError.textContent="Google sign-in failed. Please try again or continue with email.";
      return;
    }
    setGoogleButtonBusy(true,"Connecting to Google…");
    showAuthLoading("Connecting your Google account","Exchanging your secure authorization code and verifying your Google identity.");
    try{
      const result=await authRequest("/api/auth/google/code",{code:response.code});
      resetCaptcha();activateAccount(result.user,true);
    }catch(error){
      googleError.textContent=error.message;
      setGoogleButtonBusy(false);
    }finally{hideAuthLoading();}
  }
  function googlePopupError(error){
    const type=String(error?.type||"").toLowerCase();
    setGoogleButtonBusy(false);
    if(type==="popup_closed"||type==="popup_closed_by_user"||type.includes("cancel"))return;
    googleError.textContent=type==="popup_failed_to_open"
      ?"Google's sign-in window was blocked. Allow pop-ups for this site and try again."
      :"Google sign-in could not start. Please try again or continue with email.";
  }
  function startGoogleSignIn(){
    googleError.textContent="";
    if(!googleAvailable||!googleCodeClient){
      googleError.textContent="Google sign-in is unavailable right now. Please use email instead.";return;
    }
    if(googleBusy)return;
    setGoogleButtonBusy(true,"Opening Google…");
    try{
      // requestCode() must run synchronously in this click handler to preserve popup activation.
      googleCodeClient.requestCode();
    }catch(error){
      setGoogleButtonBusy(false);
      googleError.textContent="Google's sign-in window could not open. Allow pop-ups for this site and try again.";
    }
  }
  function showAppLoading(title="Restoring your workspace",message="Checking your secure session and preparing Primesupa.") {
    const loader=document.querySelector("#appLoading");
    const titleNode=document.querySelector("#appLoadingTitle");
    const messageNode=document.querySelector("#appLoadingMessage");
    if(titleNode)titleNode.textContent=title;
    if(messageNode)messageNode.textContent=message;
    if(loader)loader.hidden=false;
  }
  function hideAppLoading(){const loader=document.querySelector("#appLoading");if(loader)loader.hidden=true;}
  let authEntrancePlayed=false;
  function showAuthScreen(){screen.hidden=false;if(authEntrancePlayed||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;authEntrancePlayed=true;screen.classList.add("is-entering");window.setTimeout(()=>screen.classList.remove("is-entering"),980);}
  async function initialize(){
    showAuthScreen();
    showAppLoading();
    const wakeTimer=window.setTimeout(()=>{
      const messageNode=document.querySelector("#appLoadingMessage");
      if(messageNode)messageNode.textContent="Server is waking up, this can take up to a minute.";
    },8000);
    setMode(PrimesupaAuthMode.modeFromHash(window.location.hash)==="signup",{history:false});
    submitButton.disabled=false;
    const fallbackGoogle=googleHost.querySelector("button");
    if(fallbackGoogle)fallbackGoogle.disabled=true;
    try{
      passwordToggle.addEventListener("click",()=>{
        const reveal=passwordInput.type==="password";
        passwordInput.type=reveal?"text":"password";
        passwordToggle.setAttribute("aria-label",reveal?"Hide password":"Show password");
        passwordToggle.setAttribute("aria-pressed",String(reveal));
        passwordInput.focus();
      });
      emailInput.addEventListener("input",()=>{emailError.textContent="";});
      passwordInput.addEventListener("input",()=>{passwordError.textContent="";});
      const updateCapsLock=event=>{if(capsLockHint)capsLockHint.hidden=!event.getModifierState?.("CapsLock");};
      passwordInput.addEventListener("keydown",updateCapsLock);passwordInput.addEventListener("keyup",updateCapsLock);passwordInput.addEventListener("blur",()=>{if(capsLockHint)capsLockHint.hidden=true;});
      emailInput.addEventListener("invalid",()=>{emailError.textContent="Enter a valid email address.";});
      passwordInput.addEventListener("invalid",()=>{passwordError.textContent=registerMode?"Use at least 12 characters.":"Enter your password.";});

      config=await fetchAuthConfigWithRetry();
      csrfToken=config.csrfToken||"";
      window.primesupaCsrfToken=csrfToken;
      if(!csrfToken)throw new Error("Secure sign-in could not initialise. Please refresh the page.");

      googleConfigured=Boolean(config.googleEnabled&&config.googleClientId);
      githubEnabled=Boolean(config.githubEnabled);
      discordEnabled=Boolean(config.discordEnabled);
      updateOAuthProviderVisibility(false);
      if(config.captchaEnabled&&config.turnstileSiteKey){
        loadTurnstile().catch(()=>{
          turnstileLoadFailed=true;
          captchaStatus.textContent="Security check couldn't load. Turn off your ad blocker for this site or refresh.";
          captchaRetry.hidden=false;
          submitButton.disabled=true;
        });
      }else{
        turnstileLoadFailed=false;
        captchaStatus.textContent="Security verification is not configured. Please try again later.";
        captchaRetry.hidden=true;
      }

      if(googleConfigured){
        try{
          await loadExternalScript("https://accounts.google.com/gsi/client?hl=en","google-identity-api",false,8000);
          if(!window.google?.accounts?.oauth2?.initCodeClient)throw new Error("Google OAuth popup sign-in did not initialise.");
          googleCodeClient=window.google.accounts.oauth2.initCodeClient({
            client_id:config.googleClientId,scope:"openid email profile",ux_mode:"popup",
            callback:finishGoogleCode,error_callback:googlePopupError
          });
          googleHost.replaceChildren();
          const googleButton=document.createElement("button");
          googleButton.type="button";googleButton.className="google-custom-button";
          googleButton.setAttribute("aria-label","Continue with Google");
          googleButton.innerHTML='<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.74 7.18l7.65 5.94c4.47-4.13 7.13-10.2 7.13-17.59Z"/><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.52 2.56 10.78l7.97-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.86l-7.65-5.94c-2.13 1.43-4.88 2.27-8.25 2.27-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/></svg><span>Continue with Google</span>';
          googleButton.addEventListener("click",startGoogleSignIn);
          googleHost.append(googleButton);
          googleAvailable=true;googleHost.hidden=false;divider.hidden=!(googleAvailable||githubEnabled||discordEnabled);googleUnavailable.hidden=true;googleError.textContent="";
        }catch(error){
          googleAvailable=false;googleCodeClient=null;googleHost.hidden=true;divider.hidden=!(githubEnabled||discordEnabled);googleError.textContent=githubEnabled||discordEnabled?"":"Google sign-in could not load. Check your browser settings or continue with email.";
          const button=googleHost.querySelector("button");
          if(button){button.disabled=true;button.querySelector("span")?.replaceChildren(document.createTextNode("Google sign-in unavailable"));}
          googleUnavailable.hidden=true;googleError.textContent="Google sign-in could not load. Check your browser settings or continue with email.";
        }
      }else{
        googleAvailable=false;googleHost.hidden=true;divider.hidden=!(githubEnabled||discordEnabled);googleError.textContent=githubEnabled||discordEnabled?"":"Google sign-in is not configured. Please continue with email.";
        if(fallbackGoogle){fallbackGoogle.disabled=true;fallbackGoogle.querySelector("span")?.replaceChildren(document.createTextNode("Google sign-in unavailable"));}
        googleUnavailable.hidden=true;googleError.textContent="Google sign-in is not configured. Please continue with email.";
      }

      const startupResult=await Startup.runStartup({
        timeoutMs:65000,
        checkSession:async()=>{
          const response=await Startup.fetchWithRetry(fetch,"/api/auth/me",{
            credentials:"same-origin",cache:"no-store"
          },10000,5,1000);
          if(response.status===401)return null;
          if(!response.ok)throw new Error("Session verification failed (HTTP "+response.status+").");
          const session=await response.json().catch(()=>({}));
          return session.authenticated&&session.user?session.user:null;
        },
        showApp:user=>activateAccount(user,false,true),
        loadChats:async()=>{
          await loadSavedChats();
        },
        showChatError:()=>{
          savedChats=[];serverChatReady=false;renderChatHistory();showChatHistoryError();
        },
        showSignIn:error=>{
          showAuthScreen();
          errorBox.textContent="";
          errorBox.dataset.state="";
          errorBox.setAttribute("role","alert");
          const hadSessionCookie=document.cookie.split(";").some(part=>part.trim()==="primesupa_session_hint=1");
          if(error&&hadSessionCookie){
            errorBox.textContent="We couldn't verify your session. Please sign in again.";
            errorBox.dataset.state="info";
            errorBox.setAttribute("role","status");
          }
        },
        hideLoader:hideAppLoading
      });
      if(startupResult==="ready"||startupResult==="chat-error")return;


    }catch(error){
      // Account configuration and third-party sign-in scripts are not required to
      // restore an existing first-party session. Re-check it before showing sign-in.
      try{
        const sessionResponse=await Startup.fetchWithRetry(fetch,"/api/auth/me",{
          credentials:"same-origin",cache:"no-store"
        },7000,2,500);
        const session=await sessionResponse.json().catch(()=>({}));
        if(sessionResponse.ok&&session.authenticated&&session.user){
          activateAccount(session.user,false,false);
          return;
        }
      }catch(_){}
      showAuthScreen();
      if(!authConfigReady){
        setAuthStartupWaiting(true,true);
      }else{
        errorBox.textContent=error.message||"Account setup is temporarily unavailable. Please try again.";
        submitButton.disabled=true;
      }
    }finally{
      window.clearTimeout(wakeTimer);
      hideAppLoading();
    }
  }
  let accountMenuCloseTimer=null,accountMenuTypeahead="",accountMenuTypeaheadTimer=null,accountSheetTouchStart=null,accountHelpTouchStart=null;
  accountMenu.inert=true;accountHelpMenu.inert=true;
  const accountMenuItems=()=>[...accountMenu.querySelectorAll(':scope > button[role="menuitem"]')].filter(item=>!item.hidden);
  function updateAccountPill(user=activeUser){
    const name=user?.displayName||"Your account",email=user?.email||"";
    const nameNode=document.querySelector("#sidebarProfileName"),emailNode=document.querySelector("#sidebarProfileEmail");
    if(nameNode){const small=nameNode.querySelector("small");nameNode.replaceChildren(document.createTextNode(name));if(small)nameNode.append(small);nameNode.title=name;}
    if(emailNode){emailNode.textContent=email||"Sign in to your account";emailNode.title=email||"";}
    accountMenuButton.setAttribute("aria-label",user?"Account menu for "+name:"Sign in");
    accountMenuButton.classList.toggle("is-guest",!user);
    document.querySelector("#accountMenuName").textContent=name;
    document.querySelector("#accountMenuName").title=name;
    document.querySelector("#accountMenuEmail").textContent=email;
    document.querySelector("#accountMenuEmail").title=email;
    document.querySelector("#accountMenuAvatar").replaceChildren();
    renderAccountMenuAvatar(user||{displayName:"P"});
    document.querySelector(".account-menu-logout-label").textContent="Log out "+name;
    const adminItem=document.querySelector("#adminDashboardMenuItem");
    if(adminItem)adminItem.hidden=!user||!["SUPER_ADMIN","ADMIN","SUPPORT","ANALYST"].includes(user.role);
  }
  function positionAccountMenu(){
    if(window.matchMedia("(max-width: 680px)").matches)return;
    const pill=accountMenuButton.getBoundingClientRect(),width=Math.min(300,Math.max(280,pill.width));
    accountMenu.style.width=width+"px";accountMenu.style.maxHeight="none";accountMenu.style.overflowY="visible";
    const naturalHeight=accountMenu.scrollHeight,availableHeight=Math.max(120,pill.top-16);
    if(naturalHeight>availableHeight){accountMenu.style.maxHeight=availableHeight+"px";accountMenu.style.overflowY="auto";}
    const height=Math.min(naturalHeight,availableHeight),left=Math.max(8,Math.min(window.innerWidth-width-8,pill.left));
    accountMenu.style.left=left+"px";accountMenu.style.top=Math.max(8,pill.top-height-8)+"px";accountMenu.style.bottom="auto";
    const help=accountMenu.querySelector('[data-account-action="help"]');
    if(help){
      const r=help.getBoundingClientRect(),subWidth=260;
      const subHeight=Math.min(accountHelpMenu.scrollHeight,Math.max(180,window.innerHeight-24));
      let x=left+width+8;if(x+subWidth>window.innerWidth-8)x=left-subWidth-8;
      const top=Math.max(8,Math.min(window.innerHeight-subHeight-8,r.top-8));
      accountHelpMenu.style.width=subWidth+"px";
      accountHelpMenu.style.maxHeight=subHeight+"px";
      accountHelpMenu.style.overflowY=accountHelpMenu.scrollHeight>subHeight?"auto":"visible";
      accountHelpMenu.style.left=Math.max(8,x)+"px";
      accountHelpMenu.style.top=top+"px";
      accountHelpMenu.style.bottom="auto";
    }
  }
  function closeHelpMenu(){
    accountHelpMenu.classList.remove("is-open");
    accountHelpMenu.inert=true;
    accountHelpMenu.hidden=true;
    accountMenu.querySelector('[data-account-action="help"]')?.setAttribute("aria-expanded","false");
  }
  function closeAccountMenu(restoreFocus=false){
    closeHelpMenu();
    if(accountMenuCloseTimer)clearTimeout(accountMenuCloseTimer);
    accountMenuCloseTimer=null;
    accountMenu.inert=true;accountHelpMenu.inert=true;
    accountMenu.hidden=true;
    accountMenu.classList.remove("is-open","is-closing");
    accountMenuButton.setAttribute("aria-expanded","false");accountMenuButton.classList.remove("is-open");
    accountMenuBackdrop.hidden=true;
    document.body.classList.remove("account-sheet-open");
    if(restoreFocus)accountMenuButton.focus();
  }
  function closeAccountOverlays(){
    closeAccountMenu(false);
    const drawerOpen=Boolean(appShell?.classList.contains("mobile-sidebar-open")||document.body.classList.contains("mobile-drawer-open"));
    if(drawerOpen)setSidebarState(false,false,false);
    appShell?.classList.remove("mobile-sidebar-open");
    document.body.classList.remove("mobile-drawer-open","account-menu-open","account-sheet-open");
    document.querySelector(".mobile-drawer-backdrop")?.classList.remove("is-open");
    document.body.style.overflow="";
  }
  function openAccountMenu(){
    if(!activeUser){showAuthScreen();return;}
    if(accountMenuCloseTimer)clearTimeout(accountMenuCloseTimer);
    updateAccountPill(activeUser);
    accountMenu.inert=false;accountHelpMenu.inert=true;
    accountMenu.hidden=false;accountMenu.classList.remove("is-closing");accountMenuBackdrop.hidden=!window.matchMedia("(max-width: 680px)").matches;
    accountMenuButton.setAttribute("aria-expanded","true");accountMenuButton.classList.add("is-open");
    if(window.matchMedia("(max-width: 680px)").matches)document.body.classList.add("account-sheet-open");
    requestAnimationFrame(()=>{positionAccountMenu();accountMenu.classList.add("is-open");accountMenu.querySelector('[data-account-action="account"]')?.focus();});
  }
  function openSettingsSection(section,focusTarget){openAccountPanel(section||"account",{focusTarget:focusTarget==="delete"?"delete":undefined,mobileView:true});}
  function runAccountAction(action){
    if(action==="help"){
      accountHelpMenu.classList.remove("is-open");
      accountHelpMenu.inert=false;
      accountHelpMenu.hidden=false;
      accountMenu.querySelector('[data-account-action="help"]')?.setAttribute("aria-expanded","true");
      positionAccountMenu();
      requestAnimationFrame(()=>{
        accountHelpMenu.classList.add("is-open");
        accountHelpMenu.querySelector(':scope > [role="menuitem"]')?.focus();
      });
      return;
    }
    if(action==="admin"){closeAccountMenu();window.location.assign("/admin.html");return;}
    if(action==="settings"||action==="account"){openAccountPanel("account",{mobileView:false});return;}
    if(action==="edit"){openAccountPanel("account",{focusTarget:"name"});return;}
    if(action==="memory"){openSettingsSection("memory");return;}
    if(action==="usage"){openSettingsSection("usage","usage");return;}
    if(action==="delete"){openAccountPanel("account",{focusTarget:"delete"});return;}
    if(action==="logout"){
      const logout=async()=>{closeAccountMenu();try{await authRequest("/api/auth/logout");activeUser=null;savedChats=[];conversationHistory=[];messages.replaceChildren();document.querySelector(".auth-account")?.remove();resetCaptcha();showAuthScreen();setMode(false);updateAccountPill(null);}catch(error){PrimesupaToast.alert(error.message);}};
      closeAccountMenu();
      if(input.value.trim())openChatDialog({title:"Log out with an unsent message?",description:"You have text in the composer that has not been sent. Log out anyway?",confirmLabel:"Log out",danger:false,onConfirm:logout,returnFocus:accountMenuButton});
      else logout();
    }
  }
  function focusMenuItem(index,items=accountMenuItems()){
    if(!items.length)return;
    items[(index+items.length)%items.length].focus();
  }
  function focusOutsideAccountMenu(backward){
    const selector='a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
    const focusable=[...document.querySelectorAll(selector)].filter(node=>node.getClientRects().length&&!node.closest("#accountMenu,#accountHelpMenu,#accountMenuBackdrop,[hidden],[inert]"));
    const index=focusable.indexOf(accountMenuButton);
    const target=focusable[index+(backward?-1:1)];
    closeAccountMenu(false);
    (target||accountMenuButton).focus();
  }
  accountMenuButton.addEventListener("click",()=>accountMenu.hidden?openAccountMenu():closeAccountMenu(true));
  accountMenu.addEventListener("click",event=>{
    const item=event.target.closest('[data-account-action]');
    if(item)runAccountAction(item.dataset.accountAction);
  });
  accountHelpMenu.addEventListener("click",event=>{
    if(event.target.closest("[data-help-back]")){closeHelpMenu();accountMenu.querySelector('[data-account-action="help"]')?.focus();return;}
    const item=event.target.closest("[data-help-action]");
    if(!item){if(event.target.closest("a[href]"))closeAccountMenu(false);return;}
    closeAccountMenu();
    if(item.dataset.helpAction==="shortcuts")openChatDialog({title:"Keyboard shortcuts",description:"Ctrl/⌘ + K — Open search\nCtrl/⌘ + Shift + , — Open Settings\nEnter — Send message\nShift + Enter — New line\nEsc — Close the current menu or dialog",confirmLabel:"Close",onConfirm:()=>{},returnFocus:accountMenuButton});
    else if(item.dataset.helpAction==="about")openChatDialog({title:"About Primesupa",description:"Primesupa is an AI assistant developed by Fleurbyte, with conversation, file tools and UML-focused software design support.",confirmLabel:"Close",onConfirm:()=>{},returnFocus:accountMenuButton});
  });
  accountMenuBackdrop.addEventListener("click",()=>closeAccountMenu(true));
  accountMenu.addEventListener("touchstart",event=>{const touch=event.touches[0];accountSheetTouchStart=touch&&accountMenu.scrollTop<=0?{x:touch.clientX,y:touch.clientY}:null;},{passive:true});
  accountMenu.addEventListener("touchend",event=>{const touch=event.changedTouches[0],start=accountSheetTouchStart;accountSheetTouchStart=null;if(window.matchMedia("(max-width:680px)").matches&&start&&touch&&touch.clientY-start.y>90&&Math.abs(touch.clientX-start.x)<55&&accountMenu.scrollTop<=0)closeAccountMenu(true);},{passive:true});
  accountHelpMenu.addEventListener("touchstart",event=>{const touch=event.touches[0];accountHelpTouchStart=touch&&accountHelpMenu.scrollTop<=0?{x:touch.clientX,y:touch.clientY}:null;},{passive:true});
  accountHelpMenu.addEventListener("touchend",event=>{const touch=event.changedTouches[0],start=accountHelpTouchStart;accountHelpTouchStart=null;if(window.matchMedia("(max-width:680px)").matches&&start&&touch&&touch.clientY-start.y>90&&Math.abs(touch.clientX-start.x)<55&&accountHelpMenu.scrollTop<=0){closeHelpMenu();accountMenu.querySelector('[data-account-action="help"]')?.focus();}},{passive:true});
  document.addEventListener("click",event=>{if(!accountMenu.hidden&&!event.target.closest("#accountMenu")&&!event.target.closest("#accountMenuButton")&&!event.target.closest("#accountHelpMenu"))closeAccountMenu();});
  document.addEventListener("keydown",event=>{
    if(accountMenu.hidden){
      if((event.ctrlKey||event.metaKey)&&event.shiftKey&&event.code==="Comma"){
        const target=event.target,tag=target?.tagName?.toLowerCase();
        if(tag==="input"||tag==="textarea"||target?.isContentEditable||target?.closest?.("#chatForm"))return;
        event.preventDefault();event.stopPropagation();if(activeUser&&accountPanel.hidden)openAccountPanel("account",{mobileView:false});
      }
      return;
    }
    const inHelp=!accountHelpMenu.hidden&&accountHelpMenu.contains(document.activeElement);
    const items=inHelp?[...accountHelpMenu.querySelectorAll(':scope > [role="menuitem"]')]:accountMenuItems();
    const index=items.indexOf(document.activeElement);
    if(event.key==="Escape"){
      event.preventDefault();event.stopPropagation();
      if(!accountHelpMenu.hidden){closeHelpMenu();accountMenu.querySelector('[data-account-action="help"]')?.focus();}
      else closeAccountMenu(true);
    }else if(event.key==="Tab"){
      event.preventDefault();focusOutsideAccountMenu(event.shiftKey);
    }else if(event.key==="ArrowDown"){
      event.preventDefault();focusMenuItem(index+1,items);
    }else if(event.key==="ArrowUp"){
      event.preventDefault();focusMenuItem(index<=0?items.length-1:index-1,items);
    }else if(event.key==="Home"){
      event.preventDefault();focusMenuItem(0,items);
    }else if(event.key==="End"){
      event.preventDefault();focusMenuItem(items.length-1,items);
    }else if(event.key==="ArrowRight"&&!inHelp&&document.activeElement?.dataset.accountAction==="help"){
      event.preventDefault();runAccountAction("help");
    }else if(event.key==="ArrowLeft"&&inHelp){
      event.preventDefault();closeHelpMenu();accountMenu.querySelector('[data-account-action="help"]')?.focus();
    }else if(event.key.length===1&&!event.ctrlKey&&!event.metaKey&&!event.altKey){
      accountMenuTypeahead+=event.key.toLowerCase();clearTimeout(accountMenuTypeaheadTimer);accountMenuTypeaheadTimer=setTimeout(()=>accountMenuTypeahead="",650);
      const match=items.find(item=>(item.textContent||"").trim().toLowerCase().startsWith(accountMenuTypeahead));match?.focus();
    }
  },true);
  window.addEventListener("resize",()=>{if(!accountMenu.hidden)positionAccountMenu();});
  window.addEventListener("hashchange",()=>{
    closeAccountMenu(false);
    const match=window.location.hash.match(/^#settings\/(account|appearance|personalization|memory|data-controls|usage|privacy-legal)$/);
    if(match&&activeUser)openAccountPanel(match[1],{mobileView:true});
    else if(!match&&!accountPanel.hidden)closeAccountPanel(false);
  });
  window.addEventListener("popstate",()=>closeAccountMenu(false));
  let profileEditorReturnFocus=null;
  function openProfileEditor(returnFocus=document.activeElement){
    if(!activeUser)return;
    profileEditorReturnFocus=returnFocus;
    pendingPicture=activeUser?.picture||null;
    profileNameInput.value=activeUser?.displayName||"";
    profileEmailValue.value=activeUser?.email||"";
    photoPreview.onerror=()=>{photoPreview.onerror=null;photoPreview.src="/brand-mark-sm.svg";};
    photoPreview.src=pendingPicture||"/brand-mark-sm.svg";
    profileRemovePhoto.hidden=!pendingPicture;
    profileError.textContent="";
    profileDialog.hidden=false;
    document.body.classList.add("profile-dialog-open");
    requestAnimationFrame(()=>profileNameInput.focus());
  }
  const settingsSections=[
    ["account","Account"],["appearance","Appearance"],["personalization","Personalization"],
    ["memory","Memory"],["data-controls","Data controls"],["usage","Usage"],["privacy-legal","Privacy and legal"]
  ];
  function settingsHash(section){return "#settings/"+section;}
  function syncSettingsNavigation(section){
    settingsNav.querySelectorAll("[data-settings-section]").forEach(button=>{
      const selected=button.dataset.settingsSection===section;
      button.classList.toggle("selected",selected);
      button.setAttribute("aria-current",selected?"page":"false");
    });
    accountPanelTitle.textContent=settingsSections.find(item=>item[0]===section)?.[1]||"Settings";
    settingsMobileBack.hidden=!settingsSectionView;
    settingsDialog.classList.toggle("mobile-section-view",settingsSectionView);
  }
  function settingsAdd(tag,cls,textValue,parent=accountPanelContent){
    const node=document.createElement(tag);if(cls)node.className=cls;if(textValue!==undefined)node.textContent=textValue;parent.append(node);return node;
  }
  function updateProfileSurfaces(){
    const displayName=activeUser?.displayName||"Your account";
    const sidebarName=document.querySelector("#sidebarProfileName"),sidebarAvatar=document.querySelector("#sidebarAvatar"),sidebarEmail=document.querySelector("#sidebarProfileEmail");
    if(sidebarName){const small=sidebarName.querySelector("small");sidebarName.replaceChildren(document.createTextNode(displayName+" "));if(small)sidebarName.append(small);sidebarName.title=displayName;}
    if(sidebarAvatar)renderSidebarAvatar(activeUser);
    if(sidebarEmail)sidebarEmail.textContent=activeUser?.email||"";
    updateAccountPill(activeUser);
  }
  function renderSettingsSection(section,focusTarget){
    accountPanelContent.replaceChildren();
    const add=(tag,cls,label,parent)=>settingsAdd(tag,cls,label,parent||accountPanelContent);
    if(section==="account"){
      add("p","settings-description","Manage your profile and account security.");
      const card=add("section","settings-card");
      add("h3","","Profile",card);
      const identity=add("div","settings-account-identity",undefined,card);
      const avatar=add("span","settings-account-avatar",undefined,identity);
      if(activeUser?.picture){const img=document.createElement("img");img.src=activeUser.picture;img.alt="";img.onerror=()=>{img.remove();avatar.textContent=(activeUser?.displayName||"P").trim().charAt(0).toUpperCase();};avatar.append(img);}
      else avatar.textContent=(activeUser?.displayName||"P").trim().charAt(0).toUpperCase();
      const identityCopy=add("div","",undefined,identity);add("strong","",activeUser?.displayName||"Your account",identityCopy);add("small","",activeUser?.email||"",identityCopy);
      const profileFormSection=add("form","settings-inline-form",undefined,card);
      const nameLabel=add("label","","Display name",profileFormSection);nameLabel.htmlFor="settingsDisplayName";
      const nameInput=add("input","",undefined,profileFormSection);nameInput.id="settingsDisplayName";nameInput.maxLength=80;nameInput.autocomplete="name";nameInput.value=activeUser?.displayName||"";
      const email=add("p","settings-description",activeUser?.email||"",profileFormSection);email.id="settingsAccountEmail";
      const profileStatus=add("p","settings-status","Your name is shown across your Primesupa workspace.",profileFormSection);profileStatus.setAttribute("role","status");
      const save=add("button","settings-primary","Save display name",profileFormSection);save.type="submit";
      profileFormSection.addEventListener("submit",async event=>{
        event.preventDefault();const name=nameInput.value.trim();if(!name){profileStatus.textContent="Enter a display name.";nameInput.focus();return;}
        save.disabled=true;profileStatus.textContent="Saving your profile…";
        try{const result=await authRequest("/api/auth/profile",{displayName:name,picture:activeUser?.picture||null});if(!result?.user)throw new Error("Your profile could not be updated.");activeUser=result.user;updateProfileSurfaces();profileStatus.textContent="Your profile has been updated.";const heading=identityCopy.querySelector("strong");if(heading)heading.textContent=activeUser.displayName||"Your account";}
        catch(error){profileStatus.textContent=error.message||"Your profile could not be updated. Please try again.";}
        finally{save.disabled=false;}
      });
      const photoButton=add("button","settings-secondary","Change profile photo",card);photoButton.type="button";photoButton.addEventListener("click",()=>{closeAccountPanel(false);openProfileEditor(accountMenuButton);});
      const sessionsCard=add("section","settings-card");
      add("h3","","Active sessions",sessionsCard);
      add("p","settings-description","Review devices signed in to your account and sign out sessions you no longer recognise.",sessionsCard);
      const sessionStatus=add("p","settings-status","Loading active sessions…",sessionsCard);sessionStatus.setAttribute("role","status");sessionStatus.setAttribute("aria-live","polite");
      const sessionList=add("div","settings-session-list",undefined,sessionsCard);
      const signOutLocally=()=>{
        clearLocalAccountData(activeUser?.id);activeUser=null;savedChats=[];conversationHistory=[];messages.replaceChildren();input.value="";draftStorageKey=null;
        closeAccountPanel(false);document.querySelector(".auth-account")?.remove();resetCaptcha();showAuthScreen();setMode(false);updateAccountPill(null);
      };
      const refreshSessions=async()=>{
        sessionStatus.textContent="Loading active sessions…";
        try{
          const response=await fetch("/api/auth/sessions",{credentials:"same-origin",cache:"no-store"});
          const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||"Your sessions couldn't be loaded.");
          const sessions=Array.isArray(result.sessions)?result.sessions:[];sessionList.replaceChildren();
          sessionStatus.textContent=sessions.length?sessions.length+" active session"+(sessions.length===1?"":"s"):"No active sessions found.";
          sessions.forEach(session=>{
            const row=add("div","settings-session-row",undefined,sessionList);
            const copy=add("div","settings-session-copy",undefined,row);
            add("strong","",session.device||"Unknown device",copy);
            add("small","",(session.current?"This device · ":"")+(session.lastActiveAt?"Last active "+new Date(session.lastActiveAt).toLocaleString():""),copy);
            const revoke=add("button","settings-secondary",session.current?"Sign out":"Revoke",row);revoke.type="button";
            revoke.addEventListener("click",()=>openChatDialog({
              title:session.current?"Sign out this device?":"Revoke this session?",
              description:session.current?"You will be signed out of Primesupa on this device.":"This device will be signed out of your Primesupa account.",
              confirmLabel:session.current?"Sign out":"Revoke session",danger:true,
              onConfirm:async()=>{
                revoke.disabled=true;
                try{
                  const deleted=await fetch("/api/auth/sessions/"+encodeURIComponent(session.id),{method:"DELETE",credentials:"same-origin",headers:{"X-CSRF-Token":csrfToken,"X-Requested-With":"XMLHttpRequest"}});
                  const payload=await deleted.json().catch(()=>({}));if(!deleted.ok)throw new Error(payload.error||"That session couldn't be revoked.");
                  if(payload.current)signOutLocally();else await refreshSessions();
                }catch(error){sessionStatus.textContent=error.message||"That session couldn't be revoked.";revoke.disabled=false;}
              }
            }));
          });
        }catch(error){sessionList.replaceChildren();sessionStatus.textContent=error.message||"Your sessions couldn't be loaded. Please try again.";}
      };
      const refreshSessionButton=add("button","settings-secondary","Refresh sessions",sessionsCard);refreshSessionButton.type="button";refreshSessionButton.addEventListener("click",refreshSessions);
      const revokeAll=add("button","settings-danger-button","Sign out all sessions",sessionsCard);revokeAll.type="button";
      revokeAll.addEventListener("click",()=>openChatDialog({
        title:"Sign out all sessions?",
        description:"All active sessions, including this device, will be signed out. You will need to sign in again.",
        confirmLabel:"Sign out all sessions",danger:true,
        onConfirm:async()=>{
          revokeAll.disabled=true;
          try{
            const response=await fetch("/api/auth/sessions",{method:"DELETE",credentials:"same-origin",headers:{"X-CSRF-Token":csrfToken,"X-Requested-With":"XMLHttpRequest"}});
            const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||"Your sessions couldn't be revoked.");
            signOutLocally();
          }catch(error){sessionStatus.textContent=error.message||"Your sessions couldn't be revoked.";revokeAll.disabled=false;}
        }
      }));
      refreshSessions();
      add("h3","settings-subheading","Danger zone");
      const danger=add("section","settings-danger-card");
      add("strong","","Delete account",danger);
      add("p","settings-description","Permanently delete your account, conversations, memories, generated images and PDFs, and active sessions. This cannot be undone.",danger);
      const confirm=add("input","settings-delete-input",undefined,danger);confirm.type="text";confirm.autocomplete="off";confirm.placeholder="Type DELETE to confirm";confirm.setAttribute("aria-label","Type DELETE to confirm account deletion");
      const del=add("button","settings-danger-button","Delete account permanently",danger);del.type="button";del.disabled=true;
      const status=add("p","settings-status","You will be signed out after deletion.",danger);status.setAttribute("role","status");status.setAttribute("aria-live","polite");
      confirm.addEventListener("input",()=>{del.disabled=confirm.value!=="DELETE";});
      del.addEventListener("click",async()=>{
        if(confirm.value!=="DELETE"||del.disabled)return;
        del.disabled=true;confirm.disabled=true;status.textContent="Deleting your account…";
        try{
          const response=await fetch("/api/auth/account",{method:"DELETE",credentials:"same-origin",headers:{"X-CSRF-Token":csrfToken,"X-Requested-With":"XMLHttpRequest","X-Account-Deletion-Confirmation":confirm.value}});
          const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||"Your account could not be deleted. Please try again.");
          clearLocalAccountData(activeUser?.id);activeUser=null;savedChats=[];conversationHistory=[];messages.replaceChildren();input.value="";draftStorageKey=null;closeAccountPanel(false);
          document.querySelector(".auth-account")?.remove();resetCaptcha();showAuthScreen();setMode(false);errorBox.textContent="Your account has been permanently deleted.";
        }catch(error){status.textContent=error.message||"Your account could not be deleted. Please try again.";del.disabled=false;confirm.disabled=false;confirm.focus();}
      });
      if(focusTarget==="name")requestAnimationFrame(()=>nameInput.focus());
      if(focusTarget==="delete")requestAnimationFrame(()=>{confirm.scrollIntoView({block:"center"});confirm.focus();});
    }else if(section==="appearance"){
      add("p","settings-description","Choose how Primesupa looks on this device.");
      const card=add("section","settings-card");
      add("h3","","Theme",card);
      const row=add("label","settings-choice-row","Dark appearance",card);
      const toggle=document.createElement("input");toggle.type="checkbox";toggle.checked=root.dataset.theme!=="light";toggle.addEventListener("change",()=>applyTheme(toggle.checked?"dark":"light",true));row.append(toggle);
      add("p","settings-description","Your choice is saved in this browser and applies across the workspace.",card);
      const animationCard=add("section","settings-card");
      const animationGroup=add("fieldset","settings-radio-group",undefined,animationCard);
      add("legend","settings-radio-legend","Background animation",animationGroup);
      add("p","settings-description","Choose how much motion appears behind your conversations.",animationGroup);
      const animationModes=[
        ["full","Full","Full starfield, shooting stars and reply arrival."],
        ["reduced","Reduced","Fewer stars; no shooting stars or reply arrival."],
        ["off","Off","A still sky with no background animation."]
      ];
      animationModes.forEach(([value,title,description])=>{
        const row=add("label","settings-radio-row",undefined,animationGroup);
        const radio=add("input","",undefined,row);radio.type="radio";radio.name="backgroundAnimation";radio.value=value;
        radio.checked=value===effectiveBackgroundAnimation();radio.disabled=value==="full"&&backgroundAnimationQuery.matches;
        const copy=add("span","settings-radio-copy",undefined,row);
        add("strong","",title,copy);add("small","",description,copy);
        radio.addEventListener("change",()=>{if(radio.checked)applyBackgroundAnimation(value,true);});
      });
    }else if(section==="personalization"){
      add("p","settings-description","Control how Primesupa uses saved information to make responses more relevant.");
      const card=add("section","settings-card");add("h3","","Memory and personalization",card);
      add("p","settings-description","Saved memories are managed separately from chat history. Review or delete individual memories at any time.",card);
      const manage=add("button","settings-secondary","Manage saved memories",card);manage.type="button";manage.addEventListener("click",()=>openAccountPanel("memory"));
    }else if(section==="memory"){
      add("p","settings-description","Manage facts saved from your conversations. Deleting a memory does not delete your chats.");
      const list=add("div","memory-list");
      const status=add("p","settings-status","Loading saved memories…");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
      const retry=add("button","settings-secondary","Retry loading memories");retry.type="button";retry.hidden=true;
      const refresh=async()=>{
        status.dataset.state="loading";status.textContent="Loading saved memories…";retry.hidden=true;
        try{
          const result=await chatApi("/api/memories");const memories=Array.isArray(result.memories)?result.memories:[];list.replaceChildren();
          status.textContent=memories.length?memories.length+" of 50 saved memories":"No saved memories yet.";status.dataset.state=memories.length?"ready":"empty";
          memories.forEach(memory=>{
            const item=document.createElement("div");item.className="memory-item";const content=document.createElement("p");content.textContent=memory.content;
            const remove=document.createElement("button");remove.type="button";remove.className="memory-delete";remove.textContent="Delete";
            remove.addEventListener("click",()=>openChatDialog({title:"Delete this saved memory?",description:"This saved memory will be permanently deleted. Your conversations will remain unchanged.",confirmLabel:"Delete memory",danger:true,onConfirm:async()=>{remove.disabled=true;try{await chatApi("/api/memories/"+encodeURIComponent(memory.id),"DELETE");await refresh();}catch(_){status.dataset.state="error";status.textContent="That memory could not be deleted. Please try again.";retry.hidden=false;remove.disabled=false;}}}));
            item.append(content,remove);list.append(item);
          });
        }catch(_){list.replaceChildren();status.dataset.state="error";status.textContent="Saved memories couldn't be loaded. Check your connection and try again.";retry.hidden=false;}
      };
      retry.addEventListener("click",refresh);
      const clear=add("button","settings-danger-button","Delete all memories");clear.type="button";clear.addEventListener("click",()=>openChatDialog({title:"Delete all saved memories?",description:"All saved memories will be permanently deleted. Your chats will remain unchanged.",confirmLabel:"Delete all memories",danger:true,onConfirm:async()=>{try{await chatApi("/api/memories/all","DELETE");await refresh();}catch(_){status.dataset.state="error";status.textContent="Saved memories couldn't be deleted. Please try again.";retry.hidden=false;}}}));
      refresh();
    }else if(section==="data-controls"){
      add("p","settings-description","Download a portable copy of the personal data associated with your account.");
      const card=add("section","settings-card");add("h3","","Export your data",card);
      add("p","settings-description","Your export includes profile information, conversations, saved memories, feedback and generated file details. It does not include stored file contents.",card);
      const exportButton=add("button","settings-primary","Export my data",card);exportButton.type="button";
      const status=add("p","settings-status","Your export will be downloaded as a JSON file.",card);status.setAttribute("role","status");
      exportButton.addEventListener("click",async()=>{
        exportButton.disabled=true;status.textContent="Preparing your data export…";
        try{const response=await fetch("/api/data-export",{method:"POST",credentials:"same-origin",headers:{"X-CSRF-Token":csrfToken,"X-Requested-With":"XMLHttpRequest"}});
          if(!response.ok){const result=await response.json().catch(()=>({}));throw new Error(result.error||"Your data could not be exported. Please try again.");}
          const blob=await response.blob(),url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download="primesupa-data-export.json";document.body.append(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);status.textContent="Your data export has been downloaded.";
        }catch(error){status.textContent=error.message||"Your data could not be exported. Please try again.";}finally{exportButton.disabled=false;}
      });
    }else if(section==="usage"){
      add("p","settings-description","Review your current daily generation usage.");
      const card=add("section","settings-card");add("h3","","Usage today",card);
      const status=add("p","settings-status","Loading your current usage…",card);status.setAttribute("role","status");status.setAttribute("aria-live","polite");
      const refresh=add("button","settings-secondary","Refresh usage",card);refresh.type="button";
      const load=async()=>{refresh.disabled=true;try{const response=await fetch("/api/usage",{credentials:"same-origin",cache:"no-store"});const usage=await response.json().catch(()=>({}));if(!response.ok)throw new Error(usage.error||"Usage information is unavailable.");status.textContent=(usage.imagesEnabled?("Images: "+usage.imagesUsed+" of "+usage.imagesLimit+" today. "):"Images: currently unavailable. ")+"PDFs: "+usage.pdfsUsed+" of "+usage.pdfsLimit+" today.";}catch(error){status.textContent=error.message||"Usage information is unavailable.";}finally{refresh.disabled=false;}};
      refresh.addEventListener("click",load);load();
    }else if(section==="privacy-legal"){
      add("p","settings-description","Review the policies that govern your use of Primesupa and how account data is handled.");
      const card=add("section","settings-card");
      for(const [label,href,description] of [["Privacy policy","/privacy","How account information is collected, used and protected."],["Terms of service","/terms","Service terms, acceptable use and limitations." ]]){
        const link=add("a","settings-link-row",undefined,card);link.href=href;const copy=add("span","",undefined,link);add("strong","",label,copy);add("small","",description,copy);add("span","settings-link-arrow","↗",link);
      }
    }
  }
  function openAccountPanel(section="account",options={}){
    closeAccountOverlays();
    if(accountPanel.hidden){settingsPreviousHash=window.location.hash.startsWith("#settings/")?window.location.pathname:window.location.hash;}
    accountPanel.hidden=false;document.body.classList.add("account-panel-open");
    const valid=settingsSections.some(item=>item[0]===section)?section:"account";
    settingsSectionView=options.mobileView===true||section!=="account"||Boolean(options.focusTarget);
    syncSettingsNavigation(valid);renderSettingsSection(valid,options.focusTarget);
    const nextHash=settingsHash(valid);if(window.location.hash!==nextHash)history.replaceState(null,"",nextHash);
    requestAnimationFrame(()=>{if(options.focusTarget==="name")accountPanelContent.querySelector("#settingsDisplayName")?.focus();else if(options.focusTarget==="delete")accountPanelContent.querySelector(".settings-delete-input")?.focus();else if(window.matchMedia("(max-width:680px)").matches&&!settingsSectionView)settingsSearch.focus();else accountPanelContent.focus();});
  }
  function closeSettingsSectionView(){
    settingsSectionView=false;settingsDialog.classList.remove("mobile-section-view");settingsMobileBack.hidden=true;
    settingsSearch.value="";settingsNav.querySelectorAll("[data-settings-section]").forEach(button=>button.hidden=false);
    accountPanelTitle.textContent="Settings";history.replaceState(null,"","#settings");requestAnimationFrame(()=>settingsSearch.focus());
  }
  settingsNav.addEventListener("click",event=>{
    const button=event.target.closest("[data-settings-section]");if(!button)return;
    const section=button.dataset.settingsSection;settingsSectionView=true;
    syncSettingsNavigation(section);renderSettingsSection(section);
    history.replaceState(null,"",settingsHash(section));
    if(window.matchMedia("(max-width:680px)").matches)requestAnimationFrame(()=>settingsMobileBack.focus());
  });
  settingsMobileBack.addEventListener("click",closeSettingsSectionView);
  settingsSearch.addEventListener("input",()=>{
    const query=settingsSearch.value.trim().toLowerCase();
    settingsNav.querySelectorAll("[data-settings-section]").forEach(button=>{button.hidden=Boolean(query)&&!button.textContent.toLowerCase().includes(query);});
  });
  function closeAccountPanel(restoreFocus=true){
    const wasOpen=!accountPanel.hidden;
    accountPanel.hidden=true;
    document.body.classList.remove("account-panel-open");
    settingsDialog.classList.remove("mobile-section-view");
    closeAccountOverlays();
    if(wasOpen&&window.location.hash.startsWith("#settings/"))history.replaceState(null,"",settingsPreviousHash||window.location.pathname);
    if(wasOpen&&restoreFocus&&activeUser)requestAnimationFrame(()=>{
      const target=window.matchMedia("(max-width:680px)").matches?sidebarToggle:accountMenuButton;
      target?.focus();
    });
  }
  document.querySelector("#accountPanelClose")?.addEventListener("click",()=>closeAccountPanel(true));
  document.querySelector("#accountPanelBackdrop")?.addEventListener("click",()=>closeAccountPanel(true));
  function clampCropOffset(){
    if(!cropSourceImage)return;
    const size=cropCanvas.width,scale=Math.max(size/cropSourceImage.width,size/cropSourceImage.height)*cropZoom;
    const width=cropSourceImage.width*scale,height=cropSourceImage.height*scale;
    cropOffsetX=Math.max(-(width-size)/2,Math.min((width-size)/2,cropOffsetX));
    cropOffsetY=Math.max(-(height-size)/2,Math.min((height-size)/2,cropOffsetY));
  }
  function drawProfileCrop(){
    cropContext.clearRect(0,0,cropCanvas.width,cropCanvas.height);
    if(!cropSourceImage)return;
    clampCropOffset();
    const size=cropCanvas.width,scale=Math.max(size/cropSourceImage.width,size/cropSourceImage.height)*cropZoom;
    const width=cropSourceImage.width*scale,height=cropSourceImage.height*scale;
    cropContext.drawImage(cropSourceImage,(size-width)/2+cropOffsetX,(size-height)/2+cropOffsetY,width,height);
    cropZoomInput.value=String(cropZoom);
  }
  function setProfileCropZoom(value){
    cropZoom=Math.max(1,Math.min(3,Number(value)||1));
    drawProfileCrop();
  }
  function closeProfileCrop(){
    cropDialog.hidden=true;
    document.body.classList.remove("profile-crop-open");
    if(cropObjectUrl){URL.revokeObjectURL(cropObjectUrl);cropObjectUrl="";}
    cropSourceImage=null;cropPointers.clear();cropDragPoint=null;
    photoInput.value="";
  }
  function openProfileCrop(file){
    if(cropObjectUrl)URL.revokeObjectURL(cropObjectUrl);
    cropObjectUrl=URL.createObjectURL(file);
    const image=new Image();
    image.onload=()=>{
      cropSourceImage=image;cropZoom=1;cropOffsetX=0;cropOffsetY=0;
      cropDialog.hidden=false;document.body.classList.add("profile-crop-open");
      drawProfileCrop();
      requestAnimationFrame(()=>cropCanvas.focus());
    };
    image.onerror=()=>{profileError.textContent="This image could not be opened.";URL.revokeObjectURL(cropObjectUrl);cropObjectUrl="";photoInput.value="";};
    image.src=cropObjectUrl;
  }
  function saveProfileCrop(){
    if(!cropSourceImage)return;
    const output=document.createElement("canvas");output.width=512;output.height=512;
    const context=output.getContext("2d");
    const scale=Math.max(512/cropSourceImage.width,512/cropSourceImage.height)*cropZoom;
    const width=cropSourceImage.width*scale,height=cropSourceImage.height*scale;
    const factor=512/cropCanvas.width;
    context.drawImage(cropSourceImage,(512-width)/2+cropOffsetX*factor,(512-height)/2+cropOffsetY*factor,width,height);
    let picture=output.toDataURL("image/webp",.85);
    for(const quality of [.8,.75,.7,.65,.6,.55]){
      if(picture.length<=210000)break;
      picture=output.toDataURL("image/webp",quality);
    }
    if(picture.length>220000){profileError.textContent="This photo is too detailed to fit the profile photo size limit. Choose another image.";return;}
    pendingPicture=picture;
    photoPreview.onerror=null;photoPreview.src=picture;
    profileRemovePhoto.hidden=false;
    closeProfileCrop();
  }
  cropZoomInput.addEventListener("input",()=>setProfileCropZoom(cropZoomInput.value));
  document.querySelector("#profileCropReset").addEventListener("click",()=>{cropZoom=1;cropOffsetX=0;cropOffsetY=0;drawProfileCrop();});
  document.querySelector("#profileCropSave").addEventListener("click",saveProfileCrop);
  document.querySelector("#profileCropCancel").addEventListener("click",closeProfileCrop);
  document.querySelector("#profileCropClose").addEventListener("click",closeProfileCrop);
  document.querySelector("#profileCropBackdrop").addEventListener("click",closeProfileCrop);
  cropCanvas.addEventListener("pointerdown",event=>{
    event.preventDefault();cropCanvas.setPointerCapture(event.pointerId);
    cropPointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    if(cropPointers.size===1)cropDragPoint={x:event.clientX,y:event.clientY};
    if(cropPointers.size===2){
      const points=Array.from(cropPointers.values());
      cropPinchDistance=Math.hypot(points[1].x-points[0].x,points[1].y-points[0].y);
      cropPinchZoom=cropZoom;
    }
  });
  cropCanvas.addEventListener("pointermove",event=>{
    if(!cropPointers.has(event.pointerId))return;
    const previous=cropPointers.get(event.pointerId),next={x:event.clientX,y:event.clientY};
    cropPointers.set(event.pointerId,next);
    if(cropPointers.size===1&&cropDragPoint){
      cropOffsetX+=next.x-previous.x;cropOffsetY+=next.y-previous.y;cropDragPoint=next;drawProfileCrop();
    }else if(cropPointers.size===2){
      const points=Array.from(cropPointers.values());
      const distance=Math.hypot(points[1].x-points[0].x,points[1].y-points[0].y);
      if(cropPinchDistance>0)setProfileCropZoom(cropPinchZoom*distance/cropPinchDistance);
    }
  });
  const finishCropPointer=event=>{
    cropPointers.delete(event.pointerId);
    if(cropPointers.size===1){const point=Array.from(cropPointers.values())[0];cropDragPoint={x:point.x,y:point.y};}
    else cropDragPoint=null;
  };
  cropCanvas.addEventListener("pointerup",finishCropPointer);
  cropCanvas.addEventListener("pointercancel",finishCropPointer);
  cropCanvas.addEventListener("lostpointercapture",finishCropPointer);
  cropCanvas.addEventListener("wheel",event=>{event.preventDefault();setProfileCropZoom(cropZoom*(event.deltaY<0?1.08:.92));},{passive:false});
  cropDialog.addEventListener("keydown",event=>{
    if(cropDialog.hidden)return;
    const step=event.shiftKey?20:8;
    if(event.key==="ArrowLeft")cropOffsetX-=step;
    else if(event.key==="ArrowRight")cropOffsetX+=step;
    else if(event.key==="ArrowUp")cropOffsetY-=step;
    else if(event.key==="ArrowDown")cropOffsetY+=step;
    else if(event.key==="+"||event.key==="="){setProfileCropZoom(cropZoom+.1);event.preventDefault();return;}
    else if(event.key==="-"){setProfileCropZoom(cropZoom-.1);event.preventDefault();return;}
    else return;
    event.preventDefault();drawProfileCrop();
  });
  photoInput.addEventListener("change",()=>{
    const file=photoInput.files?.[0];if(!file)return;
    profileError.textContent="";
    if(!["image/png","image/jpeg","image/webp"].includes(file.type)){profileError.textContent="Choose a PNG, JPG or WebP image.";photoInput.value="";return;}
    if(file.size>3*1024*1024){profileError.textContent="Choose an image smaller than 3 MB.";photoInput.value="";return;}
    openProfileCrop(file);
  });

  profileRemovePhoto.addEventListener("click",()=>{pendingPicture=null;photoPreview.onerror=null;photoPreview.src="/brand-mark-sm.svg";profileRemovePhoto.hidden=true;photoInput.value="";profileError.textContent="";});
  function closeProfileEditor(){profileDialog.hidden=true;document.body.classList.remove("profile-dialog-open");const target=profileEditorReturnFocus;profileEditorReturnFocus=null;if(target?.isConnected&&!target.closest("[hidden]"))requestAnimationFrame(()=>target.focus());}
  document.querySelector("#profileEditorClose").addEventListener("click",closeProfileEditor);
  profileForm.addEventListener("submit",async event=>{
    event.preventDefault();
    if(profileError)profileError.textContent="";
    const name=profileNameInput?.value.trim()||"";
    if(!name){if(profileError)profileError.textContent="Enter a display name.";profileNameInput?.focus();return;}
    const save=document.querySelector("#profileSave");
    const saveLabel=save?.querySelector("span");
    if(save){save.disabled=true;if(saveLabel)saveLabel.textContent="Saving…";else save.setAttribute("aria-label","Saving…");}
    try{
      const result=await authRequest("/api/auth/profile",{displayName:name,picture:pendingPicture});
      if(!result?.user)throw new Error("Your profile could not be updated. Please try again.");
      activeUser=result.user;
      const displayName=activeUser.displayName||"Your account";
      const picture=activeUser.picture||"/brand-mark-sm.svg";
      const sidebarName=document.querySelector("#sidebarProfileName");
      const sidebarAvatar=document.querySelector("#sidebarAvatar");
      const sidebarEmail=document.querySelector("#sidebarProfileEmail");
      if(sidebarName){
        const small=sidebarName.querySelector("small");
        sidebarName.replaceChildren(document.createTextNode(displayName+" "));
        if(small)sidebarName.append(small);
      }
      if(sidebarAvatar)renderSidebarAvatar(activeUser);
      if(sidebarEmail)sidebarEmail.textContent=activeUser.email||"";
      updateAccountPill(activeUser);
      pendingPicture=activeUser.picture||null;
      closeProfileEditor();

    }catch(error){
      if(profileError)profileError.textContent=error.message||"Your profile could not be updated. Please try again.";
    }finally{
      if(save){save.disabled=false;if(saveLabel)saveLabel.textContent="Save changes";else save.removeAttribute("aria-label");}
    }
  });
  document.querySelector("#profileCancel").addEventListener("click",closeProfileEditor);
  document.querySelector("#profileDialogBackdrop").addEventListener("click",closeProfileEditor);
  document.addEventListener("keydown",event=>{
    if(event.key==="Escape"&&!cropDialog.hidden){closeProfileCrop();return;}
    if(event.key==="Escape"&&!profileDialog.hidden)closeProfileEditor();
  });
  verifyForm.addEventListener("submit",async event=>{
    event.preventDefault();setAuthMessage(verifyMessage,"Verifying…","info");
    try{const result=await authRequest("/api/auth/verify-email",{email:pendingEmail||emailInput.value.trim(),code:verifyCode.value.trim()});
      verifyCode.value="";activateAccount(result.user,true);
    }catch(error){setAuthMessage(verifyMessage,error.message,"error");}
  });
  document.querySelector("#resendVerificationButton").addEventListener("click",async()=>{
    setAuthMessage(verifyMessage,"Sending a new code…","info");
    try{const result=await authRequest("/api/auth/resend-verification",{email:pendingEmail||emailInput.value.trim()});setAuthMessage(verifyMessage,result.message||"If the account is pending, a new code has been sent.","info");}
    catch(error){setAuthMessage(verifyMessage,error.message,"error");}
  });
  document.querySelector("#backFromVerifyButton").addEventListener("click",()=>setMode(false));
  resendExistingButton.addEventListener("click",async()=>{
    try{const result=await authRequest("/api/auth/resend-verification",{email:emailInput.value.trim()});errorBox.textContent=result.message||"If the account is pending, a code has been sent.";resendExistingButton.hidden=true;}
    catch(error){errorBox.textContent=error.message;}
  });
  forgotButton.addEventListener("click",()=>{
    if(authTabs)authTabs.hidden=true;
    pendingEmail=emailInput.value.trim();resetEmailInput.value=pendingEmail;form.hidden=true;googleHost.hidden=true;oauthHost.hidden=true;divider.hidden=true;captchaMount.hidden=true;switchButton.hidden=true;if(switchRow)switchRow.hidden=true;
    resetPanel.hidden=false;resetRequestForm.hidden=false;resetConfirmForm.hidden=true;resetDelivery.hidden=true;
    resetEmailSuggestion.hidden=true;resetEmailSuggestion.replaceChildren();
    setAuthMessage(resetMessage,"Enter your account email, then request a recovery code.","info");
    heading.textContent="Reset your password";intro.textContent="We'll send a code if a verified account exists for that address.";
  });
  resetEmailInput.addEventListener("input",updateResetEmailSuggestion);
  resetRequestForm.addEventListener("submit",async event=>{
    event.preventDefault();
    const suggestion=updateResetEmailSuggestion();
    if(suggestion){setAuthMessage(resetMessage,"This email domain may be misspelled. Please use the suggested address if it is yours.","error");return;}
    if(!resetEmailInput.validity.valid){setAuthMessage(resetMessage,"Enter a complete email address, including a valid domain such as .com, .dz or .fr.","error");resetEmailInput.focus();return;}
    setAuthMessage(resetMessage,"Checking your recovery request…","info");
    try{
      await authRequest("/api/auth/password-reset/request",{email:resetEmailInput.value.trim()});
      pendingEmail=resetEmailInput.value.trim();resetRequestForm.hidden=true;resetConfirmForm.hidden=false;
      resetDelivery.hidden=false;resetSentTo.textContent="Recovery request submitted for "+maskRecoveryEmail(pendingEmail);
      setAuthMessage(resetMessage,"If a verified account exists with this address, a recovery code will be sent. If no code arrives, check the spelling and try again.","info");
      startResetResendCooldown();resetCode.focus();
    }catch(error){setAuthMessage(resetMessage,error.message,"error");}
  });
  resetResendButton.addEventListener("click",async()=>{
    if(resetResendButton.disabled||!pendingEmail)return;
    setAuthMessage(resetMessage,"Requesting another recovery code…","info");
    try{
      await authRequest("/api/auth/password-reset/request",{email:pendingEmail});
      setAuthMessage(resetMessage,"If a verified account exists, a new recovery code has been sent.","info");
      startResetResendCooldown();
    }catch(error){setAuthMessage(resetMessage,error.message,"error");}
  });
  resetDifferentEmail.addEventListener("click",()=>{
    pendingEmail="";resetEmailInput.value="";resetDelivery.hidden=true;resetConfirmForm.hidden=true;resetRequestForm.hidden=false;
    resetCode.value="";newPassword.value="";confirmPassword.value="";updateResetPasswordFeedback();
    setAuthMessage(resetMessage,"Enter the email address for your account.","info");resetEmailInput.focus();
  });
  newPassword.addEventListener("input",updateResetPasswordFeedback);
  confirmPassword.addEventListener("input",updateResetPasswordFeedback);
  resetCode.addEventListener("input",updateResetPasswordFeedback);
  resetConfirmForm.addEventListener("submit",async event=>{
    event.preventDefault();
    if(!updateResetPasswordFeedback()){
      setAuthMessage(resetMessage,"Make sure both password fields match and contain at least 12 characters.","error");
      (newPassword.value.length<12?newPassword:confirmPassword).focus();return;
    }
    setAuthMessage(resetMessage,"Updating your password…","info");
    try{
      const result=await authRequest("/api/auth/password-reset/confirm",{email:pendingEmail||emailInput.value.trim(),code:resetCode.value.trim(),newPassword:newPassword.value});
      newPassword.value="";confirmPassword.value="";resetCode.value="";updateResetPasswordFeedback();resetConfirmForm.hidden=true;resetRequestForm.hidden=true;resetDelivery.hidden=true;
      setAuthMessage(resetMessage,result.message||"Password updated. Please sign in.","success");
      heading.textContent="Reset your password";intro.textContent="Your password has been updated. Sign in with your new password.";
    }catch(error){setAuthMessage(resetMessage,error.message,"error");}
  });
  document.querySelector("#backFromResetButton").addEventListener("click",()=>setMode(false));
  loginTab.addEventListener("click",()=>setMode(false,{focus:true}));
  signupTab.addEventListener("click",()=>setMode(true,{focus:true}));
  window.addEventListener("popstate",()=>{if(activeUser){clearAuthHash();return;}if(PrimesupaAuthMode.isModeHash(window.location.hash))setMode(PrimesupaAuthMode.modeFromHash(window.location.hash)==="signup",{history:false});});
  form.addEventListener("submit",submitAuth);switchButton.addEventListener("click",()=>setMode(!registerMode));setMode(PrimesupaAuthMode.modeFromHash(window.location.hash)==="signup",{history:false});initialize();
})();
