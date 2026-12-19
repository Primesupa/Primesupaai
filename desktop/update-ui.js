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

  function render(state) {
    const current = state.currentVersion ? "Current version " + state.currentVersion : "";
    version.textContent = state.version ? "Primesupa " + state.version + (current ? " · " + current : "") : current;
    notes.textContent = state.notes || "This release contains Primesupa improvements and maintenance updates.";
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
