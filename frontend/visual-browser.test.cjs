const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const frontendRoot = __dirname;
const screenshotDir = path.resolve(frontendRoot, "..", "artifacts", "screenshots");

function startStaticServer() {
  const server = http.createServer((request, response) => {
    const pathname = new URL(request.url, "http://localhost").pathname;
    const file = path.resolve(frontendRoot, "." + pathname);
    if (!file.startsWith(frontendRoot + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      response.writeHead(404).end("Not found");
      return;
    }
    const type = file.endsWith(".html") ? "text/html"
      : file.endsWith(".js") ? "text/javascript"
      : file.endsWith(".css") ? "text/css"
      : file.endsWith(".svg") ? "image/svg+xml" : "application/octet-stream";
    response.writeHead(200, { "Content-Type": type });
    fs.createReadStream(file).pipe(response);
  });
  return new Promise(resolve => server.listen(0, "127.0.0.1", () => resolve(server)));
}

async function revealHomeFixture(page) {
  await page.locator("#appLoading").waitFor({ state: "hidden" });
  await page.evaluate(() => {
    document.querySelector("#authScreen").hidden = true;
    document.querySelector("#welcome").hidden = false;
    document.querySelector("#conversation").hidden = true;
    document.querySelector("#greeting").textContent = "Welcome back, Ayoub.";
    document.querySelector(".welcome-subtitle").textContent = "What would you like to work on today?";
  });
  await page.waitForTimeout(100);
}

async function preparePage(browser, address, viewport, theme, authenticated = false, deviceScaleFactor = 1) {
  const page = await browser.newPage({ viewport, deviceScaleFactor });
  const pageErrors = [];
  const requestFailures = [];
  const origin = `http://127.0.0.1:${address.port}`;
  page.on("pageerror", error => pageErrors.push(error.stack || error.message));
  page.on("requestfailed", request => requestFailures.push({ url: request.url(), error: request.failure()?.errorText || "request failed" }));
  page.__pageErrors = pageErrors;
  page.__requestFailures = requestFailures;
  page.__origin = origin;
  page.__intentionallyBlockedOrigins = new Set(["https://fonts.googleapis.com", "https://fonts.gstatic.com"]);
  await page.addInitScript(selected => localStorage.setItem("primesupa-theme", selected), theme);
  await page.route("**/api/auth/config", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      ready: true,
      csrfToken: "ci-csrf-token",
      googleEnabled: true,
      googleClientId: "ci-client-id",
      captchaEnabled: true,
      turnstileSiteKey: "ci-site-key"
    })
  }));
  await page.route("**/api/auth/me", route => route.fulfill({
    status: authenticated ? 200 : 401,
    contentType: "application/json",
    body: JSON.stringify(authenticated
      ? { authenticated: true, user: { id: "ci-user-1", email: "ci@example.test", displayName: "CI User", picture: null } }
      : { authenticated: false })
  }));
  await page.route("**/api/chats", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ chats: [] })
  }));
  await page.route("https://challenges.cloudflare.com/turnstile/v0/api.js**", route => route.fulfill({
    status: 200,
    contentType: "text/javascript",
    body: "window.turnstile={render:function(){return 'ci-widget';},reset:function(){}};"
  }));
  await page.route("https://fonts.googleapis.com/**", route => route.abort());
  await page.route("https://fonts.gstatic.com/**", route => route.abort());
  await page.route("https://cdn.jsdelivr.net/**", route => route.fulfill({
    status: 200, contentType: "text/css", body: ""
  }));
  await page.route("https://accounts.google.com/**", route => route.fulfill({
    status: 200, contentType: "text/javascript",
    body: "window.google={accounts:{oauth2:{initCodeClient:function(){return {requestCode:function(){}};}}}};"
  }));
  await page.route("https://images.unsplash.com/**", route => route.fulfill({
    status: 200,
    contentType: "image/svg+xml",
    body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 900"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#292826"/><stop offset="1" stop-color="#3b342e"/></linearGradient></defs><rect width="1200" height="900" fill="url(#g)"/><g fill="none" stroke="#f6821f" stroke-width="3" opacity=".7"><path d="M140 690 390 420 590 560 850 250 1060 420"/><circle cx="390" cy="420" r="18"/><circle cx="850" cy="250" r="18"/></g><g fill="#e8e2d9" opacity=".7"><rect x="150" y="130" width="430" height="14" rx="7"/><rect x="150" y="165" width="310" height="10" rx="5"/><rect x="150" y="195" width="360" height="10" rx="5"/></g></svg>'
  }));
  await page.goto(`http://127.0.0.1:${address.port}/index.html`, { waitUntil: "domcontentloaded" });
  return page;
}

test("capture and verify the requested responsive sign-in and home screens", async () => {
  fs.mkdirSync(screenshotDir, { recursive: true });
  const server = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const address = server.address();
  const pages = [];
  try {
    const signInDesktop = await preparePage(browser, address, { width: 1440, height: 900 }, "dark");
    pages.push(signInDesktop);
    await signInDesktop.locator("#appLoading").waitFor({ state: "hidden" });
    await signInDesktop.locator("#authSwitch").waitFor({ state: "visible" });
    await signInDesktop.waitForTimeout(400);
    assert.match(await signInDesktop.locator(".auth-brand span").evaluate(node => getComputedStyle(node).fontFamily),
      /Newsreader|Georgia|Times New Roman/, "the desktop wordmark must use the serif display font");
    await signInDesktop.screenshot({ path: path.join(screenshotDir, "sign-in-1440x900.png") });

    const signInMobile = await preparePage(browser, address, { width: 390, height: 844 }, "dark");
    pages.push(signInMobile);
    await signInMobile.locator("#appLoading").waitFor({ state: "hidden" });
    await signInMobile.locator("#authSwitch").waitFor({ state: "visible" });
    await signInMobile.waitForTimeout(400);
    const signInFit = await signInMobile.evaluate(() => {
      const card = document.querySelector("#authCard").getBoundingClientRect();
      const createAccount = document.querySelector("#authSwitch").getBoundingClientRect();
      const brand = document.querySelector(".auth-brand").getBoundingClientRect();
      const headline = document.querySelector(".auth-story h1").getBoundingClientRect();
      return {
        createAccountBottom: createAccount.bottom,
        viewportHeight: window.innerHeight,
        wordmarkFont: getComputedStyle(document.querySelector(".auth-brand span")).fontFamily,
        brandTop: brand.top,
        headlineGap: headline.top - brand.bottom,
        headlineFontSize: parseFloat(getComputedStyle(document.querySelector(".auth-story h1")).fontSize),
        cardPadding: parseFloat(getComputedStyle(document.querySelector("#authCard")).paddingTop),
        inputHeight: document.querySelector("#authEmail").getBoundingClientRect().height,
        buttonHeight: document.querySelector("#authSubmit").getBoundingClientRect().height,
        legalFontSize: parseFloat(getComputedStyle(document.querySelector(".auth-legal")).fontSize),
        cardBottom: card.bottom,
        submitBottom: document.querySelector("#authSubmit").getBoundingClientRect().bottom
      };
    });
    assert.ok(signInFit.createAccountBottom <= signInFit.viewportHeight,
      "the complete sign-in card and Create an account link must fit at 390x844");
    assert.ok(signInFit.cardBottom >= signInFit.submitBottom,
      "the primary button must remain fully inside the sign-in card");
    assert.ok(signInFit.headlineFontSize <= 40, "mobile sign-in headline must not exceed 40px");
    assert.ok(signInFit.brandTop >= 23 && signInFit.brandTop <= 25, "mobile logo row should start around 24px from the top");
    assert.ok(signInFit.headlineGap >= 28 && signInFit.headlineGap <= 36,
      "the headline should sit about 32px below the logo row");
    assert.equal(signInFit.cardPadding, 20, "mobile auth card padding should be 20px");
    assert.equal(signInFit.inputHeight, 48, "mobile inputs should be 48px high");
    assert.equal(signInFit.buttonHeight, 48, "mobile primary button should be 48px high");
    assert.equal(signInFit.legalFontSize, 13, "mobile legal text should be 13px");
    assert.match(signInFit.wordmarkFont, /Newsreader|Georgia|Times New Roman/,
      "the mobile wordmark must use the serif display font");
    await signInMobile.screenshot({ path: path.join(screenshotDir, "sign-in-390x844.png") });

    const homeDesktopLight = await preparePage(browser, address, { width: 1440, height: 900 }, "light");
    pages.push(homeDesktopLight);
    await revealHomeFixture(homeDesktopLight);
    await homeDesktopLight.locator("#chatForm").waitFor({ state: "visible" });
    const desktopLight = await homeDesktopLight.evaluate(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect();
      const input = document.querySelector("#chatForm textarea");
      return {
        theme: document.documentElement.dataset.theme,
        removedCards: document.querySelectorAll(".starter-grid, .starter-card, .starter-copy, .starter-preview, .starter-action").length,
        removedText: /Learn something|Solve a problem|Understand code|Build a UML model/.test(document.querySelector("#welcome").textContent),
        placeholder: input ? input.getAttribute("placeholder") : null,
        greetingTop: rect("#greeting").top,
        topbarBottom: rect(".topbar").bottom,
        composerTop: rect("#chatForm").top,
        composerBottom: rect("#chatForm").bottom,
        composerHeight: rect("#chatForm").height,
        composerWidth: rect("#chatForm").width,
        composerVisible: getComputedStyle(document.querySelector("#chatForm")).display !== "none",
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight
      };
    });
    assert.equal(desktopLight.theme, "light");
    assert.equal(desktopLight.removedCards, 0, "the four welcome suggestion cards must be gone");
    assert.equal(desktopLight.removedText, false, "the card titles must not appear on the welcome screen");
    assert.equal(desktopLight.placeholder, "Message Primesupa", "the composer placeholder must be exactly 'Message Primesupa'");
    assert.equal(desktopLight.composerVisible, true, "the composer must be present on the welcome screen");
    assert.ok(desktopLight.greetingTop >= desktopLight.topbarBottom, "the top bar must not cover the greeting");
    assert.ok(desktopLight.greetingTop < desktopLight.composerTop, "home order must be greeting, then composer");
    assert.ok(desktopLight.composerBottom <= desktopLight.viewportHeight, "the composer must fit in the 1440x900 viewport");
    assert.ok(desktopLight.composerHeight <= 160, "the composer must stay compact, not a large block: " + desktopLight.composerHeight);
    await homeDesktopLight.screenshot({ path: path.join(screenshotDir, "home-1440x900-light.png") });

    const homeDesktopDark = await preparePage(browser, address, { width: 1440, height: 900 }, "dark");
    pages.push(homeDesktopDark);
    await revealHomeFixture(homeDesktopDark);
    await homeDesktopDark.locator("#chatForm").waitFor({ state: "visible" });
    assert.equal(await homeDesktopDark.locator(".starter-card").count(), 0);
    assert.equal(await homeDesktopDark.locator("html").getAttribute("data-theme"), "dark");
    await homeDesktopDark.screenshot({ path: path.join(screenshotDir, "home-1440x900-dark.png") });

    const homeMobile = await preparePage(browser, address, { width: 390, height: 844 }, "dark");
    pages.push(homeMobile);
    await revealHomeFixture(homeMobile);
    await homeMobile.locator("#chatForm").waitFor({ state: "visible" });
    const mobileHome = await homeMobile.evaluate(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect();
      const input = document.querySelector("#chatForm textarea");
      return {
        theme: document.documentElement.dataset.theme,
        removedCards: document.querySelectorAll(".starter-grid, .starter-card, .starter-copy, .starter-preview, .starter-action").length,
        removedText: /Learn something|Solve a problem|Understand code|Build a UML model/.test(document.querySelector("#welcome").textContent),
        placeholder: input ? input.getAttribute("placeholder") : null,
        greetingTop: rect("#greeting").top,
        topbarBottom: rect(".topbar").bottom,
        composerTop: rect("#chatForm").top,
        composerBottom: rect("#chatForm").bottom,
        composerHeight: rect("#chatForm").height,
        composerWidth: rect("#chatForm").width,
        composerVisible: getComputedStyle(document.querySelector("#chatForm")).display !== "none",
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight
      };
    });
    assert.equal(mobileHome.theme, "dark");
    assert.equal(mobileHome.removedCards, 0, "no suggestion cards on mobile");
    assert.equal(mobileHome.removedText, false);
    assert.equal(mobileHome.placeholder, "Message Primesupa");
    assert.ok(mobileHome.greetingTop >= mobileHome.topbarBottom, "the top bar must not cover the mobile greeting");
    assert.ok(mobileHome.composerBottom <= mobileHome.viewportHeight - 4, "the composer must sit above the mobile safe-area edge");
    assert.ok(mobileHome.composerWidth <= mobileHome.viewportWidth, "the composer must not overflow the mobile width");
    await homeMobile.screenshot({ path: path.join(screenshotDir, "home-390x844-dark.png") });

    const screenshots = fs.readdirSync(screenshotDir).filter(name => name.endsWith(".png"));
    assert.equal(screenshots.length, 5, "all five requested screenshots must be captured");
  } finally {
    await Promise.all(pages.map(page => page.close()));
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});


test("welcome screen has no suggestion cards and shows the compact Message Primesupa composer in both themes and on mobile", async () => {
  const server = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const address = server.address();
  const pages = [];
  try {
    for (const [viewport, theme] of [[{ width: 1440, height: 900 }, "light"], [{ width: 1440, height: 900 }, "dark"], [{ width: 900, height: 600 }, "dark"], [{ width: 390, height: 844 }, "dark"]]) {
      const page = await preparePage(browser, address, viewport, theme);
      pages.push(page);
      await revealHomeFixture(page);
      await page.locator("#chatForm").waitFor({ state: "visible" });
      const info = await page.evaluate(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect();
        const input = document.querySelector("#chatForm textarea");
        return {
          theme: document.documentElement.dataset.theme,
          cards: document.querySelectorAll(".starter-grid, .starter-card, .starter-copy, .starter-preview, .starter-action").length,
          titles: /Learn something|Solve a problem|Understand code|Build a UML model/.test(document.querySelector("#welcome").textContent),
          placeholder: input.getAttribute("placeholder"),
          label: input.getAttribute("aria-label"),
          greetingTop: rect("#greeting").top, topbarBottom: rect(".topbar").bottom,
          composerTop: rect("#chatForm").top, composerBottom: rect("#chatForm").bottom, composerHeight: rect("#chatForm").height,
          composerLeft: rect("#chatForm").left, composerRight: rect("#chatForm").right,
          viewportWidth: window.innerWidth, viewportHeight: window.innerHeight,
          overflowX: document.documentElement.scrollWidth > window.innerWidth
        };
      });
      const where = `${viewport.width}x${viewport.height} ${theme}`;
      assert.equal(info.theme, theme, where);
      assert.equal(info.cards, 0, "the four suggestion cards must be absent at " + where);
      assert.equal(info.titles, false, "no suggestion card titles at " + where);
      assert.equal(info.placeholder, "Message Primesupa", where); assert.equal(info.label, "Message Primesupa", where);
      assert.ok(info.greetingTop >= info.topbarBottom, "heading clear of the top bar at " + where);
      assert.ok(info.greetingTop < info.composerTop, "heading above the composer at " + where);
      assert.ok(info.composerLeft >= 0 && info.composerRight <= info.viewportWidth && info.composerBottom <= info.viewportHeight, "composer inside the window at " + where);
      assert.ok(info.composerHeight <= 160, "composer stays compact at " + where + ": " + info.composerHeight);
      assert.equal(info.overflowX, false, "no horizontal overflow at " + where);
      assert.equal(page.__pageErrors.filter(e => /ReferenceError|TypeError|Uncaught/i.test(e)).length, 0, page.__pageErrors.join("; "));
    }
  } finally {
    await Promise.all(pages.map(page => page.close()));
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});

