"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadingPresentation } = require("./generated-image-state.js");

test("image load removes the in-card shimmer and never creates a legacy placeholder", () => {
  assert.deepEqual(loadingPresentation({ complete: true }), { legacyPlaceholder: false, shimmer: false });
});
test("image error removes the in-card shimmer and leaves the retry state to the card", () => {
  assert.deepEqual(loadingPresentation({ failed: true }), { legacyPlaceholder: false, shimmer: false });
});
test("cached images that are already complete never show a shimmer", () => {
  assert.deepEqual(loadingPresentation({ complete: true, failed: false }), { legacyPlaceholder: false, shimmer: false });
});
test("historical messages never create a loading placeholder", () => {
  assert.deepEqual(loadingPresentation({ historical: true }), { legacyPlaceholder: false, shimmer: true });
  assert.equal(loadingPresentation({ historical: true }).legacyPlaceholder, false);
});
