"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { tokenize } = require("./code-highlight");
const join = tokens => tokens.map(t => t.v).join("");

test("tokens always join back to the exact original code", () => {
  const samples = ["def reverse(text):\n    return text[::-1]  # flip\n", "const a = `x ${1}` + 'it\\'s'; // done", "SELECT * FROM t WHERE id = 3 -- one", "<div class=\"a\">&amp;</div>", "plain text with no language", "/* open comment never closed", "'unterminated string\nnext line"];
  for (const code of samples) for (const lang of ["python", "javascript", "sql", "html", "", "weird"]) assert.equal(join(tokenize(code, lang)), code);
});

test("keywords, strings, comments, numbers and calls are classified", () => {
  const kinds = tokenize('def f(x):\n    return "hi" + 42  # note', "python").filter(t => t.t).map(t => t.t + ":" + t.v);
  assert.deepEqual(kinds, ["kw:def", "fn:f", "kw:return", 'str:"hi"', "num:42", "com:# note"]);
});

test("unknown languages are left plain and huge blocks are not processed", () => {
  assert.deepEqual(tokenize("let x = 1", "nonsense").filter(t => t.t === "kw"), []);
  assert.equal(tokenize("x".repeat(30000), "js").length, 1);
});

test("sql keywords match in any case", () => {
  assert.ok(tokenize("select a from b", "sql").some(t => t.t === "kw" && t.v === "select"));
});
