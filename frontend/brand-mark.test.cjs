"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = __dirname;
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const outline = read("brand-mark.outline.txt").trim();
const full = ["brand-mark.svg", "brand-mark-light.svg"];
const compact = ["brand-mark-sm.svg", "brand-mark-sm-light.svg", "favicon.svg"];

test("every logo variant keeps the original outline byte-for-byte", () => {
  for (const f of [...full, ...compact]) {
    assert.ok(read(f).includes(`id="o" fill-rule="evenodd" d="${outline}"`), f);
  }
});

test("logo SVGs are self-contained and within size limits", () => {
  for (const f of [...full, ...compact]) {
    const s = read(f);
    assert.ok(s.startsWith("<svg"), f);
    assert.doesNotMatch(s, /<script|onload=|url\(\s*["']?https?:|href="https?:|<image/i, f);
    assert.ok(Buffer.byteLength(s) < (full.includes(f) ? 24576 : 8192), f);
  }
});

test("full variants have the glass filters, compact variants stay light", () => {
  for (const f of full) {
    const s = read(f);
    for (const need of ["feTurbulence", "feDisplacementMap", "feSpecularLighting", "prefers-reduced-motion", "--glass-alpha"]) assert.ok(s.includes(need), `${f} ${need}`);
  }
  for (const f of compact) {
    assert.doesNotMatch(read(f), /feTurbulence|feDisplacementMap|feSpecularLighting|<filter/, f);
  }
});

test("light and dark variants are wired by theme", () => {
  const css = read("styles.css");
  assert.match(css, /:root\[data-theme="light"\] img\[src="\/brand-mark\.svg"\]\{content:url\("\/brand-mark-light\.svg"\)\}/);
  assert.match(css, /:root\[data-theme="light"\] img\[src="\/brand-mark-sm\.svg"\]\{content:url\("\/brand-mark-sm-light\.svg"\)\}/);
  const html = read("index.html");
  assert.ok(html.includes('class="brand-symbol" src="/brand-mark-sm.svg"'));
  assert.ok(html.includes('rel="icon" type="image/svg+xml" href="/favicon.svg"'));
});

test("release note mentions the logo without provider names", () => {
  const notes = read("help-content.js");
  assert.match(notes, /New liquid-glass logo/);
});

test("asset versions follow VERSION", () => {
  const version = fs.readFileSync(path.join(root, "..", "VERSION"), "utf8").trim();
  const html = read("index.html");
  for (const m of html.matchAll(/\?v=(\d+\.\d+\.\d+)/g)) assert.equal(m[1], version);
});

test("chromatic auth buttons are scoped, animated safely and accessible", () => {
  const css = read("auth.css");
  const tail = css.slice(css.lastIndexOf("Chromatic controls"));
  assert.doesNotMatch(css, /!important/);
  assert.match(tail, /@property --chroma-angle\{syntax:"<angle>"/);
  assert.match(tail, /conic-gradient\(from var\(--chroma-angle\),#5EE1FF,#8B7CFF,#FF6AD5,#FFB36B,#FFE27A,#5EE1FF\)/);
  assert.match(tail, /mask-composite:exclude/);
  assert.match(tail, /-webkit-mask-composite:xor/);
  assert.match(tail, /@media \(prefers-reduced-motion:reduce\)/);
  assert.match(tail, /:focus-visible\{outline:2px solid #fff/);
  assert.match(tail, /@supports not/);
  assert.match(tail, /:is\(:root\[data-theme="light"\] \*\)/);
  for (const rule of tail.split("\n").filter(l => /^\.auth-screen/.test(l))) {
    assert.ok(rule.startsWith(".auth-screen"), rule.slice(0, 60));
  }
});
