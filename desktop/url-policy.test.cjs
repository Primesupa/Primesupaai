"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const policy = require("./url-policy");
const ORIGIN = "https://uml-studio-6lko.onrender.com";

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
  assert.equal(policy.classifyUrl("http://uml-studio-6lko.onrender.com/", ORIGIN), "block");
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
