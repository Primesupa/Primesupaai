"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { createAgentPermissionService } = require("./agent-permissions");

async function fixture(t, platform = "win32", systemPreferences = {}, accessibilityHelperAvailable = false) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "primesupa-permissions-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const filePath = path.join(dir, "permissions.json");
  const service = createAgentPermissionService({ platform, systemPreferences, filePath, now: () => 123456, accessibilityHelperAvailable });
  return { service, filePath };
}

test("permissions start denied and are never inferred from app installation", async t => {
  const { service } = await fixture(t);
  const state = service.status().permissions;
  for (const key of ["screenRecording", "accessibility", "microphone", "controlMode"]) {
    assert.equal(state[key].consented, false);
  }
  assert.equal(state.screenRecording.ready, false);
  assert.equal(state.controlMode.ready, false);
});

test("explicit app consent persists locally and can be revoked", async t => {
  const { service, filePath } = await fixture(t);
  assert.equal((await service.grant("screenRecording")).ok, true);
  assert.equal(service.isGranted("screenRecording"), true);
  const restored = createAgentPermissionService({ platform: "win32", filePath });
  assert.equal(restored.isGranted("screenRecording"), true);
  assert.equal(restored.revoke("screenRecording").ok, true);
  assert.equal(restored.isGranted("screenRecording"), false);
});

test("Windows Accessibility becomes available only when the packaged UI Automation helper exists", async t => {
  const missing = await fixture(t, "win32");
  assert.equal(missing.service.status().permissions.accessibility.supported, false);
  assert.equal((await missing.service.grant("accessibility")).error, "native-helper-unavailable");
  const ready = await fixture(t, "win32", {}, true);
  assert.equal(ready.service.status().permissions.accessibility.supported, true);
  assert.equal((await ready.service.grant("accessibility")).ok, true);
  assert.equal(ready.service.status().permissions.accessibility.ready, true);
  assert.equal((await ready.service.grant("controlMode")).ok, true);
  assert.equal(ready.service.status().permissions.controlMode.ready, false, "perception does not enable input control");
});

test("macOS Accessibility requires the real OS trust state", async t => {
  let trusted = false;
  const { service } = await fixture(t, "darwin", {
    isTrustedAccessibilityClient: prompt => { if (prompt) assert.equal(prompt, true); return trusted; },
    getMediaAccessStatus: type => type === "microphone" ? "granted" : "not-determined"
  });
  assert.equal((await service.grant("accessibility")).error, "os-permission-required");
  trusted = true;
  assert.equal((await service.grant("accessibility")).ok, true);
  assert.equal((await service.grant("controlMode")).ok, true);
  service.revoke("accessibility");
  assert.equal(service.isGranted("controlMode"), true, "Control Mode consent is separate from OS permission");
  assert.equal(service.status().permissions.controlMode.ready, false);
});

test("macOS microphone grant must be accepted by the OS", async t => {
  let asked = 0;
  const { service } = await fixture(t, "darwin", {
    askForMediaAccess: async type => { asked++; assert.equal(type, "microphone"); return false; },
    getMediaAccessStatus: () => "denied"
  });
  assert.equal((await service.grant("microphone")).error, "os-permission-denied");
  assert.equal(asked, 1);
  assert.equal(service.isGranted("microphone"), false);
});

test("screen recording consent is explicit and reports the separate macOS OS gate", async t => {
  const { service } = await fixture(t, "darwin", { getMediaAccessStatus: () => "not-determined" });
  const result = await service.grant("screenRecording");
  assert.equal(result.ok, true);
  assert.equal(result.needsOsPermission, true);
  assert.equal(service.status().permissions.screenRecording.ready, false);
});

test("Control Mode consent alone never authorizes native input without an executor", async t => { const { service } = await fixture(t, "win32"); assert.equal((await service.grant("controlMode")).ok, true); assert.equal(service.status().permissions.controlMode.consented, true); assert.equal(service.status().permissions.controlMode.ready, false); });
