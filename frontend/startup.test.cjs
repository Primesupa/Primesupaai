const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Startup = require("./startup-core.js");

test("malformed legacy localStorage chats are skipped without throwing", () => {
  const chats = Startup.normalizeLegacyChats(JSON.stringify([
    null,
    "old-format",
    { title: "missing history" },
    { title: "bad messages", history: [null, {}, { role: "system", content: "bad" }] },
    { title: "valid old chat", history: [
      { role: "user", content: "Hello" },
      { role: "assistant", content: "Hi" },
      { role: "invalid", content: "skip" }
    ] }
  ]));
  assert.equal(chats.length, 1);
  assert.equal(chats[0].title, "valid old chat");
  assert.deepEqual(chats[0].history.map(message => message.role), ["user", "assistant"]);
});

test("a failed conversations endpoint opens the app and hides the loader", async () => {
  const calls = [];
  const result = await Startup.runStartup({
    checkSession: async () => ({ id: "user-1" }),
    showApp: user => calls.push(["app", user.id]),
    loadChats: async () => { assert.ok(calls.some(call => call[0] === "hide-loader"), "loader is hidden before chat history loads"); throw new Error("503"); },
    showChatError: () => calls.push(["chat-error"]),
    showSignIn: () => calls.push(["sign-in"]),
    hideLoader: () => calls.push(["hide-loader"])
  });
  assert.equal(result, "chat-error");
  assert.deepEqual(calls, [["app", "user-1"], ["hide-loader"], ["chat-error"]]);
});

test("a conversations endpoint timeout opens the app and hides the loader", async () => {
  const calls = [];
  const result = await Startup.runStartup({
    timeoutMs: 15,
    checkSession: async () => ({ id: "user-1" }),
    showApp: () => calls.push("app"),
    loadChats: () => { assert.ok(calls.includes("hide-loader"), "loader is hidden before the request can time out"); return new Promise(() => {}); },
    showChatError: error => calls.push(error.message),
    showSignIn: () => calls.push("sign-in"),
    hideLoader: () => calls.push("hide-loader")
  });
  assert.equal(result, "chat-error");
  assert.deepEqual(calls, ["app", "hide-loader", "Chat loading timed out."]);
});

test("an invalid session shows sign-in and hides the loader without loading chats", async () => {
  const calls = [];
  const result = await Startup.runStartup({
    checkSession: async () => null,
    showApp: () => calls.push("app"),
    loadChats: () => calls.push("chats"),
    showChatError: () => calls.push("chat-error"),
    showSignIn: () => calls.push("sign-in"),
    hideLoader: () => calls.push("hide-loader")
  });
  assert.equal(result, "signed-out");
  assert.deepEqual(calls, ["sign-in", "hide-loader"]);
});

test("fetchWithTimeout aborts a stalled startup request", async () => {
  let aborted = false;
  await assert.rejects(Startup.fetchWithTimeout((_url, options) => new Promise((_, reject) => {
    options.signal.addEventListener("abort", () => { aborted = true; reject(new Error("aborted")); });
  }), "/api/chats", {}, 10), /aborted/);
  assert.equal(aborted, true);
});


test("transient server startup responses are retried without exceeding per-request timeout", async () => {
  let calls = 0;
  const response = await Startup.fetchWithRetry(async (_url, options) => {
    assert.ok(options.signal instanceof AbortSignal);
    calls++;
    return { status: calls < 3 ? 503 : 200 };
  }, "/api/auth/config", {}, 10, 4, 1);
  assert.equal(response.status, 200);
  assert.equal(calls, 3);
});


test("chat history empty state does not reference an undeclared search query", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const app = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  assert.match(app, /empty\.textContent = "Your recent chats will appear here"/);
  assert.doesNotMatch(app, /empty\.textContent = query \?/);
});

