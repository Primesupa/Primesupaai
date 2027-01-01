"use strict";
// Draws the capsule's one indicator: soft layered waves inside a dark pill. Dark grey when idle, colourful while the person is speaking,
// a slow quiet sweep while a task is processing. It reads two plain flags from the bar (data-mic, data-busy) and the real microphone level
// (data-voice) and hands them to indicator-model.js, which decides the look. It does not draw when the window is hidden or once it has settled at idle.
(() => {
  const canvas = document.getElementById("indicator");
  const bar = document.getElementById("bar");
  const model = window.PrimesupaIndicatorModel && window.PrimesupaIndicatorModel.createIndicatorModel();
  if (!canvas || !bar || !model) return;
  const context = canvas.getContext("2d");
  if (!context) return;
  const W = 72, H = 34, ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = W * ratio; canvas.height = H * ratio;
  context.scale(ratio, ratio);
  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mix = (a, b, t) => a + (b - a) * t;
  // The grey each ribbon fades to at rest, and the colour it takes while speaking.
  const RIBBONS = [
    { grey: [58, 58, 64], hot: [64, 156, 255], freq: 1.6, speed: 1.1, phase: 0, height: 1 },
    { grey: [50, 50, 56], hot: [191, 90, 242], freq: 2.2, speed: -1.4, phase: 2.1, height: 0.8 },
    { grey: [44, 44, 50], hot: [255, 100, 130], freq: 2.9, speed: 1.9, phase: 4.2, height: 0.6 }
  ];
  let last = 0, clock = 0, painted = false;
  const rgb = (c, a) => "rgba(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + "," + a + ")";

  function roundedClip() {
    context.beginPath();
    const r = H / 2;
    context.moveTo(r, 0); context.lineTo(W - r, 0); context.arc(W - r, r, r, -Math.PI / 2, Math.PI / 2);
    context.lineTo(r, H); context.arc(r, r, r, Math.PI / 2, Math.PI * 1.5); context.closePath();
  }
  function draw(v) {
    context.clearRect(0, 0, W, H);
    context.save();
    roundedClip(); context.clip();
    const base = context.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, "#1d1d21"); base.addColorStop(1, "#141417");
    context.fillStyle = base; context.fillRect(0, 0, W, H);
    context.globalCompositeOperation = "lighter";
    const mid = H / 2, swing = (H / 2 - 3) * Math.min(1, v.amp);
    for (const ribbon of RIBBONS) {
      const c = [mix(ribbon.grey[0], ribbon.hot[0], v.colour), mix(ribbon.grey[1], ribbon.hot[1], v.colour), mix(ribbon.grey[2], ribbon.hot[2], v.colour)];
      const alpha = mix(0.5, 0.78, v.colour);
      context.beginPath();
      context.moveTo(0, mid);
      for (let x = 0; x <= W; x += 2) {
        const edge = Math.sin((x / W) * Math.PI); // the wave calms toward both ends of the pill
        const y = mid + Math.sin((x / W) * Math.PI * 2 * ribbon.freq + clock * ribbon.speed + ribbon.phase) * swing * edge * ribbon.height;
        context.lineTo(x, y);
      }
      for (let x = W; x >= 0; x -= 2) {
        const edge = Math.sin((x / W) * Math.PI);
        const y = mid - Math.sin((x / W) * Math.PI * 2 * ribbon.freq + clock * ribbon.speed + ribbon.phase + 0.8) * swing * edge * ribbon.height;
        context.lineTo(x, y);
      }
      context.closePath();
      context.fillStyle = rgb(c, alpha * Math.min(1, 0.35 + v.amp * 2.4 + v.colour));
      context.fill();
    }
    // Processing: one soft light drifting across, clearly different from the voice waves.
    if (v.mode === "processing") {
      const sweep = ((clock * 0.35) % 1.4) * (W + 40) - 40;
      const band = context.createLinearGradient(sweep - 22, 0, sweep + 22, 0);
      band.addColorStop(0, "rgba(150,170,200,0)"); band.addColorStop(0.5, "rgba(150,170,200,0.16)"); band.addColorStop(1, "rgba(150,170,200,0)");
      context.fillStyle = band; context.fillRect(0, 0, W, H);
    }
    context.restore();
    context.strokeStyle = "rgba(255,255,255,0.08)"; context.lineWidth = 1;
    roundedClip(); context.stroke();
  }
  function frame(time) {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    if (time - last < 33) return;
    const dt = Math.min(0.1, (time - last) / 1000 || 0.033);
    last = time;
    const mic = bar.dataset.mic === "on", busy = bar.dataset.busy === "on";
    const v = model.update({ busy, mic, level: Number(bar.dataset.voice) || 0, now: time }, dt);
    // Settled at idle: keep the one painted frame and do no more work.
    if (v.mode === "idle" && v.colour === 0 && v.amp < 0.045 && painted) return;
    clock += dt * (reduced() ? 0 : 1);
    draw(v); painted = true;
    bar.dataset.indicator = v.mode;
  }
  requestAnimationFrame(frame);
})();
