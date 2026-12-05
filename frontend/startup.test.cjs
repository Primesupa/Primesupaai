const test = require("node:test");
const assert = require("node:assert/strict");
const Startup = require("./startup-core.js");

test("malformed legacy localStorage chats are skipped without throwing", () => {
  const chats = Startup.normalizeLegacyChats(JSON.stringify([
    null,
    "old-format",
    { title: "missing history" },
    { title: "bad messages", history: [null, {}, { role: "system", content: "bad" }] },
    { title: "valid old chat", history: [
      { role: "user", content: "Hello" },
      { role: "assistant", content: "Hi" },
      { role: "invalid", content: "skip" }
    ] }
  ]));
  assert.equal(chats.length, 1);
  assert.equal(chats[0].title, "valid old chat");
  assert.deepEqual(chats[0].history.map(message => message.role), ["user", "assistant"]);
});

test("a failed conversations endpoint opens the app and hides the loader", async () => {
  const calls = [];
  const result = await Startup.runStartup({
    checkSession: async () => ({ id: "user-1" }),
    showApp: user => calls.push(["app", user.id]),
    loadChats: async () => { assert.ok(calls.some(call => call[0] === "hide-loader"), "loader is hidden before chat history loads"); throw new Error("503"); },
    showChatError: () => calls.push(["chat-error"]),
    showSignIn: () => calls.push(["sign-in"]),
    hideLoader: () => calls.push(["hide-loader"])
  });
  assert.equal(result, "chat-error");
  assert.deepEqual(calls, [["app", "user-1"], ["hide-loader"], ["chat-error"]]);
});

test("a conversations endpoint timeout opens the app and hides the loader", async () => {
  const calls = [];
  const result = await Startup.runStartup({
    timeoutMs: 15,
    checkSession: async () => ({ id: "user-1" }),
    showApp: () => calls.push("app"),
    loadChats: () => { assert.ok(calls.includes("hide-loader"), "loader is hidden before the request can time out"); return new Promise(() => {}); },
    showChatError: error => calls.push(error.message),
    showSignIn: () => calls.push("sign-in"),
    hideLoader: () => calls.push("hide-loader")
  });
  assert.equal(result, "chat-error");
  assert.deepEqual(calls, ["app", "hide-loader", "Chat loading timed out."]);
});

test("an invalid session shows sign-in and hides the loader without loading chats", async () => {
  const calls = [];
  const result = await Startup.runStartup({
    checkSession: async () => null,
    showApp: () => calls.push("app"),
    loadChats: () => calls.push("chats"),
    showChatError: () => calls.push("chat-error"),
    showSignIn: () => calls.push("sign-in"),
    hideLoader: () => calls.push("hide-loader")
  });
  assert.equal(result, "signed-out");
  assert.deepEqual(calls, ["sign-in", "hide-loader"]);
});

test("fetchWithTimeout aborts a stalled startup request", async () => {
  let aborted = false;
  await assert.rejects(Startup.fetchWithTimeout((_url, options) => new Promise((_, reject) => {
    options.signal.addEventListener("abort", () => { aborted = true; reject(new Error("aborted")); });
  }), "/api/chats", {}, 10), /aborted/);
  assert.equal(aborted, true);
});


test("transient server startup responses are retried without exceeding per-request timeout", async () => {
  let calls = 0;
  const response = await Startup.fetchWithRetry(async (_url, options) => {
    assert.ok(options.signal instanceof AbortSignal);
    calls++;
    return { status: calls < 3 ? 503 : 200 };
  }, "/api/auth/config", {}, 10, 4, 1);
  assert.equal(response.status, 200);
  assert.equal(calls, 3);
});


test("chat history empty state does not reference an undeclared search query", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const app = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  assert.match(app, /empty\.textContent = "Your recent chats will appear here"/);
  assert.doesNotMatch(app, /empty\.textContent = query \?/);
});
