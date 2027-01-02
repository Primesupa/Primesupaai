"use strict";
// The agent loop. One task, one loop, owned by the engine:
//   receive request -> local reflex? -> observe (fresh frame + UIA) -> plan (model) -> validate -> act (streamed when safe) -> verify -> repeat
// until the objective is completed WITH evidence, cancelled, or failed. The model proposes; this loop decides when anything may run.
// (Concept: BUA Dive's AgentHarness::run_with_events, re-implemented for Electron; it is provider-agnostic and is tested with a mock provider.)
const reflexLib = require("./reflex");
const { COORD } = { COORD: new Set(["click", "doubleClick", "rightClick", "move", "drag", "drop", "scroll", "shape", "art", "draw"]) };
const { ProviderError } = require("./provider");

const DRAWING = /\b(draw|paint|sketch|doodle|illustrat\w*|colou?r in)\b/i;

function reflexToAction(cmd) {
  switch (cmd.type) {
    case "launch": return { kind: "launch", args: { name: cmd.app, command: cmd.command }, target: cmd.app, expect: { needle: cmd.app } };
    case "keys": return { kind: "keys", args: { keys: cmd.keys }, target: cmd.keys };
    case "scroll": return { kind: "scroll", args: { x: 500, y: 500, direction: cmd.direction, amount: cmd.amount }, target: "scroll " + cmd.direction };
    case "window": return { kind: "keys", args: { keys: cmd.state === "minimize" ? "win+down" : "win+up" }, target: cmd.state + " window" };
    default: return null;
  }
}

