"use strict";
// A library of drawing templates for the desktop agent. Every template is built from code with a seed, so the same
// subject comes out differently each time (different window counts, tree shapes, flame lobes, wheel spokes...).
// A template returns { w, h, paths } where paths are SVG path strings in a w by h box with true proportions.
(function (root) {
  function rng(seed) {
    let a = (Number(seed) || 1) >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const f = n => Math.round(n * 10) / 10;
  const circ = (cx, cy, r) => `M${f(cx - r)} ${f(cy)} A${f(r)} ${f(r)} 0 1 1 ${f(cx + r)} ${f(cy)} A${f(r)} ${f(r)} 0 1 1 ${f(cx - r)} ${f(cy)}`;
  const ell = (cx, cy, rx, ry) => `M${f(cx - rx)} ${f(cy)} A${f(rx)} ${f(ry)} 0 1 1 ${f(cx + rx)} ${f(cy)} A${f(rx)} ${f(ry)} 0 1 1 ${f(cx - rx)} ${f(cy)}`;
  const rect = (x, y, w, h) => `M${f(x)} ${f(y)} L${f(x + w)} ${f(y)} L${f(x + w)} ${f(y + h)} L${f(x)} ${f(y + h)} Z`;
  const line = (x1, y1, x2, y2) => `M${f(x1)} ${f(y1)} L${f(x2)} ${f(y2)}`;
  // Diagonal hatching inside a rectangle: the standard way to shade.
  function hatch(x, y, w, h, gap, slant) {
    const out = [], s = slant === undefined ? h * 0.6 : slant;
    for (let i = gap; i < w + s; i += gap) out.push(line(Math.min(x + i, x + w), y + (i > w ? (i - w) / s * h : 0), Math.max(x + i - s, x), y + (i < s ? h - i / s * h : h)));
    return out;
  }
  function wheel(cx, cy, r, spokes) {
    const out = [circ(cx, cy, r), circ(cx, cy, r * 0.68), circ(cx, cy, r * 0.22), circ(cx, cy, r * 0.08)];
    for (let i = 0; i < spokes; i++) { const a = i / spokes * Math.PI * 2; out.push(line(cx + Math.cos(a) * r * 0.22, cy + Math.sin(a) * r * 0.22, cx + Math.cos(a) * r * 0.68, cy + Math.sin(a) * r * 0.68)); }
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; out.push(line(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8, cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95)); }
    return out;
  }
  // A bumpy outline of rounded lobes along a polyline: clouds, bushes, tree canopies, smoke puffs and flames.
  function lobes(cx, cy, rx, ry, n, bump, r) {
    const pts = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 - Math.PI / 2; pts.push([cx + Math.cos(a) * rx * (0.88 + r() * 0.12), cy + Math.sin(a) * ry * (0.88 + r() * 0.12)]); }
    let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
      const nx = mx - cx, ny = my - cy, l = Math.hypot(nx, ny) || 1, k = bump * (0.8 + r() * 0.4);
      d += ` Q${f(mx + nx / l * k)} ${f(my + ny / l * k)} ${f(q[0])} ${f(q[1])}`;
    }
    return d + " Z";
  }

  function vehicle(r, p) {
    const base = 300, rad = p.rad, wx1 = p.wx1, wx2 = p.wx2, out = [];
    const mid = (p.wr + p.re) / 2;
    out.push(`M40 ${base} L40 ${p.hood + 45} C40 ${p.hood + 12} 80 ${p.hood} 150 ${p.hood - 8} L${p.wf} ${p.hood - 22} L${p.wr} ${p.roof} L${p.re} ${p.roof} L${p.wb} ${p.deck - 8} L${940} ${p.deck} C976 ${p.deck + 8} 984 ${p.deck + 50} 984 ${p.deck + 85} L984 ${base} Z`);
    out.push(`M${p.wf + 28} ${p.hood - 26} L${p.wr + 4} ${p.roof + 16} L${mid - 8} ${p.roof + 16} L${mid - 8} ${p.hood - 26} Z`);
    out.push(`M${mid + 8} ${p.hood - 26} L${mid + 8} ${p.roof + 16} L${p.re - 4} ${p.roof + 16} L${p.wb - 22} ${p.hood - 26} Z`);
    out.push(line(mid, p.roof + 6, mid, base - 70));
    out.push(line(60, p.hood + 52, 960, p.hood + 52 - (p.hood - p.deck) * 0.1));
    out.push(line(wx1 + rad + 30, base - 52, wx2 - rad - 30, base - 52));
    out.push(`M${mid - 70} ${p.hood + 22} L${mid - 40} ${p.hood + 22}`, `M${mid + 90} ${p.hood + 22} L${mid + 120} ${p.hood + 22}`);
    out.push(`M44 ${p.hood + 50} L110 ${p.hood + 40} L110 ${p.hood + 70} L44 ${p.hood + 78} Z`);
    out.push(`M900 ${p.deck + 20} L972 ${p.deck + 32} L970 ${p.deck + 56} L900 ${p.deck + 48} Z`);
    out.push(`M44 ${base - 24} L130 ${base - 24} M880 ${base - 24} L980 ${base - 24}`);
    out.push(`M${p.wf + 10} ${p.hood - 14} C${p.wf - 20} ${p.hood - 14} ${p.wf - 28} ${p.hood - 4} ${p.wf - 28} ${p.hood + 8}`);
    // wheel arches then wheels
    for (const wx of [wx1, wx2]) { out.push(`M${wx - rad - 14} ${base} A${rad + 14} ${rad + 14} 0 0 1 ${wx + rad + 14} ${base}`); out.push(...wheel(wx, base - 2, rad, p.spokes)); }
    if (p.spoiler) out.push(`M910 ${p.deck - 6} L930 ${p.deck - 38} L985 ${p.deck - 38} L972 ${p.deck + 2}`, line(930, p.deck - 38, 925, p.deck));
    out.push(line(10, base + rad - 14, 990, base + rad - 14));
    for (let i = 0; i < 9; i++) out.push(line(80 + i * 105 + r() * 20, base + rad - 4, 130 + i * 105 + r() * 20, base + rad - 4));
    out.push(...hatch(wx1 - rad, base - rad * 1.1, rad * 2, rad * 0.9, 12, 40).slice(0, 0));
    return { w: 1000, h: base + rad + 10, paths: out };
  }

  function airplane(r) {
    const out = [`M40 190 C40 160 120 140 300 138 L840 132 C880 132 960 150 985 170 L985 180 C960 200 880 220 840 222 L300 222 C120 222 40 215 40 190 Z`];
    out.push(`M40 190 C60 170 110 160 170 156`, `M130 178 L190 172 L190 150 L135 160 Z`);
    out.push(`M770 132 L880 20 L940 20 L900 132`, `M830 132 L905 40`);
    out.push(`M430 205 L540 205 L420 335 L330 335 Z`, `M430 150 L540 150 L420 30 L340 30 Z`);
    out.push(ell(430, 252, 58, 20), `M376 252 L484 252`, ell(380, 135, 40, 14));
    const n = 14 + Math.floor(r() * 8);
    for (let i = 0; i < n; i++) out.push(`M${190 + i * (590 / n)} 165 l12 0 l0 14 l-12 0 Z`);
    out.push(`M40 192 L985 192`, `M610 132 L610 222`, `M200 136 L200 222`);
    out.push(`M980 175 L930 180`, line(60, 205, 110, 205));
    return { w: 1000, h: 350, paths: out };
  }

  function skyscraper(r) {
    const cols = 4 + Math.floor(r() * 4), rows = 12 + Math.floor(r() * 10), W = 360, H = 1000;
    const out = [`M20 ${H} L20 140 L60 140 L60 90 L${W - 60} 90 L${W - 60} 140 L${W - 20} 140 L${W - 20} ${H} Z`, line(W / 2, 90, W / 2, 10), line(W / 2 - 10, 40, W / 2 + 10, 40)];
    const cw = (W - 120) / cols, ch = (H - 260) / rows;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) if (r() > 0.1) out.push(rect(60 + i * cw + cw * 0.14, 170 + j * ch + ch * 0.16, cw * 0.72, ch * 0.66));
    out.push(rect(W / 2 - 40, H - 80, 80, 80), line(W / 2, H - 80, W / 2, H));
    out.push(...hatch(W - 100, 150, 80, H - 150, 16, 60));
    return { w: W, h: H, paths: out };
  }

  function skyline(r) {
    const out = []; let x = 0;
    while (x < 960) {
      const w = 80 + r() * 90, h = 150 + r() * 330, top = 500 - h;
      out.push(rect(x, top, w, h));
      const cols = Math.max(2, Math.floor(w / 28)), rows = Math.floor(h / 36);
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) if (r() > 0.25) out.push(rect(x + 8 + i * ((w - 16) / cols), top + 14 + j * 34, (w - 16) / cols - 6, 18));
      if (r() > 0.6) out.push(line(x + w / 2, top, x + w / 2, top - 40));
      x += w + 6 + r() * 14;
    }
    out.push(line(0, 500, 1000, 500));
    return { w: 1000, h: 520, paths: out };
  }

  function house(r) {
    const out = [rect(100, 300, 600, 380), `M60 300 L400 80 L740 300 Z`, `M60 300 L400 80 L740 300`, `M140 300 L400 130 L660 300`, rect(560, 120, 60, 130), rect(550, 105, 80, 20)];
    out.push(rect(330, 470, 140, 210), circ(450, 580, 7), line(400, 470, 400, 680));
    for (const x of [150, 540]) { out.push(rect(x, 380, 120, 110), line(x + 60, 380, x + 60, 490), line(x, 435, x + 120, 435), rect(x - 10, 490, 140, 14)); }
    out.push(line(0, 680, 800, 680), `M300 680 L500 680 L520 710 L280 710 Z`);
    for (let i = 0; i < 9; i++) out.push(line(120 + i * 70, 690, 140 + i * 70, 705));
    for (let i = 0; i < 6; i++) out.push(line(120, 330 + i * 12, 690, 330 + i * 12).replace(/M120 /, "M" + (120 + i * 3) + " "));
    out.push(`M580 105 C560 70 600 55 585 20 C575 -5 610 -10 600 -30`);
    return { w: 800, h: 720, paths: out.map(d => d), pad: 40 };
  }

  function treeOak(r) {
    const out = [`M270 800 C285 700 280 640 262 580 L338 580 C322 640 315 700 330 800 Z`, `M262 580 C230 540 190 520 160 500`, `M338 580 C370 540 410 520 440 500`, `M300 600 L300 520`];
    out.push(lobes(300, 280, 270, 230, 11 + Math.floor(r() * 4), 55, r));
    out.push(lobes(300, 300, 190, 150, 9, 38, r));
    for (let i = 0; i < 5; i++) { const cx = 190 + r() * 220, cy = 170 + r() * 230; out.push(`M${f(cx)} ${f(cy)} q14 -22 30 -4 q12 -26 32 0`); }
    for (let i = 0; i < 9; i++) out.push(`M${275 + r() * 50} ${620 + i * 20} q${(r() - 0.5) * 14} 8 ${(r() - 0.5) * 8} 16`);
    for (let i = 0; i < 16; i++) { const x = 120 + r() * 360, y = 150 + r() * 280; out.push(`M${f(x)} ${f(y)} q10 -12 20 0`); }
    out.push(line(180, 800, 420, 800), line(210, 812, 380, 812));
    return { w: 600, h: 830, paths: out };
  }

  function treePine(r) {
    const out = [rect(180, 720, 40, 80)], tiers = 4 + Math.floor(r() * 2);
    for (let i = 0; i < tiers; i++) {
      const top = i === 0 ? 20 : 20 + i * (600 / tiers) - 10, bot = 20 + (i + 1) * (600 / tiers) + 70, half = 70 + i * (120 / tiers) + 20 * i * 0.5, teeth = 3 + i;
      let d = `M200 ${f(top)} L${f(200 + half)} ${f(bot)}`;
      for (let k = 1; k <= teeth * 2; k++) d += ` L${f(200 + half - (2 * half) * k / (teeth * 2))} ${f(bot + (k % 2 ? 14 : 0))}`;
      d += " Z";
      out.push(d, `M200 ${f(top + 30)} L200 ${f(bot - 6)}`, `M${f(200 - half * 0.45)} ${f(top + (bot - top) * 0.55)} L${f(200 - half * 0.2)} ${f(bot - 10)}`, `M${f(200 + half * 0.45)} ${f(top + (bot - top) * 0.55)} L${f(200 + half * 0.2)} ${f(bot - 10)}`);
    }
    out.push(line(110, 800, 290, 800));
    return { w: 400, h: 820, paths: out };
  }

  function cloud(r) {
    const out = [], n = 5 + Math.floor(r() * 3); let d = "M120 300"; let x = 120;
    const radii = []; for (let i = 0; i < n; i++) radii.push(50 + r() * 70);
    const span = 640; const total = radii.reduce((a, b) => a + b, 0);
    radii.forEach((rad, i) => { const w = radii[i] / total * span; const nx = x + w; d += ` C${f(x)} ${f(300 - rad * 1.7)} ${f(nx)} ${f(300 - rad * 1.7)} ${f(nx)} 300`.replace(/C(\S+) (\S+) (\S+) (\S+) (\S+) 300/, (m, a, b, c, dd, e) => `C${a} ${b} ${c} ${dd} ${e} 300`); x = nx; });
    d = `M100 320 C40 320 20 250 90 240 C80 160 180 120 240 170 C270 80 400 70 440 150 C520 110 620 150 610 220 C700 220 720 320 640 320 Z`;
    out.push(d, `M170 300 C220 270 300 270 340 300`, `M400 290 C440 268 500 270 540 296`, `M150 250 C170 220 210 210 240 220`, `M430 180 C460 160 500 165 520 190`);
    return { w: 760, h: 360, paths: out };
  }

  function sun(r) {
    const out = [circ(300, 300, 110), circ(300, 300, 95)], n = 16 + Math.floor(r() * 3) * 2;
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, L = i % 2 ? 40 : 90; out.push(line(300 + Math.cos(a) * 140, 300 + Math.sin(a) * 140, 300 + Math.cos(a) * (140 + L), 300 + Math.sin(a) * (140 + L))); }
    return { w: 600, h: 600, paths: out };
  }

  function moon(r) {
    const out = [`M300 40 A260 260 0 1 0 560 300 A200 200 0 1 1 300 40 Z`, circ(200, 300, 28), circ(260, 440, 18), circ(150, 420, 14), circ(240, 180, 20)];
    for (let i = 0; i < 10; i++) out.push(`M${60 + r() * 480} ${60 + r() * 480} l6 0 M${60 + r() * 480} ${60 + r() * 480} l0 6`.slice(0, 0) || line(0, 0, 0, 0).slice(0, 0));
    return { w: 600, h: 600, paths: out.filter(Boolean) };
  }

  function mountains(r) {
    const out = []; let x = 0; const peaks = [];
    while (x < 1000) { const w = 220 + r() * 220, h = 160 + r() * 260; peaks.push([x + w / 2, 480 - h, x, x + w, h]); x += w * 0.65; }
    for (const [px, py, x0, x1, h] of peaks) {
      out.push(`M${f(x0)} 480 L${f(px - 12)} ${f(py + 14)} L${f(px)} ${f(py)} L${f(px + 14)} ${f(py + 16)} L${f(Math.min(x1, 1000))} 480`);
      out.push(`M${f(px - 70)} ${f(py + 70)} L${f(px - 40)} ${f(py + 50)} L${f(px - 22)} ${f(py + 78)} L${f(px)} ${f(py + 52)} L${f(px + 24)} ${f(py + 80)} L${f(px + 44)} ${f(py + 52)} L${f(px + 74)} ${f(py + 74)}`);
      for (let i = 1; i < 7; i++) out.push(line(px + i * 9, py + 60 + i * 20, px + 46 + i * 16, py + 120 + i * 30).replace(/L(\S+) (\S+)$/, (m, a, b) => `L${Math.min(Number(a), x1)} ${Math.min(Number(b), 478)}`));
    }
    out.push(line(0, 480, 1000, 480), line(0, 492, 1000, 492));
    return { w: 1000, h: 500, paths: out };
  }

  function flames(r, cx, base, w, h, layers) {
    const out = [];
    for (let k = 0; k < layers; k++) {
      const s = 1 - k * 0.28, ww = w * s, hh = h * s, tongues = 4 + Math.floor(r() * 3);
      let d = `M${f(cx - ww / 2)} ${f(base)}`;
      for (let i = 0; i < tongues; i++) {
        const x0 = cx - ww / 2 + i * ww / tongues, x1 = x0 + ww / tongues, tipx = x0 + (x1 - x0) * (0.3 + r() * 0.4), tipy = base - hh * (0.45 + r() * 0.55) * (1 - Math.abs(i - tongues / 2) / tongues * 0.8);
        d += ` C${f(x0)} ${f(base - hh * 0.3)} ${f(tipx - 18)} ${f(tipy + hh * 0.25)} ${f(tipx)} ${f(tipy)} C${f(tipx + 14)} ${f(tipy + hh * 0.3)} ${f(x1 + 6)} ${f(base - hh * 0.25)} ${f(x1)} ${f(base)}`;
      }
      out.push(d + " Z");
    }
    return out;
  }
  function fire(r) { const out = flames(r, 350, 700, 640, 620, 3); out.push(circ(350, 700, 0.1).slice(0, 0)); out.push(`M60 700 Q350 740 640 700`); return { w: 700, h: 760, paths: out.filter(Boolean) }; }

  function explosion(r) {
    const n = 14 + Math.floor(r() * 5), pts = []; let d = "";
    for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2, rad = i % 2 ? 150 + r() * 40 : 270 + r() * 100; pts.push([450 + Math.cos(a) * rad, 450 + Math.sin(a) * rad]); }
    d = "M" + pts.map(p => `${f(p[0])} ${f(p[1])}`).join(" L") + " Z";
    const out = [d, lobes(450, 450, 130, 120, 9, 30, r), lobes(450, 470, 70, 66, 7, 18, r)];
    for (let i = 0; i < 14; i++) { const a = r() * Math.PI * 2, d1 = 330 + r() * 120, d2 = d1 + 30 + r() * 60; out.push(line(450 + Math.cos(a) * d1, 450 + Math.sin(a) * d1, 450 + Math.cos(a) * d2, 450 + Math.sin(a) * d2)); }
    return { w: 900, h: 900, paths: out };
  }

  function smoke(r) {
    const out = []; let y = 930, x = 260, rad = 60;
    for (let i = 0; i < 7; i++) { out.push(lobes(x, y, rad * 1.2, rad, 7 + Math.floor(r() * 3), rad * 0.35, r)); y -= rad * 1.1; x += (r() - 0.35) * 40; rad += 12 + r() * 8; }
    return { w: 600, h: 1000, paths: out.map(d => d) };
  }

  function mountainsSea(r) { return mountains(r); }

  function flower(r) {
    const out = [], n = 7 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), px = -sa, py = ca; const tx = 300 + ca * 150, ty = 220 + sa * 150, bx = 300 + ca * 40, by = 220 + sa * 40; out.push(`M${f(bx)} ${f(by)} C${f(bx + ca * 60 + px * 70)} ${f(by + sa * 60 + py * 70)} ${f(tx + px * 50)} ${f(ty + py * 50)} ${f(tx)} ${f(ty)} C${f(tx - px * 50)} ${f(ty - py * 50)} ${f(bx + ca * 60 - px * 70)} ${f(by + sa * 60 - py * 70)} ${f(bx)} ${f(by)}`, line(bx + ca * 20, by + sa * 20, tx - ca * 25, ty - sa * 25)); }
    out.push(circ(300, 220, 42), circ(300, 220, 28), `M300 262 C290 400 330 520 300 720`, `M300 480 C220 440 150 450 120 380 C190 380 260 410 300 480`, `M300 560 C380 520 450 540 490 470 C420 460 340 490 300 560`, line(210, 720, 390, 720));
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; out.push(line(300 + Math.cos(a) * 12, 220 + Math.sin(a) * 12, 300 + Math.cos(a) * 24, 220 + Math.sin(a) * 24)); }
    return { w: 600, h: 740, paths: out };
  }

  function cat(r) {
    const out = [`M120 330 C100 200 130 90 150 60 L260 170 C330 150 470 150 540 170 L650 60 C670 90 700 200 680 330 C690 480 560 600 400 600 C240 600 110 480 120 330 Z`, `M165 110 L235 185`, `M635 110 L565 185`, `M180 120 L245 190 L170 220 Z`, `M620 120 L555 190 L630 220 Z`];
    for (const s of [-1, 1]) { const ex = 400 + s * 135; out.push(`M${ex - 62} 340 C${ex - 30} 290 ${ex + 30} 290 ${ex + 62} 340 C${ex + 30} 380 ${ex - 30} 380 ${ex - 62} 340 Z`, ell(ex, 336, 14, 34), circ(ex + 8, 322, 6), `M${ex - 70} 275 C${ex - 30} 250 ${ex + 30} 250 ${ex + 70} 275`); }
    out.push(`M365 415 L435 415 L400 452 Z`, `M400 452 L400 490 M400 490 C380 520 345 515 335 495 M400 490 C420 520 455 515 465 495`);
    for (let i = 0; i < 3; i++) { out.push(`M${300 - i * 12} ${455 + i * 16} L${130 - i * 14} ${440 + i * 38}`, `M${500 + i * 12} ${455 + i * 16} L${670 + i * 14} ${440 + i * 38}`); }
    for (let i = 0; i < 4; i++) out.push(`M${360 + i * 27} 190 L${365 + i * 27} 245`, `M${300 + i * 50} 600 q10 -30 0 -60`.slice(0, 0));
    for (let i = 0; i < 10; i++) { const a = 180 + i * 45; out.push(`M${a + 100} 560 l12 20`, `M${700 - a - 100 + 100} 555 l-10 18`.slice(0, 0)); }
    return { w: 800, h: 640, paths: out.filter(Boolean) };
  }

  function rat(r, beard) {
    const out = [`M100 330 C100 250 190 190 330 190 C420 190 480 215 520 250 L720 280 C760 285 780 300 790 315 C780 330 760 340 720 345 L520 380 C470 430 400 450 300 450 C170 450 100 400 100 330 Z`];
    out.push(`M430 215 C410 130 480 100 520 140 C550 175 540 225 510 245 Z`, `M452 205 C445 160 480 140 505 165`, circ(600, 292, 14), circ(603, 290, 5), circ(790, 318, 12));
    out.push(`M190 340 C60 360 50 440 20 480 C10 500 60 495 110 470`.slice(0, 0));
    out.push(`M110 360 C50 380 40 460 10 500 C-10 520 70 520 120 480`.slice(0, 0));
    out.push(`M104 345 C60 350 30 400 30 450 C30 500 90 520 130 495`, `M120 395 C100 420 100 450 120 470`.slice(0, 0));
    out.push(`M250 450 L240 520 L300 520 L310 450`, `M410 440 L420 520 L480 520 L470 445`, line(230, 520, 310, 520), line(410, 520, 490, 520), `M240 520 l-12 14 M270 520 l-6 16 M300 520 l4 14`, `M420 520 l-12 14 M450 520 l-6 16 M480 520 l4 14`);
    out.push(`M700 300 L850 270 M705 312 L860 312 M702 325 L850 355`);
    for (let i = 0; i < 12; i++) out.push(`M${150 + i * 40} ${215 + Math.abs(i - 5) * 4} l8 20`);
    if (beard) { out.push(`M690 348 C690 400 680 450 640 500 C700 480 740 430 750 350`, `M660 365 C650 410 630 450 600 480`, `M720 360 C725 410 715 440 690 480`, `M680 360 C675 420 660 470 625 505`); for (let i = 0; i < 6; i++) out.push(`M${690 + (i - 2) * 9} 372 q-6 45 ${-18 + i * 3} ${75 + i * 4}`); }
    out.push(line(80, 520, 560, 520).slice(0, 0));
    return { w: 880, h: 560, paths: out.filter(Boolean) };
  }

  function bird(r) {
    const out = [`M80 300 C80 230 160 170 260 170 C340 170 400 205 430 250 C470 230 520 230 540 250 C555 215 600 195 640 205 C690 215 705 255 690 290 L760 310 L690 330 C670 420 560 460 440 440 C320 480 200 470 130 400 L20 440 L50 340 Z`.slice(0, 0)];
    out.push(`M330 330 C330 250 410 200 500 210 C570 215 610 270 590 330 C570 400 470 440 400 430 C350 420 330 380 330 330 Z`, circ(560, 260, 52), `M610 255 L700 285 L612 300 Z`, circ(572, 250, 11), circ(575, 248, 4), `M330 330 L130 380 L150 330 L110 300 L180 290 L140 250 L260 270 L330 300`, `M360 300 C400 240 480 250 520 290`, `M390 330 C440 300 520 320 540 350`, `M420 420 L410 500 L380 520 M410 500 L430 525 M500 420 L500 500 L470 520 M500 500 L520 525`, line(340, 510, 560, 510));
    return { w: 760, h: 540, paths: out };
  }

  function fish(r) {
    const out = [`M80 250 C160 130 360 100 520 170 C600 205 650 240 700 200 L760 150 L740 250 L760 350 L700 300 C650 270 600 300 520 330 C360 400 160 370 80 250 Z`, `M80 250 C60 250 40 240 40 230`, circ(190, 235, 24), circ(196, 233, 9), `M250 170 C290 130 360 120 420 150`, `M410 330 C430 380 470 400 520 390 C500 360 490 345 480 330`, `M250 200 C230 230 230 270 250 300`, `M690 200 C700 220 700 280 690 300`];
    for (let row = 0; row < 4; row++) for (let i = 0; i < 6; i++) out.push(`M${300 + i * 55 + (row % 2) * 25} ${190 + row * 32} q18 -18 36 0`);
    return { w: 800, h: 480, paths: out };
  }

  function face(r) {
    const out = [`M350 90 C220 90 170 200 175 330 C180 450 240 560 350 590 C460 560 520 450 525 330 C530 200 480 90 350 90 Z`, `M200 300 C170 290 150 320 160 355 C170 385 195 385 205 370`, `M500 300 C530 290 550 320 540 355 C530 385 505 385 495 370`, `M175 280 C150 150 260 20 350 40 C450 20 560 150 525 280 C520 200 470 150 350 140 C230 150 180 200 175 280 Z`, `M260 340 C275 325 315 325 330 340 C315 352 275 352 260 340 Z`, `M370 340 C385 325 425 325 440 340 C425 352 385 352 370 340 Z`, circ(295, 339, 9), circ(405, 339, 9), circ(298, 336, 3), circ(408, 336, 3), `M245 305 C270 285 310 285 335 300`, `M365 300 C390 285 430 285 455 305`, `M350 340 C345 390 335 420 322 440 C340 452 360 452 378 440`, `M300 500 C330 520 370 520 400 500`, `M310 500 C330 490 370 490 390 500`, `M300 500 C330 535 370 535 400 500`, `M300 590 L290 700 L120 760 M400 590 L410 700 L580 760`, `M290 700 C320 740 380 740 410 700`];
    for (let i = 0; i < 9; i++) out.push(`M${230 + i * 30} 150 C${240 + i * 30} 110 ${260 + i * 30} 90 ${300 + i * 26} 70`.slice(0, 0));
    for (let i = 0; i < 8; i++) out.push(`M${190 + i * 8} ${170 + i * 14} C${200 + i * 20} ${130 + i * 10} ${260 + i * 18} ${100 + i * 6} ${340} ${80 + i * 2}`);
    return { w: 700, h: 780, paths: out };
  }

  function rocket(r) {
    const out = [`M300 30 C400 140 430 300 420 500 L180 500 C170 300 200 140 300 30 Z`, circ(300, 250, 58), circ(300, 250, 44), `M180 440 L90 560 L90 640 L180 560`, `M420 440 L510 560 L510 640 L420 560`, `M230 500 L370 500 L350 560 L250 560 Z`, line(180, 400, 420, 400), line(185, 470, 415, 470), `M250 560 C250 640 300 720 300 760 C300 720 350 640 350 560`, `M270 560 C270 620 300 680 300 700 C300 680 330 620 330 560`, `M300 30 L300 90`];
    for (let i = 0; i < 18; i++) out.push(line(190 + i * 13, 500, 200 + i * 13, 520).slice(0, 0));
    return { w: 600, h: 780, paths: out };
  }

  function sailboat(r) {
    const out = [`M60 560 L740 560 C700 640 620 690 540 690 L260 690 C180 690 100 640 60 560 Z`, line(80, 590, 720, 590), line(400, 560, 400, 40), `M410 60 C520 200 580 360 600 520 L410 520 Z`, `M390 100 C300 240 240 380 200 530 L390 530 Z`, `M400 40 L470 60 L400 80`, `M210 520 L390 530 M410 520 L590 520`, `M410 140 C470 250 520 360 540 500`.slice(0, 0)];
    for (let i = 0; i < 8; i++) out.push(`M${40 + i * 100} 730 q25 -18 50 0 q25 18 50 0`);
    for (let i = 0; i < 6; i++) out.push(`M${90 + i * 110} 770 q25 -14 50 0 q25 14 50 0`);
    return { w: 840, h: 800, paths: out };
  }

  function bicycle(r) {
    const out = [...wheel(200, 360, 150, 12).slice(0, 2), ...wheel(700, 360, 150, 12).slice(0, 2), circ(200, 360, 10), circ(700, 360, 10)];
    for (const cx of [200, 700]) for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; out.push(line(cx + Math.cos(a) * 10, 360 + Math.sin(a) * 10, cx + Math.cos(a) * 140, 360 + Math.sin(a) * 140)); }
    out.push(`M200 360 L350 360 L450 180 L650 180 L700 360`, `M350 360 L450 360 L650 180`.slice(0, 0), `M450 180 L350 360`, `M450 360 L350 360`, `M450 360 L450 180`.slice(0, 0), `M450 180 L400 140 L360 140`, `M650 180 L630 110 L700 100`, circ(450, 360, 24), line(450, 336, 440, 310), line(450, 384, 462, 410), `M320 150 L440 150 L400 180 L330 180 Z`, `M635 110 L720 95`);
    return { w: 900, h: 560, paths: out };
  }

  function robot(r) {
    const out = [`M260 70 L260 30`, circ(260, 20, 14), rect(160, 70, 200, 150), rect(190, 100, 140, 80), circ(225, 140, 22), circ(295, 140, 22), circ(225, 140, 8), circ(295, 140, 8), line(230, 210, 290, 210), rect(220, 220, 80, 36), rect(130, 256, 260, 260), rect(180, 290, 160, 100), circ(220, 340, 18), circ(300, 340, 18), line(200, 440, 320, 440), line(200, 470, 320, 470), rect(60, 270, 60, 200), rect(400, 270, 60, 200), circ(90, 490, 28), circ(430, 490, 28), rect(170, 516, 70, 160), rect(280, 516, 70, 160), rect(150, 676, 110, 40), rect(260, 676, 110, 40)];
    return { w: 520, h: 740, paths: out };
  }

  function castle(r) {
    const out = [rect(250, 280, 400, 340), rect(130, 150, 120, 470), rect(650, 150, 120, 470), `M120 150 L190 40 L260 150 Z`, `M640 150 L710 40 L780 150 Z`, `M380 280 L380 200 L520 200 L520 280`, `M270 280 L270 250 L320 250 L320 280 M330 280 L330 250 L380 250 L380 280 M520 280 L520 250 L570 250 L570 280 M580 280 L580 250 L630 250 L630 280`.slice(0, 0), `M370 620 L370 500 C370 440 530 440 530 500 L530 620`, line(450, 455, 450, 620), line(190, 40, 190, -20), `M190 -20 L240 -5 L190 10`, line(710, 40, 710, -20), `M710 -20 L660 -5 L710 10`, `M165 220 L165 270 C165 250 205 250 205 270 L205 220 C205 200 165 200 165 220`.slice(0, 0), `M170 230 C170 200 210 200 210 230 L210 290 L170 290 Z`, `M690 230 C690 200 730 200 730 230 L730 290 L690 290 Z`, line(0, 620, 900, 620)];
    for (let i = 0; i < 5; i++) out.push(rect(250 + i * 80 - 0, 262, 40, 18));
    for (let i = 0; i < 20; i++) out.push(line(260 + i * 20, 300, 260 + i * 20, 620).slice(0, 0));
    for (let j = 0; j < 8; j++) out.push(line(250, 320 + j * 36, 650, 320 + j * 36));
    return { w: 900, h: 680, paths: out };
  }

  // A chessboard seen in perspective: thick edge, 8x8 grid, hatched dark squares and a back row of pieces.
  function chessboard3d(r) {
    const W = 900, topY = 150, botY = 560, topL = 230, topR = 670, botL = 40, botR = 860, depth = 36, out = [];
    const at = (u, v) => { const y = topY + (botY - topY) * v, l = topL + (botL - topL) * v, rr = topR + (botR - topR) * v; return [l + (rr - l) * u, y]; };
    const pt = (u, v) => { const q = at(u, v); return q[0].toFixed(1) + " " + q[1].toFixed(1); };
    out.push(`M${pt(0, 0)} L${pt(1, 0)} L${pt(1, 1)} L${pt(0, 1)} Z`);
    for (let i = 1; i < 8; i++) { out.push(`M${pt(i / 8, 0)} L${pt(i / 8, 1)}`); out.push(`M${pt(0, i / 8)} L${pt(1, i / 8)}`); }
    for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
      if ((row + col) % 2 === 0) continue;
      for (let k = 1; k < 4; k++) out.push(`M${pt((col + k / 4) / 8, row / 8)} L${pt((col + k / 4) / 8, (row + 1) / 8)}`);
    }
    const bl = at(0, 1), br = at(1, 1);
    out.push(`M${bl[0]} ${bl[1]} L${bl[0]} ${bl[1] + depth} L${br[0]} ${br[1] + depth} L${br[0]} ${br[1]}`);
    for (let i = 1; i < 4; i++) out.push(`M${bl[0]} ${bl[1] + i * depth / 4} L${br[0]} ${br[1] + i * depth / 4}`);
    for (let col = 0; col < 8; col++) {
      const b = at((col + 0.5) / 8, 1 / 16), h = 56 - Math.abs(3.5 - col) * 2, w = 13, kind = [0, 1, 2, 3, 4, 2, 1, 0][col];
      out.push(`M${b[0] - w} ${b[1]} L${b[0] - w * 0.6} ${b[1] - h * 0.6} L${b[0] + w * 0.6} ${b[1] - h * 0.6} L${b[0] + w} ${b[1]} Z`);
      out.push(`M${b[0] - w * 0.7} ${b[1] - h * 0.6} L${b[0]} ${b[1] - h} L${b[0] + w * 0.7} ${b[1] - h * 0.6}`);
      if (kind === 0) out.push(rect(b[0] - w * 0.7, b[1] - h - 6, w * 1.4, 8));
      else if (kind === 3 || kind === 4) out.push(`M${b[0] - 8} ${b[1] - h} L${b[0] - 5} ${b[1] - h - 14} L${b[0]} ${b[1] - h - 4} L${b[0] + 5} ${b[1] - h - 14} L${b[0] + 8} ${b[1] - h}`);
      else out.push(circ(b[0], b[1] - h - 4, 6));
    }
    return { w: W, h: botY + depth + 20, paths: out };
  }

  const TEMPLATES = {
    sports_car: r => vehicle(r, { rad: 62, wx1: 220, wx2: 780, wf: 360, wr: 460, re: 640, wb: 770, hood: 195, roof: 105, deck: 185, spokes: 5 + Math.floor(r() * 4), spoiler: r() > 0.4 }),
    sedan: r => vehicle(r, { rad: 56, wx1: 210, wx2: 790, wf: 330, wr: 400, re: 680, wb: 790, hood: 190, roof: 85, deck: 185, spokes: 5, spoiler: false }),
    suv: r => vehicle(r, { rad: 66, wx1: 210, wx2: 790, wf: 290, wr: 330, re: 800, wb: 900, hood: 170, roof: 40, deck: 70, spokes: 6 + Math.floor(r() * 3), spoiler: false }),
    airplane, skyscraper, skyline, house, oak_tree: treeOak, pine_tree: treePine, cloud, sun, moon, mountains, fire, explosion, smoke,
    flower, cat_face: cat, rat: r => rat(r, false), bearded_rat: r => rat(r, true), bird, fish, portrait: face, rocket, sailboat, bicycle, robot, castle, chessboard_3d: chessboard3d
  };
  const DESCRIPTIONS = {
    sports_car: "low sports car, side view, facing right, wheels, windows, lights, optional spoiler",
    sedan: "four door car, side view", suv: "tall boxy SUV or truck, side view",
    airplane: "passenger airliner, side view, nose pointing left, windows, wings, tail",
    skyscraper: "tall office tower with a grid of windows and an antenna", skyline: "row of city buildings with windows",
    house: "house with roof, chimney, door, windows, smoke", oak_tree: "round leafy tree with trunk", pine_tree: "pine or fir tree",
    cloud: "puffy cloud", sun: "sun with rays", moon: "crescent moon with craters", mountains: "mountain range with snow caps",
    fire: "flames", explosion: "fireball starburst explosion with sparks", smoke: "rising column of smoke puffs",
    flower: "flower with petals, stem and leaves", cat_face: "cat face with ears, eyes, nose, whiskers", rat: "side view rat with tail",
    bearded_rat: "side view rat with a long beard", bird: "bird perched, side view", fish: "fish with scales", portrait: "front view human head with hair, shoulders",
    rocket: "rocket with window, fins and flame", sailboat: "sailboat on waves", bicycle: "bicycle side view", robot: "boxy robot", castle: "castle with towers and a gate", chessboard_3d: "3D chessboard in perspective with pieces"
  };

  function getTemplate(name, seed) {
    const make = TEMPLATES[String(name || "").toLowerCase()];
    if (!make) return null;
    const out = make(rng(seed === undefined ? Date.now() : seed));
    const paths = out.paths.filter(d => typeof d === "string" && d.length > 3 && d.length < 3900);
    return { name, w: out.w, h: out.h, paths };
  }
  const api = { getTemplate, names: () => Object.keys(TEMPLATES), descriptions: DESCRIPTIONS, rng };
  root.PrimesupaArt = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
