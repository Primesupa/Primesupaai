const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.resolve(__dirname);

test("sign-in page loads without uncaught browser errors", async () => {
  const server = http.createServer((request, response) => {
    const pathname = new URL(request.url, "http://localhost").pathname;
    const file = path.resolve(root, "." + pathname);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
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
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  try {
    await page.route("**/api/auth/config", route => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        csrfToken: "ci-csrf-token",
        googleEnabled: true,
        googleClientId: "ci-client-id",
        captchaEnabled: true,
        turnstileSiteKey: "ci-site-key"
      })
    }));
    await page.route("**/api/auth/me", route => route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({ authenticated: false })
    }));
    await page.route("https://accounts.google.com/gsi/client**", route => route.fulfill({
      status: 200,
      contentType: "text/javascript",
      body: "window.google={accounts:{oauth2:{initCodeClient:function(){return {requestCode:function(){}};}}}};"
    }));
    await page.route("https://challenges.cloudflare.com/turnstile/v0/api.js**", route => route.fulfill({
      status: 200,
      contentType: "text/javascript",
      body: "window.turnstile={render:function(_element,options){window.__turnstileOptions=options;return 'ci-widget';},reset:function(){}};"
    }));
    await page.route("https://cdn.jsdelivr.net/**", route => route.fulfill({
      status: 200, contentType: "text/javascript", body: ""
    }));
    await page.route("https://images.unsplash.com/**", route => route.abort());

    const address = server.address();
    await page.goto(`http://127.0.0.1:${address.port}/index.html`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#authSwitch");
    await page.waitForFunction(() => {
      const message = document.querySelector("#authError");
      return message && message.textContent.trim() === "";
    });
    assert.equal((await page.locator("#authError").textContent()).trim(), "",
      "an ordinary signed-out 401 response must not display a session verification message");
    await page.waitForFunction(() => {
      const button = document.querySelector("#googleSignIn button");
      return button && !button.disabled;
    }, { timeout: 15000 });
    await page.locator("#authEmail").fill("autofill@example.com");
    await page.locator("#authSubmit").click();
    await page.waitForFunction(() => Boolean(window.__turnstileOptions));
    await page.evaluate(() => window.__turnstileOptions.callback("ci-turnstile-token"));
    assert.equal(await page.locator("#authSubmit").textContent(), "Sign in",
      "the password step must say Sign in");
    await page.locator("#editAuthEmail").click();
    await page.waitForTimeout(350);
    assert.equal(await page.locator("#authSubmit").textContent(), "Continue with email",
      "returning to step 1 must restore Continue with email");
    await page.evaluate(() => window.__turnstileOptions.callback("late-turnstile-token"));
    assert.equal(await page.locator("#authSubmit").textContent(), "Continue with email",
      "a late Turnstile callback must never replace the step-1 label");
    await page.locator("#authSwitch").click();
    assert.equal(await page.locator("#authNameWrap").evaluate(node => !node.hidden), true);
    await page.evaluate(() => { document.querySelector("#authSwitch").click(); });
    await page.evaluate(() => { document.querySelector("#forgotPasswordButton").hidden = false; });
    await page.locator("#forgotPasswordButton").click();
    const resetInfo = page.locator("#authResetMessage");
    const verifyInfo = page.locator("#authVerifyMessage");
    assert.equal(await resetInfo.getAttribute("data-state"), "info");
    assert.equal(await verifyInfo.getAttribute("data-state"), "info");
    const infoColor = await resetInfo.evaluate(node => getComputedStyle(node).color);
    await resetInfo.evaluate(node => { node.dataset.state = "error"; });
    const errorColor = await resetInfo.evaluate(node => getComputedStyle(node).color);
    assert.notEqual(errorColor, infoColor, "info and error states must use different colors");
    await resetInfo.evaluate(node => { node.dataset.state = "success"; });
    const successColor = await resetInfo.evaluate(node => getComputedStyle(node).color);
    assert.notEqual(successColor, infoColor, "success and info states must use different colors");
    await verifyInfo.evaluate(node => { node.dataset.state = "error"; });
    assert.notEqual(await verifyInfo.evaluate(node => getComputedStyle(node).color), infoColor,
      "verification errors must use the same red error styling");
    assert.equal(await page.locator("#authResetDelivery").isVisible(), false);
    await page.evaluate(() => {
      document.querySelector("#authResetDelivery").hidden = false;
      document.querySelector("#authResetSentTo").textContent = "Code sent to a•••@example.com";
    });
    assert.equal(await page.locator("#authResetDelivery").isVisible(), true);
    assert.equal(await page.locator("#authResetSentTo").textContent(), "Code sent to a•••@example.com");
    assert.equal(await page.locator("#authResetCode").getAttribute("inputmode"), "numeric");
    assert.equal(await page.locator("#authResetCode").getAttribute("autocomplete"), "one-time-code");
    assert.equal(await page.locator("#authResetCode").getAttribute("maxlength"), "6");
    assert.equal(await page.locator("#authHeading").textContent(), "Reset your password");
    assert.equal(await page.locator("#authResetResend").isDisabled(), true);
    assert.equal(await page.locator("#authResetDifferentEmail").textContent(), "Use a different email");
    assert.deepEqual(pageErrors, [], "uncaught page errors: " + pageErrors.join("; "));
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});
