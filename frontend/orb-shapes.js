/* Pure deterministic geometry helpers for the Primesupa Living Orb. */
(function(root,factory){
  const api=factory();
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  if(root)root.PrimesupaOrbShapes=api;
})(typeof globalThis!=="undefined"?globalThis:null,function(){
  "use strict";
  // A detailed shape can take the AI a while; waiting beats showing an unrelated stand-in.
  const SKETCH_WAIT_MS=24000;
  const TYPES=new Set(["box","sphere","cylinder","cone","pyramid","torus","capsule","plane","mesh"]);
  const meshCache=new WeakMap();
  function seededRandom(seed){
    let state=(Number(seed)>>>0)||0x6d2b79f5;
    return function(){state=(state+0x6d2b79f5)|0;let t=Math.imul(state^state>>>15,1|state);t^=t+Math.imul(t^t>>>7,61|t);return((t^t>>>14)>>>0)/4294967296;};
  }
  function seededPermutation(count,seed){
    const order=new Uint32Array(count),rand=seededRandom((Number(seed)>>>0)^0x9e3779b9);
    for(let i=0;i<count;i++)order[i]=i;
    for(let i=count-1;i>0;i--){const j=Math.floor(rand()*(i+1)),value=order[i];order[i]=order[j];order[j]=value;}
    return order;
  }
  function permutePointAttributes(data,stride,order){
    const out=new data.constructor(order.length*stride);
    for(let i=0;i<order.length;i++)for(let c=0;c<stride;c++)out[i*stride+c]=data[order[i]*stride+c];
    return out;
  }
  function fibonacciSphere(count,seed){
    if(!Number.isInteger(count)||count<0||count>200000)throw new RangeError("count must be an integer from 0 to 200000");
    const rand=seededRandom(seed),out=new Float32Array(count*4),golden=Math.PI*(3-Math.sqrt(5));
    for(let i=0;i<count;i++){const y=1-2*(i+.5)/Math.max(1,count),r=Math.sqrt(Math.max(0,1-y*y)),a=golden*i;out[i*4]=Math.cos(a)*r;out[i*4+1]=y;out[i*4+2]=Math.sin(a)*r;out[i*4+3]=rand();}
    return permutePointAttributes(out,4,seededPermutation(count,seed));
  }
  function validPrimitive(p){
    if(!p||!TYPES.has(p.type)||!Array.isArray(p.pos)||p.pos.length!==3||!p.pos.every(Number.isFinite)||!Array.isArray(p.size)||p.size.length!==3||!p.size.every(n=>Number.isFinite(n)&&n>0)||!Array.isArray(p.rot)||p.rot.length!==3||!p.rot.every(Number.isFinite)||typeof p.color!=="string"||!/^#[0-9a-f]{6}$/i.test(p.color))return false;
    if(p.type!=="mesh")return true;
    if(!Array.isArray(p.vertices)||p.vertices.length<4||p.vertices.length>64||!Array.isArray(p.triangles)||p.triangles.length<4||p.triangles.length>96)return false;
    if(!p.vertices.every(v=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isFinite(n)&&n>=-.5&&n<=.5)))return false;
    return p.triangles.every(t=>Array.isArray(t)&&t.length===3&&t.every(i=>Number.isInteger(i)&&i>=0&&i<p.vertices.length)&&new Set(t).size===3);
  }
  function validateSpec(spec){
    if(!spec||typeof spec!=="object"||!Array.isArray(spec.primitives)||spec.primitives.length>36||!spec.primitives.every(validPrimitive))throw new TypeError("Invalid orb shape specification");
    return spec;
  }
  function meshGeometry(p){
    let cached=meshCache.get(p);if(cached)return cached;
    const [sx,sy,sz]=p.size,vertices=p.vertices.map(v=>[v[0]*sx,v[1]*sy,v[2]*sz]),triangles=[];let totalArea=0;
    for(const indices of p.triangles){const a=vertices[indices[0]],b=vertices[indices[1]],c=vertices[indices[2]],ab=b.map((v,i)=>v-a[i]),ac=c.map((v,i)=>v-a[i]),cross=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]],area=Math.hypot(...cross)*.5;if(area>1e-9){totalArea+=area;triangles.push({a,b,c,area,cumulative:totalArea});}}
    cached={vertices,triangles,totalArea};meshCache.set(p,cached);return cached;
  }
  function surfaceArea(p){
    if(p.type==="mesh")return meshGeometry(p).totalArea;
    const [x,y,z]=p.size;
    switch(p.type){
      case"box":return 2*(x*y+y*z+x*z);
      case"sphere":{const a=x/2,b=y/2,c=z/2;return 4*Math.PI*Math.pow((Math.pow(a*b,1.6)+Math.pow(a*c,1.6)+Math.pow(b*c,1.6))/3,1/1.6);}
      case"cylinder":{const r=(x+z)/4,h=y;return 2*Math.PI*r*h+2*Math.PI*r*r;}
      case"cone":{const r=(x+z)/4,h=y;return Math.PI*r*(r+Math.sqrt(r*r+h*h));}
      case"pyramid":return x*z+ x*Math.sqrt((z/2)**2+y*y)+z*Math.sqrt((x/2)**2+y*y);
      case"torus":{const R=(x+z)/4,r=y/4;return 4*Math.PI*Math.PI*R*r;}
      case"capsule":{const r=Math.min(x,z)/2,h=Math.max(0,y-2*r);return 2*Math.PI*r*h+4*Math.PI*r*r;}
      case"plane":return x*z;
      default:return 0;
    }
  }
  function rotate(point,rot){
    let [x,y,z]=point;const [rx,ry,rz]=rot,cx=Math.cos(rx),sx=Math.sin(rx),cy=Math.cos(ry),sy=Math.sin(ry),cz=Math.cos(rz),sz=Math.sin(rz);
    [y,z]=[y*cx-z*sx,y*sx+z*cx];[x,z]=[x*cy+z*sy,-x*sy+z*cy];[x,y]=[x*cz-y*sz,x*sz+y*cz];return[x,y,z];
  }
  function specBounds(spec){
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    for(const p of spec.primitives){const [sx,sy,sz]=p.size,axes=[rotate([sx/2,0,0],p.rot),rotate([0,sy/2,0],p.rot),rotate([0,0,sz/2],p.rot)],extent=[0,1,2].map(a=>axes.reduce((sum,v)=>sum+Math.abs(v[a]),0));
      for(let a=0;a<3;a++){min[a]=Math.min(min[a],p.pos[a]-extent[a]);max[a]=Math.max(max[a],p.pos[a]+extent[a]);}}
    return spec.primitives.length?{min,max}:{min:[0,0,0],max:[0,0,0]};
  }
  function normalizeSpec(spec){
    const b=specBounds(spec),center=b.min.map((v,i)=>(v+b.max[i])/2),half=Math.max(...b.min.map((v,i)=>(b.max[i]-v)/2)),scale=half>0?.92/half:1;
    return{label:spec.label||"",primitives:spec.primitives.map(p=>({...p,pos:p.pos.map((v,i)=>(v-center[i])*scale),size:p.size.map(v=>v*scale),rot:p.rot.slice()}))};
  }
  function sampleSurface(p,rng){
    const [sx,sy,sz]=p.size,u=rng(),v=rng(),w=rng();let q,n;
    switch(p.type){
      case"box":{
        const face=Math.floor(u*6),a=(v-.5),b=(w-.5);
        q=face===0?[sx/2,a*sy,b*sz]:face===1?[-sx/2,a*sy,b*sz]:face===2?[a*sx,sy/2,b*sz]:face===3?[a*sx,-sy/2,b*sz]:face===4?[a*sx,b*sy,sz/2]:[a*sx,b*sy,-sz/2];break;
      }
      case"sphere":case"capsule":{
        const z=2*v-1,theta=2*Math.PI*w,r=Math.sqrt(1-z*z);q=[r*Math.cos(theta)*sx/2,z*sy/2,r*Math.sin(theta)*sz/2];if(p.type==="capsule")q[1]+=q[1]>=0?Math.max(0,sy/2-Math.min(sx,sz)/2):-Math.max(0,sy/2-Math.min(sx,sz)/2);break;
      }
      case"cylinder":{
        const angle=2*Math.PI*v,r=Math.min(sx,sz)/2;if(u<.72)q=[r*Math.cos(angle),(w-.5)*sy,r*Math.sin(angle)];else{const rr=Math.sqrt(w)*r;q=[rr*Math.cos(angle),u<.86?sy/2:-sy/2,rr*Math.sin(angle)];}break;
      }
      case"cone":{
        const angle=2*Math.PI*v,r=Math.sqrt(w)*Math.min(sx,sz)/2;if(u<.8)q=[r*Math.cos(angle),sy/2-u/.8*sy,r*Math.sin(angle)];else{const rr=Math.sqrt(w)*Math.min(sx,sz)/2;q=[rr*Math.cos(angle),-sy/2,rr*Math.sin(angle)];}break;
      }
      case"pyramid":{
        const face=Math.floor(u*5);if(face===0){const r=Math.sqrt(v);q=[(w-.5)*sx*r,-sy/2+sy*r,(.5-w)*sz*r];}else{const side=face-1,t=v;q=side===0?[-sx/2+(sx/2)*t,sy/2*(1-t),-sz/2+(sz)*w]:side===1?[sx/2-(sx/2)*t,sy/2*(1-t),-sz/2+sz*w]:side===2?[-sx/2+sx*w,sy/2*(1-t),-sz/2+(sz/2)*t]:[-sx/2+sx*w,sy/2*(1-t),sz/2-(sz/2)*t];}break;
      }
      case"torus":{
        const a=2*Math.PI*v,b=2*Math.PI*w,R=Math.min(sx,sz)*.38,r=sy*.25;q=[(R+r*Math.cos(b))*Math.cos(a),r*Math.sin(b),(R+r*Math.cos(b))*Math.sin(a)];break;
      }
      case"plane":q=[(v-.5)*sx,0,(w-.5)*sz];break;
      case"mesh":{const g=meshGeometry(p);if(!g.triangles.length)return[0,0,0];const choice=u*g.totalArea,t=g.triangles.find(x=>choice<=x.cumulative)||g.triangles[g.triangles.length-1],root=Math.sqrt(v),wa=1-root,wb=root*(1-w),wc=root*w;q=[0,1,2].map(axis=>t.a[axis]*wa+t.b[axis]*wb+t.c[axis]*wc);break;}
    }
    const rotated=rotate(q,p.rot);return[rotated[0]+p.pos[0],rotated[1]+p.pos[1],rotated[2]+p.pos[2]];
  }
  function samplePrimitives(spec,count,seed,options){
    validateSpec(spec);if(!Number.isInteger(count)||count<0||count>200000)throw new RangeError("count must be an integer from 0 to 200000");
    const normalized=normalizeSpec(spec),primitives=normalized.primitives,rand=seededRandom(seed),out=new Float32Array(count*4),colors=new Array(count),kinds=new Array(count);
    const areas=primitives.map(surfaceArea),total=areas.reduce((a,b)=>a+b,0);
    if(!primitives.length||!total)return{positions:out,colors,kinds,labels:spec.label||""};
    const dust=Math.round(count*.06),volume=Math.round(count*.10),surface=count-dust-volume;
    const cumulative=[],volumeCumulative=[],volumes=primitives.map(p=>Math.max(.000001,p.size[0]*p.size[1]*p.size[2]));
    let aTotal=0,vTotal=0,allVolumes=volumes.reduce((a,b)=>a+b,0);
    for(let i=0;i<primitives.length;i++){aTotal+=areas[i]/total;cumulative.push(aTotal);vTotal+=volumes[i]/allVolumes;volumeCumulative.push(vTotal);}
    const pick=weights=>{const r=rand(),i=weights.findIndex(v=>r<=v);return i<0?weights.length-1:i;};
    const write=(i,p,q,kind,gain)=>{const k=i*4;out[k]=q[0];out[k+1]=q[1];out[k+2]=q[2];out[k+3]=rand();colors[i]=p.color.toUpperCase()+":"+gain.toFixed(4);kinds[i]=kind;};
    for(let i=0;i<surface;i++){const p=primitives[pick(cumulative)];write(i,p,sampleSurface(p,rand),"surface",1+(rand()-.5)*.16);}
    for(let i=surface;i<surface+volume;i++){const p=primitives[pick(volumeCumulative)],edge=sampleSurface(p,rand),fill=Math.cbrt(rand());write(i,p,edge.map((v,a)=>p.pos[a]+(v-p.pos[a])*fill),"volume",.96+rand()*.08);}
    for(let i=surface+volume;i<count;i++){const k=i*4,theta=rand()*Math.PI*2,z=rand()*2-1,r=Math.sqrt(1-z*z),radius=1.05+rand()*.28;out[k]=Math.cos(theta)*r*radius;out[k+1]=z*radius;out[k+2]=Math.sin(theta)*r*radius;out[k+3]=rand();colors[i]="#AABBDD:1.0000";kinds[i]="dust";}
    const preserve=!!(options&&options.preserveOrder),order=preserve?Uint32Array.from({length:count},(_,i)=>i):seededPermutation(count,seed);
    return{positions:preserve?out:permutePointAttributes(out,4,order),colors:Array.from(order,i=>colors[i]),kinds:Array.from(order,i=>kinds[i]),labels:typeof spec.label==="string"?spec.label.replace(/[<>]/g,"").slice(0,40):""};
  }


  function mortonPart(value){let x=value&1023;x=(x|(x<<16))&0x030000FF;x=(x|(x<<8))&0x0300F00F;x=(x|(x<<4))&0x030C30C3;x=(x|(x<<2))&0x09249249;return x>>>0;}
  function mortonKey(points,index){const o=index*3,q=a=>Math.max(0,Math.min(1023,Math.round((points[o+a]+1)*511.5)));return(mortonPart(q(0))|(mortonPart(q(1))<<1)|(mortonPart(q(2))<<2))>>>0;}
  function matchPointClouds(source,target){if(!(source instanceof Float32Array)||!(target instanceof Float32Array)||source.length!==target.length||source.length%3)throw new TypeError("Point clouds must be equally sized Float32Array values");const n=source.length/3;if(n>200000)throw new RangeError("Point cloud is too large");const a=Array.from({length:n},(_,i)=>i),b=a.slice();a.sort((x,y)=>mortonKey(source,x)-mortonKey(source,y)||x-y);b.sort((x,y)=>mortonKey(target,x)-mortonKey(target,y)||x-y);const order=new Uint32Array(n);for(let i=0;i<n;i++)order[a[i]]=b[i];return order;}

  function isOrbShapeRequest(value){
    const text=String(value||"").trim();
    if(!text||text.length>12000)return false;
    const action=/\b(create|generate|make|build|shape|morph|turn|transform|render|design)\b|\b(cr[eé]e|g[eé]n[eè]re|fabrique|r[eé]alise)\b|(?:أنشئ|اصنع|ارسم|ولّد|حوّل|حول)/i;
    const orb=/\b(orbs?|particle\s+orbs?|living\s+orb|orb\s+particles?)\b|(?:الأجرام|الكرة\s+الجسيمية|الأجرام\s+الجسيمية)/i;
    const visual=/\b(image|pic(?:ture)?s?|photo|photograph|illustration|drawing|sketch|painting|artwork|wallpaper|poster|avatar|logo|temple|house|home|car|vehicle|whale|dolphin|fish|cat|dog|bird|dragon|castle|tree|flower|chair|table|robot|spaceship|airplane|plane|boat|ship|mountain|island|building|tower|bridge|statue|person|human|character)\b|(?:صورة|تصميم|رسم|معبد|بيت|منزل|سيارة|حوت|قطة|كلب|طائر|تنين|قلعة|شجرة|زهرة|جسر|تمثال)/i;
    const imageIntent=/\b(image|pic(?:ture)?s?|photo|photograph|illustration|drawing|sketch|painting|artwork|wallpaper|poster|avatar|logo)\b|(?:صورة)/i;
    return action.test(text)&&(orb.test(text)||(visual.test(text)&&!imageIntent.test(text)));
  }
  function imageAspectRatioForPrompt(prompt){
    const text=String(prompt||"").toLowerCase().replace(/\s+/g," ");
    const ratios=["16:9","9:16","4:3","3:4","3:2","2:3","1:1"];
    for(const ratio of ratios){
      const compact=ratio.replace(":","\\s*[:/]\\s*");
      if(new RegExp("(?<!\\d)"+compact+"(?!\\d)","i").test(text))return ratio.replace(":"," / ");
    }
    if(/\b(portrait|vertical|story)\b/.test(text))return"9 / 16";
    if(/\b(landscape|wide|cinematic)\b/.test(text))return"16 / 9";
    return"1 / 1";
  }
  function imagePresentationMode(animation,webgl2Available){
    return animation==="full"&&webgl2Available?"orb":"panel";
  }
  function createImageArrivalGate(onSketch,onReveal){
    let state="waiting",sketch=null,cleaned=false;
    return Object.freeze({
      sketchReady(value){
        if(cleaned||state!=="waiting"||!value)return false;
        sketch=value;
        if(typeof onSketch==="function")onSketch(value);
        return true;
      },
      imageReady(image){
        if(cleaned||state==="revealing"||!image)return false;
        state="revealing";
        if(typeof onReveal==="function")onReveal(image,sketch);
        return true;
      },
      cleanup(){if(cleaned)return false;cleaned=true;state="cleaned";sketch=null;return true;},
      get state(){return state;},
      get sketch(){return sketch;}
    });
  }
  function createRetryOnce(callback){
    let used=false;
    return function retryOnce(...args){
      if(used)return false;
      used=true;
      if(typeof callback==="function")callback(...args);
      return true;
    };
  }
  async function requestShapeSketch(prompt,signal){
    const normalized=typeof prompt==="string"?prompt.trim().replace(/\s+/g," "):"";
    if(!normalized||normalized.length>500||typeof fetch!=="function"||typeof AbortController!=="function")return null;
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),SKETCH_WAIT_MS);
    const onAbort=()=>controller.abort(signal&&signal.reason);
    if(signal){
      if(signal.aborted)controller.abort(signal.reason);
      else signal.addEventListener("abort",onAbort,{once:true});
    }
    try{
      const csrf=typeof window!=="undefined"&&window.primesupaCsrfToken?window.primesupaCsrfToken:"";
      const response=await fetch("/api/shape-sketch",{
        method:"POST",credentials:"same-origin",
        headers:{"Content-Type":"application/json","X-CSRF-Token":csrf,"X-Requested-With":"XMLHttpRequest"},
        body:JSON.stringify({prompt:normalized}),signal:controller.signal
      });
      if(!response.ok)return null;
      const payload=await response.json();
      const sketch=payload&&payload.sketch;
      if(!sketch||typeof sketch.label!=="string"||sketch.label.length>40)return null;
      try{validateSpec(sketch);}catch(_){return null;}
      return sketch;
    }catch(_){return null;}
    finally{
      clearTimeout(timeout);
      if(signal)signal.removeEventListener("abort",onAbort);
    }
  }
  return Object.freeze({seededRandom,seededPermutation,permutePointAttributes,matchPointClouds,fibonacciSphere,surfaceArea,validateSpec,specBounds,normalizeSpec,samplePrimitives,requestShapeSketch,imageAspectRatioForPrompt,imagePresentationMode,createImageArrivalGate,createRetryOnce,isOrbShapeRequest});
});
