/* Pure state transitions and status copy for the Living Orb. No DOM, timers or WebGL. */
(function(root,factory){
  const api=factory();
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  if(root)root.PrimesupaOrbState=api;
})(typeof globalThis!=="undefined"?globalThis:null,function(){
  "use strict";
  const PHASES=Object.freeze({
    idle:"",thinking:"Thinking…",imageStage:"Creating your image…",morphing:"Shaping your image…",
    holding:"Finishing the image…",revealing:"Revealing your image…",writing:"Writing…",
    done:"",failed:"",cancelled:""
  });
  const ALLOWED=Object.freeze({
    idle:["thinking"],thinking:["imageStage","writing","done","failed","cancelled"],
    imageStage:["morphing","revealing","done","failed","cancelled"],
    morphing:["holding","revealing","failed","cancelled"],
    holding:["revealing","failed","cancelled"],revealing:["done","failed","cancelled"],
    writing:["done","failed","cancelled"],done:["thinking"],failed:["thinking"],cancelled:["thinking"]
  });
  const TYPES=new Set(["box","sphere","cylinder","cone","pyramid","torus","capsule","plane"]);
  function createState(options){
    const opts=options||{};
    return Object.freeze({status:"idle",phase:"",startedAt:null,updatedAt:null,sketch:null,
      sketchStatus:"waiting",error:null,requestId:0,background:opts.background||"full",
      reducedMotion:!!opts.reducedMotion,tool:null,pulse:0});
  }
  function phaseText(state){
    if(!state)return"";
    if(state.phase==="search")return"Searching the web…";
    if(state.phase==="work")return"Working it out…";
    if(state.phase==="image")return"Creating your image…";
    if(state.status==="morphing"&&state.sketch&&state.sketch.label)return"Shaping a "+state.sketch.label+"…";
    return PHASES[state.status]||"";
  }
  function validSketch(sketch){
    return !!sketch&&typeof sketch==="object"&&typeof sketch.label==="string"&&sketch.label.length<=40
      &&Array.isArray(sketch.primitives)&&sketch.primitives.length<=36
      &&sketch.primitives.every(p=>p&&TYPES.has(p.type)&&Array.isArray(p.pos)&&p.pos.length===3
        &&p.pos.every(Number.isFinite)&&Array.isArray(p.size)&&p.size.length===3
        &&p.size.every(n=>Number.isFinite(n)&&n>=.02&&n<=2)&&Array.isArray(p.rot)&&p.rot.length===3
        &&p.rot.every(Number.isFinite)&&typeof p.color==="string"&&/^#[0-9a-f]{6}$/i.test(p.color));
  }
  function transition(state,event,now){
    if(!state||!event||typeof event.type!=="string")throw new TypeError("state and event are required");
    const time=Number.isFinite(now)?now:Date.now(),type=event.type;
    if(type==="START"){
      if(["thinking","imageStage","morphing","holding","revealing","writing"].includes(state.status))return state;
      return Object.freeze({...createState({background:state.background,reducedMotion:state.reducedMotion}),
        status:"thinking",phase:"",startedAt:time,updatedAt:time,requestId:state.requestId+1});
    }
    if(type==="SKETCH_TIMEOUT"||type==="SKETCH_UNAVAILABLE"||type==="SKETCH_INVALID"){
      if(state.status!=="imageStage"||state.sketchStatus!=="waiting")return state;
      return Object.freeze({...state,sketch:null,sketchStatus:"unavailable",updatedAt:time});
    }
    if(type==="SKETCH_READY"){
      if(state.status!=="imageStage"||state.sketchStatus!=="waiting")return state;
      if(!validSketch(event.sketch))return Object.freeze({...state,sketch:null,sketchStatus:"unavailable",updatedAt:time});
      return Object.freeze({...state,sketch:event.sketch,sketchStatus:"ready",status:"morphing",updatedAt:time});
    }
    if(type==="TOOL_PHASE"){
      if(!["thinking","writing"].includes(state.status))return state;
      const phase=["search","work","image"].includes(event.phase)?event.phase:"";
      return Object.freeze({...state,phase,tool:event.tool||null,updatedAt:time});
    }
    if(type==="CHUNK"){
      if(!["thinking","writing"].includes(state.status))return state;
      return Object.freeze({...state,pulse:state.pulse+1,updatedAt:time});
    }
    const target=({IMAGE_START:"imageStage",MORPH_COMPLETE:"holding",IMAGE_READY:"revealing",
      REVEAL_COMPLETE:"done",TEXT_START:"writing",COMPLETE:"done",FAIL:"failed",
      CANCEL:"cancelled",CHAT_SWITCH:"cancelled"})[type];
    if(!target||!(ALLOWED[state.status]||[]).includes(target))return state;
    return Object.freeze({...state,status:target,phase:"",
      error:type==="FAIL"?(String(event.message||"").slice(0,240)||"Generation failed"):null,updatedAt:time});
  }
  function tick(state,now){
    if(!state||state.status!=="thinking"||!Number.isFinite(state.startedAt))return state;
    const elapsed=Math.max(0,now-state.startedAt),phase=elapsed<1500?"understanding":"";
    return phase===state.phase?state:Object.freeze({...state,phase,updatedAt:now});
  }
  function isActive(state){return !!state&&["thinking","imageStage","morphing","holding","revealing","writing"].includes(state.status);}
  function createSketchDeadline(onTimeout,options){
    const config=options||{},schedule=config.setTimeout||setTimeout,clear=config.clearTimeout||clearTimeout;
    let settled=false;
    const timer=schedule(()=>{if(settled)return;settled=true;if(typeof onTimeout==="function")onTimeout();},6000);
    return function cancelDeadline(){if(settled)return;settled=true;clear(timer);};
  }
  return Object.freeze({createState,transition,phaseText,tick,isActive,validSketch,createSketchDeadline,allowedTransitions:ALLOWED});
});
