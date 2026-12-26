"use strict";
const guide=document.getElementById("guide"),group=document.getElementById("annotations"),ns="http://www.w3.org/2000/svg";
function node(name,attrs){const el=document.createElementNS(ns,name);for(const[k,v]of Object.entries(attrs))el.setAttribute(k,String(v));return el;}
function clear(){while(group.firstChild)group.removeChild(group.firstChild);}
// Annotations arrive as 0..1 fractions of the shared frame. Draw them in real pixels so circles stay round and text stays readable.
function draw(items){
 clear();
 const W=Math.max(1,window.innerWidth),H=Math.max(1,window.innerHeight);
 guide.setAttribute("viewBox","0 0 "+W+" "+H);
 for(const item of items){
  const x=item.x*W,y=item.y*H;
  if(item.type==="circle")group.appendChild(node("circle",{cx:x,cy:y,r:Math.max(6,item.radius*Math.min(W,H)),stroke:item.color}));
  else if(item.type==="arrow")group.appendChild(node("line",{x1:x,y1:y,x2:item.x2*W,y2:item.y2*H,stroke:item.color}));
  else if(item.type==="note"){
   const words=String(item.text).split(/\s+/),lines=[];let line="";
   for(const w of words){if((line+" "+w).trim().length>32){lines.push(line.trim());line=w;}else line=(line+" "+w).trim();}
   if(line)lines.push(line);
   const lh=24,pad=14,bw=Math.min(W-16,372),bh=lines.length*lh+pad*2-4;
   const bx=Math.min(Math.max(8,x),Math.max(8,W-bw-8)),by=Math.min(Math.max(8,y),Math.max(8,H-bh-8));
   group.appendChild(node("rect",{class:"label-bg",x:bx,y:by,width:bw,height:bh,rx:10}));
   const text=node("text",{class:"note-text",x:bx+pad,y:by+pad+14,fill:"#f5f4f1"});
   lines.forEach((part,index)=>{const span=node("tspan",{x:bx+pad,dy:index?lh:0});span.textContent=part;text.appendChild(span);});
   group.appendChild(text);
  }
  else if(item.type==="label"){
   const label=node("text",{x:0,y:0,fill:item.color});label.textContent=item.text;group.appendChild(label);
   let box;try{box=label.getBBox();}catch{box={width:item.text.length*11,height:22};}
   const tx=Math.min(Math.max(8,x),Math.max(8,W-box.width-8)),ty=Math.min(Math.max(box.height+4,y),H-8);
   label.setAttribute("x",tx);label.setAttribute("y",ty);
  }
 }
}
window.agentOverlay.onAnnotations(draw);window.agentOverlay.onClear(clear);

// Visible AI cursor: glides to each target before an action so the person can follow what Primesupa is doing.
const cursorEl=document.getElementById("cursor"),cursorTag=document.getElementById("cursor-tag");
let cursorPlaced=false,cursorIdle=null;
function moveCursor(data){
 if(!cursorEl||!data)return;
 if(data.hidden){clearTimeout(cursorIdle);cursorEl.hidden=true;cursorPlaced=false;return;}
 const x=Math.round(Number(data.x)||0),y=Math.round(Number(data.y)||0);
 if(!cursorPlaced){cursorEl.style.transition="none";cursorEl.style.transform="translate("+Math.round(window.innerWidth/2)+"px,"+Math.round(window.innerHeight/3)+"px)";void cursorEl.offsetWidth;cursorEl.style.transition="";}
 cursorEl.hidden=false;cursorEl.classList.remove("idle");cursorPlaced=true;
 clearTimeout(cursorIdle);cursorIdle=setTimeout(()=>{cursorEl.classList.add("idle");},4000);
 cursorEl.style.transform="translate("+x+"px,"+y+"px)";
 if(data.label){cursorTag.textContent=data.label;cursorTag.hidden=false;}else cursorTag.hidden=true;
 if(data.click){cursorEl.classList.remove("click");void cursorEl.offsetWidth;cursorEl.classList.add("click");}
}
window.agentOverlay.onCursor(moveCursor);