test("desktop welcome logo clears the header at compact viewport heights", async () => {
  const server = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const address = server.address();
  const pages = [];
  try {
    for (const viewport of [
      { width: 1600, height: 790 },
      { width: 1440, height: 760 },
      { width: 1366, height: 650 }
    ]) {
      const page = await preparePage(browser, address, viewport, "dark");
      pages.push(page);
      await revealHomeFixture(page);
      const layout = await page.evaluate(() => {
        const header = document.querySelector(".topbar").getBoundingClientRect();
        const logo = document.querySelector("#greeting").getBoundingClientRect();
        const composer = document.querySelector("#chatForm").getBoundingClientRect();
        return {
          headerBottom: header.bottom,
          logoTop: logo.top,
          logoBottom: logo.bottom,
          logoIntersectsHeader: logo.left < header.right && logo.right > header.left &&
            logo.top < header.bottom && logo.bottom > header.top,
          composerTop: composer.top,
          composerBottom: composer.bottom,
          cardsLeft: document.querySelectorAll(".starter-grid, .starter-card").length,
          viewportHeight: window.innerHeight
        };
      });
      assert.equal(layout.logoIntersectsHeader, false,
        `welcome logo must not intersect the header at ${viewport.width}x${viewport.height}`);
      assert.ok(layout.logoTop >= layout.headerBottom + 16,
        `the welcome heading must have at least 16px clearance below the header at ${viewport.width}x${viewport.height}`);
      assert.equal(layout.cardsLeft, 0, `no suggestion cards at ${viewport.width}x${viewport.height}`);
      assert.ok(layout.logoBottom <= layout.composerTop, `the welcome heading must sit above the composer at ${viewport.width}x${viewport.height}`);
      assert.ok(layout.composerBottom <= layout.viewportHeight, `the composer must fit in the window at ${viewport.width}x${viewport.height}`);
    }
  } finally {
    await Promise.all(pages.map(page => page.close()));
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});

test("sidebar account pill shows an avatar, truncates identity and anchors its popover", async () => {
  const server = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const address = server.address();
  let page;
  try {
    page = await preparePage(browser, address, { width: 1600, height: 790 }, "dark", true);
    await page.locator("#appLoading").waitFor({ state: "hidden" });
    await page.locator("#sidebarProfileName").waitFor({ state: "visible" });
    const identity = await page.evaluate(() => {
      const name = document.querySelector("#sidebarProfileName");
      const email = document.querySelector("#sidebarProfileEmail");
      const pill = document.querySelector("#accountMenuButton");
      const avatar = document.querySelector("#sidebarAvatar");
      name.firstChild.textContent = "A very long display name that must be truncated ";
      email.textContent = "a.very.long.email.address.for.sidebar.truncation@example.test";
      const nameStyle = getComputedStyle(name);
      const emailStyle = getComputedStyle(email);
      const pillBox = pill.getBoundingClientRect();
      const avatarBox = avatar.getBoundingClientRect();
      return {
        avatarInitial: avatar.textContent.trim(),
        avatarFallback: avatar.classList.contains("has-initials"),
        avatarBackground: getComputedStyle(avatar).backgroundColor,
        nameTruncates: nameStyle.overflow === "hidden" && nameStyle.textOverflow === "ellipsis",
        emailTruncates: emailStyle.overflow === "hidden" && emailStyle.textOverflow === "ellipsis",
        pillHeight: pillBox.height,
        avatarSize: avatarBox.width,
        avatarCentered: Math.abs((avatarBox.top + avatarBox.height / 2) - (pillBox.top + pillBox.height / 2)) < 1
      };
    });
    assert.equal(identity.avatarInitial, "C");
    assert.equal(identity.avatarFallback, true);
    assert.match(identity.avatarBackground, /246, 130, 31/);
    assert.equal(identity.avatarSize, 40);
    assert.equal(identity.avatarCentered, true);
    assert.equal(identity.nameTruncates, true);
    assert.equal(identity.emailTruncates, true);
    await page.locator("#accountMenuButton").click();
    await page.locator("#accountMenu.is-open").waitFor({ state: "visible" });
    const placement = await page.evaluate(() => {
      const menu = document.querySelector("#accountMenu").getBoundingClientRect();
      const pill = document.querySelector("#accountMenuButton").getBoundingClientRect();
      return { menuTop: menu.top, menuBottom: menu.bottom, menuLeft: menu.left, menuRight: menu.right, pillTop: pill.top, viewport: innerWidth };
    });
    assert.ok(placement.menuBottom <= placement.pillTop + 1, JSON.stringify(placement));
    assert.ok(placement.menuLeft >= 0 && placement.menuRight <= placement.viewport, JSON.stringify(placement));
    assert.equal(page.__pageErrors.filter(error => /ReferenceError|TypeError|Uncaught/i.test(error)).length, 0,
      "uncaught browser errors: " + page.__pageErrors.join("; "));
  } finally {
    if (page) await page.close();
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});

test("command palette groups, filters, selected hint and mobile layout", async () => {
  const server = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const address = server.address();
  let page;
  try {
    page = await preparePage(browser, address, { width: 390, height: 844 }, "dark", true);
    await page.locator("#appLoading").waitFor({ state: "hidden" });
    const now = Date.now();
    await page.route("**/api/chats", route => route.fulfill({
      status:200,contentType:"application/json",
      body:JSON.stringify({chats:[
        {id:"chat-a",title:"Recent Alpha",updatedAt:now-86400000},
        {id:"chat-b",title:"Recent Beta",updatedAt:now-172800000},
        {id:"chat-c",title:"Recent Gamma",updatedAt:now-259200000},
        {id:"chat-d",title:"Recent Delta",updatedAt:now-345600000},
        {id:"chat-e",title:"Recent Epsilon",updatedAt:now-432000000},
        {id:"chat-f",title:"Recent Zeta",updatedAt:now-518400000}
      ]})
    }));
    await page.reload({waitUntil:"domcontentloaded"});
    await page.locator("#appLoading").waitFor({state:"hidden"});
    await page.waitForFunction(() => document.querySelector("#chatHistory")?.querySelectorAll(".history-row").length >= 5);
    await page.evaluate(() => openCommandPalette());
    await page.locator("#commandPalette").waitFor({state:"visible"});
    await page.locator("#commandResults .command-result").first().waitFor({state:"visible"});
    await page.locator("#commandInput").fill("");
    const initial = await page.evaluate(() => ({
      headings:Array.from(document.querySelectorAll(".command-section-heading"),node=>node.textContent),
      rows:Array.from(document.querySelectorAll(".command-result"),node=>node.innerText),
      selectedHints:document.querySelectorAll(".command-result.active .command-result-enter").length,
      visibleHints:Array.from(document.querySelectorAll(".command-result-enter")).filter(node=>getComputedStyle(node).visibility!=="hidden").length,
      imageIcon:document.querySelector(".command-result-icon svg")?.outerHTML,
      mobileWidth:document.querySelector(".command-dialog").getBoundingClientRect().width,
      mobileLeft:document.querySelector(".command-dialog").getBoundingClientRect().left,
      mobileMaxHeight:parseFloat(getComputedStyle(document.querySelector(".command-dialog")).maxHeight),
      viewportHeight:window.innerHeight,
      footerDisplay:getComputedStyle(document.querySelector(".command-footer")).display
    }));
    assert.deepEqual(initial.headings,["Actions","UML templates","Recent chats"]);
    assert.equal(initial.rows.length,12);
    const paletteOrder=await page.locator("#commandResults").evaluate(node=>Array.from(node.children,child=>
      child.classList.contains("command-section-heading")?child.textContent:
      child.classList.contains("command-result")?child.querySelector(".command-result-title")?.textContent:"other"));
    assert.deepEqual(paletteOrder.slice(0,6),["Actions","Start a new chat","Open Image Studio","Create image","Open saved memories","UML templates"]);
    assert.deepEqual(paletteOrder.slice(6,10),["Use-case diagram","Class diagram","Sequence diagram","Recent chats"]);
    assert.equal(await page.locator(".command-result-enter").count(),1);
    assert.match(initial.rows[7],/Recent Alpha/);
    assert.match(initial.rows[11],/Recent Epsilon/);
    assert.ok(!initial.rows.some(row=>row.includes("Recent Zeta")));
    assert.equal(initial.selectedHints,1);
    assert.equal(initial.visibleHints,1);
    assert.ok(initial.mobileLeft>=11&&initial.mobileLeft<=13);
    assert.ok(Math.abs(initial.mobileWidth-366)<1);
    assert.ok(Math.abs(initial.mobileMaxHeight-initial.viewportHeight*0.70)<=2,
      `mobile max-height ${initial.mobileMaxHeight}px should be 70% of ${initial.viewportHeight}px`);
    assert.equal(initial.footerDisplay,"none");
    await page.locator("#commandInput").fill("recent");
    const filtered=await page.locator(".command-result-title").allTextContents();
    assert.equal(filtered.length,6);
    assert.ok(filtered.at(-1).startsWith("Ask Primesupa: 'recent'"));
    await page.locator("#commandInput").fill("nothing matches");
    const empty=await page.locator("#commandResults").innerText();
    assert.match(empty,/No matches/);
    assert.match(empty,/Ask Primesupa: 'nothing matches'/);
    await page.locator("#commandInput").fill("class");
    assert.equal(await page.locator(".command-result-title").first().textContent(),"Class diagram");
    assert.ok((await page.locator(".command-result-title").last().textContent()).startsWith("Ask Primesupa: 'class'"));
    await page.locator("#commandInput").press("ArrowDown");
    assert.equal(await page.locator(".command-result.active .command-result-title").textContent(),"Ask Primesupa: 'class'");
    assert.equal(await page.locator(".command-result-enter").count(),1);
    assert.equal(await page.locator(".command-result.active .command-result-enter").count(),1);
    assert.equal(await page.locator(".command-result:not(.active) .command-result-enter").count(),0);
    const unexpectedFailures=page.__requestFailures.filter(request=>{
      let origin;try{origin=new URL(request.url).origin;}catch(_){return true;}
      return origin===page.__origin||!page.__intentionallyBlockedOrigins.has(origin);
    });
    console.log("[command palette] failed request URLs:",JSON.stringify(page.__requestFailures.map(request=>request.url)));
    assert.equal(page.__pageErrors.length,0,"uncaught page errors: "+page.__pageErrors.join("; "));
    assert.deepEqual(unexpectedFailures,[],"failed requests to this app or non-stubbed origins: "+JSON.stringify(unexpectedFailures));
  } finally {
    if(page)await page.close();
    await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
});

test("account and editor overlays keep keyboard focus contained and close with Escape", async () => {
  const server = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const address = server.address();
  let page;
  try {
    page = await preparePage(browser, address, { width: 1280, height: 800 }, "dark", true);
    await revealHomeFixture(page);

    await page.locator("#accountMenuButton").click();
    await page.locator('[data-account-action="settings"]').click();
    await page.locator("#accountPanel").waitFor({ state: "visible" });
    await page.waitForFunction(() => document.activeElement?.id === "accountPanelClose");
    await page.keyboard.press("Shift+Tab");
    assert.equal(await page.locator("#accountPanel .account-panel-card").evaluate(panel => {
      const focusable = [...panel.querySelectorAll(
        'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),iframe,[tabindex]:not([tabindex="-1"])'
      )].filter(element => element.getClientRects().length && !element.closest("[hidden]"));
      return focusable.at(-1) === document.activeElement;
    }), true, "Shift+Tab from the account-panel close control must wrap to the last focusable element");
    await page.keyboard.press("Escape");
    await page.locator("#accountPanel").waitFor({ state: "hidden" });

    await page.keyboard.press("Control+Shift+,");
    await page.locator("#accountPanel").waitFor({ state: "visible" });
    await page.keyboard.press("Escape");
    await page.locator("#accountPanel").waitFor({ state: "hidden" });

    await page.locator("#openImageStudio").click();
    await page.locator("#imageStudio").waitFor({ state: "visible" });
    await page.waitForFunction(() => document.activeElement?.id === "closeImageStudio");
    await page.keyboard.press("Escape");
    await page.locator("#imageStudio").waitFor({ state: "hidden" });

    await page.locator("#accountMenuButton").click();
    await page.locator('[data-account-action="edit"]').click();
    await page.locator("#profileDialog").waitFor({ state: "visible" });
    await page.keyboard.press("Escape");
    await page.locator("#profileDialog").waitFor({ state: "hidden" });

    assert.equal(await page.locator(".profile-view-hero").count(), 0, "the removed profile view must not be reachable");
    assert.equal(page.__pageErrors.filter(error => /ReferenceError|TypeError|Uncaught/i.test(error)).length, 0,
      "uncaught JavaScript exceptions: " + page.__pageErrors.join("; "));
  } finally {
    if (page) await page.close();
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});

test("account menu opens Settings and Edit profile without restoring the removed profile view; header search never overlaps the brand", async () => {
  const server = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const address = server.address();
  let page;
  try {
    page = await preparePage(browser, address, { width: 1280, height: 800 }, "dark", true);
    await revealHomeFixture(page);

    const headerLayout = await page.evaluate(() => {
      const left = document.querySelector(".topbar-left").getBoundingClientRect();
      const search = document.querySelector("#commandTrigger").getBoundingClientRect();
      const actions = document.querySelector(".top-actions").getBoundingClientRect();
      return { leftRight: left.right, searchLeft: search.left, searchRight: search.right, actionsLeft: actions.left };
    });
    assert.ok(headerLayout.leftRight < headerLayout.searchLeft,
      "the brand and sidebar controls must remain left of the search field");
    assert.ok(headerLayout.searchRight <= headerLayout.actionsLeft,
      "the search field must not overlap the account/theme action area");

    await page.locator("#accountMenuButton").click();
    await page.locator('[data-account-action="account"]').click();
    await page.locator("#accountPanel").waitFor({ state: "visible" });
    assert.equal(await page.locator("#accountPanelTitle").textContent(), "Settings");
    assert.equal(await page.locator(".profile-view-hero, .profile-view-details, .profile-edit-button").count(), 0);
    assert.equal(await page.getByText("Your profile", { exact: true }).count(), 0,
      "the old Your profile card/dialog must not be reachable from the account surface");
    await page.keyboard.press("Escape");
    await page.locator("#accountPanel").waitFor({ state: "hidden" });

    await page.locator("#accountMenuButton").click();
    await page.locator('[data-account-action="edit"]').click();
    await page.locator("#profileDialog").waitFor({ state: "visible" });
    assert.equal(await page.locator("#profileDialogTitle").textContent(), "Edit profile");
    await page.keyboard.press("Escape");
    await page.locator("#profileDialog").waitFor({ state: "hidden" });

    assert.equal(page.__pageErrors.filter(error => /ReferenceError|TypeError|Uncaught/i.test(error)).length, 0,
      "uncaught JavaScript exceptions: " + page.__pageErrors.join("; "));
  } finally {
    if (page) await page.close();
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});

test("saving a display name updates the profile and every existing account surface", async () => {
  const server = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const address = server.address();
  let page;
  try {
    page = await preparePage(browser, address, { width: 1280, height: 850 }, "dark", true);
    await page.locator("#appLoading").waitFor({ state: "hidden" });
    await page.locator("#accountMenuButton").waitFor({ state: "visible" });
    let updatePayload = null;
    await page.route("**/api/auth/profile", async route => {
      updatePayload = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          user: {
            id: "ci-user-1",
            email: "ci@example.test",
            displayName: updatePayload.displayName,
            picture: null
          }
        })
      });
    });
    await page.locator("#accountMenuButton").click();
    await page.locator('[data-account-action="edit"]').click();
    await page.locator("#profileDialog").waitFor({ state: "visible" });
    await page.locator("#profileDisplayName").fill("Ayoub Updated");
    await page.locator("#profileSave").click();
    await page.locator("#profileDialog").waitFor({ state: "hidden" });
    assert.deepEqual(updatePayload, { displayName: "Ayoub Updated", picture: null });
    assert.match(await page.locator("#sidebarProfileName").textContent(), /Ayoub Updated/);
    assert.equal(await page.locator("#accountMenuName").textContent(), "Ayoub Updated");
    assert.equal(await page.locator("#sidebarProfileEmail").textContent(), "ci@example.test");
    await page.locator("#accountMenuButton").click();
    assert.equal(await page.locator("#accountMenuName").textContent(), "Ayoub Updated");
    assert.equal(await page.locator("#accountMenuEmail").textContent(), "ci@example.test");
    assert.equal(await page.locator(".profile-view-hero, .profile-view-details").count(), 0);
    assert.equal(page.__pageErrors.filter(error => /ReferenceError|TypeError|Uncaught/i.test(error)).length, 0,
      "uncaught JavaScript exceptions: " + page.__pageErrors.join("; "));
  } finally {
    if (page) await page.close();
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});

test("profile editor presents a polished responsive layout and validates oversized photos", async () => {
  const server = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const address = server.address();
  let page;
  try {
    page = await preparePage(browser, address, { width: 1280, height: 850 }, "dark", true);
    await revealHomeFixture(page);
    await page.locator("#accountMenuButton").click();
    await page.locator('[data-account-action="edit"]').click();
    await page.locator("#profileDialog").waitFor({ state: "visible" });

    assert.equal(await page.locator("#profileDialogTitle").textContent(), "Edit profile");
    await page.locator("#profileEmailValue").waitFor({ state: "visible" });
    await page.locator("#profilePhotoHeading").waitFor({ state: "visible" });
    const layout = await page.evaluate(() => {
      const panel = document.querySelector(".profile-dialog-panel").getBoundingClientRect();
      const header = document.querySelector(".profile-editor-header").getBoundingClientRect();
      const photo = document.querySelector(".profile-photo-card").getBoundingClientRect();
      const footer = document.querySelector(".profile-dialog-actions").getBoundingClientRect();
      return { panelWidth: panel.width, headerTop: header.top, photoTop: photo.top, footerBottom: footer.bottom };
    });
    assert.ok(layout.panelWidth >= 500 && layout.panelWidth <= 620, "desktop profile editor should use a comfortable dialog width");
    assert.ok(layout.headerTop < layout.photoTop && layout.photoTop < layout.footerBottom, "profile sections should have a clear vertical hierarchy");

    await page.locator("#profilePhotoInput").setInputFiles({
      name: "oversized.png",
      mimeType: "image/png",
      buffer: Buffer.alloc(3 * 1024 * 1024 + 1)
    });
    await page.locator("#profileError").getByText("Choose an image smaller than 3 MB.").waitFor({ state: "visible" });
    await page.locator("#profileEditorClose").click();
    await page.locator("#profileDialog").waitFor({ state: "hidden" });

    await page.setViewportSize({ width: 390, height: 780 });
    await page.evaluate(() => { document.querySelector("#profileDialog").hidden = false; });
    const mobile = await page.locator(".profile-dialog-panel").evaluate(el => {
      const rect = el.getBoundingClientRect();
      return { width: rect.width, right: rect.right, viewport: window.innerWidth };
    });
    assert.ok(mobile.width <= mobile.viewport && mobile.right <= mobile.viewport, "mobile editor must stay within the viewport");
    await page.evaluate(() => { document.querySelector("#profileDialog").hidden = true; });

    assert.equal(page.__pageErrors.filter(error => /ReferenceError|TypeError|Uncaught/i.test(error)).length, 0,
      "uncaught JavaScript exceptions: " + page.__pageErrors.join("; "));
  } finally {
    if (page) await page.close();
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});

test("Image Studio edits a local image and attaches the edited result directly to the composer",async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true}),address=server.address();let page;
 try{page=await preparePage(browser,address,{width:1280,height:850},"dark",true);await page.locator("#appLoading").waitFor({state:"hidden"});await page.locator("#openImageStudio").click();await page.locator("#imageStudioEmptyChoose").click();await page.locator("#filePicker").setInputFiles({name:"sample.png",mimeType:"image/png",buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAD0lEQVR4nGP4z8DA8J8BAAf/Af8Bf4mnAAAAAElFTkSuQmCC","base64")});await page.locator("#imageCanvas").waitFor({state:"visible"});await page.locator("#studioAdjustBtn").click();await page.locator("#rotateImageRight").click();assert.equal(await page.locator("#undoImage").isEnabled(),true);await page.locator("#undoImage").click();await page.evaluate(()=>document.querySelector("#attachEditedImage").click());await page.locator("#pendingAttachment").waitFor({state:"visible"});await page.locator("#imageStudio").waitFor({state:"hidden"});assert.match(await page.locator("#pendingAttachmentName").textContent(),/sample-edited\.jpg/);assert.equal(await page.locator("#imageStudio").isVisible(),false);assert.equal(await page.locator(".send-button").isEnabled(),true);assert.equal(page.__pageErrors.filter(e=>/ReferenceError|TypeError|Uncaught/i.test(e)).length,0,page.__pageErrors.join("; "));}
 finally{if(page)await page.close();await browser.close();await new Promise(r=>server.close(r));}
});
test("research sources expand with page previews and citation links",async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true}),address=server.address();let page;
 try{
  page=await preparePage(browser,address,{width:390,height:844},"dark");await revealHomeFixture(page);
  await page.evaluate(()=>window.addMessage("assistant","The official documentation explains the feature [1].",null,false,null,false,true,[{index:1,title:"Official documentation",url:"https://example.com/docs",snippet:"A readable preview of the official documentation.",publishedDate:"2026-12-01"}]));
  await page.locator(".research-sources").waitFor({state:"visible"});
  assert.equal(await page.locator(".research-source-card").count(),1);
  assert.match(await page.locator(".research-source-preview").textContent(),/readable preview/);
  await page.locator(".message-body a[href*='research-source-1']").click();
  assert.equal(await page.locator(".research-sources").getAttribute("open"),"");
  assert.equal(page.__pageErrors.filter(e=>/ReferenceError|TypeError|Uncaught/i.test(e)).length,0,page.__pageErrors.join("; "));
 }finally{if(page)await page.close();await browser.close();await new Promise(r=>server.close(r));}
});

