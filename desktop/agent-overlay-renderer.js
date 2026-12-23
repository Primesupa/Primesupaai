"use strict";
const group=document.getElementById("annotations"),ns="http://www.w3.org/2000/svg";
function node(name,attrs){const el=document.createElementNS(ns,name);for(const[k,v]of Object.entries(attrs))el.setAttribute(k,String(v));return el;}
function clear(){while(group.firstChild)group.removeChild(group.firstChild);}
function draw(items){clear();for(const item of items){if(item.type==="circle")group.appendChild(node("circle",{cx:item.x,cy:item.y,r:item.radius,stroke:item.color}));else if(item.type==="arrow")group.appendChild(node("line",{x1:item.x,y1:item.y,x2:item.x2,y2:item.y2,stroke:item.color}));else if(item.type==="label"){const label=node("text",{x:item.x,y:item.y,fill:item.color});label.textContent=item.text;group.appendChild(label);}}}
window.agentOverlay.onAnnotations(draw);window.agentOverlay.onClear(clear);