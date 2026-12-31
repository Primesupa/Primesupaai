#!/usr/bin/env node
"use strict";
// Imports the curated subset of Everything Claude Code (MIT) into backend/src/main/resources/plugins.
// Usage: node scripts/import-ecc.cjs <path to an ECC checkout>
// Only instruction text is imported. Scripts, hooks, slash commands and MCP configs are never copied.
const fs = require("fs");
const path = require("path");

const source = path.resolve(process.argv[2] || "");
if (!process.argv[2] || !fs.existsSync(path.join(source, "skills"))) {
  console.error("Usage: node scripts/import-ecc.cjs <path to ECC checkout>");
  process.exit(2);
}
const root = path.resolve(__dirname, "..", "backend", "src", "main", "resources", "plugins");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "ecc-manifest.json"), "utf8"));
const MAX_SKILL = 12000, MAX_AGENT = 9000;

// Third-party text is untrusted. Anything that looks like it tries to steer the model or the machine is refused.
const SUSPICIOUS = [
  [/ignore (all |any )?(previous|prior|above) (instructions|rules)/i, "override attempt"],
  [/\b(curl|wget)\b[^\n|]*\|\s*(ba)?sh\b/i, "pipe to shell"],
  [/[A-Za-z0-9+\/]{240,}={0,2}/, "long encoded blob"],
  [/\b(?:sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|AIza[A-Za-z0-9_-]{30,}|AKIA[A-Z0-9]{16})\b/, "credential-like string"],
  [/[\u200b-\u200f\u2060\ufeff]/, "invisible characters"],
  [/<script\b/i, "script tag"]
];

function frontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  const meta = {};
  if (match) {
    for (const line of match[1].split(/\r?\n/)) {
      const kv = /^([A-Za-z_-]+):\s*(.*)$/.exec(line);
      if (kv) meta[kv[1]] = kv[2].replace(/^["']|["']$/g, "").trim();
    }
  }
  return { meta, body: match ? text.slice(match[0].length) : text };
}

function titleCase(id) {
  return id.split("-").map(part => part.length <= 3 && /^(ai|ui|ux|api|seo|tdd|e2e|qa)$/.test(part) ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1)).join(" ");
}

function clean(body, limit) {
  let text = body.replace(/\r\n/g, "\n");
  // ECC's own "Prompt Defense Baseline" is replaced by the runtime's untrusted-content rules.
  text = text.replace(/## Prompt Defense Baseline[\s\S]*?(?=\n## |\n# |\n[A-Z][^\n]*\n)/, "");
  text = text.replace(/\n{3,}/g, "\n\n").trim();
  if (text.length > limit) {
    const cut = text.lastIndexOf("\n## ", limit);
    text = text.slice(0, cut > limit * 0.5 ? cut : limit).trimEnd() + "\n\n[Shortened when imported into Primesupa.]";
  }
  return text;
}

const out = { skills: path.join(root, "ecc", "skills"), agents: path.join(root, "ecc", "agents") };
fs.rmSync(path.join(root, "ecc"), { recursive: true, force: true });
fs.mkdirSync(out.skills, { recursive: true });
fs.mkdirSync(out.agents, { recursive: true });
fs.copyFileSync(path.join(source, "LICENSE"), path.join(root, "ecc", "LICENSE"));

let version = "unknown";
try { version = fs.readFileSync(path.join(source, "VERSION"), "utf8").trim(); } catch { /* optional */ }

const catalog = [], refused = [], missing = [];
for (const [agent, groups] of Object.entries(manifest.agents)) {
  for (const kind of ["skills", "specialists"]) {
    for (const rawId of groups[kind]) {
      const isDefault = rawId.endsWith("*");
      const id = rawId.replace(/\*$/, "");
      const file = kind === "skills" ? path.join(source, "skills", id, "SKILL.md") : path.join(source, "agents", id + ".md");
      if (!fs.existsSync(file)) { missing.push(id); continue; }
      const { meta, body } = frontmatter(fs.readFileSync(file, "utf8"));
      const text = clean(body, kind === "skills" ? MAX_SKILL : MAX_AGENT);
      const bad = SUSPICIOUS.find(([re]) => re.test(text));
      if (bad) { refused.push(id + " (" + bad[1] + ")"); continue; }
      fs.writeFileSync(path.join(kind === "skills" ? out.skills : out.agents, id + ".md"), text + "\n");
      const description = (meta.description || "").replace(/\s+/g, " ").slice(0, 280);
      catalog.push({
        id: (kind === "skills" ? "skill:" : "specialist:") + id,
        kind: kind === "skills" ? "skill" : "specialist",
        name: titleCase(id),
        description,
        agent,
        category: agent,
        source: "Everything Claude Code",
        license: "MIT",
        version,
        permissions: kind === "skills" ? ["instructions"] : ["instructions", "delegate"],
        builtin: false,
        defaultInstalled: isDefault,
        resource: "ecc/" + (kind === "skills" ? "skills/" : "agents/") + id + ".md"
      });
    }
  }
}
fs.writeFileSync(path.join(root, "ecc-catalog.json"), JSON.stringify({ source: manifest.source, repository: manifest.repository, license: manifest.license, version, items: catalog }, null, 1) + "\n");
console.log("Imported " + catalog.length + " items (" + catalog.filter(i => i.kind === "skill").length + " skills, " + catalog.filter(i => i.kind === "specialist").length + " specialists).");
if (missing.length) console.log("Missing in source: " + missing.join(", "));
if (refused.length) console.log("Refused by the safety scan: " + refused.join(", "));
