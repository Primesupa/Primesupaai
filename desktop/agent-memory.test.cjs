"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createAgentMemory, MAX_ENTRIES, MAX_TEXT } = require("./agent-memory");

const temp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "supacactus-mem-")), "memory.bin");
const fakeStore = { isEncryptionAvailable: () => true, encryptString: text => Buffer.from(text, "utf8").reverse(), decryptString: buffer => Buffer.from(buffer).reverse().toString("utf8") };

test("memory keeps recent actions newest first, trimmed and without duplicates", () => {
  const memory = createAgentMemory({ filePath: temp() });
  memory.add("Opened site youtube.com", 1000);
  memory.add("Opened site youtube.com", 2000);
  memory.add("Switched to window Paint\u0007\n", 3000);
  assert.equal(memory.count(), 2);
  assert.equal(memory.summary(3000 + 5 * 60000).split("\n")[0], "- 5 min ago: Switched to window Paint");
  memory.add("x".repeat(500));
  assert.ok(memory.summary().split("\n")[0].length <= MAX_TEXT + 20);
  for (let i = 0; i < 60; i++) memory.add("step " + i);
  assert.equal(memory.count(), MAX_ENTRIES);
});

test("memory is encrypted on disk when the system key store is available, and survives a restart", () => {
  const file = temp();
  createAgentMemory({ filePath: file, safeStorage: fakeStore }).add("Opened site example.com");
  const raw = fs.readFileSync(file, "utf8");
  assert.ok(raw.startsWith("enc:"));
  assert.ok(!raw.includes("example.com"));
  assert.match(createAgentMemory({ filePath: file, safeStorage: fakeStore }).summary(), /Opened site example\.com/);
});

test("clearing memory deletes the file, and a damaged file is ignored", () => {
  const file = temp();
  const memory = createAgentMemory({ filePath: file });
  memory.add("Opened app Paint");
  assert.ok(fs.existsSync(file));
  memory.clear();
  assert.equal(fs.existsSync(file), false);
  assert.equal(memory.count(), 0);
  fs.writeFileSync(file, "enc:not-valid");
  assert.equal(createAgentMemory({ filePath: file, safeStorage: fakeStore }).count(), 0);
});