test("UML answers render previews with zoom controls and SVG and PNG export actions",async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true}),address=server.address();let page;
 try{
  page=await preparePage(browser,address,{width:1280,height:850},"dark",true);
  await page.route("**/api/uml/render",route=>{const format=route.request().postDataJSON()?.format||"png";const svg='<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80" viewBox="0 0 120 80"><rect width="120" height="80" fill="white"/></svg>';const png="iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAD0lEQVR4nGP4z8DA8J8BAAf/Af8Bf4mnAAAAAElFTkSuQmCC";const payload=format==="svg"?{format,imageData:"data:image/svg+xml;base64,"+Buffer.from(svg).toString("base64")}:{format:"png",imageData:"data:image/png;base64,"+png};return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify(payload)});});
  const renderResponsePromise=page.waitForResponse(response=>response.url().includes("/api/uml/render"),{timeout:10000}).catch(error=>({error}));
  const umlReply=["Diagram:","","```plantuml","@startuml","Alice -> Bob: Hello","@enduml","```"].join(String.fromCharCode(10));
  const messageInfo=await page.evaluate(reply=>{const extracted=window.extractPlantUml(reply),message=window.addMessage("assistant",reply,null,false,null,false,true),card=message.querySelector(".uml-preview-card");window.__umlTestMessage=message;if(!message.isConnected)document.body.append(message);const rect=card?.getBoundingClientRect();return {extracted,hasCard:Boolean(card),connected:message.isConnected,display:card?getComputedStyle(card).display:"missing",parentHidden:message.closest("#conversation")?.hidden,width:rect?.width,height:rect?.height};},umlReply);
  assert.ok((messageInfo.extracted||"").includes("@startuml")&&(messageInfo.extracted||"").includes("@enduml"),JSON.stringify(messageInfo));
  assert.equal(messageInfo.hasCard,true,JSON.stringify(messageInfo));
  assert.ok(messageInfo.width>0&&messageInfo.height>0,JSON.stringify(messageInfo));
  const renderResponse=await renderResponsePromise;
  assert.equal(Boolean(renderResponse.error),false,renderResponse.error?.message||"UML render response was not received");
  assert.equal(renderResponse.status(),200);
  const renderPayload=await renderResponse.json();
  assert.equal(renderPayload.format,"png");
  assert.ok(String(renderPayload.imageData||"").startsWith("data:image/png;base64,"));
  await page.waitForFunction(()=>window.__umlTestMessage?.querySelector(".uml-preview-image")?.naturalWidth>0,null,{timeout:5000}).catch(async error=>{const info=await page.evaluate(()=>{const card=window.__umlTestMessage?.querySelector(".uml-preview-card"),image=card?.querySelector("img.uml-preview-image");return {hasImage:Boolean(image),complete:image?.complete,naturalWidth:image?.naturalWidth,src:image?.getAttribute("src")?.slice(0,60),status:card?.querySelector(".uml-preview-status")?.textContent,statusState:card?.querySelector(".uml-preview-status")?.dataset.state};});throw new Error("UML preview image did not load: "+JSON.stringify(info));});
  await page.evaluate(()=>{if(window.__umlTestMessage&&!window.__umlTestMessage.isConnected)document.body.append(window.__umlTestMessage);});
  const previewInfo=await page.evaluate(()=>{const card=window.__umlTestMessage?.querySelector(".uml-preview-card"),image=card?.querySelector("img.uml-preview-image");return {hasImage:Boolean(image),hidden:image?.hidden,src:image?.getAttribute("src")?.slice(0,60),complete:image?.complete,naturalWidth:image?.naturalWidth,status:card?.querySelector(".uml-preview-status")?.textContent,statusState:card?.querySelector(".uml-preview-status")?.dataset.state,previewExists:Boolean(card?.querySelector(".uml-preview-viewport")),actions:card?.querySelectorAll(".uml-preview-actions button").length,enabled:card?.querySelectorAll(".uml-preview-actions button:enabled").length,connected:window.__umlTestMessage?.isConnected};});
  assert.equal(previewInfo.hasImage,true,JSON.stringify(previewInfo));
  assert.equal(previewInfo.hidden,false,JSON.stringify(previewInfo));
  assert.ok((previewInfo.src||"").startsWith("data:image/png;base64,"),JSON.stringify(previewInfo));
  assert.equal(previewInfo.naturalWidth>0,true,JSON.stringify(previewInfo));
  assert.equal(previewInfo.enabled,6,JSON.stringify(previewInfo));
  const controls=await page.evaluate(()=>{const card=window.__umlTestMessage?.querySelector(".uml-preview-card"),buttons=[...(card?.querySelectorAll(".uml-preview-actions button")||[])];return {count:buttons.length,enabled:buttons.filter(button=>!button.disabled).length};});
  assert.deepEqual(controls,{count:6,enabled:6});
  await page.evaluate(()=>window.__umlTestMessage.querySelector("[data-diagram-action='zoom-in']").click());
  assert.equal(await page.evaluate(()=>window.__umlTestMessage.querySelector(".uml-zoom-value").textContent),"115%");
  const pngDownloadPromise=page.waitForEvent("download");
  await page.evaluate(()=>window.__umlTestMessage.querySelector("[data-diagram-action='export-png']").click());
  assert.equal((await pngDownloadPromise).suggestedFilename(),"primesupa-diagram.png");
  const svgResponsePromise=page.waitForResponse(response=>response.url().includes("/api/uml/render")&&response.request().postDataJSON()?.format==="svg");
  const svgDownloadPromise=page.waitForEvent("download");
  await page.evaluate(()=>window.__umlTestMessage.querySelector("[data-diagram-action='export-svg']").click());
  assert.equal((await svgResponsePromise).status(),200);
  assert.equal((await svgDownloadPromise).suggestedFilename(),"primesupa-diagram.svg");
  assert.equal(page.__pageErrors.filter(e=>/ReferenceError|TypeError|Uncaught/i.test(e)).length,0,page.__pageErrors.join("; "));
 }finally{if(page)await page.close();await browser.close();await new Promise(r=>server.close(r));}
});

test("assistant Markdown renders headings, lists, quotes and emphasis as designed elements", async () => {
  const server = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const address = server.address();
  let page;
  try {
    page = await preparePage(browser, address, { width: 390, height: 844 }, "dark");
    await revealHomeFixture(page);
    await page.route("**/api/chat", route => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        reply: [
          "\\### How a PC works",
          "",
          "A computer takes input, processes it, and gives you a result.",
          "",
          "\\*\\*1. Input\\*\\*",
          "• You type on a keyboard.",
          "• You move a mouse.",
          "",
          "## The result",
          "> The CPU follows instructions and processes information.",
          "",
          "Use `RAM` for temporary working memory.",
          "",
          "That is the basic idea."
        ].join("\n")
      })
    }));
    await page.locator("#message").fill("Explain how a PC works");
    await page.locator("#chatForm").evaluate(form => form.requestSubmit());
    await page.locator(".message.assistant .message-heading-3").waitFor({ state: "visible" });
    const rendered = await page.locator(".message.assistant .message-body").evaluate(node => ({
      headings: Array.from(node.querySelectorAll("h1,h2,h3,h4,h5,h6")).map(item => item.textContent),
      listItems: Array.from(node.querySelectorAll("li")).map(item => item.textContent),
      quote: node.querySelector("blockquote")?.textContent,
      inlineCode: node.querySelector("code.message-inline-code")?.textContent,
      bold: node.querySelector("strong")?.textContent,
      rawHeadingMarkers: node.textContent.includes("###") || node.textContent.includes("##"),
      pageOverflow: document.documentElement.scrollWidth > window.innerWidth
    }));
    assert.deepEqual(rendered.headings, ["How a PC works", "The result"]);
    assert.deepEqual(rendered.listItems, ["You type on a keyboard.", "You move a mouse."]);
    assert.match(rendered.quote, /The CPU follows instructions/);
    assert.equal(rendered.inlineCode, "RAM");
    assert.equal(rendered.bold, "1. Input");
    assert.equal(rendered.rawHeadingMarkers, false, "heading syntax must never be shown literally");
    assert.equal(rendered.pageOverflow, false, "formatted answers must fit the mobile viewport");
    assert.equal(page.__pageErrors.filter(error => /ReferenceError|TypeError|Uncaught/i.test(error)).length, 0,
      "uncaught browser errors: " + page.__pageErrors.join("; "));
  } finally {
    if (page) await page.close();
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});


test("conversation tables and long code blocks stay readable inside the message viewport", async () => {
  const server = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const address = server.address();
  let page;
  try {
    page = await preparePage(browser, address, { width: 390, height: 844 }, "dark");
    await revealHomeFixture(page);
    await page.route("**/api/chat", route => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        reply: [
          "| Feature | Description | Owner | Status |",
          "|---|---|---|---|",
          "| Responsive layout | Handles phones, tablets and desktop widths | Frontend | Complete |",
          "| Conversation history | Keeps older messages available without moving the page | Workspace | In progress |",
          "",
          "\`\`\`javascript",
          "const response = await fetch('/api/chat');",
          "const data = await response.json();",
          "console.log(data);",
          "\`\`\`"
        ].join("\n")
      })
    }));
    await page.locator("#message").fill("Show me a table and code sample");
    await page.locator("#chatForm").evaluate(form => form.requestSubmit());
    await page.locator(".message.assistant .message-table").waitFor({ state: "visible" });
    const layout = await page.evaluate(() => {
      const wrap = document.querySelector(".message-table-wrap");
      const pre = document.querySelector(".code-block pre");
      return {
        tableWidth: wrap.clientWidth,
        tableScrollWidth: wrap.scrollWidth,
        preMaxHeight: getComputedStyle(pre).maxHeight,
        bodyScrollWidth: document.querySelector(".messages").scrollWidth,
        viewportWidth: window.innerWidth
      };
    });
    assert.ok(layout.tableScrollWidth > layout.tableWidth, "wide response tables should scroll horizontally inside their own wrapper");
    assert.ok(parseFloat(layout.preMaxHeight) > 0, "large code blocks should have a bounded scroll area");
    assert.ok(layout.bodyScrollWidth <= layout.viewportWidth, "wide response content must not widen the page");
    assert.equal(page.__pageErrors.filter(error => /ReferenceError|TypeError|Uncaught/i.test(error)).length, 0,
      "uncaught browser errors: " + page.__pageErrors.join("; "));
  } finally {
    if (page) await page.close();
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});

test("unsent composer drafts are restored after a reload within the same signed-in tab", async () => {
  const server = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const address = server.address();
  let page;
  try {
    page = await preparePage(browser, address, { width: 1280, height: 800 }, "dark", true);
    await page.locator("#appLoading").waitFor({ state: "hidden" });
    await page.locator("#message").waitFor({ state: "visible" });
    await page.locator("#message").fill("Continue my architecture review from this draft.");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("#appLoading").waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.querySelector("#message")?.value === "Continue my architecture review from this draft.");
    assert.match(await page.locator(".draft-status").textContent(), /Recovered an unsent draft/);
    assert.equal(page.__pageErrors.filter(error => /ReferenceError|TypeError|Uncaught/i.test(error)).length, 0,
      "uncaught browser errors: " + page.__pageErrors.join("; "));
  } finally {
    if (page) await page.close();
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});

