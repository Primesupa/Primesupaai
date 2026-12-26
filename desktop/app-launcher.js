"use strict";
// Finds an installed app by its everyday name ("discord", "paint", "outlook") and starts it.
// The list of apps comes from the operating system; model text is only ever used to pick one entry from that list
// and is never placed in a command, so nothing the model says can be executed.
const path = require("node:path");
const fs = require("node:fs");

function normalise(value) {
  return String(value || "").toLowerCase().normalize("NFKD").replace(/[\u00ae\u2122\u00a9]/g, "").replace(/\.exe$/, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
}
const ALIASES = Object.freeze({
  mspaint: "paint", calc: "calculator", notepad: "notepad", msedge: "microsoft edge", edge: "microsoft edge", chrome: "google chrome",
  "email": "mail", "e mail": "mail", explorer: "file explorer", files: "file explorer", "file manager": "file explorer",
  word: "word", excel: "excel", powerpoint: "powerpoint", teams: "teams", terminal: "windows terminal"
});
function score(appName, query) {
  const name = normalise(appName);
  if (!name || !query) return 0;
  if (name === query) return 100;
  if (name.startsWith(query + " ") || name.startsWith(query)) return 85;
  if (name.split(" ").includes(query)) return 75;
  if (name.includes(query)) return 60;
  const words = query.split(" ").filter(Boolean);
  if (words.length > 1 && words.every(word => name.includes(word))) return 55;
  return 0;
}
function pickBest(apps, rawQuery) {
  const base = normalise(rawQuery).replace(/^(?:open|launch|start|run)\s+/, "");
  if (!base) return null;
  const query = ALIASES[base] || base;
  let best = null;
  for (const app of apps) {
    const value = Math.max(score(app.name, query), query !== base ? score(app.name, base) : 0);
    if (value >= 55 && (!best || value > best.score || (value === best.score && !app.path && best.app.path) || (value === best.score && !app.path === !best.app.path && app.name.length < best.app.name.length))) best = { app, score: value };
  }
  return best ? best.app : null;
}

// Fixed script (no model text in it): installed apps plus the shortcuts on the Desktop and in the Start menu, which is where games from Steam and Epic live.
const LIST_SCRIPT = "$a = @(Get-StartApps | ForEach-Object { [pscustomobject]@{ Name = $_.Name; AppID = $_.AppID } }); " +
  "$dirs = @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('CommonDesktopDirectory'), [Environment]::GetFolderPath('Programs'), [Environment]::GetFolderPath('CommonPrograms')); " +
  "$f = @(foreach ($d in $dirs) { if ($d -and (Test-Path -LiteralPath $d)) { Get-ChildItem -LiteralPath $d -Recurse -Depth 2 -Include *.lnk,*.url -ErrorAction SilentlyContinue | ForEach-Object { [pscustomobject]@{ Name = $_.BaseName; Path = $_.FullName } } } }); " +
  "@($a) + @($f) | ConvertTo-Json -Compress";
const SKIP_SHORTCUT = /uninstall|readme|release notes|license|documentation|manual|website|support|help/i;

function createAppLauncher({ platform, execFile, systemRoot = process.env.SystemRoot || "", now = Date.now, cacheFile = "" }) {
  let cache = null, cachedAt = 0, refreshing = null;
  const powershell = systemRoot ? path.join(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe") : "powershell.exe";
  function run(file, args, options) {
    return new Promise(resolve => {
      try { execFile(file, args, options, (error, stdout) => resolve({ error, stdout: typeof stdout === "string" ? stdout : "" })); }
      catch (error) { resolve({ error, stdout: "" }); }
    });
  }
  // The last list is kept on disk, so the very first "open Spotify" after starting the app answers at once while a fresh list is built in the background.
  function loadDisk() {
    if (!cacheFile) return;
    try {
      const data = JSON.parse(fs.readFileSync(cacheFile, "utf8"));
      if (!Array.isArray(data)) return;
      const rows = data.filter(row => row && typeof row.name === "string" && ((typeof row.appId === "string" && row.appId.length < 400) || (typeof row.path === "string" && /\.(lnk|url)$/i.test(row.path) && row.path.length < 400))).slice(0, 4000)
        .map(row => (typeof row.appId === "string" ? { name: row.name.slice(0, 120), appId: row.appId } : { name: row.name.slice(0, 120), path: row.path }));
      if (rows.length) { cache = rows; cachedAt = 0; }
    } catch { /* no saved list yet */ }
  }
  async function build() {
    const { error, stdout } = await run(powershell, ["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", LIST_SCRIPT], { windowsHide: true, timeout: 20000, maxBuffer: 4 * 1024 * 1024, encoding: "utf8" });
    if (error || !stdout) return cache || [];
    let data;
    try { data = JSON.parse(stdout.replace(/^\uFEFF/, "").trim()); } catch { return cache || []; }
    const rows = (Array.isArray(data) ? data : [data]).filter(row => row && typeof row.Name === "string" && row.Name &&
      ((typeof row.AppID === "string" && row.AppID.length < 400) || (typeof row.Path === "string" && /\.(lnk|url)$/i.test(row.Path) && row.Path.length < 400 && !SKIP_SHORTCUT.test(row.Name))));
    // Installed apps come first, so an exact app wins over a shortcut with the same name.
    cache = rows.map(row => (typeof row.AppID === "string" ? { name: row.Name.slice(0, 120), appId: row.AppID } : { name: row.Name.slice(0, 120), path: row.Path }));
    cachedAt = now();
    if (cacheFile) { try { fs.writeFile(cacheFile, JSON.stringify(cache), () => {}); } catch { /* the list still works from memory */ } }
    return cache;
  }
  function refresh() {
    if (!refreshing) refreshing = build().finally(() => { refreshing = null; });
    return refreshing;
  }
  async function list() {
    if (platform !== "win32") return [];
    if (cache && now() - cachedAt < 300000) return cache;
    if (!cache) loadDisk();
    if (cache) { refresh().catch(() => {}); return cache; }
    return refresh();
  }
  async function launch(query) {
    const requested = String(query || "").trim().slice(0, 60);
    if (!requested) return { ok: false, error: "app-name-required" };
    if (platform === "darwin") {
      if (!/^[\p{L}\p{N} ._-]{1,60}$/u.test(requested)) return { ok: false, error: "app-not-found" };
      const { error } = await run("open", ["-a", requested], { timeout: 8000 });
      return error ? { ok: false, error: "app-not-found" } : { ok: true, appName: requested };
    }
    if (platform !== "win32") return { ok: false, error: "unsupported-platform" };
    const apps = await list();
    if (!apps.length) return { ok: false, error: "app-list-unavailable" };
    const match = pickBest(apps, requested);
    if (!match) return { ok: false, error: "app-not-found" };
    // explorer.exe returns a non-zero exit code even when it launches the app, so only a failure to start counts.
    const { error } = await run("explorer.exe", [match.path ? match.path : "shell:AppsFolder\\" + match.appId], { windowsHide: true, timeout: 8000 });
    if (error && error.code === "ENOENT") return { ok: false, error: "launch-failed" };
    return { ok: true, appName: match.name };
  }
  return Object.freeze({ list, launch, pickBest });
}
module.exports = { createAppLauncher, pickBest, normalise };
