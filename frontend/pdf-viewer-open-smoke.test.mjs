import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
const source=fs.readFileSync(new URL("./pdf-viewer.mjs",import.meta.url),"utf8");
const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
const domSource=fs.readFileSync(new URL("./pdf-viewer-dom.mjs",import.meta.url),"utf8");
const ids=[...new Set(Array.from(source.matchAll(/\$\("#([^"]+)"/g),m=>m[1]))];
test("every PDF viewer lookup exists in index.html",()=>{
 for(const id of ids)assert.ok(html.includes('id="'+id+'"')||html.includes("id='"+id+"'"),"missing #"+id);
});
test("selector helper argument order and missing-element diagnostics",async()=>{
 const { $ }=await import("./pdf-viewer-dom.mjs");
 const el={},root={querySelector:s=>s==="#pdfViewerScroll"?el:null};
 assert.equal($("#pdfViewerScroll",root),el);
 assert.throws(()=>$("#notThere",root),/PDF viewer element #notThere not found/);
});
test("viewer module smoke: imports and resolves its initial DOM elements",async()=>{
 globalThis.window={matchMedia:()=>({matches:false})};
 const stubbed=source
  .replace(/^import \* as pdfjsLib from .*?;$/m,'const pdfjsLib={GlobalWorkerOptions:{}};')
  .replace(/^import \{ clampZoom, pageVisibilityWindow, shouldReleasePage, MAX_CONCURRENT_PDF_RENDERS \} from .*?;$/m,'const clampZoom=x=>x,pageVisibilityWindow=()=>({start:1,end:1}),shouldReleasePage=()=>false,MAX_CONCURRENT_PDF_RENDERS=2;')
  .replace(/^import \{ \$, resolveViewerElements \} from .*?;$/m,domSource);
 const module=await import("data:text/javascript;base64,"+Buffer.from(stubbed).toString("base64"));
 const calls=[],root={querySelector(selector){calls.push(selector);return {selector};}};
 const elements=module.resolveViewerElements(root);
 assert.equal(elements.scroll.selector,"#pdfViewerScroll");
 assert.equal(elements.pagesHost.selector,"#pdfViewerPages");
 assert.equal(elements.thumbs.selector,"#pdfViewerThumbnails");
 assert.equal(calls.length,11);
});
