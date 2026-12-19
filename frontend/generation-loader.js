(function () {
  "use strict";
  let activeLoader=null;
  const ORANGE="#F6821F",reduceMotion=window.matchMedia("(prefers-reduced-motion: reduce)");
  const cleanPrompt=value=>String(value||"").trim().replace(/\s+/g," ");
  function create(options={}) {
    if(activeLoader)activeLoader.dispose();
    const panel=document.createElement("section");panel.className="generation-loader";panel.setAttribute("aria-label","Creating your image");
    const header=document.createElement("header");header.className="generation-loader-header";
    const mark=document.createElement("img");mark.src="/brand-mark-sm.svg";mark.alt="";mark.className="generation-loader-mark";
    const heading=document.createElement("div");heading.className="generation-loader-heading";
    const title=document.createElement("strong");title.textContent="Creating your image";
    const subtitle=document.createElement("span");subtitle.textContent="Primesupa";heading.append(title,subtitle);
    const timer=document.createElement("time");timer.className="generation-loader-timer";timer.textContent="0s";timer.setAttribute("aria-hidden","true");header.append(mark,heading,timer);
    const stage=document.createElement("div");stage.className="generation-loader-stage";stage.setAttribute("aria-hidden","true");
    const aura=document.createElement("div");aura.className="generation-loader-aurora";
    const canvas=document.createElement("canvas");canvas.className="generation-loader-canvas";
    const shimmer=document.createElement("div");shimmer.className="generation-loader-shimmer";stage.append(aura,canvas,shimmer);
    const footer=document.createElement("footer");footer.className="generation-loader-footer";
    const prompt=document.createElement("div");prompt.className="generation-loader-prompt";prompt.textContent=cleanPrompt(options.prompt)||"Your image is taking shape";prompt.title=prompt.textContent;
    const progress=document.createElement("div");progress.className="generation-loader-progress";progress.setAttribute("aria-hidden","true");
    for(let i=0;i<4;i++){const dot=document.createElement("i");progress.append(dot);}
    const status=document.createElement("p");status.className="generation-loader-status";status.setAttribute("role","status");status.setAttribute("aria-live","polite");status.textContent="Understanding your idea";footer.append(prompt,progress,status);
    panel.append(header,stage,footer);
    const retry=document.createElement("button");retry.type="button";retry.className="generation-loader-retry";retry.textContent="Try again";
    const errorText=document.createElement("p");errorText.className="generation-loader-error";
    let disposed=false,raf=0,intersection=null,resizeObserver=null,mutationObserver=null,resizeFallback=false,visible=true,pageVisible=!document.hidden;
    let startedAt=performance.now(),samples=[],qualityChecked=false,particles=[],ctx=null,dpr=1;
    const controller=new AbortController(),style=getComputedStyle(document.documentElement);
    const theme={text:style.getPropertyValue("--color-text-primary").trim()||"#e7e9ea",muted:style.getPropertyValue("--color-text-secondary").trim()||"#aeb3b8",surface:style.getPropertyValue("--color-surface-raised").trim()||"#16181c",border:style.getPropertyValue("--color-border").trim()||"#2f3336"};
    panel.style.setProperty("--loader-text",theme.text);panel.style.setProperty("--loader-muted",theme.muted);panel.style.setProperty("--loader-surface",theme.surface);panel.style.setProperty("--loader-border",theme.border);
    const lifecycle=window.PrimesupaGenerationState.createLifecycle({timeoutMs:90000,onUpdate(info){
      timer.textContent=Math.floor(info.elapsed/1000)+"s";
      if(info.text!==status.textContent){status.classList.add("is-changing");window.setTimeout(()=>{if(!disposed){status.textContent=info.text;status.classList.remove("is-changing");}},130);}
      [...progress.children].forEach((dot,index)=>dot.classList.toggle("is-filled",index<=Math.min(3,info.index)));
    },onTimeout(){controller.abort();showError("This image is taking longer than expected. Please try again.");options.onTimeout?.();}});
    function stopCanvas(){if(raf)cancelAnimationFrame(raf);raf=0;}
    function dispose(){if(disposed)return;disposed=true;lifecycle.dispose();stopCanvas();intersection?.disconnect();resizeObserver?.disconnect();mutationObserver?.disconnect();if(resizeFallback)window.removeEventListener("resize",resize);document.removeEventListener("visibilitychange",onVisibility);if(activeLoader===api)activeLoader=null;}
    function showError(message){
      if(disposed||lifecycle.state==="done"||lifecycle.state==="disposed")return;
      lifecycle.fail();controller.abort();stopCanvas();intersection?.disconnect();
      canvas.hidden=true;aura.hidden=true;shimmer.hidden=true;stage.classList.add("has-error");
      const icon=document.createElementNS("http://www.w3.org/2000/svg","svg");icon.setAttribute("viewBox","0 0 24 24");icon.setAttribute("aria-hidden","true");icon.classList.add("generation-loader-error-icon");
      const path=document.createElementNS("http://www.w3.org/2000/svg","path");path.setAttribute("d","M12 8v4m0 4h.01M10.3 3.9 2.8 17a2 2 0 0 0 1.7 3h15a2 2 0 0 0 1.7-3l-7.5-13.1a2 2 0 0 0-3.4 0Z");path.setAttribute("fill","none");path.setAttribute("stroke","currentColor");path.setAttribute("stroke-width","1.6");path.setAttribute("stroke-linecap","round");path.setAttribute("stroke-linejoin","round");icon.append(path);
      errorText.textContent=message||"We couldn't create that image just now.";status.textContent="Image creation paused";stage.replaceChildren(icon,errorText,retry);
      retry.addEventListener("click",()=>{retry.disabled=true;dispose();options.onRetry?.();},{once:true});
    }
    function resize(){if(!ctx||disposed)return;const rect=stage.getBoundingClientRect();if(!rect.width||!rect.height)return;dpr=Math.min(2,window.devicePixelRatio||1);canvas.width=Math.round(rect.width*dpr);canvas.height=Math.round(rect.height*dpr);canvas.style.width=rect.width+"px";canvas.style.height=rect.height+"px";ctx.setTransform(dpr,0,0,dpr,0,0);}
    function seedParticles(count){const w=stage.clientWidth||560,h=stage.clientHeight||560;particles=Array.from({length:count},(_,i)=>({x:Math.random()*w,y:Math.random()*h,phase:Math.random()*Math.PI*2,speed:.35+Math.random()*.55,size:.55+Math.random()*1.25,layer:i%3}));}
    function draw(now){
      if(disposed||!visible||!pageVisible||!ctx)return;
      const w=stage.clientWidth,h=stage.clientHeight,elapsed=now-startedAt;if(!w||!h){raf=requestAnimationFrame(draw);return;}
      if(elapsed<1000){samples.push(now-(draw.last||now));draw.last=now;}else if(!qualityChecked){qualityChecked=true;const avg=samples.slice(1).reduce((a,b)=>a+b,0)/Math.max(1,samples.length-1);if(avg>34){stopCanvas();canvas.hidden=true;return;}if(avg>22)seedParticles(60);}
      ctx.clearRect(0,0,w,h);const gathering=panel.classList.contains("is-revealing"),fade=gathering?Math.max(0,1-(now-(panel._revealAt||now))/650):1;
      for(const p of particles){const dx=w*.5-p.x,dy=h*.5-p.y,angle=Math.sin(p.x*.008+p.phase+elapsed*.00022)+Math.cos(p.y*.009-p.phase+elapsed*.00018);p.x+=Math.cos(angle*2.1)*p.speed+dx*(gathering?.09:.0017);p.y+=Math.sin(angle*2.1)*p.speed+dy*(gathering?.09:.0017);if(!gathering&&(p.x<-8||p.x>w+8||p.y<-8||p.y>h+8)){p.x=Math.random()*w;p.y=Math.random()*h;}ctx.beginPath();ctx.fillStyle=p.layer===0?ORANGE:theme.text;ctx.globalAlpha=(.12+(1-p.layer*.22)*.48)*fade;ctx.shadowColor=p.layer===0?ORANGE:theme.text;ctx.shadowBlur=p.layer===0?9:5;ctx.arc(p.x,p.y,p.size,0,Math.PI*2);ctx.fill();}
      ctx.globalAlpha=1;ctx.shadowBlur=0;if(gathering&&fade<=0){stopCanvas();return;}raf=requestAnimationFrame(draw);
    }
    function startCanvas(){if(reduceMotion.matches||!canvas.getContext)return;ctx=canvas.getContext("2d",{alpha:true,desynchronized:true});if(!ctx)return;resize();seedParticles(140);if(typeof ResizeObserver==="function"){resizeObserver=new ResizeObserver(resize);resizeObserver.observe(stage);}else{window.addEventListener("resize",resize);resizeFallback=true;}raf=requestAnimationFrame(draw);}
    function onVisibility(){pageVisible=!document.hidden;if(pageVisible&&visible&&!raf&&lifecycle.state==="running"&&ctx)raf=requestAnimationFrame(draw);else if(!pageVisible)stopCanvas();}
    document.addEventListener("visibilitychange",onVisibility);
    if(typeof IntersectionObserver==="function"){intersection=new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting!==false;if(visible&&pageVisible&&!raf&&lifecycle.state==="running"&&ctx)raf=requestAnimationFrame(draw);else if(!visible)stopCanvas();});intersection.observe(panel);}
    if(typeof MutationObserver==="function"){mutationObserver=new MutationObserver(()=>{if(!panel.isConnected)dispose();});mutationObserver.observe(document.documentElement,{childList:true,subtree:true});}
    if(!reduceMotion.matches)startCanvas();
    const api={element:panel,signal:controller.signal,fail:showError, reveal(image,onComplete){
      if(disposed)return;lifecycle.complete();panel._revealAt=performance.now();image.className="generation-loader-result";image.alt=image.alt||"Generated image";stage.setAttribute("aria-hidden","false");stage.append(image);panel.classList.add("is-revealing");
      if(!ctx||reduceMotion.matches)panel.classList.add("is-revealed");
      window.setTimeout(()=>{if(disposed)return;onComplete?.(image);dispose();},reduceMotion.matches?180:720);
    },dispose};
    activeLoader=api;return api;
  }
  window.PrimesupaGenerationLoader={create};
})();
