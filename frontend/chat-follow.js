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
  const PAD=24;
  const NEAR_BOTTOM=80;
  const SCROLL_EPSILON=2;

  // Keep the newest content in view, including replies taller than the viewport.
  function computeFollowTarget(m){
    const maxTop=Math.max(0,m.scrollHeight-m.clientHeight);
    const hiddenBelow=m.articleBottom-m.containerBottom+PAD;
    if(hiddenBelow<=0)return null;
    const target=Math.min(maxTop,Math.max(0,m.scrollTop+hiddenBelow));
    return target>m.scrollTop+1?target:null;
  }

  // Scroll events are the source of truth for manual input. This covers wheel,
  // touchpad, touch, keyboard and native scrollbar dragging without intercepting them.
  function updateFollowState(follow,delta,remaining){
    if(delta< -SCROLL_EPSILON)return false;
    if(remaining<=NEAR_BOTTOM)return true;
    return follow;
  }

  function init(win){
    const doc=win&&win.document;
    const messages=doc&&doc.getElementById("messages");
    if(!messages)return;
    let follow=true,frame=0,lastTop=messages.scrollTop,expectedScrollTop=null,observed=null,resizer=null;
    const distance=()=>Math.max(0,messages.scrollHeight-messages.clientHeight-messages.scrollTop);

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
        containerBottom:box.bottom,articleBottom:rect.bottom
      });
      if(target===null)return;
      messages.scrollTo({top:target,behavior:"instant"});
      expectedScrollTop=messages.scrollTop;
      lastTop=messages.scrollTop;
      // Clear the programmatic-scroll marker after the browser has dispatched
      // its scroll event. A later user gesture must never be mistaken for it.
      win.requestAnimationFrame(()=>{expectedScrollTop=null;});
    }

    function schedule(){
      if(!follow||frame)return;
      frame=win.requestAnimationFrame(run);
    }

    // Sending resumes following only if the reader was already near the bottom.
    const form=doc.getElementById("chatForm");
    if(form)form.addEventListener("submit",()=>{
      if(distance()<=NEAR_BOTTOM)follow=true;
      schedule();
    },true);

    messages.addEventListener("scroll",()=>{
      const moved=messages.scrollTop;
      const isExpected=expectedScrollTop!==null&&Math.abs(moved-expectedScrollTop)<=SCROLL_EPSILON;
      if(isExpected)expectedScrollTop=null;
      else follow=updateFollowState(follow,moved-lastTop,distance());
      lastTop=moved;
    },{passive:true});

    if(win.MutationObserver){
      new win.MutationObserver(()=>{watchLatest();schedule();})
        .observe(messages,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:["class"]});
    }

    // Observe the active message so streamed text, images and diagrams keep following.
    function watchLatest(){
      if(!win.ResizeObserver)return;
      if(!resizer)resizer=new win.ResizeObserver(schedule);
      // Observe the viewport as well as the newest message. This catches
      // viewport resizing and late image or markdown layout changes.
      if(!resizer.__messagesObserved){
        resizer.observe(messages);
        resizer.__messagesObserved=true;
      }
      const article=latest();
      if(!article||article===observed)return;
      if(observed)resizer.unobserve(observed);
      observed=article;
      resizer.observe(article);
    }
    watchLatest();
    // Schedule an initial layout pass without taking over a reader who has
    // already moved away from the bottom.
    schedule();
  }

  return {computeFollowTarget,updateFollowState,init,PAD,NEAR_BOTTOM};
});
