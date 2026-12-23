"use strict";
const $=id=>document.getElementById(id);
let expanded=false,mode="guide",active=false;
function render(){ $("orb").hidden=expanded; $("panel").hidden=!expanded; $("mode").textContent=mode==="guide"?"GUIDE MODE":"CONTROL MODE"; $("mode").setAttribute("aria-pressed",String(mode==="control")); $("state").textContent=active?"SESSION ACTIVE":"READY"; $("hint").textContent=mode==="guide"?"Guide mode · No computer input":"Control mode · Permission required"; $("stop").disabled=!active; }
$("orb").addEventListener("click",()=>{expanded=true;window.agentBar.expand();render();$("task").focus()});
$("min").addEventListener("click",()=>{expanded=false;window.agentBar.minimise();render()});
$("close").addEventListener("click",()=>{active=false;window.agentBar.stop();expanded=false;window.agentBar.minimise();render()});
$("mode").addEventListener("click",()=>{mode=mode==="guide"?"control":"guide";render()});
$("stop").addEventListener("click",()=>{active=false;window.agentBar.stop();render()});
$("send").addEventListener("click",()=>{const task=$("task").value.trim();if(!task)return;window.agentBar.submit({task,mode});$("task").value="";});
$("task").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();$("send").click()}});
window.agentBar.onToggle(()=>{expanded=!expanded;if(expanded)window.agentBar.expand();else window.agentBar.minimise();render()});
window.agentBar.onState(s=>{active=Boolean(s.active);render()});
window.agentBar.onEmergencyStop(()=>{active=false;render()});
render();