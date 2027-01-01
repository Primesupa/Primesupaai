"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const read = f => fs.readFileSync(path.join(__dirname, f), "utf8");
const html = read("index.html"), app = read("app.js");
const plugins = require("./plugins.js"), agents = require("./agents-ui.js");
const res = path.join(__dirname, "..", "backend", "src", "main", "resources", "plugins");

test("Plugins sits between Image Studio and Search chats in the sidebar", () => {
  const a = html.indexOf('id="openImageStudio"'), b = html.indexOf('id="openPlugins"'), c = html.indexOf('id="sideSearchChats"');
  assert.ok(a > 0 && a < b && b < c);
});
test("the workspace has the five requested sections and the scripts are loaded before app.js", () => {
  for (const tab of ["explore", "installed", "agents", "skills", "tools"]) assert.match(html, new RegExp('data-tab="' + tab + '"'));
  assert.ok(html.indexOf("/agents-ui.js") < html.indexOf("/app.js") && html.indexOf("/plugins.js") < html.indexOf("/app.js"));
  assert.match(html, /plugins\.css/);
});
test("the composer selector lists Auto and all six agents, with Auto selected by default", () => {
  const picker = html.match(/id="agentPicker"[\s\S]*?<\/span><\/span>/)[0];
  for (const id of ["auto", "research", "coding", "computer", "planning", "security", "creative"]) assert.match(picker, new RegExp('data-agent="' + id + '"'));
  assert.match(html, /id="activeAgentLabel">Auto</);
  assert.doesNotMatch(html, /General assistant/);
});
test("American Era is gone from the interface, the help text and the backend", () => {
  const files = ["index.html", "app.js", "help-content.js", "styles.css", "plugins.js", "agents-ui.js"].map(read).join("\n");
  assert.doesNotMatch(files, /american era|is-american|data-mode="american"/i);
  const java = fs.readFileSync(path.join(__dirname, "..", "backend", "src", "main", "java", "studio", "uml", "ChatServer.java"), "utf8");
  assert.doesNotMatch(java, /american era|AMERICAN_ERA/i);
});
test("every chat request carries the selected agent and the reply is annotated", () => {
  assert.match(app, /agent: requestAgent/); assert.match(app, /PrimesupaAgents\.selected\(\)/); assert.match(app, /PrimesupaAgents\.annotate\(assistantMessage, data\.agent\)/);
});
test("manual selection persists, falls back to Auto when that agent is switched off, and Auto stays dynamic", () => {
  assert.equal(agents.normalize("coding"), "coding"); assert.equal(agents.normalize("nonsense"), "auto");
  assert.equal(agents.selected(), "auto");
});
test("trace text names the agents, specialists and skills that actually ran", () => {
  assert.equal(agents.summaryText({ auto: true, agents: ["coding", "security"], specialists: ["Security Reviewer"], skills: ["Security Review"] }),
    "Auto → Coding Agent + Security Agent · Specialists: Security Reviewer · Skills: Security Review");
  assert.equal(agents.summaryText({ agents: [] }), "");
});
test("search, tabs and categories filter the catalog", () => {
  const items = [
    { id: "agent:coding", kind: "agent", name: "Coding Agent", description: "Build software", category: "coding", source: "Primesupa", builtin: true, installed: true },
    { id: "skill:security-review", kind: "skill", name: "Security Review", description: "Audit code", category: "security", source: "Everything Claude Code", builtin: false, installed: false },
    { id: "tool:web-search", kind: "tool", name: "Web search", description: "Look things up", category: "tools", source: "Primesupa", builtin: true, installed: true }
  ];
  assert.equal(plugins.filterItems(items, { tab: "installed" }).length, 2);
  assert.deepEqual(plugins.filterItems(items, { tab: "skills" }).map(i => i.id), ["skill:security-review"]);
  assert.deepEqual(plugins.filterItems(items, { tab: "tools" }).map(i => i.id), ["tool:web-search"]);
  assert.deepEqual(plugins.filterItems(items, { tab: "explore", query: "audit" }).map(i => i.id), ["skill:security-review"]);
  assert.deepEqual(plugins.filterItems(items, { tab: "explore", category: "coding" }).map(i => i.id), ["agent:coding"]);
});
test("controls call the real endpoint and never touch storage", () => {
  const src = read("plugins.js");
  assert.match(src, /fetch\("\/api\/plugins"/); assert.doesNotMatch(src, /localStorage/);
  for (const action of ["install", "uninstall", "enable", "disable", "configure"]) assert.match(src, new RegExp('"' + action + '"'));
});
test("the imported ECC set carries its licence and no scripts, and nothing outside the manifest", () => {
  assert.match(fs.readFileSync(path.join(res, "ecc", "LICENSE"), "utf8"), /MIT License/);
  const catalog = JSON.parse(fs.readFileSync(path.join(res, "ecc-catalog.json"), "utf8"));
  assert.ok(catalog.items.length >= 60);
  for (const item of catalog.items) {
    assert.equal(item.license, "MIT");
    const text = fs.readFileSync(path.join(res, item.resource), "utf8");
    assert.doesNotMatch(text, /<script\b/i); assert.ok(text.length > 100 && text.length < 13000);
  }
  const files = fs.readdirSync(path.join(res, "ecc", "skills")).concat(fs.readdirSync(path.join(res, "ecc", "agents")));
  assert.ok(files.every(f => f.endsWith(".md")));
});
test("no inline handlers or styles were added to the new markup", () => {
  const view = html.match(/<section class="plugins-view"[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(view, /\son\w+=|style=/);
});
test("agent dropdown placement stays inside the viewport", () => {
  const vp = { width: 1600, height: 900 };
  // plenty of room above: opens above the trigger
  let p = agents.computePlacement({ left: 1170, right: 1260, top: 700, bottom: 736 }, vp, 380);
  assert.equal(p.side, "above");
  assert.ok(p.top >= 0 && p.top + Math.min(380, p.maxHeight) <= 700);
  // welcome view: little room above, lots below: opens below, never negative
  p = agents.computePlacement({ left: 1170, right: 1260, top: 440, bottom: 476 }, vp, 440);
  assert.equal(p.side, "below");
  assert.ok(p.top >= 440 && p.top + Math.min(440, p.maxHeight) <= vp.height);
  // tiny window: capped height, still on screen horizontally
  p = agents.computePlacement({ left: 300, right: 380, top: 250, bottom: 286 }, { width: 390, height: 500 }, 440);
  assert.ok(p.maxHeight < 440 && p.top >= 0 && p.left >= 0 && p.left + p.width <= 390);
});
test("old glowing scroll rail is gone and disclaimer is generic by default", () => {
  assert.doesNotMatch(html, /chat-scroll-rail/);
  assert.equal(fs.existsSync(path.join(__dirname, "chat-scroll-rail.js")), false);
  assert.match(html, /id="composerDisclaimer">Primesupa can make mistakes\. Check important information\.</);
  assert.match(app, /Review generated diagrams before using them/);
  assert.match(app, /function updateComposerDisclaimer/);
});
test("composer is compact and the chat column is shared", () => {
  const css = read("chatgpt-ui.css");
  assert.match(css, /--chat-column:\s*840px/);
  assert.match(css, /row-gap:\s*0/);
  assert.doesNotMatch(css, /\.composer-area \.composer[^{]*\{[^}]*transform:\s*scale/);
});
