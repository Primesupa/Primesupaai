"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { needsVersionBump } = require("./check-version-bump.js");

test("requires VERSION for frontend or backend production changes", () => {
  assert.equal(needsVersionBump(["frontend/app.js"]), true);
  assert.equal(needsVersionBump(["backend/src/main/java/App.java"]), true);
});

test("accepts a frontend or backend change when VERSION is included", () => {
  assert.equal(needsVersionBump(["frontend/app.js", "VERSION"]), false);
});

test("allows docs-only and workflow-only changes without a version bump", () => {
  assert.equal(needsVersionBump(["README.md", "docs/guide.md", ".github/workflows/ci.yml"]), false);
});

test("allows files matching *.test.* without a version bump", () => {
  assert.equal(needsVersionBump(["frontend/app.test.cjs", "backend/Version.test.java"]), false);
});

test("still requires a bump when production code and tests change together", () => {
  assert.equal(needsVersionBump(["frontend/app.js", "frontend/app.test.cjs"]), true);
});