test("chat composer accepts dropped and pasted files with a full-window overlay",async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true}),address=server.address();let page;
 const png="iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAD0lEQVR4nGP4z8DA8J8BAAf/Af8Bf4mnAAAAAElFTkSuQmCC";
 const dispatch=async(target,files)=>{
  await page.evaluate(({target,files})=>{
   const transfer=new DataTransfer();
   files.forEach(file=>transfer.items.add(new File([Uint8Array.from(atob(file.base64),c=>c.charCodeAt(0))],file.name,{type:file.type})));
   const node=document.querySelector(target);
   node.dispatchEvent(new DragEvent("dragenter",{bubbles:true,cancelable:true,dataTransfer:transfer}));
   node.dispatchEvent(new DragEvent("dragover",{bubbles:true,cancelable:true,dataTransfer:transfer}));
   node.dispatchEvent(new DragEvent("drop",{bubbles:true,cancelable:true,dataTransfer:transfer}));
  },{target,files});
 };
 try{
  page=await preparePage(browser,address,{width:1440,height:900},"dark",true);
  await revealHomeFixture(page);
  const layoutBefore=await page.evaluate(()=>{
   const rect=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return [r.x,r.y,r.width,r.height];};
   return {sidebar:rect(".sidebar"),workspace:rect(".workspace"),scrollHeight:document.documentElement.scrollHeight,innerHeight:window.innerHeight};
  });
  await page.evaluate(()=>{const dt=new DataTransfer();dt.items.add(new File([new Uint8Array([1])],"preview.png",{type:"image/png"}));window.__dropPreviewTransfer=dt;window.dispatchEvent(new DragEvent("dragenter",{bubbles:true,cancelable:true,dataTransfer:dt}));});
  await page.locator("#dropOverlay.is-visible").waitFor({state:"visible"});
  const layoutDuring=await page.evaluate(()=>{
   const rect=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return [r.x,r.y,r.width,r.height];};
   return {sidebar:rect(".sidebar"),workspace:rect(".workspace"),scrollHeight:document.documentElement.scrollHeight,innerHeight:window.innerHeight};
  });
  assert.deepEqual(layoutDuring.sidebar,layoutBefore.sidebar,"sidebar geometry must not change while the overlay is visible");
  assert.deepEqual(layoutDuring.workspace,layoutBefore.workspace,"workspace geometry must not change while the overlay is visible");
  assert.equal(layoutDuring.scrollHeight,layoutDuring.innerHeight,"the fixed overlay must not create document overflow");
  assert.equal(layoutDuring.scrollHeight,layoutBefore.scrollHeight,"the overlay must not change document scroll height");
  await page.waitForTimeout(380);
  fs.mkdirSync(screenshotDir,{recursive:true});
  await page.screenshot({path:path.join(screenshotDir,"drop-overlay-dark.png"),fullPage:true});
  await page.evaluate(()=>{document.documentElement.dataset.theme="light";});
  await page.waitForTimeout(80);
  await page.screenshot({path:path.join(screenshotDir,"drop-overlay-light.png"),fullPage:true});
  await page.evaluate(()=>window.dispatchEvent(new DragEvent("dragleave",{bubbles:true,cancelable:true,dataTransfer:window.__dropPreviewTransfer,relatedTarget:null})));
  await page.locator("#dropOverlay").waitFor({state:"hidden"});
  const layoutAfter=await page.evaluate(()=>{
   const rect=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return [r.x,r.y,r.width,r.height];};
   return {sidebar:rect(".sidebar"),workspace:rect(".workspace"),scrollHeight:document.documentElement.scrollHeight};
  });
  assert.deepEqual(layoutAfter.sidebar,layoutBefore.sidebar,"sidebar geometry must be restored after drop");
  assert.deepEqual(layoutAfter.workspace,layoutBefore.workspace,"workspace geometry must be restored after drop");
  assert.equal(layoutAfter.scrollHeight,layoutBefore.scrollHeight,"document height must be restored after drop");
  await dispatch(".workspace",[
   {name:"diagram.png",type:"image/png",base64:png},
   {name:"Hello.java",type:"text/x-java-source",base64:btoa("public class Hello { public static void main(String[] args) {} }")},
   {name:"report.pdf",type:"application/pdf",base64:btoa("%PDF-1.4")},
   {name:"virus.exe",type:"application/x-msdownload",base64:btoa("MZ")}
  ]);
  await page.locator(".pending-attachment-chip").nth(2).waitFor({state:"visible"});
  assert.equal(await page.locator(".pending-attachment-chip").count(),3);
  assert.deepEqual((await page.locator(".pending-attachment-chip b").allTextContents()).sort(),["Hello.java","diagram.png","report.pdf"]);
  assert.equal(await page.locator(".pending-attachment-pdf-icon").count(),1);
  assert.match(await page.locator("#attachmentStatus").textContent(),/virus\.exe isn't supported yet/);
  await page.locator("#dropOverlay").waitFor({state:"hidden"});
  await page.evaluate(()=>{
   const transfer=new DataTransfer();
   transfer.items.add(new File([Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAD0lEQVR4nGP4z8DA8J8BAAf/Af8Bf4mnAAAAAElFTkSuQmCC"),c=>c.charCodeAt(0))],"clipboard.png",{type:"image/png"}));
   document.querySelector("#message").dispatchEvent(new ClipboardEvent("paste",{bubbles:true,cancelable:true,clipboardData:transfer}));
  });
  await page.waitForFunction(()=>Array.from(document.querySelectorAll(".pending-attachment-chip b")).some(node=>/^pasted-image-\d+\.png$/.test(node.textContent)));
  await page.waitForFunction(()=>document.querySelector("#dropOverlay").hidden);
  assert.match((await page.locator(".pending-attachment-chip b").allTextContents()).join(" "),/pasted-image-\d+\.png/);
  await page.evaluate(()=>{const dt=new DataTransfer();dt.setData("text/plain","dragged text, not a file");window.dispatchEvent(new DragEvent("dragenter",{bubbles:true,cancelable:true,dataTransfer:dt}));});
  assert.equal(await page.locator("#dropOverlay").isVisible(),false,"plain text must not open the drop overlay");
  await page.evaluate(()=>{const dt=new DataTransfer();dt.items.add(new File([new Uint8Array([1])],"leave.txt",{type:"text/plain"}));window.__leaveTransfer=dt;window.dispatchEvent(new DragEvent("dragenter",{bubbles:true,cancelable:true,dataTransfer:dt}));});
  await page.locator("#dropOverlay.is-visible").waitFor({state:"visible"});
  await page.evaluate(()=>window.dispatchEvent(new DragEvent("dragleave",{bubbles:true,cancelable:true,dataTransfer:window.__leaveTransfer,relatedTarget:null})));
  await page.locator("#dropOverlay").waitFor({state:"hidden"});
  await page.evaluate(()=>showConversation());
  await dispatch(".conversation",[{name:"notes.txt",type:"text/plain",base64:btoa("Conversation drop works.")}]);
  await page.waitForFunction(()=>document.querySelectorAll(".pending-attachment-chip").length>=4);
  await page.evaluate(()=>{const dt=new DataTransfer();dt.items.add(new File([new Uint8Array([1])],"escape.txt",{type:"text/plain"}));window.__escapeTransfer=dt;window.dispatchEvent(new DragEvent("dragenter",{bubbles:true,cancelable:true,dataTransfer:dt}));});
  await page.locator("#dropOverlay.is-visible").waitFor({state:"visible"});
  await page.keyboard.press("Escape");
  await page.locator("#dropOverlay").waitFor({state:"hidden"});
  await page.locator("#openFileEditor").click();
  await page.locator("#chooseLocalFile").click();
  await page.locator("#filePicker").setInputFiles({name:"picker.txt",mimeType:"text/plain",buffer:Buffer.from("Picker attachments use the same pending pipeline.")});
  await page.waitForFunction(()=>document.querySelectorAll(".pending-attachment-chip").length===5);
  const touchSuppressesOverlay=await page.evaluate(()=>{
   const original=window.matchMedia.bind(window);
   window.matchMedia=query=>query==="(pointer: coarse)"?{matches:true}:original(query);
   const dt=new DataTransfer();dt.items.add(new File([new Uint8Array([1])],"touch.txt",{type:"text/plain"}));
   window.dispatchEvent(new DragEvent("dragenter",{bubbles:true,cancelable:true,dataTransfer:dt}));
   return document.querySelector("#dropOverlay").hidden;
  });
  assert.equal(touchSuppressesOverlay,true,"touch devices must not show the drag overlay");
  assert.equal(page.__pageErrors.filter(e=>/ReferenceError|TypeError|Uncaught/i.test(e)).length,0,page.__pageErrors.join("; "));
 }finally{if(page)await page.close();await browser.close();await new Promise(r=>server.close(r));}
});


function installDictationRecorderMocks(page, permissionError = false) {
  return page.evaluate((denied) => {
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: async () => {
        if (denied) throw new DOMException("Permission denied", "NotAllowedError");
        return { getTracks: () => [{ stop() {} }] };
      } }
    });
    window.MediaRecorder = class {
      static isTypeSupported() { return true; }
      constructor(stream, options = {}) { this.stream = stream; this.mimeType = options.mimeType || "audio/webm"; this.state = "inactive"; this.listeners = {}; }
      addEventListener(name, callback) { (this.listeners[name] ||= []).push(callback); }
      emit(name, event = {}) { (this.listeners[name] || []).forEach(callback => callback(event)); }
      start() { this.state = "recording"; }
      stop() {
        this.state = "inactive";
        this.emit("dataavailable", { data: new Blob(["mock voice recording"], { type: this.mimeType }) });
        this.emit("stop");
      }
    };
  }, permissionError);
}

test("inline dictation inserts on finish, sends on Send, and preserves composer geometry",async()=>{
 fs.mkdirSync(screenshotDir,{recursive:true});const server=await startStaticServer(),browser=await chromium.launch({headless:true});let page;
 try{page=await preparePage(browser,server.address(),{width:1440,height:900},"dark",true);await revealHomeFixture(page);await installDictationRecorderMocks(page);await page.evaluate(()=>{document.cookie="primesupa_csrf=ci-csrf-token; path=/";});let transcriptions=0,sends=0;
  await page.route("**/api/transcribe",async route=>{transcriptions++;assert.equal(route.request().headers()["x-csrf-token"],"ci-csrf-token");assert.equal(route.request().headers()["x-transcription-language"],undefined);assert.match(route.request().headers()["content-type"],/^audio\//);await route.fulfill({status:200,contentType:"application/json",body:'{"text":"Bonjour, hello khouya"}'});});
  await page.route("**/api/chat",async route=>{sends++;await route.fulfill({status:200,contentType:"application/json",body:'{"reply":"Sent successfully"}'});});
  const composer=page.locator("#chatForm"),height=await composer.evaluate(n=>n.getBoundingClientRect().height);await page.locator("#dictationButton").click();await page.locator("#dictationInline").waitFor({state:"visible"});assert.equal(await composer.evaluate(n=>n.getBoundingClientRect().height),height);assert.equal(await page.locator("#dictationButton").isVisible(),false);assert.equal(await page.locator(".dictation-bar").count(),0);assert.equal(await page.locator("#message").getAttribute("placeholder"),"Listening…");await page.screenshot({path:path.join(screenshotDir,"dictation-recording-1440x900.png")});
  await page.locator("#dictationConfirm").click();await page.waitForFunction(()=>document.querySelector("#message").value.includes("Bonjour, hello khouya"));assert.equal(sends,0);assert.equal(await page.locator("#message").inputValue(),"Bonjour, hello khouya");
  await page.locator("#message").fill("Please summarize this: ");await page.locator("#dictationButton").click();await page.locator("#dictationInline").waitFor({state:"visible"});await page.screenshot({path:path.join(screenshotDir,"dictation-recording-1440x900.png")});await page.locator(".send-button").click();await page.waitForFunction(()=>document.querySelectorAll(".message.user").length>0);assert.equal(sends,1);assert.equal(transcriptions,2);assert.equal(await page.locator(".message.user").last().locator(".message-body").textContent(),"Please summarize this: Bonjour, hello khouya");assert.equal(await composer.evaluate(n=>n.getBoundingClientRect().height),height);assert.equal(page.__pageErrors.length,0,page.__pageErrors.join("; "));
  const mobile=await preparePage(browser,server.address(),{width:390,height:844},"dark",true);try{await revealHomeFixture(mobile);await installDictationRecorderMocks(mobile);await mobile.locator("#dictationButton").click();await mobile.locator("#dictationInline").waitFor({state:"visible"});await mobile.screenshot({path:path.join(screenshotDir,"dictation-recording-390x844.png")});for(const width of [390,360]){await mobile.setViewportSize({width,height:844});const row=await mobile.locator(".composer-actions").evaluate(n=>{const sels=["#dictationInline","#dictationCancel","#dictationConfirm",".send-button"],rects=sels.map(s=>{const r=n.querySelector(s).getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width};});return {width:n.clientWidth,scrollWidth:n.scrollWidth,rects};});assert.ok(row.scrollWidth<=row.width,`${width}px composer row overflow ${JSON.stringify(row)}`);assert.ok(row.rects.every(r=>Math.abs((r.top+r.bottom)/2-(row.rects[0].top+row.rects[0].bottom)/2)<1));assert.ok(row.rects[0].width>=64);}assert.equal(await mobile.locator("#dictationCancel").evaluate(n=>n.getBoundingClientRect().width),32);}finally{await mobile.close();}
 }finally{if(page)await page.close();await browser.close();await new Promise(r=>server.close(r));}
});
test("inline dictation cancel discards audio and permission denial is explained",async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true});let page;try{page=await preparePage(browser,server.address(),{width:390,height:844},"dark",true);await revealHomeFixture(page);await installDictationRecorderMocks(page,true);await page.locator("#dictationButton").click();await page.locator("#dictationError").waitFor({state:"visible"});assert.match(await page.locator("#dictationError").textContent(),/Allow the microphone for this site/);await installDictationRecorderMocks(page,false);let calls=0;await page.route("**/api/transcribe",async route=>{calls++;await route.fulfill({status:200,contentType:"application/json",body:'{"text":"discard me"}'});});await page.locator("#dictationButton").click();await page.locator("#dictationInline").waitFor({state:"visible"});await page.locator("#dictationCancel").click();await page.locator("#dictationInline").waitFor({state:"hidden"});assert.equal(calls,0);assert.equal(await page.locator("#message").inputValue(),"");assert.equal(page.__pageErrors.length,0,page.__pageErrors.join("; "));}finally{if(page)await page.close();await browser.close();await new Promise(r=>server.close(r));}
});
test("failed inline transcription does not send and retry completes pending send",async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true});let page;try{page=await preparePage(browser,server.address(),{width:1440,height:900},"dark",true);await revealHomeFixture(page);await installDictationRecorderMocks(page);let attempts=0,sends=0;await page.route("**/api/transcribe",async route=>{attempts++;if(attempts===1)await route.fulfill({status:502,contentType:"application/json",body:'{"error":"Temporary transcription failure"}'});else await route.fulfill({status:200,contentType:"application/json",body:'{"text":"Retry transcript"}'});});await page.route("**/api/chat",async route=>{sends++;await route.fulfill({status:200,contentType:"application/json",body:'{"reply":"Sent after retry"}'});});await page.locator("#message").fill("Send this");await page.locator("#dictationButton").click();await page.locator("#dictationInline").waitFor({state:"visible"});await page.locator(".send-button").click();await page.locator("#dictationError").waitFor({state:"visible"});assert.match(await page.locator("#dictationError").textContent(),/Temporary transcription failure/);assert.equal(sends,0);assert.equal(await page.locator("#dictationRetry").isVisible(),true);await page.locator("#dictationRetry").click();await page.waitForFunction(()=>document.querySelectorAll(".message.user").length>0);assert.equal(attempts,2);assert.equal(sends,1);assert.equal(await page.locator(".message.user").last().locator(".message-body").textContent(),"Send this Retry transcript");assert.equal(page.__pageErrors.length,0,page.__pageErrors.join("; "));}finally{if(page)await page.close();await browser.close();await new Promise(r=>server.close(r));}
});
test("Enter sends inline dictation while recording",async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true});let page;
 try{
  page=await preparePage(browser,server.address(),{width:1440,height:900},"dark",true);
  await revealHomeFixture(page);await installDictationRecorderMocks(page);
  await page.evaluate(()=>{document.cookie="primesupa_csrf=ci-csrf-token; path=/";});
  let transcriptions=0,sends=0;
  await page.route("**/api/transcribe",async route=>{transcriptions++;assert.equal(route.request().headers()["x-csrf-token"],"ci-csrf-token");await route.fulfill({status:200,contentType:"application/json",body:'{"text":"Bonjour, hello khouya"}'});});
  await page.route("**/api/chat",async route=>{sends++;await route.fulfill({status:200,contentType:"application/json",body:'{"reply":"Sent successfully"}'});});
  await page.locator("#message").fill("Typed before voice");
  await page.locator("#dictationButton").click();await page.locator("#dictationInline").waitFor({state:"visible"});
  const chatResponse=page.waitForResponse("**/api/chat");
  await page.locator("#message").press("Enter");await chatResponse;
  await page.waitForFunction(()=>document.querySelectorAll(".message.user").length===1);
  assert.equal(transcriptions,1);assert.equal(sends,1);
  assert.equal(await page.locator(".message.user").last().locator(".message-body").textContent(),"Typed before voice Bonjour, hello khouya");
  assert.equal(await page.locator("#message").inputValue(),"");
  assert.equal(page.__pageErrors.length,0,page.__pageErrors.join("; "));
 }finally{if(page)await page.close();await browser.close();await new Promise(r=>server.close(r));}
});

