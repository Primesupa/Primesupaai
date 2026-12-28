"use strict";
// Small syntax highlighter for chat code blocks. It only wraps text in <span> elements through the DOM, never innerHTML,
// and the text content of a block is always exactly the original code, so copying still works.
(function (root) {
  const KEYWORDS = {
    js: "async await break case catch class const continue default delete do else export extends false finally for from function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while yield",
    py: "and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield self print",
    java: "abstract boolean break byte case catch char class const continue default do double else enum extends final finally float for if implements import instanceof int interface long new null package private protected public return short static super switch this throw throws true false try void volatile while var record",
    c: "auto break case char const continue default do double else enum extern float for goto if int long register return short signed sizeof static struct switch typedef union unsigned void volatile while include define bool true false null nullptr class public private protected namespace using template new delete this virtual override",
    sql: "select from where insert into values update set delete create table alter drop join left right inner outer on group by order having limit as and or not null primary key foreign references distinct union index view",
    sh: "if then else elif fi for while do done case esac function in echo cd ls cat grep export sudo git npm pip node python",
    go: "break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var true false nil",
    rust: "as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while",
    json: "true false null",
    html: "html head body div span a p ul ol li h1 h2 h3 script style link meta img button input form table tr td th",
    css: "important"
  };
  const ALIASES = { javascript: "js", jsx: "js", ts: "js", typescript: "js", tsx: "js", node: "js", python: "py", python3: "py", java: "java", kotlin: "java", csharp: "java", cs: "java", scala: "java", c: "c", cpp: "c", "c++": "c", h: "c", sql: "sql", bash: "sh", shell: "sh", zsh: "sh", sh: "sh", powershell: "sh", go: "go", golang: "go", rust: "rust", rs: "rust", json: "json", html: "html", xml: "html", css: "css", scss: "css" };
  const sets = {};
  const wordsFor = key => (sets[key] || (sets[key] = new Set(String(KEYWORDS[key] || "").split(" ").filter(Boolean))));

  // Returns [{ t: "kw" | "str" | "com" | "num" | "fn" | "", v: "text" }]. The values always join back to the exact input.
  function tokenize(code, language) {
    const text = String(code || "");
    if (text.length > 20000) return [{ t: "", v: text }];
    const key = ALIASES[String(language || "").toLowerCase()] || "";
    const hash = key === "py" || key === "sh";
    const sql = key === "sql", ci = sql;
    const out = [];
    let i = 0, plain = "";
    const flush = () => { if (plain) { out.push({ t: "", v: plain }); plain = ""; } };
    const push = (t, v) => { flush(); out.push({ t, v }); };
    while (i < text.length) {
      const ch = text[i], two = text.slice(i, i + 2);
      if ((two === "//" && !hash && key !== "json" && key !== "sql") || (hash && ch === "#") || (sql && two === "--")) {
        let j = text.indexOf("\n", i); if (j < 0) j = text.length; push("com", text.slice(i, j)); i = j; continue;
      }
      if (two === "/*" && key !== "py" && key !== "sh") {
        let j = text.indexOf("*/", i + 2); j = j < 0 ? text.length : j + 2; push("com", text.slice(i, j)); i = j; continue;
      }
      if (ch === '"' || ch === "'" || ch === "`") {
        let j = i + 1;
        while (j < text.length && text[j] !== ch && !(text[j] === "\n" && ch !== "`")) { if (text[j] === "\\") j++; j++; }
        j = Math.min(text.length, j + 1); push("str", text.slice(i, j)); i = j; continue;
      }
      if (/[0-9]/.test(ch) && !/[A-Za-z_]/.test(text[i - 1] || "")) {
        let j = i + 1; while (j < text.length && /[0-9a-fA-FxX._]/.test(text[j])) j++; push("num", text.slice(i, j)); i = j; continue;
      }
      if (/[A-Za-z_$]/.test(ch)) {
        let j = i + 1; while (j < text.length && /[A-Za-z0-9_$]/.test(text[j])) j++;
        const word = text.slice(i, j);
        if (key && wordsFor(key).has(ci ? word.toLowerCase() : word)) push("kw", word);
        else if (key && text[j] === "(") push("fn", word);
        else plain += word;
        i = j; continue;
      }
      plain += ch; i++;
    }
    flush();
    return out;
  }

  function highlight(code, language) {
    const fragment = document.createDocumentFragment();
    for (const token of tokenize(code, language)) {
      if (!token.t) { fragment.append(document.createTextNode(token.v)); continue; }
      const span = document.createElement("span"); span.className = "tok-" + token.t; span.textContent = token.v; fragment.append(span);
    }
    return fragment;
  }

  const api = { tokenize, highlight };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PrimesupaHighlight = api;
})(typeof window !== "undefined" ? window : globalThis);
