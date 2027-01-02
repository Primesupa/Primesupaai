"use strict";
// The model side, behind one small interface, so the engine never depends on a particular model. Gemini (or any provider) is an adapter:
//   provider.plan(context, { signal }) -> Promise<{ steps?:[], done?:{summary}, say?:string }>
//   provider.planStream?(context, { signal }) -> async iterable of { type:"step", step } | { type:"done", done } | { type:"say", text }
// The runner adds what every provider needs: a timeout, cancellation, tolerant parsing, bounded retries, and typed errors.
class ProviderError extends Error { constructor(kind, message, detail) { super(message || kind); this.kind = kind; this.detail = detail; } }

// Accepts plain JSON, JSON in a code fence, or JSON inside prose. Returns { steps, done, say } or throws ProviderError("malformed").
function parsePlan(text) {
  const raw = String(text == null ? "" : text);
  const candidates = [raw.trim()];
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw); if (fence) candidates.push(fence[1].trim());
  const first = raw.indexOf("{"), last = raw.lastIndexOf("}"); if (first >= 0 && last > first) candidates.push(raw.slice(first, last + 1));
  for (const c of candidates) {
    let value; try { value = JSON.parse(c); } catch { continue; }
    if (!value || typeof value !== "object") continue;
    const steps = Array.isArray(value.steps) ? value.steps.filter(s => s && typeof s === "object" && typeof s.kind === "string").slice(0, 12) : [];
    const done = value.done ? (typeof value.done === "object" ? value.done : { summary: String(value.done) }) : null;
    if (!steps.length && !done && !value.say) continue;
    // A reply holding both a plan and "done" runs the plan first; the model confirms the result on its next turn.
    return { steps, done: steps.length ? null : done, confirmAfter: Boolean(steps.length && done), say: typeof value.say === "string" ? value.say.slice(0, 300) : "" };
  }
  throw new ProviderError("malformed", "The model reply was not a usable plan.", raw.slice(0, 80));
}

function createProviderRunner({ provider, timeoutMs = 20000, retries = 1, backoffMs = 250, sleep = ms => new Promise(r => setTimeout(r, ms)) }) {
  let controller = null;
  const abort = () => { if (controller) { try { controller.abort(); } catch { /* already done */ } } };
  async function once(context) {
    controller = new AbortController(); const { signal } = controller;
    let timer; const timeout = new Promise((_, reject) => { timer = setTimeout(() => { reject(new ProviderError("timeout", "The model took too long.")); try { controller.abort(); } catch { /* */ } }, timeoutMs); });
    const aborted = new Promise((_, reject) => signal.addEventListener("abort", () => reject(new ProviderError("aborted", "The request was cancelled."))));
    try {
      const reply = await Promise.race([provider.plan(context, { signal }), timeout, aborted]);
      return typeof reply === "string" ? parsePlan(reply) : reply && (reply.steps || reply.done || reply.say) ? { steps: reply.steps || [], done: reply.done || null, confirmAfter: Boolean(reply.confirmAfter), say: reply.say || "" } : parsePlan(JSON.stringify(reply || {}));
    } finally { clearTimeout(timer); }
  }
  async function plan(context) {
    let attempt = 0;
    for (;;) {
      try { return await once(context); }
      catch (error) {
        const kind = error instanceof ProviderError ? error.kind : "provider-error";
        // Only transport trouble is retried, and only a bounded number of times. Malformed replies and cancellations are reported, never looped on.
        if ((kind === "provider-error" || kind === "timeout") && attempt < retries) { attempt++; await sleep(backoffMs * attempt); continue; }
        throw error instanceof ProviderError ? error : new ProviderError("provider-error", String(error && error.message || error).slice(0, 120));
      }
    }
  }
  return { plan, abort, ...(typeof provider.planStream === "function" ? { planStream: context => provider.planStream(context, { signal: (controller = new AbortController()).signal }), abortStream: abort } : {}) };
}
// A deterministic provider for tests: replies come from a script, optionally after a delay, optionally failing.
function createMockProvider(script) {
  const calls = []; let i = 0;
  return {
    calls,
    async plan(context, { signal } = {}) {
      calls.push(context);
      const entry = typeof script === "function" ? script(context, calls.length) : script[Math.min(i++, script.length - 1)];
      if (entry && entry.delay) await new Promise((resolve, reject) => { const t = setTimeout(resolve, entry.delay); if (signal) signal.addEventListener("abort", () => { clearTimeout(t); reject(new ProviderError("aborted")); }); });
      if (entry && entry.error) throw new ProviderError(entry.error, "mock failure");
      return entry && entry.reply !== undefined ? entry.reply : entry;
    }
  };
}
module.exports = { parsePlan, createProviderRunner, createMockProvider, ProviderError };
