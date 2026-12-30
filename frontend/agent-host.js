"use strict";
// Runs the Primesupa desktop agent's live session in an invisible page. It receives a request from the floating
// orb, picks the whole screen automatically, connects voice + vision, and reports problems back to the orb.
(() => {
  const desktop = window.primesupaDesktop;
  const agent = desktop && desktop.agent;
  if (!agent || !window.PrimesupaLiveAgent) return;
  // Each request gets a number. Stopping bumps it, so a start that was still connecting can never block or break the next one.
  let generation = 0;
  const fail = message => { try { agent.setRequestState(false, message); } catch { /* the orb times out on its own */ } };

  function friendly(error) {
    const text = error && error.message ? String(error.message) : "";
    if (/permission|consent/i.test(text)) return "Primesupa can't see your screen yet. Allow screen access and try again.";
    if (/Live vision could not start|busy|limit/i.test(text)) return text.slice(0, 140);
    if (/sign|401|403|session/i.test(text)) return "Please sign in to Primesupa in the main window, then try again.";
    return text ? text.slice(0, 140) : "Primesupa couldn't start. Please try again.";
  }

  async function begin(payload) {
    if (!payload || typeof payload.task !== "string") return;
    const mine = ++generation;
    const stale = () => mine !== generation;
    try {
      const listed = await desktop.screen.list();
      if (!listed || !listed.ok) throw new Error(listed && listed.error === "permission" ? "permission" : "Primesupa couldn't read your screen.");
      const source = (Array.isArray(listed.sources) ? listed.sources : []).find(item => item.kind === "screen");
      if (!source) throw new Error("Primesupa couldn't find a screen to look at.");
      const state = await agent.permissions.status().catch(() => null);
      const micReady = Boolean(state && state.permissions && state.permissions.microphone && state.permissions.microphone.ready);
      const options = {
        window, document, bridge: desktop, source, task: payload.task, mode: payload.mode === "control" ? "control" : "guide",
        includeControls: false, includeMic: micReady,
        speed: typeof payload.speed === "string" ? payload.speed : "fastest", instructions: typeof payload.instructions === "string" ? payload.instructions.slice(0, 600) : "",
        active: typeof payload.active === "string" ? payload.active.slice(0, 120) : "",
        memory: typeof payload.memory === "string" ? payload.memory.slice(0, 1200) : "",
        onError: error => { agent.publishNotice({ text: friendly(error), category: "error", key: "live-start" }); }
      };
      try {
        await window.PrimesupaLiveAgent.start(options);
        if (stale()) { void window.PrimesupaLiveAgent.stop(); return; }
      } catch (error) {
        if (stale()) return;
        // A missing or blocked microphone should never stop typing: retry without voice.
        if (micReady && /microphone|audio|getUserMedia|NotAllowed|NotFound|Permission/i.test(String(error && error.message))) {
          await window.PrimesupaLiveAgent.start({ ...options, includeMic: false });
          agent.publishNotice({ text: "Your microphone isn't available, so you can type to me instead.", category: "intervention", key: "mic-unavailable" });
        } else throw error;
      }
    } catch (error) {
      if (!stale()) fail(friendly(error));
    }
  }

  agent.onRequest(begin);
  agent.onStop(() => { generation += 1; void window.PrimesupaLiveAgent.stop(); });
  agent.onLiveText(payload => {
    const text = payload && typeof payload.text === "string" ? payload.text : "";
    if (text) window.PrimesupaLiveAgent.sendText(text).catch(() => agent.publishNotice({ text: "I couldn't send that message. Please try again.", category: "error", key: "send-failed" }));
  });
  agent.onMicToggle(() => { window.PrimesupaLiveAgent.toggleMic(); });
  agent.onMicDisable(() => { window.PrimesupaLiveAgent.disableMic(); });
  window.addEventListener("beforeunload", () => { void window.PrimesupaLiveAgent.stop(); }, { once: true });
})();
