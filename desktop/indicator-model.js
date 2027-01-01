"use strict";
// The capsule's single indicator. This file only decides what it should look like; agent-bar-indicator.js draws it.
// Three separate things can be true and they are never mixed up:
//   speaking   - the microphone is on AND the person's voice is actually coming in (real microphone level, with a short hold so it does not flicker)
//   processing - a task is running and the person is not speaking (model work, actions, checks)
//   idle       - nothing is happening: it settles into dark grey
// `colour` is 0 (dark grey) to 1 (full colours) and `amp` is how much the waves move; both glide toward their targets instead of jumping.
const SPEAK_ON = 0.09, SPEAK_OFF = 0.05, HOLD_MS = 450;
const TARGET = Object.freeze({
  idle: { colour: 0, amp: 0.04 },
  processing: { colour: 0.32, amp: 0.16 },
  speaking: { colour: 1, amp: 0.3 }
});
const clamp01 = v => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));

function createIndicatorModel() {
  let mode = "idle", colour = 0, amp = TARGET.idle.amp, level = 0, speakingUntil = 0;
  // input: { busy, mic, level, now } ; dt in seconds
  function update(input, dt) {
    const now = Number.isFinite(input.now) ? input.now : 0;
    const raw = input.mic ? clamp01(input.level) : 0;
    // A quick rise and a slow fall keeps the wave following the voice without jitter.
    level += (raw - level) * (raw > level ? 0.6 : 0.18);
    if (input.mic && (level >= SPEAK_ON || (now < speakingUntil && level >= SPEAK_OFF))) speakingUntil = now + HOLD_MS;
    const speaking = Boolean(input.mic) && now < speakingUntil;
    mode = speaking ? "speaking" : input.busy ? "processing" : "idle";
    const target = TARGET[mode];
    const goal = mode === "speaking" ? target.amp + clamp01(level) * 0.7 : target.amp;
    const step = Math.max(0, Math.min(0.25, dt || 0));
    colour += (target.colour - colour) * (1 - Math.exp(-step * (target.colour > colour ? 7 : 3.2)));
    amp += (goal - amp) * (1 - Math.exp(-step * (goal > amp ? 12 : 4)));
    if (colour < 0.004 && target.colour === 0) colour = 0;
    return view();
  }
  function view() { return { mode, colour, amp, level }; }
  return { update, view };
}

if (typeof module !== "undefined" && module.exports) module.exports = { createIndicatorModel, TARGET, SPEAK_ON, SPEAK_OFF, HOLD_MS };
else window.PrimesupaIndicatorModel = { createIndicatorModel };
