"use strict";
// Plugins workspace: browse, search, install, enable, disable, configure and uninstall.
// Every control calls /api/plugins; nothing here is stored only in the browser.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PrimesupaPlugins = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  const TABS = ["explore", "installed", "agents", "skills", "tools"];
  const CATEGORIES = [["all", "All"], ["research", "Research"], ["coding", "Coding"], ["computer", "Computer"], ["planning", "Planning"], ["security", "Security"], ["creative", "Creative"]];
  const PERMISSIONS = {
    instructions: ["Adds guidance", "Adds written instructions to the agent. It cannot run code or touch your files."],
    delegate: ["Runs a separate request", "Can make its own model request for a focused second opinion. That counts toward your usage."],
    web: ["Searches the web", "Can look things up on the public web."],
    memory: ["Remembers facts", "Can save and forget short facts you ask it to keep."],
    images: ["Creates images", "Can generate images from a description."],
    documents: ["Creates PDF files", "Can build PDF documents when you ask for one."],
    "computer-control": ["Points to Supacactus", "Real control of your computer happens only in Supacactus, which asks for its own permissions."]
  };
  const KIND_LABEL = { agent: "Agent", specialist: "Specialist", skill: "Skill", tool: "Tool", integration: "Integration" };
  const ICONS = {
    research: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    coding: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14"/>',
    computer: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    planning: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
    security: '<path d="M12 3 20 6v5c0 5-3.4 8.2-8 10-4.6-1.8-8-5-8-10V6z"/><path d="m9 12 2 2 4-4"/>',
    creative: '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2-.6-1.3.2-2.5 1.6-2.5H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3Z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10.5" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
    tools: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>'
  };

  function tabOf(item) {
    return item.kind === "agent" || item.kind === "specialist" ? "agents" : item.kind === "skill" ? "skills" : "tools";
  }

  function filterItems(items, { tab = "explore", query = "", category = "all" } = {}) {
    const terms = String(query).toLowerCase().split(/\s+/).filter(Boolean);
    const out = items.filter(item => {
      if (tab === "installed" && !item.installed) return false;
      if (tab !== "explore" && tab !== "installed" && tabOf(item) !== tab) return false;
      if (category !== "all" && tab !== "tools" && item.category !== category) return false;
      if (!terms.length) return true;
      const hay = [item.name, item.description, item.source, item.category, KIND_LABEL[item.kind] || item.kind].join(" ").toLowerCase();
      return terms.every(term => hay.includes(term));
    });
    const rank = item => (item.builtin ? 0 : item.installed ? 1 : 2) + (item.kind === "agent" ? 0 : 0.5);
    return out.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  }

  function permissionInfo(id) { return PERMISSIONS[id] || [id, ""]; }

  const doc = root.document;
  if (!doc) return { TABS, CATEGORIES, filterItems, tabOf, permissionInfo };

  const state = { items: [], tab: "explore", category: "all", query: "", open: false, detailId: null, busy: false, loaded: false };
  let view, grid, status, chips, tabs, search, detail, openButton;

  const el = (tag, className, text) => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function icon(name, className) {
    const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    if (className) svg.setAttribute("class", className);
    svg.innerHTML = ICONS[name] || ICONS.tools; // static strings from this file, never user data
    return svg;
  }

  async function call(method, body) {
    const response = await fetch("/api/plugins", {
      method, credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": root.primesupaCsrfToken || "", "X-Requested-With": "XMLHttpRequest" },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) { const error = new Error(data.error || "Plugins could not be loaded."); error.status = response.status; throw error; }
    return data;
  }

  function apply(data) {
    state.items = Array.isArray(data.items) ? data.items : [];
    state.loaded = true;
    if (root.PrimesupaAgents) root.PrimesupaAgents.setAvailable((data.agents || []).map(agent => agent.id));
  }

  async function refresh(quiet) {
    try { apply(await call("GET")); }
    catch (error) { if (!quiet) { state.loaded = false; setStatus(error.status === 401 ? "Sign in to manage plugins." : error.message); } }
    render();
  }

  async function act(action, id, extra) {
    if (state.busy) return;
    state.busy = true;
    setStatus("");
    try { apply(await call("POST", { action, id, ...(extra || {}) })); }
    catch (error) { setStatus(error.message); if (root.PrimesupaToast) root.PrimesupaToast.show(error.message, { type: "error" }); }
    state.busy = false;
    render();
  }

  function setStatus(text) { if (status) status.textContent = text || ""; }

  function toggle(item) {
    const label = el("label", "plugin-switch");
    const input = el("input");
    input.type = "checkbox";
    input.setAttribute("role", "switch");
    input.checked = item.enabled;
    input.setAttribute("aria-label", (item.enabled ? "Turn off " : "Turn on ") + item.name);
    input.addEventListener("click", event => event.stopPropagation());
    input.addEventListener("change", () => act(input.checked ? "enable" : "disable", item.id));
    label.append(input, el("span", "plugin-switch-track"));
    label.addEventListener("click", event => event.stopPropagation());
    return label;
  }

  function card(item) {
    const article = el("article", "plugin-card" + (item.installed && !item.enabled ? " is-off" : ""));
    article.dataset.id = item.id;
    article.tabIndex = 0;
    article.setAttribute("role", "button");
    article.setAttribute("aria-label", item.name + " details");
    const avatar = el("span", "plugin-avatar plugin-cat-" + item.category);
    avatar.append(icon(item.category));
    const head = el("div", "plugin-card-head");
    head.append(el("h3", "", item.name), el("span", "plugin-kind", KIND_LABEL[item.kind] || item.kind));
    const meta = el("p", "plugin-meta", item.source + (item.version ? " · v" + item.version : "") + (item.license ? " · " + item.license : ""));
    const copy = el("div", "plugin-copy");
    copy.append(head, el("p", "plugin-desc", item.description), meta);
    const actions = el("div", "plugin-actions");
    if (item.installed) {
      actions.append(toggle(item), el("span", "plugin-state", item.enabled ? "On" : "Off"));
    } else {
      const install = el("button", "plugin-btn primary", "Install");
      install.type = "button";
      install.addEventListener("click", event => { event.stopPropagation(); act("install", item.id); });
      actions.append(install);
    }
    article.append(avatar, copy, actions);
    const openDetail = () => showDetail(item.id);
    article.addEventListener("click", openDetail);
    article.addEventListener("keydown", event => { if (event.target === article && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); openDetail(); } });
    return article;
  }

  function renderChips() {
    chips.replaceChildren();
    chips.hidden = state.tab === "tools";
    for (const [id, name] of CATEGORIES) {
      const chip = el("button", "plugin-chip" + (state.category === id ? " active" : ""), name);
      chip.type = "button";
      chip.setAttribute("aria-pressed", String(state.category === id));
      chip.addEventListener("click", () => { state.category = id; render(); });
      chips.append(chip);
    }
  }

  function render() {
    if (!view) return;
    tabs.querySelectorAll("[data-tab]").forEach(tab => tab.setAttribute("aria-selected", String(tab.dataset.tab === state.tab)));
    renderChips();
    grid.replaceChildren();
    if (state.loaded) {
      const rows = filterItems(state.items, state);
      rows.forEach(item => grid.append(card(item)));
      if (!rows.length) setStatus(state.tab === "installed" ? "Nothing installed yet. Open Explore to add something." : "No plugins match that search.");
      else if (!state.busy && /^(No plugins|Nothing installed)/.test(status.textContent)) setStatus("");
    }
    if (state.detailId) renderDetail();
  }

  function fact(list, name, value) { list.append(el("dt", "", name), el("dd", "", value)); }

  function renderDetail() {
    const item = state.items.find(entry => entry.id === state.detailId);
    if (!item) { hideDetail(); return; }
    detail.hidden = false;
    detail.replaceChildren();
    const top = el("div", "plugin-detail-top");
    const avatar = el("span", "plugin-avatar large plugin-cat-" + item.category);
    avatar.append(icon(item.category));
    const title = el("div", "plugin-detail-title");
    title.append(el("h2", "", item.name), el("span", "plugin-kind", KIND_LABEL[item.kind] || item.kind));
    const close = el("button", "plugin-close", "×");
    close.type = "button"; close.setAttribute("aria-label", "Close details");
    close.addEventListener("click", hideDetail);
    top.append(avatar, title, close);
    detail.append(top, el("p", "plugin-detail-desc", item.description));

    const facts = el("dl", "plugin-facts");
    fact(facts, "Source", item.source);
    fact(facts, "Version", item.version || "1.0");
    fact(facts, "License", item.license);
    fact(facts, "Status", item.installed ? (item.enabled ? "Installed and on" : "Installed and off") : "Not installed");
    detail.append(facts);

    detail.append(el("h3", "plugin-detail-h", "Permissions"));
    const perms = el("ul", "plugin-perms");
    (item.permissions.length ? item.permissions : []).forEach(id => {
      const [name, help] = permissionInfo(id);
      const li = el("li"); li.append(el("b", "", name), el("span", "", help)); perms.append(li);
    });
    if (!item.permissions.length) perms.append(el("li", "", "No special permissions."));
    detail.append(perms);

    if (item.kind === "agent") {
      detail.append(el("h3", "plugin-detail-h", "Custom instructions"));
      detail.append(el("p", "plugin-hint", "Optional. Added to this agent's instructions in every chat. " + item.skills + " skills and " + item.specialists + " specialists are on for it."));
      const box = el("textarea", "plugin-instructions");
      box.maxLength = 600; box.rows = 4; box.value = item.instructions || "";
      box.setAttribute("aria-label", "Custom instructions for " + item.name);
      const save = el("button", "plugin-btn", "Save instructions"); save.type = "button";
      save.addEventListener("click", () => act("configure", item.id, { instructions: box.value }));
      detail.append(box, save);
    } else if (!item.builtin || item.kind === "tool" || item.kind === "integration") {
      detail.append(el("p", "plugin-hint", "This item has no settings."));
    }

    if (!item.builtin) {
      detail.append(el("p", "plugin-hint", "Imported from Everything Claude Code (MIT). Only its written instructions are used. No scripts from it ever run."));
    } else if (item.kind === "agent" || item.kind === "tool" || item.kind === "integration") {
      detail.append(el("p", "plugin-hint", "Built in. You can turn it off but not remove it."));
    }

    const actions = el("div", "plugin-detail-actions");
    if (item.installed) {
      const row = el("label", "plugin-switch-row"); row.append(toggle(item), el("span", "", item.enabled ? "On" : "Off"));
      actions.append(row);
      if (!item.builtin) {
        const remove = el("button", "plugin-btn danger", "Uninstall"); remove.type = "button";
        remove.addEventListener("click", () => act("uninstall", item.id));
        actions.append(remove);
      }
    } else {
      const install = el("button", "plugin-btn primary", "Install"); install.type = "button";
      install.addEventListener("click", () => act("install", item.id));
      actions.append(install);
    }
    detail.append(actions);
  }

  function showDetail(id) { state.detailId = id; renderDetail(); view.classList.add("has-detail"); }
  function hideDetail() { state.detailId = null; if (detail) { detail.hidden = true; detail.replaceChildren(); } view?.classList.remove("has-detail"); }

  function open() {
    if (state.open) return;
    state.open = true;
    doc.body.classList.add("plugins-open");
    view.hidden = false;
    openButton.classList.add("selected");
    openButton.setAttribute("aria-current", "page");
    doc.querySelector(".mobile-drawer-backdrop")?.click();
    refresh(false);
    search.focus({ preventScroll: true });
  }

  function close() {
    if (!state.open) return;
    state.open = false;
    doc.body.classList.remove("plugins-open");
    view.hidden = true;
    hideDetail();
    openButton.classList.remove("selected");
    openButton.removeAttribute("aria-current");
  }

  function init() {
    view = doc.getElementById("pluginsView");
    openButton = doc.getElementById("openPlugins");
    if (!view || !openButton) return;
    grid = doc.getElementById("pluginsGrid"); status = doc.getElementById("pluginsStatus");
    chips = doc.getElementById("pluginsChips"); tabs = doc.getElementById("pluginsTabs");
    search = doc.getElementById("pluginsSearch"); detail = doc.getElementById("pluginDetail");
    openButton.addEventListener("click", () => (state.open ? close() : open()));
    tabs.addEventListener("click", event => {
      const tab = event.target.closest("[data-tab]");
      if (!tab) return;
      state.tab = tab.dataset.tab; state.category = "all"; hideDetail(); render();
    });
    search.addEventListener("input", () => { state.query = search.value; render(); });
    doc.addEventListener("keydown", event => {
      if (event.key !== "Escape" || !state.open) return;
      if (doc.querySelector(".agent-picker:not([hidden]), .command-palette:not([hidden])")) return;
      if (state.detailId) hideDetail(); else close();
    });
    // Leaving Plugins: any other sidebar destination, or the chat view changing underneath.
    doc.getElementById("mainSidebar")?.addEventListener("click", event => {
      const target = event.target.closest("button, a");
      if (!target || target.id === "openPlugins" || target.closest(".sidebar-bottom") || target.id === "sidebarToggle" || target.id === "sidebarCollapseBottom" || target.id === "sideSearchChats" || target.id === "sideSettings") return;
      close();
    }, true);
    const observer = new MutationObserver(() => close());
    ["welcome", "conversation"].forEach(id => { const node = doc.getElementById(id); if (node) observer.observe(node, { attributes: true, attributeFilter: ["hidden"] }); });
    doc.getElementById("homeButton")?.addEventListener("click", close);
    doc.getElementById("homeButtonMobile")?.addEventListener("click", close);
    doc.getElementById("newChatMobile")?.addEventListener("click", close);
    // Keep the composer's list of switched-on agents current without opening Plugins.
    refresh(true);
    doc.getElementById("agentPickerTrigger")?.addEventListener("click", () => refresh(true));
    render();
  }

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init); else init();
  return { TABS, CATEGORIES, filterItems, tabOf, permissionInfo, open, close };
});
