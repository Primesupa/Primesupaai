"use strict";

(() => {
  const status = document.querySelector("#status");
  const downloads = document.querySelector("#downloads");
  const checksums = document.querySelector("#checksums");
  const notes = document.querySelector("#notes");
  const versionLabels = [document.querySelector("#sideVersion"), document.querySelector("#metaVersion")];

  const detectOs = () => {
    const agent = String(navigator.userAgent || "").toLowerCase();
    if (agent.includes("windows")) return "windows";
    if (agent.includes("android")) return "";
    if (agent.includes("mac os") || agent.includes("macintosh")) return "mac";
    if (agent.includes("linux") || agent.includes("x11")) return "linux";
    return "";
  };

  const describe = name => {
    if (/\.exe$/i.test(name)) return { os: "windows", title: "Windows", sub: "Windows 10 and 11 · 64-bit", order: 0 };
    if (/mac-arm64\.dmg$/i.test(name)) return { os: "mac", title: "macOS", sub: "Apple Silicon (M1 and newer)", order: 1 };
    if (/mac-x64\.dmg$/i.test(name)) return { os: "mac", title: "macOS", sub: "Intel", order: 2 };
    if (/\.dmg$/i.test(name)) return { os: "mac", title: "macOS", sub: "Universal", order: 1 };
    if (/\.AppImage$/i.test(name)) return { os: "linux", title: "Linux", sub: "AppImage · 64-bit", order: 3 };
    return { os: "", title: "Desktop installer", sub: "", order: 9 };
  };

  const text = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = value;
    return node;
  };

  const makeCard = (name, recommended) => {
    const info = describe(name);
    const link = document.createElement("a");
    link.className = "dl-card" + (recommended ? " dl-card--recommended" : "");
    link.href = "/api/desktop/updates/" + encodeURIComponent(name);
    link.download = name;
    if (recommended) link.append(text("p", "dl-badge", "Recommended for your computer"));
    link.append(text("p", "dl-os", info.title));
    if (info.sub) link.append(text("p", "dl-sub", info.sub));
    link.append(text("p", "dl-file", name));
    link.append(text("span", "dl-action", "Download"));
    return link;
  };

  // Release notes arrive as GitHub-style markdown. Show them as plain, safe text: headings, bullets
  // and a "full changelog" link, without ever treating the notes as HTML.
  const GITHUB_URL = /^https:\/\/github\.com\/Primesupa\/Primesupaai\/[A-Za-z0-9_./#?=&%-]+$/;
  const cleanLine = line => line
    .replace(/\*\*/g, "")
    .replace(/\s+by\s+@[\w-]+\s+in\s+https?:\/\/\S+/i, "")
    .replace(/\s+in\s+https:\/\/github\.com\/\S+$/i, "")
    .trim();

  const renderNotes = body => {
    notes.replaceChildren();
    const lines = String(body || "").split(/\r?\n/);
    let list = null;
    let shown = 0;
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) { list = null; continue; }
      const full = line.match(/^\**Full Changelog\**:?\s*(https:\/\/\S+)/i);
      if (full) {
        list = null;
        if (GITHUB_URL.test(full[1])) {
          const paragraph = document.createElement("p");
          const anchor = document.createElement("a");
          anchor.href = full[1];
          anchor.target = "_blank";
          anchor.rel = "noopener noreferrer";
          anchor.textContent = "View the full list of changes on GitHub";
          paragraph.append(anchor);
          notes.append(paragraph);
        }
        continue;
      }
      const heading = line.match(/^#{1,4}\s+(.*)$/);
      if (heading) {
        list = null;
        notes.append(text("h3", "", cleanLine(heading[1])));
        shown++;
        continue;
      }
      const bullet = line.match(/^[*-]\s+(.*)$/);
      if (bullet) {
        if (!list) { list = document.createElement("ul"); notes.append(list); }
        list.append(text("li", "", cleanLine(bullet[1])));
        shown++;
        continue;
      }
      list = null;
      notes.append(text("p", "", cleanLine(line)));
      shown++;
    }
    if (!shown && !notes.childElementCount) notes.append(text("p", "", "No release notes were provided."));
  };

  async function loadRelease() {
    try {
      const response = await fetch("/api/desktop/updates/release.json", {
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" }
      });
      if (response.status === 401) {
        status.textContent = "Sign in to Primesupa, then reload this page to see the downloads.";
        return;
      }
      if (response.status === 503) {
        status.textContent = "Desktop downloads are not available on the service yet.";
        return;
      }
      if (!response.ok) throw new Error("Release metadata unavailable");
      const release = await response.json();
      const version = String(release.version || "—");
      for (const label of versionLabels) if (label) label.textContent = version;
      renderNotes(release.body);
      const assets = Array.isArray(release.assets) ? release.assets : [];
      const installers = assets
        .filter(name => /\.(exe|dmg|AppImage)$/i.test(name))
        .sort((a, b) => describe(a).order - describe(b).order || a.localeCompare(b));
      const mine = detectOs();
      const recommended = installers.find(name => describe(name).os === mine) || "";
      if (recommended) downloads.append(makeCard(recommended, true));
      for (const name of installers) if (name !== recommended) downloads.append(makeCard(name, false));
      const checksum = assets.find(name => name === "SHA256SUMS.txt");
      if (checksum) {
        const link = document.createElement("a");
        link.href = "/api/desktop/updates/" + encodeURIComponent(checksum);
        link.download = checksum;
        link.textContent = "Download SHA-256 checksums";
        checksums.append(link);
      }
      status.textContent = installers.length
        ? "Choose the installer for your operating system. Downloads use your signed-in Primesupa session."
        : "A desktop release exists, but it does not contain any recognized installers yet.";
    } catch {
      status.textContent = "Couldn't load the desktop downloads. Check your connection and try again.";
    }
  }

  loadRelease();
})();