test("legal documents use standalone, section-based space scrolling styles", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const privacy = fs.readFileSync(path.join(__dirname, "privacy.html"), "utf8");
  const terms = fs.readFileSync(path.join(__dirname, "terms.html"), "utf8");
  const legalCss = fs.readFileSync(path.join(__dirname, "legal.css"), "utf8");
  const legalTheme = fs.readFileSync(path.join(__dirname, "legal-theme.js"), "utf8");
  for (const html of [privacy, terms]) {
    assert.ok(!html.includes('href="/styles.css"'));
    assert.match(html, /href="\/legal\.css(?:\?[^"]*)?"/);
    assert.match(html, /src="\/legal-theme\.js(?:\?[^"]*)?"/);
    assert.ok(html.includes('<meta name="theme-color" content="#000000">'));
    assert.ok(html.includes("Return to Primesupa"));
  }
  assert.ok(legalCss.includes("--legal-bg:#000"));
  assert.ok(legalCss.includes("--legal-panel:#080909"));
  assert.ok(legalCss.includes(".legal-scroll-rail__marker:active{cursor:grabbing}"));
  assert.ok(legalCss.includes("animation-timeline:scroll(root block)"));
  assert.ok(legalCss.includes("@media(prefers-reduced-motion:reduce)"));
  assert.ok(legalCss.includes("grid-template-columns:220px minmax(0,var(--legal-reading))"));
  assert.ok(legalCss.includes("radial-gradient"));
  assert.ok(!legalCss.includes("box-shadow:0 0 "));
  assert.ok(!legalCss.includes("background-image:url("));
  assert.ok(legalTheme.includes('theme === "dark" ? "#000000" : "#fafaf9"'));
  assert.ok(!legalCss.includes("body{height:100vh;overflow:hidden"));
  assert.ok(!legalCss.includes("html{height:"));
  assert.ok(!legalCss.includes("body{height:"));
  assert.ok(legalCss.includes(".legal-scroll-rail{"));
  assert.match(legalCss, /\.legal-space\s*\{\s*position:fixed/);
  assert.ok(legalCss.includes("scroll-snap-type:y proximity"));
  assert.ok(legalCss.includes("scroll-snap-align:start"));
  assert.ok(legalCss.includes("spaceFar") && legalCss.includes("spaceMid") && legalCss.includes("spaceNear"));
  assert.ok(legalCss.includes("animation:spaceNear 1ms linear both"));
  assert.ok(legalCss.includes("touch-action:none"));
  assert.ok(legalCss.includes("@keyframes legalLogoBreath"));
  assert.ok(!legalCss.includes("\\n"));
  assert.ok(legalCss.includes("overflow:clip"));
  assert.ok(legalCss.includes("brightness(0) invert(1)"));
  assert.ok(legalCss.includes(':root[data-theme="light"]'));
  assert.ok(legalCss.includes(":focus-visible"));
  for (const html of [privacy, terms]) {
    assert.ok(html.includes('class="legal-space"'));
    assert.ok(html.includes('class="legal-scroll-rail"'));
    assert.ok(html.includes('class="legal-scroll-rail__marker"'));
    assert.ok(html.includes('role="scrollbar"'));
    assert.ok(html.includes('aria-controls="legal-content"'));
    assert.ok(html.includes('src="/legal-scroll.js?v=20261216-draggable-logo-1"'));
    assert.ok(html.includes('src="/brand-mark.svg"'));
    assert.ok(html.includes('class="legal-sidebar"'));
    assert.ok(html.includes('class="legal-content"'));
    assert.ok(html.includes('href="/brand-mark.svg"') || html.includes('src="/brand-mark.svg"'));
    assert.ok(!html.includes("Gemini"));
    assert.ok(!html.includes("API key"));
  }
  assert.ok(terms.includes("id=\"acceptable-use\""));
  assert.ok(terms.includes("id=\"ai-output\""));
  assert.ok(terms.includes("id=\"liability\""));
  assert.ok(privacy.includes("id=\"information\""));
  assert.ok(privacy.includes("id=\"providers\""));
  assert.ok(privacy.includes("id=\"deletion\""));
});

