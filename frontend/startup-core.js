(function (root) {
  "use strict";

  function normalizeLegacyChats(value) {
    let parsed = value;
    if (typeof value === "string") {
      try { parsed = JSON.parse(value); } catch (_) { return []; }
    }
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((chat, index) => {
      if (!chat || typeof chat !== "object" || Array.isArray(chat) || !Array.isArray(chat.history)) return [];
      const history = chat.history.flatMap(item => {
        if (!item || typeof item !== "object" || Array.isArray(item)) return [];
        const role = item.role === "assistant" ? "assistant" : item.role === "user" ? "user" : null;
        if (!role || typeof item.content !== "string") return [];
        const message = { role, content: item.content.slice(0, 30000) };
        if (role === "user" && item.attachment && typeof item.attachment === "object"
            && typeof item.attachment.data === "string" && item.attachment.data.length <= 4_500_000) {
          message.attachment = item.attachment;
        }
        return [message];
      }).slice(-100);
      if (!history.length) return [];
      const title = typeof chat.title === "string" && chat.title.trim()
        ? chat.title.trim().slice(0, 120) : "New chat";
      const updatedAt = Number.isFinite(Number(chat.updatedAt)) ? Number(chat.updatedAt) : 0;
      return [{ id: typeof chat.id === "string" ? chat.id : "legacy-" + index,
        title, history, updatedAt, pinned: false, archived: false, serverCreated: false }];
    });
  }

  async function fetchWithTimeout(fetchImpl, url, options, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs || 10000);
    try {
      return await fetchImpl(url, { ...(options || {}), signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchWithRetry(fetchImpl, url, options, timeoutMs, maxAttempts, baseDelayMs) {
    const attempts = maxAttempts || 5;
    const delayBase = baseDelayMs || 1000;
    let lastError;
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        const response = await fetchWithTimeout(fetchImpl, url, options, timeoutMs || 10000);
        if (![502, 503, 504].includes(response.status) || attempt === attempts - 1) return response;
        lastError = new Error("Server is still starting (HTTP " + response.status + ").");
      } catch (error) {
        lastError = error;
        if (attempt === attempts - 1) throw error;
      }
      await new Promise(resolve => setTimeout(resolve, delayBase * (attempt + 1)));
    }
    throw lastError || new Error("Startup request failed.");
  }

  function withTimeout(promise, timeoutMs, message) {
    let timer;
    return Promise.race([
      Promise.resolve(promise),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(message || "Startup request timed out.")), timeoutMs || 10000);
      })
    ]).finally(() => clearTimeout(timer));
  }

  async function runStartup(options) {
    const timeoutMs = options.timeoutMs || 10000;
    let loaderHidden = false;
    const hideLoaderOnce = () => {
      if (loaderHidden) return;
      loaderHidden = true;
      options.hideLoader();
    };
    try {
      const user = await withTimeout(
        Promise.resolve().then(options.checkSession), timeoutMs, "Session check timed out.");
      if (!user) {
        options.showSignIn();
        return "signed-out";
      }
      options.showApp(user);
      // The authenticated workspace is visible before chats are fetched.
      hideLoaderOnce();
      try {
        await withTimeout(Promise.resolve().then(options.loadChats), timeoutMs, "Chat loading timed out.");
        return "ready";
      } catch (error) {
        options.showChatError(error);
        return "chat-error";
      }
    } catch (error) {
      options.showSignIn(error);
      return "session-error";
    } finally {
      hideLoaderOnce();
    }
  }

  const api = { normalizeLegacyChats, fetchWithTimeout, fetchWithRetry, withTimeout, runStartup };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PrimesupaStartup = api;
})(typeof window !== "undefined" ? window : globalThis);
