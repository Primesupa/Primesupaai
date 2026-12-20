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

  // Turns release-note text into a short bullet list using DOM text nodes only (never markup).
  function renderNotes(container, text) {
    container.replaceChildren();
    const lines = String(text || "").split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const items = [];
    for (const raw of lines) {
      if (/^\*\*?full changelog/i.test(raw) || /^full changelog/i.test(raw)) continue;
      if (/^#{1,6}\s/.test(raw)) {
        const heading = raw.replace(/^#{1,6}\s+/, "").replace(/\*\*/g, "");
        if (/^what'?s changed$/i.test(heading)) continue;
        const label = document.createElement("p");
        label.textContent = heading;
        container.appendChild(label);
        continue;
      }
      const cleaned = raw.replace(/^[-*•]\s+/, "").replace(/\*\*/g, "").replace(/\s+by @\S+.*$/i, "").replace(/https?:\/\/\S+/g, "").trim();
      if (cleaned) items.push(cleaned);
    }
    if (!items.length) { container.textContent = "Improvements and maintenance updates."; return; }
    const list = document.createElement("ul");
    for (const item of items.slice(0, 12)) {
      const li = document.createElement("li");
      li.textContent = item;
      list.appendChild(li);
    }
    container.appendChild(list);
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