test("dictation removes language settings and retains no stray newline or viewport overflow",async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true});let page;try{page=await preparePage(browser,server.address(),{width:1440,height:900},"dark",true);await revealHomeFixture(page);assert.equal(await page.locator("#dictationSettingsLanguage").count(),0);assert.equal(await page.evaluate(()=>localStorage.getItem("primesupa-dictation-language")),null);const inspect=()=>page.evaluate(()=>{const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),stray=[];while(w.nextNode())if(w.currentNode.nodeValue.includes("\\n"))stray.push(w.currentNode.nodeValue);return {stray,height:document.documentElement.scrollHeight,viewport:window.innerHeight};});let state=await inspect();assert.deepEqual(state.stray,[]);assert.equal(state.height,state.viewport);await installDictationRecorderMocks(page);await page.locator("#dictationButton").click();await page.locator("#dictationInline").waitFor({state:"visible"});state=await inspect();assert.deepEqual(state.stray,[]);assert.equal(state.height,state.viewport);await page.locator("#dictationCancel").click();assert.equal(page.__pageErrors.length,0,page.__pageErrors.join("; "));}finally{if(page)await page.close();await browser.close();await new Promise(r=>server.close(r));}
});


test("mobile home keeps the composer at the safe-area bottom, has no suggestion cards and keeps the assistant chip visible",async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true});let page;
 try{
  page=await preparePage(browser,server.address(),{width:390,height:844},"dark",true);await revealHomeFixture(page);
  const layout=await page.evaluate(()=>{
   const box=s=>document.querySelector(s).getBoundingClientRect(),composer=box("#chatForm"),area=box(".welcome>.composer-area"),welcome=box(".welcome");
   const greeting=box("#greeting"),topbar=box(".topbar");
   return {composerTop:composer.top,composerBottom:composer.bottom,composerLeft:composer.left,composerRight:composer.right,areaBottom:area.bottom,viewport:innerHeight,cards:document.querySelectorAll(".starter-grid,.starter-card").length,placeholder:document.querySelector("#chatForm textarea").getAttribute("placeholder"),context:getComputedStyle(document.querySelector(".composer-context")).display,welcomeTop:welcome.top,welcomeBottom:welcome.bottom,greetingBottom:greeting.bottom,contentCenter:greeting.top,availableCenter:(topbar.bottom+composer.top)/2,scrollHeight:document.documentElement.scrollHeight};
  });
  assert.ok(layout.composerBottom<=layout.viewport-4,"mobile composer must sit above the safe-area edge");
  assert.ok(Math.abs(layout.composerLeft-12)<1&&Math.abs(layout.composerRight-(390-12))<1,"composer must have 12px side margins");
  assert.equal(layout.cards,0,"the suggestion cards must be absent on mobile");assert.equal(layout.placeholder,"Message Primesupa");
  assert.notEqual(layout.context,"none","General assistant chip must remain visible");
  assert.ok(layout.greetingBottom<layout.composerTop,"greeting must sit above the composer");
  assert.equal(layout.scrollHeight,layout.viewport,"mobile home must not overflow vertically");
  await page.screenshot({path:path.join(screenshotDir,"mobile-home-390x844.png")});
  assert.equal(page.__pageErrors.length,0,page.__pageErrors.join("; "));
 }finally{if(page)await page.close();await browser.close();await new Promise(r=>server.close(r));}
});

test("idle composer waveform is hidden and consumes no layout space",async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true});let page;
 try{
  page=await preparePage(browser,server.address(),{width:390,height:844},"dark",true);await revealHomeFixture(page);
  const pill=page.locator("#dictationInline");
  assert.equal(await pill.isVisible(),false);
  const rect=await pill.evaluate(n=>({width:n.getBoundingClientRect().width,height:n.getBoundingClientRect().height,display:getComputedStyle(n).display,hidden:n.hidden}));
  assert.equal(rect.hidden,true);assert.equal(rect.width,0);assert.equal(rect.height,0);assert.equal(rect.display,"none");
 }finally{if(page)await page.close();await browser.close();await new Promise(r=>server.close(r));}
});

test("mobile drawer close control stays in header and drawer reopens at scroll top",async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true});let page;
 try{
  page=await preparePage(browser,server.address(),{width:390,height:844},"dark",true);await revealHomeFixture(page);
  await page.locator("#sidebarToggle").click();await page.locator("#mainSidebar").waitFor({state:"visible"});
  await page.waitForFunction(()=>{const a=document.querySelector("#sidebarClose").getBoundingClientRect(),h=document.querySelector(".sidebar-header").getBoundingClientRect();return a.left>=0&&a.right<=h.right+1;},null,{timeout:1500});
  const inspect=()=>page.evaluate(()=>{
   const drawer=document.querySelector("#mainSidebar"),close=document.querySelector("#sidebarClose"),header=document.querySelector(".sidebar-header"),nav=document.querySelector(".side-link"),newChat=document.querySelector("#newChat");
   const r=n=>n.getBoundingClientRect(),a=r(close),b=r(nav),h=r(header);
   return {scrollTop:drawer.scrollTop,headerTop:h.top,closeRight:a.right,closeLeft:a.left,headerRight:h.right,navTop:b.top,navBottom:b.bottom,closeBottom:a.bottom,navHeight:b.height,navFont:getComputedStyle(nav).fontSize,newChatTop:r(newChat).top};
  });
  let state=await inspect();assert.equal(state.scrollTop,0);assert.ok(state.closeLeft>=0&&state.closeRight<=state.headerRight+1);assert.ok(state.closeBottom<=state.navTop,"drawer X must not intersect nav items");assert.equal(state.navHeight,44);assert.equal(state.navFont,"16px");
  await page.evaluate(()=>{document.querySelector("#mainSidebar").scrollTop=180;});
  await page.locator("#sidebarClose").click();await page.locator("#sidebarToggle").click();
  await page.waitForFunction(()=>document.querySelector(".app-shell").classList.contains("mobile-sidebar-open"));
  await page.waitForTimeout(240);state=await inspect();assert.equal(state.scrollTop,0);assert.ok(state.newChatTop>=state.headerTop);
  await page.screenshot({path:path.join(screenshotDir,"mobile-drawer-390x844.png")});
  assert.equal(page.__pageErrors.length,0,page.__pageErrors.join("; "));
 }finally{if(page)await page.close();await browser.close();await new Promise(r=>server.close(r));}
});

test("failed avatar images fall back to orange initials on desktop and mobile account surfaces",async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true});
 try{
  for(const theme of ["dark","light"])for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
   const page=await preparePage(browser,server.address(),viewport,theme,true);
   try{
    await page.route("**/api/auth/me",route=>route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({authenticated:true,user:{id:"ci-user-1",email:"ayoub@example.test",displayName:"Ayoub",picture:"/broken-avatar.png"}})}));
    await page.route("**/broken-avatar.png",route=>route.fulfill({status:404,contentType:"text/plain",body:"missing"}));
    await page.reload({waitUntil:"domcontentloaded"});await page.locator("#appLoading").waitFor({state:"hidden"});
    if(viewport.width<=680){await page.locator("#sidebarToggle").click();await page.waitForFunction(()=>document.querySelector(".app-shell").classList.contains("mobile-sidebar-open"));}
    await page.locator("#sidebarAvatar .profile-initials").waitFor({state:"visible"});
    await page.locator("#accountMenuButton").click();await page.locator("#accountMenuAvatar .profile-initials").waitFor({state:"visible"});
    const state=await page.evaluate(()=>({sidebar:getComputedStyle(document.querySelector("#sidebarAvatar")).backgroundColor,menu:getComputedStyle(document.querySelector("#accountMenuAvatar")).backgroundColor,sidebarText:document.querySelector("#sidebarAvatar").textContent.trim(),menuText:document.querySelector("#accountMenuAvatar").textContent.trim()}));
    assert.match(state.sidebar,/rgba?\(/);assert.match(state.menu,/rgba?\(/);
    assert.equal(state.sidebarText,"A");assert.equal(state.menuText,"A");
    assert.equal(page.__pageErrors.length,0,page.__pageErrors.join("; "));
   }finally{await page.close();}
  }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});

test("profile photo selection opens keyboard and touch cropper and uploads a 512 square WebP everywhere",async()=>{
 fs.mkdirSync(screenshotDir,{recursive:true});const server=await startStaticServer(),browser=await chromium.launch({headless:true});let page,uploaded=null;
 try{
  page=await preparePage(browser,server.address(),{width:390,height:844},"dark",true);await revealHomeFixture(page);
  await page.locator("#sidebarToggle").click();await page.waitForFunction(()=>document.querySelector(".app-shell").classList.contains("mobile-sidebar-open"));
  await page.locator("#accountMenuButton").click();await page.locator('[data-account-action="edit"]').click();await page.locator("#profileDialog").waitFor({state:"visible"});
  await page.locator("#profilePhotoInput").setInputFiles({name:"portrait.png",mimeType:"image/png",buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAD0lEQVR4nGP4z8DA8J8BAAf/Af8Bf4mnAAAAAElFTkSuQmCC","base64")});
  await page.locator("#profileCropDialog").waitFor({state:"visible"});
  await page.screenshot({path:path.join(screenshotDir,"mobile-profile-crop-390x844.png")});
  await page.locator("#profileCropCanvas").focus();await page.locator("#profileCropCanvas").press("ArrowRight");await page.locator("#profileCropCanvas").press("Shift+Equal");
  assert.ok(Number(await page.locator("#profileCropZoom").inputValue())>1,"keyboard plus should zoom the crop");
  await page.locator("#profileCropReset").click();assert.equal(await page.locator("#profileCropZoom").inputValue(),"1");
  const canvas=page.locator("#profileCropCanvas");
  const beforeTouch=await canvas.evaluate(node=>node.toDataURL());
  const bounds=await canvas.boundingBox();
  const cdp=await page.context().newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:1});
  await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2,id:1}]});
  await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:bounds.x+bounds.width/2+36,y:bounds.y+bounds.height/2+18,id:1}]});
  await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  await page.waitForTimeout(80);
  const afterTouch=await canvas.evaluate(node=>node.toDataURL());
  assert.notEqual(afterTouch,beforeTouch,"touch dragging must reposition the crop preview");
  await cdp.detach();
  await page.locator("#profileCropReset").click();
  await page.locator("#profileCropSave").click();await page.locator("#profileCropDialog").waitFor({state:"hidden"});
  const preview=await page.locator("#profilePhotoPreview").evaluate(async img=>{await img.decode();return {width:img.naturalWidth,height:img.naturalHeight,src:img.src.slice(0,30)}});
  assert.equal(preview.width,512);assert.equal(preview.height,512);assert.match(preview.src,/^data:image\/webp/);
  await page.route("**/api/auth/profile",async route=>{uploaded=route.request().postDataJSON();await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({user:{id:"ci-user-1",email:"ci@example.test",displayName:"CI User",picture:uploaded.picture}})});});
  await page.locator("#profileSave").click();await page.locator("#profileDialog").waitFor({state:"hidden"});
  await openMobileDrawerIfNeeded(page);
  assert.ok(uploaded?.picture?.startsWith("data:image/webp;base64,"));assert.ok(uploaded.picture.length<=220000);
  await page.locator("#sidebarAvatar img").waitFor({state:"visible"});
  const dims=await page.locator("#sidebarAvatar img").evaluate(async img=>{await img.decode();return [img.naturalWidth,img.naturalHeight]});
  await page.locator("#accountMenuButton").click();await page.locator("#accountMenuAvatar img").waitFor({state:"visible"});
  const menuDims=await page.locator("#accountMenuAvatar img").evaluate(async img=>{await img.decode();return [img.naturalWidth,img.naturalHeight]});
  assert.deepEqual(dims,[512,512]);assert.deepEqual(menuDims,[512,512]);assert.equal(page.__pageErrors.length,0,page.__pageErrors.join("; "));
 }finally{if(page)await page.close();await browser.close();await new Promise(r=>server.close(r));}
});

test("service outage banner preserves the composer draft across reload",async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true});let page;
 try{
  page=await preparePage(browser,server.address(),{width:1280,height:850},"dark",true);await page.locator("#appLoading").waitFor({state:"hidden"});
  await page.route("**/api/outage-probe",route=>route.fulfill({status:503,contentType:"application/json",body:JSON.stringify({errorCode:"SERVICE_UNAVAILABLE",error:"Temporarily unavailable",message:"Temporarily unavailable"})}));
  await page.locator("#message").fill("Please keep this unsent draft");
  await page.evaluate(()=>fetch("/api/outage-probe"));
  await page.locator("#serviceStatusBanner").waitFor({state:"visible"});
  assert.match(await page.locator("#serviceStatusMessage").textContent(),/temporarily unavailable/i);
  const stored=await page.evaluate(()=>Object.keys(sessionStorage).map(key=>sessionStorage.getItem(key)).find(value=>value==="Please keep this unsent draft"));
  assert.equal(stored,"Please keep this unsent draft");
  await page.reload({waitUntil:"domcontentloaded"});await page.locator("#appLoading").waitFor({state:"hidden"});
  assert.equal(await page.locator("#message").inputValue(),"Please keep this unsent draft");
  assert.equal(page.__pageErrors.length,0,page.__pageErrors.join("; "));
 }finally{if(page)await page.close();await browser.close();await new Promise(resolve=>server.close(resolve));}
});

test("expired sessions return to sign-in and restore the draft after reauthentication",async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true});let page;
 try{
  page=await preparePage(browser,server.address(),{width:1280,height:850},"dark",true);await page.locator("#appLoading").waitFor({state:"hidden"});
  await page.route("**/api/unrelated-auth-probe",route=>route.fulfill({status:401,contentType:"application/json",body:JSON.stringify({error:"This endpoint rejected the request."})}));
  await page.evaluate(()=>fetch("/api/unrelated-auth-probe"));
  assert.equal(await page.locator("#authScreen").isVisible(),false,"an unrelated 401 without an explicit session-expiry code must not sign the user out");
  await page.route("**/api/session-expire-probe",route=>route.fulfill({status:401,contentType:"application/json",body:JSON.stringify({errorCode:"SESSION_EXPIRED",error:"Your session expired.",message:"Your session expired."})}));
  await page.locator("#message").fill("Draft to recover after my session expires");
  await page.evaluate(()=>fetch("/api/session-expire-probe"));
  await page.locator("#authScreen").waitFor({state:"visible"});
  assert.match(await page.locator("#authError").textContent(),/session expired/i);
  const stored=await page.evaluate(()=>Object.keys(sessionStorage).map(key=>sessionStorage.getItem(key)).find(value=>value==="Draft to recover after my session expires"));
  assert.equal(stored,"Draft to recover after my session expires");
  await page.reload({waitUntil:"domcontentloaded"});await page.locator("#appLoading").waitFor({state:"hidden"});
  assert.equal(await page.locator("#authScreen").isVisible(),false);
  assert.equal(await page.locator("#message").inputValue(),"Draft to recover after my session expires");
  assert.equal(page.__pageErrors.length,0,page.__pageErrors.join("; "));
 }finally{if(page)await page.close();await browser.close();await new Promise(resolve=>server.close(resolve));}
});

