"use strict";
// Built-in know-how for the desktop agent: shortcuts, workflows and download pages for common apps.
// The agent asks for an app by name; unknown apps fall back to a quick web look-up.
(function (root) {
  const GENERAL = {
    names: ["windows", "general", "system"],
    shortcuts: {
      "ctrl+c / ctrl+x / ctrl+v": "copy, cut, paste", "ctrl+z / ctrl+y": "undo, redo", "ctrl+a": "select all", "ctrl+s": "save", "ctrl+shift+s": "save as",
      "ctrl+n / ctrl+o / ctrl+p": "new, open, print", "ctrl+f / ctrl+h": "find, replace", "ctrl+w / ctrl+t": "close tab or document, new tab", "alt+f4": "close the window",
      "alt+tab": "switch window", "win+d": "show desktop", "win+e": "File Explorer", "win+i": "Settings", "win+up / win+down": "maximize, restore or minimize", "win+left / win+right": "snap the window", "win+tab": "task view",
      "f2": "rename the selected file", "delete": "move to Recycle Bin", "shift+delete": "delete permanently (ask first)", "f5": "refresh", "f11": "full screen", "ctrl+shift+esc": "Task Manager", "ctrl+plus / ctrl+minus / ctrl+0": "zoom in, out, reset"
    },
    tips: ["Open Settings with win+i and use its search box.", "To rename: click the file, f2, type the name, enter."]
  };
  const APPS = [
    { names: ["paint", "mspaint", "microsoft paint"], shortcuts: { "ctrl+n": "new canvas", "ctrl+a": "select all", "delete": "delete the selection", "ctrl+z / ctrl+y": "undo, redo", "ctrl+e": "image properties (canvas size)", "ctrl+w": "resize and skew", "ctrl+s": "save", "ctrl+plus / ctrl+minus": "zoom" },
      tips: ["Pick Pencil or Brush in the Tools group, then the size, then a colour from the palette.", "Fill: the bucket tool, then click inside a closed outline.", "To move something: select it with the select tool, then drag the selection.", "To type text: choose the A text tool, drag a box on the canvas, type, then click outside the box."] },
    { names: ["notepad"], shortcuts: { "ctrl+n": "new window or tab", "ctrl+s": "save", "ctrl+f": "find", "ctrl+h": "replace", "ctrl+g": "go to line", "f5": "insert date and time" }, tips: ["Type text with type_text; save with ctrl+s then type the file name."] },
    { names: ["chrome", "edge", "firefox", "browser", "brave", "opera"], shortcuts: { "ctrl+t": "new tab", "ctrl+w": "close tab", "ctrl+shift+t": "reopen closed tab", "ctrl+tab / ctrl+shift+tab": "next, previous tab", "ctrl+1..8": "go to tab number", "ctrl+9": "last tab", "ctrl+l or f6": "focus the address bar", "alt+left / alt+right": "back, forward", "ctrl+r or f5": "reload", "ctrl+shift+r": "hard reload", "ctrl+d": "bookmark", "ctrl+h": "history", "ctrl+j": "downloads", "ctrl+shift+n": "private window", "ctrl+f": "find on page", "space / shift+space": "page down, up", "home / end": "top, bottom of page", "ctrl+shift+delete": "clear browsing data" },
      tips: ["To search: ctrl+l, type the query, enter. Tabs are told apart by their titles in focus_window.", "A new tab opens with ctrl+t; type the address straight away."] },
    { names: ["youtube"], shortcuts: { "space or k": "play or pause", "j / l": "back 10 s, forward 10 s", "left / right": "back, forward 5 s", "up / down": "volume", "m": "mute", "f": "full screen", "t": "theatre mode", "c": "captions", "shift+n / shift+p": "next, previous video", "0-9": "jump to 0-90 percent", "/": "focus search" }, tips: ["Search by opening https://www.youtube.com/results?search_query=WORDS with open_website, then click the first result."] },
    { names: ["spotify"], shortcuts: { "space": "play or pause", "ctrl+right / ctrl+left": "next, previous track", "ctrl+up / ctrl+down": "volume", "ctrl+l": "search box", "ctrl+shift+l": "like the song", "ctrl+r": "repeat", "ctrl+s": "shuffle" }, tips: ["Open Spotify, press ctrl+l, type the artist, enter, then click Play on the top result."] },
    { names: ["file explorer", "explorer", "files"], shortcuts: { "win+e": "open", "ctrl+n": "new window", "ctrl+shift+n": "new folder", "f2": "rename", "alt+up": "up one folder", "alt+left / alt+right": "back, forward", "ctrl+l or alt+d": "address bar", "ctrl+e or ctrl+f": "search", "f4": "address list", "ctrl+shift+1..8": "view modes", "alt+enter": "properties", "ctrl+mouse wheel": "icon size" } },
    { names: ["word", "winword", "microsoft word", "docs", "google docs"], shortcuts: { "ctrl+b / ctrl+i / ctrl+u": "bold, italic, underline", "ctrl+e / ctrl+l / ctrl+r / ctrl+j": "centre, left, right, justify", "ctrl+enter": "page break", "ctrl+alt+1/2/3": "heading 1, 2, 3", "ctrl+k": "link", "ctrl+home / ctrl+end": "start, end", "f7": "spelling", "ctrl+shift+>": "bigger font" }, tips: ["Type the whole text with type_text; it appears paragraph by paragraph. Put the title first, then the body."] },
    { names: ["excel", "sheets", "google sheets", "spreadsheet"], shortcuts: { "f2": "edit cell", "ctrl+arrow": "jump to the edge of data", "ctrl+shift+arrow": "select to the edge", "ctrl+;": "today's date", "alt+=": "auto sum", "ctrl+d / ctrl+r": "fill down, right", "ctrl+1": "format cells", "ctrl+t": "make a table", "ctrl+space / shift+space": "select column, row", "ctrl+shift+l": "filter", "tab / enter": "next cell right, down" }, tips: ["Type a formula starting with =. Enter confirms."] },
    { names: ["powerpoint", "slides", "google slides"], shortcuts: { "ctrl+m": "new slide", "f5": "present from start", "shift+f5": "present from here", "ctrl+d": "duplicate", "esc": "end show", "ctrl+b/i/u": "bold, italic, underline", "ctrl+g / ctrl+shift+g": "group, ungroup" } },
    { names: ["vs code", "vscode", "visual studio code", "code"], shortcuts: { "ctrl+p": "open file by name", "ctrl+shift+p": "command palette", "ctrl+b": "toggle sidebar", "ctrl+`": "terminal", "ctrl+/": "toggle comment", "alt+up / alt+down": "move line", "shift+alt+down": "copy line down", "ctrl+d": "select next match", "ctrl+shift+f": "search in files", "f2": "rename symbol", "f12": "go to definition", "ctrl+s": "save", "ctrl+shift+k": "delete line" } },
    { names: ["terminal", "cmd", "powershell", "windows terminal"], shortcuts: { "ctrl+c": "stop a running command", "up / down": "command history", "tab": "auto complete", "ctrl+shift+t": "new tab (Windows Terminal)", "ctrl+l": "clear" }, tips: ["Type the command with type_text and submit true."] },
    { names: ["discord"], shortcuts: { "ctrl+k": "quick switcher: type a server, channel or person, then enter", "alt+up / alt+down": "previous, next channel", "ctrl+shift+m": "mute microphone", "ctrl+shift+d": "deafen", "ctrl+e": "emoji picker", "esc": "mark as read" }, tips: ["Read a message aloud and wait for yes before sending."] },
    { names: ["fl studio", "fl", "flstudio", "image-line", "image line"], url: "https://www.image-line.com/fl-studio-download/", shortcuts: { "space": "play or stop", "f5": "Playlist", "f6": "Channel Rack", "f7": "Piano Roll", "f8": "Plugin Picker", "f9": "Mixer", "f10": "Settings", "ctrl+s": "save", "ctrl+z": "undo", "l": "switch Pattern and Song mode", "ctrl+c / ctrl+v": "copy, paste", "alt+p": "piano roll", "p (piano roll)": "draw tool", "b (piano roll)": "paint tool", "d (piano roll)": "delete tool", "s (piano roll)": "slice tool", "ctrl+a": "select all" },
      tips: ["A beat: open Channel Rack (f6), click the step buttons for kick on 1, 5, 9, 13, clap or snare on 5 and 13, hat on every 3rd step, then press space to listen.", "Tempo is the number next to the play button; trap about 140, hip hop 85 to 95, house 124 to 128.", "Samples: browser on the left, drag a sound onto a channel."], alternatives: ["Ableton Live", "BandLab (free, in the browser)", "LMMS (free)", "Cakewalk (free)"] },
    { names: ["ableton", "ableton live", "logic", "reaper", "cubase", "garageband", "daw", "music production", "beat", "bandlab"], url: "https://www.bandlab.com/studio", shortcuts: { "space": "play or stop", "ctrl+z": "undo", "ctrl+s": "save", "ctrl+d": "duplicate", "tab (Ableton)": "switch Session and Arrangement", "ctrl+t (Ableton)": "new audio track", "ctrl+shift+t (Ableton)": "new MIDI track" }, tips: ["If no music app is installed, open bandlab.com/studio: it makes beats in the browser for free. Mention FL Studio, Ableton Live, Reaper and LMMS as downloads."], alternatives: ["FL Studio https://www.image-line.com/fl-studio-download/", "Ableton Live https://www.ableton.com/en/live/", "BandLab https://www.bandlab.com/studio", "LMMS https://lmms.io", "Reaper https://www.reaper.fm"] },
    { names: ["photoshop", "gimp", "photopea", "krita"], url: "https://www.photopea.com", shortcuts: { "ctrl+n": "new", "ctrl+z": "undo", "ctrl+alt+z": "step back (Photoshop)", "ctrl+j": "duplicate layer", "ctrl+shift+n": "new layer", "ctrl+t": "free transform", "ctrl+d": "deselect", "b": "brush", "e": "eraser", "v": "move", "m": "marquee", "l": "lasso", "w": "magic wand", "g": "gradient or bucket", "t": "text", "i": "eyedropper", "x": "swap colours", "[ / ]": "brush smaller, bigger", "ctrl+0": "fit on screen", "space+drag": "pan" }, tips: ["If no editor is installed, photopea.com works in the browser and looks like Photoshop."] },
    { names: ["premiere", "davinci", "capcut", "video editor", "clipchamp", "filmora"], url: "https://www.capcut.com", shortcuts: { "space": "play or pause", "j / k / l": "reverse, stop, forward", "ctrl+k or ctrl+b": "cut at the playhead", "delete": "remove clip", "ctrl+z": "undo", "i / o": "mark in, out", "+ / -": "zoom the timeline" }, tips: ["Windows has Clipchamp built in; open it with the Start menu if no editor is installed."] },
    { names: ["obs", "obs studio"], url: "https://obsproject.com", shortcuts: {}, tips: ["Start Recording button is bottom right; scenes at the bottom left; add a source with the plus button."] },
    { names: ["blender"], url: "https://www.blender.org/download/", shortcuts: { "g / r / s": "move, rotate, scale", "x": "delete", "tab": "edit mode", "shift+a": "add", "ctrl+z": "undo", "numpad 0": "camera view", "f12": "render", "n": "side panel", "a": "select all", "shift+d": "duplicate", "ctrl+s": "save" } },
    { names: ["steam", "games", "game"], shortcuts: { "shift+tab": "Steam overlay in a game", "f12": "screenshot in a game", "alt+tab": "leave a game for a moment", "win+g": "Game Bar" }, tips: ["If a game is not found, open Steam, search the library with ctrl+f, and press Play."] },
    { names: ["calculator", "calc"], shortcuts: { "ctrl+1..4": "standard, scientific, graphing, programmer modes", "esc": "clear", "enter": "equals" }, tips: ["Type the sum with type_text then enter."] },
    { names: ["settings", "control panel"], shortcuts: { "win+i": "open Settings" }, tips: ["Use the Settings search box at the top: type the topic, enter. Default apps, display, sound, Bluetooth, Wi-Fi and updates are all under the left list."] },
    { names: ["task manager"], shortcuts: { "ctrl+shift+esc": "open", "delete": "end the selected task (ask first)" } },
    { names: ["gmail", "outlook", "mail", "email"], shortcuts: { "c": "compose (Gmail)", "ctrl+enter": "send (ask first)", "e": "archive", "#": "delete", "/": "search", "j / k": "next, previous", "ctrl+n": "new mail (Outlook)", "ctrl+r": "reply (Outlook)" }, tips: ["Read the draft aloud and wait for yes before sending."] },
    { names: ["zoom", "teams", "meet", "google meet"], shortcuts: { "alt+a": "mute or unmute (Zoom)", "alt+v": "video on or off (Zoom)", "ctrl+shift+m": "mute (Teams)", "ctrl+shift+o": "camera (Teams)", "ctrl+d": "mute (Meet)", "ctrl+e": "camera (Meet)" } }
  ];
  function score(entry, q) {
    let best = 0;
    for (const n of entry.names) {
      const esc = n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (n === q) best = Math.max(best, 3);
      else if (new RegExp("(^|[^a-z0-9])" + esc + "([^a-z0-9]|$)").test(q)) best = Math.max(best, 2);
      else if (q.length >= 4 && n.includes(q)) best = Math.max(best, 1);
    }
    return best;
  }
  function lookup(query) {
    const q = String(query || "").toLowerCase().trim().slice(0, 80);
    if (!q) return { ok: true, general: GENERAL, apps: APPS.map(a => a.names[0]) };
    const ranked = APPS.map(a => ({ a, s: score(a, q) })).filter(x => x.s > 0).sort((x, y) => y.s - x.s).slice(0, 2).map(x => x.a);
    if (!ranked.length) return { ok: true, found: false, general: GENERAL, note: "No built in notes for that app. Use look_up to learn it quickly, then act. If the app is not installed, open its download page or a web alternative with open_website and tell the person." };
    return { ok: true, found: true, apps: ranked.map(({ names, ...rest }) => ({ name: names[0], ...rest })), general: GENERAL };
  }
  const api = { lookup, APPS, GENERAL };
  root.PrimesupaKnowledge = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
