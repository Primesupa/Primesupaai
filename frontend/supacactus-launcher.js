"use strict";
// The Supacactus button next to the profile (desktop app only). Supacactus never opens by itself: this button, or the hotkey, opens it.
(() => {
  const desktop = window.primesupaDesktop;
  const button = document.getElementById("supacactusButton");
  if (!button || !desktop || !desktop.agent || typeof desktop.agent.open !== "function") return;
  button.hidden = false;
  button.addEventListener("click", () => { try { desktop.agent.open(); } catch { /* the app is closing */ } });
})();
