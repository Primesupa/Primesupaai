"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = __dirname;
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
const css = fs.readFileSync(path.join(root, "auth.css"), "utf8");

test("GitHub and Discord auth links are inert until enabled by public auth config", () => {
  for (const provider of ["github", "discord"]) {
    const marker = 'data-oauth-provider="' + provider + '"';
    const start = html.indexOf(marker);
    assert.notEqual(start, -1, "missing " + provider + " auth link");
    const anchorStart = html.lastIndexOf("<a ", start);
    const anchorEnd = html.indexOf("</a>", start);
    assert.ok(anchorStart >= 0 && anchorEnd > start);
    const anchor = html.slice(anchorStart, anchorEnd + 4);
    assert.match(anchor, /\shidden(?:\s|>)/, provider + " link must start hidden");
    assert.doesNotMatch(anchor, /\shref\s*=/i, provider + " URL must not be present before config");
    assert.doesNotMatch(anchor, /\son[a-z]+\s*=/i, provider + " link must not use inline handlers");
  }
  assert.match(app, /provider==="github"\?githubEnabled:provider==="discord"\?discordEnabled:false/);
  assert.match(app, /if\(enabled\)\{link\.setAttribute\("href","\/api\/auth\/"\+provider\+"\/start"\)/);
  assert.match(app, /else link\.removeAttribute\("href"\)/);
  assert.match(app, /githubEnabled=Boolean\(config\.githubEnabled\)/);
  assert.match(app, /discordEnabled=Boolean\(config\.discordEnabled\)/);
});

test("OAuth error query values show a friendly message and are removed from the URL", () => {
  assert.match(html, /id="oauthError"[^>]*role="alert"/);
  assert.match(app, /Your GitHub\/Discord account has no verified email\. Verify it there and try again\./);
  assert.match(app, /Sign-in was cancelled or failed\. Please try again\./);
  assert.match(app, /authQuery\.delete\("auth_error"\)/);
  assert.match(app, /history\.replaceState\(history\.state,"",window\.location\.pathname/);
});

test("OAuth auth controls use scoped, responsive and keyboard-visible styles", () => {
  for (const selector of [
    /\.auth-screen \.oauth-providers/,
    /\.auth-screen \.oauth-provider-button/,
    /\.auth-screen \.oauth-provider-button:focus-visible/,
    /\.auth-screen \.oauth-error/,
    /\.auth-screen \.oauth-provider-button\[hidden\][\s\S]*?display:none/,
    /\.auth-screen:is\(:root\[data-theme="dark"\] \*\) \.oauth-provider-button/,
    /\.auth-screen:is\(:root\[data-theme="light"\] \*\) \.oauth-provider-button/,
    /@media \(max-width:700px\)[\s\S]*?\.auth-screen \.oauth-provider-button/
  ]) assert.match(css, selector, "missing OAuth auth style " + selector);
  assert.doesNotMatch(css, /!important/i);
});

test("OAuth auth markup has no escaped whitespace or inline event attributes", () => {
  const markup = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "");
  assert.doesNotMatch(markup, /\\[nrt]/);
  const links = [...markup.matchAll(/<a\b[^>]*data-oauth-provider=[^>]*>/g)].map(match => match[0]);
  assert.equal(links.length, 2);
  for (const link of links) assert.doesNotMatch(link, /\son[a-z][a-z0-9_-]*\s*=/i);
});

test("login and sign-up subtitles describe provider sign-in consistently", () => {
  assert.match(html, /Enter your email and password, or continue with a provider\./);
  assert.match(app, /Enter your details to create a secure Primesupa account, or continue with a provider\./);
  assert.doesNotMatch(html, /continue with Google\./);
  assert.doesNotMatch(app, /continue with Google\./);
});
