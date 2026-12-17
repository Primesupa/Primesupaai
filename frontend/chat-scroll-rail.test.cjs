"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const source=fs.readFileSync(path.join(__dirname,"chat-scroll-rail.js"),"utf8");
function makeNode(){
 const listeners={};
 return {listeners,style:{values:{},setProperty(k,v){this.values[k]=v}},attrs:{},classList:{add(){},remove(){}},hidden:false,clientHeight:600,scrollHeight:1200,scrollTop:0,offsetHeight:34,clientWidth:34,addEventListener(type,fn){(listeners[type]??=[]).push(fn)},dispatch(type,event={}){for(const fn of listeners[type]||[])fn({target:this,preventDefault(){},...event})},querySelector(){return null},setAttribute(k,v){this.attrs[k]=v},getBoundingClientRect(){return {top:100,left:0,width:34,height:300}},contains(node){return node===this},setPointerCapture(){},scrollTo({top,behavior}){this.scrollTop=top;this.lastBehavior=behavior;this.dispatch("scroll")}};
}
test("chat logo rail tracks scroll and supports dragging, track jumps and keyboard navigation",()=>{
 const rail=makeNode(),track=makeNode(),progress=makeNode(),thumb=makeNode(),messages=makeNode();
 rail.clientHeight=300;
 rail.querySelector=selector=>selector==="#chatScrollTrack"?track:selector==="#chatScrollProgress"?progress:selector==="#chatScrollMarker"?thumb:null;
 thumb.getBoundingClientRect=()=>({top:100+(Number.parseFloat(thumb.style.values["--marker-y"])||0),left:0,width:34,height:34});
 const document={querySelector:selector=>selector==="#chatScrollRail"?rail:selector==="#messages"?messages:null};
 const queued=[],window={innerHeight:800,addEventListener(){},requestAnimationFrame(fn){queued.push(fn);return queued.length}};
 const ResizeObserver=class{observe(){}},MutationObserver=class{observe(){}};
 window.ResizeObserver=ResizeObserver;window.MutationObserver=MutationObserver;
 vm.runInNewContext(source,{document,window,ResizeObserver,MutationObserver,Math});
 assert.equal(rail.hidden,false);
 messages.scrollTop=300;messages.dispatch("scroll");queued.shift()();
 assert.equal(thumb.attrs["aria-valuenow"],"50");
 assert.equal(thumb.style.values["--marker-y"],"133px");
 assert.equal(progress.style.transform,"scaleY(0.5)");
 track.dispatch("pointerdown",{target:track,clientY:250});
 assert.equal(messages.scrollTop,300);assert.equal(messages.lastBehavior,"smooth");
 let prevented=false;thumb.dispatch("keydown",{key:"ArrowDown",preventDefault(){prevented=true}});
 assert.equal(prevented,true);assert.equal(messages.scrollTop,348);
 thumb.dispatch("pointerdown",{button:0,pointerType:"mouse",clientY:117,pointerId:1});
 thumb.dispatch("pointermove",{clientY:250,pointerId:1});
 assert.ok(messages.scrollTop>348);
 thumb.dispatch("pointerup");
});
