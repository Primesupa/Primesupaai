"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const policy = require("./url-policy");
const ORIGIN = "https://primesupa.onrender.com";

test("app origin stays in the window", () => {
  assert.equal(policy.classifyUrl(ORIGIN + "/", ORIGIN), "app");
  assert.equal(policy.classifyUrl(ORIGIN + "/api/auth/github/start", ORIGIN), "app");
});

test("sign-in provider hosts are allowed over https only", () => {
  for (const host of ["accounts.google.com", "github.com", "discord.com", "www.github.com"]) {
    assert.equal(policy.classifyUrl("https://" + host + "/login", ORIGIN), "auth", host);
  }
  assert.equal(policy.classifyUrl("http://github.com/login", ORIGIN), "block");
  assert.equal(policy.classifyUrl("https://github.com.evil.example/", ORIGIN), "external");
  assert.equal(policy.classifyUrl("https://notgithub.com/", ORIGIN), "external");
});

test("other links open outside and dangerous schemes are blocked", () => {
  assert.equal(policy.classifyUrl("https://example.org/x", ORIGIN), "external");
  assert.equal(policy.classifyUrl("mailto:support@example.org", ORIGIN), "external");
  for (const bad of ["javascript:alert(1)", "file:///etc/passwd", "data:text/html,hi", "ftp://x.test/", "not a url", ""]) {
    assert.equal(policy.classifyUrl(bad, ORIGIN), "block", bad);
  }
  assert.equal(policy.classifyUrl("http://primesupa.onrender.com/", ORIGIN), "block");
});

test("permissions: app-origin microphone and clipboard only", () => {
  assert.equal(policy.isPermissionAllowed("media", ORIGIN + "/", ORIGIN, { mediaTypes: ["audio"] }), true);
  assert.equal(policy.isPermissionAllowed("media", ORIGIN + "/", ORIGIN, { mediaTypes: ["audio", "video"] }), false);
  assert.equal(policy.isPermissionAllowed("media", ORIGIN + "/", ORIGIN, {}), false);
  assert.equal(policy.isPermissionAllowed("clipboard-sanitized-write", ORIGIN + "/", ORIGIN), true);
  assert.equal(policy.isPermissionAllowed("geolocation", ORIGIN + "/", ORIGIN), false);
  assert.equal(policy.isPermissionAllowed("media", "https://example.org/", ORIGIN, { mediaTypes: ["audio"] }), false);
});

test("app URL override accepts https or localhost http only", () => {
  assert.equal(policy.resolveAppUrl(undefined), ORIGIN);
  assert.equal(policy.resolveAppUrl("https://example.org/path"), "https://example.org");
  assert.equal(policy.resolveAppUrl("http://localhost:8080"), "http://localhost:8080");
  assert.equal(policy.resolveAppUrl("http://example.org"), ORIGIN);
  assert.equal(policy.resolveAppUrl("file:///x"), ORIGIN);
});

test("browser sign-in start link is recognised only for its exact form", () => {
  assert.equal(policy.isStartSignInUrl("primesupa://start-signin"), true);
  assert.equal(policy.isStartSignInUrl("primesupa://start-signin?x=1"), true);
  for (const bad of ["primesupa://signin", "https://start-signin", "primesupa:start-signin", "javascript:1", ""]) {
    assert.equal(policy.isStartSignInUrl(bad), false, bad);
  }
});

test("sign-in deep link must carry a well-formed code and state", () => {
  const code = "A".repeat(43), state = "B".repeat(22);
  assert.deepEqual(policy.parseSignInLink(`primesupa://signin?code=${code}&state=${state}`), { code, state });
  for (const bad of [
    `primesupa://signin?code=${code}`,
    `primesupa://signin?state=${state}`,
    `primesupa://signin?code=${code.slice(1)}&state=${state}`,
    `primesupa://signin?code=${code}&state=${state}x`,
    `primesupa://signin?code=${code}!&state=${state}`,
    `primesupa://other?code=${code}&state=${state}`,
    `https://signin/?code=${code}&state=${state}`,
    "not a url"
  ]) assert.equal(policy.parseSignInLink(bad), null, bad);
});

test("start-signin accepts only known providers", () => {
  assert.deepEqual(policy.parseStartSignIn("primesupa://start-signin?provider=google"), { provider: "google" });
  assert.deepEqual(policy.parseStartSignIn("primesupa://start-signin?provider=GitHub"), { provider: "github" });
  assert.deepEqual(policy.parseStartSignIn("primesupa://start-signin"), { provider: "" });
  assert.deepEqual(policy.parseStartSignIn("primesupa://start-signin?provider=evil"), { provider: "" });
  assert.equal(policy.parseStartSignIn("primesupa://signin?provider=google"), null);
});
