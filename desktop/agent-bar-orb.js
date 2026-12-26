"use strict";
// The Primesupa orb: a small rotating cloud of points. It breathes when idle and spins faster while thinking.
// While someone is talking it melts into a Siri-style wave line, and while a song plays into musical notes turning
// on a round staff. All three are drawn on the same tiny 64px canvas, so the size never changes, and are paused when the window is hidden.
(() => {
  const canvas = document.getElementById("orb-canvas");
  const bar = document.getElementById("bar");
  if (!canvas || !bar) return;
  const context = canvas.getContext("2d");
  if (!context) return;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const size = 64;
  canvas.width = size * ratio;
  canvas.height = size * ratio;
  context.scale(ratio, ratio);
  const count = 620;
  const points = [];
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const radius = Math.sqrt(1 - y * y);
    const theta = i * 2.399963229728653;
    points.push({ x: Math.cos(theta) * radius, y, z: Math.sin(theta) * radius, phase: random() * 6.283 });
  }
  const mix = (a, b, t) => a + (b - a) * t;
  function colour(t) {
    // sky blue and black: the lighter half of the cloud is sky blue, the rest fades to near black
    if (t < 0.55) { const k = t / 0.55; return [mix(125, 56, k), mix(211, 189, k), mix(252, 248, k)]; }
    const k = (t - 0.55) / 0.45;
    return [mix(34, 5, k), mix(48, 8, k), mix(66, 14, k)];
  }
  const settings = { idle: { amp: 0.1, speed: 0.5 }, listening: { amp: 0.2, speed: 0.9 }, thinking: { amp: 0.12, speed: 2.6 }, speaking: { amp: 0.28, speed: 1.2 } };
  // ---- Wave line (talking) ----
  const CURVES = 4, SAMPLES = 64, X_RANGE = 2;
  const BASE_CENTER = [-0.35, 0.4, 0.05, -0.7], FREQ_MUL = [1, 1.3, 0.75, 1.55], FLOW_MUL = [1, 1.2, 0.85, 1.4], WOBBLE_RATE = [1.3, 1.7, 2.1, 1.1], SEED = [0.3, 2.1, 4.2, 5.4];
  const WAVE = {
    listening: { amp: 0.06, ampLevel: 0.5, freq: 2.6, freqLevel: 1.6, flow: 2.4, spread: 0.55, width: 1, wobble: 0.3, fill: 0.26, f: [1, 0.8, 0.65, 0.5] },
    speaking: { amp: 0.06, ampLevel: 0.6, freq: 2.8, freqLevel: 3.2, flow: 3.4, spread: 1, width: 1.05, wobble: 0.3, fill: 0.3, f: [1, 0.9, 0.8, 0.7] }
  };
  const WAVE_COLOURS = ["56,189,248", "125,211,252", "34,211,238", "224,242,254"];
  const waveX = new Float32Array(SAMPLES), waveN = new Float32Array(SAMPLES), waveEdge = new Float32Array(SAMPLES), waveY = new Float32Array(SAMPLES);
  for (let j = 0; j < SAMPLES; j++) { const u = j / (SAMPLES - 1); waveX[j] = 3 + u * (size - 6); waveN[j] = (u * 2 - 1) * X_RANGE; const e = 1 - (u * 2 - 1) ** 2; waveEdge[j] = e * e; }
  const wavePhase = new Float32Array(SEED), waveAmp = new Float32Array(CURVES);
  let waveClock = 0, waveLevel = 0;
  const swing = x => 0.5 - 0.5 * Math.cos(x);
  function drawWave(dt, t, alpha, speaking, voice) {
    const p = speaking ? WAVE.speaking : WAVE.listening;
    waveClock += dt;
    const energy = speaking ? 0.3 + 0.24 * swing(waveClock * 12.4) + 0.16 * swing(waveClock * 6 + 1.2) : Math.max(0.14, voice);
    waveLevel += (energy - waveLevel) * (energy > waveLevel ? 0.35 : 0.12);
    const level = Math.min(1, waveLevel), cy = size / 2, halfH = size * 0.5, freq = p.freq + p.freqLevel * level;
    context.save();
    context.globalCompositeOperation = "lighter";
    for (let k = CURVES - 1; k >= 0; k--) {
      const target = (p.amp + p.ampLevel * level) * p.f[k];
      waveAmp[k] += (target - waveAmp[k]) * 0.25;
      wavePhase[k] += dt * p.flow * FLOW_MUL[k];
      const wob = 1 - p.wobble * (0.5 + 0.5 * Math.sin(waveClock * WOBBLE_RATE[k] + SEED[k]));
      const amp = waveAmp[k] * wob * halfH;
      if (amp < 0.05) continue;
      const c = p.spread * BASE_CENTER[k], fk = freq * FREQ_MUL[k];
      for (let j = 0; j < SAMPLES; j++) {
        const u = (waveN[j] - c) / p.width, u4 = u * u * u * u, env = 2 / (2 + u4);
        waveY[j] = amp * env * env * waveEdge[j] * Math.sin(fk * waveN[j] - wavePhase[k]);
      }
      context.beginPath();
      context.moveTo(waveX[0], cy - waveY[0]);
      for (let j = 1; j < SAMPLES; j++) context.lineTo(waveX[j], cy - waveY[j]);
      for (let j = SAMPLES - 1; j >= 0; j--) context.lineTo(waveX[j], cy + waveY[j]);
      context.closePath();
      context.globalAlpha = Math.min(1, p.fill * alpha);
      context.fillStyle = "rgb(" + WAVE_COLOURS[k] + ")";
      context.fill();
      context.globalAlpha = Math.min(1, 0.85 * alpha);
      context.strokeStyle = "rgb(" + WAVE_COLOURS[k] + ")";
      context.lineWidth = 0.7;
      context.stroke();
    }
    context.globalAlpha = Math.min(1, 0.5 * alpha);
    context.fillStyle = "rgb(" + WAVE_COLOURS[1] + ")";
    context.fillRect(3, cy - 0.3, size - 6, 0.6);
    context.restore();
  }
  // ---- Music notes on a round staff (a song is playing) ----
  const NOTES = [{ a: 0.0, line: 1 }, { a: 1.05, line: 3 }, { a: 2.1, line: 0 }, { a: 3.15, line: 2 }, { a: 4.2, line: 4 }, { a: 5.25, line: 1 }];
  let musicAngle = 0;
  function drawMusic(dt, t, alpha) {
    musicAngle += dt * 0.9;
    const cx = size / 2, cy = size / 2, beat = 1 + Math.sin(t * 5.2) * 0.035;
    context.save();
    context.translate(cx, cy);
    context.scale(beat, beat);
    context.rotate(musicAngle);
    context.lineWidth = 0.55;
    for (let i = 0; i < 5; i++) {
      context.beginPath();
      context.arc(0, 0, 9 + i * 2.8, 0, 6.283);
      context.strokeStyle = "rgba(125,211,252," + (0.55 * alpha).toFixed(2) + ")";
      context.stroke();
    }
    for (const note of NOTES) {
      const radius = 9 + note.line * 2.8 + 1.4;
      context.save();
      context.rotate(note.a);
      context.translate(radius, 0);
      // the stem points outwards from the staff, so every note keeps its place as the whole thing turns
      for (const [colour, width] of [["rgba(5,8,14," + (0.85 * alpha).toFixed(2) + ")", 1.9], ["rgba(125,211,252," + alpha.toFixed(2) + ")", 0.8]]) {
        context.strokeStyle = colour;
        context.lineWidth = width;
        context.beginPath(); context.moveTo(1.8, 0); context.lineTo(6.6, 0); context.quadraticCurveTo(8.2, 1.4, 7.2, 3.4); context.stroke();
      }
      context.fillStyle = "rgba(56,189,248," + alpha.toFixed(2) + ")";
      context.strokeStyle = "rgba(5,8,14," + (0.9 * alpha).toFixed(2) + ")";
      context.lineWidth = 0.5;
      context.beginPath(); context.ellipse(0, 0, 2.6, 1.8, -0.4, 0, 6.283); context.fill(); context.stroke();
      context.restore();
    }
    context.restore();
  }
  let waveMix = 0, musicMix = 0, talkingUntil = 0;
  let angle = 0, last = 0, level = 0.1;
  function frame(time) {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    if (time - last < 33) return;
    const dt = Math.min(0.1, (time - last) / 1000 || 0.033);
    last = time;
    // Someone is talking: the assistant is speaking, or the microphone hears the person.
    const voice = Number(bar.dataset.voice) || 0;
    const speakingNow = bar.dataset.state === "speaking";
    if (voice > 0.08 && bar.dataset.state === "listening") talkingUntil = time + 700;
    const talking = speakingNow || time < talkingUntil;
    const musicOn = bar.dataset.music === "on";
    waveMix += ((talking ? 1 : 0) - waveMix) * 0.22;
    musicMix += ((musicOn && !talking ? 1 : 0) - musicMix) * 0.14;
    if (waveMix < 0.01) waveMix = 0;
    if (musicMix < 0.01) musicMix = 0;
    const state = settings[bar.dataset.state] || settings.idle;
    level += (state.amp - level) * 0.08;
    angle += dt * state.speed;
    const t = time / 1000;
    const cos = Math.cos(angle), sin = Math.sin(angle), tilt = 0.35, ct = Math.cos(tilt), st = Math.sin(tilt);
    context.clearRect(0, 0, size, size);
    const orbAlpha = 1 - Math.max(waveMix, musicMix);
    const pulse = 1 + (bar.dataset.state === "speaking" ? Math.sin(t * 9) * 0.05 : bar.dataset.state === "listening" ? Math.sin(t * 5) * 0.04 : Math.sin(t * 1.6) * 0.02);
    for (const p of points) {
      const wobble = 1 + level * Math.sin(p.phase + t * 2 + p.x * 3 + p.y * 2.2) * 0.9;
      const px = p.x * wobble, py = p.y * wobble, pz = p.z * wobble;
      const rx = px * cos + pz * sin, rz = -px * sin + pz * cos;
      const ry = py * ct - rz * st, rz2 = py * st + rz * ct;
      const scale = 25 * pulse * (0.9 + rz2 * 0.08);
      const [r, g, b] = colour(Math.max(0, Math.min(1, 0.5 + (rx * 0.5 - ry * 0.55) * 0.55)));
      if (orbAlpha <= 0) break;
      context.fillStyle = "rgba(" + (r | 0) + "," + (g | 0) + "," + (b | 0) + "," + ((0.3 + 0.7 * (rz2 + 1) / 2) * orbAlpha).toFixed(2) + ")";
      context.beginPath();
      context.arc(size / 2 + rx * scale, size / 2 + ry * scale, 0.75 + (rz2 + 1) * 0.35, 0, 6.283);
      context.fill();
    }
    if (waveMix > 0) drawWave(dt, t, waveMix, speakingNow, voice);
    if (musicMix > 0) drawMusic(dt, t, musicMix);
  }
  requestAnimationFrame(frame);
})();
