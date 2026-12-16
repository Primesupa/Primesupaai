const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const Mode=require("./auth-mode-state.js");
const root=__dirname;
const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
const auth=html.slice(html.indexOf('<section class="auth-screen"'),html.indexOf('<section class="auth-loading"'));
const css=fs.readFileSync(path.join(root,"auth.css"),"utf8")+"\n"+fs.readFileSync(path.join(root,"styles.css"),"utf8");
function luminance(hex){const values=hex.match(/[a-f0-9]{2}/gi).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*values[0]+.7152*values[1]+.0722*values[2];}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
test("auth tabs map cleanly to login/signup hashes and browser history",()=>{
 assert.equal(Mode.modeFromHash("#login"),"login");assert.equal(Mode.modeFromHash("#signup"),"signup");
 assert.equal(Mode.hashForMode("login"),"#login");assert.equal(Mode.hashForMode("signup"),"#signup");
 assert.equal(Mode.isModeHash("#signup"),true);assert.equal(Mode.isModeHash("#settings"),false);
});
test("orange hero, primary action and dark hero text meet WCAG AA contrast",()=>{
 for(const background of ["#f58a27","#e87516","#d9630b"])assert.ok(contrast("#241106",background)>=4.5,background+" contrast");
 assert.ok(contrast("#1d1007","#d9630b")>=4.5,"primary button");
 assert.ok(contrast("#f2f2f2","#050505")>=7,"dark heading");
 assert.ok(contrast("#c8c8c8","#050505")>=4.5,"dark supporting text");
});
test("auth controls have associated labels, autocomplete and no inline handlers",()=>{
 const controls=[...auth.matchAll(/<input\b[^>]*\bid="(authName|authEmail|authPassword)"[^>]*>/g)].map(m=>m[0]);
 assert.equal(controls.length,3);
 for(const input of controls){
  const id=input.match(/\bid="([^"]+)"/)[1],autocomplete=input.match(/\bautocomplete="([^"]+)"/);
  assert.ok(autocomplete,"autocomplete missing for "+id);
  assert.ok(new RegExp('<label[^>]*for="'+id+'"').test(auth),"label missing for "+id);
 }
 assert.match(auth,/id="authEmail"[^>]*autocomplete="email"/);
 assert.match(auth,/id="authPassword"[^>]*autocomplete="current-password"/);
 assert.doesNotMatch(auth,/\son[a-z]+\s*=/i,"inline event handler found");
});
test("auth markup CSS classes are covered by auth or global styles",()=>{
 const classes=new Set([...auth.matchAll(/\bclass="([^"]+)"/g)].flatMap(m=>m[1].split(/\s+/)));
 const missing=[...classes].filter(name=>(name.startsWith("auth-")||name.startsWith("captcha-")||name.startsWith("google-"))&&!css.includes("."+name));
 assert.deepEqual(missing,[],"missing auth selectors: "+missing.join(", "));
});
test("both tabs and all three credentials are present; the email-only step is gone",()=>{
 assert.match(auth,/id="authLoginTab"/);assert.match(auth,/id="authSignupTab"/);
 for(const id of ["authName","authEmail","authPassword"])assert.match(auth,new RegExp('id="'+id+'"'));
 assert.doesNotMatch(auth,/Continue with email|authEmailSummary|editAuthEmail/);
 assert.match(auth,/id="captchaMount"/);
});

test("legacy sign-in selectors are absent from workspace styles",()=>{
 const workspace=fs.readFileSync(path.join(root,"styles.css"),"utf8");
 assert.doesNotMatch(workspace,/(^|[}\n])\s*(?:\.auth-screen|\.auth-layout|\.auth-card|\.auth-form|\.auth-field|\.auth-hero|\.auth-panel|\.auth-submit|\.auth-tab|\.google-signin|\.google-custom-button)(?=[\s.#:[,{>+~])/m);
});
test("auth stylesheet is fully scoped and contains no important overrides",()=>{
 const stylesheet=fs.readFileSync(path.join(root,"auth.css"),"utf8");
 assert.doesNotMatch(stylesheet,/!important/i);
 const withoutKeyframes=stylesheet.replace(/@keyframes[^{}]+\{(?:[^{}]|\{[^{}]*\})*\}/g,"");
 for(const selector of withoutKeyframes.matchAll(/(^|})\s*([^@{}][^{}]*)\{/gm)){
  const selectors=selector[2].replace(/\/\*[\s\S]*?\*\//g,"").trim().split(",");
  for(const item of selectors){const s=item.trim();if(s&&!s.startsWith("@"))assert.ok(s.startsWith(".auth-screen"),"unscoped auth selector: "+s);}
 }
});

test("sign-in loading overlay is inside the scoped auth screen",()=>{
 const screen=html.slice(html.indexOf('<section class="auth-screen"'),html.indexOf('<section class="profile-dialog"'));
 assert.match(screen,/<section class="auth-loading" id="authLoading"/);
 assert.match(screen,/<\\/section>\\s*<\\/section>\\s*$/);
});
