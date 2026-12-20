"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const api = require("./desktop-signin.js");
const read = f => fs.readFileSync(path.join(__dirname, f), "utf8");
const CHALLENGE = "C".repeat(43), STATE = "S".repeat(22), CODE = "K".repeat(43);

function memoryStorage() {
  const map = new Map();
  return { setItem: (k, v) => map.set(k, String(v)), getItem: k => (map.has(k) ? map.get(k) : null), removeItem: k => map.delete(k) };
}

test("desktop shell is detected only by its sign-in capability token", () => {
  assert.equal(api.isDesktopApp("Mozilla/5.0 Chrome/138 PrimesupaDesktop/1.1.0 PrimesupaBrowserSignIn/1"), true);
  assert.equal(api.isDesktopApp("Mozilla/5.0 Chrome/138 PrimesupaDesktop/1.0.2"), false, "older shells keep the in-app form");
  assert.equal(api.isDesktopApp(""), false);
});

test("hand-off parameters are strictly validated", () => {
  assert.deepEqual(api.parseHandoff(`?desktop_signin=1&challenge=${CHALLENGE}&state=${STATE}`), { challenge: CHALLENGE, state: STATE, provider: "" });
  for (const bad of ["", "?desktop_signin=0&challenge=" + CHALLENGE + "&state=" + STATE, `?desktop_signin=1&challenge=short&state=${STATE}`,
    `?desktop_signin=1&challenge=${CHALLENGE}&state=short`, `?desktop_signin=1&challenge=${CHALLENGE}`, `?challenge=${CHALLENGE}&state=${STATE}`]) {
    assert.equal(api.parseHandoff(bad), null, bad);
  }
});

test("hand-off carries only an allow-listed provider", () => {
  const base = `?desktop_signin=1&challenge=${CHALLENGE}&state=${STATE}`;
  for (const provider of ["google", "github", "discord", "email"]) assert.equal(api.parseHandoff(base + "&provider=" + provider).provider, provider);
  assert.equal(api.parseHandoff(base + "&provider=GitHub").provider, "github");
  for (const bad of ["facebook", "javascript:alert(1)", "../x", ""]) assert.equal(api.parseHandoff(base + "&provider=" + encodeURIComponent(bad)).provider, "", bad);
});

test("desktop panel offers each provider and jumps straight to GitHub or Discord in the browser", () => {
  const js = read("desktop-signin.js");
  assert.match(js, /primesupa:\/\/start-signin\?provider=/);
  for (const provider of ["google", "github", "discord"]) assert.match(js, new RegExp('"' + provider + '"'));
  assert.match(js, /\/api\/auth\/"\+provider\+"\/start/);
  assert.match(js, /config\[provider\+"Enabled"\]===true/);
});

test("deep link is built only from well-formed values", () => {
  assert.equal(api.buildLink(CODE, STATE), `primesupa://signin?code=${CODE}&state=${STATE}`);
  assert.equal(api.buildLink("bad", STATE), "");
  assert.equal(api.buildLink(CODE, "bad"), "");
  assert.equal(api.buildLink(undefined, undefined), "");
  assert.equal(api.buildLink(CODE + "&evil=1", STATE), "");
});

test("pending hand-off expires after 15 minutes and survives reloads", () => {
  const storage = memoryStorage();
  api.savePending(storage, { challenge: CHALLENGE, state: STATE }, 1000);
  assert.deepEqual(api.readPending(storage, 1000 + 60_000), { challenge: CHALLENGE, state: STATE });
  assert.equal(api.readPending(storage, 1000 + 15 * 60 * 1000 + 1), null);
  assert.equal(api.readPending(storage, 500), null, "a timestamp in the future is rejected");
  api.clearPending(storage);
  assert.equal(api.readPending(storage, 2000), null);
  storage.setItem(api.STORAGE_KEY, "{not json");
  assert.equal(api.readPending(storage, 2000), null);
});

test("csrf token is read from its cookie", () => {
  assert.equal(api.readCsrf({ cookie: "a=1; primesupa_csrf=abc-_DEF; b=2" }), "abc-_DEF");
  assert.equal(api.readCsrf({ cookie: "a=1" }), "");
});

test("page script follows the CSP and uses the hand-off endpoints", () => {
  const js = read("desktop-signin.js");
  assert.match(js, /\/api\/auth\/desktop\/authorize/);
  assert.match(js, /X-CSRF-Token/);
  assert.match(js, /primesupa:\/\/start-signin/);
  assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function|\.style\.|setAttribute\("style"|\son[a-z]+=/);
  assert.doesNotMatch(js, /localStorage/, "the pending hand-off lives only in sessionStorage");
});

test("stylesheet has no !important and covers light and dark", () => {
  const css = read("desktop-signin.css");
  assert.doesNotMatch(css, /!important/);
  assert.match(css, /:root\[data-theme="light"\] \.dsi-card/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /:focus-visible/);
});

test("desktop mode hides every in-app sign-in control", () => {
  const css = read("auth.css");
  const block = css.slice(css.lastIndexOf("Desktop app: same layout as the browser sign-in"));
  for (const id of ["#authForm", "#oauthProviders", "#googleSignIn", "#authStartupStatus", ".auth-tabs"]) {
    assert.ok(block.includes(".auth-screen:is(.is-desktop-app *) " + id), id);
  }
  assert.doesNotMatch(block, /!important/);
});

test("assets are wired with the current version", () => {
  const version = fs.readFileSync(path.join(__dirname, "..", "VERSION"), "utf8").trim();
  const html = read("index.html");
  assert.ok(html.includes(`href="/desktop-signin.css?v=${version}"`));
  assert.ok(html.includes(`src="/desktop-signin.js?v=${version}"`));
});

test("frameless desktop mode has its own stylesheet and drag regions", () => {
  assert.match(read("desktop-signin.js"), /PrimesupaFrameless\\\/1/);
  const css = read("desktop-shell.css");
  assert.match(css, /is-frameless-desktop/);
  assert.match(css, /-webkit-app-region:drag/);
  assert.match(css, /-webkit-app-region:no-drag/);
  assert.doesNotMatch(css, /!important/);
  const version = read("../VERSION").trim();
  assert.ok(read("index.html").includes("/desktop-shell.css?v=" + version));
});
