"use strict";

(() => {
  const status = document.querySelector("#status");
  const version = document.querySelector("#version");
  const downloads = document.querySelector("#downloads");
  const checksums = document.querySelector("#checksums");
  const notes = document.querySelector("#notes");

  const makeLink = (name, label) => {
    const link = document.createElement("a");
    link.href = "/api/desktop/updates/" + encodeURIComponent(name);
    link.download = name;
    link.textContent = label;
    const filename = document.createElement("small");
    filename.textContent = name;
    link.append(filename);
    return link;
  };

  async function loadRelease() {
    try {
      const response = await fetch("/api/desktop/updates/release.json", {
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" }
      });
      if (response.status === 401) {
        status.textContent = "Sign in to Primesupa, then reload this page to access private installers.";
        return;
      }
      if (response.status === 503) {
        status.textContent = "Private desktop downloads are not configured on the service yet.";
        return;
      }
      if (!response.ok) throw new Error("Release metadata unavailable");
      const release = await response.json();
      version.textContent = "Version " + String(release.version || "—");
      notes.textContent = String(release.body || "No release notes were provided.");
      const assets = Array.isArray(release.assets) ? release.assets : [];
      const installers = assets.filter(name => /\.(exe|dmg|AppImage)$/i.test(name));
      const ordered = installers.slice().sort((a, b) => a.localeCompare(b));
      for (const name of ordered) {
        let label = "Desktop installer";
        if (/\.exe$/i.test(name)) label = "Windows · 64-bit";
        else if (/mac-arm64\.dmg$/i.test(name)) label = "macOS · Apple Silicon";
        else if (/mac-x64\.dmg$/i.test(name)) label = "macOS · Intel";
        else if (/\.AppImage$/i.test(name)) label = "Linux · 64-bit";
        const item = document.createElement("li");
        item.append(makeLink(name, label));
        downloads.append(item);
      }
      const checksum = assets.find(name => name === "SHA256SUMS.txt");
      if (checksum) {
        const link = document.createElement("a");
        link.href = "/api/desktop/updates/" + encodeURIComponent(checksum);
        link.download = checksum;
        link.textContent = "Download SHA-256 checksums";
        checksums.append(link);
      }
      status.textContent = ordered.length
        ? "Choose the installer for your operating system. Downloads are delivered over your signed-in Primesupa session."
        : "A desktop release exists, but it does not contain any recognized installers yet.";
    } catch {
      status.textContent = "Couldn't load desktop downloads. Check your connection and try again.";
    }
  }

  loadRelease();
})();
