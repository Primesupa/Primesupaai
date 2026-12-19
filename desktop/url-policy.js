"use strict";

// Pure navigation and permission policy for the desktop shell. No Electron imports, so it is unit-testable.
const DEFAULT_APP_URL = "https://uml-studio-6lko.onrender.com";

// Hosts allowed to load inside the app window for sign-in only.
const AUTH_HOSTS = ["accounts.google.com", "github.com", "discord.com"];

function parse(value) {
  try { return new URL(String(value)); } catch { return null; }
}

function resolveAppUrl(envValue) {
  const parsed = parse(envValue || DEFAULT_APP_URL);
  if (!parsed) return DEFAULT_APP_URL;
  const local = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (parsed.protocol === "https:" || (parsed.protocol === "http:" && local)) return parsed.origin;
  return DEFAULT_APP_URL;
}

function isAuthHost(hostname) {
  return AUTH_HOSTS.some(host => hostname === host || hostname.endsWith("." + host));
}

// Returns "app" | "auth" | "external" | "block".
function classifyUrl(value, appOrigin) {
  const url = parse(value);
  if (!url) return "block";
  if (url.origin === appOrigin) return "app";
  if (url.protocol === "https:" && isAuthHost(url.hostname)) return "auth";
  if (url.protocol === "https:" || url.protocol === "mailto:") return "external";
  return "block";
}

function isPermissionAllowed(permission, requestingUrl, appOrigin, details) {
  const url = parse(requestingUrl);
  if (!url || url.origin !== appOrigin) return false;
  if (permission === "clipboard-sanitized-write") return true;
  if (permission === "media") {
    const types = (details && details.mediaTypes) || [];
    return types.length > 0 && types.every(type => type === "audio");
  }
  return false;
}

module.exports = { DEFAULT_APP_URL, AUTH_HOSTS, resolveAppUrl, classifyUrl, isPermissionAllowed };
