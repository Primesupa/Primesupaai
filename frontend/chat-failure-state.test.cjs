"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const state=require("./chat-failure-state.js");

test("failure state retries the same payload and reuses the existing user bubble",()=>{
 const history=[{role:"user",content:"older turn"}];
 const attachments=[{id:"file-1",mimeType:"text/plain"}];
 const failure=state.create({message:"what is ddos mean",userMessageId:"user-123",mode:"general",history,attachments,chatId:"chat-123"});
 assert.equal(failure.errorText,"Primesupa couldn't answer this time.");
 const first=failure.beginRetry();
 assert.deepEqual(first,{message:"what is ddos mean",userMessageId:"user-123",mode:"general",history,attachments,chatId:"chat-123",reuseExistingUserMessage:true});
 assert.equal(failure.beginRetry(),null,"a double click cannot launch a second retry while one is active");
 failure.retryFinished();
 assert.deepEqual(failure.beginRetry(),first,"a later retry after another failure keeps the same request payload");
});

test("orb fade completes and spacer collapse starts before the error card is rendered",async()=>{
 const order=[];
 let orbFadeFinished=false,collapseStarted=false,cardPresent=false;
 await state.failThenRender(async()=>{
  order.push("orb-fade");
  await Promise.resolve();
  orbFadeFinished=true;
  collapseStarted=true;
  order.push("spacer-collapse-start");
 },()=>{
  assert.equal(orbFadeFinished,true);
  assert.equal(collapseStarted,true);
  cardPresent=true;
  order.push("error-card");
 });
 assert.deepEqual(order,["orb-fade","spacer-collapse-start","error-card"]);
 assert.equal(cardPresent,true);
 const app=fs.readFileSync(path.join(__dirname,"app.js"),"utf8");
 const fail=app.slice(app.indexOf("function failThinkingOrb"),app.indexOf("function refreshThinkingOrbPreference"));
 assert.match(fail,/setMorph\(0\)/);
 assert.match(fail,/setPulse\(0\)/);
 assert.match(fail,/\(timestamp-started\)\/400/);
 const collapse=app.slice(app.indexOf("function collapseOrbSpacer"),app.indexOf("function stopThinkingOrb"));
 assert.match(collapse,/spacer\.style\.height="0px"/);
 assert.match(collapse,/window\.setTimeout/);
 assert.match(collapse,/spacer\.nextElementSibling\|\|spacer\.previousElementSibling/);
 assert.match(collapse,/if\(!activeOrbManualScroll/);
});

test("chat submit reuses the same user and pending message slots on retry",()=>{
 const app=fs.readFileSync(path.join(__dirname,"app.js"),"utf8");
 assert.match(app,/retryOptions\?\.userMessage\s*\|\|\s*addMessage\("user"/);
 assert.match(app,/retryOptions\?\.pending\s*\|\|\s*document\.createElement\("article"\)/);
 assert.match(app,/userMessageId\s*=\s*retryOptions\?\.userMessageId\s*\|\|\s*crypto\.randomUUID\(\)/);
 const stateSource=fs.readFileSync(path.join(__dirname,"chat-failure-state.js"),"utf8");
 assert.match(stateSource,/reuseExistingUserMessage:true/);
});

test("failure UI is announced politely and keeps the failed reply in its original slot",()=>{
 const app=fs.readFileSync(path.join(__dirname,"app.js"),"utf8");
 assert.match(app,/await window\.PrimesupaChatFailureState\.failThenRender\(failThinkingOrb,renderErrorCard\)/);
 assert.match(app,/pending\.className\s*=\s*"message assistant message-error-card"/);
 assert.match(app,/pending\.setAttribute\("aria-live","polite"\)/);
 assert.match(app,/Primesupa couldn't answer this time\./);
 assert.match(app,/retry\.textContent="Try again"/);
 assert.match(app,/dismiss\.textContent="Dismiss"/);
 assert.match(app,/window\.primesupaRetryLastFailedChat=retryTurn/);
});

test("service banner explains that the message remains and exposes retry",()=>{
 const app=fs.readFileSync(path.join(__dirname,"app.js"),"utf8");
 const html=fs.readFileSync(path.join(__dirname,"index.html"),"utf8");
 assert.match(app,/Primesupa is temporarily unavailable\. Your message is still here — try again in a moment\./);
 assert.match(html,/id="serviceStatusRetry"/);
 assert.match(app,/serviceStatusRetry\?\.addEventListener\("click",\(\)=>window\.primesupaRetryLastFailedChat\?\.\(\)\)/);
 assert.match(app,/if\(retry\)retry\.hidden=true/);
});

test("cancelled image preloads and expired sessions cannot leave an empty pending reply",()=>{
 const app=fs.readFileSync(path.join(__dirname,"app.js"),"utf8");
 assert.match(app,/stopThinkingOrb\(\{reason:"cancel"\}\); pending\.remove\(\)/);
 assert.match(app,/await failThinkingOrb\(\);\s*pending\.remove\(\);\s*pendingAttachments/);
});


test("error-card and service-banner styles are served with a fresh stylesheet cache key",()=>{
 const html=fs.readFileSync(path.join(__dirname,"index.html"),"utf8");
 const css=fs.readFileSync(path.join(__dirname,"styles.css"),"utf8");
 const version=fs.readFileSync(path.join(__dirname,"..","VERSION"),"utf8").trim();
 assert.ok(html.includes(`styles.css?v=${version}`),"stylesheet cache key must follow VERSION");
 assert.ok(css.includes(".message-error-card{"));
 assert.ok(css.includes(".message-error-actions{"));
 assert.ok(css.includes(".service-status-banner #serviceStatusRetry{"));
});

test("cancelled requests never raise the connection-interrupted banner", () => {
  const app = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const catchBlock = app.slice(app.indexOf("}catch(error){\n      // A request the app cancelled"));
  assert.ok(catchBlock.length > 0, "AbortError guard is present");
  assert.ok(catchBlock.indexOf('error.name==="AbortError"') < catchBlock.indexOf("Connection interrupted"), "the guard runs before the banner");
});
