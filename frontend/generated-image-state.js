(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PrimesupaGeneratedImageState = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  function loadingPresentation({ complete = false, failed = false, historical = false } = {}) {
    return { legacyPlaceholder: false, shimmer: !complete && !failed };
  }
  return { loadingPresentation };
});
