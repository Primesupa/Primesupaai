"use strict";

const fs = require("node:fs");
const path = require("node:path");

const MAX_FILE_BYTES = 1_000_000;
const MAX_RESULTS = 500;
const ALLOWED_EXTENSIONS = new Set([".md", ".txt", ".json", ".csv", ".yaml", ".yml", ".puml", ".mmd"]);
const BLOCKED_NAMES = new Set([".git", "node_modules", ".ssh", ".aws", ".azure"]);

function createLocalWorkspace({ root }) {
  const requestedRoot = path.resolve(root);
  fs.mkdirSync(requestedRoot, { recursive: true, mode: 0o700 });
  // Use the real path (Windows 8.3 short names, symlinked temp folders, drive-letter case) so the containment checks compare like with like.
  const workspaceRoot = fs.realpathSync.native(requestedRoot);

  function resolveRelative(relativePath) {
    if (typeof relativePath !== "string" || !relativePath.trim() || relativePath.length > 500) throw new Error("invalid-path");
    const normalized = relativePath.replace(/\\/g, "/");
    if (normalized.startsWith("/") || /^[A-Za-z]:/.test(normalized) || normalized.split("/").some(part => !part || part === "." || part === ".." || BLOCKED_NAMES.has(part.toLowerCase()))) {
      throw new Error("invalid-path");
    }
    const target = path.resolve(workspaceRoot, normalized);
    if (target !== workspaceRoot && !target.startsWith(workspaceRoot + path.sep)) throw new Error("invalid-path");
    return target;
  }

  function isInside(candidate) {
    // path.relative is case-insensitive on Windows and ignores short/long spelling of separators.
    const rel = path.relative(workspaceRoot, candidate);
    return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
  }

  async function ensureInside(target, allowMissing = false) {
    const parent = allowMissing ? path.dirname(target) : target;
    let real;
    try { real = await fs.promises.realpath(parent); }
    catch (error) { if (allowMissing && error.code === "ENOENT") return; throw error; }
    if (!isInside(real)) throw new Error("invalid-path");
  }

  async function list() {
    const entries = [];
    async function walk(dir, depth) {
      if (depth > 5 || entries.length >= MAX_RESULTS) return;
      const names = await fs.promises.readdir(dir, { withFileTypes: true });
      for (const entry of names) {
        if (entries.length >= MAX_RESULTS) break;
        if (entry.name.startsWith(".") || BLOCKED_NAMES.has(entry.name.toLowerCase()) || entry.isSymbolicLink()) continue;
        const full = path.join(dir, entry.name);
        const relative = path.relative(workspaceRoot, full).split(path.sep).join("/");
        if (entry.isDirectory()) await walk(full, depth + 1);
        else if (entry.isFile() && ALLOWED_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
          const stat = await fs.promises.stat(full);
          entries.push({ path: relative, bytes: stat.size, modifiedAt: stat.mtimeMs });
        }
      }
    }
    await walk(workspaceRoot, 0);
    return { ok: true, files: entries };
  }

  async function read(relativePath) {
    const target = resolveRelative(relativePath);
    if (!ALLOWED_EXTENSIONS.has(path.extname(target).toLowerCase())) throw new Error("unsupported-file");
    await ensureInside(target);
    const stat = await fs.promises.lstat(target);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_FILE_BYTES) throw new Error("file-not-readable");
    return { ok: true, path: relativePath, content: await fs.promises.readFile(target, "utf8") };
  }

  async function write(relativePath, content) {
    const target = resolveRelative(relativePath);
    if (!ALLOWED_EXTENSIONS.has(path.extname(target).toLowerCase())) throw new Error("unsupported-file");
    if (typeof content !== "string" || Buffer.byteLength(content, "utf8") > MAX_FILE_BYTES) throw new Error("content-too-large");
    await fs.promises.mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
    await ensureInside(target, true);
    try {
      const existing = await fs.promises.lstat(target);
      if (!existing.isFile() || existing.isSymbolicLink()) throw new Error("file-not-writable");
    } catch (error) { if (error.code !== "ENOENT") throw error; }
    await fs.promises.writeFile(target, content, { encoding: "utf8", mode: 0o600, flag: "w" });
    return { ok: true, path: relativePath, bytes: Buffer.byteLength(content, "utf8") };
  }

  async function search(query) {
    if (typeof query !== "string" || query.trim().length < 2 || query.length > 200) throw new Error("invalid-query");
    const needle = query.toLocaleLowerCase();
    const files = await list();
    const matches = [];
    for (const file of files.files) {
      if (matches.length >= 100) break;
      if (file.bytes > MAX_FILE_BYTES) continue;
      const result = await read(file.path);
      const lines = result.content.split(/\r?\n/);
      lines.forEach((line, index) => {
        if (matches.length < 100 && line.toLocaleLowerCase().includes(needle)) {
          matches.push({ path: file.path, line: index + 1, excerpt: line.slice(0, 240) });
        }
      });
    }
    return { ok: true, matches };
  }

  return Object.freeze({ list, read, write, search, root: workspaceRoot });
}

module.exports = { createLocalWorkspace, MAX_FILE_BYTES, ALLOWED_EXTENSIONS };