test("account deletion clears only that user's local chats and draft",async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true});let page,confirmationHeader=null;
 try{
  page=await preparePage(browser,server.address(),{width:1280,height:850},"dark",true);
  await page.locator("#appLoading").waitFor({state:"hidden"});
  await page.evaluate(()=>{
   localStorage.setItem("primesupa-chat-history-v1:ci-user-1",'[{"title":"private local chat"}]');
   localStorage.setItem("primesupa-chat-history-v1:other-user",'[{"title":"keep other account chat"}]');
   sessionStorage.setItem("primesupa-chat-draft-v1:ci-user-1","private unsent draft");
   sessionStorage.setItem("primesupa-chat-draft-v1:other-user","keep other account draft");
  });
  await page.route("**/api/usage",route=>route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({imagesEnabled:true,imagesUsed:1,imagesLimit:15,pdfsUsed:2,pdfsLimit:30})}));
  await page.route("**/api/auth/account",async route=>{
   confirmationHeader=route.request().headers()["x-account-deletion-confirmation"]||null;
   await route.fulfill({status:200,contentType:"application/json",body:'{"ok":true}'});
  });
  await page.locator("#accountMenuButton").click();
  await page.locator('[data-account-action="settings"]').click();
  await page.locator("#accountPanel").waitFor({state:"visible"});
  await page.locator(".account-panel-delete-input").fill("DELETE");
  await page.getByRole("button",{name:"Delete account permanently"}).click();
  await page.locator("#authScreen").waitFor({state:"visible"});
  assert.equal(confirmationHeader,"DELETE","the server must receive the explicit typed confirmation");
  const storage=await page.evaluate(()=>({
   deletedChat:localStorage.getItem("primesupa-chat-history-v1:ci-user-1"),
   otherChat:localStorage.getItem("primesupa-chat-history-v1:other-user"),
   deletedDraft:sessionStorage.getItem("primesupa-chat-draft-v1:ci-user-1"),
   otherDraft:sessionStorage.getItem("primesupa-chat-draft-v1:other-user")
  }));
  assert.equal(storage.deletedChat,null);
  assert.equal(storage.deletedDraft,null);
  assert.equal(storage.otherChat,'[{"title":"keep other account chat"}]');
  assert.equal(storage.otherDraft,"keep other account draft");
  assert.match(await page.locator("#authError").textContent(),/permanently deleted/i);
  assert.equal(page.__pageErrors.length,0,page.__pageErrors.join("; "));
 }finally{if(page)await page.close();await browser.close();await new Promise(resolve=>server.close(resolve));}
});

test("account settings show daily image and PDF usage and refresh the counters",async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true});let page,usageRequests=0;
 try{
  page=await preparePage(browser,server.address(),{width:1280,height:850},"dark",true);
  await page.locator("#appLoading").waitFor({state:"hidden"});
  await page.route("**/api/usage",async route=>{
   usageRequests++;
   await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({imagesEnabled:true,imagesUsed:4,imagesLimit:15,pdfsUsed:2,pdfsLimit:30})});
  });
  await page.locator("#accountMenuButton").click();
  await page.locator('[data-account-action="settings"]').click();
  await page.locator("#accountPanel").waitFor({state:"visible"});
  const usage=page.locator("#accountPanel .account-panel-description").filter({hasText:"Images:"});
  await usage.waitFor({state:"visible"});
  assert.match(await usage.textContent(),/Images: 4 of 15 today\. PDFs: 2 of 30 today\./);
  const refreshResponse=page.waitForResponse(item=>item.url().endsWith("/api/usage")&&item.request().method()==="GET");
  await page.locator("#accountPanel").getByRole("button",{name:"Refresh usage"}).click();
  const response=await refreshResponse;
  assert.equal(response.status(),200);
  assert.equal(usageRequests,2,"opening settings and refreshing must each retrieve current usage");
  assert.match(await usage.textContent(),/Images: 4 of 15 today\. PDFs: 2 of 30 today\./);
  assert.equal(page.__pageErrors.length,0,page.__pageErrors.join("; "));
 }finally{if(page)await page.close();await browser.close();await new Promise(resolve=>server.close(resolve));}
});

test("assistant mode picker opens, switches, resets on new chat, and renders desktop and mobile screenshots", async () => {
  fs.mkdirSync(screenshotDir, { recursive: true });
  const server = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const pages = [];
  try {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const page = await preparePage(browser, server.address(), viewport, "dark", true);
      pages.push(page);
      await revealHomeFixture(page);
      const trigger = page.locator("#modePickerTrigger");
      await trigger.waitFor({ state: "visible" });
      assert.equal(await trigger.isVisible(), true, "assistant mode must remain available beside the right-side composer controls");
      const placement = await page.evaluate(() => {
        const mode = document.querySelector("#modePickerTrigger").getBoundingClientRect();
        const attach = document.querySelector("#openFileEditor").getBoundingClientRect();
        const actions = document.querySelector(".composer-actions").getBoundingClientRect();
        return { modeRight: mode.right, attachRight: attach.right, actionsLeft: actions.left, actionsRight: actions.right, viewportWidth: innerWidth };
      });
      assert.ok(placement.modeRight <= placement.actionsRight + 1, "mode selector must stay inside the right composer action group");
      assert.ok(placement.modeRight > placement.attachRight, "mode selector must be placed after the attachment control");
      await trigger.click();
      const picker = page.locator("#modePicker");
      await picker.waitFor({ state: "visible" });
      await page.screenshot({ path: path.join(screenshotDir, "mode-picker-" + viewport.width + "x" + viewport.height + ".png") });
      await page.keyboard.press("Escape");
      assert.equal(await picker.isVisible(), false);
      await trigger.click();
      await picker.locator("[data-mode=american]").click();
      assert.equal(await page.locator("#activeModeLabel").textContent(), "American Era");
      assert.equal(await trigger.evaluate(node => node.classList.contains("is-american")), true);
      await page.locator("#newChat").evaluate(node => node.click());
      assert.equal(await page.locator("#activeModeLabel").textContent(), "General assistant");
      assert.equal(page.__pageErrors.length, 0, page.__pageErrors.join("; "));
    }
  } finally {
    await Promise.all(pages.map(page => page.close()));
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});

test("assistant mode persists with its conversation after reload", async () => {
  const server = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  let page;
  let stored = null;
  try {
    page = await preparePage(browser, server.address(), { width: 1440, height: 900 }, "dark", true);
    await revealHomeFixture(page);
    await page.route("**/api/chats**", async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.method() === "POST") {
        const payload = request.postDataJSON();
        stored = { id: "mode-chat-1", title: payload.title, mode: payload.mode || "general", history: [] };
        return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ id: stored.id }) });
      }
      if (request.method() === "PUT") {
        const payload = request.postDataJSON();
        stored = { ...stored, ...payload };
        return route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' });
      }
      if (url.pathname.endsWith("/mode-chat-1")) {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(stored) });
      }
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ chats: stored ? [{ id: stored.id, title: stored.title, mode: stored.mode, updatedAt: Date.now() }] : [] }) });
    });
    await page.route("**/api/chat", route => route.fulfill({ status: 200, contentType: "application/json", body: '{"reply":"Saved reply"}' }));
    await page.locator("#message").fill("Remember this mode");
    const response = page.waitForResponse(response => response.url().endsWith("/api/chat"));
    await page.locator(".send-button").click();
    await response;
    await page.waitForFunction(() => document.querySelectorAll(".message.assistant").length > 0);
    await page.waitForFunction(() => localStorage.getItem("primesupa-chat-history-v1:ci-user-1")?.includes('"mode":"general"'));
    await page.locator("#modePickerTrigger").click();
    await page.locator("#modePicker [data-mode=american]").click();
    await page.waitForFunction(() => localStorage.getItem("primesupa-chat-history-v1:ci-user-1")?.includes('"mode":"american"'));
    await page.waitForFunction(() => document.querySelector(".history-item") !== null);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("#appLoading").waitFor({ state: "hidden" });
    await page.locator(".history-item").first().click();
    await page.waitForFunction(() => document.querySelector("#activeModeLabel")?.textContent === "American Era");
    assert.equal(stored.mode, "american");
    assert.equal(page.__pageErrors.length, 0, page.__pageErrors.join("; "));
  } finally {
    if (page) await page.close();
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});


test("generated image skeleton, rendering, lightbox and responsive dark/light screenshots", async () => {
  fs.mkdirSync(screenshotDir, { recursive: true });
  const server = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const pages = [];
  const imageId = "12345678-1234-4234-8234-123456789012";
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/nZ8AAAAASUVORK5CYII=", "base64");
  try {
    for (const theme of ["dark", "light"]) {
      for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
        const page = await preparePage(browser, server.address(), viewport, theme, true, 3);
        pages.push(page);
        await revealHomeFixture(page);
        let stored = null;
        await page.route("**/api/chats**", async route => {
          const request = route.request();
          const url = new URL(request.url());
          if (request.method() === "POST") {
            stored = { id: "image-chat-12345678-1234-1234-1234-123456789012", title: "Generate an image", mode: "general", history: [] };
            return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ id: stored.id }) });
          }
          if (request.method() === "PUT") {
            stored = { ...stored, ...request.postDataJSON() };
            return route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' });
          }
          if (url.pathname.endsWith("/" + stored?.id)) {
            return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(stored) });
          }
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ chats: stored ? [{ id: stored.id, title: stored.title, mode: stored.mode, updatedAt: Date.now() }] : [] }) });
        });
        let imageLoads = 0;
        await page.route("**/api/images/" + imageId + "**", async route => {
          imageLoads++;
          if (imageLoads === 1) {
            await new Promise(resolve => setTimeout(resolve, 350));
            return route.fulfill({ status: 404, contentType: "text/plain", body: "Not found" });
          }
          return route.fulfill({ status: 200, contentType: "image/png", headers: { "Cache-Control": "private" }, body: png });
        });
        await page.route("**/api/chat", async route => {
          const payload = route.request().postDataJSON();
          assert.equal(payload.chatId, undefined, "the server creates and owns the chat when the first request has no chatId");
          await new Promise(resolve => setTimeout(resolve, 350));
          await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
            reply: "Here is your generated image.", chatId: "11111111-1111-4111-8111-111111111111",
            imageToolCalled: true, imageIds: [imageId]
          }) });
        });
        await page.locator("#message").fill("Generate an image of a red fox");
        const response = page.waitForResponse(response => response.url().endsWith("/api/chat"));
        await page.locator(".send-button").click();
        await response;
        await page.locator(".generated-image-skeleton").waitFor({ state: "visible" });
        assert.match(await page.locator(".generated-image-skeleton").textContent(), /Creating your image/);
        const generated = page.locator(".generated-image-card img");
        const imageLoadError = page.locator(".generated-image-load-error");
        await imageLoadError.waitFor({ state: "visible" });
        assert.match(await imageLoadError.textContent(), /Image could not be loaded/i);
        await imageLoadError.getByRole("button", { name: "Retry" }).click();
        await generated.waitFor({ state: "visible" });
        await generated.evaluate(img => img.decode());
        assert.equal(await generated.getAttribute("loading"), "lazy");
        assert.match(await generated.getAttribute("alt"), /red fox/i);
        const tapTargets = await page.locator(".generated-image-actions button").evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().height));
        if (viewport.width <= 680) {
          assert.ok(tapTargets.every(height => height >= 44), "mobile image actions need 44px tap targets");
          const overlayTargets = await page.locator(".generated-image-overlay button").evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().height));
          assert.ok(overlayTargets.every(height => height >= 44), "mobile image overlay controls need 44px tap targets");
        }
        await page.screenshot({ path: path.join(screenshotDir, "generated-image-" + theme + "-" + viewport.width + "x" + viewport.height + ".png") });
        await generated.focus();
        await generated.press("Enter");
        await page.locator("#generatedImageLightbox").waitFor({ state: "visible" });
        assert.equal(await page.locator("#generatedImageLightboxImage").getAttribute("alt"), await generated.getAttribute("alt"));
        await page.keyboard.press("Escape");
        await page.locator("#generatedImageLightbox").waitFor({ state: "hidden" });
        await generated.click();
        await page.locator("#generatedImageLightbox").waitFor({ state: "visible" });
        await page.locator("[data-image-lightbox-close]").click();
        await page.locator("#generatedImageLightbox").waitFor({ state: "hidden" });
        assert.equal(page.__pageErrors.length, 0, page.__pageErrors.join("; "));
      }
    }
  } finally {
    await Promise.all(pages.map(page => page.close()));
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});

test("image generation errors are visible and retry succeeds without a stuck loader", async () => {
  const server = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  let page;
  let attempts = 0;
  try {
    page = await preparePage(browser, server.address(), { width: 1440, height: 900 }, "dark", true);
    await revealHomeFixture(page);
    await page.route("**/api/chats**", async route => {
      if (route.request().method() === "POST") return route.fulfill({ status: 201, contentType: "application/json", body: '{"id":"retry-chat-12345678-1234-1234-1234-123456789012"}' });
      if (route.request().method() === "PUT") return route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' });
      return route.fulfill({ status: 200, contentType: "application/json", body: '{"chats":[]}' });
    });
    await page.route("**/api/chat", async route => {
      attempts++;
      if (attempts === 1) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ reply: "I cannot generate images.", imageToolCalled: true, imageError: "Image creation is at its daily capacity. It resets at 00:00 UTC." }) });
      return route.fulfill({ status: 200, contentType: "application/json", body: '{"reply":"Your image is ready."}' });
    });
    await page.locator("#message").fill("Generate an image of a fox");
    await page.locator(".send-button").click();
    await page.locator(".message-retry").waitFor({ state: "visible" });
    assert.match(await page.locator(".message.assistant").last().textContent(), /daily capacity/);
    assert.doesNotMatch(await page.locator(".message.assistant").last().textContent(), /cannot generate images/i);
    assert.equal(await page.locator(".generated-image-skeleton").count(), 0, "failed generation must remove the loader");
    await page.locator(".message-retry").click();
    await page.waitForFunction(() => Array.from(document.querySelectorAll(".message.assistant")).some(node => node.textContent.includes("Your image is ready.")));
    assert.equal(attempts, 2);
    assert.equal(await page.locator(".generated-image-skeleton").count(), 0);
    assert.equal(page.__pageErrors.length, 0, page.__pageErrors.join("; "));
  } finally {
    if (page) await page.close();
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});


