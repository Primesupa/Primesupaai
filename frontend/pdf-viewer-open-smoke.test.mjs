"use strict";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const source=fs.readFileSync(new URL("./pdf-viewer.mjs",import.meta.url),"utf8");
const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
const ids=[...new Set([...source.matchAll(/\\$\\(["']#([^"']+)["']/g)].map(m=>m[1]))];
test("every PDF viewer lookup exists in index.html",()=>{
 for(const id of ids)assert.ok(html.includes('id="'+id+'"')||html.includes("id='"+id+"'"),"missing #"+id);
});
async function load(){
 const transformed=source.replace(/^import \\* as pdfjsLib from .*?;\\s*$/m,'const pdfjsLib={GlobalWorkerOptions:{},getDocument(){throw new Error("smoke-stop-after-lookups")}};')
 .replace(/^import \\{[^\\n]+ from .*?;\\s*$/m,'const clampZoom=x=>x, pageVisibilityWindow=()=>({start:1,end:1}), shouldReleasePage=()=>false, MAX_CONCURRENT_PDF_RENDERS=2;');
 return import("data:text/javascript;base64,"+Buffer.from(transformed).toString("base64"));
}
test("selector helper uses selector-first order and reports missing elements",async()=>{
 const {$}=await load(),element={ok:true},root={querySelector:s=>s==="#pdfViewerScroll"?element:null};
 assert.equal($("#pdfViewerScroll",root),element);
 assert.throws(()=>$("#missing",root),/PDF viewer element #missing not found/);
});
test("viewer module imports and reaches its first DOM lookups",async()=>{
 const {$}=await load(),calls=[],root={querySelector(s){calls.push(s);return {hidden:false,replaceChildren(){}};}};
 for(const id of ids)$("#"+id,root);
 assert.ok(calls.includes("#pdfViewerScroll")&&calls.includes("#pdfViewerPages")&&calls.includes("#pdfViewerThumbnails"));
});