function createHarness({ engine, steer, perception, actions, provider, session, say = () => {}, settle = null, reflex = reflexLib, now = Date.now, maxTurns = 30, maxMalformed = 2, maxDoneRefusals = 2 }) {
  async function run(request) {
    const started = engine.startTask(request);
    if (!started.ok) {
      // A second request while one runs is steering, never a second loop.
      if (started.error === "task-running" && steer) { const r = steer.push(request); return { outcome: "steered", steer: r }; }
      return { outcome: "refused", error: started.error };
    }
    const generation = started.generation;
    if (session) session.begin(request, { taskId: started.taskId });
    const trail = [], problems = [];
    let boundWindow = null, turns = 0, malformed = 0, doneRefusals = 0, lastSummary = "", screenChanged = false, drewVerified = false, anyAction = false, answerOnly = false;
    const alive = () => engine.running && engine.generation === generation;
    const finishWith = (outcome, summary) => {
      lastSummary = summary || lastSummary;
      if (outcome === "cancelled") { if (session) session.end("cancelled", lastSummary); return { outcome, summary: lastSummary, turns, trail, cancelled: true }; }
      engine.finish(outcome, lastSummary); if (session) session.end(outcome, lastSummary);
      return { outcome, summary: lastSummary, turns, trail };
    };

    // ---- 1. Local fast path: only complete, unambiguous commands, and only when the interface state is known.
    try {
      const cmd = reflex.match(request);
      if (cmd) {
        const first = await perception.observe({ needUia: false });
        const may = reflex.mayRunNow(cmd, { window: first.window });
        if (may.ok && alive()) {
          const act = reflexToAction(cmd);
          if (act) {
            const rec = await actions.run({ ...act, frame: first.frame, boundWindow: null, runId: "reflex" });
            trail.push({ via: "reflex", kind: rec.kind, status: rec.status });
            if (session) session.action(rec);
            if (rec.status === "verified") return finishWith("completed", "Done: " + rec.target + ".");
            if (!alive()) return finishWith("cancelled", "Stopped.");
            problems.push({ kind: rec.kind, status: rec.status, reason: rec.verification && rec.verification.reason || rec.error });
          }
        }
      }
    } catch { /* a broken fast path falls back to the model */ }

    // One step of a plan. Returns "ok" (verified, carry on), "stop" (anything else: what followed it is no longer trustworthy) or "cancelled".
    async function runStep(step, obs, token) {
      if (!engine.isCurrent(token)) { trail.push({ via: "model", discarded: "plan-invalidated" }); return "stop"; }
      const coordinate = COORD.has(step.kind);
      if (coordinate && screenChanged && step.layoutStable !== true) { trail.push({ via: "harness", replan: "screen-changed-before-coordinate-step" }); return "stop"; }
      const rec = await actions.run({ kind: step.kind, args: step.args || {}, target: step.target, expect: step.expect || {}, frame: screenChanged ? engine.frame : obs.frame, boundWindow, runId: "t" + started.taskId, authorized: false });
      anyAction = true;
      trail.push({ via: "model", kind: rec.kind, status: rec.status, reason: rec.verification && rec.verification.reason || rec.error });
      if (session) session.action(rec);
      if (rec.status === "cancelled") return "cancelled";
      if (rec.status === "verified") { screenChanged = true; { const seen = perception.last(); if (seen && seen.window && seen.window.hwnd) boundWindow = seen.window; } if (["shape", "art", "draw"].includes(rec.kind)) drewVerified = true; return "ok"; }
      problems.push({ kind: rec.kind, status: rec.status, reason: rec.verification && rec.verification.reason || rec.error });
      return "stop";
    }

    // ---- 2. The loop.
    for (; turns < maxTurns; turns++) {
      if (!alive()) return finishWith("cancelled", "Stopped.");
      if (steer) steer.drain();
      if (!alive()) return finishWith("cancelled", "Stopped.");
      engine.transition("observing", "turn " + turns);
      const obs = await perception.observe();
      if (!alive()) return finishWith("cancelled", "Stopped.");
      if (!obs.sources.capture && !obs.sources.uia) { problems.push({ kind: "observe", status: "failed", reason: "no-observation-source" }); if (turns >= 2) return finishWith("failed", "I could not see the screen."); continue; }
      boundWindow = obs.window && obs.window.hwnd ? obs.window : null;
      engine.transition("planning", "asking the model");
      const token = engine.beginRequest();
      const context = { objective: engine.snapshot().objective, corrections: engine.snapshot().corrections, frame: { id: obs.frame.id, seq: obs.frame.seq }, screen: obs.compact, window: obs.window, session: session ? session.context() : null, problems: problems.slice(-5), turn: turns };
      let response;
      try {
        if (typeof provider.planStream === "function") {
          // Streamed: each step runs as soon as it arrives and passes validation, while the rest of the reply is still coming.
          response = { steps: [], done: null, say: "", streamed: true };
          let broke = false;
          for await (const event of provider.planStream(context)) {
            if (!engine.isCurrent(token)) break;
            if (event.type === "say") { response.say = event.text; say(event.text); }
            else if (event.type === "done") response.done = event.done;
            else if (event.type === "step" && !broke) {
              const r = await runStep(event.step, obs, token);
              if (r === "cancelled") { engine.endRequest(token); return finishWith("cancelled", "Stopped."); }
              if (r !== "ok") { broke = true; if (provider.abortStream) provider.abortStream(); }
              response.streamedSteps = (response.streamedSteps || 0) + 1;
            }
          }
          if (response.streamedSteps) { engine.endRequest(token); if (!alive()) return finishWith("cancelled", "Stopped."); continue; }
        } else response = await provider.plan(context);
      }
      catch (error) {
        engine.endRequest(token);
        if (!engine.isCurrent(token)) { if (!alive()) return finishWith("cancelled", "Stopped."); continue; } // a correction arrived while waiting: plan again with it
        const kind = error instanceof ProviderError ? error.kind : "provider-error";
        if (kind === "aborted") { if (!alive()) return finishWith("cancelled", "Stopped."); continue; }
        if (kind === "malformed" && ++malformed <= maxMalformed) { problems.push({ kind: "model", status: "failed", reason: "malformed-reply" }); continue; }
        return finishWith("failed", kind === "timeout" ? "The model did not answer in time." : "The model could not be reached.");
      }
      engine.endRequest(token);
      // A reply that arrives after Stop, or after a correction changed the goal, must never act.
      if (!engine.isCurrent(token)) { engine.events(); if (!alive()) return finishWith("cancelled", "Stopped."); trail.push({ via: "model", discarded: "late-reply" }); continue; }
      if (response.say) say(response.say);

      // ---- 3. Steps: validate, run through the action engine one at a time, stop on the first thing that is not verified.
      if (response.steps && response.steps.length) {
        for (const step of response.steps) {
          const r = await runStep(step, obs, token);
          if (r === "cancelled") return finishWith("cancelled", "Stopped.");
          if (r !== "ok") break;
        }
        if (!alive()) return finishWith("cancelled", "Stopped.");
        continue;
      }

      // ---- 4. Waiting for something outside the agent (a page, a download, an opponent's move) never ends the task.
      if (response.wait && settle) {
        engine.transition("waiting", String(response.wait.for || "change"));
        const outcome = await settle({ timeoutMs: Math.min(15000, Number(response.wait.timeoutMs) || 5000), isCancelled: () => !alive() });
        trail.push({ via: "harness", wait: outcome && outcome.result });
        if (!alive()) return finishWith("cancelled", "Stopped.");
        continue;
      }

      // ---- 5. "done" is a claim. It is accepted only with evidence.
      if (response.done) {
        answerOnly = Boolean(response.done.answerOnly) || (!anyAction && !/\b(open|click|type|draw|paint|save|close|go to|search|play|move|drag|scroll)\b/i.test(engine.snapshot().objective));
        const unresolved = anyAction && trail.filter(t => t.kind).slice(-1)[0] && trail.filter(t => t.kind).slice(-1)[0].status !== "verified";
        let refusal = "";
        if (!answerOnly && !anyAction) refusal = "Nothing was done yet, so there is nothing to confirm.";
        else if (DRAWING.test(engine.snapshot().objective) && !drewVerified && !answerOnly) refusal = "Nothing has marked the canvas yet.";
        else if (unresolved) refusal = "The last action was not verified.";
        if (!refusal) return finishWith("completed", String(response.done.summary || "Done.").slice(0, 200));
        if (++doneRefusals > maxDoneRefusals) return finishWith("uncertain", "I could not confirm this worked: " + refusal);
        problems.push({ kind: "done", status: "refused", reason: refusal }); continue;
      }
      if (++malformed > maxMalformed) return finishWith("failed", "The model gave no usable next step.");
    }
    return finishWith("uncertain", "I ran out of steps before I could confirm the result.");
  }
  return { run, reflexToAction };
}
module.exports = { createHarness, reflexToAction };