test("assistant action toolbar, feedback, menus, regeneration and generated image actions stay responsive", async () => {
  fs.mkdirSync(screenshotDir, { recursive: true });
  const server = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const pages = [];
  const imageId = "33333333-3333-4333-8333-333333333333";
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/nZ8AAAAASUVORK5CYII=", "base64");
  try {
    for (const theme of ["dark", "light"]) {
      for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
        const page = await preparePage(browser, server.address(), viewport, theme, true);
        pages.push(page);
        await revealHomeFixture(page);
        await page.evaluate(() => {
          window.__copiedText = "";
          window.__copiedImage = null;
          Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
            writeText: async value => { window.__copiedText = value; },
            write: async value => { window.__copiedImage = value; }
          }});
          Object.defineProperty(window, "ClipboardItem", { configurable: true, value: class { constructor(value) { this.value = value; } } });
          Object.defineProperty(window, "createImageBitmap", { configurable: true, value: async () => ({
            width: 1, height: 1, close() {}
          }) });
          HTMLCanvasElement.prototype.getContext = () => ({ drawImage() {} });
          HTMLCanvasElement.prototype.toBlob = function(callback) {
            callback(new Blob([png], { type: "image/png" }));
          };
        });
        let stored = null;
        let chatCalls = 0;
        let feedbackCalls = [];
        let imageFetches = 0;
        await page.route("**/api/chats**", async route => {
          const request = route.request();
          const url = new URL(request.url());
          if (request.method() === "POST") {
            const payload = request.postDataJSON();
            if (payload.branchFrom) {
              const through = stored.history.findIndex(item => item.messageId === payload.throughMessageId);
              stored = { id: "branched-chat-44444444-4444-4444-8444-444444444444",
                title: payload.title, mode: payload.mode || "general",
                history: stored.history.slice(0, through + 1).map(item => ({ ...item, messageId: crypto.randomUUID() })) };
            } else {
              stored = { id: "toolbar-chat-33333333-3333-4333-8333-333333333333",
                title: payload.title, mode: payload.mode || "general", history: [] };
            }
            return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ id: stored.id }) });
          }
          if (request.method() === "PUT") {
            const payload = request.postDataJSON();
            const oldById = new Map((stored?.history || []).map(item => [item.messageId, item]));
            stored = { ...stored, ...payload, history: payload.history.map(item => {
              const old = oldById.get(item.messageId);
              return old?.feedback ? { ...item, feedback: old.feedback, feedbackReason: old.feedbackReason, feedbackText: old.feedbackText } : item;
            }) };
            return route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' });
          }
          if (stored && url.pathname.endsWith("/" + stored.id)) {
            return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(stored) });
          }
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
            chats: stored ? [{ id: stored.id, title: stored.title, mode: stored.mode, updatedAt: Date.now() }] : []
          }) });
        });
        await page.route("**/api/message-feedback/**", async route => {
          const payload = route.request().postDataJSON();
          feedbackCalls.push(payload);
          const messageId = new URL(route.request().url()).pathname.split("/").pop();
          const item = stored?.history.find(entry => entry.messageId === messageId);
          if (item) Object.assign(item, { feedback: payload.feedback, feedbackReason: payload.reason || null, feedbackText: payload.text || null });
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, feedback: payload.feedback || "" }) });
        });
        await page.route("**/api/images/" + imageId + "**", async route => {
          imageFetches++;
          return route.fulfill({ status: 200, contentType: "image/png", headers: { "Cache-Control": "private" }, body: png });
        });
        await page.route("**/api/chat", async route => {
          chatCalls++;
          await new Promise(resolve => setTimeout(resolve, 220));
          const result = chatCalls === 1
            ? { reply: "Here is the generated image.\n\n**A fox in the forest.**", imageIds: [imageId] }
            : { reply: chatCalls === 2 ? "Second completed answer." : "Regenerated answer." };
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(result) });
        });

        await page.locator("#message").fill("Generate an image of a fox");
        const response = page.waitForResponse(item => item.url().endsWith("/api/chat"));
        await page.locator(".send-button").click();
        await page.locator(".message.pending").waitFor({ state: "visible" });
        assert.equal(await page.locator(".message-toolbar").count(), 0, "toolbar must stay hidden while the assistant is loading");
        await response;
        const firstAssistant = page.locator(".message.assistant").last();
        const toolbar = firstAssistant.locator(".message-toolbar");
        await toolbar.waitFor({ state: "visible" });
        const legacyRetry = '<path d="M20 7v5h-5"/><path d="M20 12a8 8 0 1 0 2 5"/>';
        const centeredRetry = '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>';
        const retrySvg = toolbar.locator('[data-action="retry"] svg');
        await retrySvg.evaluate((svg, pathMarkup) => { svg.innerHTML = pathMarkup; }, legacyRetry);
        await toolbar.screenshot({ path: path.join(screenshotDir, "toolbar-before-" + theme + "-" + viewport.width + "x" + viewport.height + "-3x.png") });
        await retrySvg.evaluate((svg, pathMarkup) => { svg.innerHTML = pathMarkup; }, centeredRetry);
        const iconMetrics = await toolbar.evaluate(node => Array.from(node.querySelectorAll(".message-action-button")).map(button => {
          const svg = button.querySelector("svg");
          const bounds = svg.getBBox();
          const svgRect = svg.getBoundingClientRect();
          const buttonRect = button.getBoundingClientRect();
          const centerX = svgRect.left + (bounds.x + bounds.width / 2) / 24 * svgRect.width;
          const centerY = svgRect.top + (bounds.y + bounds.height / 2) / 24 * svgRect.height;
          return { action: button.dataset.action, dx: centerX - (buttonRect.left + buttonRect.width / 2),
            dy: centerY - (buttonRect.top + buttonRect.height / 2), height: bounds.height,
            rowCenter: buttonRect.top + buttonRect.height / 2 };
        }));
        for (const metric of iconMetrics) {
          assert.ok(Math.abs(metric.dx) < 0.5, metric.action + " artwork is horizontally off-centre by " + metric.dx.toFixed(2) + "px");
          assert.ok(Math.abs(metric.dy) < 0.5, metric.action + " artwork is vertically off-centre by " + metric.dy.toFixed(2) + "px");
        }
        const rowCenters = iconMetrics.map(metric => metric.rowCenter);
        assert.ok(Math.max(...rowCenters) - Math.min(...rowCenters) <= 1, "toolbar button vertical centres must share one baseline");
        assert.ok(iconMetrics.some(metric => metric.action === "retry"), "regenerate icon must be measured");
        await toolbar.screenshot({ path: path.join(screenshotDir, "toolbar-after-" + theme + "-" + viewport.width + "x" + viewport.height + "-3x.png") });
        assert.ok(await firstAssistant.locator(".message-action-button").count() >= 6,
          "copy, like, dislike, regenerate, share and more should be available");
        await toolbar.getByRole("button", { name: "Copy" }).click();
        await page.waitForFunction(() => window.__copiedText.includes("Here is the generated image"));
        assert.match(await page.locator("body > .message-action-toast").textContent(), /Copied/);
        assert.equal(await toolbar.getByRole("button", { name: "Copy" }).evaluate(node => node.classList.contains("is-copied")), true,
          "copy icon should show the temporary check state");

        const generated = firstAssistant.locator(".generated-image-card img");
        await generated.waitFor({ state: "visible" });
        await generated.evaluate(img => img.decode());
        const imageOverlay = firstAssistant.locator(".generated-image-overlay");
        await imageOverlay.getByRole("button", { name: "Copy image" }).click();
        await page.waitForFunction(() => window.__copiedImage !== null);
        const downloadEvent = page.waitForEvent("download");
        await imageOverlay.getByRole("button", { name: "Download image" }).click();
        const downloaded = await downloadEvent;
        assert.match(downloaded.suggestedFilename(), /primesupa-image-1/);
        await firstAssistant.locator(".generated-image-actions").getByRole("button", { name: "Copy prompt" }).click();

        const goodFeedbackResponse = page.waitForResponse(item => item.url().includes("/api/message-feedback/"));
        await toolbar.getByRole("button", { name: "Good response" }).click();
        const goodFeedbackResult = await goodFeedbackResponse;
        assert.equal(goodFeedbackResult.status(), 200, "the feedback action must persist successfully");
        assert.equal(await toolbar.getByRole("button", { name: "Good response" }).getAttribute("aria-pressed"), "true");
        await toolbar.getByRole("button", { name: "Bad response" }).click();
        const feedbackPopover = page.locator(".message-feedback-popover");
        await feedbackPopover.waitFor({ state: "visible" });
        const feedbackBounds = await feedbackPopover.evaluate(node => { const rect = node.getBoundingClientRect(); return [rect.left, rect.right, rect.top, rect.bottom]; });
        assert.ok(feedbackBounds[0] >= 0 && feedbackBounds[1] <= viewport.width && feedbackBounds[2] >= 0 && feedbackBounds[3] <= viewport.height,
          "the dislike popover must stay fully inside the viewport");
        await page.screenshot({ path: path.join(screenshotDir, "message-feedback-" + theme + "-" + viewport.width + "x" + viewport.height + ".png") });
        await feedbackPopover.getByRole("button", { name: "Too long" }).click();
        await feedbackPopover.locator("textarea").fill("Please make this more concise.");
        const submittedFeedback = page.waitForResponse(item => item.url().includes("/api/message-feedback/"));
        await feedbackPopover.getByRole("button", { name: "Submit" }).click();
        await submittedFeedback;
        assert.equal(await toolbar.getByRole("button", { name: "Good response" }).getAttribute("aria-pressed"), "false");
        assert.equal(await toolbar.getByRole("button", { name: "Bad response" }).getAttribute("aria-pressed"), "true");
        assert.deepEqual(feedbackCalls.at(-1), { feedback: "down", reason: "Too long", text: "Please make this more concise." });

        await toolbar.getByRole("button", { name: "More" }).click();
        const menu = page.getByRole("menu", { name: "More message actions" });
        await menu.waitFor({ state: "visible" });
        await page.screenshot({ path: path.join(screenshotDir, "message-more-" + theme + "-" + viewport.width + "x" + viewport.height + ".png") });
        const menuBounds = await menu.evaluate(node => { const rect = node.getBoundingClientRect(); return [rect.left, rect.right, rect.top, rect.bottom]; });
        assert.ok(menuBounds[0] >= 0 && menuBounds[1] <= viewport.width && menuBounds[2] >= 0 && menuBounds[3] <= viewport.height,
          "the message menu must stay fully inside the viewport");
        await page.keyboard.press("ArrowDown");
        assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("role")), "menuitem");
        await page.keyboard.press("Escape");
        await menu.waitFor({ state: "detached" });
        assert.equal(await toolbar.getByRole("button", { name: "More" }).getAttribute("aria-expanded"), "false");

        const layout = await page.evaluate(() => {
          const menuRect = document.querySelector(".message-more-menu")?.getBoundingClientRect();
          const popover = document.querySelector(".message-feedback-popover")?.getBoundingClientRect();
          return { width: document.documentElement.scrollWidth, viewport: innerWidth,
            menu: menuRect ? [menuRect.left, menuRect.right, menuRect.top, menuRect.bottom] : null,
            popover: popover ? [popover.left, popover.right, popover.top, popover.bottom] : null };
        });
        assert.ok(layout.width <= viewport.width, "the page must not overflow horizontally");
        const mobileHeights = await toolbar.locator("button").evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().height));
        if (viewport.width <= 680) assert.ok(mobileHeights.every(height => height >= 44), "mobile toolbar controls need 44px tap targets");

        await page.reload({ waitUntil: "domcontentloaded" });
        await page.locator("#appLoading").waitFor({ state: "hidden" });
        await revealHomeFixture(page);
        if (viewport.width <= 680) {
          await page.locator("#sidebarToggle").click();
          await page.waitForFunction(() => document.querySelector(".app-shell").classList.contains("mobile-sidebar-open"));
        }
        await page.locator(".history-item").first().click();
        const restored = page.locator(".message.assistant").first().locator(".message-toolbar");
        await restored.waitFor({ state: "visible" });
        assert.equal(await restored.getByRole("button", { name: "Bad response" }).getAttribute("aria-pressed"), "true",
          "message feedback must survive loading the saved conversation");
        assert.equal(stored.history.filter(item => item.role === "assistant").length, 1);

        await page.locator("#message").fill("Explain the image");
        const secondResponse = page.waitForResponse(item => item.url().endsWith("/api/chat"));
        await page.locator(".send-button").click();
        await secondResponse;
        await page.waitForFunction(() => Array.from(document.querySelectorAll(".message.assistant")).some(node => node.textContent.includes("Second completed answer.")));
        const assistants = page.locator(".message.assistant");
        assert.equal(await assistants.nth(0).locator('[data-action="retry"]').isHidden(), true,
          "regenerate must be available only on the latest assistant reply");
        const latestToolbar = assistants.last().locator(".message-toolbar");
        await latestToolbar.getByRole("button", { name: "Regenerate" }).click();
        await page.waitForFunction(() => Array.from(document.querySelectorAll(".message.assistant")).some(node => node.textContent.includes("Regenerated answer.")));
        await new Promise((resolve, reject) => { const deadline=Date.now()+5000; const poll=()=>{ if(stored.history.at(-1)?.content==="Regenerated answer.") resolve(); else if(Date.now()>deadline) reject(new Error("Regenerated answer was not persisted")); else setTimeout(poll,50); }; poll(); });
        assert.equal(chatCalls, 3);
        assert.equal(stored.history.length, 4, "regeneration must replace the last user/assistant pair without duplicate stored messages");
        assert.equal(stored.history.at(-1).content, "Regenerated answer.");
        const previousBranchMessageId = await page.locator(".message.assistant").first().getAttribute("data-message-id");
        await latestToolbar.getByRole("button", { name: "More" }).click();
        await page.getByRole("menuitem", { name: "Branch in new chat" }).click();
        await page.waitForFunction(previous => document.querySelector(".message.assistant")?.dataset.messageId !== previous,
          previousBranchMessageId);
        assert.equal(stored.id, "branched-chat-44444444-4444-4444-8444-444444444444");
        assert.equal(stored.history.length, 4, "branch should copy the conversation through the selected assistant reply");
        assert.equal(page.__pageErrors.length, 0, page.__pageErrors.join("; "));
      }
    }
  } finally {
    await Promise.all(pages.map(page => page.close()));
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});




test("generated PDF cards preview, download, retry and fit mobile and desktop",async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true}),address=server.address();let page,attempt=0;
 const pdfId="12345678-1234-1234-1234-123456789012";
 try{
  page=await preparePage(browser,address,{width:390,height:844},"dark",true);
  await revealHomeFixture(page);
  await page.route("**/api/files/**",route=>route.fulfill({
   status:200,contentType:"application/pdf",
   headers:{"Content-Disposition":route.request().url().includes("preview=1")?"inline; filename=\"demo.pdf\"":"attachment; filename=\"demo.pdf\"","X-Content-Type-Options":"nosniff"},
   body:Buffer.from("%PDF-1.4\n% test PDF bytes\n%%EOF")
  }));
  await page.route("**/api/chat-export-pdf",route=>{
   attempt++;
   if(attempt===1)return route.fulfill({status:429,contentType:"application/json",body:JSON.stringify({error:"PDF limit reached. Please retry later."})});
   return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({id:pdfId,title:"Conversation export",fileName:"Conversation export.pdf",pages:2,size:4096})});
  });
  await page.evaluate(()=>{activeUser={id:"test-user"};activeChatId="87654321-4321-4321-4321-210987654321";});
  await page.evaluate(()=>exportChatAsPdf());
  await page.locator(".message-retry").waitFor({state:"visible"});
  assert.match(await page.locator(".message-retry").textContent(),/Retry PDF export/);
  await page.locator(".message-retry").click();
  await page.locator(".message-pdf-card").last().waitFor({state:"visible"});
  assert.match(await page.locator(".message-pdf-card").last().textContent(),/Conversation export/);
  const actionHeights=await page.locator(".message-pdf-card").last().locator(".message-pdf-actions button").evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().height));
  assert.equal(actionHeights.length,2);assert.ok(Math.abs(actionHeights[0]-actionHeights[1])<=1,JSON.stringify(actionHeights));
  assert.ok(actionHeights.every(height=>height>=44),"mobile PDF actions must be 44px tap targets");
  assert.ok(await page.locator(".message-toolbar").count()>=1,"the assistant action toolbar must remain under PDF replies");
  await page.evaluate(()=>{const native=window.matchMedia.bind(window);window.matchMedia=query=>query==="(pointer: coarse)"?{matches:true,media:query,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){},dispatchEvent(){return false;}}:native(query);});
  await page.locator(".message-pdf-card").last().getByRole("button",{name:"Preview"}).click();
  await page.locator("#pdfPreviewModal").waitFor({state:"visible"});
  assert.equal(await page.locator("#pdfPreviewFrame").isHidden(),true,"touch devices should show the download fallback instead of an empty PDF frame");
  assert.equal(await page.locator("#pdfPreviewFallback").isVisible(),true);
  const mobileFooter=await page.locator("#pdfPreviewFallback").boundingBox();assert.ok(mobileFooter.y+mobileFooter.height<=844,JSON.stringify(mobileFooter));
  await page.screenshot({path:path.join(screenshotDir,"pdf-preview-mobile-dark.png"),fullPage:true});
  await page.evaluate(()=>{document.documentElement.dataset.theme="light";});
  await page.screenshot({path:path.join(screenshotDir,"pdf-preview-mobile-light.png"),fullPage:true});
  await page.locator("[data-pdf-preview-close]").last().click();
  await page.locator("#pdfPreviewModal").waitFor({state:"hidden"});
  const downloadPromise=page.waitForEvent("download");
  await page.locator(".message-pdf-card").last().getByRole("button",{name:"Download"}).click();
  const download=await downloadPromise;
  assert.equal(download.suggestedFilename(),"Conversation export.pdf");
  const mobile=await page.evaluate(()=>({width:document.documentElement.scrollWidth,inner:window.innerWidth}));
  assert.ok(mobile.width<=mobile.inner+1,JSON.stringify(mobile));
  fs.mkdirSync(screenshotDir,{recursive:true});
  await page.screenshot({path:path.join(screenshotDir,"pdf-card-mobile-dark.png"),fullPage:true});
  await page.evaluate(()=>{document.documentElement.dataset.theme="light";});
  await page.screenshot({path:path.join(screenshotDir,"pdf-card-mobile-light.png"),fullPage:true});
  await page.evaluate(()=>addMessage("assistant","One page sample.",null,false,null,false,true,null,[],"",{messageId:crypto.randomUUID(),pdf:{id:"22345678-1234-1234-1234-123456789012",title:"One page sample",fileName:"One page sample.pdf",pages:1,size:1024}}));
  assert.match(await page.locator(".message-pdf-card").last().textContent(),/1 page(?: ·|$)/);
  await page.evaluate(()=>{document.documentElement.lang="fr";addMessage("assistant","French page count.",null,false,null,false,true,null,[],"",{messageId:crypto.randomUUID(),pdf:{id:"32345678-1234-1234-1234-123456789012",title:"French sample",fileName:"French sample.pdf",pages:2,size:1024}});});
  assert.match(await page.locator(".message-pdf-card").last().textContent(),/2 pages/);
  await page.evaluate(()=>{document.documentElement.lang="ar";addMessage("assistant","Arabic page count.",null,false,null,false,true,null,[],"",{messageId:crypto.randomUUID(),pdf:{id:"42345678-1234-1234-1234-123456789012",title:"Arabic sample",fileName:"Arabic sample.pdf",pages:2,size:1024}});});
  assert.match(await page.locator(".message-pdf-card").last().textContent(),/صفحتان/);
  const desktop=await preparePage(browser,address,{width:1440,height:900},"dark",true);
  await revealHomeFixture(desktop);
  await desktop.evaluate(id=>addMessage("assistant","Your PDF is ready.",null,false,null,false,true,null,[],"",{messageId:crypto.randomUUID(),pdf:{id,title:"Desktop PDF export",fileName:"Desktop PDF export.pdf",pages:3,size:4096}}),pdfId);
  const desktopSize=await desktop.evaluate(()=>({width:document.documentElement.scrollWidth,inner:window.innerWidth}));
  assert.ok(desktopSize.width<=desktopSize.inner+1,JSON.stringify(desktopSize));
  await desktop.screenshot({path:path.join(screenshotDir,"pdf-card-desktop-dark.png"),fullPage:true});
  await desktop.evaluate(()=>{document.documentElement.dataset.theme="light";});
  await desktop.screenshot({path:path.join(screenshotDir,"pdf-card-desktop-light.png"),fullPage:true});
  await desktop.setViewportSize({width:1157,height:687});
  await desktop.locator(".message-pdf-card").last().getByRole("button",{name:"Preview"}).click();
  await desktop.locator("#pdfPreviewModal").waitFor({state:"visible"});
  await desktop.evaluate(()=>{document.querySelector("#pdfPreviewFallback").hidden=false;});
  const desktopFooter=await desktop.locator("#pdfPreviewFallback").boundingBox();assert.ok(desktopFooter.y+desktopFooter.height<=687,JSON.stringify(desktopFooter));
  await desktop.screenshot({path:path.join(screenshotDir,"pdf-preview-desktop-dark.png"),fullPage:true});
  await desktop.evaluate(()=>{document.documentElement.dataset.theme="light";});
  await desktop.screenshot({path:path.join(screenshotDir,"pdf-preview-desktop-light.png"),fullPage:true});
  await desktop.close();
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
});




