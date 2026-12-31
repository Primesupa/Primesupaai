"use strict";
// The composer's agent selector. Auto is the default; a manual choice stays until the person changes it.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PrimesupaAgents = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  const IDS = ["research", "coding", "computer", "planning", "security", "creative"];
  const NAMES = { auto: "Auto", research: "Research Agent", coding: "Coding Agent", computer: "Computer Agent", planning: "Planning Agent", security: "Security Agent", creative: "Creative Agent" };
  const KEY = "primesupa.agent.v1";
  const listeners = [];
  let selected = "auto";
  let available = null; // ids of agents that are switched on in Plugins; null until the server answers

  const normalize = value => (IDS.includes(value) ? value : "auto");
  const readStored = () => { try { return normalize(root.localStorage.getItem(KEY)); } catch (_) { return "auto"; } };
  const writeStored = value => { try { root.localStorage.setItem(KEY, value); } catch (_) { /* storage can be blocked */ } };
  const nameOf = id => NAMES[normalize(id)] || NAMES.auto;

  function current() {
    if (selected !== "auto" && available && !available.includes(selected)) return "auto";
    return selected;
  }

  function summaryText(info) {
    if (!info || typeof info !== "object") return "";
    const agents = Array.isArray(info.agents) ? info.agents.map(nameOf) : [];
    const parts = [];
    if (agents.length) parts.push((info.auto ? "Auto → " : "") + agents.join(" + "));
    if (Array.isArray(info.specialists) && info.specialists.length) parts.push("Specialists: " + info.specialists.join(", "));
    if (Array.isArray(info.skills) && info.skills.length) parts.push("Skills: " + info.skills.join(", "));
    return parts.join(" · ");
  }

  // Everything below needs a page.
  const doc = root.document;
  let trigger, picker, label, icon, options = [];

  function paint() {
    if (!trigger) return;
    const id = current();
    label.textContent = nameOf(id);
    trigger.dataset.agent = id;
    trigger.title = id === "auto" ? "Auto: Primesupa picks the right agent for each request" : nameOf(id) + " stays active until you change it";
    options.forEach(option => {
      const on = option.dataset.agent === id;
      option.classList.toggle("active", on);
      option.setAttribute("aria-selected", String(on));
      if (option.dataset.agent !== "auto") option.hidden = Boolean(available) && !available.includes(option.dataset.agent);
    });
    const source = options.find(option => option.dataset.agent === id)?.querySelector("svg");
    if (source && icon) icon.replaceChildren(source.cloneNode(true));
  }

  function close(returnFocus) {
    if (!picker || picker.hidden) return;
    picker.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    if (returnFocus) trigger.focus();
  }

  function choose(id) {
    selected = normalize(id);
    writeStored(selected);
    paint();
    listeners.forEach(listener => { try { listener(current()); } catch (_) { /* a listener must not break the picker */ } });
  }

  function setAvailable(ids) {
    available = Array.isArray(ids) ? ids.filter(id => IDS.includes(id)) : null;
    if (selected !== "auto" && available && !available.includes(selected)) choose("auto");
    else paint();
  }

  function annotate(article, info) {
    if (!article || !info || !doc) return;
    const text = summaryText(info);
    const desktopButton = doc.getElementById("supacactusButton");
    const canHandOff = info.handoff === "supacactus" && desktopButton && !desktopButton.hidden;
    if (!text && !canHandOff) return;
    const row = doc.createElement("div");
    row.className = "agent-trace";
    if (text) { const span = doc.createElement("span"); span.textContent = text; row.append(span); }
    if (canHandOff) {
      const open = doc.createElement("button");
      open.type = "button";
      open.className = "agent-trace-action";
      open.textContent = "Open Supacactus";
      open.title = "Supacactus controls your computer. Tell it the task there.";
      open.addEventListener("click", () => desktopButton.click());
      row.append(open);
    }
    article.append(row);
  }

  function init() {
    trigger = doc.getElementById("agentPickerTrigger");
    picker = doc.getElementById("agentPicker");
    if (!trigger || !picker) return;
    label = doc.getElementById("activeAgentLabel");
    icon = doc.getElementById("agentTriggerIcon");
    options = [...picker.querySelectorAll("[data-agent]")];
    selected = readStored();
    paint();
    trigger.addEventListener("click", () => {
      const opening = picker.hidden;
      picker.hidden = !opening;
      trigger.setAttribute("aria-expanded", String(opening));
      if (opening) (options.find(option => option.dataset.agent === current()) || options[0]).focus();
    });
    options.forEach(option => option.addEventListener("click", () => { choose(option.dataset.agent); close(true); }));
    picker.addEventListener("keydown", event => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const visible = options.filter(option => !option.hidden);
      const index = visible.indexOf(doc.activeElement);
      const next = visible[(index + (event.key === "ArrowDown" ? 1 : -1) + visible.length) % visible.length];
      if (next) { event.preventDefault(); next.focus(); }
    });
    doc.addEventListener("keydown", event => { if (event.key === "Escape") close(true); });
    doc.addEventListener("click", event => { if (!event.target.closest(".agent-picker-wrap")) close(false); });
    const more = doc.getElementById("agentPickerMore");
    if (more) more.addEventListener("click", event => { event.preventDefault(); close(false); doc.getElementById("openPlugins")?.click(); });
  }

  if (doc) { if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init); else init(); }

  return {
    IDS, NAMES, normalize, nameOf, summaryText,
    selected: current,
    choose, setAvailable, annotate,
    onChange(listener) { if (typeof listener === "function") listeners.push(listener); },
    _reset() { selected = "auto"; available = null; }
  };
});
