import * as pdfjsLib from "/vendor/pdfjs/6.5.438/build/pdf.mjs";
import { clampZoom, pageVisibilityWindow, shouldReleasePage, MAX_CONCURRENT_PDF_RENDERS } from "./pdf-viewer-state.mjs";

const VENDOR="/vendor/pdfjs/6.5.438/";
pdfjsLib.GlobalWorkerOptions.workerSrc=VENDOR+"build/pdf.worker.mjs";
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
export const $=(selector,root)=>{const element=root?.querySelector(selector);if(!element)throw new Error("PDF viewer element "+selector+" not found");return element;};
const reducedMotion=window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export async function openPdfViewer({id,title,fileName,modal,root,onFallback,onController}){
  const scroll=$("#pdfViewerScroll",root),pagesHost=$("#pdfViewerPages",root),thumbs=$("#pdfViewerThumbnails",root);
  const loading=$("#pdfViewerLoading",root),errorPanel=$("#pdfViewerError",root),progress=$("#pdfViewerProgress",root);
  const pageInput=$("#pdfViewerPageInput",root),pageTotal=$("#pdfViewerPageTotal",root),live=$("#pdfViewerLive",root);
  const controls=$("#pdfViewerControls",root),rail=$("#pdfViewerRail",root);
  loading.hidden=false;progress.hidden=false;errorPanel.hidden=true;pagesHost.replaceChildren();thumbs.replaceChildren();
  const aborter=new AbortController(),renderQueue=[],renderTasks=new Map(),rendered=new Set(),thumbRendered=new Set();
  let pdf=null,loadingTask=null,closed=false,loadTimeoutId=null,activeRenders=0,currentPage=1,zoom=1,fitMode="width",pageInfo=[],intersection=null,thumbObserver=null,removalObserver=null,idleTimer=null,raf=0,lastTap=0,pinchStart=0,pinchZoom=1;
  const cleanupObservers=()=>{intersection?.disconnect();thumbObserver?.disconnect();};
  const announce=message=>{live.textContent=message;};
  const pageScale=info=>{
    const base=info.page.getViewport({scale:1});
    const available=Math.max(240,scroll.clientWidth-64);
    let scale=available/base.width;
    if(fitMode==="page")scale=Math.min(scale,Math.max(240,scroll.clientHeight-100)/base.height);
    return clamp(scale*zoom,.5,3);
  };
  const setError=(heading,message,retryable=true)=>{
    loading.hidden=true;progress.hidden=true;errorPanel.hidden=false;renderQueue.length=0;
    $("#pdfViewerErrorTitle",root).textContent=heading;
    $("#pdfViewerErrorMessage",root).textContent=message;
    $("#pdfViewerRetry",root).hidden=!retryable;
    $("#pdfViewerErrorDownload",root).onclick=()=>{const a=document.createElement("a");a.href="/api/files/"+encodeURIComponent(id);a.download=fileName;a.click();};
  };
  const cancelPage=index=>{
    const task=renderTasks.get(index);
    if(task){try{task.cancel();}catch{}renderTasks.delete(index);}
    const wrapper=pagesHost.children[index-1],canvas=wrapper?.querySelector("canvas");
    if(canvas){canvas.width=0;canvas.height=0;canvas.remove();}
    wrapper?.querySelectorAll(".pdf-viewer-link").forEach(link=>link.remove());
    wrapper?.classList.remove("is-rendered");rendered.delete(index);
  };
  const updateCurrent=()=>{
    if(closed)return;
    const center=scroll.getBoundingClientRect().top+scroll.clientHeight/2;
    let best=1,distance=Infinity;
    [...pagesHost.children].forEach((el,i)=>{const r=el.getBoundingClientRect(),d=Math.abs((r.top+r.bottom)/2-center);if(d<distance){distance=d;best=i+1;}});
    if(best!==currentPage){currentPage=best;pageInput.value=String(best);announce("Page "+best+" of "+pageInfo.length);updateThumbSelection();releaseDistantPages();}
  };
  const updateThumbSelection=()=>{
    [...thumbs.children].forEach((button,i)=>{if(i+1===currentPage){button.setAttribute("aria-current","page");if(button.offsetParent)button.scrollIntoView({block:"nearest",behavior:reducedMotion?"auto":"smooth"});}else button.removeAttribute("aria-current");});
  };
  const enqueue=(index,thumbnail=false)=>{
    if(closed||!pageInfo[index-1])return;
    if(thumbnail){if(thumbRendered.has(index))return;renderQueue.push({index,thumbnail:true});}
    else if(!rendered.has(index)&&!renderTasks.has(index)&&!renderQueue.some(x=>x.index===index&&!x.thumbnail))renderQueue.push({index,thumbnail:false});
    pump();
  };
  const pump=()=>{
    while(!closed&&activeRenders<MAX_CONCURRENT_PDF_RENDERS&&renderQueue.length){
      const job=renderQueue.shift();
      if(!job.thumbnail&&shouldReleasePage(job.index,currentPage,1))continue;
      activeRenders++;
      (job.thumbnail?renderThumbnail(job.index):renderPage(job.index)).catch(err=>{if(!closed&&err?.name!=="RenderingCancelledException")setError("A page could not be rendered","This page could not be displayed. Try again or download the document.",true);}).finally(()=>{activeRenders--;pump();});
    }
  };
  const renderThumbnail=async index=>{
    if(closed||thumbRendered.has(index))return;
    const page=pageInfo[index-1].page,button=thumbs.children[index-1],viewport=page.getViewport({scale:Math.min(0.19,110/page.getViewport({scale:1}).width)});
    const canvas=document.createElement("canvas"),ratio=Math.min(1,1.5/(window.devicePixelRatio||1));
    canvas.width=Math.max(1,Math.floor(viewport.width*ratio));canvas.height=Math.max(1,Math.floor(viewport.height*ratio));
    canvas.style.width=viewport.width+"px";canvas.style.height=viewport.height+"px";
    const context=canvas.getContext("2d",{alpha:false});
    await page.render({canvasContext:context,viewport,transform:ratio===1?null:[ratio,0,0,ratio,0,0],intent:"display"}).promise;
    if(closed)return;
    button.replaceChildren(canvas,Object.assign(document.createElement("span"),{textContent:String(index)}));
    thumbRendered.add(index);
  };
  const renderPageLinks=async(page,viewport,wrapper)=>{
    const annotations=await page.getAnnotations({intent:"display"});
    if(closed)return;
    for(const annotation of annotations){
      if(annotation.subtype!=="Link"||!annotation.url)continue;
      let target;try{target=new URL(annotation.url);}catch{continue;}
      if(target.protocol!=="https:")continue;
      const rect=viewport.convertToViewportRectangle(annotation.rect);
      const left=Math.min(rect[0],rect[2]),top=Math.min(rect[1],rect[3]);
      const link=document.createElement("a");link.className="pdf-viewer-link";link.href=target.href;link.target="_blank";link.rel="noopener noreferrer";
      link.setAttribute("aria-label",String(annotation.title||"Open secure link").slice(0,160));
      link.style.left=left+"px";link.style.top=top+"px";link.style.width=Math.abs(rect[2]-rect[0])+"px";link.style.height=Math.abs(rect[3]-rect[1])+"px";
      wrapper.append(link);
    }
  };
  const renderPage=async index=>{
    if(closed||rendered.has(index))return;
    const info=pageInfo[index-1],wrapper=pagesHost.children[index-1];if(!wrapper)return;
    const viewport=info.page.getViewport({scale:pageScale(info)});
    wrapper.style.width=viewport.width+"px";wrapper.style.height=viewport.height+"px";
    const canvas=document.createElement("canvas"),dpr=Math.min(2,window.devicePixelRatio||1);
    canvas.width=Math.max(1,Math.floor(viewport.width*dpr));canvas.height=Math.max(1,Math.floor(viewport.height*dpr));
    canvas.style.width=viewport.width+"px";canvas.style.height=viewport.height+"px";
    wrapper.querySelector(".pdf-viewer-page-skeleton")?.remove();wrapper.append(canvas);
    const task=info.page.render({canvasContext:canvas.getContext("2d",{alpha:false}),viewport,transform:dpr===1?null:[dpr,0,0,dpr,0,0],intent:"display"});
    renderTasks.set(index,task);
    try{await task.promise;if(!closed){await renderPageLinks(info.page,viewport,wrapper);if(!closed&&!shouldReleasePage(index,currentPage,1)){wrapper.classList.add("is-rendered");rendered.add(index);}else cancelPage(index);}}
    catch(err){if(err?.name!=="RenderingCancelledException")throw err;}
    finally{if(renderTasks.get(index)===task)renderTasks.delete(index);}
  };
  const releaseDistantPages=()=>{
    for(let i=1;i<=pageInfo.length;i++)if(shouldReleasePage(i,currentPage,1))cancelPage(i);
  };
  const renderWindow=()=>{
    const window=pageVisibilityWindow(currentPage,pageInfo.length,1,1);
    for(let i=window.start;i<=window.end;i++)enqueue(i);
  };
  const scrollToPage=(page)=>{
    const target=clamp(Number(page)||1,1,pageInfo.length);
    pagesHost.children[target-1]?.scrollIntoView({behavior:reducedMotion?"auto":"smooth",block:"start"});
    currentPage=target;pageInput.value=String(target);announce("Page "+target+" of "+pageInfo.length);updateThumbSelection();
    enqueue(target);enqueue(Math.min(pageInfo.length,target+1));
  };
  const rerender=()=>{
    for(const i of [...renderTasks.keys()])cancelPage(i);
    for(let i=1;i<=pageInfo.length;i++){const wrapper=pagesHost.children[i-1];if(wrapper){const canvas=wrapper.querySelector("canvas");if(canvas){canvas.width=0;canvas.height=0;canvas.remove();}wrapper.querySelectorAll(".pdf-viewer-link").forEach(link=>link.remove());wrapper.classList.remove("is-rendered");wrapper.querySelector(".pdf-viewer-page-skeleton")||wrapper.append(Object.assign(document.createElement("div"),{className:"pdf-viewer-page-skeleton"}));wrapper.style.width="";wrapper.style.height="";}}
    rendered.clear();renderWindow();
  };
  const setZoom=value=>{
    const next=clampZoom(value);if(next===zoom)return;
    zoom=next;fitMode="manual";$("#pdfViewerZoomLabel",root).textContent=Math.round(zoom*100)+"%";
    pagesHost.style.transform="scale("+next+")";pagesHost.style.transformOrigin="top center";
    if(raf)cancelAnimationFrame(raf);
    raf=requestAnimationFrame(()=>{pagesHost.style.transform="";rerender();});
  };
  const reveal=()=>{
    loading.hidden=true;progress.hidden=true;
    intersection=new IntersectionObserver(entries=>entries.forEach(entry=>{
      const index=Number(entry.target.dataset.page);
      if(entry.isIntersecting){enqueue(index);enqueue(Math.min(pageInfo.length,index+1));}
    }),{root:scroll,rootMargin:"800px 0px"});
    [...pagesHost.children].forEach(el=>intersection.observe(el));
    thumbObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting)enqueue(Number(entry.target.dataset.page),true);}),{root:thumbs,rootMargin:"160px"});
    [...thumbs.children].forEach(el=>thumbObserver.observe(el));
    renderWindow();updateThumbSelection();
  };
  const showControls=()=>{
    controls.classList.remove("is-idle");window.clearTimeout(idleTimer);
    idleTimer=window.setTimeout(()=>controls.classList.add("is-idle"),2000);
  };
  const keydown=event=>{
    if(closed||modal.hidden)return;
    showControls();
    if(event.key==="Escape"){event.preventDefault();modal.querySelector("[data-pdf-preview-close]")?.click();return;}
    if(event.target instanceof HTMLInputElement||event.target instanceof HTMLButtonElement)return;
    if(event.key==="ArrowRight"||event.key==="PageDown"){event.preventDefault();scrollToPage(currentPage+1);}
    else if(event.key==="ArrowLeft"||event.key==="PageUp"){event.preventDefault();scrollToPage(currentPage-1);}
    else if(event.key==="+ "||event.key==="="||event.key==="+"){event.preventDefault();setZoom(zoom+.1);}
    else if(event.key==="-"){event.preventDefault();setZoom(zoom-.1);}
    else if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="p"){event.preventDefault();print();}
  };
  const print=async()=>{
    if(closed||!pdf)return;
    const win=window.open("about:blank","_blank");if(!win)return;win.opener=null;
    win.document.write("<!doctype html><title>"+String(title).replace(/[&<>"]/g,"")+"</title><style>body{margin:0}img{display:block;width:100%;break-after:page;page-break-after:always}</style>");
    for(let i=1;i<=pageInfo.length;i++){
      const page=pageInfo[i-1].page,viewport=page.getViewport({scale:1.5}),canvas=document.createElement("canvas");
      canvas.width=Math.floor(viewport.width);canvas.height=Math.floor(viewport.height);
      await page.render({canvasContext:canvas.getContext("2d"),viewport}).promise;
      const image=new win.Image();image.src=canvas.toDataURL("image/png");
      await new Promise(resolve=>{image.onload=resolve;image.onerror=resolve;});win.document.body.append(image);
      canvas.width=0;canvas.height=0;
    }
    win.document.close();win.focus();win.print();
  };
  const focusables=()=>[...modal.querySelectorAll('button:not([disabled]),input:not([disabled]),[tabindex="0"]')].filter(el=>!el.hidden&&el.offsetParent!==null);
  const trap=event=>{
    if(event.key!=="Tab"||closed)return;
    const list=focusables();if(!list.length)return;
    if(event.shiftKey&&document.activeElement===list[0]){event.preventDefault();list[list.length-1].focus();}
    else if(!event.shiftKey&&document.activeElement===list[list.length-1]){event.preventDefault();list[0].focus();}
  };
  const onResize=()=>{if(fitMode!=="manual")rerender();};
  const onScroll=()=>{updateCurrent();showControls();};
  const onPointer=()=>showControls();
  const onDoubleTap=event=>{
    const now=Date.now();if(now-lastTap<320){event.preventDefault();setZoom(zoom>1?1:1.6);}lastTap=now;
  };
  const touchStart=event=>{if(event.touches.length===2){pinchStart=Math.hypot(event.touches[0].clientX-event.touches[1].clientX,event.touches[0].clientY-event.touches[1].clientY);pinchZoom=zoom;}};
  const touchMove=event=>{if(event.touches.length===2&&pinchStart){const d=Math.hypot(event.touches[0].clientX-event.touches[1].clientX,event.touches[0].clientY-event.touches[1].clientY);zoom=clampZoom(pinchZoom*d/pinchStart);fitMode="manual";pagesHost.style.transform="scale("+zoom/pinchZoom+")";pagesHost.style.transformOrigin="top center";$("#pdfViewerZoomLabel",root).textContent=Math.round(zoom*100)+"%";}};
  const touchEnd=()=>{if(pinchStart){pinchStart=0;pagesHost.style.transform="";rerender();}};
  const controller={
    print,
    close(){
      if(closed)return;closed=true;aborter.abort();cleanupObservers();window.clearTimeout(idleTimer);if(raf)cancelAnimationFrame(raf);
      for(const task of renderTasks.values())try{task.cancel();}catch{}
      renderTasks.clear();renderQueue.length=0;
      if(loadingTask&&!pdf)loadingTask.destroy().catch(()=>{});
      window.clearTimeout(loadTimeoutId);removalObserver?.disconnect();
      if(pdf)pdf.destroy().catch(()=>{});
      scroll.removeEventListener("scroll",onScroll);scroll.removeEventListener("pointermove",onPointer);scroll.removeEventListener("pointerdown",onPointer);scroll.removeEventListener("dblclick",onDoubleTap);
      scroll.removeEventListener("touchstart",touchStart);scroll.removeEventListener("touchmove",touchMove);scroll.removeEventListener("touchend",touchEnd);
      document.removeEventListener("keydown",keydown);modal.removeEventListener("keydown",trap);window.removeEventListener("resize",onResize);
      pagesHost.replaceChildren();thumbs.replaceChildren();pdf=null;
    }
  };
  removalObserver=new MutationObserver(()=>{if(!modal.isConnected)controller.close();});
  if(document.body)removalObserver.observe(document.body,{childList:true,subtree:true});
  onController?.(controller);
  $("#pdfViewerRetry",modal).onclick=()=>{controller.close();openPdfViewer({id,title,fileName,modal,root,onFallback,onController}).then(next=>Object.assign(controller,next));};
  const more=$("#pdfViewerMore",modal),moreMenu=$("#pdfViewerMoreMenu",modal);
  if(more)more.onclick=()=>{moreMenu.hidden=!moreMenu.hidden;more.setAttribute("aria-expanded",String(!moreMenu.hidden));};
  const morePrint=$("#pdfViewerMorePrint",modal);if(morePrint)morePrint.onclick=()=>{moreMenu.hidden=true;print();};
  const moreOpen=$("#pdfViewerMoreOpen",modal);if(moreOpen)moreOpen.onclick=()=>{moreMenu.hidden=true;window.open("/api/files/"+encodeURIComponent(id)+"?preview=1","_blank","noopener,noreferrer");};
  const railToggle=$("#pdfViewerRailToggle",modal);if(railToggle)railToggle.onclick=()=>{const mobile=window.matchMedia("(max-width:760px)").matches;if(mobile)rail.classList.toggle("is-mobile-open");else rail.classList.toggle("is-collapsed");railToggle.setAttribute("aria-expanded",String(mobile?rail.classList.contains("is-mobile-open"):!rail.classList.contains("is-collapsed")));};
  const zoomOut=$("#pdfViewerZoomOut",modal);if(zoomOut)zoomOut.onclick=()=>setZoom(zoom-.1);
  const zoomIn=$("#pdfViewerZoomIn",modal);if(zoomIn)zoomIn.onclick=()=>setZoom(zoom+.1);
  const fit=$("#pdfViewerFit",modal);if(fit)fit.onclick=()=>{fitMode=fitMode==="width"?"page":"width";zoom=1;$("#pdfViewerZoomLabel",root).textContent=fitMode==="width"?"Fit width":"Fit page";rerender();};
  pageInput.onchange=()=>scrollToPage(pageInput.value);
  pageInput.onkeydown=event=>{showControls();if(event.key==="Enter"){scrollToPage(pageInput.value);pageInput.blur();}};
  controls.onfocusin=showControls;
  scroll.addEventListener("scroll",onScroll,{passive:true});
  scroll.addEventListener("pointermove",onPointer,{passive:true});
  scroll.addEventListener("pointerdown",onPointer,{passive:true});
  scroll.addEventListener("dblclick",onDoubleTap);
  scroll.addEventListener("touchstart",touchStart,{passive:true});scroll.addEventListener("touchmove",touchMove,{passive:true});scroll.addEventListener("touchend",touchEnd,{passive:true});
  document.addEventListener("keydown",keydown);modal.addEventListener("keydown",trap);window.addEventListener("resize",onResize);
  const timeoutPromise=new Promise((_,reject)=>{
    loadTimeoutId=window.setTimeout(()=>{
      const timeoutError=Object.assign(new Error("The PDF took more than 30 seconds to prepare. Retry or download the document."),{kind:"timeout"});
      reject(timeoutError);
      aborter.abort();
      if(loadingTask)loadingTask.destroy().catch(()=>{});
    },30000);
  });
  try{
    await Promise.race([(async()=>{
    const response=await fetch("/api/files/"+encodeURIComponent(id),{credentials:"same-origin",signal:aborter.signal});
    if(response.status===404||response.status===410)throw Object.assign(new Error("This PDF may have expired or is no longer available. You can still try downloading it."),{kind:"expired"});
    if(!response.ok)throw Object.assign(new Error("We couldn't retrieve this PDF. Check your connection and try again."),{kind:"network"});
    const bytes=new Uint8Array(await response.arrayBuffer());
    if(closed)return controller;
    loadingTask=pdfjsLib.getDocument({data:bytes,isEvalSupported:false,enableScripting:false,enableXfa:false,useWasm:false,cMapUrl:VENDOR+"web/cmaps/",cMapPacked:true,standardFontDataUrl:VENDOR+"web/standard_fonts/"});
    pdf=await loadingTask.promise;
    if(closed){await pdf.destroy();return controller;}
    $("#pdfViewerMeta",modal).textContent=pdf.numPages+" pages · "+(bytes.byteLength<1048576?(bytes.byteLength/1024).toFixed(0)+" KB":(bytes.byteLength/1048576).toFixed(1)+" MB");
    pageTotal.textContent="/ "+pdf.numPages;pageInput.max=String(pdf.numPages);
    for(let i=1;i<=pdf.numPages;i++){
      const page=await pdf.getPage(i);if(closed)return controller;
      const view=page.getViewport({scale:1}),wrapper=document.createElement("section");
      wrapper.className="pdf-viewer-page";wrapper.dataset.page=String(i);wrapper.style.aspectRatio=view.width+"/"+view.height;
      wrapper.style.width="min(100%, "+Math.min(850,view.width*1.1)+"px)";wrapper.style.minHeight="240px";
      wrapper.append(Object.assign(document.createElement("div"),{className:"pdf-viewer-page-skeleton"}));pagesHost.append(wrapper);
      pageInfo.push({page,width:view.width,height:view.height});
      const button=document.createElement("button");button.type="button";button.className="pdf-viewer-thumb";button.dataset.page=String(i);button.setAttribute("aria-label","Go to page "+i);button.append(Object.assign(document.createElement("div"),{className:"pdf-viewer-thumb-skeleton"}),Object.assign(document.createElement("span"),{textContent:String(i)}));button.addEventListener("click",()=>{scrollToPage(i);rail.classList.remove("is-mobile-open");});thumbs.append(button);
    }
    reveal();showControls();
    })(),timeoutPromise]);
  }catch(err){
    if(closed||err?.name==="AbortError")return controller;
    if(err?.kind==="timeout")setError("This PDF is taking too long",err.message,true);
    else if(err?.kind==="network"&&err.message.includes("retrieve"))setError("Connection problem",err.message,true);
    else if(err?.kind==="expired")setError("This PDF is no longer available",err.message,true);
    else if(err?.name==="PasswordException")setError("This PDF is password-protected","This document needs a password. Download it and open it with a PDF reader.",true);
    else if(err?.kind==="network")setError("Connection problem",err.message,true);
    else setError("This PDF could not be opened","The file may be damaged or use a feature this viewer cannot display. Try downloading it.",true);
    console.error("PDF viewer initialization failed:",err);
  }finally{
    window.clearTimeout(loadTimeoutId);loadTimeoutId=null;
  }
  return controller;
}
