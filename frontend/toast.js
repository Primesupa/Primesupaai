"use strict";
// One toast system for the whole app: success, error, warning and info, with an optional action button.
// Messages are always inserted as text, never as HTML.
(function (root) {
  const MAX = 3;
  const DURATION = { success: 3500, info: 3500, warning: 5500, error: 7000 };
  const ICONS = {
    success: "M5 12.5l4.2 4.2L19 7",
    info: "M12 8v.01M11 12h1v5h1",
    warning: "M12 8v5m0 3.5v.01M10.3 4.2 2.9 17.5A2 2 0 0 0 4.6 20.5h14.8a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z",
    error: "M12 8v5m0 3.5v.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z"
  };
  let region = null;

  function ensureRegion() {
    if (region && region.isConnected) return region;
    region = document.createElement("div");
    region.className = "toast-region";
    region.setAttribute("role", "region");
    region.setAttribute("aria-label", "Notifications");
    document.body.append(region);
    return region;
  }

  function show(message, options) {
    const o = options || {};
    const type = ICONS[o.type] ? o.type : "info";
    const text = String(message == null ? "" : message).trim().slice(0, 300);
    if (!text) return null;
    const host = ensureRegion();
    // The same message twice in a row refreshes the existing toast instead of stacking.
    for (const existing of host.children) if (existing.dataset.text === text && existing.dataset.type === type) { existing.remove(); }
    const toast = document.createElement("div");
    toast.className = "toast toast-" + type;
    toast.dataset.text = text; toast.dataset.type = type;
    toast.setAttribute("role", type === "error" || type === "warning" ? "alert" : "status");
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "0 0 24 24"); icon.setAttribute("aria-hidden", "true"); icon.setAttribute("class", "toast-icon");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path"); path.setAttribute("d", ICONS[type]); icon.append(path);
    const copy = document.createElement("span"); copy.className = "toast-text"; copy.textContent = text;
    toast.append(icon, copy);
    const dismiss = () => { if (!toast.isConnected) return; toast.classList.add("is-leaving"); window.setTimeout(() => toast.remove(), 160); };
    if (o.actionLabel && typeof o.onAction === "function") {
      const action = document.createElement("button"); action.type = "button"; action.className = "toast-action"; action.textContent = String(o.actionLabel).slice(0, 24);
      action.addEventListener("click", () => { try { o.onAction(); } finally { dismiss(); } });
      toast.append(action);
    }
    const close = document.createElement("button"); close.type = "button"; close.className = "toast-close"; close.setAttribute("aria-label", "Dismiss notification"); close.textContent = "×";
    close.addEventListener("click", dismiss); toast.append(close);
    while (host.children.length >= MAX) host.firstElementChild.remove();
    host.append(toast);
    let timer = window.setTimeout(dismiss, Number(o.duration) || DURATION[type]);
    toast.addEventListener("mouseenter", () => window.clearTimeout(timer));
    toast.addEventListener("mouseleave", () => { timer = window.setTimeout(dismiss, 1800); });
    return { dismiss, element: toast };
  }

  const api = Object.freeze({
    show,
    success: (message, options) => show(message, { ...options, type: "success" }),
    error: (message, options) => show(message, { ...options, type: "error" }),
    warning: (message, options) => show(message, { ...options, type: "warning" }),
    // Drop-in replacement for window.alert: the same one-argument call, shown as an error toast.
    alert: message => show(message, { type: "error" })
  });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PrimesupaToast = api;
})(typeof window !== "undefined" ? window : globalThis);
