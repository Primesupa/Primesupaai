"use strict";
// The Primesupa orb: a small rotating cloud of points. It breathes when idle, swells while listening or speaking
// and spins faster while thinking. Drawn on a tiny canvas, paused when the window is hidden.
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
  let angle = 0, last = 0, level = 0.1;
  function frame(time) {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    if (time - last < 33) return;
    const dt = Math.min(0.1, (time - last) / 1000 || 0.033);
    last = time;
    const state = settings[bar.dataset.state] || settings.idle;
    level += (state.amp - level) * 0.08;
    angle += dt * state.speed;
    const t = time / 1000;
    const cos = Math.cos(angle), sin = Math.sin(angle), tilt = 0.35, ct = Math.cos(tilt), st = Math.sin(tilt);
    context.clearRect(0, 0, size, size);
    const pulse = 1 + (bar.dataset.state === "speaking" ? Math.sin(t * 9) * 0.05 : bar.dataset.state === "listening" ? Math.sin(t * 5) * 0.04 : Math.sin(t * 1.6) * 0.02);
    for (const p of points) {
      const wobble = 1 + level * Math.sin(p.phase + t * 2 + p.x * 3 + p.y * 2.2) * 0.9;
      const px = p.x * wobble, py = p.y * wobble, pz = p.z * wobble;
      const rx = px * cos + pz * sin, rz = -px * sin + pz * cos;
      const ry = py * ct - rz * st, rz2 = py * st + rz * ct;
      const scale = 25 * pulse * (0.9 + rz2 * 0.08);
      const [r, g, b] = colour(Math.max(0, Math.min(1, 0.5 + (rx * 0.5 - ry * 0.55) * 0.55)));
      context.fillStyle = "rgba(" + (r | 0) + "," + (g | 0) + "," + (b | 0) + "," + (0.3 + 0.7 * (rz2 + 1) / 2).toFixed(2) + ")";
      context.beginPath();
      context.arc(size / 2 + rx * scale, size / 2 + ry * scale, 0.75 + (rz2 + 1) * 0.35, 0, 6.283);
      context.fill();
    }
  }
  requestAnimationFrame(frame);
})();
