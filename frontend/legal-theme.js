(() => {
  let preference = null;
  try { preference = localStorage.getItem("primesupa-theme"); } catch (_) {}
  const theme = preference === "light" || preference === "dark" ? preference : "dark";
  document.documentElement.dataset.theme = theme;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.content = theme === "dark" ? "#000000" : "#fafaf9";
})();
