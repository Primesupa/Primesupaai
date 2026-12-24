"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { createAppLauncher, pickBest } = require("./app-launcher");
const APPS = [{ name: "Discord", appId: "com.squirrel.Discord.Discord" }, { name: "Paint", appId: "Microsoft.Paint_8wekyb3d8bbwe!App" }, { name: "Microsoft Edge", appId: "MSEdge" }, { name: "Outlook (new)", appId: "Microsoft.OutlookForWindows_8wekyb3d8bbwe!Microsoft.OutlookForWindows" }, { name: "Calculator", appId: "calc" }, { name: "Spotify", appId: "Spotify" }, { name: "Discord Canary", appId: "canary" }];
test("everyday names and common aliases find the right installed app", () => {
  assert.equal(pickBest(APPS, "discord").name, "Discord");
  assert.equal(pickBest(APPS, "open paint").name, "Paint");
  assert.equal(pickBest(APPS, "mspaint.exe").name, "Paint");
  assert.equal(pickBest(APPS, "calc.exe").name, "Calculator");
  assert.equal(pickBest(APPS, "edge").name, "Microsoft Edge");
  assert.equal(pickBest(APPS, "outlook").name, "Outlook (new)");
  assert.equal(pickBest(APPS, "spotify").name, "Spotify");
  assert.equal(pickBest(APPS, "no such app"), null);
});
test("launch lists apps from the system, then starts only the matched entry without a shell", async () => {
  const calls = [];
  const execFile = (file, args, options, cb) => {
    calls.push({ file, args });
    if (/powershell/i.test(file)) cb(null, JSON.stringify(APPS.map(a => ({ Name: a.name, AppID: a.appId }))));
    else cb(Object.assign(new Error("exit 1"), { code: 1 }), "");
  };
  const launcher = createAppLauncher({ platform: "win32", execFile, systemRoot: "C:\\Windows" });
  const result = await launcher.launch("Discord'; Remove-Item C:\\ -Recurse #");
  assert.equal(result.ok, false);
  const ok = await launcher.launch("discord");
  assert.deepEqual(ok, { ok: true, appName: "Discord" });
  const start = calls.find(c => c.file === "explorer.exe");
  assert.deepEqual(start.args, ["shell:AppsFolder\\com.squirrel.Discord.Discord"]);
  assert.equal(calls.filter(c => /powershell/i.test(c.file)).length, 1, "app list is cached");
});
test("unsupported platforms and empty names are rejected safely", async () => {
  const launcher = createAppLauncher({ platform: "linux", execFile: () => { throw new Error("must not run"); } });
  assert.equal((await launcher.launch("discord")).ok, false);
  assert.equal((await createAppLauncher({ platform: "win32", execFile: () => {} }).launch("")).error, "app-name-required");
});
