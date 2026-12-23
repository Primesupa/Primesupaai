"use strict";

const fs = require("node:fs");
const path = require("node:path");

const KEYS = Object.freeze(["screenRecording", "accessibility", "microphone", "controlMode"]);

function createAgentPermissionService({ platform, systemPreferences = {}, filePath, now = Date.now }) {
  let records = Object.create(null);

  function load() {
    try {
      const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
      if (raw && raw.version === 1 && raw.permissions && typeof raw.permissions === "object") {
        for (const key of KEYS) {
          const value = raw.permissions[key];
          if (value && Number.isFinite(value.consentedAt)) records[key] = { consentedAt: value.consentedAt };
        }
      }
    } catch { /* a fresh install has no permission ledger */ }
  }

  function persist() {
    fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
    const temporary = filePath + ".tmp";
    fs.writeFileSync(temporary, JSON.stringify({ version: 1, permissions: records }), { encoding: "utf8", mode: 0o600 });
    fs.renameSync(temporary, filePath);
  }

  function isGranted(key) {
    return KEYS.includes(key) && Boolean(records[key]);
  }

  function osStatus(key) {
    if (platform !== "darwin") {
      if (key === "accessibility") return platform === "win32" ? "native-helper-unavailable" : "unsupported";
      return "managed-by-app";
    }
    try {
      if (key === "accessibility") return systemPreferences.isTrustedAccessibilityClient(false) ? "granted" : "not-granted";
      if (key === "screenRecording" || key === "microphone") return systemPreferences.getMediaAccessStatus(key === "screenRecording" ? "screen" : "microphone");
    } catch { return "unknown"; }
    return "unknown";
  }

  function status() {
    const permissions = {};
    for (const key of KEYS) {
      const os = osStatus(key);
      const supported = key !== "accessibility" || platform === "darwin";
      const consented = isGranted(key);
      const osReady = key === "accessibility" ? os === "granted"
        : (platform !== "darwin" || os === "granted");
      const ready = supported && consented && osReady && (key !== "controlMode" || permissions.accessibility?.ready === true);
      permissions[key] = { consented, os, supported, ready, consentedAt: records[key]?.consentedAt || null };
    }
    return { ok: true, permissions };
  }

  async function grant(key) {
    if (!KEYS.includes(key)) return { ok: false, error: "unknown-permission" };
    if (key === "accessibility") {
      if (platform === "win32") return { ok: false, error: "native-helper-unavailable" };
      if (platform !== "darwin") return { ok: false, error: "unsupported-platform" };
      let trusted = false;
      try { trusted = Boolean(systemPreferences.isTrustedAccessibilityClient(true)); } catch { /* OS API unavailable */ }
      if (!trusted) return { ok: false, error: "os-permission-required" };
    }
    if (key === "controlMode" && !status().permissions.accessibility.ready) {
      return { ok: false, error: "accessibility-required" };
    }
    if (key === "microphone" && platform === "darwin") {
      let allowed = false;
      try { allowed = await systemPreferences.askForMediaAccess("microphone"); } catch { /* OS denied or unavailable */ }
      if (!allowed) return { ok: false, error: "os-permission-denied" };
    }
    records[key] = { consentedAt: now() };
    persist();
    const needsOsPermission = platform === "darwin" && (key === "screenRecording" && osStatus(key) !== "granted");
    return { ok: true, needsOsPermission, permissions: status().permissions };
  }

  function revoke(key) {
    if (!KEYS.includes(key)) return { ok: false, error: "unknown-permission" };
    delete records[key];
    if (key === "accessibility") delete records.controlMode;
    if (key === "screenRecording") delete records.controlMode;
    persist();
    return { ok: true, permissions: status().permissions };
  }

  load();
  return Object.freeze({ status, grant, revoke, isGranted, KEYS });
}

module.exports = { createAgentPermissionService, KEYS };
