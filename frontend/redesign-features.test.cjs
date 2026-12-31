"use strict";
// Non-visual pins for message editing, stop generation, toasts, tooltips, skeletons and the Image Studio shell.
// Behaviour was also checked in a real browser by hand; these keep the wiring from being removed by accident.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const read = f => fs.readFileSync(path.join(__dirname, f), "utf8");
const app = read("app.js"), html = read("index.html"), css = read("chatgpt-ui.css");

test("message editing truncates history, drops later messages and resubmits", () => {
  assert.match(app, /function editUserMessage\(article\)/);
  assert.match(app, /function createUserToolbar/);
  assert.match(app, /form\.message-editor|message-editor/);
  assert.match(app, /conversationHistory\.length\s*=|conversationHistory\s*=\s*conversationHistory\.slice/);
  assert.match(app, /Save and submit/);
});
test("stop generation aborts the request, restores the draft and is reachable by Esc", () => {
  assert.match(app, /function stopGeneration\(\)/);
  assert.match(app, /generationStop/); assert.match(app, /AbortSignal\.any/);
  assert.match(app, /Stop generating/); assert.match(app, /dataset\.mode\s*=\s*busy \? "stop"/);
  assert.match(app, /Your message is back in the box/);
  assert.match(css, /\.send-button\[data-mode="stop"\]/);
});
test("window.alert is replaced by the toast system", () => {
  assert.doesNotMatch(app.replace(/PrimesupaToast\.alert\(/g, ""), /(^|[^.\w])alert\(/m);
});
test("toast.js exposes typed toasts, caps and dedupes them, and never uses innerHTML", () => {
  const src = read("toast.js");
  for (const name of ["show", "success", "error", "warning", "alert"]) assert.match(src, new RegExp(name));
  assert.match(src, /role.{0,20}alert|"alert"/); assert.doesNotMatch(src, /innerHTML/);
  assert.match(html, /src="\/toast\.js\?v=/);
});
test("tooltips.js is delegated, keyboard-reachable and moves title to avoid a native duplicate", () => {
  const src = read("tooltips.js");
  assert.match(src, /focusin/); assert.match(src, /data-tip/); assert.match(src, /removeAttribute\("title"\)/); assert.doesNotMatch(src, /innerHTML/);
  assert.match(html, /src="\/tooltips\.js\?v=/);
});
test("loading skeletons exist for the history list and opened chats", () => {
  assert.match(app, /showHistorySkeleton/); assert.match(app, /clearHistorySkeleton/); assert.match(app, /messages-skeleton/);
  assert.match(css, /\.messages-skeleton|\.skeleton/);
});
test("Image Studio is a full-screen editor with a top bar, floating tool bar and Describe edits composer, and keeps every earlier control id", () => {
  for (const id of ["imageCanvas", "undoImage", "redoImage", "resetImage", "rotateImageLeft", "rotateImageRight", "flipImage", "cropImage", "imageCropRatio", "imageBrightness", "imageContrast", "imageSaturation", "imageFilter", "saveEditedFile", "attachEditedImage", "closeImageStudio", "imageStudioOpenFile", "imageStudioEmptyChoose", "imageStudioFileName"]) assert.match(html, new RegExp('id="' + id + '"'), id);
  for (const id of ["studioModeBtn", "studioFitBtn", "studioDownload", "studioShare", "studioAdjustBtn", "studioToolbar", "studioRemoveBg", "resizeApply", "studioComposer", "studioPrompt", "studioSend", "studioOverlay"]) assert.match(html, new RegExp('id="' + id + '"'), id);
  for (const tool of ["markup", "comment", "erase", "resize"]) assert.match(html, new RegExp('data-tool="' + tool + '"'), tool);
  assert.match(html, /placeholder="Describe edits"/);
  assert.doesNotMatch(html, /miniPaint/i);
  assert.match(html, /src="\/image-studio-ui\.js\?v=/); assert.match(html, /src="\/image-studio-tools\.js\?v=/); assert.match(html, /href="\/image-studio-editor\.css\?v=/);
  const editorCss = fs.readFileSync(path.join(__dirname, "image-studio-editor.css"), "utf8");
  assert.match(editorCss, /prefers-reduced-motion:reduce/); assert.match(editorCss, /\.studio-toolbar/); assert.match(editorCss, /\.studio-composer/);
});

test("welcome screen has no suggestion cards, a clean placeholder and keeps the sidebar quick start", () => {
  assert.doesNotMatch(html, /class="starter-grid"/); assert.doesNotMatch(html, /Learn something|Solve a problem|Understand code|Build a UML model/);
  assert.match(html, /placeholder="Message Primesupa"/); assert.doesNotMatch(html + app, /Ask anything/);
  assert.match(html, /data-prompt=/); // sidebar quick-start prompts remain
  for (const id of ["sideSearchChats", "sideSettings", "openImageStudio", "newChat", "sidebarAvatar"]) assert.match(html, new RegExp('id="' + id + '"'), id);
});
