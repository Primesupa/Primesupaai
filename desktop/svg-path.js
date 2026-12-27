"use strict";
// Turns SVG path strings (authored by the model in a 0..1000 box) into polylines the mouse can trace.
// Pure and dependency free: parse M L H V C S Q T A Z (absolute and relative), flatten curves, map into a screen box.

const ARGS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

function tokenize(d) {
  const out = [];
  const re = /([MLHVCSQTAZmlhvcsqtaz])|(-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/g;
  let m;
  while ((m = re.exec(d))) out.push(m[1] ? m[1] : Number(m[2]));
  return out;
}

function arcToCubics(x1, y1, rx, ry, phiDeg, fa, fs, x2, y2) {
  if (x1 === x2 && y1 === y2) return [];
  rx = Math.abs(rx); ry = Math.abs(ry);
  if (!rx || !ry) return [[x1, y1, x2, y2, x2, y2]];
  const phi = phiDeg * Math.PI / 180, cp = Math.cos(phi), sp = Math.sin(phi);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const x1p = cp * dx + sp * dy, y1p = -sp * dx + cp * dy;
  const lam = x1p * x1p / (rx * rx) + y1p * y1p / (ry * ry);
  if (lam > 1) { const s = Math.sqrt(lam); rx *= s; ry *= s; }
  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
  const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
  let co = Math.sqrt(Math.max(0, num / den)); if (fa === fs) co = -co;
  const cxp = co * rx * y1p / ry, cyp = -co * ry * x1p / rx;
  const cx = cp * cxp - sp * cyp + (x1 + x2) / 2, cy = sp * cxp + cp * cyp + (y1 + y2) / 2;
  const ang = (ux, uy, vx, vy) => { const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy); return a; };
  const th1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dth = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!fs && dth > 0) dth -= 2 * Math.PI; else if (fs && dth < 0) dth += 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(dth) / (Math.PI / 2)));
  const step = dth / n, t = 4 / 3 * Math.tan(step / 4), out = [];
  let a = th1;
  for (let i = 0; i < n; i++) {
    const a2 = a + step;
    const p = ang0 => [Math.cos(ang0), Math.sin(ang0)];
    const [c1, s1] = p(a), [c2, s2] = p(a2);
    const pt = (ex, ey) => [cp * rx * ex - sp * ry * ey + cx, sp * rx * ex + cp * ry * ey + cy];
    const e1 = pt(c1 - t * s1, s1 + t * c1), e2 = pt(c2 + t * s2, s2 - t * c2), e = pt(c2, s2);
    out.push([e1[0], e1[1], e2[0], e2[1], e[0], e[1]]);
    a = a2;
  }
  return out;
}

