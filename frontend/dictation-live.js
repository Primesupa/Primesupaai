(function(root,factory){
  const api=factory();
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  if(root)root.PrimesupaDictationLive=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  const BACKOFF_MS=[1000,2000,5000];
  function createSchedulerState(){
    return {status:"idle",startedAt:0,inFlight:false,lastChunkCount:0,failures:0,nextDelayMs:null,reason:""};
  }
  function transition(state,action){
    if(!state||!action)return {state:state||createSchedulerState(),effect:"none"};
    if(action.type==="start")return {state:{...createSchedulerState(),status:"running",startedAt:Number(action.now)||0,nextDelayMs:3000},effect:"schedule"};
    if(action.type==="confirm"||action.type==="cancel")return {state:{...state,status:"stopped",inFlight:false,nextDelayMs:null,reason:action.type},effect:"abort"};
    if(action.type==="tick"){
      if(state.status!=="running")return {state,effect:"none"};
      if(Number(action.now)-state.startedAt>=60000)return {state:{...state,status:"paused",inFlight:false,nextDelayMs:null,reason:"duration"},effect:state.inFlight?"abort":"paused"};
      if(state.inFlight)return {state:{...state,nextDelayMs:3000},effect:"schedule"};
      const chunks=Math.max(0,Number(action.chunkCount)||0);
      if(chunks-state.lastChunkCount<1)return {state:{...state,nextDelayMs:3000},effect:"schedule"};
      return {state:{...state,inFlight:true,lastChunkCount:chunks,nextDelayMs:3000},effect:"transcribe"};
    }
    if(action.type==="success"){
      if(state.status!=="running"||!state.inFlight)return {state,effect:"none"};
      return {state:{...state,inFlight:false,failures:0,nextDelayMs:3000},effect:"schedule"};
    }
    if(action.type==="failure"){
      if(state.status!=="running"||!state.inFlight)return {state,effect:"none"};
      const failures=state.failures+1;
      if(failures>=3)return {state:{...state,status:"paused",inFlight:false,failures,nextDelayMs:null,reason:"failures"},effect:"paused"};
      return {state:{...state,inFlight:false,failures,nextDelayMs:BACKOFF_MS[Math.min(failures-1,BACKOFF_MS.length-1)]},effect:"schedule"};
    }
    return {state,effect:"none"};
  }
  function planTranscriptUpdate(currentText,nextText){
    const current=String(currentText||""),next=String(nextText||"");
    if(current===next)return {mode:"same",commonPrefix:Array.from(current).length,chunks:[],text:next,fadeMs:0};
    const a=Array.from(current),b=Array.from(next);let common=0;
    while(common<a.length&&common<b.length&&a[common]===b[common])common++;
    if(common===a.length&&b.length>=a.length){
      const append=b.slice(common).join("");
      const tokens=append.match(/\s*\S+\s*/gu)||[append];
      const groupSize=Math.max(1,Math.ceil(tokens.length/16)),chunks=[];
      for(let i=0;i<tokens.length;i+=groupSize)chunks.push(tokens.slice(i,i+groupSize).join(""));
      return {mode:"append",commonPrefix:common,chunks,text:next,fadeMs:0};
    }
    return {mode:"replace",commonPrefix:common,chunks:[next],text:next,fadeMs:120};
  }
  function cleanupResources(resources={}){
    const clear=resources.clearTimeoutFn||((timer)=>clearTimeout(timer));
    for(const timer of resources.timers||[])if(timer!=null)try{clear(timer);}catch(_){}
    for(const controller of resources.abortControllers||[])try{controller?.abort?.();}catch(_){}
    if(resources.animationFrame!=null&&resources.animationFrame!==0)try{resources.cancelAnimationFrameFn?.(resources.animationFrame);}catch(_){}
    try{resources.stream?.getTracks?.().forEach(track=>track.stop());}catch(_){}
    try{const closing=resources.audioContext?.state!=="closed"?resources.audioContext?.close?.():null;closing?.catch?.(()=>{});}catch(_){}
  }
  return Object.freeze({createSchedulerState,transition,planTranscriptUpdate,cleanupResources});
});
