(() => {
  let preference = null;
  try { preference = localStorage.getItem("primesupa-theme"); } catch (_) {}
  document.documentElement.dataset.theme = preference === "light" || preference === "dark" ? preference : "dark";
})();
