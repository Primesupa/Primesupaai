const form = document.querySelector("#chatForm");
const input = document.querySelector("#message");
const messages = document.querySelector("#messages");
const welcome = document.querySelector("#welcome");
const conversation = document.querySelector("#conversation");
const sendButton = document.querySelector(".send-button");
const themeToggle = document.querySelector("#themeToggle");
const root = document.documentElement;
let sending = false;
let conversationHistory = [];

function applyTheme(theme) {
  const selected = theme === "light" ? "light" : "dark";
  root.dataset.theme = selected;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.content = selected === "dark" ? "#0f0f0f" : "#ffffff";
  themeToggle.setAttribute("aria-label", selected === "dark" ? "Switch to light mode" : "Switch to dark mode");
  try { localStorage.setItem("primesupa-theme", selected); } catch (_) {}
}
try {
  const savedTheme = localStorage.getItem("primesupa-theme");
  applyTheme(savedTheme || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"));
} catch (_) { applyTheme("dark"); }
themeToggle.addEventListener("click", () => applyTheme(root.dataset.theme === "dark" ? "light" : "dark"));

const hour = new Date().getHours();
document.querySelector("#greeting").textContent = hour < 12 ? "Good morning." : hour < 18 ? "Good afternoon." : "Good evening.";

function showConversation() {
  welcome.hidden = true;
  conversation.hidden = false;
}
function appendInline(parent, value) {
  const tokenPattern = /(\[[^\]\n]+\]\(https:\/\/[^\s)]+\)|\*\*[^*]+\*\*|__[^_]+__|\*[^*\n]+\*)/g;
  let cursor = 0;
  let match;
  while ((match = tokenPattern.exec(value)) !== null) {
    if (match.index > cursor) parent.append(document.createTextNode(value.slice(cursor, match.index)));
    const token = match[0];
    const link = token.match(/^\[([^\]]+)\]\((https:\/\/[^\s)]+)\)$/);
    if (link) {
      const anchor = document.createElement("a");
      anchor.textContent = link[1];
      anchor.href = link[2];
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      parent.append(anchor);
    } else {
      const strong = token.startsWith("**") || token.startsWith("__");
      const node = strong ? document.createElement("strong") : document.createElement("em");
      node.textContent = strong ? token.slice(2, -2) : token.slice(1, -1);
      parent.append(node);
    }
    cursor = tokenPattern.lastIndex;
  }
  if (cursor < value.length) parent.append(document.createTextNode(value.slice(cursor)));
}
function appendTextWithCode(container, text) {
  const marker = String.fromCharCode(96).repeat(3);
  const codePattern = new RegExp(marker + "([\\w-]*)\\n([\\s\\S]*?)" + marker, "g");
  const parts = String(text || "").split(codePattern);
  for (let i = 0; i < parts.length; i += 3) {
    if (parts[i]) {
      const block = document.createElement("div");
      block.className = "message-copy";
      parts[i].trim().split(/\n/).forEach((line, index) => {
        if (index) block.append(document.createElement("br"));
        appendInline(block, line.replace(/\\([*_])/g, "$1"));
      });
      if (block.textContent.trim()) container.append(block);
    }
    if (i + 2 < parts.length) {
      const codeWrap = document.createElement("div");
      codeWrap.className = "code-block";
      const codeHead = document.createElement("div");
      codeHead.className = "code-head";
      const language = document.createElement("span");
      language.textContent = parts[i + 1] || "CODE";
      const copy = document.createElement("button");
      copy.type = "button"; copy.className = "copy-code"; copy.textContent = "Copy code";
      const pre = document.createElement("pre");
      const code = document.createElement("code");
      code.textContent = parts[i + 2].trim();
      copy.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(code.textContent); copy.textContent = "Copied";
          setTimeout(() => { copy.textContent = "Copy code"; }, 1400);
        } catch (_) { copy.textContent = "Select code to copy"; }
      });
      codeHead.append(language, copy); pre.append(code); codeWrap.append(codeHead, pre); container.append(codeWrap);
    }
  }
}
function saveAssistantText(text) {
  const date = new Date().toISOString().slice(0, 10);
  const suggestedName = `primesupa-response-${date}.txt`;
  const blob = new Blob([String(text || "")], { type: "text/plain;charset=utf-8" });

  // Chrome and Edge on HTTPS can show a real Save As dialog, letting the
  // user choose Desktop. Other browsers use their normal downloads flow.
  if (typeof window.showSaveFilePicker === "function") {
    window.showSaveFilePicker({
      suggestedName,
      types: [{ description: "Text file", accept: { "text/plain": [".txt"] } }]
    }).then(async handle => {
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
    }).catch(error => {
      if (error && error.name !== "AbortError") downloadTextBlob(blob, suggestedName);
    });
    return;
  }
  downloadTextBlob(blob, suggestedName);
}
function downloadTextBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function addMessage(role, text, savedFile) {
  showConversation();
  const article = document.createElement("article");
  article.className = "message " + role;
  const meta = document.createElement("div");
  meta.className = "message-meta";
  const author = document.createElement("span");
  author.textContent = role === "user" ? "YOU" : "PRIMESUPA";
  const time = document.createElement("time");
  time.textContent = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(new Date());
  meta.append(author);
  if (role === "assistant") {
    const actions = document.createElement("div");
    actions.className = "message-actions";
    const save = document.createElement("button");
    save.type = "button";
    save.className = "save-text";
    save.textContent = "Save .txt";
    save.title = "Save this response as a text file";
    save.addEventListener("click", () => saveAssistantText(text));
    actions.append(time, save);
    meta.append(actions);
  } else {
    meta.append(time);
  }
  const body = document.createElement("div");
  body.className = "message-body";
  appendTextWithCode(body, text);
  article.append(meta, body);
  if (savedFile) {
    const note = document.createElement("div");
    note.className = "saved-note";
    note.textContent = "✓ Saved to workspace: " + savedFile;
    article.append(note);
  }
  messages.append(article);
  article.scrollIntoView({ behavior: "smooth", block: "end" });
  return article;
}
function setBusy(busy) {
  sending = busy;
  sendButton.disabled = busy;
  sendButton.setAttribute("aria-label", busy ? "Sending message" : "Send message");
  form.setAttribute("aria-busy", String(busy));
}
async function submit(text) {
  const prompt = text.trim();
  if (!prompt || sending) return;
  addMessage("user", prompt);
  input.value = "";
  resizeInput();
  const pending = document.createElement("article");
  pending.className = "message assistant pending";
  pending.innerHTML = '<div class="message-meta"><span>PRIMESUPA</span><span>THINKING</span></div><div class="thinking"><i></i><i></i><i></i><span>Thinking through your question…</span></div>';
  messages.append(pending);
  pending.scrollIntoView({ behavior: "smooth", block: "end" });
  setBusy(true);
  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: prompt, history: conversationHistory.slice(-16) }),
      signal: AbortSignal.timeout(100000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "The request could not be completed.");
    const reply = data.reply || "The assistant returned an empty response.";
    pending.remove();
    addMessage("assistant", reply, data.savedFile);
    conversationHistory.push({ role: "user", content: prompt }, { role: "assistant", content: reply });
    if (conversationHistory.length > 16) conversationHistory = conversationHistory.slice(-16);
  } catch (error) {
    pending.remove();
    const timedOut = error.name === "TimeoutError" || error.name === "AbortError";
    addMessage("assistant", timedOut
      ? "This research or model request took too long. The provider may be busy or Render may be waking up. Please try again."
      : "I couldn't complete that request. " + (error.message || "Please try again in a moment."));
  } finally {
    setBusy(false);
    input.focus();
  }
}
function resizeInput() {
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 190) + "px";
}
form.addEventListener("submit", event => {
  event.preventDefault();
  submit(input.value);
});
input.addEventListener("input", resizeInput);
input.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});
document.querySelectorAll("[data-prompt]").forEach(button => {
  button.addEventListener("click", () => submit(button.dataset.prompt));
});
document.querySelector("#newChat").addEventListener("click", () => {
  if (sending) return;
  messages.replaceChildren();
  conversationHistory = [];
  conversation.hidden = true;
  welcome.hidden = false;
  input.value = "";
  resizeInput();
  input.focus();
});
document.addEventListener("keydown", event => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    document.querySelector("#newChat").click();
  }
});

document.querySelector("#newChatMobile").addEventListener("click", () => document.querySelector("#newChat").click());