// Returns an array of subpaths; each subpath is an array of {x,y} in the path's own units.
function flattenPath(d, tolerance) {
  const tol = tolerance > 0 ? tolerance : 4;
  const tokens = tokenize(String(d || ""));
  const subs = [];
  let cur = null, x = 0, y = 0, sx = 0, sy = 0, cmd = "", lcx = 0, lcy = 0, lastKind = "";
  const push = (px, py) => { if (!cur) { cur = [{ x, y }]; subs.push(cur); } cur.push({ x: px, y: py }); x = px; y = py; };
  const cubic = (x0, y0, x1, y1, x2, y2, x3, y3) => {
    const len = Math.hypot(x1 - x0, y1 - y0) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x3 - x2, y3 - y2);
    const n = Math.max(2, Math.min(60, Math.ceil(len / tol)));
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t;
      push(u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3);
    }
  };
  let i = 0;
  while (i < tokens.length) {
    if (typeof tokens[i] === "string") { cmd = tokens[i++]; if (cmd === "Z" || cmd === "z") { if (cur) { push(sx, sy); } cur = null; x = sx; y = sy; lastKind = "Z"; continue; } }
    else if (!cmd) return subs;
    const up = cmd.toUpperCase(), rel = cmd !== up, need = ARGS[up];
    if (need === undefined) return subs;
    if (i + need > tokens.length) break;
    const a = tokens.slice(i, i + need); i += need;
    if (a.some(v => typeof v !== "number")) break;
    const ox = rel ? x : 0, oy = rel ? y : 0;
    if (up === "M") {
      x = a[0] + ox; y = a[1] + oy; sx = x; sy = y; cur = null; lastKind = "M"; cmd = rel ? "l" : "L";
    } else if (up === "L") { push(a[0] + ox, a[1] + oy); lastKind = "L"; }
    else if (up === "H") { push(a[0] + (rel ? x : 0), y); lastKind = "L"; }
    else if (up === "V") { push(x, a[0] + (rel ? y : 0)); lastKind = "L"; }
    else if (up === "C") { const x0 = x, y0 = y; cubic(x0, y0, a[0] + ox, a[1] + oy, a[2] + ox, a[3] + oy, a[4] + ox, a[5] + oy); lcx = a[2] + ox; lcy = a[3] + oy; lastKind = "C"; }
    else if (up === "S") {
      const x0 = x, y0 = y; const r1x = lastKind === "C" ? 2 * x0 - lcx : x0, r1y = lastKind === "C" ? 2 * y0 - lcy : y0;
      cubic(x0, y0, r1x, r1y, a[0] + ox, a[1] + oy, a[2] + ox, a[3] + oy); lcx = a[0] + ox; lcy = a[1] + oy; lastKind = "C";
    } else if (up === "Q" || up === "T") {
      const x0 = x, y0 = y; let qx, qy, ex, ey;
      if (up === "Q") { qx = a[0] + ox; qy = a[1] + oy; ex = a[2] + ox; ey = a[3] + oy; }
      else { qx = lastKind === "Q" ? 2 * x0 - lcx : x0; qy = lastKind === "Q" ? 2 * y0 - lcy : y0; ex = a[0] + ox; ey = a[1] + oy; }
      cubic(x0, y0, x0 + 2 / 3 * (qx - x0), y0 + 2 / 3 * (qy - y0), ex + 2 / 3 * (qx - ex), ey + 2 / 3 * (qy - ey), ex, ey);
      lcx = qx; lcy = qy; lastKind = "Q";
    } else if (up === "A") {
      const x0 = x, y0 = y;
      for (const c of arcToCubics(x0, y0, a[0], a[1], a[2], a[3] ? 1 : 0, a[4] ? 1 : 0, a[5] + ox, a[6] + oy)) cubic(x, y, c[0], c[1], c[2], c[3], c[4], c[5]);
      lastKind = "A";
    }
  }
  return subs.filter(s => s.length >= 2);
}

// Fit strokes from a 0..1000 viewBox into a box (also 0..1000 screen units) and drop repeats. Returns strokes of {x,y} ints (screen grid x10 for precision is not needed).
function artStrokes(paths, box, options) {
  const o = options || {};
  const maxStrokes = o.maxStrokes || 48, maxPoints = o.maxPoints || 3000;
  let bx = Number(box && box.x), by = Number(box && box.y), bw = Number(box && box.width), bh = Number(box && box.height);
  if (![bx, by, bw, bh].every(Number.isFinite) || bw <= 0 || bh <= 0) return null;
  if (!Array.isArray(paths)) return null;
  const vw = o.vw > 0 ? Number(o.vw) : 1000, vh = o.vh > 0 ? Number(o.vh) : 1000;
  // aspect = screen width / screen height. The drawing keeps true proportions on screen (circles stay round):
  // one drawing unit is the same number of pixels across and down, and the drawing fits inside the box.
  let sx = bw / vw, sy = bh / vh;
  if (o.aspect > 0) {
    const s = Math.min(bw / vw, bh / (vh * o.aspect));
    sx = s; sy = s * o.aspect;
    if (o.center) { bx += (bw - vw * sx) / 2; by += (bh - vh * sy) / 2; }
  }
  const strokes = [];
  let total = 0;
  for (const raw of paths.slice(0, maxStrokes)) {
    if (typeof raw !== "string" || raw.length > 4000) continue;
    for (const sub of flattenPath(raw, o.tolerance || 6)) {
      const pts = [];
      for (const p of sub) {
        const px = Math.max(0, Math.min(1000, bx + p.x * sx)), py = Math.max(0, Math.min(1000, by + p.y * sy));
        const last = pts[pts.length - 1];
        if (!last || Math.hypot(last.x - px, last.y - py) >= (o.minGap || 0.6)) pts.push({ x: Math.round(px * 100) / 100, y: Math.round(py * 100) / 100 });
      }
      if (pts.length < 2) continue;
      total += pts.length;
      if (total > maxPoints) return strokes.length ? strokes : null;
      strokes.push(pts);
    }
  }
  return strokes.length ? strokes : null;
}

module.exports = { flattenPath, artStrokes, tokenize };