test("account sheet actions synchronously clear overlays before opening the settings panel", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const app = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const styles = fs.readFileSync(path.join(__dirname, "styles.css"), "utf8");
  const closeMenu = app.slice(app.indexOf("function closeAccountMenu("), app.indexOf("function closeAccountOverlays("));
  const closeOverlays = app.slice(app.indexOf("function closeAccountOverlays("), app.indexOf("function openAccountMenu("));
  const actions = app.slice(app.indexOf("function runAccountAction("), app.indexOf("function focusMenuItem("));
  const openPanel = app.slice(app.indexOf("function openAccountPanel("), app.indexOf("function closeSettingsSectionView("));
  const closePanel = app.slice(app.indexOf("function closeAccountPanel("), app.indexOf('document.querySelector("#accountPanelClose")'));
  const syncNavigation = app.slice(app.indexOf("function syncSettingsNavigation("), app.indexOf("function settingsAdd("));
  assert.ok(closeMenu.includes("accountMenu.hidden=true"));
  assert.ok(!closeMenu.includes("setTimeout("));
  assert.ok(closeOverlays.includes("setSidebarState(false,false,false)"));
  assert.ok(closeMenu.includes("accountMenuBackdrop.hidden=true"));
  assert.ok(closeOverlays.includes('remove("mobile-drawer-open","account-menu-open","account-sheet-open")'));
  assert.ok(closeOverlays.includes('document.body.style.overflow=""'));
  for (const action of ["settings", "edit", "memory", "usage", "delete"]) {
    assert.ok(actions.includes('action==="'+action+'"'), "missing account action: "+action);
  }
  assert.ok(actions.includes("openAccountPanel("));
  assert.ok(!actions.includes("closeAccountMenu();openAccountPanel"));
  assert.ok(openPanel.indexOf("closeAccountOverlays();") < openPanel.indexOf("accountPanel.hidden=false"));
  assert.ok(syncNavigation.includes('settingsDialog.classList.toggle("mobile-section-view",settingsSectionView)'));
  assert.ok(closePanel.includes("accountPanel.hidden=true"));
  assert.ok(closePanel.includes("closeAccountOverlays()"));
  assert.ok(closePanel.includes('settingsDialog.classList.remove("mobile-section-view")'));
  assert.ok(styles.includes(".account-panel .settings-dialog.mobile-section-view .settings-content{display:block}"));
  assert.ok(styles.includes(".app-shell.mobile-sidebar-open .mobile-drawer-backdrop"));
});

