"use strict";

(() => {
  const api = window.primesupaUpdater;
  const heading = document.querySelector("#heading");
  const version = document.querySelector("#version");
  const status = document.querySelector("#status");
  const message = document.querySelector("#message");
  const notes = document.querySelector("#notes");
  const progressArea = document.querySelector("#progressArea");
  const progressFill = document.querySelector("#progressFill");
  const progressLabel = document.querySelector("#progressLabel");
  const primary = document.querySelector("#primaryButton");
  const later = document.querySelector("#laterButton");

  if (!api) {
    status.textContent = "The updater interface is unavailable.";
    primary.disabled = true;
    return;
  }

  // Turns release-note text into headline, intro and tagged sections (New / Improved / Fixed).
  // Only DOM text nodes are used, never markup, so release text cannot inject anything.
  function parseInline(text) {
    const clean = String(text || "").replace(/https?:\/\/\S+/g, "").replace(/\s+by @\S+.*$/i, "").trim();
    const match = clean.match(/^\*\*(.+?)\*\*\s*(?:[—–-]\s*)?(.*)$/);
    return match ? { title: match[1].trim(), body: match[2].trim() } : { title: "", body: clean.replace(/\*\*/g, "") };
  }
  function renderNotes(container, text) {
    container.replaceChildren();
    const lines = String(text || "").split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    let lead = "", intro = [], current = null;
    const sections = [];
    for (const raw of lines) {
      if (/^\**full changelog/i.test(raw)) continue;
      const h2 = raw.match(/^##\s+(.*)$/), h3 = raw.match(/^#{3,6}\s+(.*)$/);
      if (h2 && !h3) {
        const title = h2[1].replace(/\*\*/g, "").trim();
        if (/^what'?s changed$/i.test(title)) { current = { name: "Changes", items: [] }; sections.push(current); } else if (!lead) lead = title;
        continue;
      }
      if (h3) { current = { name: h3[1].replace(/\*\*/g, "").trim(), items: [] }; sections.push(current); continue; }
      const bullet = raw.match(/^[-*•]\s+(.*)$/);
      if (bullet) {
        if (!current) { current = { name: "Changes", items: [] }; sections.push(current); }
        current.items.push(parseInline(bullet[1]));
      } else if (!current) intro.push(raw.replace(/\*\*/g, ""));
    }
    const filled = sections.filter(section => section.items.length);
    if (!filled.length && !lead && !intro.length) { container.textContent = "Improvements and maintenance updates."; return; }
    if (lead) { const p = document.createElement("p"); p.className = "lead"; p.textContent = lead; container.appendChild(p); }
    if (intro.length) { const p = document.createElement("p"); p.className = "intro"; p.textContent = intro.join(" "); container.appendChild(p); }
    for (const section of filled) {
      const box = document.createElement("section");
      const tag = document.createElement("span");
      const kind = /^new/i.test(section.name) ? "new" : /^improv/i.test(section.name) ? "improved" : /^fix/i.test(section.name) ? "fixed" : "";
      tag.className = "tag" + (kind ? " " + kind : "");
      tag.textContent = section.name;
      const list = document.createElement("ul");
      for (const item of section.items.slice(0, 14)) {
        const li = document.createElement("li");
        if (item.title) { const strong = document.createElement("strong"); strong.textContent = item.title; li.appendChild(strong); }
        if (item.body) { const span = document.createElement("span"); span.textContent = item.body; li.appendChild(span); }
        list.appendChild(li);
      }
      box.append(tag, list);
      container.appendChild(box);
    }
  }

  function render(state) {
    const current = state.currentVersion ? "Current version " + state.currentVersion : "";
    version.textContent = state.version ? (state.currentVersion ? state.currentVersion + "  →  " + state.version : "Version " + state.version) : current;
    renderNotes(notes, state.notes);
    message.textContent = state.message || "";
    progressArea.hidden = state.status !== "downloading";
    progressFill.style.width = Math.max(0, Math.min(100, Number(state.progress) || 0)) + "%";
    progressLabel.textContent = Math.round(Number(state.progress) || 0) + "%";

    if (state.status === "downloading") {
      heading.textContent = "Downloading your update";
      status.textContent = "Please keep Primesupa open while the update downloads.";
      primary.textContent = "Downloading…";
      primary.disabled = true;
      later.textContent = "Hide";
    } else if (state.status === "downloaded") {
      heading.textContent = "Your update is ready";
      status.textContent = "Restart Primesupa to finish installing version " + (state.version || "") + ".";
      primary.textContent = "Restart and install";
      primary.disabled = false;
      later.textContent = "Later";
    } else if (state.status === "manual") {
      heading.textContent = "A new version is available";
      status.textContent = "Download the private macOS installer, then replace the app in Applications.";
      primary.textContent = "Download installer";
      primary.disabled = false;
      later.textContent = "Later";
    } else if (state.status === "manual-downloaded") {
      heading.textContent = "Your installer is ready";
      status.textContent = "Open the disk image and drag Primesupa to Applications.";
      primary.textContent = "Open installer";
      primary.disabled = false;
      later.textContent = "Later";
    } else if (state.status === "error") {
      heading.textContent = "The update couldn't finish";
      status.textContent = "Your current Primesupa installation is unchanged.";
      primary.textContent = "Close";
      primary.disabled = false;
      later.textContent = "Later";
    } else {
      heading.textContent = "A new version is available";
      status.textContent = "Review what's new, then choose when to update.";
      primary.textContent = "Update now";
      primary.disabled = false;
      later.textContent = "Later";
    }
  }

  api.onState(render);
  primary.addEventListener("click", async () => {
    if (primary.textContent === "Close") {
      api.close();
      return;
    }
    primary.disabled = true;
    if (primary.textContent === "Restart and install") {
      await api.install();
      return;
    }
    if (primary.textContent === "Download installer" || primary.textContent === "Open installer") {
      await api.openRelease();
      return;
    }
    await api.download();
  });
  later.addEventListener("click", () => api.close());
})();