test("PDF cards wrap their action row without collapsing title information at phone widths",async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true}),address=server.address();
 try{
  for(const viewport of [{width:390,height:844},{width:360,height:740}]){
   for(const theme of ["light","dark"]){
    const page=await preparePage(browser,address,viewport,theme,true);
    try{
     await revealHomeFixture(page);
     await page.evaluate(()=>{
      addMessage("assistant","Your PDF is ready.",null,false,null,false,true,null,[],"",{messageId:crypto.randomUUID(),pdf:{id:"52345678-1234-1234-1234-123456789012",title:"A Very Long Research Report About Mobile PDF Layout And Rendering Quality",fileName:"Research report.pdf",pages:2,size:4096}});
      addMessage("assistant","Your conversation export is ready.",null,false,null,false,true,null,[],"",{messageId:crypto.randomUUID(),pdf:{id:"62345678-1234-1234-1234-123456789012",title:"Conversation export with a longer descriptive title",fileName:"Conversation export.pdf",pages:2,size:4096}});
     });
     for(const card of await page.locator(".message-pdf-card").all()){
      const metrics=await card.evaluate(node=>{
       const info=node.querySelector(".message-pdf-info"),title=info.querySelector("strong"),actions=node.querySelector(".message-pdf-actions"),icon=node.querySelector(".message-pdf-icon");
       const r=el=>{const b=el.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height,bottom:b.bottom,right:b.right};};
       const lineHeight=parseFloat(getComputedStyle(title).lineHeight);
       const buttons=[...actions.querySelectorAll("button")].map(r);
       const style=getComputedStyle(node.querySelector(".message-pdf-download"));
       const rgb=style.backgroundColor.match(/\d+/g).map(Number);
       const linear=v=>{v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);};
       const luminance=c=>.2126*linear(c[0])+.7152*linear(c[1])+.0722*linear(c[2]);
       const contrast=(Math.max(luminance(rgb),1)+.05)/(Math.min(luminance(rgb),1)+.05);
       return {info:r(info),title:r(title),lineHeight,actions:r(actions),icon:r(icon),buttons,contrast,scrollWidth:document.documentElement.scrollWidth,innerWidth:innerWidth};
      });
      assert.ok(metrics.info.width>=140,JSON.stringify(metrics));
      assert.ok(metrics.title.height<=metrics.lineHeight*2.2,JSON.stringify(metrics));
      assert.ok(metrics.title.height<metrics.lineHeight*3,JSON.stringify(metrics));
      assert.ok(metrics.actions.y>=metrics.info.bottom-1,JSON.stringify(metrics));
      assert.ok(metrics.actions.y>=metrics.icon.bottom-1,JSON.stringify(metrics));
      assert.ok(metrics.buttons.length===2&&metrics.buttons.every(b=>b.height>=44),JSON.stringify(metrics));
      assert.ok(Math.abs(metrics.buttons[0].height-metrics.buttons[1].height)<=1,JSON.stringify(metrics));
      assert.ok(Math.abs(metrics.buttons[0].y-metrics.buttons[1].y)<=1,JSON.stringify(metrics));
      assert.ok(metrics.contrast>=4.5,"Download button text contrast ratio was "+metrics.contrast);
      assert.ok(metrics.scrollWidth<=metrics.innerWidth+1,JSON.stringify(metrics));
     }
     if(viewport.width===390)await page.screenshot({path:path.join(screenshotDir,"pdf-card-"+theme+"-390x844.png"),fullPage:true});
     else await page.screenshot({path:path.join(screenshotDir,"pdf-card-"+theme+"-360x740.png"),fullPage:true});
    }finally{await page.close();}
   }
  }
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
});

test("French and misspelled image requests use server-declared image tools and show image loading",async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true}),address=server.address();
 try{
  const page=await preparePage(browser,address,{width:390,height:844},"dark",true);
  try{
   await revealHomeFixture(page);
   let call=0;
   const ids=["72345678-1234-1234-1234-123456789012","82345678-1234-1234-1234-123456789012"];
   await page.route("**/api/chat",async route=>{
    const body=route.request().postDataJSON();
    assert.ok(body.message==="génère-moi une image d'un chat"||body.message==="make me a phonto of a cat"||body.message==="please draw something");
    if(call===0)assert.equal(body.chatId,undefined,"backend creates the first chat without an intent regex");
    call++;
    await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({reply:"Here is your image.",chatId:"92345678-1234-1234-1234-123456789012",imageToolCalled:true,imageIds:[ids[call-1]]})});
   });
   await page.route("**/api/images/**",async route=>{
    await new Promise(resolve=>setTimeout(resolve,300));
    await route.fulfill({status:200,contentType:"image/png",body:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/nZ8AAAAASUVORK5CYII=","base64")});
   });
   for(const message of ["génère-moi une image d'un chat","make me a phonto of a cat"]){
    await page.locator("#message").fill(message);
    await page.locator(".send-button").click();
    await page.locator(".generated-image-skeleton").last().waitFor({state:"visible"});
    await page.locator(".generated-image-gallery img").last().waitFor({state:"visible"});
    await page.waitForFunction(()=>{const images=[...document.querySelectorAll(".generated-image-gallery img")],last=images.at(-1);return Boolean(last&&last.complete&&last.naturalWidth>0);});
    await page.waitForFunction(()=>typeof sending==="boolean"&&!sending);
    if(call===1)await page.waitForFunction(()=>activeChatId==="92345678-1234-1234-1234-123456789012");
   }
   assert.equal(call,2);
  }finally{await page.close();}
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
});

test("composer accepts a real PDF header, shows a removable file card and rejects a spoofed PDF",async()=>{
 const server=await startStaticServer(),browser=await chromium.launch({headless:true}),address=server.address();let page;
 try{
  page=await preparePage(browser,address,{width:390,height:844},"dark",true);
  await revealHomeFixture(page);
  await page.locator("#filePicker").setInputFiles({name:"study-notes.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.7\nminimal")});
  await page.locator(".pending-attachment-pdf-icon").waitFor({state:"visible"});
  assert.match(await page.locator(".pending-attachment-chip").first().textContent(),/study-notes.pdf/);
  assert.match(await page.locator(".pending-attachment-chip").first().textContent(),/KB/);
  await page.locator("#removePendingAttachment").click();
  assert.equal(await page.locator(".pending-attachment-chip").count(),0);
  await page.locator("#filePicker").setInputFiles({name:"misnamed.txt",mimeType:"text/plain",buffer:Buffer.from("%PDF-1.7\\nreal PDF bytes")});
  await page.locator(".pending-attachment-pdf-icon").waitFor({state:"visible"});
  assert.match(await page.locator(".pending-attachment-chip").first().textContent(),/misnamed.pdf/);
  await page.locator("#removePendingAttachment").click();
  await page.locator("#filePicker").setInputFiles({name:"spoof.pdf",mimeType:"application/pdf",buffer:Buffer.from("not a PDF file")});
  await page.waitForFunction(()=>document.querySelector("#attachmentStatus")?.textContent.includes("valid PDF header"));
  assert.equal(await page.locator(".pending-attachment-chip").count(),0);
  await page.evaluate(()=>{
   const transfer=new DataTransfer();
   transfer.items.add(new File([new TextEncoder().encode("%PDF-1.7\\npasted PDF")],"clipboard-report.pdf",{type:"application/pdf"}));
   document.querySelector("#message").dispatchEvent(new ClipboardEvent("paste",{bubbles:true,cancelable:true,clipboardData:transfer}));
  });
  await page.locator(".pending-attachment-pdf-icon").waitFor({state:"visible"});
  assert.match(await page.locator(".pending-attachment-chip").first().textContent(),/clipboard-report.pdf/);
  const size=await page.evaluate(()=>({width:document.documentElement.scrollWidth,inner:window.innerWidth}));
  assert.ok(size.width<=size.inner+1,JSON.stringify(size));
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
});

async function openMobileDrawerIfNeeded(page) {
  if (await page.evaluate(() => window.matchMedia("(max-width: 680px)").matches)) {
    const isOpen = await page.evaluate(() => document.querySelector(".app-shell")?.classList.contains("mobile-sidebar-open"));
    if (!isOpen) {
      await page.locator("#sidebarToggle").click();
      await page.waitForFunction(() => document.querySelector(".app-shell")?.classList.contains("mobile-sidebar-open"));
    }
    await page.locator("#mainSidebar").waitFor({ state: "visible" });
  }
}

test("account pill popover, help submenu, colours, keyboard and mobile sheet",async()=>{
 fs.mkdirSync(screenshotDir,{recursive:true});
 const server=await startStaticServer(),browser=await chromium.launch({headless:true}),address=server.address();
 try{
  for(const viewport of [{width:1440,height:900},{width:1157,height:687},{width:390,height:844}]){
   for(const theme of ["dark","light"]){
    const page=await preparePage(browser,address,viewport,theme,true);
    try{
     await revealHomeFixture(page);
     await openMobileDrawerIfNeeded(page);
     const pill=page.locator("#accountMenuButton");
     await pill.waitFor({state:"visible"});
     assert.equal(await page.locator("#profileDialogTitle").textContent(),"Edit profile");
     assert.equal(await page.locator(".profile-view-hero, .profile-view-details, .profile-edit-button").count(),0);
     assert.equal(await page.locator('[data-account-action="profile"]').count(),0);
     await page.screenshot({path:path.join(screenshotDir,"account-pill-closed-"+theme+"-"+viewport.width+"x"+viewport.height+".png")});
     await pill.click();
     await page.locator("#accountMenu.is-open").waitFor({state:"visible"});
     const metrics=await page.evaluate(()=>{
      const menu=document.querySelector("#accountMenu"),pill=document.querySelector("#accountMenuButton"),m=menu.getBoundingClientRect(),p=pill.getBoundingClientRect(),s=getComputedStyle(menu);
      return {menu:{top:m.top,bottom:m.bottom,left:m.left,right:m.right},pill:{top:p.top,bottom:p.bottom,left:p.left,right:p.right},bg:s.backgroundColor,border:s.borderTopColor,text:s.color,duration:s.animationDuration,overflow:document.documentElement.scrollWidth-innerWidth,identity:document.querySelector("#accountMenuName").textContent,email:document.querySelector("#accountMenuEmail").textContent,labels:[...menu.querySelectorAll(':scope > button[role="menuitem"]')].filter(item=>item.dataset.accountAction!=="account").map(item=>({action:item.dataset.accountAction,label:item.querySelector("span:not(.account-menu-identity)")?.textContent?.trim()}))};
     });
     await page.screenshot({path:path.join(screenshotDir,"account-menu-diagnostic-"+theme+"-"+viewport.width+"x"+viewport.height+".png")});
     console.log("[account menu diagnostic]",JSON.stringify({viewport,theme,metrics}));
     assert.ok(metrics.menu.left>=0&&metrics.menu.right<=viewport.width+1,JSON.stringify(metrics));
     assert.ok(metrics.menu.top>=0&&metrics.menu.bottom<=viewport.height+1,JSON.stringify(metrics));
     if(viewport.width>680)assert.ok(metrics.menu.bottom<=metrics.pill.top+1||metrics.menu.top>=metrics.pill.bottom-1,JSON.stringify(metrics));
     assert.equal(metrics.bg,theme==="dark"?"rgb(11, 14, 18)":"rgb(255, 255, 255)");
     assert.equal(metrics.border,theme==="dark"?"rgb(47, 51, 54)":"rgb(207, 217, 222)");
     assert.equal(metrics.text,theme==="dark"?"rgb(231, 233, 234)":"rgb(15, 20, 25)");
     assert.equal(await page.locator("#accountMenu [data-account-action=personalization]").count(),0);
     assert.deepEqual(metrics.labels.map(item=>item.label),["Settings","Edit profile","Memory","Usage","Help","Log out CI User","Delete account"]);
     assert.equal(await page.locator("#accountMenu").getByText(/Language|Upgrade plan/).count(),0);
     if(viewport.width===390){
      const rowHeight=await page.locator('#accountMenu > button[role="menuitem"][data-account-action="settings"]').evaluate(n=>n.getBoundingClientRect().height);
      assert.ok(rowHeight>=48,rowHeight);
      await page.screenshot({path:path.join(screenshotDir,"account-menu-open-"+theme+"-390x844.png")});
      await page.locator("#accountMenuBackdrop").click();
      await page.locator("#accountMenu").waitFor({state:"hidden"});
      await pill.click();await page.locator("#accountMenu.is-open").waitFor();
      await page.keyboard.press("Escape");await page.locator("#accountMenu").waitFor({state:"hidden"});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
     }else{
      await page.screenshot({path:path.join(screenshotDir,"account-menu-open-"+theme+"-"+viewport.width+"x"+viewport.height+".png")});
      await page.locator('[data-account-action="help"]').focus();await page.keyboard.press("ArrowRight");
      await page.locator("#accountHelpMenu").waitFor({state:"visible"});
      await page.screenshot({path:path.join(screenshotDir,"account-menu-help-"+theme+"-"+viewport.width+"x"+viewport.height+".png")});
      await page.keyboard.press("ArrowLeft");await page.keyboard.press("Escape");
      await page.locator("#accountMenu").waitFor({state:"hidden"});
      await pill.focus();await page.keyboard.press("Enter");await page.locator("#accountMenu.is-open").waitFor();
      await page.keyboard.press("Escape");await page.locator("#accountMenu").waitFor({state:"hidden"});
     }
     await page.emulateMedia({reducedMotion:"reduce"});
     const reduced=await page.locator("#accountMenu").evaluate(n=>getComputedStyle(n).animationDuration);
     assert.equal(reduced,"0s");
     if(viewport.width===1440){
      await pill.click();await page.locator("#accountMenu.is-open").waitFor();
      await page.locator('[data-account-action="delete"]').hover();
      await page.screenshot({path:path.join(screenshotDir,"account-menu-delete-hover-"+theme+"-1440x900.png")});
     }
     assert.deepEqual(page.__pageErrors,[]);
    }finally{await page.close();}
   }
  }
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
});

