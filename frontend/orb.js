/* Living Orb raw WebGL2 point renderer.
 * Simplex noise is adapted from Ashima Arts / Stefan Gustavson (MIT, 2011).
 */
(function attachOrb(root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.PrimesupaOrb = api;
})(typeof globalThis !== "undefined" ? globalThis : null, function createOrbModule() {
  "use strict";

  // Vertex shader: staggered morph, two-scale blob noise, shimmer and dissolve.
  const VERTEX_SHADER = `#version 300 es
precision highp float;

in vec4 aPosSeed;
in vec3 aTarget;
in vec3 aColor;

uniform float uTime;
uniform float uMorph;
uniform float uNoiseAmp;
uniform float uNoiseFreq;
uniform float uPointSize;
uniform float uAlphaScale;
uniform float uFocal;
uniform float uAttract;
uniform vec2 uAttractTarget;
uniform float uAspect;
uniform float uPulse;
uniform float uDissolve;
uniform float uTheme;
uniform mat3 uRotation;

out float vAlpha;
out vec3 vColor;
out vec3 vNormal;

// Ashima Arts / Stefan Gustavson 3D simplex noise (MIT License).
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) {
  return 1.79284291400159 - 0.85373472095314 * r;
}
float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(
    i.z + vec4(0.0, i1.z, i2.z, 1.0))
    + i.y + vec4(0.0, i1.y, i2.y, 1.0))
    + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(
    dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;
  vec4 m = max(0.6 - vec4(
    dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(
    dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float hashSeed(float seed, float tick) {
  return fract(sin(seed * 127.1 + tick * 311.7) * 43758.5453);
}
float morphEase(float value) {
  return value * value * (3.0 - 2.0 * value);
}

void main() {
  float seed = aPosSeed.w;

  // Each particle starts at a different time, so the shape forms as a wave.
  float staggered = clamp((uMorph - seed * 0.35) / 0.65, 0.0, 1.0);
  float morph = morphEase(staggered);
  vec3 delta = aTarget - aPosSeed.xyz;
  vec3 axis = normalize(delta + vec3(0.00001));
  vec3 reference = abs(axis.y) < 0.88 ? vec3(0.0,1.0,0.0) : vec3(1.0,0.0,0.0);
  vec3 side = normalize(cross(axis,reference));
  float arc = sin(morph*3.14159265)*min(length(delta)*0.16,0.13);
  vec3 curl = vec3(snoise(aPosSeed.xyz*2.8+vec3(seed*3.0,0.0,uTime*0.12)),snoise(aPosSeed.xyz*2.8+vec3(0.0,seed*5.0,uTime*0.12)),snoise(aPosSeed.xyz*2.8+vec3(uTime*0.12,0.0,seed*7.0)))*0.018*sin(morph*3.14159265);
  vec3 basePosition = mix(aPosSeed.xyz,aTarget,morph)+side*((hashSeed(seed,29.0)-0.5)*arc)+reference*((hashSeed(seed,31.0)-0.5)*arc*0.65)+curl;

  // Two simplex-noise octaves make the idle sphere a slowly lumpy, living blob.
  float broadNoise = snoise(basePosition * uNoiseFreq + vec3(uTime * 0.35));
  float slowNoise = snoise(
    basePosition * (uNoiseFreq * 0.35) + vec3(uTime * 0.05));
  float noiseFade = 1.0 - uMorph * 0.985;
  vec3 normal = normalize(basePosition + vec3(0.001));
  vec3 position = basePosition + normal * (
    broadNoise * uNoiseAmp * noiseFade
    + slowNoise * uNoiseAmp * 1.65 * noiseFade);

  // Tiny deterministic time-bucketed shimmer; dissolve drifts particles outward.
  float shimmer = (hashSeed(seed, floor(uTime * 8.0)) - 0.5) * 0.012;
  position += normalize(position) * shimmer;
  float ripple = sin(length(basePosition.xy) * 22.0 - uTime * 1.5);
  position += normal * ripple * uPulse * 0.018;
  vec3 dissolveDirection = normalize(position + vec3(
    sin(seed * 91.0 + uTime),
    cos(seed * 57.0 - uTime * 0.7),
    sin(seed * 33.0 + uTime * 0.5)));
  position += dissolveDirection * uDissolve * (0.25 + seed * 0.65);

  position = uRotation * position * (1.0 + 0.02 * sin(uTime * 1.7));
  float depth = 3.1 - position.z;
  vec2 screenPosition = vec2(
    position.x * uFocal / (uAspect * depth),
    position.y * uFocal / depth);

  // Per-point stagger and a seeded quadratic arc create a comet-like arrival.
  float travel = clamp((uAttract - seed * 0.3) / 0.7, 0.0, 1.0);
  vec2 toTarget = uAttractTarget - screenPosition;
  float travelDistance = length(toTarget);
  vec2 direction = travelDistance > 0.0001
    ? toTarget / travelDistance : vec2(1.0, 0.0);
  vec2 perpendicular = vec2(-direction.y, direction.x);
  float side = (hashSeed(seed, 17.0) - 0.5) * 0.7;
  vec2 curl = vec2(
    snoise(basePosition * 1.7 + vec3(uTime * 0.21 + seed)),
    snoise(basePosition * 1.7 + vec3(seed + 3.1, uTime * 0.21, 0.0))
  ) * 0.025;
  vec2 control = (screenPosition + uAttractTarget) * 0.5
    + perpendicular * travelDistance * side + curl;
  float inverseTravel = 1.0 - travel;
  vec2 bezier = inverseTravel * inverseTravel * screenPosition
    + 2.0 * inverseTravel * travel * control
    + travel * travel * uAttractTarget;
  screenPosition = mix(screenPosition, bezier, step(0.00001, uAttract));

  float arrivalTail = smoothstep(0.8, 1.0, travel);
  gl_Position = vec4(screenPosition, 0.0, 1.0);
  gl_PointSize = uPointSize * (0.8 + seed * 0.8)
    / max(0.8, depth) * (1.0 + uPulse * 0.06)
    * mix(1.0, 0.4, arrivalTail);
  vAlpha = min(0.95, mix(0.55, 0.95, seed) * 1.35) * uAlphaScale
    * (1.0 - uDissolve) * (1.0 - arrivalTail);
  vColor = aColor;
  vNormal = normalize(uRotation * normal);
}`;

  // Fragment shader: yellow lower-left -> magenta -> blue upper-right,
  // with a Fresnel-like rim that makes the particle cloud read as a shell.
  const FRAGMENT_SHADER = `#version 300 es
precision highp float;

in float vAlpha;
in vec3 vColor;
in vec3 vNormal;
uniform float uTheme;
out vec4 outColor;

void main() {
  vec2 point = gl_PointCoord * 2.0 - 1.0;
  float radiusSquared = dot(point, point);
  if (radiusSquared > 1.0) discard;

  float softEdge = 1.0 - smoothstep(0.58, 1.0, radiusSquared);
  float fresnelRim = pow(radiusSquared, 1.7);
  vec3 yellow = vec3(0.96, 0.83, 0.37);
  vec3 magenta = vec3(0.91, 0.25, 0.64);
  vec3 blue = vec3(0.24, 0.48, 1.0);
  // Projected surface normal maps lower-left yellow through magenta to upper-right blue.
  float diagonal = clamp(
    0.5 + dot(normalize(vNormal), normalize(vec3(0.72, 0.68, 0.0))) * 0.5,
    0.0, 1.0);
  vec3 gradient = diagonal < 0.5
    ? mix(yellow, magenta, diagonal * 2.0)
    : mix(magenta, blue, (diagonal - 0.5) * 2.0);
  float rimLight = 0.35 + fresnelRim * 1.25;
  vec3 emissiveRim = gradient * fresnelRim * 0.18;
  vec3 blobColor = gradient * rimLight + emissiveRim;

  // Light mode uses saturated brand tones instead of pastel-tinted dark-mode hues.
  vec3 lightYellow = vec3(0.878, 0.659, 0.0);   // #E0A800
  vec3 lightMagenta = vec3(0.761, 0.094, 0.357); // #C2185B
  vec3 lightBlue = vec3(0.176, 0.357, 1.0);      // #2D5BFF
  vec3 lightGradient = diagonal < 0.5
    ? mix(lightYellow, lightMagenta, diagonal * 2.0)
    : mix(lightMagenta, lightBlue, (diagonal - 0.5) * 2.0);
  vec3 color = mix(blobColor, lightGradient * rimLight + lightGradient * fresnelRim * 0.18, uTheme);
  float alpha = softEdge * vAlpha;
  outColor = vec4(color, alpha);
}`;

  function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw Error(gl.getShaderInfoLog(shader) || "Orb shader failed");
    }
    return shader;
  }

  // Keep particle density proportional to the visible CSS stage area.
  function computeOrbSizing(areaCss, dpr, mobile) {
    const area = Math.max(1, Number(areaCss) || 1);
    const pixelRatio = Math.max(1, Math.min(mobile ? 1.5 : 2, Number(dpr) || 1));
    const requested = Math.max(1500, Math.min(48000, Math.round(area / 1.6)));
    const pointCount = mobile ? Math.min(20000, requested) : requested;
    const compact = area <= 10000;
    const pointSize = compact
      ? (mobile ? 1.3 : 1.4)
      : (mobile ? 1.5 : 1.7);
    const pointArea = Math.PI * pointSize * pointSize / 4;
    const expectedOverdraw = pointCount * pointArea / area;
    const alphaScale = Math.max(
      0.12,
      Math.min(0.9, 0.9 * 0.65 / Math.max(0.0001, expectedOverdraw))
    );
    return {
      pointCount,
      pointSize,
      pixelRatio,
      alphaScale,
      expectedOverdraw,
      effectiveOverdraw: expectedOverdraw * alphaScale * 1.35
    };
  }

  // Radius of a unit sphere after perspective projection, as a fraction of
  // the canvas half-height. A 0.44 radius produces an approximately 88% blob.
  function orbScreenRadiusFraction(focal, depth) {
    const safeDepth = Math.max(0.0001, Number(depth) || 0.0001);
    return Math.max(0, Number(focal) || 0) / safeDepth;
  }

  // Keep the stage within the visible chat viewport on desktop and phones.
  function computeOrbStageSize(viewportWidth, viewportHeight, mobile) {
    const width = Math.max(1, Number(viewportWidth) || 1);
    const height = Math.max(1, Number(viewportHeight) || 1);
    const size = mobile
      ? Math.min(240, height * 0.34, width * 0.72)
      : Math.min(320, height * 0.42, width * 0.70);
    return Math.max(1, Math.floor(size));
  }

  // A seeded Fisher-Yates permutation makes every draw prefix representative.
  function seededPermutation(count, seed) {
    const order = new Uint32Array(count);
    for (let index = 0; index < count; index += 1) order[index] = index;
    let state = (Number(seed) >>> 0) || 0x6d2b79f5;
    for (let index = count - 1; index > 0; index -= 1) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const swapIndex = Math.floor((state / 4294967296) * (index + 1));
      const value = order[index];
      order[index] = order[swapIndex];
      order[swapIndex] = value;
    }
    return order;
  }

  function permutePointAttributes(data, stride, order, count = order.length) {
    const output = new data.constructor(count * stride);
    for (let index = 0; index < count; index += 1) {
      const sourceOffset = order[index] * stride;
      const targetOffset = index * stride;
      for (let component = 0; component < stride; component += 1) {
        output[targetOffset + component] = data[sourceOffset + component];
      }
    }
    return output;
  }

  // Conservative perspective bound, including both noise octaves, shimmer,
  // and the small breathing rotation. The result is a fraction of half-height.
  function maxDisplacedRadius(amplitude) {
    const radius = (1 + Math.abs(Number(amplitude) || 0) * 2.65 + 0.004) * 1.03;
    const focal = 0.44 * 3.1;
    return focal * radius / Math.max(0.0001, 3.1 - radius);
  }

  function bezierPoint(t, p0, control, target) {
    const progress = Math.max(0, Math.min(1, Number(t) || 0));
    const inverse = 1 - progress;
    return [
      inverse * inverse * p0[0] + 2 * inverse * progress * control[0] + progress * progress * target[0],
      inverse * inverse * p0[1] + 2 * inverse * progress * control[1] + progress * progress * target[1]
    ];
  }

  function arrivalTimeline(now, start) {
    const elapsed = Math.max(0, Number(now) - Number(start));
    const clamp01 = value => Math.max(0, Math.min(1, value));
    const ease = value => {
      const t = clamp01(value);
      return t * t * (3 - 2 * t);
    };
    return {
      elapsed,
      statusOpacity: 1 - clamp01(elapsed / 150),
      attract: ease(elapsed / 800),
      reveal: elapsed >= 450,
      logoGlow: ease((elapsed - 350) / 550),
      pulse: elapsed < 0 || elapsed > 220 ? 0 : Math.sin(Math.PI * elapsed / 220),
      dissolve: clamp01(elapsed / 600),
      cleanup: elapsed >= 900
    };
  }

  function logoTargetToNdc(rect, canvasRect) {
    if (!rect || !canvasRect || !canvasRect.width || !canvasRect.height) return null;
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    if (
      centerX < canvasRect.left || centerX > canvasRect.right
      || centerY < canvasRect.top || centerY > canvasRect.bottom
    ) return null;
    return {
      x: ((centerX - canvasRect.left) / canvasRect.width) * 2 - 1,
      y: 1 - ((centerY - canvasRect.top) / canvasRect.height) * 2
    };
  }

  function pointDelay(seed) {
    return Math.max(0, Math.min(1, Number(seed) || 0)) * 240;
  }

  function cleanupOrbExit(resources) {
    const options = resources || {};
    if (options.frameId && options.cancelFrame) options.cancelFrame(options.frameId);
    if (options.renderer) {
      options.renderer.stop?.();
      options.renderer.clear?.();
      options.renderer.dispose?.();
    }
    const canvas = options.canvas;
    if (canvas) {
      canvas.getAnimations?.().forEach(animation => animation.cancel());
      canvas.hidden = true;
      canvas.classList?.remove("is-active");
      if (canvas.style) {
        canvas.style.visibility = "hidden";
        canvas.style.transform = "";
        canvas.style.opacity = "";
      }
      canvas.remove?.();
    }
    options.status?.remove?.();
    options.stage?.remove?.();
    (options.listeners || []).forEach(listener => {
      listener.target?.removeEventListener?.(
        listener.type, listener.handler, listener.options
      );
    });
  }


  function createShapeMorphController(renderer,shapes,options){
    const config=options||{};
    const available=!!(renderer&&renderer.available&&shapes&&typeof shapes.samplePrimitives==="function");
    const noop=()=>Promise.resolve(false);
    if(!available)return Object.freeze({available:false,morphToSketch:noop,hold(){},relax:noop,reveal:noop,cancel(){},dispose(){}});
    const requestFrame=config.requestAnimationFrame||(typeof requestAnimationFrame==="function"?requestAnimationFrame.bind(globalThis):callback=>setTimeout(()=>callback(now()),16));
    const cancelFrame=config.cancelAnimationFrame||(typeof cancelAnimationFrame==="function"?cancelAnimationFrame.bind(globalThis):clearTimeout);
    const now=config.now||(typeof performance!=="undefined"&&performance.now?performance.now.bind(performance):Date.now);
    const seed=Number(config.seed)||17;
    let morph=0,dissolve=0,frame=null,run=0,resolveActive=null,disposed=false;
    const ease=value=>value<.5?4*value*value*value:1-Math.pow(-2*value+2,3)/2;
    function cancelActive(){
      run++;
      if(frame!==null){cancelFrame(frame);frame=null;}
      if(resolveActive){const resolve=resolveActive;resolveActive=null;resolve(false);}
    }
    function animate(from,to,duration,setter){
      cancelActive();
      const token=run,start=now();
      return new Promise(resolve=>{
        resolveActive=resolve;
        const tick=timestamp=>{
          if(disposed||token!==run){if(resolveActive===resolve)resolveActive=null;resolve(false);return;}
          const elapsed=Math.max(0,(Number.isFinite(timestamp)?timestamp:now())-start);
          const progress=Math.max(0,Math.min(1,elapsed/duration));
          const value=from+(to-from)*ease(progress);
          setter(value);
          if(progress>=1){frame=null;if(resolveActive===resolve)resolveActive=null;resolve(true);}
          else frame=requestFrame(tick);
        };
        frame=requestFrame(tick);
      });
    }
    function colorArray(colors){
      const output=new Float32Array(colors.length*3);
      for(let i=0;i<colors.length;i++){
        const match=/^(#[0-9a-f]{6})(?::([0-9.]+))?$/i.exec(colors[i]);
        if(!match)throw new TypeError("Invalid sampled orb colour");
        const hex=match[1],gain=Math.max(.5,Math.min(1.5,Number(match[2]||1)));
        for(let channel=0;channel<3;channel++){
          output[i*3+channel]=Math.max(0,Math.min(1,
            parseInt(hex.slice(1+channel*2,3+channel*2),16)/255*gain));
        }
      }
      return output;
    }
    async function morphToSketch(sketch){
      if(disposed)return false;
      let targetPoints,targetColors;
      try{
        shapes.validateSpec(sketch);
        const sampled=shapes.samplePrimitives(sketch,renderer.pointCount,seed,{preserveOrder:true});
        targetPoints=new Float32Array(renderer.pointCount*3);
        for(let i=0;i<renderer.pointCount;i++){targetPoints[i*3]=sampled.positions[i*4];targetPoints[i*3+1]=sampled.positions[i*4+1];targetPoints[i*3+2]=sampled.positions[i*4+2];}
        targetColors=colorArray(sampled.colors);
      }catch(_){return false;}
      cancelActive();
      const sourcePoints=renderer.getCurrentPositions?.();
      if(sourcePoints instanceof Float32Array&&sourcePoints.length===targetPoints.length&&typeof shapes.matchPointClouds==="function"){
        const order=shapes.matchPointClouds(sourcePoints,targetPoints);
        targetPoints=shapes.permutePointAttributes(targetPoints,3,order);
        targetColors=shapes.permutePointAttributes(targetColors,3,order);
        renderer.setTargets(targetPoints,targetColors,sourcePoints);
      }else renderer.setTargets(targetPoints,targetColors);
      morph=0;dissolve=0;
      renderer.setMorph(0);renderer.setDissolve(0);renderer.setPointSizeMultiplier?.(1);renderer.setRotationSpeed?.(.18);
      return animate(0,1,1400,value=>{morph=value;renderer.setMorph(value);});
    }
    function hold(){
      if(disposed)return;
      cancelActive();morph=1;renderer.setMorph(1);renderer.setPointSizeMultiplier?.(1.2);renderer.setRotationSpeed?.(.18);
    }
    function relax(){
      if(disposed)return Promise.resolve(false);
      renderer.setDissolve(0);dissolve=0;renderer.setPointSizeMultiplier?.(1);
      return animate(morph,0,600,value=>{morph=value;renderer.setMorph(value);});
    }
    function reveal(){
      if(disposed)return Promise.resolve(false);
      morph=1;renderer.setMorph(1);renderer.setPointSizeMultiplier?.(1);
      return animate(dissolve,1,700,value=>{dissolve=value;renderer.setDissolve(value);});
    }
    function cancel(){cancelActive();renderer.setPointSizeMultiplier?.(1);}
    function dispose(){cancelActive();renderer.setPointSizeMultiplier?.(1);disposed=true;}
    return Object.freeze({available:true,morphToSketch,hold,relax,reveal,cancel,dispose,
      get morph(){return morph;},get dissolve(){return dissolve;}});
  }

  function createOrbRenderer(canvas, options) {
    const config = options || {};
    const fallback = {
      available: false,
      reason: "webgl2-unavailable",
      start() {},
      stop() {},
      dispose() {},
      setMorph() {},
      setTargets() {},
      getCurrentPositions() { return null; },
      setTheme() {},
      setPulse() {},
      setDissolve() {},
      setRotationSpeed() {},
      setPointSizeMultiplier() {},
      setAttract() {},
      clear() {}
    };

    if (
      !canvas ||
      config.reducedMotion ||
      config.background === "reduced" ||
      config.background === "off"
    ) {
      fallback.reason = "motion-disabled";
      return fallback;
    }

    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: false
    });
    if (!gl) return fallback;

    const mobile = typeof matchMedia === "function"
      && matchMedia("(max-width:760px)").matches;
    const maxPointCount = mobile ? 20000 : 48000;
    let pointCount = maxPointCount;
    let pointSizeCss = mobile ? 1.3 : 1.4;
    let pointSizeMultiplier = 1;
    let pixelRatio = 1;
    let alphaScale = 0.9;
    let alphaScaleMultiplier = 1;
    let focal = 0.44 * 3.1;
    let attract = 0;
    let attractTargetX = 0;
    let attractTargetY = 0;
    let positions = new Float32Array(maxPointCount * 4);
    let targets = new Float32Array(maxPointCount * 3);
    let colors = new Float32Array(maxPointCount * 3);
    const permutation = seededPermutation(maxPointCount, config.seed || 17);

    // Fibonacci sphere: evenly distribute deterministic points over a sphere.
    let seed = config.seed || 17;
    for (let index = 0; index < pointCount; index += 1) {
      const y = 1 - 2 * (index + 0.5) / pointCount;
      const radius = Math.sqrt(1 - y * y);
      const angle = Math.PI * (3 - Math.sqrt(5)) * index;
      positions.set([
        Math.cos(angle) * radius,
        y,
        Math.sin(angle) * radius,
        0
      ], index * 4);
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      positions[index * 4 + 3] = seed / 4294967296;
      targets.set(positions.subarray(index * 4, index * 4 + 3), index * 3);
      colors.set([0.95, 0.72, 0.4], index * 3);
    }

    // Apply the identical index order to position+seed, target, and colour.
    positions = permutePointAttributes(positions, 4, permutation);
    targets = permutePointAttributes(targets, 3, permutation);
    colors = permutePointAttributes(colors, 3, permutation);

    let program = null;
    let buffers = [];
    let animationFrame = 0;
    let disposed = false;
    let contextLost = false;
    let visible = true;
    let lastFrameTime = 0;
    let sampledFrames = 0;
    let frameTimeTotal = 0;
    let warmupFrames = 0;
    let quality = 1;
    let goodQualitySince = 0;
    let morph = 0;
    let rotationSpeed = 0.25;
    let theme = config.lightTheme ? 1 : 0;
    let pulse = 0;
    let dissolve = 0;
    let pointerX = 0;
    let pointerY = 0;
    let easedPointerX = 0;
    let easedPointerY = 0;
    const uniforms = {};
    const rotation = new Float32Array(9);

    function buildProgram() {
      const vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
      const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
      program = gl.createProgram();
      gl.attachShader(program, vertexShader);
      gl.attachShader(program, fragmentShader);
      gl.linkProgram(program);
      gl.deleteShader(vertexShader);
      gl.deleteShader(fragmentShader);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw Error(gl.getProgramInfoLog(program) || "Orb program link failed");
      }

      gl.useProgram(program);
      const attributes = [
        { name: "aPosSeed", data: positions, size: 4 },
        { name: "aTarget", data: targets, size: 3 },
        { name: "aColor", data: colors, size: 3 }
      ];
      attributes.forEach((attribute) => {
        const buffer = gl.createBuffer();
        buffers.push(buffer);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, attribute.data, gl.DYNAMIC_DRAW);
        const location = gl.getAttribLocation(program, attribute.name);
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, attribute.size, gl.FLOAT, false, 0, 0);
      });

      [
        "uTime", "uMorph", "uNoiseAmp", "uNoiseFreq", "uPointSize",
        "uAlphaScale", "uFocal", "uAttract", "uAttractTarget",
        "uAspect", "uPulse", "uDissolve", "uTheme", "uRotation"
      ].forEach((name) => {
        uniforms[name] = gl.getUniformLocation(program, name);
      });
      gl.enable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      // Additive glow in dark mode; conventional alpha compositing in light mode.
      gl.blendFunc(gl.SRC_ALPHA, theme ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE);
    }

    function resize() {
      const bounds = canvas.getBoundingClientRect();
      const area = Math.max(1, bounds.width * bounds.height);
      const stageSizeValue = typeof getComputedStyle === "function"
        ? Number.parseFloat(getComputedStyle(canvas).getPropertyValue("--orb-stage-size"))
        : 0;
      const desiredDiameter = Math.max(
        1, Math.min(bounds.width, bounds.height, stageSizeValue || Math.min(bounds.width, bounds.height))
      );
      focal = 0.44 * 3.1 * desiredDiameter / Math.max(1, bounds.height);
      const sizing = computeOrbSizing(
        area,
        typeof devicePixelRatio === "number" ? devicePixelRatio : 1,
        mobile
      );
      pointCount = Math.min(maxPointCount, sizing.pointCount);
      pointSizeCss = sizing.pointSize;
      pixelRatio = sizing.pixelRatio;
      alphaScale = sizing.alphaScale;
      canvas.width = Math.max(1, Math.round(bounds.width * pixelRatio));
      canvas.height = Math.max(1, Math.round(bounds.height * pixelRatio));
      gl.viewport(0, 0, canvas.width, canvas.height);
    }

    function draw(timestamp) {
      if (disposed || contextLost || !visible) return;

      const rawDelta = lastFrameTime ? timestamp - lastFrameTime : 16.7;
      lastFrameTime = timestamp;

      // Ignore startup compilation/warm-up and isolated stalls when sampling.
      if (warmupFrames < 90) {
        warmupFrames += 1;
      } else if (rawDelta > 0 && rawDelta <= 100) {
        frameTimeTotal += rawDelta;
        sampledFrames += 1;
      }

      if (sampledFrames === 60) {
        const averageFrameTime = frameTimeTotal / sampledFrames;
        sampledFrames = 0;
        frameTimeTotal = 0;
        if (averageFrameTime > 22) {
          quality = Math.max(mobile ? 0.35 : 0.6, quality === 1 ? 0.6 : 0.35);
          goodQualitySince = 0;
        } else if (averageFrameTime < 16) {
          if (!goodQualitySince) goodQualitySince = timestamp;
          if (timestamp - goodQualitySince > 3000) quality = 1;
        } else {
          goodQualitySince = 0;
        }
      }

      easedPointerX += (pointerX - easedPointerX) * 0.04;
      easedPointerY += (pointerY - easedPointerY) * 0.04;
      const time = timestamp / 1000;
      const rotateX = Math.sin(time * 0.4) * 0.12 + easedPointerY * 0.25;
      const rotateY = time * rotationSpeed + easedPointerX * 0.25;
      const cosX = Math.cos(rotateX);
      const sinX = Math.sin(rotateX);
      const cosY = Math.cos(rotateY);
      const sinY = Math.sin(rotateY);
      rotation.set([
        cosY, 0, -sinY,
        sinX * sinY, cosX, sinX * cosY,
        cosX * sinY, -sinX, cosX * cosY
      ]);

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.uniform1f(uniforms.uTime, time);
      gl.uniform1f(uniforms.uMorph, morph);
      gl.uniform1f(uniforms.uNoiseAmp, 0.075);
      gl.uniform1f(uniforms.uNoiseFreq, 1.8);
      const qualityPointScale = Math.min(2, pointSizeCss * pointSizeMultiplier * Math.pow(1 / quality, 0.35));
      const qualityAlphaScale = Math.min(1.5, alphaScale * alphaScaleMultiplier * Math.pow(1 / quality, 0.5));
      gl.uniform1f(uniforms.uPointSize, qualityPointScale * pixelRatio);
      gl.uniform1f(uniforms.uAlphaScale, qualityAlphaScale);
      gl.uniform1f(uniforms.uFocal, focal);
      gl.uniform1f(uniforms.uAttract, attract);
      gl.uniform2f(uniforms.uAttractTarget, attractTargetX, attractTargetY);
      gl.uniform1f(
        uniforms.uAspect,
        canvas.width / Math.max(1, canvas.height)
      );
      gl.uniform1f(uniforms.uPulse, pulse);
      gl.uniform1f(uniforms.uDissolve, dissolve);
      gl.uniform1f(uniforms.uTheme, theme);
      gl.uniformMatrix3fv(uniforms.uRotation, false, rotation);
      gl.drawArrays(gl.POINTS, 0, Math.floor(pointCount * quality));

      if (!config.manualRender) {
        animationFrame = requestAnimationFrame(draw);
      }
    }

    function stop() {
      if (animationFrame) {
        cancelAnimationFrame(animationFrame);
        animationFrame = 0;
      }
      lastFrameTime = 0;
    }

    function start() {
      if (disposed || contextLost || animationFrame || !visible) return;
      resize();
      warmupFrames = 0;
      sampledFrames = 0;
      frameTimeTotal = 0;
      animationFrame = requestAnimationFrame(draw);
    }

    function handleContextLost(event) {
      event.preventDefault();
      contextLost = true;
      stop();
      buffers.length = 0;
      program = null;
    }

    function handleContextRestored() {
      if (disposed) return;
      contextLost = false;
      buffers = [];
      buildProgram();
      resize();
      start();
    }

    function handleVisibilityChange() {
      visible = !document.hidden
        && (!document.hasFocus || document.hasFocus());
      if (visible) start();
      else stop();
    }

    function handlePointerMove(event) {
      if (mobile) return;
      const bounds = canvas.getBoundingClientRect();
      pointerX = Math.max(-1, Math.min(
        1, (event.clientX - bounds.left) / bounds.width * 2 - 1
      ));
      pointerY = Math.max(-1, Math.min(
        1, 1 - (event.clientY - bounds.top) / bounds.height * 2
      ));
    }

    try {
      buildProgram();
      resize();
    } catch (error) {
      buffers.forEach((buffer) => gl.deleteBuffer(buffer));
      return Object.assign(fallback, { reason: "shader-error", error });
    }

    canvas.addEventListener("webglcontextlost", handleContextLost);
    canvas.addEventListener("webglcontextrestored", handleContextRestored);
    canvas.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", handleVisibilityChange);

    let resizeObserver = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(canvas);
    }

    return {
      available: true,
      canvas,
      get pointCount() { return pointCount; },
      get quality() {
        return quality;
      },
      setMorph(value) {
        morph = Math.max(0, Math.min(1, Number(value) || 0));
      },
      getCurrentPositions() {
        const current = new Float32Array(pointCount * 3);
        for (let index=0; index<pointCount; index+=1) {
          const seedValue=positions[index*4+3],staggered=Math.max(0,Math.min(1,(morph-seedValue*.35)/.65)),progress=staggered*staggered*(3-2*staggered),external=permutation[index]*3;
          for(let axis=0;axis<3;axis+=1)current[external+axis]=positions[index*4+axis]+(targets[index*3+axis]-positions[index*4+axis])*progress;
        }
        return current;
      },
      setTargets(pointData, colorData, sourceData) {
        if (pointData.length !== pointCount*3 || colorData.length !== pointCount*3 || (sourceData&&sourceData.length!==pointCount*3)) throw RangeError("Orb arrays must match point count");
        const orderedTargets = permutePointAttributes(pointData, 3, permutation, pointCount);
        const orderedColors = permutePointAttributes(colorData, 3, permutation, pointCount);
        if(sourceData){const orderedSource=permutePointAttributes(sourceData,3,permutation,pointCount);for(let i=0;i<pointCount;i++){positions[i*4]=orderedSource[i*3];positions[i*4+1]=orderedSource[i*3+1];positions[i*4+2]=orderedSource[i*3+2];}gl.bindBuffer(gl.ARRAY_BUFFER,buffers[0]);gl.bufferData(gl.ARRAY_BUFFER,positions,gl.DYNAMIC_DRAW);morph=0;}
        targets.set(orderedTargets);
        colors.set(orderedColors);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers[1]);
        gl.bufferData(gl.ARRAY_BUFFER, targets, gl.DYNAMIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers[2]);
        gl.bufferData(gl.ARRAY_BUFFER, colors, gl.DYNAMIC_DRAW);
      },
      setTheme(isLight) {
        theme = isLight ? 1 : 0;
        gl.blendFunc(
          gl.SRC_ALPHA,
          theme ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE
        );
      },
      setAlphaScaleMultiplier(value) {
        alphaScaleMultiplier = Math.max(0, Math.min(1, Number(value) || 0));
      },
      setPulse(value) {
        pulse = Math.max(0, Math.min(1, Number(value) || 0));
      },
      setDissolve(value) {
        dissolve = Math.max(0, Math.min(1, Number(value) || 0));
      },
      setRotationSpeed(value) {
        rotationSpeed = Math.max(0, Math.min(1, Number(value) || 0));
      },
      setPointSizeMultiplier(value) {
        pointSizeMultiplier = Math.max(.5, Math.min(1.5, Number(value) || 1));
      },
      setAttract(value, target) {
        attract = Math.max(0, Math.min(1, Number(value) || 0));
        if (target) {
          attractTargetX = Number(target.x) || 0;
          attractTargetY = Number(target.y) || 0;
        }
      },
      clear() {
        stop();
        if (!contextLost) {
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
        }
      },
      start,
      stop,
      render: draw,
      dispose() {
        if (disposed) return;
        disposed = true;
        stop();
        if (resizeObserver) resizeObserver.disconnect();
        canvas.removeEventListener("webglcontextlost", handleContextLost);
        canvas.removeEventListener("webglcontextrestored", handleContextRestored);
        canvas.removeEventListener("pointermove", handlePointerMove);
        window.removeEventListener("resize", resize);
        document.removeEventListener("visibilitychange", handleVisibilityChange);
        buffers.forEach((buffer) => gl.deleteBuffer(buffer));
        buffers = [];
        if (program) gl.deleteProgram(program);
        program = null;
      }
    };
  }

  return Object.freeze({
    createOrbRenderer,
    createShapeMorphController,
    computeOrbSizing,
    computeOrbStageSize,
    orbScreenRadiusFraction,
    bezierPoint,
    arrivalTimeline,
    logoTargetToNdc,
    pointDelay,
    cleanupOrbExit,
    seededPermutation,
    permutePointAttributes,
    maxDisplacedRadius,
    VERTEX_SHADER,
    FRAGMENT_SHADER
  });
});
