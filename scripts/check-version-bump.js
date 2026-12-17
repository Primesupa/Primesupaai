"use strict";

const fs = require("node:fs");

function needsVersionBump(changedFiles) {
  const files = (changedFiles || []).map(file => String(file).trim()).filter(Boolean);
  if (files.includes("VERSION")) return false;
  return files.some(file =>
    /^(?:frontend|backend)\//.test(file) &&
    !/\.test\.[^/]+$/.test(file)
  );
}

function main() {
  const args = process.argv.slice(2);
  if (args.length) {
    finish(args);
    return;
  }
  let input = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", chunk => { input += chunk; });
  process.stdin.on("end", () => finish(input.split(/\r?\n/).filter(Boolean)));
}

function finish(files) {
  if (needsVersionBump(files)) {
    console.error("Version bump required: changes under frontend/ or backend/ must bump VERSION.");
    process.exitCode = 1;
  }
}

if (require.main === module) main();

module.exports = { needsVersionBump };
