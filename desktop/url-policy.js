"use strict";

// Pure navigation and permission policy for the desktop shell. No Electron imports, so it is unit-testable.
const DEFAULT_APP_URL = "https://primesupa.onrender.com";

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

const DEEP_LINK_SCHEME = "primesupa:";
const START_SIGN_IN_URL = "primesupa://start-signin";
const TOKEN_43 = /^[A-Za-z0-9_-]{43}$/;
const STATE_TOKEN = /^[A-Za-z0-9_-]{22}$/;

// True when a page asks the shell to begin a browser sign-in.
function isStartSignInUrl(value) {
  const url = parse(value);
  return Boolean(url) && url.protocol === DEEP_LINK_SCHEME && url.hostname === "start-signin";
}

const SIGN_IN_PROVIDERS = Object.freeze(["google", "github", "discord", "email"]);

// Reads the optional ?provider= from primesupa://start-signin; anything unknown means "let the user choose".
function parseStartSignIn(value) {
  if (!isStartSignInUrl(value)) return null;
  const provider = (parse(value).searchParams.get("provider") || "").toLowerCase();
  return { provider: SIGN_IN_PROVIDERS.includes(provider) ? provider : "" };
}

// Parses primesupa://signin?code=...&state=... and returns { code, state }, or null when anything is off.
function parseSignInLink(value) {
  const url = parse(value);
  if (!url || url.protocol !== DEEP_LINK_SCHEME || url.hostname !== "signin") return null;
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  if (!TOKEN_43.test(code) || !STATE_TOKEN.test(state)) return null;
  return { code, state };
}

module.exports = { DEFAULT_APP_URL, AUTH_HOSTS, DEEP_LINK_SCHEME, START_SIGN_IN_URL, TOKEN_43, STATE_TOKEN, resolveAppUrl, classifyUrl, isPermissionAllowed, isStartSignInUrl, parseStartSignIn, SIGN_IN_PROVIDERS, parseSignInLink };
