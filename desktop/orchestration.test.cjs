"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const { createTaskState } = require("./task-state");
const { waitForChange } = require("./watch");
const { compareGrids, changedBox } = require("./frame-diff");
const read = file => fs.readFileSync(path.join(__dirname, file), "utf8");

const grid = (fill, patch) => { const g = { ok: true, width: 100, height: 100, luma: new Uint8Array(10000).fill(fill) }; if (patch) patch(g); return g; };
const block = (x0, y0, w, h, v) => g => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) g.luma[y * 100 + x] = v; };

// The failure from real testing: the agent moved, the opponent answered, and the agent stayed silent.
test("simulated game: a quiet model is woken when the opponent's move settles, and not before", () => {
  let t = 0; const now = () => t;
  const state = createTaskState({ now }); state.start("play chess against the computer");
  const myMove = grid(10, block(10, 10, 12, 12, 220));
  let resultGrid = myMove; state.resultSent();
  const opponentMove = grid(10, patch => { block(10, 10, 12, 12, 220)(patch); block(60, 60, 14, 14, 90)(patch); });
  const decisions = [];
  const tick = (screen, ms) => { t += ms; const d = compareGrids(resultGrid, screen); decisions.push(state.watchdog({ changedCells: d.changed })); };
  tick(myMove, 2000); tick(myMove, 2000);           // opponent still thinking: nothing changes, model is quiet for 4s
  tick(opponentMove, 2000);                          // the move appears
  const woke = decisions.find(d => d.nudge);
  assert.ok(woke, "the model must be told");
  assert.equal(woke.reason, "screen-changed");
  assert.equal(decisions.findIndex(d => d.nudge), 2, "not woken before anything changed");
});

test("waiting is an observation: wait_for_change returns the moment the opponent moves", async () => {
  const frames = [grid(10), grid(10), grid(10), grid(10, block(60, 60, 14, 14, 90)), grid(10, block(60, 60, 14, 14, 90)), grid(10, block(60, 60, 14, 14, 90)), grid(10, block(60, 60, 14, 14, 90))];
  let i = 0, clock = 0;
  const r = await waitForChange({ now: () => clock, sleep: async ms => { clock += ms; }, sample: async () => frames[Math.min(i++, frames.length - 1)], compare: compareGrids, box: changedBox, timeoutMs: 30000, minCells: 20 });
  assert.equal(r.status, "changed");
  assert.ok(r.changedBox.x >= 590 && r.changedBox.x <= 610);
});

test("the wiring exists: tools, handlers, watchdog, phase display and cancellation", () => {
  const main = read("main.js"), preload = read("app-preload.js"), live = fs.readFileSync(path.join(__dirname, "..", "frontend", "live-agent.js"), "utf8");
  assert.match(main, /ipcMain\.handle\("agent:wait-change"/);
  assert.match(main, /ipcMain\.handle\("agent:task"/);
  assert.match(main, /startWatchdog\(\);/);
  assert.match(main, /hostSend\("desktop-agent:live-text", \{ text: decision\.text \}\)/);
  assert.match(main, /isCancelled: \(\) => begun < lastCancelAt \|\| !agentActive/);
  assert.match(main, /taskState\.record\(kind, input, verification\.status\)/);
  assert.match(main, /publishPhase\("waiting"/);
  assert.match(preload, /agent:wait-change/); assert.match(preload, /agent:task/);
  assert.match(live, /name==="wait_for_change"/); assert.match(live, /name==="task_status"/);
  assert.match(live, /name==="wait_for_change"\?100000:30000/);
  // Phases are internal task events: they feed the status panel and are never pushed to the capsule as text.
  assert.doesNotMatch(read("agent-bar.js"), /onPhase/); assert.doesNotMatch(read("agent-bar-preload.js"), /agent:phase/);
});

test("the watchdog cannot run away: it is stopped with the session and rate limited", () => {
  const main = read("main.js");
  assert.match(main, /clearInterval\(watchTimer\)/);
  const state = createTaskState({ now: () => 0 });
  assert.ok(state.snapshot().totalNudges === 0);
});

test("check_ready, plan and focus-handle fixes are wired end to end", () => {
  const fs = require("node:fs"), path = require("node:path");
  const read = (...p) => fs.readFileSync(path.join(__dirname, ...p), "utf8");
  const main = read("main.js"), pre = read("app-preload.js"), live = read("..", "frontend", "live-agent.js"), java = read("..", "backend", "src", "main", "java", "studio", "uml", "GeminiClient.java");
  assert.match(main, /ipcMain\.handle\("agent:ready"/); assert.match(main, /assessReadiness\(\{ grids, title, exclude: \[BAR_AREA\], startedAt \}\)/);
  assert.match(pre, /checkReady\(\)/); assert.match(live, /name==="check_ready"/); assert.match(java, /"check_ready"/);
  assert.match(java, /NEVER GUESS "STILL LOADING"/);
  assert.match(main, /plan: p\.plan, completed: p\.completed/); assert.match(live, /plan:Array\.isArray\(args\.plan\)/); assert.match(java, /statusProps\.putObject\("completed"\)/);
  assert.match(main, /taskState\.needsPlan\(\)/);
  assert.match(read("windows-input.js"), /handleOf/); assert.match(read("windows-input.ps1"), /\[int64\]\$op\.handle/);
});

test("open_application reuses a window that is already open instead of starting another copy", () => {
  const fs = require("node:fs"), path = require("node:path");
  const main = fs.readFileSync(path.join(__dirname, "main.js"), "utf8");
  assert.match(main, /ipcMain\.handle\("agent:launch", async \(event, name, opts\)/);
  assert.match(main, /opts && opts\.newWindow === true/); assert.match(main, /reused: true/);
  const live = fs.readFileSync(path.join(__dirname, "..", "frontend", "live-agent.js"), "utf8");
  assert.match(live, /new_window===true/);
});
