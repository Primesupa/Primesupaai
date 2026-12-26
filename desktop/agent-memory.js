"use strict";
// Supacactus memory: a short list of what it recently did for the person, kept only on this computer.
// It is encrypted with the system's own key store when one is available. Typed text, passwords and screen contents are never stored.
const fs = require("node:fs");
const path = require("node:path");

const MAX_ENTRIES = 30;
const MAX_TEXT = 120;

function clean(text) {
  // eslint-disable-next-line no-control-regex
  return String(text || "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_TEXT);
}

function createAgentMemory({ filePath, safeStorage = null }) {
  let entries = [];
  const canEncrypt = () => { try { return Boolean(safeStorage && safeStorage.isEncryptionAvailable()); } catch { return false; } };
  function load() {
    try {
      const raw = fs.readFileSync(filePath, "utf8");
      const json = raw.startsWith("enc:") ? safeStorage.decryptString(Buffer.from(raw.slice(4), "base64")) : raw.startsWith("plain:") ? raw.slice(6) : "";
      const data = JSON.parse(json);
      entries = (Array.isArray(data) ? data : []).filter(item => item && Number.isFinite(item.t) && typeof item.text === "string").slice(0, MAX_ENTRIES).map(item => ({ t: item.t, text: clean(item.text) }));
    } catch { entries = []; }
  }
  function persist() {
    try {
      const json = JSON.stringify(entries);
      const body = canEncrypt() ? "enc:" + safeStorage.encryptString(json).toString("base64") : "plain:" + json;
      fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
      const temporary = filePath + ".tmp";
      fs.writeFileSync(temporary, body, { encoding: "utf8", mode: 0o600 });
      fs.renameSync(temporary, filePath);
    } catch { /* memory is a convenience; never break an action over it */ }
  }
  load();
  return Object.freeze({
    add(text, now = Date.now()) {
      const value = clean(text);
      if (!value || (entries[0] && entries[0].text === value)) return;
      entries.unshift({ t: now, text: value });
      entries = entries.slice(0, MAX_ENTRIES);
      persist();
    },
    summary(now = Date.now(), limit = 12) {
      return entries.slice(0, limit).map(item => {
        const minutes = Math.max(0, Math.round((now - item.t) / 60000));
        const when = minutes < 1 ? "just now" : minutes < 60 ? minutes + " min ago" : minutes < 1440 ? Math.round(minutes / 60) + " h ago" : Math.round(minutes / 1440) + " d ago";
        return "- " + when + ": " + item.text;
      }).join("\n");
    },
    count: () => entries.length,
    clear() { entries = []; try { fs.rmSync(filePath, { force: true }); } catch { /* already gone */ } return { ok: true }; }
  });
}

module.exports = { createAgentMemory, MAX_ENTRIES, MAX_TEXT };
