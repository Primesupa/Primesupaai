"use strict";
// Sidebar shortcuts that reuse existing controls: they only forward clicks, so nothing new can go out of sync.
(function () {
  const forward = (id, selector) => {
    const row = document.getElementById(id);
    if (!row) return null;
    row.addEventListener("click", () => { const target = document.querySelector(selector); if (target) target.click(); });
    return row;
  };
  forward("sideSearchChats", "#commandTrigger");
  forward("sideSettings", '[data-account-action="settings"]');
  const row = forward("sideSupacactus", "#supacactusButton");
  const source = document.getElementById("supacactusButton");
  if (row && source) {
    // Supacactus only exists in the desktop app, so the row follows the visibility of the real button.
    const sync = () => { row.hidden = source.hidden; };
    sync();
    new MutationObserver(sync).observe(source, { attributes: true, attributeFilter: ["hidden"] });
  }
})();
