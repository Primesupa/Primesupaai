/* Pure layout calculations and lifecycle guard for the Primesupa Living Orb. */
(function(root,factory){
  const api=factory();
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  if(root)root.PrimesupaOrbLayout=api;
})(typeof globalThis!=="undefined"?globalThis:null,function(){
  "use strict";
  const finite=value=>Number.isFinite(Number(value))?Math.max(0,Number(value)):0;

  function computeSpacerHeight(viewportH,userMsgH,headerH,composerH){
    return Math.max(0,finite(viewportH)-finite(composerH)-finite(userMsgH)-finite(headerH)-24);
  }

  function orbSizeForHost(hostRect,vw,mobile){
    const height=finite(hostRect?.height);
    const width=finite(vw);
    const cap=mobile?240:320;
    return Math.max(0,Math.floor(Math.min(cap,height*.78,width*.70)));
  }

  function scrollToPromptTarget(userMessageTop,containerTop,margin=16){
    return Math.max(0,finite(userMessageTop)-finite(containerTop)-finite(margin));
  }

  function hasClass(node,name){
    return Boolean(node?.classList?.contains?.(name)
      || String(node?.className||"").split(/\s+/).includes(name));
  }

  function dimSet(messages){
    const nodes=Array.from(messages?.children||messages||[]).filter(node=>hasClass(node,"message"));
    let newestUser=null,pendingReply=null;
    for(let i=nodes.length-1;i>=0;i--){
      const node=nodes[i];
      if(!newestUser&&hasClass(node,"user"))newestUser=node;
      if(!pendingReply&&hasClass(node,"assistant")&&hasClass(node,"pending"))pendingReply=node;
      if(newestUser&&pendingReply)break;
    }
    return nodes.filter(node=>node!==newestUser&&node!==pendingReply);
  }

  function rectsIntersect(a,b){
    if(!a||!b)return false;
    return Number(a.left)<Number(b.right)&&Number(a.right)>Number(b.left)
      &&Number(a.top)<Number(b.bottom)&&Number(a.bottom)>Number(b.top);
  }
  function overlapAlphaScale(hasOverlap){return hasOverlap?0.85:1;}
  function createOrbSpacerLifecycle(){
    let active=false,revision=0;
    const end=()=>{if(!active)return false;active=false;return true;};
    return Object.freeze({
      begin(){if(active)return false;active=true;revision++;return revision;},
      finish:end,
      fail:end,
      cancel:end,
      chatSwitch:end,
      isActive(){return active;},
      revision(){return revision;}
    });
  }

  return Object.freeze({computeSpacerHeight,orbSizeForHost,scrollToPromptTarget,dimSet,rectsIntersect,overlapAlphaScale,createOrbSpacerLifecycle});
});
