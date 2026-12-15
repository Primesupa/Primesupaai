import test from "node:test";
import assert from "node:assert/strict";
import { clampZoom, pageVisibilityWindow, shouldReleasePage, shouldShowPdfFallback, MAX_CONCURRENT_PDF_RENDERS } from "./pdf-viewer-state.mjs";

test("zoom is clamped to 50%-300% and invalid values reset safely",()=>{
  assert.equal(clampZoom(.1),.5);
  assert.equal(clampZoom(4),3);
  assert.equal(clampZoom(1.25),1.25);
  assert.equal(clampZoom(Number.NaN),1);
});
test("visible page window includes the current page and bounded neighbors in a 30-page file",()=>{
  assert.deepEqual(pageVisibilityWindow(15,30),{start:14,end:16});
  assert.deepEqual(pageVisibilityWindow(1,30),{start:1,end:2});
  assert.deepEqual(pageVisibilityWindow(30,30),{start:29,end:30});
  assert.deepEqual(pageVisibilityWindow(1,0),{start:0,end:0});
  const retained=Array.from({length:30},(_,index)=>index+1).filter(page=>!shouldReleasePage(page,15,1));
  assert.deepEqual(retained,[14,15,16]);
  assert.equal(retained.length,3);
});
test("distant pages are released outside the three-page retention radius",()=>{
  assert.equal(shouldReleasePage(13,15,1),true);
  assert.equal(shouldReleasePage(14,15,1),false);
  assert.equal(shouldReleasePage(16,15,1),false);
  assert.equal(shouldReleasePage(17,15,1),true);
  assert.equal(MAX_CONCURRENT_PDF_RENDERS,2);
});
test("fallback remains hidden while loading succeeds and appears only after failure or timeout",()=>{
  assert.equal(shouldShowPdfFallback(),false);
  assert.equal(shouldShowPdfFallback({loaded:true,timedOut:true}),false);
  assert.equal(shouldShowPdfFallback({failed:true}),true);
  assert.equal(shouldShowPdfFallback({timedOut:true}),true);
});
