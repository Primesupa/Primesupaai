"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { statusAt, createLifecycle } = require("./generation-loader-state.js");

test("status schedule advances without percentages", () => {
  assert.equal(statusAt(0).text, "Understanding your idea");
  assert.equal(statusAt(3000).text, "Composing the scene");
  assert.equal(statusAt(7000).text, "Adding light and detail");
  assert.equal(statusAt(12000).text, "Final touches");
  assert.equal(statusAt(25000).text, "Still working, this one is taking a little longer");
  assert.equal(statusAt(7000).index, 2);
});
function fakeClock() {
  let time = 0, next = 1; const jobs = new Map();
  return {
    now: () => time,
    setInterval(fn, ms) { const id=next++; jobs.set(id,{fn,ms,at:time+ms,repeat:true}); return id; },
    clearInterval(id) { jobs.delete(id); },
    setTimeout(fn, ms) { const id=next++; jobs.set(id,{fn,ms,at:time+ms,repeat:false}); return id; },
    clearTimeout(id) { jobs.delete(id); },
    advance(ms) { const end=time+ms; while(true) { const due=[...jobs.entries()].filter(([,j])=>j.at<=end).sort((a,b)=>a[1].at-b[1].at)[0]; if(!due)break; const [id,j]=due;time=j.at;if(!j.repeat)jobs.delete(id);else j.at+=j.ms;j.fn(); }time=end; },
    count: () => jobs.size
  };
}
test("90-second timeout transitions once and clears timers", () => {
  const clock=fakeClock();let timedOut=0,state;
  const life=createLifecycle({...clock,timeoutMs:90000,onTimeout:()=>timedOut++,onState:value=>state=value});
  clock.advance(89999);assert.equal(life.state,"running");
  clock.advance(1);assert.equal(life.state,"timeout");assert.equal(state,"timeout");
  assert.equal(timedOut,1);assert.equal(clock.count(),0);assert.equal(life.fail(),false);
});
test("error, done and dispose each stop scheduled work", () => {
  for(const method of ["fail","complete","dispose"]){const clock=fakeClock();const life=createLifecycle({...clock});assert.equal(life[method](),true);assert.equal(life.state,method==="fail"?"error":method==="complete"?"done":"disposed");assert.equal(clock.count(),0);clock.advance(100000);assert.notEqual(life.state,"running");}
});
