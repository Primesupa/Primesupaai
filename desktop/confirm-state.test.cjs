"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { confirmControl } = require("./confirm-state");

const els = [{ name: "Brushes", automationId: "b1", selected: true }, { name: "Select", automationId: "s1", selected: false }, { name: "Bold", toggleState: "On" }];

test("select is result-confirmed only when the control reads as selected", () => {
  assert.equal(confirmControl({ type: "select", targetName: "Brushes" }, null, els).level, "result-confirmed");
  const miss = confirmControl({ type: "select", targetName: "Select" }, null, els);
  assert.equal(miss.level, "unconfirmed"); assert.match(miss.note, /does NOT read as selected/);
});

test("toggle compares with the earlier state", () => {
  assert.equal(confirmControl({ type: "toggle", targetName: "Bold" }, { toggleState: "Off" }, els).level, "result-confirmed");
  assert.equal(confirmControl({ type: "toggle", targetName: "Bold" }, { toggleState: "On" }, els).level, "unconfirmed");
});

test("invoke is only action-confirmed unless the control shows an active state", () => {
  assert.equal(confirmControl({ type: "invoke", targetName: "Brushes" }, null, els).level, "result-confirmed");
  assert.equal(confirmControl({ type: "invoke", targetName: "Select" }, null, els).level, "action-confirmed");
});

test("a missing or duplicated control never counts as a confirmed result", () => {
  assert.equal(confirmControl({ type: "select", targetName: "Gone" }, null, els).level, "action-confirmed");
  const dup = [{ name: "Tool", selected: true }, { name: "Tool", selected: false }];
  assert.equal(confirmControl({ type: "select", targetName: "Tool" }, null, dup).level, "action-confirmed");
});
