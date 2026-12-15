(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PrimesupaGenerationState = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const STAGES = [
    { at: 0, text: "Understanding your idea" },
    { at: 3000, text: "Composing the scene" },
    { at: 7000, text: "Adding light and detail" },
    { at: 12000, text: "Final touches" },
    { at: 25000, text: "Still working, this one is taking a little longer" }
  ];
  function statusAt(elapsedMs) {
    const elapsed = Math.max(0, Number(elapsedMs) || 0);
    let stage = STAGES[0];
    for (const candidate of STAGES) if (elapsed >= candidate.at) stage = candidate;
    return { text: stage.text, index: STAGES.indexOf(stage), elapsed };
  }
  function createLifecycle(options = {}) {
    const now=options.now||Date.now,every=options.setInterval||setInterval,clearEvery=options.clearInterval||clearInterval;
    const later=options.setTimeout||setTimeout,clearLater=options.clearTimeout||clearTimeout;
    const startedAt=now(),timeoutMs=Math.max(1,Number(options.timeoutMs)||90000);
    let state="running",intervalId=null,timeoutId=null;
    const elapsed=()=>Math.max(0,now()-startedAt);
    const cleanup=()=>{if(intervalId!==null)clearEvery(intervalId);if(timeoutId!==null)clearLater(timeoutId);intervalId=timeoutId=null;};
    const publish=()=>options.onUpdate?.({...statusAt(elapsed()),state});
    const transition=next=>{if(state!=="running")return false;state=next;cleanup();options.onState?.(state,elapsed());return true;};
    publish();intervalId=every(publish,250);
    timeoutId=later(()=>{if(transition("timeout"))options.onTimeout?.(elapsed());},timeoutMs);
    return {get state(){return state;},elapsed,status:()=>statusAt(elapsed()),fail:()=>transition("error"),complete:()=>transition("done"),dispose:()=>transition("disposed")};
  }
  return {STAGES:STAGES.map(stage=>({...stage})),statusAt,createLifecycle};
});
