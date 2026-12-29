"use strict";
// Tooltips for icon controls. They replace the slow native title bubble with one consistent, themed tip that also shows on keyboard focus.
(function () {
  const SELECTOR = "button[title], a[title], button[data-tip], a[data-tip], .message-action-button[aria-label], .icon-button[aria-label]";
  let tip = null, timer = null, current = null;

  function ensure() {
    if (tip && tip.isConnected) return tip;
    tip = document.createElement("div");
    tip.className = "ui-tooltip"; tip.setAttribute("role", "tooltip"); tip.hidden = true;
    document.body.append(tip);
    return tip;
  }
  function textFor(element) {
    if (element.dataset.tip) return element.dataset.tip;
    const title = element.getAttribute("title");
    if (title) { element.dataset.tip = title; element.removeAttribute("title"); return title; } // avoid a second, native tooltip
    return element.getAttribute("aria-label") || "";
  }
  function place(element) {
    const t = ensure(), rect = element.getBoundingClientRect();
    t.style.left = "0px"; t.style.top = "0px"; t.hidden = false;
    const box = t.getBoundingClientRect();
    let x = rect.left + rect.width / 2 - box.width / 2;
    x = Math.max(8, Math.min(window.innerWidth - box.width - 8, x));
    let y = rect.bottom + 8, below = true;
    if (y + box.height > window.innerHeight - 8) { y = rect.top - box.height - 8; below = false; }
    t.dataset.side = below ? "below" : "above";
    t.style.left = Math.round(x) + "px"; t.style.top = Math.round(Math.max(8, y)) + "px";
  }
  function hide() { window.clearTimeout(timer); timer = null; if (tip) tip.hidden = true; if (current) current.removeAttribute("aria-describedby"); current = null; }
  function open(element, delay) {
    const text = textFor(element).trim();
    if (!text || element.disabled && !element.dataset.tip) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      current = element; ensure().textContent = text; ensure().id = "uiTooltip"; element.setAttribute("aria-describedby", "uiTooltip"); place(element);
    }, delay);
  }
  document.addEventListener("pointerover", event => { if (event.pointerType === "touch") return; const el = event.target.closest?.(SELECTOR); if (el && el !== current) open(el, 450); }, true);
  document.addEventListener("pointerout", event => { const el = event.target.closest?.(SELECTOR); if (el && !el.contains(event.relatedTarget)) hide(); }, true);
  document.addEventListener("focusin", event => { const el = event.target.closest?.(SELECTOR); if (el && el.matches(":focus-visible")) open(el, 150); }, true);
  document.addEventListener("focusout", hide, true);
  document.addEventListener("keydown", event => { if (event.key === "Escape") hide(); }, true);
  document.addEventListener("pointerdown", hide, true);
  window.addEventListener("scroll", hide, true);
  window.addEventListener("resize", hide);
})();
