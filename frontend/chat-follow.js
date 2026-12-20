(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  if(root)root.PrimesupaChatFollow=api;
  if(root&&root.document&&typeof root.document.addEventListener==="function"){
    const start=()=>api.init(root);
    if(root.document.readyState==="loading")root.document.addEventListener("DOMContentLoaded",start);
    else start();
  }
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  const PAD=24;          // breathing room under the newest message
  const TOP_GAP=16;      // gap above a message that is taller than the viewport
  const NEAR_BOTTOM=80;  // distance that counts as "reading the latest message"

  // Where should the chat scroll so the newest message is visible? Returns null when nothing needs to move.
  function computeFollowTarget(m){
    const maxTop=Math.max(0,m.scrollHeight-m.clientHeight);
    const viewport=m.containerBottom-m.containerTop;
    const height=m.articleBottom-m.articleTop;
    const hiddenBelow=m.articleBottom-m.containerBottom+PAD;
    if(hiddenBelow<=0)return null;
    // A very long answer starts at the top of the view so it can be read from the first line.
    const delta=height+PAD>viewport?m.articleTop-m.containerTop-TOP_GAP:hiddenBelow;
    const target=Math.min(maxTop,Math.max(0,m.scrollTop+delta));
    return target>m.scrollTop+1?target:null;
  }

  function init(win){
    const doc=win&&win.document;
    const messages=doc&&doc.getElementById("messages");
    if(!messages)return;
    let follow=true,programmaticUntil=0,frame=0,lastTop=messages.scrollTop,observed=null;
    const now=()=>(win.performance&&win.performance.now?win.performance.now():Date.now());
    const distance=()=>messages.scrollHeight-messages.clientHeight-messages.scrollTop;

    function latest(){
      const all=messages.querySelectorAll(".message");
      return all.length?all[all.length-1]:null;
    }

    function run(){
      frame=0;
      if(!follow||messages.classList.contains("orb-layout-active"))return;
      const article=latest();
      if(!article)return;
      const box=messages.getBoundingClientRect(),rect=article.getBoundingClientRect();
      const target=computeFollowTarget({
        scrollTop:messages.scrollTop,clientHeight:messages.clientHeight,scrollHeight:messages.scrollHeight,
        containerTop:box.top,containerBottom:box.bottom,articleTop:rect.top,articleBottom:rect.bottom
      });
      if(target===null)return;
      programmaticUntil=now()+200;
      messages.scrollTo({top:target,behavior:"instant"});
      lastTop=messages.scrollTop;
    }

    function schedule(){
      if(!follow||frame)return;
      frame=win.requestAnimationFrame(run);
    }

    // Following starts when you send a message and stops as soon as you scroll up to read something else.
    const form=doc.getElementById("chatForm");
    if(form)form.addEventListener("submit",()=>{follow=true;schedule();},true);
    messages.addEventListener("wheel",event=>{if(event.deltaY<0)follow=false;},{passive:true});
    messages.addEventListener("touchmove",()=>{if(distance()>NEAR_BOTTOM)follow=false;},{passive:true});
    messages.addEventListener("keydown",event=>{if(["ArrowUp","PageUp","Home"].includes(event.key))follow=false;});
    messages.addEventListener("scroll",()=>{
      const moved=messages.scrollTop;
      if(now()>programmaticUntil){
        if(distance()<=NEAR_BOTTOM)follow=true;
        else if(moved<lastTop-2)follow=false;
      }
      lastTop=moved;
    },{passive:true});

    if(win.MutationObserver){
      new win.MutationObserver(()=>{watchLatest();schedule();})
        .observe(messages,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:["class"]});
    }
    // Images, diagrams and code blocks change height after they are inserted.
    let resizer=null;
    function watchLatest(){
      if(!win.ResizeObserver)return;
      const article=latest();
      if(!article||article===observed)return;
      if(!resizer)resizer=new win.ResizeObserver(schedule);
      if(observed)resizer.unobserve(observed);
      observed=article;
      resizer.observe(article);
    }
    watchLatest();
  }

  return {computeFollowTarget,init,PAD,TOP_GAP,NEAR_BOTTOM};
});