test("Fey-style sign-in keeps recovery, submit, and create-account controls in a stable layout", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const app = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "auth.css"), "utf8");
  const formStart = html.indexOf('<form id="authForm"');
  const formEnd = html.indexOf("</form>", formStart);
  const form = html.slice(formStart, formEnd);
  assert.ok(form.indexOf('id="authPasswordField"') < form.indexOf('id="forgotPasswordButton"'));
  assert.ok(form.indexOf('id="forgotPasswordButton"') < form.indexOf('class="auth-actions"'));
  assert.ok(form.indexOf('class="auth-actions"') < form.indexOf('id="authSubmit"'));
  assert.doesNotMatch(form, /class="auth-actions">\s*<button id="forgotPasswordButton"/);
  assert.match(html, /class="auth-switch" hidden/);
  assert.match(html, /id="authSwitch"[^>]*>Create an account</);
  assert.match(app, /switchRow\)switchRow\.hidden=!authConfigReady/);
  assert.match(app, /switchButton\.textContent=registerMode\?"Sign in":"Create an account"/);
  assert.match(css, /\.auth-form #forgotPasswordButton[\s\S]*?justify-self:end/);
  assert.match(css, /\.auth-actions\s*\{\s*position:static/);
  assert.match(css, /\.auth-switch\s*\{\s*position:absolute/);
  assert.match(css, /\.auth-panel:before\s*\{[\s\S]*?rgba\(74,99,178,\.34\)/);
  assert.match(css, /\.auth-panel:after\s*\{/);
});


test("workspace uses one fixed canvas and no duplicate CSS universe layers",()=>{
 const fs=require("node:fs");const path=require("node:path");
 const html=fs.readFileSync(path.join(__dirname,"index.html"),"utf8");
 const css=fs.readFileSync(path.join(__dirname,"styles.css"),"utf8");
 const motion=fs.readFileSync(path.join(__dirname,"workspace-space.js"),"utf8");
 assert.match(html,/class="workspace-space" aria-hidden="true"><\/div>/);
 assert.match(html,/workspace-space\.js\?v=20261217-ui-fixes-1/);
 assert.doesNotMatch(html,/workspace-space__(?:stars|nebula|dust|comets|horizon)/);
 assert.match(css,/\.workspace-space\{position:fixed/);
 assert.match(css,/\.workspace-space__canvas\{position:fixed/);
 assert.doesNotMatch(css,/\.workspace-space__(?:stars|nebula|dust|comets|horizon)/);
 assert.doesNotMatch(css,/@keyframes workspace(?:StarDrift|Nebula|Horizon|Dust|Comet)/);
 assert.match(motion,/function createUniverse\(env\)/);
 assert.match(motion,/Math\.min\(\.05/);
 assert.match(motion,/requestAnimationFrame\(tick\)/);
 assert.match(motion,/win\.PrimesupaSpace=/);
 assert.match(motion,/arriveAt:/);assert.match(motion,/pause:/);assert.match(motion,/resume:/);
});
test("sign-in clears auth hashes and Turnstile remains collapsed until interaction",()=>{
 const app=fs.readFileSync(path.join(__dirname,"app.js"),"utf8");
 const html=fs.readFileSync(path.join(__dirname,"index.html"),"utf8");
 const css=fs.readFileSync(path.join(__dirname,"auth.css"),"utf8");
 assert.match(app,/history\.replaceState\(null,"",window\.location\.pathname\+window\.location\.search\)/);
 assert.match(app,/if\(activeUser\)\{clearAuthHash\(\);return;\}/);
 assert.match(app,/appearance:"interaction-only"/);
 assert.match(app,/"before-interactive-callback":\(\)=>\{[^}]*is-expanded/);
 assert.match(html,/id="authSubmit"[^>]*>Continue<\/button>/);
 assert.ok(html.indexOf('id="captchaMount"')<html.indexOf('class="auth-actions"'));
 assert.match(css,/\.captcha-mount\{max-height:0/);
 assert.match(css,/\.captcha-mount\.is-expanded\{max-height:180px/);
 assert.doesNotMatch(app,/textContent="Verifying…"/);
});
test("chat scroll rail reuses the Privacy logo scrollbar",()=>{
 const fs=require("node:fs");
 const path=require("node:path");
 const html=fs.readFileSync(path.join(__dirname,"index.html"),"utf8");
 const css=fs.readFileSync(path.join(__dirname,"styles.css"),"utf8");
 const script=fs.readFileSync(path.join(__dirname,"chat-scroll-rail.js"),"utf8");
 assert.match(html,/class="chat-scroll-rail"[^>]*aria-label="Chat scroll control"/);
 assert.match(html,/role="scrollbar"[^>]*aria-controls="messages"/);
 assert.match(html,/src="\/brand-mark\.svg"/);
 assert.match(html,/chat-scroll-rail\.js\?v=20261217-logo-scroll-1/);
 assert.match(css,/\.chat-scroll-rail__marker img[\s\S]*?chatScrollLogoBreath/);
 assert.match(css,/\.messages::-webkit-scrollbar\s*\{\s*display:none/);
 for(const feature of ["pointerdown","pointermove","pointerup","ArrowDown","PageDown","Home","End","scrollHeight","scrollTo"])assert.ok(script.includes(feature),"missing chat scrollbar behavior "+feature);
});


test("mobile chat accepts vertical swipes on empty space beneath the composer dock",()=>{
  const fs=require("node:fs");
  const path=require("node:path");
  const html=fs.readFileSync(path.join(__dirname,"index.html"),"utf8");
  const css=fs.readFileSync(path.join(__dirname,"styles.css"),"utf8");
  assert.match(html,/class="messages" id="messages"/);
  assert.match(css,/@media\(max-width:680px\)\{[\s\S]*?\.composer-area\{pointer-events:none\}[\s\S]*?\.composer-area>\.composer\{pointer-events:auto\}[\s\S]*?\.messages\{[^}]*touch-action:pan-y/);
});
