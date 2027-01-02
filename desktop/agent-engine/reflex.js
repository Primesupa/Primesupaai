"use strict";
// Local fast commands: obvious requests that need no model. (Concept: BUA Dive's local.rs.) The rule is strict: a command runs locally only when the
// WHOLE sentence is one complete, unambiguous command. Anything with extra clauses, unknown names or doubt goes to the model.
const APPS = Object.freeze({
  calculator: "calc", calc: "calc", notepad: "notepad", "note pad": "notepad", paint: "mspaint", "ms paint": "mspaint", "file explorer": "explorer", explorer: "explorer", "files": "explorer",
  "task manager": "taskmgr", "command prompt": "cmd", cmd: "cmd", terminal: "wt", settings: "ms-settings:", "control panel": "control", "snipping tool": "snippingtool"
});
const KEYS = Object.freeze({ escape: "escape", esc: "escape", enter: "enter", return: "enter", tab: "tab", "page down": "pagedown", "page up": "pageup", home: "home", end: "end", "select all": "ctrl+a", copy: "ctrl+c", paste: "ctrl+v", undo: "ctrl+z", redo: "ctrl+y", save: "ctrl+s", "new tab": "ctrl+t", "close tab": "ctrl+w", refresh: "f5", reload: "f5", "go back": "alt+left", "go forward": "alt+right", "show desktop": "win+d" });
const POLITE = /^(?:(?:hey|ok|okay|please|can you|could you|would you|just)\s+)+/i;
const MULTI = /\b(?:and then|then|after that|afterwards|and (?:also )?(?:open|type|click|press|scroll|search|go|play|write)|,)\b|[;,]/i;

// -> { type, ... , source:"reflex" } or null when it is not certain.
function match(utterance, { known = APPS } = {}) {
  let text = String(utterance || "").trim().replace(/[.!?]+$/g, "").replace(/\s+/g, " ");
  if (!text || text.length > 60) return null;
  text = text.replace(POLITE, "").replace(/\s+(?:please|for me|now)$/i, "").trim();
  if (!text || MULTI.test(text)) return null;
  const lower = text.toLowerCase();

  let m = /^(?:open|launch|start|run)\s+(?:the\s+|my\s+)?(.+?)(?:\s+app|\s+application)?$/.exec(lower);
  if (m) { const key = m[1].trim(); return known[key] ? { type: "launch", app: key, command: known[key], source: "reflex" } : null; } // an unknown name is never guessed

  m = /^scroll\s+(up|down)(?:\s+(?:a\s+)?(?:bit|little|lot|page|more))?$/.exec(lower);
  if (m) return { type: "scroll", direction: m[1], amount: /page|lot/.test(lower) ? 6 : /bit|little/.test(lower) ? 2 : 4, source: "reflex" };

  m = /^(?:press|hit|push)\s+(?:the\s+)?([a-z ]+?)(?:\s+key)?$/.exec(lower);
  if (m && KEYS[m[1].trim()]) return { type: "keys", keys: KEYS[m[1].trim()], source: "reflex" };

  if (/^(?:minimi[sz]e)(?:\s+(?:the|this)\s+(?:window|app))?$/.test(lower)) return { type: "window", state: "minimize", source: "reflex" };
  if (/^(?:maximi[sz]e)(?:\s+(?:the|this)\s+(?:window|app))?$/.test(lower)) return { type: "window", state: "maximize", source: "reflex" };
  if (KEYS[lower] && ["escape", "select all", "copy", "paste", "undo", "redo", "new tab", "refresh", "reload", "go back", "go forward", "show desktop", "page down", "page up"].includes(lower)) return { type: "keys", keys: KEYS[lower], source: "reflex" };
  return null;
}
// A reflex may only run when the interface state is not uncertain: a keyboard shortcut needs the right window in front.
function mayRunNow(command, { window, uncertain = false } = {}) {
  if (!command) return { ok: false, reason: "not-a-reflex" };
  if (uncertain) return { ok: false, reason: "interface-uncertain" };
  if ((command.type === "keys" || command.type === "scroll" || command.type === "window") && !window) return { ok: false, reason: "no-foreground-window" };
  return { ok: true };
}
module.exports = { match, mayRunNow, APPS, KEYS };
