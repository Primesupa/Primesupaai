"use strict";
// Small helpers for the Image Studio layout. The editor itself lives in app.js; these only read and click existing controls.
(function () {
  const studio = document.getElementById("imageStudio");
  if (!studio) return;
  const pane = document.getElementById("imageEditorPane");

  // Show each slider's value next to its name. The editor resets sliders by setting .value, which fires no event, so also re-read after clicks.
  const syncValues = () => {
    for (const out of studio.querySelectorAll("output[data-for]")) {
      const input = document.getElementById(out.dataset.for);
      if (input) out.textContent = input.value + "%";
    }
  };
  studio.addEventListener("input", syncValues);
  studio.addEventListener("change", syncValues);
  studio.addEventListener("click", () => window.setTimeout(syncValues, 0), true);
  if (pane) new MutationObserver(syncValues).observe(pane, { attributes: true, attributeFilter: ["hidden"] });

  // Ctrl+Z / Ctrl+Y inside the studio, unless the person is typing in a field.
  document.addEventListener("keydown", event => {
    if (studio.hidden || !(event.ctrlKey || event.metaKey) || event.altKey) return;
    const tag = String(event.target && event.target.tagName || "").toLowerCase();
    if (tag === "input" && event.target.type !== "range" || tag === "textarea" || tag === "select") return;
    const key = event.key.toLowerCase();
    const id = key === "z" && !event.shiftKey ? "undoImage" : key === "y" || (key === "z" && event.shiftKey) ? "redoImage" : "";
    const button = id && document.getElementById(id);
    if (button && !button.disabled && pane && !pane.hidden) { event.preventDefault(); button.click(); }
  });
  // Esc closes the studio.
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !studio.hidden && !event.defaultPrevented) { const close = document.getElementById("closeImageStudio"); if (close) close.click(); }
  });
  syncValues();
})();
