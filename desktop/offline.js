"use strict";
(function () {
  var target = new URLSearchParams(location.search).get("u") || "";
  function go() {
    if (/^https:\/\/[^/]+(\/|$)/.test(target) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(target)) location.href = target;
  }
  document.getElementById("retry").addEventListener("click", go);
  setTimeout(go, 6000);
})();
