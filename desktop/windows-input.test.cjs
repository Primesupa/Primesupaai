"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const { createInputService, validate, parseKeys, shapePoints, densify } = require("./windows-input");

test("input validation accepts only well-formed mouse, keyboard and window operations", () => {
  assert.deepEqual(validate({ t: "click", x: 10.4, y: 20, button: "right", count: 2 }), { t: "click", x: 10, y: 20, button: "right", count: 2, restore: false, bg: false });
  assert.equal(validate({ t: "click", x: "1", y: 2 }), null);
  assert.equal(validate({ t: "drag", points: [{ x: 1, y: 1 }] }), null);
  assert.equal(validate({ t: "drag", points: Array.from({ length: 601 }, () => ({ x: 1, y: 1 })) }), null);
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
  assert.equal(parseKeys("windows+x"), null);
  assert.equal(parseKeys("win+l"), null);
  assert.deepEqual(parseKeys("win+up").mods, [0x5b]);
  assert.equal(parseKeys("win").vk, 0x5b);
  assert.equal(parseKeys("alt+tab").vk, 9);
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

test("shapes are drawn as dense closed outlines, long text is pasted, and keys can be held", async () => {
  const circle = shapePoints("circle", 500, 500, 200, 200);
  assert.ok(circle.length >= 60 && circle.length <= 80);
  assert.deepEqual(circle[0], circle[circle.length - 1]);
  assert.ok(circle.every(point => point.x >= 0 && point.x <= 1000 && point.y >= 0 && point.y <= 1000));
  assert.equal(shapePoints("blob", 1, 1, 1, 1), null);
  assert.ok(shapePoints("star", 500, 500, 200, 200).length > 20);
  assert.ok(densify([{ x: 0, y: 0 }, { x: 400, y: 0 }]).length > 4);
  assert.equal(validate({ t: "hold", key: "w", ms: 99999 }).ms, 5000);
  assert.equal(validate({ t: "hold", key: "ctrl+w", ms: 100 }), null);
  const sent = [];
  const exec = (file, args, options, cb) => { sent.push(args[args.indexOf("-OpsJsonBase64") + 1]); cb(null, '{"ok":true}'); return { kill() {} }; };
  const win = createInputService({ platform: "win32", helperPath: "C:\\h.ps1", execFile: exec, existsSync: () => true, systemRoot: "C:\\Windows" });
  await win.run([{ t: "type", text: "print('hello world')" }]);
  await win.run([{ t: "type", text: "ab" }]);
  assert.equal(JSON.parse(Buffer.from(sent[0], "base64").toString())[0].t, "paste");
  assert.equal(JSON.parse(Buffer.from(sent[1], "base64").toString())[0].t, "type");
});

test("the helper script keeps one PowerShell process alive instead of starting one per action", () => {
  const script = fs.readFileSync(path.join(__dirname, "windows-input.ps1"), "utf8");
  assert.match(script, /\[switch\]\$Server/);
  assert.match(script, /ReadLine\(\)/);
  assert.match(script, /ScanKey/);
  assert.doesNotMatch(script, /\$home\b/i);
});

test("if the persistent helper never answers, actions fall back to one process per action", async () => {
  const { EventEmitter } = require("node:events");
  const spawnBroken = () => { const child = new EventEmitter(); child.stdout = new EventEmitter(); child.stdout.setEncoding = () => {}; child.stdin = { write() {} }; child.kill = () => { child.killed = true; setImmediate(() => child.emit("exit")); }; setImmediate(() => child.emit("exit")); return child; };
  let oneShot = 0;
  const exec = (file, args, options, cb) => { oneShot++; cb(null, '{"ok":true}'); return { kill() {} }; };
  const win = createInputService({ platform: "win32", helperPath: "C:\\h.ps1", execFile: exec, spawn: spawnBroken, existsSync: () => true, systemRoot: "C:\\Windows" });
  assert.equal((await win.run([{ t: "wait", ms: 1 }])).ok, true);
  assert.equal((await win.run([{ t: "wait", ms: 1 }])).ok, true);
  assert.equal(oneShot, 2);
});

test("mouse speed from settings is stamped on pointer actions only", async () => {
  const seen = [];
  const execFile = (file, args, options, done) => { seen.push(Buffer.from(args[args.length - 1], "base64").toString("utf8")); done(null, '{"ok":true}'); return { kill() {} }; };
  const service = createInputService({ platform: "win32", helperPath: "x.ps1", execFile, existsSync: () => true, getSpeed: () => "fast" });
  await service.run([{ t: "click", x: 1, y: 2 }, { t: "keys", keys: "ctrl+c" }]);
  const ops = JSON.parse(seen[0]);
  assert.equal(ops[0].speed, "fast");
  assert.equal(ops[1].speed, undefined);
  const odd = createInputService({ platform: "win32", helperPath: "x.ps1", execFile, existsSync: () => true, getSpeed: () => "warp" });
  await odd.run([{ t: "scroll", x: 1, y: 2, direction: "down" }]);
  assert.equal(JSON.parse(seen[1])[0].speed, "default");
});

test("game sequences validate: keys held together, bounded steps, and a 12 second ceiling", () => {
  const ok = validate({ t: "seq", steps: [{ keys: ["w", "shift"], ms: 800, dx: 40, dy: -5 }, { keys: ["w"], ms: 500, button: "left" }] });
  assert.equal(ok.t, "seq");
  assert.deepEqual(ok.steps[0].vks, [0x57, 0x10]);
  assert.equal(ok.steps[0].dx, 40);
  assert.equal(ok.steps[1].btn, "left");
  assert.equal(validate({ t: "seq", steps: [{ keys: ["ctrl+w"], ms: 100 }] }), null);
  assert.equal(validate({ t: "seq", steps: [{ keys: ["a", "b", "c", "d", "e"], ms: 100 }] }), null);
  assert.equal(validate({ t: "seq", steps: [] }), null);
  assert.equal(validate({ t: "seq", steps: Array.from({ length: 5 }, () => ({ keys: ["w"], ms: 3000 })) }), null);
  assert.equal(validate({ t: "seq", steps: [{ keys: ["w"], ms: 99999 }] }).steps[0].ms, 3000);
  assert.equal(validate({ t: "drag", points: [{ x: 1, y: 1 }, { x: 2, y: 2 }], restore: true }).restore, true);
  assert.equal(parseKeys("comma").vk, 0xbc);
});

test("background clicks and scrolls are flagged, skip pointer speed, and a run may hold sixteen steps", async () => {
  const click = validate({ t: "click", x: 5, y: 6, bg: true });
  assert.equal(click.bg, true);
  assert.equal(validate({ t: "click", x: 5, y: 6 }).bg, false);
  assert.equal(validate({ t: "scroll", x: 5, y: 6, direction: "down", bg: true }).bg, true);
  const seen = [];
  const execFile = (file, args, options, done) => { seen.push(Buffer.from(args[args.length - 1], "base64").toString("utf8")); done(null, '{"ok":true}'); return { kill() {} }; };
  const service = createInputService({ platform: "win32", helperPath: "x.ps1", execFile, existsSync: () => true, getSpeed: () => "slow" });
  await service.run(Array.from({ length: 12 }, () => ({ t: "click", x: 1, y: 2, bg: true })));
  const ops = JSON.parse(seen[0]);
  assert.equal(ops.length, 12);
  assert.equal(ops[0].speed, undefined);
});

test("a release operation exists and the drag always lets go of the mouse button", () => {
  assert.deepEqual(validate({ t: "release" }), { t: "release" });
  const ps = fs.readFileSync(path.join(__dirname, "windows-input.ps1"), "utf8");
  const drag = ps.slice(ps.indexOf('$kind -eq "drag"'), ps.indexOf('$kind -eq "release"'));
  assert.match(drag, /try \{[\s\S]*Button\(2\)[\s\S]*\} finally \{[\s\S]*if \(\$dragDown\) \{ \[PInput\]::Button\(4\) \}/);
  const release = ps.slice(ps.indexOf('$kind -eq "release"'), ps.indexOf('$kind -eq "scroll"'));
  assert.match(release, /Button\(4\)[\s\S]*Button\(16\)[\s\S]*Button\(64\)[\s\S]*ScanKey/);
});

test("cancel stops the helper and then asks it to release every held button and key", async () => {
  const sent = [];
  const execFile = (exe, args, options, done) => {
    sent.push(JSON.parse(Buffer.from(args[args.indexOf("-OpsJsonBase64") + 1], "base64").toString()));
    setImmediate(() => done(null, '{"ok":true}'));
    return { kill() {} };
  };
  const service = createInputService({ platform: "win32", helperPath: "x.ps1", execFile, existsSync: () => true });
  const result = await service.cancel();
  assert.equal(result.ok, true);
  assert.deepEqual(sent, [[{ t: "release" }]]);
});

test("window handles in the millions are accepted (focus/close/winstate), bad ones are rejected", () => {
  const { validate } = require("./windows-input");
  for (const handle of [197918, 2756442, 4294967295]) {
    assert.deepEqual(validate({ t: "focus", handle }), { t: "focus", handle });
    assert.deepEqual(validate({ t: "close", handle }), { t: "close", handle });
    assert.deepEqual(validate({ t: "winstate", handle, state: "maximize" }), { t: "winstate", handle, state: "maximize" });
  }
  for (const handle of [0, -5, 4294967296, 1.5, "123", NaN, null]) assert.equal(validate({ t: "focus", handle }), null);
  assert.equal(validate({ t: "winstate", handle: 5, state: "explode" }), null);
});
