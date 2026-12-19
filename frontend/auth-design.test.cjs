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
test("auth light and dark palettes meet WCAG contrast",()=>{
 assert.ok(contrast("#111111","#f5f5f4")>=15,"dark primary button");
 assert.ok(contrast("#f5f5f4","#0A0A09")>=15,"dark primary text");
 assert.ok(contrast("#ffffff","#111111")>=15,"light primary button");
 assert.ok(contrast("#555b64","#f1f3f5")>=4.5,"light muted text");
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
});

test("auth hidden attributes are covered by a scoped hide rule",()=>{
 const stylesheet=fs.readFileSync(path.join(root,"auth.css"),"utf8");
 assert.match(auth, /\shidden(?:\s|>|\/)/, "expected hidden auth states");
 assert.match(stylesheet,/\.auth-screen\s+\[hidden\]\s*\{\s*display:\s*none\s*;/);
});
test("auth brand and consent anchors have explicit scoped colours",()=>{
 const stylesheet=fs.readFileSync(path.join(root,"auth.css"),"utf8");
 assert.match(stylesheet,/\.auth-screen\s+\.auth-brand[\s\S]{0,220}?\{[^}]*color\s*:/);
 assert.match(stylesheet,/\.auth-screen\s+\.auth-consent\s+a[\s\S]{0,180}?\{[^}]*color\s*:/);
});
test("auth stylesheet contains no important declarations",()=>{
 const stylesheet=fs.readFileSync(path.join(root,"auth.css"),"utf8");
 assert.doesNotMatch(stylesheet,/!important/i);
});
test("hero art previews the actual library UML request",()=>{
 const artwork=fs.readFileSync(path.join(root,"auth-hero.svg"),"utf8");
 for(const phrase of ["Create a class diagram for a library system","Library","Book","Member","Generated with Primesupa UML Studio"])assert.ok(artwork.includes(phrase),"missing preview content: "+phrase);
});

test("auth brand wordmark stays white in every anchor state",()=>{
 const stylesheet=fs.readFileSync(path.join(root,"auth.css"),"utf8");
 assert.match(stylesheet,/\.auth-screen\s+a\.auth-brand[\s\S]*?color\s*:\s*#fff/i);
 assert.match(stylesheet,/\.auth-screen\s+\.auth-brand\s+span\s*\{[^}]*color\s*:\s*#fff/i);
 assert.match(stylesheet,/\.auth-screen \.auth-panel-brand[^{}]*\.auth-panel-brand span\{color:#f5f5f4/);
});
test("auth hero uses the approved concise product slogan",()=>{
 assert.match(auth,/Create clear diagrams and bring your ideas to life\./);
 assert.doesNotMatch(auth,/Your partner for diagrams, code and big ideas\./);
});

test("auth theme toggle is available before sign-in and shares the workspace theme preference",()=>{
 assert.match(auth,/id="authThemeToggle"/);
 assert.match(auth,/class="auth-theme-orb"/);
 const app=fs.readFileSync(path.join(root,"app.js"),"utf8");
 assert.match(app,/authThemeToggle\?\.addEventListener\("click"/);
 assert.match(app,/localStorage\.setItem\("primesupa-theme", selected\)/);
 assert.match(app,/authThemeToggle\.dataset\.theme = selected/);
});
test("workspace accent uses Primesupa orange in both themes",()=>{
 const workspace=fs.readFileSync(path.join(root,"styles.css"),"utf8");
 assert.match(workspace,/--color-accent:\s*#F6821F/i);
 assert.match(workspace,/--accent-text:\s*#ffad6c/i);
 assert.doesNotMatch(workspace,/--accent-text:\s*#1d9bf0/i);
});

test("light-mode auth theme switch stays visible with neutral contrast",()=>{
 const stylesheet=fs.readFileSync(path.join(root,"auth.css"),"utf8");
 assert.match(stylesheet,/\.auth-screen \.auth-theme-toggle\[data-theme="light"\]\s*\{[^}]*color:#17191d/s);
 assert.match(stylesheet,/\.auth-screen \.auth-theme-toggle\[data-theme="light"\]\s*\{[^}]*background:rgba\(255,255,255,.9\)/s);
 assert.match(stylesheet,/\.auth-screen \.auth-theme-toggle\[data-theme="light"\] \.auth-theme-orb\s*\{[^}]*color:#17191d/s);
});

test("auth theme control stays compact and uses a simple icon-only treatment",()=>{
 const stylesheet=fs.readFileSync(path.join(root,"auth.css"),"utf8");
 assert.match(stylesheet,/\.auth-screen \.auth-theme-toggle\s*\{[^}]*width:\s*38px[\s\S]*?height:\s*38px/s);
 assert.match(stylesheet,/\.auth-screen \.auth-theme-toggle \.auth-theme-label,\s*\.auth-screen \.auth-theme-toggle \.auth-theme-track\s*\{\s*display:\s*none;/);
 assert.match(stylesheet,/\.auth-screen \.auth-theme-toggle \.auth-theme-orb\s*\{[^}]*width:\s*26px/s);
 assert.match(stylesheet,/\.auth-screen \.auth-theme-toggle\s*\{[^}]*width:\s*38px[\s\S]*?height:\s*38px/s);
 assert.match(stylesheet,/@media\(max-width:700px\)[\s\S]*?\.auth-screen \.auth-theme-toggle\s*\{[^}]*width:\s*36px/s);
});

test("dark auth uses the neutral premium palette and a seamless panel edge",()=>{
 const stylesheet=fs.readFileSync(path.join(root,"auth.css"),"utf8");
 for(const value of ["#0A0A09","#121311","#f5f5f4","#E5E5E4","#D6D6D5"])assert.ok(stylesheet.includes(value),"missing dark palette value "+value);
 assert.match(stylesheet,/\.auth-screen:is\(:root\[data-theme="dark"\] \*\) \.auth-panel\s*\{[^}]*border-radius:\s*0/s);
 assert.match(stylesheet,/\.auth-screen \.auth-panel-brand[\s\S]*?color:#f5f5f4/);
 assert.doesNotMatch(stylesheet,/!important/i);
});

test("auth loading screen is a minimal animated Primesupa mark",()=>{
 const loading=html.slice(html.indexOf('<section class="auth-loading"'),html.indexOf('<section class="profile-dialog"'));
 assert.match(loading,/class="auth-loading-mark" src="\/brand-mark\.svg"/);
 assert.doesNotMatch(loading,/(auth-loading-card|auth-loading-orbit|auth-loading-kicker|authLoadingTitle|authLoadingMessage|auth-loading-track)/);
 const stylesheet=fs.readFileSync(path.join(root,"auth.css"),"utf8");
 assert.match(stylesheet,/@keyframes authMarkSweep[\s\S]*?translate3d\(-42px,0,0\)[\s\S]*?blur\(12px\)/);
 assert.match(stylesheet,/\.auth-screen \.auth-loading-mark\s*\{[^}]*animation:\s*authMarkSweep/s);
 assert.match(stylesheet,/prefers-reduced-motion:\s*reduce[\s\S]*?\.auth-screen \.auth-loading-mark/);
});

test("primary auth action remains a labeled button and legal links stay visible",()=>{
 assert.match(auth,/id="captchaMount" class="captcha-mount"/);
 assert.ok(auth.indexOf('id="captchaMount"')<auth.indexOf('class="auth-actions"'));
 const app=fs.readFileSync(path.join(root,"app.js"),"utf8");
 assert.match(app,/appearance:"interaction-only"/);
 assert.match(app,/"before-interactive-callback"/);
 assert.match(app,/history\.replaceState\(null,"",window\.location\.pathname\+window\.location\.search\)/);
 assert.doesNotMatch(app,/textContent="Verifying…"/);

 assert.match(auth,/id="authSubmit"[^>]*>Continue<\/button>/);
 assert.match(auth,/class="auth-panel-brand"[\s\S]*?src="\/brand-mark\.svg"/);
 assert.match(auth,/class="auth-legal-links"[\s\S]*?href="\/privacy"[\s\S]*?href="\/terms"/);
 const stylesheet=fs.readFileSync(path.join(root,"auth.css"),"utf8");
 assert.match(stylesheet,/\.auth-screen \.auth-actions \.auth-submit:after\s*\{[^}]*content:"→"/);
 assert.match(stylesheet,/\.auth-screen \.auth-actions \.auth-submit\s*\{[^}]*width:100%/s);
 assert.match(stylesheet,/\.auth-screen \.auth-legal-links\s*\{[^}]*position:static/s);
 assert.match(stylesheet,/\.auth-screen \.auth-legal-links\s*\{[^}]*margin:auto 0 0/s);
 assert.match(stylesheet,/\.auth-screen \.auth-loading-brand[\s\S]*?\.auth-loading-mark/);
});
test("auth hero headline is deliberately positioned and softly revealed",()=>{
 const stylesheet=fs.readFileSync(path.join(root,"auth.css"),"utf8");
 assert.match(stylesheet,/\.auth-screen \.auth-story\s*\{[^}]*margin-top:\s*clamp\(92px,14vh,150px\)/s);
 assert.match(stylesheet,/@keyframes authStoryReveal[\s\S]*?filter:blur\(11px\)[\s\S]*?filter:blur\(0\)/);
 assert.match(stylesheet,/\.auth-screen \.auth-story h1 span:nth-child\(3\)\s*\{\s*animation-delay:380ms\s*\}/);
});

test("light-mode desktop sign-in panel has a straight bottom edge",()=>{
 const stylesheet=fs.readFileSync(path.join(root,"auth.css"),"utf8");
 assert.match(stylesheet,/@media\s*\(min-width:\s*701px\)[\s\S]*?\.auth-screen \.auth-panel\s*\{[^}]*border-radius:\s*0/s);
 assert.match(stylesheet,/@media\s*\(max-width:\s*700px\)[\s\S]*?\.auth-screen \.auth-panel\s*\{[^}]*border-radius:\s*30px 30px 0 0/s);
});

test("login and signup share a stable heading anchor and stay inside their own columns",()=>{
 const stylesheet=fs.readFileSync(path.join(root,"auth.css"),"utf8");
 assert.match(stylesheet,/@media\s*\(min-width:\s*701px\)[\s\S]*?\.auth-screen \.auth-panel-content\s*\{[^}]*margin-top:\s*clamp\(/);
 assert.match(stylesheet,/\.auth-screen \.auth-card\s*\{[^}]*margin:\s*0/s);
 assert.match(stylesheet,/\.auth-screen \.auth-card-heading\s*\{[^}]*min-height:\s*74px/s);
 assert.match(stylesheet,/\.auth-screen \.auth-hero-art\s*\{[^}]*max-width:\s*100%/s);
 assert.match(stylesheet,/\.auth-screen \.auth-panel-content\s*\{[^}]*min-width:\s*0/s);
 assert.doesNotMatch(stylesheet,/!important/i);
});


test("signup requires separate, versioned acceptance of the Terms and Privacy Policy",()=>{
 const app=fs.readFileSync(path.join(root,"app.js"),"utf8");
 const authService=fs.readFileSync(path.join(root,"..","backend","src","main","java","studio","uml","AuthService.java"),"utf8");
 const server=fs.readFileSync(path.join(root,"..","backend","src","main","java","studio","uml","ChatServer.java"),"utf8");
 assert.match(auth,/id="authTermsAccepted" type="checkbox"/);
 assert.match(auth,/id="authPrivacyAccepted" type="checkbox"/);
 assert.match(auth,/I have read and agree to the/);
 assert.match(auth,/I have read and acknowledge the/);
 assert.match(auth,/href="\/terms" target="_blank"/);
 assert.match(auth,/href="\/privacy" target="_blank"/);
 assert.match(app,/termsAcceptedInput\.required=registerMode/);
 assert.match(app,/privacyAcceptedInput\.required=registerMode/);
 assert.match(app,/acceptTerms:termsAcceptedInput\.checked/);
 assert.match(app,/acceptPrivacy:privacyAcceptedInput\.checked/);
 assert.match(app,/termsVersion:legalDocumentVersion/);
 assert.match(app,/privacyVersion:legalDocumentVersion/);
 assert.match(server,/input\.path\("acceptTerms"\)\.asBoolean\(false\)/);
 assert.match(server,/input\.path\("acceptPrivacy"\)\.asBoolean\(false\)/);
 assert.match(authService,/validateRegistrationConsent\(termsAccepted, privacyAccepted, termsVersion, privacyVersion\)/);
 assert.match(authService,/termsAcceptedAt/);
 assert.match(authService,/privacyAcknowledgedAt/);
 assert.match(css,/\.auth-screen \.auth-form>\.auth-consent/);
 assert.match(css,/\.auth-screen \.auth-consent-item input/);
});


test("auth account switch and legal links share a centered footer axis",()=>{
 const stylesheet=fs.readFileSync(path.join(root,"auth.css"),"utf8");
 const followup=stylesheet.slice(stylesheet.lastIndexOf("Primesupa auth follow-up"));
 assert.match(followup,/\.auth-screen \.auth-switch\{margin:32px 0 0/);
 assert.match(followup,/\.auth-screen \.auth-panel\{min-height:100dvh;padding:calc\(52px/);
 assert.match(followup,/\.auth-screen \.auth-legal-links\{animation-delay:480ms/);
});


test("primary auth action uses chromatic liquid glass and accessible states",()=>{
 const stylesheet=fs.readFileSync(path.join(root,"auth.css"),"utf8");
 assert.match(stylesheet,/Chromatic liquid-glass finish/);
 assert.match(stylesheet,/\.auth-screen \.auth-actions \.auth-submit[^{}]*\{[^}]*linear-gradient\(112deg/);
 assert.match(stylesheet,/\.auth-screen \.auth-actions \.auth-submit:before[^{}]*\{[^}]*conic-gradient/);
 assert.match(stylesheet,/\.auth-submit:focus-visible[\s\S]*?outline:2px solid currentColor/);
 assert.match(stylesheet,/\.auth-submit:disabled[\s\S]*?opacity:.45/);
 assert.match(stylesheet,/\.auth-screen \.google-custom-button,.auth-screen \.oauth-provider-button[^{}]*\{[^}]*backdrop-filter:blur/);
 const effects=[...stylesheet.matchAll(/(?:box-shadow|text-shadow|filter)\s*:\s*([^;}]+)/gi)].map(match=>match[1]);
 for(const effect of effects)assert.doesNotMatch(effect,/(?:#f6821f|rgba?\(\s*246\s*,\s*130\s*,\s*31)/i);
});


test("light theme auth controls retain readable text on chromatic surfaces",()=>{
 const stylesheet=fs.readFileSync(path.join(root,"auth.css"),"utf8");
 assert.match(stylesheet,/\.auth-screen:is\(:root\[data-theme="light"\] \*\) \.auth-actions \.auth-submit[^{}]*\{[^}]*color:#fff/);
 assert.match(stylesheet,/\.auth-screen:is\(:root\[data-theme="light"\] \*\) \.google-custom-button[^{}]*\{[^}]*color:#17202d/);
});


test("primary auth submit shows a visible animated progress label without hiding text",()=>{
 const app=fs.readFileSync(path.join(root,"app.js"),"utf8");
 const stylesheet=fs.readFileSync(path.join(root,"auth.css"),"utf8");
 assert.match(app,/submitButton\.textContent=registerMode\?"Creating account…":"Signing in…"/);
 assert.match(app,/form\.setAttribute\("aria-busy","true"\)/);
 assert.match(app,/form\.setAttribute\("aria-busy","false"\)/);
 assert.match(app,/submitButton\.classList\.remove\("is-busy"\)/);
 assert.match(stylesheet,/\.auth-screen \.auth-submit\.is-busy[^{}]*\{[^}]*gap:10px/);
 assert.match(stylesheet,/\.auth-screen \.auth-submit\.is-busy::before[^{}]*\{[^}]*border-top-color:#9b8cff/);
 assert.match(stylesheet,/\.auth-screen:is\(:root \*\) \.auth-submit\.auth-submit\.auth-submit\.auth-submit\.is-busy::before/);
 assert.match(stylesheet,/@keyframes authSubmitSpin/);
 assert.match(stylesheet,/@media\(prefers-reduced-motion:reduce\)[\s\S]*?\.auth-submit\.is-busy::before/);
});
