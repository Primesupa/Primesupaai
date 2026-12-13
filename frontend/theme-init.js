(() => {
  let preference = null;
  try { preference = localStorage.getItem("primesupa-theme"); } catch (_) {}
  const theme = preference === "light" || preference === "dark" ? preference : "dark";
  document.documentElement.dataset.theme = theme;
})();