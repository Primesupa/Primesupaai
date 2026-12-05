(() => {
  let preference = null;
  try { preference = localStorage.getItem("primesupa-theme"); } catch (_) {}
  const theme = preference === "light" || preference === "dark"
    ? preference
    : (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
  document.documentElement.dataset.theme = theme;
})();