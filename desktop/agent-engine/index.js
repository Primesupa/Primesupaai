"use strict";
// Builds one Supacactus engine from its parts. Every dependency is injected, so the same code runs in the app (real capture, UI Automation, input)
// and in tests (deterministic fakes). Nothing in this folder touches Electron, the network, or the file system directly.
const { createEngine } = require("./core");
const { createGate } = require("./gate");
const { createSteerHub } = require("./steer");
const { createPerception } = require("./perception");
const { createActionEngine } = require("./action-engine");
const { createHarness } = require("./harness");
const { createSessionChain } = require("./session-chain");
const { createProviderRunner } = require("./provider");
const { waitForSettle } = require("./settle");

function createSupacactusEngine({ services, provider, store, consent = null, now = Date.now, say = () => {}, providerOptions = {}, options = {} }) {
  const engine = createEngine({ now });
  const gate = createGate();
  const perception = createPerception({ engine, capture: services.capture, inspect: services.inspect, foreground: services.foreground, now });
  // After an action: wait briefly, then take a NEWER frame and compare it with the one the action was planned on.
  const observer = {
    sameWindow: bound => perception.sameWindow(bound),
    revalidate: async action => (services.revalidate ? Boolean(await services.revalidate(action)) : false),
    async afterAction(action, { settleMs = 180, isCancelled = () => false, planned } = {}) {
      await new Promise(r => setTimeout(r, Math.min(settleMs, 800)));
      if (isCancelled()) return {};
      const before = perception.last();
      const obs = await perception.observe();
      const diff = services.compare && before && before.grid && obs.grid ? services.compare(before.grid, obs.grid, action) : null;
      return { frame: obs.frame, diff, uia: { before: before && before.window || {}, after: services.describe ? services.describe(obs) : { ...(obs.window || {}) } }, sample: services.sample ? await services.sample(action) : undefined };
    }
  };
  const executor = { execute: services.execute, release: services.release };
  const actions = createActionEngine({ engine, gate, executor, observer, consent, now, ...(options.actions || {}) });
  const steer = createSteerHub({ engine, onStop: () => { gate.onCancel(); }, now });
  const runner = provider ? createProviderRunner({ provider, ...providerOptions }) : null;
  const session = store ? createSessionChain({ store, now }) : null;
  // Stop also aborts the model request in flight, so a late reply has nothing to act on.
  engine.on(event => { if (event.type === "cancel" && runner) runner.abort(); });
  const settle = services.capture ? opts => waitForSettle({ capture: () => services.capture(), changed: (a, b) => (services.compare ? (services.compare(a, b) || {}).percent > 0.3 : a !== b), now, ...opts }) : null;
  const harness = runner ? createHarness({ engine, steer, perception, actions, provider: runner, session, say, settle, now, ...(options.harness || {}) }) : null;
  return { engine, gate, steer, perception, actions, harness, session, runner, stop: reason => { const r = engine.cancel(reason || "stopped by the person"); return r; } };
}
module.exports = { createSupacactusEngine };
