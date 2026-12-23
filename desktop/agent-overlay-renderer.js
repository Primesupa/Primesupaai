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
  else if(item.type==="label"){
   const label=node("text",{x:0,y:0,fill:item.color});label.textContent=item.text;group.appendChild(label);
   let box;try{box=label.getBBox();}catch{box={width:item.text.length*11,height:22};}
   const tx=Math.min(Math.max(8,x),Math.max(8,W-box.width-8)),ty=Math.min(Math.max(box.height+4,y),H-8);
   label.setAttribute("x",tx);label.setAttribute("y",ty);
  }
 }
}
window.agentOverlay.onAnnotations(draw);window.agentOverlay.onClear(clear);
