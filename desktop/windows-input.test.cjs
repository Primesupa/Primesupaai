"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const { createInputService, validate, parseKeys } = require("./windows-input");

test("input validation accepts only well-formed mouse, keyboard and window operations", () => {
  assert.deepEqual(validate({ t: "click", x: 10.4, y: 20, button: "right", count: 2 }), { t: "click", x: 10, y: 20, button: "right", count: 2 });
  assert.equal(validate({ t: "click", x: "1", y: 2 }), null);
  assert.equal(validate({ t: "drag", points: [{ x: 1, y: 1 }] }), null);
  assert.equal(validate({ t: "drag", points: Array.from({ length: 81 }, () => ({ x: 1, y: 1 })) }), null);
  assert.equal(validate({ t: "scroll", x: 1, y: 1, direction: "sideways" }), null);
  assert.equal(validate({ t: "scroll", x: 1, y: 1, direction: "down", amount: 99 }).amount, 15);
  assert.equal(validate({ t: "type", text: "a\u0007b" }), null);
  assert.equal(validate({ t: "type", text: "x".repeat(1001) }), null);
  assert.deepEqual(validate({ t: "type", text: "hello\nworld" }), { t: "type", text: "hello\nworld" });
  assert.equal(validate({ t: "close", handle: 0 }), null);
  assert.equal(validate({ t: "format-disk" }), null);
});

test("shortcut parser allows only ctrl, alt and shift with known keys", () => {
  assert.deepEqual(parseKeys("ctrl+l"), { t: "keys", mods: [0x11], vk: 0x4c });
  assert.equal(parseKeys("win+r"), null);
  assert.equal(parseKeys("ctrl+;"), null);
  assert.equal(parseKeys("pagedown").vk, 0x22);
  assert.equal(parseKeys(""), null);
});

test("input service passes validated operations as base64 to a fixed script and never on non-Windows", async () => {
  const calls = [];
  const exec = (file, args, options, cb) => { calls.push({ file, args }); cb(null, '{"ok":true}'); return { kill() {} }; };
  const mac = createInputService({ platform: "darwin", helperPath: "x", execFile: exec, existsSync: () => true });
  assert.equal((await mac.run([{ t: "wait", ms: 1 }])).error, "unsupported-platform");
  const win = createInputService({ platform: "win32", helperPath: "C:\\h.ps1", execFile: exec, existsSync: () => true, systemRoot: "C:\\Windows" });
  assert.equal((await win.run([{ t: "type", text: "'; calc; '" }])).ok, true);
  const encoded = calls[0].args[calls[0].args.indexOf("-OpsJsonBase64") + 1];
  assert.equal(JSON.parse(Buffer.from(encoded, "base64").toString()).at(0).text, "'; calc; '");
  assert.ok(!calls[0].args.some(arg => arg.includes("calc;")));
  assert.equal((await win.run([{ t: "nope" }])).error, "invalid-input");
});

test("the helper script is fixed, blocks password fields and uses no dynamic evaluation", () => {
  const script = fs.readFileSync(path.join(__dirname, "windows-input.ps1"), "utf8");
  assert.match(script, /IsPassword/);
  assert.match(script, /SetProcessDPIAware/);
  assert.doesNotMatch(script, /Invoke-Expression|\biex\b|Start-Process/i);
});
