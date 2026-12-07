'use strict';
// Touge Tiger — procedural animated manga. Everything is drawn on one canvas as a
// pure function of story time T, so scrubbing / replay always render correctly.
(function () {
  const PW = 1600, PH = 900, DUR = 60, TAU = Math.PI * 2;
  const INK = '#0d0c10', PAPER = '#f5f0e4', PAPER2 = '#e2dac8', GREY = '#8f8a95', DARK = '#1d1b22';
  const RED = '#e8172f', AMBER = '#ffb02e', ORANGE = '#f08420', ORANGE_D = '#b8520e', TEAL = '#3cf2d4', WARM = '#ffcf7d', PINK = '#f29aab';
  const SFXF = '"Arial Black","Segoe UI Black",Impact,sans-serif';
  const JPF = '"Yu Gothic UI","Yu Gothic","Meiryo","Hiragino Sans","Noto Sans CJK JP",sans-serif';
  const TXTF = '"Segoe UI","Helvetica Neue",Arial,sans-serif';

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const sm = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const eo = t => { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); };
  const eb = t => { t = clamp(t, 0, 1); const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  const R = n => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };

  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');

  // ---------- primitive helpers ----------
  function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
  function ell(g, x, y, rx, ry, rot) { g.beginPath(); g.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot || 0, 0, TAU); }
  function pth(g, a) { g.beginPath(); g.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]); g.closePath(); }
  function fs(g, fill, stroke, lw) {
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke && lw) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
  }
  function line(g, x1, y1, x2, y2, col, lw) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.strokeStyle = col; g.lineWidth = lw; g.stroke(); }
  function glow(g, x, y, r, rgb, a, mode) {
    if (r <= 0) return;
    g.save(); g.globalCompositeOperation = mode || 'lighter';
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(0.35, `rgba(${rgb},${a * 0.4})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore();
  }
  function heart(g, x, y, s, fill) {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.beginPath(); g.moveTo(0, 7); g.bezierCurveTo(-15, -3, -11, -17, 0, -8); g.bezierCurveTo(11, -17, 15, -3, 0, 7);
    fs(g, fill || RED, INK, 2 / s); g.restore();
  }
  function stripe(g, x1, y1, x2, y2, w) { // tapered ink stroke, thick at start
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, nx = -dy / L * w, ny = dx / L * w;
    g.beginPath(); g.moveTo(x1 + nx, y1 + ny);
    g.quadraticCurveTo((x1 + x2) / 2 + nx * 0.7, (y1 + y2) / 2 + ny * 0.7, x2, y2);
    g.quadraticCurveTo((x1 + x2) / 2 - nx * 0.7, (y1 + y2) / 2 - ny * 0.7, x1 - nx, y1 - ny);
    g.closePath(); g.fillStyle = INK; g.fill();
  }

  // Screentone patterns (45° dot grid), cached.
  const toneCache = {};
  function tone(cell, r, col) {
    cell = cell || 6; r = r || 1.3; col = col || INK;
    const k = cell + '|' + r + '|' + col;
    if (toneCache[k]) return toneCache[k];
    const c = document.createElement('canvas'); c.width = c.height = cell * 2;
    const x = c.getContext('2d'); x.fillStyle = col;
    for (const [px, py] of [[cell / 2, cell / 2], [cell * 1.5, cell * 1.5]]) { x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill(); }
    return (toneCache[k] = ctx.createPattern(c, 'repeat'));
  }
  // Halftone gradient bitmaps (dot radius from fn(u,v)), cached per key.
  const htCache = new Map();
  function halftone(w, h, cell, fn, key, col) {
    const k = key + '|' + Math.round(w) + 'x' + Math.round(h);
    let c = htCache.get(k);
    if (!c) {
      c = document.createElement('canvas'); c.width = Math.ceil(w * 2); c.height = Math.ceil(h * 2);
      const x = c.getContext('2d'); x.scale(2, 2); x.fillStyle = col || INK;
      let row = 0;
      for (let j = 0; j < h + cell; j += cell * 0.866, row++) {
        for (let i = (row % 2) * cell / 2; i < w + cell; i += cell) {
          const r = clamp(fn(i / w, j / h), 0, 1.2) * cell * 0.62;
          if (r > 0.35) { x.beginPath(); x.arc(i, j, r, 0, TAU); x.fill(); }
        }
      }
      htCache.set(k, c);
    }
    return c;
  }
  function ridge(g, w, h, base, amp, seed, scroll, step) {
    step = step || 14; g.beginPath(); g.moveTo(-20, h + 20);
    for (let x = -20; x <= w + 20; x += step) {
      const X = x + scroll;
      const y = base - amp * (0.55 * Math.sin(X * 0.004 + seed) + 0.3 * Math.sin(X * 0.011 + seed * 2.3) + 0.15 * Math.sin(X * 0.031 + seed * 5.1));
      g.lineTo(x, y);
    }
    g.lineTo(w + 20, h + 20); g.closePath();
  }
  function catmull(pts, seg) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let j = 0; j < seg; j++) {
        const u = j / seg, u2 = u * u, u3 = u2 * u;
        const f = k => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u3);
        out.push([f(0), f(1)]);
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  // ---------- manga effects ----------
  function radialLines(g, cx, cy, w, h, o) {
    o = o || {};
    const n = o.n || 90, inner = o.inner || 120, maxR = Math.hypot(w, h) * 1.2, fr = Math.floor((o.t || 0) * (o.rate || 10));
    g.save(); g.fillStyle = o.col || INK;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + (R(i * 7.1 + fr * 0.37) - 0.5) * 0.06;
      const r0 = inner * (0.75 + R(i * 3.3 + fr) * 0.7);
      const wd = (o.width || 0.012) * (0.3 + R(i * 5.7 + fr * 1.3));
      g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      g.lineTo(cx + Math.cos(a - wd) * maxR, cy + Math.sin(a - wd) * maxR);
      g.lineTo(cx + Math.cos(a + wd) * maxR, cy + Math.sin(a + wd) * maxR); g.closePath(); g.fill();
    }
    g.restore();
  }
  function hLines(g, w, h, t, o) { // horizontal speed streaks moving left
    o = o || {};
    const n = o.n || 40, sp = o.speed || 2400;
    g.save(); g.strokeStyle = o.col || PAPER; g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const y = (o.y0 || 0) + R(i * 1.7) * h * (o.hf || 1);
      const len = 80 + R(i * 2.9) * 320;
      const span = w + len * 2;
      const x = w + len - (((t * sp * (0.6 + R(i * 4.1) * 0.8) + R(i * 9.3) * 5000) % span + span) % span);
      g.globalAlpha = (o.alpha || 0.8) * (0.3 + R(i * 5.5) * 0.7);
      g.lineWidth = (o.lw || 2) * (0.5 + R(i * 6.6));
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y); g.stroke();
    }
    g.restore();
  }
  function cloud(g, list, fill, lw) { // union of circles with ink outline
    lw = lw == null ? 4 : lw;
    g.fillStyle = INK; for (const c of list) { circle(g, c[0], c[1], c[2] + lw); g.fill(); }
    g.fillStyle = fill || PAPER; for (const c of list) { circle(g, c[0], c[1], c[2]); g.fill(); }
  }
  function smoke(g, ox, oy, t, o) { // stateless particle emitter
    const every = o.every || 0.06, life = o.life || 1.6, list = [];
    const first = Math.max(0, Math.floor((t - life) / every)), last = Math.floor(t / every);
    for (let i = first; i <= last; i++) {
      const b = i * every, a = t - b;
      if (a < 0 || a > life || b < (o.start || 0) || b > (o.end == null ? 1e9 : o.end)) continue;
      const k = a / life, vx = o.vx + (R(i * 3.1 + (o.seed || 0)) - 0.5) * o.spread, vy = o.vy + (R(i * 5.3 + (o.seed || 0)) - 0.5) * o.spread * 0.5;
      const shrink = k > 0.8 ? 1 - (k - 0.8) / 0.2 : 1;
      list.push([ox + vx * a, oy + vy * a - a * a * (o.rise || 20), ((o.r0 || 10) + (o.r1 || 60) * Math.sqrt(k) * (0.7 + R(i) * 0.6)) * shrink]);
    }
    cloud(g, list, o.fill || PAPER, o.lw == null ? 3 : o.lw);
  }
  function rain(g, w, h, t, o) {
    o = o || {};
    const n = o.n || 70, sp = o.speed || 900, sl = o.slant || 0.18;
    g.save(); g.strokeStyle = o.col || 'rgba(245,240,228,.55)'; g.lineWidth = o.lw || 1.4;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const len = 18 + R(i * 3) * 26, y = ((R(i * 1.3) * (h + 80) + t * sp * (0.8 + R(i * 2.2) * 0.4)) % (h + 80)) - 40;
      const x = R(i * 7.7) * (w + 60) - 30 - y * sl;
      g.moveTo(x, y); g.lineTo(x - len * sl, y + len);
    }
    g.stroke(); g.restore();
  }
  function petals(g, w, h, t, o) {
    o = o || {};
    const n = o.n || 40;
    for (let i = 0; i < n; i++) {
      const sp = 40 + R(i * 2.1) * 50, y = ((R(i * 1.9) * (h + 60) + t * sp) % (h + 60)) - 30;
      const x = ((R(i * 4.4) * w + Math.sin(t * 1.3 + i) * 30 + t * 25) % (w + 40)) - 20;
      g.save(); g.translate(x, y); g.rotate(t * (1 + R(i)) + i);
      g.scale(1, 0.45 + 0.4 * Math.sin(t * 3 + i));
      ell(g, 0, 0, 6, 4); fs(g, o.col || PINK, INK, 1); g.restore();
    }
  }
  function floatHearts(g, x, y, t, n, spread, size) {
    for (let i = 0; i < n; i++) {
      const k = (t * 0.45 + i / n) % 1;
      const hx = x + Math.sin(k * 6 + i * 2) * spread * 0.3 + (R(i) - 0.5) * spread;
      const hy = y - k * spread * 1.4;
      const s = (size || 1) * (0.6 + R(i * 3) * 0.6) * Math.sin(Math.PI * Math.min(1, k * 1.2));
      if (s > 0.05) heart(g, hx, hy, s, i % 2 ? RED : PINK);
    }
  }

  // ---------- lettering ----------
  function sfx(g, text, x, y, size, o) {
    o = o || {};
    const p = o.p == null ? 1 : o.p; if (p <= 0) return;
    const chars = Array.from(text), n = chars.length, grow = o.grow || 0, fam = o.jp ? JPF : SFXF;
    g.save(); g.translate(x, y); g.rotate(o.rot || 0);
    const sc = o.pop === false ? 1 : eb(p); g.scale(sc, sc);
    if (o.shake) { const f = Math.floor((o.t || 0) * 30); g.translate((R(f) - 0.5) * o.shake, (R(f + 7.3) - 0.5) * o.shake); }
    const items = []; let total = 0;
    for (let i = 0; i < n; i++) {
      const sz = size * (1 + grow * (n > 1 ? i / (n - 1) : 0));
      g.font = `900 ${sz}px ${fam}`;
      const cw = g.measureText(chars[i]).width * (o.track || 0.94);
      items.push({ c: chars[i], sz, cw }); total += o.vertical ? sz * 0.98 : cw;
    }
    let pos = -total / 2;
    for (let i = 0; i < n; i++) {
      const it = items[i], adv = o.vertical ? it.sz * 0.98 : it.cw;
      it.x = o.vertical ? 0 : pos + adv / 2; it.y = o.vertical ? pos + adv / 2 : 0;
      if (o.wave) it.y += Math.sin(i * 1.3 + (o.t || 0) * 10) * o.wave;
      it.r = o.jitter ? (R(i * 3.1 + n) - 0.5) * o.jitter : 0;
      pos += adv;
    }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const pass = fn => { for (const it of items) { g.save(); g.translate(it.x, it.y); g.rotate(it.r); g.font = `900 ${it.sz}px ${fam}`; fn(it); g.restore(); } };
    if (o.shadow) { g.strokeStyle = o.shadow; g.fillStyle = o.shadow; pass(it => { g.lineWidth = it.sz * 0.3; const d = it.sz * 0.09; g.strokeText(it.c, d, d); g.fillText(it.c, d, d); }); }
    g.strokeStyle = o.stroke || INK; pass(it => { g.lineWidth = it.sz * (o.lw || 0.24); g.strokeText(it.c, 0, 0); });
    g.fillStyle = o.fill || PAPER; pass(it => g.fillText(it.c, 0, 0));
    if (o.inner) { g.strokeStyle = o.inner; pass(it => { g.lineWidth = Math.max(1, it.sz * 0.035); g.strokeText(it.c, 0, 0); }); }
    g.restore();
  }
  function bubble(g, x, y, text, o) {
    o = o || {};
    const p = o.p == null ? 1 : o.p; if (p <= 0) return;
    const size = o.size || 20, lines = text.split('\n');
    g.save(); g.font = `800 ${size}px ${TXTF}`;
    let tw = 0; for (const l of lines) tw = Math.max(tw, g.measureText(l).width);
    const lh = size * 1.16, th = lines.length * lh, rx = tw / 2 + size * 0.95, ry = th / 2 + size * 0.75;
    g.translate(x, y); const sc = eb(p); g.scale(sc, sc);
    const shape = () => {
      g.beginPath();
      if (o.spiky) {
        const N = 24;
        for (let i = 0; i < N; i++) { const a = i / N * TAU, k = i % 2 ? 1.0 : 1.25 + R(i * 7) * 0.12; g.lineTo(Math.cos(a) * rx * k, Math.sin(a) * ry * k); }
        g.closePath();
      } else g.ellipse(0, 0, rx, ry, 0, 0, TAU);
    };
    const tail = () => {
      const tx = o.tail[0] - x, ty = o.tail[1] - y, a = Math.atan2(ty, tx);
      const bx = Math.cos(a) * rx * 0.55, by = Math.sin(a) * ry * 0.55, nx = -Math.sin(a) * size * 0.55, ny = Math.cos(a) * size * 0.55;
      g.beginPath(); g.moveTo(bx + nx, by + ny); g.quadraticCurveTo((bx + tx) / 2 + nx * 0.2, (by + ty) / 2 + ny * 0.2, tx, ty);
      g.quadraticCurveTo((bx + tx) / 2 - nx * 0.5, (by + ty) / 2 - ny * 0.5, bx - nx, by - ny); g.closePath();
    };
    g.lineWidth = 3; g.strokeStyle = INK; g.lineJoin = 'round';
    if (o.tail) { tail(); g.stroke(); }
    shape(); g.stroke();
    g.fillStyle = PAPER; shape(); g.fill(); if (o.tail) { tail(); g.fill(); }
    g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => g.fillText(l, 0, (i - (lines.length - 1) / 2) * lh + 1));
    g.restore();
  }
  function caption(g, x, y, text, o) {
    o = o || {};
    const p = o.p == null ? 1 : o.p; if (p <= 0) return;
    const size = o.size || 19, lines = text.split('\n');
    g.save(); g.font = `italic 700 ${size}px ${TXTF}`;
    let tw = 0; for (const l of lines) tw = Math.max(tw, g.measureText(l).width);
    const lh = size * 1.22, bw = tw + size * 1.2, bh = lines.length * lh + size * 0.7;
    g.translate(x - (1 - eo(p)) * 30, y); g.globalAlpha *= clamp(p * 1.5, 0, 1);
    g.fillStyle = INK; g.fillRect(5, 5, bw, bh);
    g.fillStyle = o.dark ? INK : PAPER; g.fillRect(0, 0, bw, bh);
    g.strokeStyle = o.dark ? PAPER : INK; g.lineWidth = 2.5; g.strokeRect(0, 0, bw, bh);
    g.fillStyle = o.dark ? PAPER : INK; g.textBaseline = 'middle';
    lines.forEach((l, i) => g.fillText(l, size * 0.6, size * 0.35 + lh * (i + 0.5)));
    g.restore();
  }

  // ---------- the car: Mazda 3 MPS (BL) ----------
  function wheel(g, cx, cy, r, ang, blur) {
    circle(g, cx, cy, r); g.fillStyle = INK; g.fill();
    circle(g, cx, cy, r * 0.86); g.strokeStyle = '#3d3a44'; g.lineWidth = r * 0.05; g.stroke();
    circle(g, cx, cy, r * 0.7); g.fillStyle = '#242229'; g.fill();
    circle(g, cx, cy, r * 0.55); g.fillStyle = '#4d4a55'; g.fill();
    // red brake caliper (fixed, behind spokes)
    g.beginPath(); g.arc(cx, cy, r * 0.6, -2.5, -1.2); g.arc(cx, cy, r * 0.34, -1.2, -2.5, true); g.closePath();
    g.fillStyle = RED; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.2; g.stroke();
    g.strokeStyle = '#ddd7cb'; g.lineCap = 'butt';
    const spokes = (a0, alpha) => {
      g.globalAlpha = alpha; g.lineWidth = r * 0.085;
      for (let i = 0; i < 5; i++) for (const d of [-0.13, 0.13]) {
        const a = a0 + i * TAU / 5;
        g.beginPath(); g.moveTo(cx + Math.cos(a) * r * 0.14, cy + Math.sin(a) * r * 0.14);
        g.lineTo(cx + Math.cos(a + d) * r * 0.67, cy + Math.sin(a + d) * r * 0.67); g.stroke();
      }
      g.globalAlpha = 1;
    };
    if (blur) {
      spokes(ang, 0.35); spokes(ang + 0.2, 0.25); spokes(ang + 0.4, 0.15);
      g.strokeStyle = 'rgba(245,240,228,.6)'; g.lineWidth = 1.5;
      for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(cx, cy, r * (0.3 + k * 0.15), ang * 2 + k, ang * 2 + k + 1.4); g.stroke(); }
    } else spokes(ang, 1);
    circle(g, cx, cy, r * 0.68); g.strokeStyle = '#ddd7cb'; g.lineWidth = r * 0.06; g.stroke();
    circle(g, cx, cy, r * 0.13); g.fillStyle = '#ddd7cb'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke();
  }
  function carBodyPath(g) { // BL hatch: short rear overhang, sloped roof, smooth intercooler scoop
    g.beginPath(); g.moveTo(-214, -30); g.lineTo(-221, -58); g.lineTo(-218, -84); g.lineTo(-206, -108); g.lineTo(-184, -128);
    g.quadraticCurveTo(-150, -138, -100, -142); g.quadraticCurveTo(-40, -148, 6, -142);
    g.lineTo(92, -104); g.lineTo(110, -101); g.quadraticCurveTo(120, -111, 134, -111); g.lineTo(150, -109); g.quadraticCurveTo(156, -100, 162, -98);
    g.quadraticCurveTo(206, -90, 222, -74); g.lineTo(233, -52); g.lineTo(230, -28); g.lineTo(214, -20); g.lineTo(-206, -20); g.closePath();
  }
  // Side profile, origin at ground centre, facing +x. o: t, spin, lights, brake, blur, flip, tilt, hazard
  function carSide(g, x, y, s, o) {
    o = o || {};
    g.save(); g.translate(x, y); g.scale(o.flip ? -s : s, s); if (o.tilt) g.rotate(o.tilt);
    if (o.lights) {
      g.save(); g.globalCompositeOperation = 'lighter';
      const gr = g.createLinearGradient(225, 0, 900, 0);
      gr.addColorStop(0, 'rgba(255,244,200,.55)'); gr.addColorStop(1, 'rgba(255,244,200,0)');
      g.fillStyle = gr; pth(g, [222, -72, 950, -170, 950, 50, 222, -60]); g.fill(); g.restore();
    }
    ell(g, 0, -2, 240, 12); g.fillStyle = 'rgba(0,0,0,.45)'; g.fill();
    // body
    carBodyPath(g); g.fillStyle = PAPER; g.fill();
    g.save(); carBodyPath(g); g.clip();
    g.fillStyle = tone(5, 1.25); g.fillRect(-240, -66, 480, 50);
    g.fillStyle = tone(4, 1.5); g.fillRect(-240, -40, 480, 30);
    g.fillStyle = INK; g.fillRect(-240, -29, 480, 12);
    line(g, -214, -80, 204, -76, INK, 2);
    g.restore();
    // wheel arches
    for (const wx of [-140, 142]) { g.beginPath(); g.arc(wx, -38, 46, Math.PI, 0); g.closePath(); g.fillStyle = INK; g.fill(); }
    carBodyPath(g); g.strokeStyle = INK; g.lineWidth = 4; g.lineJoin = 'round'; g.stroke();
    // greenhouse
    g.beginPath(); g.moveTo(-194, -112); g.quadraticCurveTo(-186, -123, -172, -127); g.lineTo(-100, -135);
    g.quadraticCurveTo(-40, -141, 0, -136); g.lineTo(80, -105); g.lineTo(-140, -106); g.quadraticCurveTo(-172, -107, -194, -112); g.closePath(); g.fillStyle = INK; g.fill();
    g.save(); g.clip();
    line(g, -26, -104, -32, -140, PAPER, 9); line(g, -128, -104, -142, -133, PAPER, 15);
    g.fillStyle = 'rgba(245,240,228,.8)'; pth(g, [26, -133, 36, -133, 10, -105, 0, -105]); g.fill();
    pth(g, [-66, -138, -56, -138, -80, -105, -90, -105]); g.fill();
    g.restore();
    // spoiler, mirror, door lines, handles
    pth(g, [-198, -123, -150, -139, -146, -132, -196, -116]); fs(g, INK, INK, 2);
    pth(g, [70, -104, 92, -113, 97, -101, 77, -98]); fs(g, INK, INK, 2);
    g.strokeStyle = INK; g.lineWidth = 2;
    g.beginPath(); g.moveTo(82, -102); g.quadraticCurveTo(90, -60, 84, -24); g.moveTo(-28, -104); g.lineTo(-30, -24);
    g.moveTo(-128, -104); g.quadraticCurveTo(-118, -80, -100, -62); g.stroke();
    g.fillStyle = INK; g.fillRect(36, -95, 18, 4); g.fillRect(-80, -95, 18, 4);
    // hood scoop opening (top-mount intercooler)
    line(g, 124, -109, 148, -107, INK, 3);
    // headlight + lower grille
    pth(g, [186, -88, 222, -75, 227, -66, 191, -76]); fs(g, o.lights ? '#fff6cc' : PAPER, INK, 2.5);
    pth(g, [204, -46, 231, -47, 229, -32, 207, -30]); fs(g, INK, INK, 1);
    // taillight + 3rd brake light
    pth(g, [-220, -84, -208, -108, -198, -104, -213, -80]); fs(g, RED, INK, 2);
    if (o.brake) { glow(g, -212, -94, 70, '232,23,47', 0.9); glow(g, -172, -134, 30, '232,23,47', 0.7); }
    if (o.hazard) { glow(g, -212, -94, 45, '255,176,46', 0.9); glow(g, 214, -76, 45, '255,176,46', 0.9); }
    if (o.lights) glow(g, 214, -74, 60, '255,246,210', 0.9);
    // dual exhaust + badge
    ell(g, -211, -24, 7, 5); fs(g, INK, GREY, 2); ell(g, -197, -24, 7, 5); fs(g, INK, GREY, 2);
    g.save(); g.scale(o.flip ? -1 : 1, 1); g.font = `italic 900 15px ${SFXF}`; g.fillStyle = INK; g.textAlign = 'center';
    g.fillText('MPS', (o.flip ? 1 : -1) * 176, -56); g.restore();
    // wheels
    const a = o.spin || 0;
    wheel(g, -140, -38, 38, a, o.blur); wheel(g, 142, -38, 38, a + 0.7, o.blur);
    g.restore();
  }
  // Front view, origin ground centre. o: rot, lights, flare
  function carFront(g, x, y, s, o) {
    o = o || {};
    g.save(); g.translate(x, y); g.rotate(o.rot || 0); g.scale(s, s);
    ell(g, 0, 0, 250, 14); g.fillStyle = 'rgba(0,0,0,.4)'; g.fill();
    g.fillStyle = INK; g.fillRect(-212, -74, 50, 76); g.fillRect(162, -74, 50, 76);
    // windshield + roof
    pth(g, [-150, -154, 150, -154, 106, -232, -106, -232]); fs(g, INK, INK, 3);
    g.save(); g.clip(); g.fillStyle = 'rgba(245,240,228,.75)'; pth(g, [-40, -232, -20, -232, -80, -154, -100, -154]); g.fill();
    pth(g, [10, -232, 20, -232, -40, -154, -50, -154]); g.fill(); g.restore();
    pth(g, [-110, -232, 110, -232, 98, -246, -98, -246]); fs(g, PAPER, INK, 3);
    pth(g, [-150, -170, -190, -180, -192, -158, -154, -154]); fs(g, INK, INK, 2);
    pth(g, [150, -170, 190, -180, 192, -158, 154, -154]); fs(g, INK, INK, 2);
    // body
    pth(g, [-212, -48, -216, -112, -180, -152, 180, -152, 216, -112, 212, -48, 172, -26, -172, -26]); fs(g, PAPER, null, 0);
    g.save(); g.clip(); g.fillStyle = tone(5, 1.3); g.fillRect(-230, -90, 70, 80); g.fillRect(160, -90, 70, 80); g.restore();
    pth(g, [-212, -48, -216, -112, -180, -152, 180, -152, 216, -112, 212, -48, 172, -26, -172, -26]); fs(g, null, INK, 4);
    // hood scoop
    pth(g, [-56, -152, 56, -152, 46, -180, -46, -180]); fs(g, PAPER, INK, 3);
    pth(g, [-40, -160, 40, -160, 36, -173, -36, -173]); fs(g, INK, null, 0);
    g.strokeStyle = GREY; g.lineWidth = 2; g.beginPath();
    for (let i = -30; i <= 30; i += 10) { g.moveTo(i, -161); g.lineTo(i * 0.9, -172); }
    g.stroke();
    // headlights
    for (const sd of [-1, 1]) {
      g.save(); g.scale(sd, 1);
      pth(g, [200, -112, 178, -144, 94, -140, 108, -118]); fs(g, o.lights ? '#fff6cc' : PAPER, INK, 3);
      circle(g, 150, -128, 10); fs(g, o.lights ? '#ffffff' : PAPER2, INK, 2);
      // fog recess
      pth(g, [200, -62, 160, -68, 152, -98, 196, -94]); fs(g, INK, INK, 2);
      circle(g, 178, -80, 7); fs(g, PAPER2, null, 0);
      g.restore();
    }
    // upper grille with logo
    pth(g, [-72, -128, 72, -128, 58, -146, -58, -146]); fs(g, INK, INK, 2);
    ell(g, 0, -137, 13, 8); fs(g, PAPER, INK, 1.5);
    g.beginPath(); g.moveTo(-9, -139); g.lineTo(0, -134); g.lineTo(9, -139); g.strokeStyle = INK; g.lineWidth = 1.6; g.stroke();
    // big aggressive lower grille
    pth(g, [-132, -50, -150, -110, 150, -110, 132, -50]); fs(g, INK, INK, 3);
    g.save(); g.clip(); g.strokeStyle = 'rgba(245,240,228,.32)'; g.lineWidth = 1.2; g.beginPath();
    for (let i = -170; i < 170; i += 12) { g.moveTo(i, -110); g.lineTo(i + 60, -50); g.moveTo(i + 60, -110); g.lineTo(i, -50); }
    g.stroke(); g.restore();
    g.fillStyle = PAPER; g.fillRect(-46, -96, 92, 22); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(-46, -96, 92, 22);
    g.fillStyle = INK; g.font = `900 16px ${SFXF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('MPS', 0, -84);
    line(g, -170, -34, 170, -34, INK, 3);
    if (o.lights) {
      for (const sd of [-1, 1]) {
        glow(g, sd * 150, -128, 160, '255,246,210', 0.9);
        if (o.flare) {
          g.save(); g.translate(sd * 150, -128); g.strokeStyle = INK; g.lineWidth = 3; g.fillStyle = PAPER;
          g.beginPath();
          for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, r = i % 2 ? 16 : 60 + (i % 4) * 14; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
          g.closePath(); g.fill(); g.stroke(); g.restore();
        }
      }
    }
    g.restore();
  }
  // Rear view. o: rot, brake, pop (exhaust flames), t
  function carRear(g, x, y, s, o) {
    o = o || {};
    g.save(); g.translate(x, y); g.rotate(o.rot || 0); g.scale(s, s);
    ell(g, 0, 0, 250, 14); g.fillStyle = 'rgba(0,0,0,.5)'; g.fill();
    g.fillStyle = INK; g.fillRect(-212, -74, 50, 76); g.fillRect(162, -74, 50, 76);
    pth(g, [-208, -40, -214, -118, -176, -160, 176, -160, 214, -118, 208, -40, 170, -24, -170, -24]); fs(g, PAPER, null, 0);
    g.save(); g.clip(); g.fillStyle = tone(5, 1.3); g.fillRect(-230, -100, 460, 80); g.restore();
    pth(g, [-208, -40, -214, -118, -176, -160, 176, -160, 214, -118, 208, -40, 170, -24, -170, -24]); fs(g, null, INK, 4);
    pth(g, [-128, -164, 128, -164, 104, -228, -104, -228]); fs(g, INK, INK, 3);
    g.save(); g.clip(); g.fillStyle = 'rgba(245,240,228,.6)'; pth(g, [30, -228, 44, -228, 0, -164, -14, -164]); g.fill(); g.restore();
    pth(g, [-122, -226, 122, -226, 130, -246, -130, -246]); fs(g, INK, INK, 2); // roof spoiler
    g.fillStyle = o.brake ? '#ff4a5e' : RED; g.fillRect(-28, -240, 56, 6);
    g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(-150, -160); g.lineTo(-140, -104); g.lineTo(140, -104); g.lineTo(150, -160); g.stroke();
    for (const sd of [-1, 1]) {
      g.save(); g.scale(sd, 1);
      pth(g, [206, -118, 178, -152, 120, -152, 140, -124]); fs(g, o.brake ? '#ff4a5e' : RED, INK, 3);
      circle(g, 172, -134, 7); fs(g, '#ff8a96', null, 0);
      g.restore();
    }
    g.fillStyle = PAPER; g.fillRect(-48, -98, 96, 24); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(-48, -98, 96, 24);
    g.fillStyle = INK; g.font = `900 16px ${SFXF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('MPS', 0, -86);
    pth(g, [-190, -62, 190, -62, 176, -30, -176, -30]); fs(g, INK, INK, 2);
    const tips = [-150, -116];
    for (const tx of tips) { ell(g, tx, -42, 14, 10); fs(g, INK, PAPER2, 3); }
    if (o.pop) {
      for (const tx of tips) {
        glow(g, tx, -36, 70, '255,150,40', 1);
        g.save(); g.translate(tx, -36);
        g.beginPath(); g.moveTo(-10, 0);
        for (let i = 0; i <= 6; i++) { const a = Math.PI * 0.2 + i / 6 * Math.PI * 0.6; const r = 30 + R(i + Math.floor((o.t || 0) * 30)) * 40; g.lineTo(Math.cos(a) * r * 0.8, Math.sin(a) * r); }
        g.closePath(); fs(g, AMBER, INK, 2);
        ell(g, 0, 14, 8, 12); fs(g, '#fff2c0', null, 0);
        g.restore();
      }
    }
    for (const sd of [-1, 1]) glow(g, sd * 165, -136, o.brake ? 150 : 95, '232,23,47', o.brake ? 0.95 : 0.7);
    g.restore();
  }

  // ---------- characters ----------
  function eye(g, x, y, side, st, girl) {
    g.save(); g.translate(x, y); g.scale(side, 1); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = INK;
    if (st === 'closed') {
      g.lineWidth = 3.5; g.beginPath(); g.moveTo(-12, 0); g.quadraticCurveTo(0, 6, 13, -1); g.stroke();
      if (girl) { g.beginPath(); g.moveTo(13, -1); g.lineTo(21, -6); g.stroke(); }
    } else if (st === 'happy') {
      g.lineWidth = 3.8; g.beginPath(); g.moveTo(-12, 3); g.quadraticCurveTo(0, -10, 13, 3); g.stroke();
      if (girl) { g.beginPath(); g.moveTo(12, 1); g.lineTo(19, -3); g.stroke(); }
    } else {
      const lid = st === 'soft' ? -3 : st === 'shock' ? -14 : girl ? -10 : -8;
      g.beginPath(); g.moveTo(-12, 1); g.quadraticCurveTo(0, lid, 14, -4); g.quadraticCurveTo(2, 9, -12, 1); g.closePath();
      if (girl) { // smoky eyeshadow
        g.save(); g.beginPath(); g.moveTo(-13, 0); g.quadraticCurveTo(0, lid - 9, 18, -9); g.lineTo(14, -4); g.quadraticCurveTo(0, lid, -12, 1); g.fillStyle = tone(3, 1.0); g.fill(); g.restore();
        g.beginPath(); g.moveTo(-12, 1); g.quadraticCurveTo(0, lid, 14, -4); g.quadraticCurveTo(2, 9, -12, 1); g.closePath();
      }
      g.fillStyle = PAPER; g.fill();
      g.save(); g.clip();
      if (st === 'shock') { circle(g, 1, -2, 2.6); g.fillStyle = INK; g.fill(); }
      else {
        ell(g, 1, -1, girl ? 7 : 6, girl ? 9 : 8); g.fillStyle = INK; g.fill();
        circle(g, 3.5, -5, 2.6); g.fillStyle = PAPER; g.fill(); circle(g, -1.5, 3, 1.2); g.fill();
      }
      g.restore();
      g.lineWidth = girl ? 4.5 : 3.6; g.beginPath(); g.moveTo(-12, 1); g.quadraticCurveTo(0, lid, 14, -4); g.stroke();
      if (girl) { g.lineWidth = 3.2; g.beginPath(); g.moveTo(13, -4); g.lineTo(22, -10); g.stroke(); } // winged liner
      g.lineWidth = 1.4; g.beginPath(); g.moveTo(-6, 5); g.quadraticCurveTo(4, 8, 12, 2); g.stroke();
    }
    g.restore();
  }
  const EYE = { smile: 'open', grin: 'open', shock: 'shock', tender: 'soft', happy: 'happy', sweat: 'open', soft: 'soft', sleep: 'closed' };
  function brows(g, ex, girl) {
    g.strokeStyle = INK; g.lineWidth = girl ? 2.2 : 4; g.lineCap = 'round';
    const a = ex === 'shock' || ex === 'sweat' ? -7 : ex === 'tender' || ex === 'happy' || ex === 'soft' ? -3 : girl ? 0 : 4;
    for (const sd of [-1, 1]) {
      g.beginPath(); g.moveTo(sd * 8, -17 + a); g.quadraticCurveTo(sd * 19, -24 - (girl ? 2 : 0), sd * 30, -18); g.stroke();
    }
  }
  function mouth(g, ex, girl) {
    g.strokeStyle = INK; g.fillStyle = INK; g.lineCap = 'round'; g.lineJoin = 'round';
    if (ex === 'shock') { ell(g, 0, 36, 7, 9); g.fill(); }
    else if (ex === 'grin' || ex === 'happy') {
      g.beginPath(); g.moveTo(-13, 31); g.quadraticCurveTo(0, 46, 13, 31); g.quadraticCurveTo(0, 35, -13, 31); g.fill();
      if (!girl) { g.strokeStyle = PAPER; g.lineWidth = 2; g.beginPath(); g.moveTo(-9, 33.5); g.quadraticCurveTo(0, 36, 9, 33.5); g.stroke(); }
    } else if (ex === 'sweat') {
      g.lineWidth = 2.4; g.beginPath(); g.moveTo(-11, 35); for (let i = 1; i <= 4; i++) g.lineTo(-11 + i * 5.5, 35 + (i % 2 ? -3 : 0)); g.stroke();
    } else if (ex === 'smile') {
      g.lineWidth = 2.2; g.beginPath(); g.moveTo(-10, 33); g.quadraticCurveTo(2, 39, 12, 30); g.stroke();
      if (girl) { g.lineWidth = 4; g.beginPath(); g.moveTo(-5, 36.5); g.quadraticCurveTo(2, 39, 8, 35); g.stroke(); }
    } else {
      g.lineWidth = 2.2; g.beginPath(); g.moveTo(-7, 34); g.quadraticCurveTo(0, 38, 7, 34); g.stroke();
      if (girl) { g.lineWidth = 3.5; g.beginPath(); g.moveTo(-4, 36.5); g.quadraticCurveTo(0, 38, 4, 36.5); g.stroke(); }
    }
  }
  function facePath(g, girl) {
    const w = girl ? 40 : 42;
    g.beginPath(); g.moveTo(-w, -24); g.bezierCurveTo(-w - 2, 16, -20, girl ? 48 : 46, 0, girl ? 56 : 54);
    g.bezierCurveTo(20, girl ? 48 : 46, w + 2, 16, w, -24); g.bezierCurveTo(w, -66, -w, -66, -w, -24); g.closePath();
  }
  function blinkAt(t, ph) { return ((t * 0.31 + (ph || 0)) % 1) < 0.035; }
  // Goth girl head. Neck base at y=+62 (unit scale). o: t, wind, expr, rot, phase, tear
  function girlHead(g, x, y, s, o) {
    o = o || {};
    const t = o.t || 0, wind = o.wind || 0, ex = o.expr || 'smile', ph = o.phase || 0;
    g.save(); g.translate(x, y); g.rotate(o.rot || 0); g.scale(s, s);
    const dx = yy => { const k = Math.max(0, (yy + 40) / 170); return wind * k * 70 + Math.sin(t * 7 + yy * 0.05 + ph * 5) * wind * 9 * k; };
    g.beginPath(); g.moveTo(-50, -30);
    for (let yy = -30; yy <= 130; yy += 10) g.lineTo(-54 - yy * 0.06 + dx(yy), yy);
    for (let i = 0; i <= 10; i++) { const xx = lerp(-62, 62, i / 10), yy = 130 + (i % 2 ? 16 : 0) + R(i + ph * 10) * 8; g.lineTo(xx + dx(yy), yy); }
    for (let yy = 130; yy >= -30; yy -= 10) g.lineTo(54 + yy * 0.06 + dx(yy), yy);
    g.closePath(); fs(g, INK, INK, 2);
    g.strokeStyle = 'rgba(245,240,228,.5)'; g.lineWidth = 1.3;
    for (let i = 0; i < 5; i++) { const x0 = -44 + i * 22; g.beginPath(); g.moveTo(x0, 0); g.quadraticCurveTo(x0 + dx(60) * 0.6, 60, x0 * 1.05 + dx(115), 115); g.stroke(); }
    g.beginPath(); g.rect(-13, 30, 26, 36); fs(g, PAPER, INK, 2.5);
    g.fillStyle = tone(4, 1.2); g.fillRect(-12, 31, 24, 12);
    g.fillStyle = INK; g.fillRect(-15, 44, 30, 8);
    circle(g, 0, 57, 4.5); g.strokeStyle = '#c9c3d4'; g.lineWidth = 2; g.stroke();
    facePath(g, true); fs(g, PAPER, INK, 3);
    const st = blinkAt(t, ph) && EYE[ex] !== 'happy' ? 'closed' : EYE[ex] || 'open';
    eye(g, -19, 4, -1, st, true); eye(g, 19, 4, 1, st, true);
    brows(g, ex, true);
    line(g, 2, 15, 0, 21, INK, 1.5);
    mouth(g, ex, true);
    if (ex === 'happy' || ex === 'tender' || ex === 'soft') {
      g.strokeStyle = 'rgba(232,23,47,.55)'; g.lineWidth = 1.5;
      for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(sd * (22 + i * 5), 24); g.lineTo(sd * (19 + i * 5), 29); g.stroke(); }
    }
    if (o.tear) { g.fillStyle = PAPER; g.strokeStyle = INK; g.lineWidth = 1.5; const ty = 14 + ((t * 0.8) % 1) * 14; ell(g, 26, ty, 3, 4.5); g.fill(); g.stroke(); }
    // hime-cut hair: crown + blunt bangs
    g.beginPath(); g.moveTo(-50, -12); g.quadraticCurveTo(-58, -74, 0, -76); g.quadraticCurveTo(58, -74, 50, -12);
    for (let i = 0; i <= 12; i++) g.lineTo(lerp(46, -46, i / 12), -13 + (i % 2 ? 4 : 0));
    g.closePath(); fs(g, INK, INK, 2);
    for (const sd of [-1, 1]) { // side locks
      const sx = dx(60) * 0.35;
      pth(g, [sd * 50, -20, sd * 52 + sx, 64, sd * 42 + sx, 70, sd * 38, -14]); fs(g, INK, INK, 1.5);
    }
    g.strokeStyle = PAPER; g.lineWidth = 2.6;
    for (const a of [-2.6, -2.2, -1.75, -1.3]) { g.beginPath(); g.arc(0, -16, 50, a, a + 0.2); g.stroke(); }
    // small cross earring glint
    g.fillStyle = '#c9c3d4'; g.fillRect(-47, 22, 2, 9); g.fillRect(-49.5, 25, 7, 2);
    g.restore();
  }
  function guyHead(g, x, y, s, o) {
    o = o || {};
    const t = o.t || 0, wind = o.wind || 0, ex = o.expr || 'grin', ph = o.phase || 0;
    g.save(); g.translate(x, y); g.rotate(o.rot || 0); g.scale(s, s);
    g.beginPath(); g.rect(-15, 30, 30, 36); fs(g, PAPER, INK, 2.5);
    g.fillStyle = tone(4, 1.2); g.fillRect(-14, 31, 28, 14);
    for (const sd of [-1, 1]) { ell(g, sd * 43, 4, 7, 12); fs(g, PAPER, INK, 2.5); }
    facePath(g, false); fs(g, PAPER, INK, 3);
    const st = blinkAt(t, ph + 0.5) && EYE[ex] !== 'happy' ? 'closed' : EYE[ex] || 'open';
    eye(g, -19, 4, -1, st, false); eye(g, 19, 4, 1, st, false);
    brows(g, ex, false);
    g.strokeStyle = INK; g.lineWidth = 1.8; g.beginPath(); g.moveTo(3, 12); g.lineTo(-1, 21); g.lineTo(4, 22); g.stroke();
    mouth(g, ex, false);
    if (ex === 'sweat' || ex === 'shock') { // sweat drop
      g.beginPath(); g.moveTo(44, -30); g.quadraticCurveTo(52, -14, 46, -10); g.quadraticCurveTo(38, -14, 44, -30); fs(g, PAPER, INK, 2);
    }
    const wx = yy => wind * (-yy) * 0.3 + Math.sin(t * 8 + yy) * wind * 4;
    const spikes = [[-48, -6], [-60, -36], [-50, -48], [-66, -74], [-34, -70], [-34, -100], [-8, -80], [8, -108], [22, -82], [50, -96], [42, -66], [68, -60], [50, -36], [58, -6]];
    const bang = [[46, -14], [38, -32], [30, -6], [18, -30], [8, -2], [-4, -28], [-16, -6], [-24, -30], [-36, -8], [-44, -24]];
    g.beginPath();
    spikes.forEach(([sx, sy], i) => (i ? g.lineTo(sx + wx(sy), sy) : g.moveTo(sx + wx(sy), sy)));
    bang.forEach(([sx, sy]) => g.lineTo(sx + wx(sy) * 0.4, sy));
    g.closePath(); fs(g, INK, INK, 2);
    g.strokeStyle = PAPER; g.lineWidth = 2.4;
    for (const [ax, ay, bx, by] of [[-30, -52, -16, -62], [-8, -58, 8, -66], [14, -60, 30, -64]]) line(g, ax + wx(ay), ay, bx + wx(by), by, PAPER, 2.4);
    g.restore();
  }
  // Torsos: origin at neck base (head centre + 62*s)
  function girlTorso(g, x, y, s) {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.beginPath(); g.moveTo(-22, -4); g.quadraticCurveTo(-70, 4, -92, 30); g.lineTo(-104, 210); g.lineTo(104, 210); g.lineTo(92, 30); g.quadraticCurveTo(70, 4, 22, -4); g.closePath();
    fs(g, INK, GREY, 2);
    pth(g, [-22, -6, 0, 74, 22, -6]); fs(g, PAPER, INK, 2);
    g.save(); g.clip(); g.strokeStyle = 'rgba(13,12,16,.55)'; g.lineWidth = 0.8; g.beginPath();
    for (let i = -40; i < 40; i += 5) { g.moveTo(i, 20); g.lineTo(i + 40, 80); g.moveTo(i + 40, 20); g.lineTo(i, 80); }
    g.stroke(); g.restore();
    g.fillStyle = INK; pth(g, [-22, 30, 22, 30, 14, 74, -14, 74]); g.fill(); // corset top
    for (const sd of [-1, 1]) { // lace trim along lapels
      for (let i = 0; i < 8; i++) {
        const k = i / 7, lx = sd * lerp(24, 4, k), ly = lerp(-2, 78, k);
        circle(g, lx + sd * 3, ly, 4.2); fs(g, PAPER, INK, 1.2);
      }
    }
    g.strokeStyle = 'rgba(245,240,228,.6)'; g.lineWidth = 2.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-80, 34); g.quadraticCurveTo(-62, 16, -36, 12); g.moveTo(80, 34); g.quadraticCurveTo(62, 16, 36, 12);
    g.moveTo(-84, 70); g.lineTo(-88, 150); g.moveTo(84, 70); g.lineTo(88, 150); g.stroke();
    g.strokeStyle = GREY; g.lineWidth = 1.5; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(-30, 84); g.lineTo(-36, 210); g.moveTo(30, 84); g.lineTo(36, 210); g.stroke(); g.setLineDash([]);
    g.restore();
  }
  function guyTorso(g, x, y, s, o) {
    o = o || {};
    g.save(); g.translate(x, y); g.scale(s, s);
    g.beginPath(); g.moveTo(-24, -4); g.quadraticCurveTo(-78, 2, -98, 32); g.lineTo(-108, 210); g.lineTo(108, 210); g.lineTo(98, 32); g.quadraticCurveTo(78, 2, 24, -4); g.closePath();
    fs(g, PAPER, INK, 3);
    g.save(); g.clip(); g.fillStyle = tone(5, 1.4); g.fillRect(-120, 50, 55, 200); g.fillRect(65, 50, 55, 200); g.restore();
    if (o.style === 'tee') {
      g.beginPath(); g.moveTo(-24, -4); g.quadraticCurveTo(0, 22, 24, -4); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
      ell(g, 0, 80, 24, 20); fs(g, ORANGE, INK, 2); // paw print tee
      for (const [px, py] of [[-20, 52], [-7, 46], [7, 46], [20, 52]]) { ell(g, px, py, 6, 7); fs(g, ORANGE, INK, 1.5); }
    } else {
      pth(g, [-24, -4, 24, -4, 30, 210, -30, 210]); fs(g, INK, INK, 2);
      pth(g, [-24, -4, -48, 12, -32, 70]); fs(g, PAPER, INK, 2.5);
      pth(g, [24, -4, 48, 12, 32, 70]); fs(g, PAPER, INK, 2.5);
      g.fillStyle = PAPER; g.font = `900 12px ${SFXF}`; g.textAlign = 'center'; g.fillText('MPS', 0, 60);
    }
    g.restore();
  }

  // ---------- cats ----------
  function kitten(g, x, y, s, o) {
    o = o || {};
    const t = o.t || 0, ph = o.ph || 0, kind = o.kind || 'grey';
    const shv = o.shiver ? Math.sin(t * 45 + ph * 7) * 1.2 : 0, br = 1 + Math.sin(t * 3 + ph) * 0.03;
    const fill = kind === 'orange' ? ORANGE : kind === 'black' ? DARK : PAPER;
    const edge = kind === 'black' ? GREY : INK;
    g.save(); g.translate(x + shv, y); g.scale(s, s);
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(18, -10); g.quadraticCurveTo(42, -6, 34 + Math.sin(t * 2 + ph) * 5, -30);
    g.strokeStyle = edge; g.lineWidth = 9; g.stroke(); g.strokeStyle = fill; g.lineWidth = 5; g.stroke();
    g.save(); g.scale(1, br); ell(g, 0, -20, 26, 21); fs(g, fill, edge, 2.5);
    if (kind === 'grey') { g.fillStyle = tone(5, 1.3); g.fill(); }
    if (kind === 'orange') { g.save(); g.clip(); for (let i = -2; i <= 2; i++) stripe(g, i * 10 - 4, -42, i * 10, -22, 3.2); g.restore(); }
    g.restore();
    for (const px of [-11, 9]) { ell(g, px, -3, 8, 5); fs(g, fill, edge, 2); }
    const hy = -46 + (o.look || 0);
    for (const sd of [-1, 1]) { pth(g, [sd * 21, hy - 4, sd * 17, hy - 30, sd * 3, hy - 17]); fs(g, fill, edge, 2.5); pth(g, [sd * 17, hy - 8, sd * 15, hy - 22, sd * 8, hy - 15]); fs(g, PINK, null, 0); }
    ell(g, 0, hy, 23, 20); fs(g, fill, edge, 2.5);
    if (kind === 'grey') { g.fillStyle = tone(5, 1.3); g.fill(); }
    if (kind === 'orange') { stripe(g, 0, hy - 19, 0, hy - 9, 2.6); stripe(g, -7, hy - 18, -5, hy - 10, 2); stripe(g, 7, hy - 18, 5, hy - 10, 2); stripe(g, -23, hy + 2, -15, hy + 2, 2); stripe(g, 23, hy + 2, 15, hy + 2, 2); }
    const blink = ((t * 0.27 + ph * 0.37) % 1) < 0.04;
    if (o.sleep || blink) {
      g.strokeStyle = kind === 'black' ? PAPER : INK; g.lineWidth = 2.2;
      for (const sd of [-1, 1]) { g.beginPath(); g.arc(sd * 9, hy + 1, 5, 0.2, Math.PI - 0.2); g.stroke(); }
    } else {
      for (const sd of [-1, 1]) {
        circle(g, sd * 9, hy + 1, 6); g.fillStyle = kind === 'black' ? AMBER : INK; g.fill();
        if (kind === 'black') { ell(g, sd * 9, hy + 1, 2, 5); g.fillStyle = INK; g.fill(); }
        circle(g, sd * 9 + 2.2, hy - 1.5, 2.2); g.fillStyle = PAPER; g.fill(); circle(g, sd * 9 - 2, hy + 3.5, 1); g.fill();
      }
    }
    pth(g, [-3, hy + 7, 3, hy + 7, 0, hy + 10]); fs(g, PINK, INK, 1);
    g.strokeStyle = kind === 'black' ? PAPER : INK; g.lineWidth = 1.4;
    if (o.mew) { ell(g, 0, hy + 14, 4, 4 * o.mew + 1); fs(g, INK, null, 0); }
    else { g.beginPath(); g.moveTo(-5, hy + 12); g.quadraticCurveTo(-2.5, hy + 14, 0, hy + 11); g.quadraticCurveTo(2.5, hy + 14, 5, hy + 12); g.stroke(); }
    g.lineWidth = 1;
    for (const sd of [-1, 1]) for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(sd * 12, hy + 9 + k * 2); g.lineTo(sd * 32, hy + 6 + k * 5); g.stroke(); }
    g.restore();
  }

  // ---------- the tiger ----------
  function tigerHead(g, x, y, s, o) {
    o = o || {};
    const open = o.open || 0, mood = o.mood || 'calm', t = o.t || 0;
    g.save(); g.translate(x, y); g.rotate(o.rot || 0); g.scale(s, s);
    for (const sd of [-1, 1]) {
      g.save(); g.scale(sd, 1);
      const ew = mood === 'fierce' ? 0.25 : 0;
      ell(g, 110, -112, 40, 44, 0.4 + ew); fs(g, ORANGE, INK, 4);
      ell(g, 106, -106, 23, 27, 0.4 + ew); fs(g, PAPER, null, 0);
      ell(g, 112, -100, 10, 16, 0.4 + ew); fs(g, INK, null, 0);
      g.restore();
    }
    g.beginPath();
    for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, r = (i % 2 ? 150 : 170) + Math.sin(a * 3) * 6; const px = Math.cos(a) * r * 1.06, py = Math.sin(a) * r * 0.9 + 12; i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.closePath(); fs(g, ORANGE, INK, 4);
    g.save(); g.clip(); g.fillStyle = 'rgba(184,82,14,.35)'; ell(g, 0, -140, 160, 60); g.fill(); g.restore();
    for (const sd of [-1, 1]) {
      g.save(); g.scale(sd, 1);
      pth(g, [64, 18, 150, -4, 184, 28, 160, 50, 178, 80, 140, 98, 150, 126, 100, 130, 64, 100]); fs(g, PAPER, INK, 3);
      stripe(g, 176, -40, 112, -30, 10); stripe(g, 182, 0, 128, 6, 9); stripe(g, 170, 58, 132, 54, 7);
      stripe(g, 22, -150, 13, -104, 8); stripe(g, 48, -140, 31, -108, 8); stripe(g, 80, -116, 46, -86, 7); stripe(g, 120, -60, 90, -54, 7);
      ell(g, 52, -56, 26, 12, 0.25); fs(g, PAPER, null, 0);
      // eye
      g.save(); g.translate(56, -22);
      if (mood === 'sleep' || mood === 'happy') {
        g.strokeStyle = INK; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(-26, 2);
        g.quadraticCurveTo(0, mood === 'happy' ? -16 : 12, 26, 0); g.stroke();
      } else {
        g.beginPath(); g.moveTo(-26, 6); g.quadraticCurveTo(-2, -18, 26, -8); g.quadraticCurveTo(6, 16, -26, 6); g.closePath();
        fs(g, AMBER, INK, 4.5);
        g.save(); g.clip();
        if (mood === 'fierce') ell(g, 0, -2, 4, 13); else ell(g, 0, -1, 9, 11);
        g.fillStyle = INK; g.fill(); circle(g, 5, -7, 3.5); g.fillStyle = PAPER; g.fill(); g.restore();
        if (mood === 'fierce') line(g, -30, -12, 30, -26, INK, 8);
      }
      g.restore();
      line(g, 30, -14, 24, 30, INK, 4); // tear-mark line
      g.restore();
    }
    stripe(g, 0, -158, 0, -96, 11);
    line(g, -18, -30, -24, 18, INK, 3); line(g, 18, -30, 24, 18, INK, 3);
    const jaw = open * 130;
    ell(g, 0, 98 + jaw, 46, 30); fs(g, PAPER, INK, 3);
    if (open > 0.03) {
      g.beginPath(); g.moveTo(-60, 60); g.quadraticCurveTo(0, 50, 60, 60); g.quadraticCurveTo(74, 80 + jaw, 0, 92 + jaw); g.quadraticCurveTo(-74, 80 + jaw, -60, 60);
      fs(g, '#4a0a14', INK, 4);
      ell(g, 0, 78 + jaw * 0.9, 38, 10 + 20 * open); fs(g, '#d65a72', INK, 2);
      for (const sd of [-1, 1]) {
        pth(g, [sd * 44, 62, sd * 30, 62, sd * 38, 92 + open * 26]); fs(g, PAPER, INK, 2);
        pth(g, [sd * 40, 88 + jaw, sd * 26, 90 + jaw, sd * 34, 66 + jaw * 0.7]); fs(g, PAPER, INK, 2);
      }
    }
    for (const sd of [-1, 1]) {
      ell(g, sd * 33, 58, 45, 33); fs(g, PAPER, INK, 3);
      g.fillStyle = INK; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { circle(g, sd * (22 + i * 9), 52 + j * 8 + i, 1.8); g.fill(); }
    }
    if (open <= 0.03) {
      g.strokeStyle = INK; g.lineWidth = 3.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 46); g.lineTo(0, 64);
      g.moveTo(-34, 74); g.quadraticCurveTo(-16, 82, 0, 64); g.quadraticCurveTo(16, 82, 34, 74); g.stroke();
      if (o.tongue) { ell(g, 6, 82, 10, 14); fs(g, '#d65a72', INK, 2); }
    }
    g.beginPath(); g.moveTo(-26, 22); g.quadraticCurveTo(0, 12, 26, 22); g.quadraticCurveTo(14, 40, 0, 48); g.quadraticCurveTo(-14, 40, -26, 22);
    fs(g, '#c8606e', INK, 3); ell(g, -6, 24, 7, 3); fs(g, 'rgba(255,255,255,.6)', null, 0);
    g.strokeStyle = INK; g.lineWidth = 1.6;
    for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) {
      const wv = Math.sin(t * 2 + k) * 4;
      g.beginPath(); g.moveTo(sd * 70, 54 + k * 9); g.quadraticCurveTo(sd * 130, 42 + k * 14 + wv, sd * 196, 36 + k * 22 + wv); g.stroke();
    }
    g.restore();
  }
  // Lying tiger, ground-origin, head toward -x. o: t, mood, flip
  function tigerLying(g, x, y, s, o) {
    o = o || {};
    const t = o.t || 0, br = 1 + Math.sin(t * 2.2) * 0.018, sw = Math.sin(t * 1.8);
    g.save(); g.translate(x, y); g.scale(o.flip ? -s : s, s);
    // tail
    g.lineCap = 'round';
    const tx = 400 + sw * 50, ty = -190 + Math.cos(t * 1.8) * 20;
    const tail = () => { g.beginPath(); g.moveTo(300, -60); g.bezierCurveTo(420, -40, 460 + sw * 30, -110, tx, ty); };
    tail(); g.strokeStyle = INK; g.lineWidth = 36; g.stroke(); g.strokeStyle = ORANGE; g.lineWidth = 28; g.stroke();
    const bz = (u, a, b, c, d) => (1 - u) ** 3 * a + 3 * (1 - u) ** 2 * u * b + 3 * (1 - u) * u * u * c + u ** 3 * d;
    for (const u of [0.35, 0.52, 0.68, 0.82]) {
      const px = bz(u, 300, 420, 460 + sw * 30, tx), py = bz(u, -60, -40, -110, ty);
      circle(g, px, py, 7); g.fillStyle = INK; g.fill();
      line(g, px - 12, py - 6, px + 12, py + 6, INK, 6);
    }
    circle(g, tx, ty, 15); fs(g, INK, null, 0);
    // body
    g.save(); g.scale(1, br);
    const body = () => { g.beginPath(); g.moveTo(-170, 0); g.bezierCurveTo(-210, -120, -80, -190, 60, -185); g.bezierCurveTo(220, -180, 340, -140, 335, -40); g.bezierCurveTo(332, -10, 310, 2, 280, 4); g.lineTo(-170, 4); g.closePath(); };
    body(); g.fillStyle = ORANGE; g.fill();
    g.save(); body(); g.clip();
    ell(g, 60, 14, 240, 52); g.fillStyle = PAPER; g.fill();
    g.fillStyle = 'rgba(184,82,14,.35)'; ell(g, 80, -190, 260, 50); g.fill();
    for (let i = 0; i < 10; i++) {
      const x0 = -110 + i * 46 + R(i) * 10;
      stripe(g, x0, -200, x0 + 14 + R(i * 3) * 10, -110 + R(i * 5) * 40, 10);
    }
    g.beginPath(); g.arc(240, -50, 80, -2.7, 0.1); g.strokeStyle = INK; g.lineWidth = 4; g.stroke();
    g.restore();
    body(); g.strokeStyle = INK; g.lineWidth = 5; g.stroke();
    g.restore();
    // front paws
    for (const [oy, ox] of [[-8, 20], [4, 0]]) {
      g.beginPath(); g.moveTo(-140 + ox, -64 + oy); g.lineTo(-300 + ox, -46 + oy); g.quadraticCurveTo(-336 + ox, -32 + oy, -322 + ox, 0 + oy); g.lineTo(-150 + ox, 4 + oy); g.closePath();
      fs(g, ORANGE, INK, 4);
      ell(g, -300 + ox, -18 + oy, 26, 20); fs(g, PAPER, INK, 3);
      g.strokeStyle = INK; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-314 + ox, -10 + oy); g.lineTo(-300 + ox, -8 + oy); g.moveTo(-312 + ox, 2 + oy); g.lineTo(-298 + ox, 2 + oy); g.stroke();
      stripe(g, -200 + ox, -58 + oy, -205 + ox, -30 + oy, 6); stripe(g, -240 + ox, -52 + oy, -244 + ox, -28 + oy, 6);
    }
    tigerHead(g, -232, -146, 0.62, { mood: o.mood || 'sleep', t, rot: -0.08 + Math.sin(t * 0.9) * 0.03, open: o.open || 0, tongue: o.tongue });
    g.restore();
  }

  // ---------- gauges ----------
  function gauge(g, cx, cy, r, v, o) {
    g.save(); g.translate(cx, cy);
    circle(g, 0, 0, r); fs(g, '#16141b', PAPER, 3);
    circle(g, 0, 0, r * 0.93); g.strokeStyle = INK; g.lineWidth = r * 0.05; g.stroke();
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, A = q => a0 + (a1 - a0) * q;
    if (o.red) { g.strokeStyle = RED; g.lineWidth = r * 0.09; g.beginPath(); g.arc(0, 0, r * 0.8, A(o.red), a1); g.stroke(); }
    g.strokeStyle = PAPER; const n = o.max * 2;
    for (let i = 0; i <= n; i++) { const a = A(i / n), mj = i % 2 === 0; g.lineWidth = mj ? r * 0.035 : r * 0.02; g.beginPath(); g.moveTo(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86); g.lineTo(Math.cos(a) * r * (mj ? 0.7 : 0.78), Math.sin(a) * r * (mj ? 0.7 : 0.78)); g.stroke(); }
    g.save(); g.shadowColor = AMBER; g.shadowBlur = 10; g.fillStyle = AMBER; g.font = `800 ${r * 0.17}px ${TXTF}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i <= o.max; i++) { const a = A(i / o.max); g.fillText(String(o.boost ? i - 1 : i), Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55); }
    g.restore();
    g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(255,176,46,.45)'; g.lineWidth = r * 0.07; g.beginPath(); g.arc(0, 0, r * 0.66, a0, A(v)); g.stroke(); g.restore();
    g.save(); g.rotate(A(v)); g.shadowColor = RED; g.shadowBlur = 14; g.fillStyle = RED; pth(g, [-r * 0.14, -r * 0.035, r * 0.86, 0, -r * 0.14, r * 0.035]); g.fill(); g.restore();
    circle(g, 0, 0, r * 0.11); fs(g, INK, PAPER, 2);
    g.fillStyle = PAPER; g.font = `800 ${r * 0.12}px ${TXTF}`; g.textAlign = 'center'; g.fillText(o.label, 0, r * 0.5);
    g.restore();
  }
  // Engine model shared by the gauges and the audio
  function engineState(t) {
    let rpm = 0, on = 0, load = 0;
    if (t < 12) { on = 1; const c = (t % 2.6) / 2.6; rpm = 0.32 + 0.62 * Math.pow(c, 0.8); load = 1; }
    else if (t < 15.6) { on = 1; rpm = 0.55 + 0.08 * Math.sin(t * 3); load = 0.6; }
    else if (t < 18) { on = 1; rpm = lerp(0.6, 0.1, sm((t - 15.6) / 1.6)); load = 0.15; }
    else if (t < 25) { on = 1; rpm = 0.1 + 0.02 * Math.sin(t * 9); load = 0.1; }
    else if (t < 28.4) { on = 1; const c = ((t - 25) % 1.7) / 1.7; rpm = 0.35 + 0.6 * c; load = 1; }
    else if (t < 30.4) { on = 1 - sm((t - 28.4) / 2); rpm = lerp(0.4, 0.1, sm((t - 28.4) / 1.4)); load = 0.2; }
    return { rpm, on, load };
  }

  // ======================= PANELS =======================
  // Each draw(g, lt, w, h, t): lt = seconds since the panel appeared, local coords 0..w,0..h.
  let roadCache = null;
  function d1a(g, lt, w, h, t) {
    g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
    g.drawImage(halftone(w, h * 0.8, 9, (u, v) => clamp(1.05 - v * 1.3, 0, 1), 'sky1a'), 0, 0, w, h * 0.8);
    const gr = g.createLinearGradient(0, h * 0.3, 0, h * 0.85);
    gr.addColorStop(0, 'rgba(232,23,47,0)'); gr.addColorStop(0.6, 'rgba(240,110,60,.25)'); gr.addColorStop(1, 'rgba(255,170,80,.45)');
    g.fillStyle = gr; g.fillRect(0, h * 0.3, w, h * 0.55);
    for (let i = 0; i < 46; i++) { g.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 2 + i)); g.fillStyle = PAPER; g.fillRect(R(i * 3.7) * w, R(i * 5.1) * h * 0.32, 2.4, 2.4); }
    g.globalAlpha = 1;
    const mx = w * 0.84, my = h * 0.24;
    for (const rr of [64, 50]) { circle(g, mx, my, rr + Math.sin(t * 1.5) * 2); g.strokeStyle = 'rgba(245,240,228,.4)'; g.lineWidth = 2; g.stroke(); }
    circle(g, mx, my, 36); fs(g, PAPER, INK, 3); circle(g, mx + 9, my - 6, 10); g.fillStyle = tone(5, 1.2); g.fill(); circle(g, mx - 12, my + 10, 6); g.fill();
    ridge(g, w, h, h * 0.62, h * 0.16, 1.7, lt * 8); fs(g, PAPER2, INK, 3); g.fillStyle = tone(5, 1.5); g.fill();
    // massif with switchback road
    g.save(); g.translate(-lt * 12 + 30, 0);
    const X = f => f * w;
    const mass = [[-0.1, 1], [0.1, 0.7], [0.26, 0.45], [0.4, 0.2], [0.49, 0.1], [0.58, 0.24], [0.75, 0.48], [0.91, 0.62], [1.1, 0.7], [1.15, 1]];
    g.beginPath(); mass.forEach(([u, v], i) => { const px = X(u) + (i % 2 ? 6 : -6), py = v * h; i ? g.lineTo(px, py) : g.moveTo(px, py); }); g.closePath(); fs(g, INK, INK, 2);
    if (!roadCache || roadCache.w !== w) {
      const rp = [[0.66, 1.02], [0.31, 0.88], [0.68, 0.73], [0.39, 0.6], [0.62, 0.48], [0.45, 0.38], [0.55, 0.27]].map(([u, v]) => [u * w, v * h]);
      roadCache = { w, pts: catmull(rp, 16) };
    }
    const rp = roadCache.pts;
    g.beginPath(); rp.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.strokeStyle = PAPER; g.lineWidth = 5; g.lineJoin = 'round'; g.stroke();
    g.setLineDash([2, 7]); g.strokeStyle = GREY; g.lineWidth = 1.5; g.save(); g.translate(0, -6); g.stroke(); g.restore(); g.setLineDash([]);
    const u = clamp(lt / 11.5, 0, 1) * (rp.length - 1), i0 = Math.floor(u), fr = u - i0, i1 = Math.min(rp.length - 1, i0 + 1);
    const cx = lerp(rp[i0][0], rp[i1][0], fr), cy = lerp(rp[i0][1], rp[i1][1], fr);
    for (let k = 1; k < 26; k++) {
      const j = Math.max(0, i0 - k); g.globalAlpha = 1 - k / 26;
      line(g, rp[j][0], rp[j][1], rp[Math.min(rp.length - 1, j + 1)][0], rp[Math.min(rp.length - 1, j + 1)][1], RED, 4);
    }
    g.globalAlpha = 1;
    const dir = Math.atan2(rp[i1][1] - rp[i0][1], rp[i1][0] - rp[i0][0]);
    g.save(); g.globalCompositeOperation = 'lighter'; g.translate(cx, cy); g.rotate(dir);
    const bg = g.createLinearGradient(0, 0, 160, 0); bg.addColorStop(0, 'rgba(255,244,200,.8)'); bg.addColorStop(1, 'rgba(255,244,200,0)');
    g.fillStyle = bg; pth(g, [0, -3, 160, -40, 160, 40, 0, 3]); g.fill(); g.restore();
    glow(g, cx, cy, 30, '255,246,210', 1);
    g.restore();
    // foreground conifers
    g.fillStyle = INK;
    for (let i = 0; i < 34; i++) {
      const span = w + 200, px = ((i * 97 + R(i) * 40 - lt * 70) % span + span) % span - 100, th = 70 + R(i * 2) * 80;
      g.beginPath(); g.moveTo(px, h - th);
      for (let k = 1; k <= 4; k++) { g.lineTo(px + k * 6 + 8, h - th + k * th / 4.5); g.lineTo(px + k * 3, h - th + k * th / 4.5 - 4); }
      for (let k = 4; k >= 1; k--) { g.lineTo(px - k * 3, h - th + k * th / 4.5 - 4); g.lineTo(px - k * 6 - 8, h - th + k * th / 4.5); }
      g.lineTo(px - 4, h + 5); g.lineTo(px + 4, h + 5); g.closePath(); g.fill();
    }
    g.fillRect(0, h - 18, w, 20);
    // title
    const tp = (lt - 0.4) / 0.5;
    if (lt < 5) {
      g.save(); g.globalAlpha = clamp((4.8 - lt) / 0.5, 0, 1);
      sfx(g, 'TOUGE TIGER', w * 0.25, h * 0.36, 70, { p: tp, rot: -0.05, track: 0.9, fill: PAPER, lw: 0.26 });
      g.save(); g.translate(w * 0.25 + 270, h * 0.2); g.rotate(0.08); g.scale(eb(tp - 0.3), eb(tp - 0.3));
      g.fillStyle = RED; g.fillRect(-38, -38, 76, 76); g.strokeStyle = PAPER; g.lineWidth = 3; g.strokeRect(-32, -32, 64, 64);
      g.fillStyle = PAPER; g.font = `900 48px ${JPF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('峠', 0, 3); g.restore();
      caption(g, w * 0.13, h * 0.53, 'Mountain pass, 11:48 PM.', { p: (lt - 1.1) / 0.4, size: 18 });
      g.restore();
    }
  }
  function d1b(g, lt, w, h, t) {
    g.fillStyle = INK; g.fillRect(0, 0, w, h);
    ridge(g, w, h, h * 0.42, h * 0.14, 4.2, lt * 90); g.fillStyle = '#25232c'; g.fill();
    hLines(g, w, h * 0.7, lt, { n: 40, col: PAPER, speed: 2600, alpha: 0.5, lw: 2 });
    const ry = h * 0.58; g.fillStyle = '#34313b'; g.fillRect(0, ry, w, 12);
    for (let i = 0; i < 14; i++) { const span = w + 120, px = ((i * 120 - lt * 1900) % span + span) % span - 60; g.fillStyle = 'rgba(245,240,228,.5)'; g.fillRect(px, ry - 2, 9, 40); circle(g, px + 4, ry + 6, 3); g.fillStyle = AMBER; g.fill(); }
    g.fillStyle = '#17161c'; g.fillRect(0, h * 0.74, w, h);
    for (let i = 0; i < 8; i++) { const span = w + 200, px = ((i * 200 - lt * 2600) % span + span) % span - 100; g.fillStyle = PAPER; g.fillRect(px, h * 0.93, 90, 5); }
    const s = w * 0.62 / 460, bob = Math.sin(lt * 18) * 1.2;
    carSide(g, w * 0.5, h * 0.88 + bob, s, { spin: lt * 40, lights: true, blur: true, tilt: -0.012 });
    hLines(g, w, h, lt + 3, { n: 9, col: PAPER, speed: 3600, alpha: 0.9, lw: 3 });
  }
  function o1b(g, lt, p) {
    sfx(g, 'VROOOOM!', p.x + p.w * 0.28, p.y + p.h * 0.17, 66, { p: (lt - 0.2) / 0.35, rot: -0.09, grow: 0.5, shake: 4, t: lt, shadow: RED, jitter: 0.3 });
    sfx(g, 'ブォォン', p.x + p.w * 0.86, p.y + p.h * 0.2, 38, { p: (lt - 0.6) / 0.3, jp: true, rot: 0.12, t: lt, shake: 2 });
  }
  function d1c(g, lt, w, h, t) {
    g.fillStyle = INK; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) {
      const y = h * 0.1 + R(i * 2.3) * h * 0.4, span = w * 1.4, x = ((R(i * 7.7) * span + lt * (260 + R(i) * 380)) % span) - w * 0.2;
      glow(g, x, y, 10 + R(i * 4) * 18, i % 3 ? '255,176,46' : '255,240,200', 0.6);
    }
    const s = h / 290, bob = Math.sin(lt * 16) * 1;
    for (const hx of [0.3, 0.71]) { ell(g, w * hx, h * 0.34, 62 * s, 52 * s); fs(g, '#2c2a33', GREY, 2); }
    girlTorso(g, w * 0.3, h * 0.52 + 62 * s + bob, s);
    girlHead(g, w * 0.3, h * 0.52 + bob, s, { t, wind: 0.75, expr: lt > 2.4 ? 'grin' : 'smile', phase: 0.3, rot: 0.06 });
    guyTorso(g, w * 0.71, h * 0.5 + 62 * s + bob, s);
    guyHead(g, w * 0.71, h * 0.5 + bob, s, { t, wind: 0.3, expr: 'grin', rot: -0.03 });
    line(g, w * 0.71 - 90 * s, h * 0.5 + 70 * s, w * 0.71 + 40 * s, h * 1.05, GREY, 6 * s);
    line(g, w * 0.3 + 90 * s, h * 0.52 + 70 * s, w * 0.3 - 40 * s, h * 1.05, GREY, 6 * s);
    g.save(); g.translate(w * 0.71, h * 1.02); g.rotate(Math.sin(lt * 1.6) * 0.25);
    ell(g, 0, 0, 100 * s, 40 * s); g.strokeStyle = INK; g.lineWidth = 18 * s; g.stroke(); g.strokeStyle = '#3a3741'; g.lineWidth = 11 * s; g.stroke();
    g.strokeStyle = PAPER; g.lineWidth = 2; g.beginPath(); g.ellipse(0, 0, 100 * s, 40 * s, 0, 3.6, 4.6); g.stroke();
    for (const sd of [-1, 1]) { ell(g, sd * 92 * s, -6 * s, 17 * s, 13 * s); fs(g, PAPER, INK, 2.5); }
    g.restore();
    g.fillStyle = INK; pth(g, [0, 0, w * 0.08, 0, w * 0.02, h, 0, h]); g.fill(); pth(g, [w, 0, w * 0.92, 0, w * 0.98, h, w, h]); g.fill();
    g.fillRect(0, 0, w, h * 0.05);
    g.save(); g.translate(w * 0.5, h * 0.04); g.fillStyle = INK; g.fillRect(-55, 0, 110, 24); g.strokeStyle = PAPER; g.lineWidth = 1.5; g.strokeRect(-55, 0, 110, 24);
    g.rotate(Math.sin(t * 2.6) * 0.35); line(g, 0, 24, 0, 52, PAPER, 1.2);
    circle(g, 0, 60, 8); fs(g, ORANGE, INK, 1.5); pth(g, [-7, 56, -6, 47, 0, 53]); fs(g, ORANGE, INK, 1); pth(g, [7, 56, 6, 47, 0, 53]); fs(g, ORANGE, INK, 1);
    g.restore();
    const sw = (lt * 0.6) % 1.6;
    g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,255,255,.07)'; pth(g, [w * (sw - 0.4), 0, w * (sw - 0.22), 0, w * (sw - 0.52), h, w * (sw - 0.7), h]); g.fill(); g.restore();
    bubble(g, w * 0.76, h * 0.15, 'Too fast for you?', { p: (lt - 0.7) / 0.35, tail: [w * 0.71, h * 0.3], size: 17 });
    bubble(g, w * 0.27, h * 0.15, 'Never. Faster.', { p: (lt - 1.9) / 0.35, tail: [w * 0.31, h * 0.3], size: 17 });
  }
  function d1d(g, lt, w, h, t) {
    g.fillStyle = '#0b0a0e'; g.fillRect(0, 0, w, h);
    radialLines(g, w * 0.4, h * 0.55, w, h, { n: 70, col: 'rgba(245,240,228,.13)', inner: 90, t: lt, rate: 14 });
    const e = engineState(t), c = (t % 2.6) / 2.6, boost = clamp((c - 0.08) * 1.25, 0, 1) * e.load;
    gauge(g, w * 0.34, h * 0.56, h * 0.4, e.rpm, { label: 'RPM x1000', max: 8, red: 0.8 });
    gauge(g, w * 0.75, h * 0.6, h * 0.28, boost * 0.66 + 0.33, { label: 'BOOST', max: 3, boost: true });
    g.save(); g.fillStyle = AMBER; g.shadowColor = AMBER; g.shadowBlur = 10; g.font = `900 30px ${SFXF}`; g.textAlign = 'center';
    g.fillText(String(3 + Math.floor(t / 2.6) % 3), w * 0.75, h * 0.2); g.restore();
    g.fillStyle = PAPER; g.font = `700 11px ${TXTF}`; g.textAlign = 'center'; g.fillText('GEAR', w * 0.75, h * 0.08);
    if (c < 0.24) {
      const p = c / 0.24;
      glow(g, w * 0.75, h * 0.6, h * 0.4, '255,176,46', 0.4 * (1 - p));
      sfx(g, 'STU-TU-TU!', w * 0.52, h * 0.16, 30, { p: p * 5, rot: -0.12, shake: 3, t: lt, wave: 4 });
      sfx(g, 'シュタタタッ', w * 0.33, h * 0.9, 22, { p: p * 5, jp: true, rot: 0.05 });
    }
  }
  function d1e(g, lt, w, h, t) {
    g.fillStyle = INK; g.fillRect(0, 0, w, h);
    const vx = w * 0.36 + Math.sin(lt * 0.8) * 20, vy = h * 0.2;
    radialLines(g, vx, vy, w, h, { n: 60, col: 'rgba(245,240,228,.18)', inner: 30, t: lt, rate: 16, width: 0.006 });
    g.beginPath(); g.moveTo(vx - 6, vy); g.quadraticCurveTo(w * 0.12, h * 0.5, -w * 0.15, h); g.lineTo(w * 1.15, h); g.quadraticCurveTo(w * 0.7, h * 0.45, vx + 6, vy); g.closePath();
    g.fillStyle = '#25232b'; g.fill(); g.fillStyle = tone(5, 1.1, '#3a3741'); g.fill();
    for (let i = 0; i < 8; i++) {
      const u = ((i / 8 + lt * 1.4) % 1), uu = u * u, q = 1 - uu;
      const px = q * q * vx + 2 * q * uu * w * 0.42 + uu * uu * w * 0.5, py = q * q * vy + 2 * q * uu * h * 0.5 + uu * uu * h;
      g.save(); g.translate(px, py); g.rotate(-0.3 * q); g.fillStyle = PAPER; g.fillRect(-2 - uu * 6, -2 - uu * 14, 4 + uu * 12, 4 + uu * 28); g.restore();
    }
    for (let i = 0; i < 10; i++) {
      const u = ((i / 10 + lt * 1.4) % 1), uu = u * u, q = 1 - uu;
      const px = q * q * (vx + 6) + 2 * q * uu * w * 0.7 + uu * uu * w * 1.15, py = q * q * vy + 2 * q * uu * h * 0.45 + uu * uu * h;
      glow(g, px, py - 10 * uu, 6 + uu * 20, '255,176,46', 0.9);
    }
    const s = h * 0.62 / 250, pop = (lt % 1.3) < 0.16 && lt > 0.6;
    carRear(g, w * 0.52, h * 0.98, s, { rot: Math.sin(lt * 2.2) * 0.04 - 0.03, pop, t: lt });
    sfx(g, 'ブオオォン!!', w * 0.8, h * 0.22, 40, { p: (lt - 0.3) / 0.3, jp: true, rot: 0.08, t: lt, shake: 3 });
    if (pop) { sfx(g, 'PAN!', w * 0.26, h * 0.7, 40, { pop: false, rot: -0.2, fill: AMBER }); sfx(g, 'パンッ', w * 0.72, h * 0.72, 30, { pop: false, jp: true, rot: 0.15 }); }
  }
  // ---- page 2
  function d2a(g, lt, w, h, t) {
    g.fillStyle = INK; g.fillRect(0, 0, w, h);
    const turn = sm(lt / 2.2);
    ridge(g, w, h, h * 0.36, h * 0.12, 2.2, turn * 120, 10); g.fillStyle = '#1b1a20'; g.fill();
    g.save(); g.translate(-turn * 60, 0);
    const L0 = [w * 0.06, h], L1 = [w * 0.38, h * 0.52], L2 = [w * 0.86, h * 0.42], R2 = [w * 1.02, h * 0.45], R1 = [w * 0.86, h * 0.58], R0 = [w * 1.06, h];
    g.beginPath(); g.moveTo(L0[0], L0[1]); g.quadraticCurveTo(L1[0], L1[1], L2[0], L2[1]); g.lineTo(R2[0], R2[1]); g.quadraticCurveTo(R1[0], R1[1], R0[0], R0[1]); g.closePath();
    const bx = w * (0.55 + turn * 0.1);
    const gr = g.createRadialGradient(bx, h * 1.05, 10, bx, h * 0.9, h * 0.85);
    gr.addColorStop(0, 'rgba(255,244,210,1)'); gr.addColorStop(0.55, 'rgba(170,160,135,1)'); gr.addColorStop(1, 'rgba(32,30,36,1)');
    g.fillStyle = gr; g.fill(); g.fillStyle = tone(6, 1.2, 'rgba(13,12,16,.5)'); g.fill();
    for (let i = 0; i < 7; i++) {
      const u = ((i / 7 + lt * 0.9) % 1), q = 1 - u, uu = u * u;
      const px = q * q * w * 0.95 + 2 * q * u * w * 0.62 + uu * w * 0.56, py = q * q * h * 0.43 + 2 * q * u * h * 0.55 + uu * h;
      g.fillStyle = PAPER; g.fillRect(px - 2 - u * 6, py - 2 - u * 8, 4 + u * 12, 4 + u * 16);
    }
    const qp = u => { const q = 1 - u; return [q * q * L0[0] + 2 * q * u * L1[0] + u * u * L2[0], q * q * L0[1] + 2 * q * u * L1[1] + u * u * L2[1]]; };
    g.strokeStyle = PAPER; g.lineWidth = 3; g.beginPath();
    for (let i = 0; i <= 30; i++) { const [px, py] = qp(i / 30); const lift = 14 + (1 - i / 30) * 30; i ? g.lineTo(px, py - lift) : g.moveTo(px, py - lift); }
    g.stroke();
    for (let i = 0; i <= 12; i++) { const [px, py] = qp(i / 12); const lift = 14 + (1 - i / 12) * 30; line(g, px, py - lift, px, py, 'rgba(245,240,228,.8)', 2 + (1 - i / 12) * 4); }
    if (lt > 1.0) {
      for (let i = 0; i < 4; i++) {
        const [px, py] = qp(0.72 + i * 0.045); const ey = py - 6 - R(i) * 8;
        if (((lt * 0.5 + i * 0.3) % 1) < 0.08) continue;
        for (const sd of [-3.5, 3.5]) glow(g, px + sd, ey, 9, '255,176,46', 1);
      }
    }
    g.restore();
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const sd of [-1, 1]) {
      const bgd = g.createLinearGradient(0, h, 0, h * 0.4); bgd.addColorStop(0, 'rgba(255,244,200,.25)'); bgd.addColorStop(1, 'rgba(255,244,200,0)');
      g.fillStyle = bgd; pth(g, [w * 0.5 + sd * w * 0.2, h * 0.86, bx + sd * 30 - 160, h * 0.4, bx + sd * 30 + 160, h * 0.4]); g.fill();
    }
    g.restore();
    g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.86); g.quadraticCurveTo(w * 0.5, h * 0.74, w, h * 0.86); g.lineTo(w, h); g.closePath();
    fs(g, PAPER2, INK, 3); g.save(); g.clip(); g.fillStyle = tone(5, 1.5); g.fillRect(0, h * 0.86, w, h); g.restore();
    pth(g, [w * 0.405, h * 0.85, w * 0.595, h * 0.85, w * 0.565, h * 0.775, w * 0.435, h * 0.775]); fs(g, PAPER, INK, 3);
    pth(g, [w * 0.445, h * 0.79, w * 0.555, h * 0.79, w * 0.55, h * 0.815, w * 0.45, h * 0.815]); fs(g, INK, null, 0);
    for (let i = 1; i < 6; i++) line(g, w * (0.45 + i * 0.0167), h * 0.79, w * (0.45 + i * 0.0167), h * 0.815, GREY, 1.5);
    line(g, w * 0.2, h * 0.86, w * 0.4, h * 0.83, PAPER, 2); line(g, w * 0.62, h * 0.83, w * 0.85, h * 0.86, PAPER, 2);
    g.fillStyle = INK; pth(g, [0, 0, w * 0.1, 0, w * 0.025, h * 0.88, 0, h * 0.88]); g.fill(); pth(g, [w, 0, w * 0.9, 0, w * 0.975, h * 0.88, w, h * 0.88]); g.fill();
    g.fillRect(0, 0, w, h * 0.06);
    g.save(); g.translate(w * 0.5, h * 0.05); g.fillRect(-70, 0, 140, 28); g.strokeStyle = PAPER; g.lineWidth = 1.5; g.strokeRect(-70, 0, 140, 28);
    g.rotate(Math.sin(t * 3.3) * 0.5); line(g, 0, 28, 0, 56, PAPER, 1.2); circle(g, 0, 64, 8); fs(g, ORANGE, INK, 1.5); g.restore();
    caption(g, w * 0.12, h * 0.1, 'Then — around the darkest bend...', { p: (lt - 0.3) / 0.35, size: 20 });
    if (lt > 1.6) sfx(g, '!?', w * 0.6, h * 0.3, 54, { p: (lt - 1.6) / 0.25, rot: 0.1, fill: AMBER });
  }
  function d2b(g, lt, w, h, t) {
    g.fillStyle = INK; g.fillRect(0, 0, w, h);
    glow(g, w * 0.5, h * 0.8, w * 0.75, '255,246,215', 0.85);
    const ry = h * 0.42;
    for (let i = 0; i < 4; i++) { const px = w * (0.1 + i * 0.27); g.fillStyle = PAPER2; g.fillRect(px, ry, 16, h * 0.45); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(px, ry, 16, h * 0.45); }
    g.fillStyle = PAPER; g.fillRect(-5, ry, w + 10, h * 0.13); g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(-5, ry, w + 10, h * 0.13);
    line(g, 0, ry + h * 0.045, w, ry + h * 0.045, INK, 2); line(g, 0, ry + h * 0.085, w, ry + h * 0.085, INK, 2);
    g.fillStyle = tone(5, 1.1); g.fillRect(0, ry + h * 0.065, w, h * 0.065);
    g.fillStyle = 'rgba(70,66,76,.9)'; g.fillRect(0, h * 0.86, w, h * 0.2);
    for (let i = 0; i < 9; i++) { g.save(); g.translate(R(i * 3) * w, h * (0.88 + R(i) * 0.1)); g.rotate(R(i * 5) * 6); ell(g, 0, 0, 9, 4); fs(g, '#5a5260', INK, 1.5); g.restore(); }
    const s = h / 255, gy = h * 0.9;
    kitten(g, w * 0.28, gy - 6, s * 0.92, { kind: 'grey', t, ph: 1, shiver: true });
    kitten(g, w * 0.72, gy - 6, s * 0.9, { kind: 'black', t, ph: 2, shiver: true });
    kitten(g, w * 0.4, gy - 14, s * 0.85, { kind: 'white', t, ph: 3, shiver: true, look: -2 });
    const mew = Math.max(0, Math.sin(clamp((lt - 0.4) / 0.6, 0, 1) * Math.PI));
    kitten(g, w * 0.55, gy + 4, s * 1.05, { kind: 'orange', t, ph: 4, shiver: true, mew });
    const vg = g.createRadialGradient(w * 0.5, h * 0.75, h * 0.3, w * 0.5, h * 0.6, h * 0.9);
    vg.addColorStop(0, 'rgba(13,12,16,0)'); vg.addColorStop(1, 'rgba(13,12,16,.9)'); g.fillStyle = vg; g.fillRect(0, 0, w, h);
    rain(g, w, h, t, { n: 40, speed: 700 });
    sfx(g, 'mew...', w * 0.68, h * 0.18, 34, { p: (lt - 0.4) / 0.3, rot: 0.08, fill: PAPER, font: TXTF });
    sfx(g, 'ミャ…', w * 0.2, h * 0.22, 30, { p: (lt - 1.0) / 0.3, jp: true, rot: -0.1 });
  }
  function d2c(g, lt, w, h, t) {
    g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
    radialLines(g, w * 0.5, h * 0.62, w, h, { n: 140, col: INK, inner: h * 0.42, t: lt, rate: 14, width: 0.011 });
    g.fillStyle = tone(6, 1.6); g.fillRect(0, h * 0.8, w, h * 0.2);
    const k = eo(lt / 0.7);
    g.save(); g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = 18;
    for (const [sx, ex] of [[-0.1, 0.32], [0.3, 0.7]]) { g.setLineDash([900 * k, 2000]); g.beginPath(); g.moveTo(w * sx, h * 1.1); g.quadraticCurveTo(w * (sx + 0.2), h * 0.98, w * ex, h * 0.93); g.stroke(); }
    g.setLineDash([]); g.restore();
    smoke(g, w * 0.27, h * 0.88, lt, { every: 0.05, life: 1.5, vx: -280, vy: -80, spread: 200, r0: 16, r1: 80, rise: 30, end: 2.6, seed: 1 });
    smoke(g, w * 0.73, h * 0.88, lt, { every: 0.05, life: 1.5, vx: 280, vy: -90, spread: 200, r0: 16, r1: 80, rise: 30, end: 2.6, seed: 2 });
    const sh = lt < 1.6 ? (R(Math.floor(lt * 40)) - 0.5) * 12 * (1 - lt / 1.6) : 0;
    carFront(g, w * 0.5 + sh, h * 0.97, h * 0.72 / 250, { rot: -0.1 * (1 - sm((lt - 1.4) / 1.2)) + Math.sin(lt * 20) * 0.01 * (1 - sm(lt / 1.6)), lights: true, flare: true });
    smoke(g, w * 0.22, h * 1.02, lt, { every: 0.08, life: 1.2, vx: -170, vy: -30, spread: 100, r0: 10, r1: 48, rise: 10, end: 2.6, seed: 3 });
    smoke(g, w * 0.78, h * 1.02, lt, { every: 0.08, life: 1.2, vx: 170, vy: -30, spread: 100, r0: 10, r1: 48, rise: 10, end: 2.6, seed: 4 });
    if (lt < 1.5) for (let i = 0; i < 6; i++) line(g, w * 0.02, h * (0.3 + i * 0.09), w * (0.18 - R(i) * 0.08), h * (0.3 + i * 0.09), INK, 5);
  }
  function o2c(g, lt, p) {
    sfx(g, 'SKRRRRRT!!', p.x + p.w * 0.36, p.y + p.h * 0.14, 84, { p: lt / 0.25, rot: -0.1, grow: 0.35, shake: 7, t: lt, shadow: RED, jitter: 0.25 });
    sfx(g, 'キキィーーッ', p.x + p.w * 0.93, p.y + p.h * 0.5, 44, { p: (lt - 0.3) / 0.3, jp: true, vertical: true, rot: 0.05, t: lt, shake: 3 });
  }
  function shockLines(g, w, h, t) {
    g.fillStyle = INK;
    for (let i = 0; i < 46; i++) { const px = R(i * 3.3) * w, len = h * (0.25 + R(i * 2.1) * 0.35), ww = 1 + R(i * 1.1) * 3.5; g.fillRect(px, 0, ww, len + Math.sin(t * 6 + i) * 6); }
  }
  function d2d(g, lt, w, h, t) {
    g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
    g.drawImage(halftone(w, h, 8, (u, v) => clamp(0.9 - v * 1.1, 0, 1), 'shock2d'), 0, 0, w, h);
    shockLines(g, w, h, t);
    guyTorso(g, w * 0.7, h * 0.3 + 62 * 1.15, 1.15);
    guyHead(g, w * 0.7, h * 0.3, 1.15, { t, expr: lt < 2.0 ? 'shock' : 'sweat', rot: 0.05 });
    const soft = lt > 1.7;
    girlTorso(g, w * 0.3, h * 0.66 + 62 * 1.25, 1.25);
    girlHead(g, w * 0.3, h * 0.66, 1.25, { t, expr: soft ? 'tender' : 'shock', rot: -0.06, phase: 0.7 });
    sfx(g, '!!', w * 0.86, h * 0.1, 60, { p: (lt - 0.1) / 0.2, rot: 0.15, fill: PAPER, shadow: RED });
    sfx(g, 'ドキッ', w * 0.12, h * 0.36, 30, { p: (lt - 0.2) / 0.2, jp: true, rot: -0.15 });
    bubble(g, w * 0.56, h * 0.53, 'KITTENS?!', { p: (lt - 0.4) / 0.3, spiky: true, tail: [w * 0.4, h * 0.62], size: 22 });
    bubble(g, w * 0.32, h * 0.13, 'Out here...\nin the cold?', { p: (lt - 2.0) / 0.3, tail: [w * 0.56, h * 0.24], size: 17 });
  }
  // ---- page 3
  function d3a(g, lt, w, h, t) {
    g.fillStyle = INK; g.fillRect(0, 0, w, h);
    g.save(); g.globalCompositeOperation = 'lighter';
    const bgd = g.createLinearGradient(0, 0, w, 0); bgd.addColorStop(0, 'rgba(255,244,205,.55)'); bgd.addColorStop(1, 'rgba(255,244,205,.08)');
    g.fillStyle = bgd; pth(g, [0, h * 0.55, w, h * 0.05, w, h, 0, h * 0.85]); g.fill(); g.restore();
    const ry = h * 0.52; g.fillStyle = PAPER2; g.fillRect(0, ry, w, h * 0.09); g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(-4, ry, w + 8, h * 0.09);
    g.fillStyle = tone(5, 1.2); g.fillRect(0, ry + h * 0.05, w, h * 0.04);
    g.fillStyle = '#2a2830'; g.fillRect(0, h * 0.8, w, h * 0.2);
    carFront(g, w * 0.02, h * 1.02, h * 0.7 / 250, { lights: true, rot: 0.05 });
    const s = h / 400, gx = w * 0.62, gy = h * 0.3 + Math.sin(lt * 2) * 1.5;
    girlTorso(g, gx, gy + 62 * s, s * 1.05);
    const mew = Math.max(0, Math.sin(clamp((lt - 1.4) / 0.6, 0, 1) * Math.PI));
    kitten(g, gx - 64 * s, gy + 200 * s, s * 0.95, { kind: 'grey', t, ph: 1, shiver: lt < 2 });
    kitten(g, gx + 66 * s, gy + 198 * s, s * 0.95, { kind: 'black', t, ph: 2 });
    kitten(g, gx + 24 * s, gy + 190 * s, s * 0.9, { kind: 'white', t, ph: 3 });
    kitten(g, gx - 14 * s, gy + 216 * s, s * 1.1, { kind: 'orange', t, ph: 4, mew });
    g.lineCap = 'round'; g.lineJoin = 'round';
    const arm = (pts) => { g.beginPath(); g.moveTo(pts[0], pts[1]); g.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]); g.strokeStyle = GREY; g.lineWidth = 50 * s; g.stroke(); g.strokeStyle = INK; g.lineWidth = 45 * s; g.stroke(); };
    arm([gx - 90 * s, gy + 100 * s, gx - 130 * s, gy + 268 * s, gx + 76 * s, gy + 250 * s]);
    arm([gx + 92 * s, gy + 100 * s, gx + 120 * s, gy + 280 * s, gx - 66 * s, gy + 262 * s]);
    for (const [hx, hy] of [[gx + 88 * s, gy + 244 * s], [gx - 78 * s, gy + 258 * s]]) {
      for (let i = 0; i < 5; i++) { circle(g, hx - 18 * s + i * 8 * s, hy + 18 * s, 4.5 * s); fs(g, PAPER, INK, 1); }
      ell(g, hx, hy, 18 * s, 13 * s); fs(g, PAPER, INK, 2.5);
    }
    girlHead(g, gx, gy, s, { t, expr: 'tender', rot: 0.16, wind: 0.12, phase: 0.2 });
    rain(g, w, h, t, { n: 90, speed: 800 });
    bubble(g, w * 0.26, h * 0.18, "Shh... I've got you.", { p: (lt - 0.7) / 0.35, tail: [gx - 40 * s, gy - 20 * s], size: 19 });
    sfx(g, 'mew!', gx - 130 * s, gy + 290 * s, 28, { p: (lt - 1.4) / 0.3, rot: -0.15, fill: PAPER });
    sfx(g, 'ぎゅっ', w * 0.9, h * 0.42, 32, { p: (lt - 1.0) / 0.3, jp: true, vertical: true, fill: PAPER });
    if (lt > 1.8) floatHearts(g, gx + 20 * s, gy + 150 * s, lt, 4, 90, 1.1);
  }
  function d3b(g, lt, w, h, t) {
    g.fillStyle = INK; g.fillRect(0, 0, w, h);
    g.save(); g.translate(w / 2, h / 2); g.rotate(-0.13); g.translate(-w / 2, -h / 2);
    for (let i = 0; i < 70; i++) {
      const px = ((R(i * 3.1) * w * 1.6 + lt * 30) % (w * 1.6)) - w * 0.3, py = h * 0.62 + R(i * 2.2) * h * 0.5;
      glow(g, px, py, 4 + R(i) * 9, i % 4 ? '255,176,46' : '60,242,212', 0.7);
    }
    hLines(g, w * 1.2, h, -lt, { n: 36, col: PAPER, speed: 2600, alpha: 0.45, lw: 2 });
    const ry = h * 0.66; g.fillStyle = '#34313b'; g.fillRect(-100, ry, w + 200, 10);
    for (let i = 0; i < 12; i++) { const span = w + 200, px = ((i * 120 + lt * 2000) % span + span) % span - 100; g.fillStyle = 'rgba(245,240,228,.5)'; g.fillRect(px, ry - 2, 8, 34); }
    g.fillStyle = '#17161c'; g.fillRect(-100, h * 0.78, w + 200, h);
    const s = w * 0.55 / 460, brake = (lt % 1.6) < 0.35;
    if (true) {
      g.save(); g.globalCompositeOperation = 'lighter';
      for (const yy of [-94]) { const tg = g.createLinearGradient(w * 0.5 + 230 * s, 0, w * 1.1, 0); tg.addColorStop(0, 'rgba(232,23,47,.8)'); tg.addColorStop(1, 'rgba(232,23,47,0)'); g.fillStyle = tg; g.fillRect(w * 0.5 + 215 * s, h * 0.92 + yy * s - 3, w, 6); }
      g.restore();
    }
    carSide(g, w * 0.5, h * 0.92 + Math.sin(lt * 20) * 1.2, s, { flip: true, spin: -lt * 44, lights: true, brake, blur: true });
    hLines(g, w * 1.2, h, -lt - 2, { n: 8, col: PAPER, speed: 3400, alpha: 0.9, lw: 3 });
    g.restore();
    if (lt > 1.3) {
      const ip = eb((lt - 1.3) / 0.4), cx = w * 0.16, cy = h * 0.3, r = 72 * ip;
      g.save(); circle(g, cx, cy, r); g.fillStyle = INK; g.fill(); g.clip();
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; circle(g, cx + Math.cos(a) * 60, cy + 58 + Math.sin(a) * 10, 9); fs(g, PAPER, INK, 1); }
      kitten(g, cx, cy + 58, 1.5, { kind: 'orange', t, ph: 9, mew: Math.max(0, Math.sin((lt - 1.5) * 4)) * 0.8 });
      g.restore();
      circle(g, cx, cy, r); g.strokeStyle = PAPER; g.lineWidth = 6; g.stroke(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
    }
    bubble(g, w * 0.62, h * 0.16, 'Hang on, little ones!', { p: (lt - 0.5) / 0.35, tail: [w * 0.5, h * 0.62], size: 19 });
    sfx(g, 'VRRRAAAM!!', w * 0.64, h * 0.42, 48, { p: (lt - 0.2) / 0.3, rot: -0.13, grow: 0.4, shake: 4, t: lt, shadow: RED });
    sfx(g, 'ゴォォッ', w * 0.9, h * 0.66, 30, { p: (lt - 0.6) / 0.3, jp: true, rot: 0.1 });
  }
  function d3c(g, lt, w, h, t) {
    g.fillStyle = INK; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(245,240,228,.6)'; g.fillRect(R(i * 2.2) * w, R(i * 4.4) * h * 0.25, 2, 2); }
    ridge(g, w, h, h * 0.28, h * 0.08, 6.6, 0, 10); g.fillStyle = '#1e1c24'; g.fill();
    const gl = h * 0.74, bx0 = w * 0.3, bx1 = w * 0.96, by0 = h * 0.26;
    const flick = R(Math.floor(lt * 12)) < 0.08 ? 0.25 : 1;
    glow(g, (bx0 + bx1) / 2, by0 - 20, w * 0.35, '60,242,212', 0.35 * flick);
    pth(g, [bx0, gl, bx0, by0, bx1, by0, bx1, gl]); fs(g, PAPER2, INK, 3); g.fillStyle = tone(5, 1.3); g.fill();
    for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) {
      if (r === 1 && (c === 2)) continue;
      const wx = lerp(bx0, bx1, 0.06 + c * 0.19), wy = by0 + 18 + r * (gl - by0) * 0.42;
      g.fillStyle = R(c + r * 7) > 0.35 ? WARM : '#3a3741'; g.fillRect(wx, wy, (bx1 - bx0) * 0.12, (gl - by0) * 0.24); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(wx, wy, (bx1 - bx0) * 0.12, (gl - by0) * 0.24);
    }
    const dx0 = lerp(bx0, bx1, 0.42), dw = (bx1 - bx0) * 0.18, dy0 = by0 + (gl - by0) * 0.46;
    g.fillStyle = '#fff1c8'; g.fillRect(dx0, dy0, dw, gl - dy0); g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(dx0, dy0, dw, gl - dy0); line(g, dx0 + dw / 2, dy0, dx0 + dw / 2, gl, INK, 2);
    glow(g, dx0 + dw / 2, gl - 20, 150, '255,207,125', 0.7);
    g.save(); g.translate((bx0 + bx1) / 2, by0 - 30);
    g.shadowColor = TEAL; g.shadowBlur = 22 * flick; g.globalAlpha = flick;
    g.strokeStyle = TEAL; g.lineWidth = 5; g.strokeRect(-150, -26, 300, 52);
    g.fillStyle = TEAL; g.font = `900 34px ${SFXF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('24H VET', 22, 2);
    g.fillRect(-132, -6, 36, 12); g.fillRect(-120, -18, 12, 36);
    g.restore();
    g.save(); g.globalAlpha = 0.35 * flick; g.fillStyle = TEAL;
    for (let i = 0; i < 18; i++) { const px = (bx0 + bx1) / 2 - 140 + i * 16, len = 30 + R(i) * 50 + Math.sin(t * 3 + i) * 6; g.fillRect(px, gl + 8 + R(i * 3) * 10, 8, len); }
    g.globalAlpha = 0.4; g.fillStyle = WARM; for (let i = 0; i < 6; i++) g.fillRect(dx0 + i * dw / 6, gl + 6, dw / 10, 40 + R(i) * 40);
    g.restore();
    line(g, 0, gl, w, gl, PAPER, 2);
    const hz = Math.floor(lt * 2.4) % 2 === 0;
    carSide(g, w * 0.17, h * 0.9, w * 0.3 / 460, { lights: true, hazard: hz });
    for (const [fx, fy] of [[dx0 + dw * 0.3, gl], [dx0 - 26, gl]]) {
      const run = Math.sin(lt * 14) * 3;
      g.fillStyle = INK; circle(g, fx, fy - 46 + run * 0.3, 8); g.fill(); pth(g, [fx - 9, fy - 38, fx + 9, fy - 38, fx + 7 + run, fy, fx - 7 - run, fy]); g.fill();
    }
    caption(g, w * 0.04, h * 0.06, 'At the foot of the mountain,\none light was still on.', { p: (lt - 0.3) / 0.4, size: 17 });
    sfx(g, 'ジジ…', bx1 - 20, by0 - 70, 24, { p: (lt - 0.8) / 0.3, jp: true, rot: 0.1, fill: TEAL });
  }
  function d3d(g, lt, w, h, t) {
    g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
    g.drawImage(halftone(w, h, 9, (u, v) => clamp(Math.hypot(u - 0.38, v * 0.8) * 1.1 - 0.35, 0, 1), 'care3d'), 0, 0, w, h);
    const gw = g.createRadialGradient(w * 0.38, 0, 10, w * 0.38, h * 0.4, h);
    gw.addColorStop(0, 'rgba(255,190,90,.6)'); gw.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = gw; g.fillRect(0, 0, w, h);
    g.save(); g.translate(w * 0.38, 0);
    pth(g, [-60, -10, 60, -10, 80, 50, -80, 50]); fs(g, INK, GREY, 2); ell(g, 0, 52, 40, 14); fs(g, '#fff3c4', INK, 2);
    g.fillStyle = 'rgba(255,200,110,.28)'; pth(g, [-70, 55, 70, 55, 240, h, -240, h]); g.fill();
    g.restore();
    const nx = w * 0.38, ny = h * 0.8;
    ell(g, nx, ny, w * 0.3, h * 0.17); fs(g, PAPER, INK, 3);
    g.strokeStyle = INK; g.lineWidth = 1.8;
    for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(nx, ny + 6, w * (0.27 - i * 0.012), h * (0.14 - i * 0.008), 0, 0.2 + i * 0.4, 0.9 + i * 0.4); g.stroke(); }
    const s = h / 300;
    kitten(g, nx - 95, ny + 8, s * 0.85, { kind: 'grey', t, ph: 1, sleep: true });
    kitten(g, nx + 95, ny + 8, s * 0.85, { kind: 'black', t, ph: 2, sleep: true });
    kitten(g, nx + 45, ny - 4, s * 0.8, { kind: 'white', t, ph: 3, sleep: true });
    kitten(g, nx - 20, ny + 18, s * 1.0, { kind: 'orange', t, ph: 4, sleep: true });
    ell(g, nx, ny + 52, w * 0.32, h * 0.08); fs(g, PAPER, INK, 3);
    g.save(); g.translate(nx - 30 + Math.sin(lt * 2.2) * 14, ny - 70 * s);
    g.fillStyle = '#c9d6e3'; pth(g, [-260, -40, -40, -24, -30, 10, -260, 30]); fs(g, PAPER2, INK, 3);
    ell(g, -10, -4, 34, 22, 0.2); fs(g, '#bfe3dc', INK, 3);
    for (let i = 0; i < 4; i++) { ell(g, 14 + i * 2, -18 + i * 10, 14, 6, 0.3); fs(g, '#bfe3dc', INK, 2); }
    g.restore();
    girlTorso(g, w * 0.8, h * 0.44 + 62 * 1.3, 1.3);
    guyHead(g, w * 0.95, h * 0.3, 1.1, { t, expr: 'happy', rot: 0.1 });
    girlHead(g, w * 0.8, h * 0.44, 1.3, { t, expr: 'tender', rot: -0.1, tear: true, phase: 0.4 });
    bubble(g, w * 0.66, h * 0.12, "They're going\nto be okay.", { p: (lt - 0.8) / 0.35, tail: [w * 0.76, h * 0.3], size: 19 });
    sfx(g, 'ゴロゴロ', nx - 120, ny - 120, 30, { p: (lt - 1.1) / 0.3, jp: true, rot: -0.12, wave: 3, t: lt });
    sfx(g, 'purrr...', nx + 40, ny - 150, 24, { p: (lt - 1.5) / 0.3, rot: 0.08, wave: 2, t: lt });
    if (lt > 1.2) floatHearts(g, nx - 20, ny - 60, lt, 5, 120, 1.2);
  }
  // ---- time skip
  function dSkip(g, lt, w, h, t) {
    g.fillStyle = INK; g.fillRect(0, 0, w, h);
    radialLines(g, w / 2, h / 2, w, h, { n: 110, col: 'rgba(245,240,228,.09)', inner: 80, t: lt, rate: 8 });
    g.save(); g.translate(w / 2, h / 2);
    circle(g, 0, 0, 250); g.strokeStyle = 'rgba(245,240,228,.3)'; g.lineWidth = 4; g.stroke();
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; line(g, Math.cos(a) * 225, Math.sin(a) * 225, Math.cos(a) * 245, Math.sin(a) * 245, 'rgba(245,240,228,.4)', 4); }
    g.save(); g.rotate(lt * 2.4); line(g, 0, 0, 0, -140, 'rgba(245,240,228,.35)', 10); g.restore();
    g.save(); g.rotate(lt * 22); line(g, 0, 0, 0, -215, 'rgba(232,23,47,.6)', 5); g.restore();
    g.restore();
    for (let i = 0; i < 20; i++) {
      const a = lt - i * 0.11; if (a < 0) continue;
      const k = a / 2.4, ang = R(i) * TAU, d = k * 1100;
      const px = w / 2 + Math.cos(ang) * d, py = h / 2 + Math.sin(ang) * d * 0.7;
      g.save(); g.translate(px, py); g.rotate(a * (R(i * 3) - 0.5) * 7); g.scale(0.6 + k, 0.6 + k);
      g.fillStyle = PAPER; g.fillRect(-36, -44, 72, 88); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(-36, -44, 72, 88);
      g.fillStyle = INK; g.fillRect(-36, -44, 72, 18);
      g.font = `900 34px ${SFXF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(1 + Math.floor(R(i * 7) * 30)), 0, 10);
      g.restore();
    }
    const txt = 'YEARS LATER...';
    sfx(g, txt, w / 2, h * 0.5, 96, { p: (lt - 0.25) / 0.35, rot: -0.04, shadow: ORANGE, track: 0.95 });
    sfx(g, '数年後', w * 0.88, h * 0.48, 56, { p: (lt - 0.9) / 0.3, jp: true, vertical: true, fill: ORANGE, rot: 0.04 });
  }
  // ---- page 4
  function d4a(g, lt, w, h, t) {
    const thud = lt > 0.3 && (lt % 0.6) < 0.14;
    g.save(); if (thud) g.translate((R(Math.floor(lt * 40)) - 0.5) * 10, (R(Math.floor(lt * 40) + 3) - 0.5) * 8);
    g.fillStyle = PAPER; g.fillRect(-20, -20, w + 40, h + 40);
    g.fillStyle = tone(8, 1.1); g.fillRect(-20, -20, w + 40, h * 0.75);
    g.fillStyle = '#fffaf0'; g.fillRect(w * 0.06, h * 0.08, w * 0.3, h * 0.36); g.strokeStyle = INK; g.lineWidth = 4; g.strokeRect(w * 0.06, h * 0.08, w * 0.3, h * 0.36);
    line(g, w * 0.21, h * 0.08, w * 0.21, h * 0.44, INK, 3); line(g, w * 0.06, h * 0.26, w * 0.36, h * 0.26, INK, 3);
    glow(g, w * 0.21, h * 0.2, w * 0.25, '255,207,125', 0.5, 'multiply');
    pth(g, [-20, h * 0.75, w + 20, h * 0.75, w + 20, h + 20, -20, h + 20]); fs(g, PAPER2, INK, 3);
    for (let i = 0; i < 3; i++) {
      const cx = w * (0.08 + i * 0.09), jump = thud ? -8 - R(i + Math.floor(lt * 10)) * 10 : 0;
      pth(g, [cx - 14, h * 0.75 + jump, cx + 14, h * 0.75 + jump, cx + 11, h * 0.75 - 30 + jump, cx - 11, h * 0.75 - 30 + jump]); fs(g, PAPER, INK, 2.5);
    }
    const s = h / 330;
    guyTorso(g, w * 0.62, h * 0.4 + 62 * s, s, { style: 'tee' });
    guyHead(g, w * 0.62, h * 0.4, s, { t, expr: 'sweat', rot: 0.04 });
    g.save(); g.translate(w * 0.62, h * 0.92);
    ell(g, 0, -40, 110, 30); fs(g, PAPER, INK, 3);
    for (let i = 0; i < 3; i++) { ell(g, -40 + i * 40, -52, 34, 18, 0.2); fs(g, '#d67b6d', INK, 2.5); }
    g.beginPath(); g.moveTo(-110, -40); g.quadraticCurveTo(0, 60, 110, -40); fs(g, PAPER, INK, 3);
    g.fillStyle = INK; g.font = `900 18px ${SFXF}`; g.textAlign = 'center'; g.fillText('TORA', 0, -2);
    for (const sd of [-1, 1]) { ell(g, sd * 104, -30, 18, 14); fs(g, PAPER, INK, 2.5); }
    g.restore();
    g.restore();
    bubble(g, w * 0.3, h * 0.58, "Breakfast's\nready...!", { p: (lt - 0.3) / 0.35, tail: [w * 0.5, h * 0.42], size: 18 });
    if (thud) {
      sfx(g, 'ドスン', w * 0.86, h * 0.18, 40, { pop: false, jp: true, rot: 0.12, shadow: ORANGE });
      sfx(g, 'THUD', w * 0.86, h * 0.36, 28, { pop: false, rot: -0.08 });
    }
  }
  function d4b(g, lt, w, h, t) {
    g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
    const roar = lt < 2.4, cy = h * 0.52;
    radialLines(g, w * 0.5, cy + 60, w, h, { n: roar ? 150 : 70, col: roar ? INK : 'rgba(13,12,16,.3)', inner: h * 0.45, t: lt, rate: roar ? 16 : 3, width: 0.012 });
    if (!roar) { const gw = g.createRadialGradient(w * 0.5, cy, 10, w * 0.5, cy, w * 0.6); gw.addColorStop(0, 'rgba(255,190,90,.45)'); gw.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = gw; g.fillRect(0, 0, w, h); }
    const open = roar ? eo(lt / 0.35) * (0.95 + Math.sin(lt * 30) * 0.05) : lerp(0.6, 0, sm((lt - 2.4) / 1.0));
    const shake = roar ? (R(Math.floor(lt * 40)) - 0.5) * 14 * (1 - lt / 2.4) : 0;
    const s = h / 430;
    tigerHead(g, w * 0.5 + shake, cy + shake * 0.5, s, { open, mood: roar ? 'fierce' : 'happy', t, rot: roar ? -0.04 : Math.sin(lt * 1.2) * 0.04 });
    g.save(); g.translate(w * 0.5 + shake, cy + shake * 0.5); g.scale(s, s);
    const catJump = roar && lt < 1.2 ? -Math.abs(Math.sin(lt * 6)) * 10 : 0;
    kitten(g, -6, -150 + catJump, 1.35, { kind: 'grey', t, ph: 5, sleep: !roar, look: 0 });
    g.restore();
    if (!roar && lt > 3) floatHearts(g, w * 0.5, h * 0.4, lt, 6, 200, 1.6);
  }
  function o4b(g, lt, p) {
    if (lt < 2.6) {
      sfx(g, 'ROAAAARR!!', p.x + p.w * 0.47, p.y + p.h * 0.12, 96, { p: lt / 0.25, rot: -0.07, grow: 0.3, shake: 9, t: lt, shadow: ORANGE, jitter: 0.25 });
      sfx(g, 'ガオォォッ', p.x + p.w * 0.94, p.y + p.h * 0.55, 54, { p: (lt - 0.2) / 0.25, jp: true, vertical: true, shake: 5, t: lt });
    } else {
      sfx(g, '...*yawn*', p.x + p.w * 0.25, p.y + p.h * 0.14, 36, { p: (lt - 2.6) / 0.3, rot: -0.05, fill: PAPER });
      sfx(g, 'ふぁ〜', p.x + p.w * 0.82, p.y + p.h * 0.16, 40, { p: (lt - 2.9) / 0.3, jp: true, rot: 0.1, fill: ORANGE });
    }
  }
  function d4c(g, lt, w, h, t) {
    g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
    g.fillStyle = tone(7, 1.2); g.fillRect(0, 0, w, h * 0.78);
    g.save(); g.translate(w * 0.1, h * 0.07); g.fillStyle = PAPER; g.fillRect(0, 0, 150, 92); g.strokeStyle = INK; g.lineWidth = 5; g.strokeRect(0, 0, 150, 92);
    g.fillStyle = WARM; g.fillRect(6, 6, 138, 80); carSide(g, 75, 76, 0.26, {}); g.restore();
    pth(g, [0, h * 0.8, w, h * 0.8, w, h, 0, h]); fs(g, PAPER2, INK, 3);
    g.beginPath(); g.moveTo(w * 0.03, h * 0.78); g.lineTo(w * 0.03, h * 0.42); g.quadraticCurveTo(w * 0.5, h * 0.34, w * 0.97, h * 0.42); g.lineTo(w * 0.97, h * 0.78); g.closePath(); fs(g, '#5d5866', INK, 3);
    g.fillStyle = tone(5, 1.3); g.fill();
    pth(g, [w * 0.02, h * 0.86, w * 0.98, h * 0.86, w * 0.98, h * 0.7, w * 0.02, h * 0.7]); fs(g, '#706a79', INK, 3);
    for (const ax of [0.06, 0.94]) { ell(g, w * ax, h * 0.68, w * 0.06, h * 0.12); fs(g, '#5d5866', INK, 3); }
    tigerLying(g, w * 0.58, h * 0.74, 0.6, { t, mood: 'sleep' });
    kitten(g, w * 0.66, h * 0.74 - 106, 1.05, { kind: 'black', t, ph: 3, sleep: true });
    const gs = 0.62, gx = w * 0.56, gy = h * 0.95;
    g.save(); g.translate(gx, gy); g.scale(gs, gs);
    pth(g, [-20, -40, 120, -50, 210, -10, 200, 10, 110, -10, -20, 10]); fs(g, PAPER, INK, 3); g.fillStyle = tone(4, 1.5); g.fill();
    ell(g, 205, 0, 24, 14); fs(g, INK, INK, 2);
    girlTorso(g, 0, -190, 0.85);
    pth(g, [-80, -40, 80, -40, 105, 10, -105, 10]); fs(g, INK, GREY, 2);
    for (let i = 0; i < 12; i++) { circle(g, -100 + i * 18, 12, 7); fs(g, PAPER, INK, 1.2); }
    pth(g, [-60, -120, 0, -105, 60, -120, 60, -60, 0, -48, -60, -60]); fs(g, PAPER, INK, 3); line(g, 0, -105, 0, -48, INK, 2);
    for (let i = 0; i < 4; i++) { line(g, -50, -100 + i * 11, -10, -92 + i * 11, GREY, 1.5); line(g, 10, -92 + i * 11, 50, -100 + i * 11, GREY, 1.5); }
    for (const sd of [-1, 1]) { ell(g, sd * 64, -82, 14, 11); fs(g, PAPER, INK, 2.5); }
    girlHead(g, 0, -190 - 62 * 0.85, 0.85, { t, expr: 'soft', rot: -0.12, phase: 0.9 });
    g.restore();
    sfx(g, 'ゴロゴロ…', w * 0.8, h * 0.14, 30, { p: (lt - 0.4) / 0.3, jp: true, rot: 0.1, wave: 3, t: lt });
    g.strokeStyle = INK; g.lineWidth = 2;
    for (let i = 0; i < 3; i++) { const r = 20 + ((lt * 30 + i * 12) % 36); g.beginPath(); g.arc(w * 0.33, h * 0.5, r, -2.4, -1.4); g.stroke(); }
    bubble(g, w * 0.36, h * 0.3, 'Best. Pillow.\nEver.', { p: (lt - 0.9) / 0.35, tail: [w * 0.52, h * 0.58], size: 18 });
  }
  function d4d(g, lt, w, h, t) {
    g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
    g.drawImage(halftone(w, h * 0.7, 10, (u, v) => clamp(0.6 - v, 0, 1), 'sky4d'), 0, 0, w, h * 0.7);
    pth(g, [w * 0.82, h * 0.82, w * 0.82, h * 0.18, w * 1.05, h * 0.18, w * 1.05, h * 0.82]); fs(g, PAPER2, INK, 3);
    for (let i = 0; i < 8; i++) line(g, w * 0.82, h * (0.24 + i * 0.075), w, h * (0.24 + i * 0.075), GREY, 1.5);
    pth(g, [0, h * 0.82, w, h * 0.82, w, h, 0, h]); fs(g, '#cfc7b5', INK, 3); g.fillStyle = tone(6, 1.2); g.fill();
    const s = h * 0.75 / 160, cx = w * 0.42, cy = h * 0.93;
    const creak = Math.sin(lt * 3) * 0.012;
    g.save(); g.translate(cx, cy); g.scale(s, s);
    g.save(); g.rotate(0.03 + creak);
    g.lineCap = 'round'; g.beginPath(); g.moveTo(-226, -60); g.quadraticCurveTo(-290, -30, -280 + Math.sin(lt * 2.5) * 16, 10);
    g.strokeStyle = INK; g.lineWidth = 22; g.stroke(); g.strokeStyle = ORANGE; g.lineWidth = 15; g.stroke();
    circle(g, -280 + Math.sin(lt * 2.5) * 16, 10, 10); fs(g, INK, null, 0);
    g.restore();
    g.restore();
    carSide(g, cx, cy, s, { tilt: 0.03 + creak });
    g.save(); g.translate(cx, cy); g.scale(s, s); g.rotate(0.03 + creak);
    tigerHead(g, -104, -158, 0.3, { mood: 'happy', t, tongue: true, rot: -0.2 + Math.sin(lt * 1.5) * 0.05 });
    for (const px of [-138, -82]) { ell(g, px, -104, 18, 11); fs(g, ORANGE, INK, 2.5); line(g, px - 6, -98, px - 6, -110, INK, 1.5); line(g, px + 3, -98, px + 3, -110, INK, 1.5); }
    g.restore();
    const gs = h / 360, gx = w * 0.82, gy = h * 0.36;
    guyTorso(g, gx, gy + 62 * gs, gs, { style: 'tee' });
    guyHead(g, gx, gy, gs, { t, expr: 'sweat', rot: 0.08 });
    g.save(); g.translate(gx - 8 * gs, gy - 4 * gs); g.rotate(-0.3);
    ell(g, 0, 0, 30 * gs, 18 * gs); fs(g, PAPER, INK, 2.5);
    for (let i = 0; i < 3; i++) line(g, -16 * gs + i * 12 * gs, -10 * gs, -16 * gs + i * 12 * gs, 8 * gs, INK, 1.5);
    pth(g, [-14 * gs, 14 * gs, 20 * gs, 14 * gs, 30 * gs, 120 * gs, -10 * gs, 120 * gs]); fs(g, PAPER, INK, 2.5);
    g.restore();
    bubble(g, w * 0.6, h * 0.2, 'Not in the MPS\nagain, Tora...', { p: (lt - 0.5) / 0.35, tail: [gx - 40 * gs, gy], size: 18 });
    sfx(g, 'ギシッ', w * 0.2, h * 0.55, 30, { p: (lt - 0.3) / 0.25, jp: true, rot: -0.15 });
    bubble(g, w * 0.92, h * 0.88, 'Ahaha!', { p: (lt - 1.6) / 0.3, tail: [w * 1.02, h * 0.95], size: 15 });
  }
  // ---- page 5: final splash
  function couple(g, x, y, s, t) {
    g.save(); g.translate(x, y); g.scale(s, s);
    pth(g, [-140, -40, -20, -40, 70, -24, 84, 14, 40, 18, 30, 0, -140, 10]); fs(g, '#3a3741', INK, 3);
    ell(g, 74, 10, 26, 12); fs(g, INK, INK, 2);
    guyTorso(g, -78, -190, 0.8, {});
    pth(g, [30, -30, 130, -40, 200, 0, 196, 16, 120, 0, 30, 10]); fs(g, PAPER, INK, 3); g.fillStyle = tone(4, 1.5); g.fill();
    ell(g, 196, 6, 24, 14); fs(g, INK, INK, 2);
    girlTorso(g, 62, -178, 0.76);
    pth(g, [-10, -60, 130, -60, 150, -10, -24, -10]); fs(g, INK, GREY, 2);
    for (let i = 0; i < 10; i++) { circle(g, -18 + i * 18, -8, 6); fs(g, PAPER, INK, 1.1); }
    ell(g, 118, -150, 15, 11); fs(g, PAPER, INK, 2.5);
    kitten(g, 70, -50, 0.95, { kind: 'grey', t, ph: 7, sleep: true });
    guyHead(g, -78, -190 - 62 * 0.8, 0.8, { t, expr: 'happy', rot: 0.08 });
    girlHead(g, 50, -178 - 62 * 0.76, 0.76, { t, expr: 'happy', rot: -0.24, phase: 0.6, wind: 0.15 });
    g.restore();
  }
  function d5(g, lt, w, h, t) {
    g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
    const sk = g.createLinearGradient(0, 0, 0, h * 0.7);
    sk.addColorStop(0, 'rgba(120,52,80,.55)'); sk.addColorStop(0.5, 'rgba(240,120,70,.45)'); sk.addColorStop(1, 'rgba(255,207,125,.55)');
    g.fillStyle = sk; g.fillRect(0, 0, w, h * 0.72);
    g.drawImage(halftone(w, h * 0.5, 11, (u, v) => clamp(0.75 - v * 1.4, 0, 1), 'sky5', '#6b2a3c'), 0, 0, w, h * 0.5);
    const sx = w * 0.36, sy = h * 0.6;
    glow(g, sx, sy, 420, '255,207,125', 0.6);
    g.save(); g.translate(sx, sy); g.rotate(lt * 0.05);
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; g.fillStyle = 'rgba(255,240,200,.25)'; pth(g, [Math.cos(a - 0.03) * 140, Math.sin(a - 0.03) * 140, Math.cos(a) * 900, Math.sin(a) * 900, Math.cos(a + 0.03) * 140, Math.sin(a + 0.03) * 140]); g.fill(); }
    g.restore();
    circle(g, sx, sy, 120); fs(g, '#ffe2a6', INK, 3);
    ridge(g, w, h, h * 0.62, h * 0.18, 1.1, lt * 4); fs(g, '#9c6b72', INK, 3); g.fillStyle = tone(6, 1.4, 'rgba(13,12,16,.5)'); g.fill();
    ridge(g, w, h, h * 0.7, h * 0.08, 3.3, lt * 7); fs(g, '#6d5462', INK, 3);
    g.strokeStyle = 'rgba(245,240,228,.7)'; g.lineWidth = 2; g.beginPath();
    for (let i = 0; i <= 40; i++) { const u = i / 40, px = w * (0.05 + u * 0.3), py = h * (0.6 - u * 0.12) + Math.sin(u * 22) * 10; i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.stroke();
    const blink = (lt % 3) / 3; glow(g, w * (0.05 + blink * 0.3), h * (0.6 - blink * 0.12) + Math.sin(blink * 22) * 10, 12, '255,246,210', 1);
    g.beginPath(); g.moveTo(-10, h * 0.76); g.quadraticCurveTo(w * 0.5, h * 0.68, w + 10, h * 0.74); g.lineTo(w + 10, h + 10); g.lineTo(-10, h + 10); g.closePath();
    fs(g, '#c9b98d', INK, 3); g.fillStyle = tone(6, 1.3, 'rgba(60,70,40,.55)'); g.fill();
    for (let i = 0; i < 60; i++) { const gx2 = R(i * 2.7) * w, gy2 = h * (0.8 + R(i * 1.9) * 0.18), sw = Math.sin(t * 2 + i) * 3; line(g, gx2, gy2, gx2 + sw, gy2 - 10 - R(i) * 8, INK, 1.4); }
    const hx0 = w * 0.68, hx1 = w * 0.97, hb = h * 0.8, ht = h * 0.42;
    pth(g, [hx0, hb, hx0, ht, hx1, ht, hx1, hb]); fs(g, PAPER2, INK, 3);
    for (let i = 0; i < 9; i++) line(g, hx0, ht + (hb - ht) * (i + 1) / 10, hx1, ht + (hb - ht) * (i + 1) / 10, 'rgba(13,12,16,.35)', 1.5);
    pth(g, [hx0 - 30, ht + 4, (hx0 + hx1) / 2, h * 0.2, hx1 + 30, ht + 4]); fs(g, INK, INK, 3);
    g.fillStyle = 'rgba(245,240,228,.3)'; for (let i = 0; i < 6; i++) line(g, hx0 + i * 40, ht, (hx0 + hx1) / 2, h * 0.21, 'rgba(245,240,228,.18)', 2);
    for (const [wx, wy] of [[0.72, 0.5], [0.88, 0.5], [0.72, 0.64]]) {
      g.fillStyle = WARM; g.fillRect(w * wx, h * wy, w * 0.06, h * 0.09); g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(w * wx, h * wy, w * 0.06, h * 0.09);
      line(g, w * (wx + 0.03), h * wy, w * (wx + 0.03), h * (wy + 0.09), INK, 2);
      glow(g, w * (wx + 0.03), h * (wy + 0.045), 80, '255,207,125', 0.5 + 0.1 * Math.sin(t * 3 + wx * 10));
    }
    g.fillStyle = '#7a4a32'; g.fillRect(w * 0.86, h * 0.62, w * 0.045, h * 0.18); g.strokeRect(w * 0.86, h * 0.62, w * 0.045, h * 0.18);
    pth(g, [hx0 - 10, hb, hx1 + 10, hb, hx1 + 10, hb + 12, hx0 - 10, hb + 12]); fs(g, '#7a4a32', INK, 3);
    carSide(g, w * 0.16, h * 0.9, w * 0.24 / 460, {});
    const gl = (lt % 4) / 4; if (gl < 0.2) { g.save(); g.translate(w * (0.1 + gl * 0.6), h * 0.83); g.fillStyle = PAPER; g.strokeStyle = INK; g.lineWidth = 1.5; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, r = i % 2 ? 4 : 16; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); g.stroke(); g.restore(); }
    tigerLying(g, w * 0.53, h * 0.92, 0.72, { t, mood: lt % 7 < 5.5 ? 'happy' : 'sleep' });
    kitten(g, w * 0.6, h * 0.92 - 128, 1.15, { kind: 'black', t, ph: 2, sleep: true });
    kitten(g, w * 0.32, h * 0.93, 1.2, { kind: 'white', t, ph: 3 });
    couple(g, w * 0.55, h * 0.95, 0.88, t);
    floatHearts(g, w * 0.42, h * 0.6, lt, 6, 180, 1.4);
    petals(g, w, h, t, { n: 40 });
    for (let i = 0; i < 16; i++) glow(g, R(i * 3.3) * w + Math.sin(t + i) * 20, h * (0.55 + R(i * 2.2) * 0.3) + Math.cos(t * 1.3 + i) * 14, 10, '255,230,140', 0.6 + 0.4 * Math.sin(t * 4 + i));
    caption(g, w * 0.04, h * 0.06, 'Some drives change everything.', { p: (lt - 1.6) / 0.5, size: 24 });
    if (lt > 5.5) {
      const ep = (lt - 5.5) / 0.5;
      sfx(g, 'THE END', w * 0.25, h * 0.27, 80, { p: ep, rot: -0.05, shadow: RED });
      g.save(); g.translate(w * 0.43, h * 0.2); g.rotate(0.1); const es = eb((lt - 6) / 0.4); g.scale(es, es);
      if (es > 0) { g.fillStyle = RED; g.fillRect(-44, -30, 88, 60); g.strokeStyle = PAPER; g.lineWidth = 3; g.strokeRect(-38, -24, 76, 48); g.fillStyle = PAPER; g.font = `900 30px ${JPF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('おわり', 0, 2); }
      g.restore();
    }
  }

  // ======================= PAGES / TIMELINE =======================
  function panel(poly, t0, draw, o) {
    const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
    const x = Math.min(...xs), y = Math.min(...ys), X = Math.max(...xs), Y = Math.max(...ys);
    return Object.assign({ poly, t0, draw, x, y, w: X - x, h: Y - y, cx: (x + X) / 2, cy: (y + Y) / 2 }, o || {});
  }
  const pages = [
    { t0: 0, t1: 12, ch: 'Ch.1 Touge', panels: [
      panel([[30, 30], [1570, 30], [1570, 322], [30, 362]], 0.1, d1a, { zoom: 1.08 }),
      panel([[30, 380], [884, 340], [858, 622], [30, 640]], 2.4, d1b, { over: o1b }),
      panel([[902, 339], [1570, 322], [1570, 604], [876, 621]], 4.8, d1c, { zoom: 1.22 }),
      panel([[30, 658], [566, 641], [598, 870], [30, 870]], 7.4, d1d, { zoom: 1.2 }),
      panel([[584, 640], [1570, 622], [1570, 870], [616, 870]], 9.2, d1e),
    ] },
    { t0: 12, t1: 22, ch: 'Ch.2 The Bend', panels: [
      panel([[30, 30], [1000, 30], [968, 440], [30, 460]], 12.4, d2a),
      panel([[1018, 30], [1570, 30], [1570, 428], [986, 440]], 14.1, d2b, { zoom: 1.25 }),
      panel([[30, 478], [1100, 456], [1060, 870], [30, 870]], 15.6, d2c, { impact: true, over: o2c }),
      panel([[1118, 456], [1570, 446], [1570, 870], [1078, 870]], 18.2, d2d, { zoom: 1.25 }),
    ] },
    { t0: 22, t1: 34, ch: 'Ch.3 Rescue', panels: [
      panel([[30, 30], [810, 30], [770, 478], [30, 500]], 22.4, d3a, { zoom: 1.2 }),
      panel([[828, 30], [1570, 30], [1570, 432], [788, 477]], 25.0, d3b),
      panel([[30, 518], [748, 496], [712, 870], [30, 870]], 28.0, d3c, { zoom: 1.2 }),
      panel([[766, 495], [1570, 450], [1570, 870], [730, 870]], 30.4, d3d, { zoom: 1.2 }),
    ] },
    { t0: 34, t1: 37.2, ch: 'Ch.4 Years Later', cam: t => ({ cx: 800, cy: 450, z: 1 + sm((t - 34) / 3.2) * 0.06 }), panels: [
      panel([[30, 30], [1570, 30], [1570, 870], [30, 870]], 34.15, dSkip),
    ] },
    { t0: 37.2, t1: 47.5, ch: 'Ch.4 Years Later', panels: [
      panel([[30, 30], [640, 30], [604, 372], [30, 392]], 37.5, d4a, { zoom: 1.3 }),
      panel([[658, 30], [1570, 30], [1570, 590], [622, 612]], 39.4, d4b, { impact: true, over: o4b }),
      panel([[30, 410], [602, 390], [574, 870], [30, 870]], 42.3, d4c, { zoom: 1.3 }),
      panel([[620, 630], [1570, 608], [1570, 870], [592, 870]], 44.6, d4d, { zoom: 1.2 }),
    ] },
    { t0: 47.5, t1: 1e9, ch: 'Ch.5 Home', cam: t => { const k = sm((t - 47.7) / 7.5); return { cx: lerp(800, 800, k), cy: lerp(600, 450, k), z: lerp(1.5, 1, k) }; }, panels: [
      panel([[30, 30], [1570, 30], [1570, 870], [30, 870]], 47.7, d5),
    ] },
  ];
  const CHAPTERS = [[0, 'Ch.1 Touge'], [12, 'Ch.2 The Bend'], [22, 'Ch.3 Rescue'], [34, 'Ch.4 Years Later'], [47.5, 'Ch.5 Home']];

  function pageCam(page, t) {
    let c;
    if (page.cam) c = page.cam(t);
    else {
      let cx = PW / 2, cy = PH / 2, z = 1;
      for (const p of page.panels) {
        if (t < p.t0) break;
        const k = sm((t - p.t0) / 1.1);
        cx = lerp(cx, lerp(PW / 2, p.cx, 0.62), k); cy = lerp(cy, lerp(PH / 2, p.cy, 0.62), k); z = lerp(z, p.zoom || 1.14, k);
      }
      const k = sm((t - (page.t1 - 1.3)) / 1.1);
      c = { cx: lerp(cx, PW / 2, k), cy: lerp(cy, PH / 2, k), z: lerp(z, 1, k) };
    }
    c.z *= 1 + 0.006 * Math.sin(t * 0.7);
    const hw = PW / (2 * c.z), hh = PH / (2 * c.z);
    c.cx = clamp(c.cx, hw, PW - hw); c.cy = clamp(c.cy, hh, PH - hh);
    let shake = 0;
    for (const p of page.panels) if (p.impact) { const lt = t - p.t0; if (lt >= 0 && lt < 0.7) shake += 14 * (1 - lt / 0.7); }
    c.sx = (R(Math.floor(t * 40)) - 0.5) * shake; c.sy = (R(Math.floor(t * 40) + 5) - 0.5) * shake;
    return c;
  }
  function drawPanel(g, p, t) {
    const lt = t - p.t0; if (lt < 0) return;
    const rev = eo(lt / 0.5), sc = lerp(0.94, 1, eb(lt / 0.55));
    g.save();
    g.translate(p.cx, p.cy); g.scale(sc, sc); g.translate(-p.cx, -p.cy);
    if (rev < 1) { circle(g, p.cx, p.cy, Math.hypot(p.w, p.h) * 0.56 * rev + 1); g.clip(); }
    g.beginPath(); p.poly.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
    g.save(); g.clip(); g.translate(p.x, p.y); p.draw(g, lt, p.w, p.h, t); g.restore();
    if (p.impact && lt < 0.5) {
      g.save(); g.beginPath(); p.poly.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
      if (lt < 0.07) { g.fillStyle = INK; g.fill(); } else { g.fillStyle = `rgba(245,240,228,${(1 - (lt - 0.07) / 0.43) * 0.9})`; g.fill(); }
      g.restore();
    }
    g.beginPath(); p.poly.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
    g.lineJoin = 'miter'; g.strokeStyle = INK; g.lineWidth = 5; g.stroke();
    g.restore();
  }
  function drawPage(g, page, t, idx) {
    const c = pageCam(page, t);
    g.save();
    g.beginPath(); g.rect(0, 0, PW, PH); g.clip();
    g.translate(PW / 2, PH / 2); g.scale(c.z, c.z); g.translate(-c.cx + c.sx, -c.cy + c.sy);
    g.fillStyle = PAPER; g.fillRect(-60, -60, PW + 120, PH + 120);
    g.fillStyle = tone(9, 0.7, 'rgba(13,12,16,.08)'); g.fillRect(0, 0, PW, PH);
    for (const p of page.panels) drawPanel(g, p, t);
    for (const p of page.panels) if (p.over && t >= p.t0) p.over(g, t - p.t0, p);
    g.fillStyle = INK; g.font = `700 14px ${TXTF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`— ${idx + 1} —`, PW / 2, PH - 13);
    g.restore();
  }
  let DPR = 1, VW = 0, VH = 0, scale = 1, ox = 0, oy = 0;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    VW = window.innerWidth; VH = window.innerHeight;
    canvas.width = Math.max(1, Math.round(VW * DPR)); canvas.height = Math.max(1, Math.round(VH * DPR));
    scale = Math.min(VW / PW, VH / PH); ox = (VW - PW * scale) / 2; oy = (VH - PH * scale) / 2;
  }
  function render(t) {
    const g = ctx;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#09080b'; g.fillRect(0, 0, canvas.width, canvas.height);
    g.setTransform(DPR * scale, 0, 0, DPR * scale, DPR * ox, DPR * oy);
    let pi = 0; for (let i = 0; i < pages.length; i++) if (t >= pages[i].t0) pi = i;
    const page = pages[pi], tr = t - page.t0, TR = 0.75;
    if (pi > 0 && tr < TR) {
      drawPage(g, pages[pi - 1], t, pi - 1);
      const e = eo(tr / TR), xl = lerp(PW + 280, -320, e);
      g.save(); g.beginPath(); g.moveTo(xl, 0); g.lineTo(PW + 400, 0); g.lineTo(PW + 400, PH); g.lineTo(xl - 280, PH); g.closePath(); g.clip();
      drawPage(g, page, t, pi); g.restore();
      g.save(); g.beginPath(); g.rect(0, 0, PW, PH); g.clip();
      line(g, xl, 0, xl - 280, PH, INK, 16);
      for (let i = 0; i < 14; i++) { const k = R(i * 3.3), px = lerp(xl, xl - 280, k) + 30 + R(i) * 120, py = k * PH; line(g, px, py, px + 80 + R(i * 2) * 200, py, INK, 2 + R(i * 5) * 3); }
      g.restore();
    } else drawPage(g, page, t, pi);
    if (ox > 0.5 || oy > 0.5) { g.strokeStyle = '#2a2830'; g.lineWidth = 2 / scale; g.strokeRect(0, 0, PW, PH); }
  }

  // ======================= AUDIO (procedural, opt-in) =======================
  const AU = {
    ac: null, on: false, master: null, noise: null, eng: null,
    init() {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      const ac = (this.ac = new AC());
      this.master = ac.createGain(); this.master.gain.value = 0;
      const comp = ac.createDynamicsCompressor(); this.master.connect(comp); comp.connect(ac.destination);
      const len = ac.sampleRate * 2, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = b;
      const o1 = ac.createOscillator(), o2 = ac.createOscillator(), o3 = ac.createOscillator(), ow = ac.createOscillator();
      o1.type = 'sawtooth'; o2.type = 'square'; o3.type = 'sine'; ow.type = 'sine';
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; f.Q.value = 3;
      const g2 = ac.createGain(); g2.gain.value = 0.35; const eg = ac.createGain(); eg.gain.value = 0; const wg = ac.createGain(); wg.gain.value = 0;
      o1.connect(f); o2.connect(g2); g2.connect(f); f.connect(eg); o3.connect(eg); eg.connect(this.master); ow.connect(wg); wg.connect(this.master);
      [o1, o2, o3, ow].forEach(o => o.start());
      this.eng = { o1, o2, o3, ow, f, eg, wg };
      return true;
    },
    setOn(v) {
      if (v && !this.ac && !this.init()) return;
      this.on = v; if (!this.ac) return;
      if (v && this.ac.state !== 'running') this.ac.resume();
      this.master.gain.setTargetAtTime(v ? 0.75 : 0, this.ac.currentTime, 0.05);
    },
    update(t, playing) {
      if (!this.ac) return;
      const e = engineState(t), n = this.ac.currentTime, E = this.eng, base = 30 + e.rpm * 100;
      E.o1.frequency.setTargetAtTime(base, n, 0.04); E.o2.frequency.setTargetAtTime(base * 0.5, n, 0.04); E.o3.frequency.setTargetAtTime(base * 0.5, n, 0.04);
      E.f.frequency.setTargetAtTime(220 + e.rpm * 1500 * (0.4 + e.load * 0.6), n, 0.05);
      const live = playing && this.on;
      E.eg.gain.setTargetAtTime(live ? e.on * (0.06 + 0.08 * e.load) : 0, n, 0.08);
      E.ow.frequency.setTargetAtTime(1600 + e.rpm * 2600, n, 0.05);
      E.wg.gain.setTargetAtTime(live ? e.on * e.load * e.rpm * 0.012 : 0, n, 0.1);
    },
    src() { const s = this.ac.createBufferSource(); s.buffer = this.noise; s.loop = true; s.loopStart = Math.random(); return s; },
    env(g, n, a, peak, d) { g.gain.setValueAtTime(0.0001, n); g.gain.exponentialRampToValueAtTime(peak, n + a); g.gain.exponentialRampToValueAtTime(0.0001, n + a + d); },
    filt(type, f, q) { const b = this.ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q || 1; return b; },
    noiseHit(type, f, q, a, peak, d, when) {
      const ac = this.ac, n = when || ac.currentTime, s = this.src(), b = this.filt(type, f, q), g = ac.createGain();
      this.env(g, n, a, peak, d); s.connect(b); b.connect(g); g.connect(this.master); s.start(n); s.stop(n + a + d + 0.05); return b;
    },
    tone(type, f0, f1, a, peak, d, when) {
      const ac = this.ac, n = when || ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, n); o.frequency.exponentialRampToValueAtTime(f1, n + a + d);
      this.env(g, n, a, peak, d); o.connect(g); g.connect(this.master); o.start(n); o.stop(n + a + d + 0.05);
    },
    whoosh() { const b = this.noiseHit('bandpass', 400, 1.2, 0.15, 0.25, 0.35); b.frequency.exponentialRampToValueAtTime(3200, this.ac.currentTime + 0.4); },
    flutter() {
      const n = this.ac.currentTime; this.noiseHit('highpass', 2500, 0.7, 0.01, 0.12, 0.25, n);
      for (let i = 0; i < 7; i++) this.noiseHit('bandpass', 1100 - i * 60, 3, 0.006, 0.32 * (1 - i / 8), 0.035, n + 0.08 + i * 0.045);
    },
    pop() { const n = this.ac.currentTime; for (let i = 0; i < 2; i++) { this.noiseHit('bandpass', 900, 0.8, 0.003, 0.5, 0.07, n + i * 0.09); this.tone('sine', 140, 60, 0.003, 0.4, 0.08, n + i * 0.09); } },
    skid() {
      const ac = this.ac, n = ac.currentTime, dur = 2.0;
      const b = this.noiseHit('bandpass', 2000, 7, 0.05, 0.4, dur); b.frequency.exponentialRampToValueAtTime(1300, n + dur);
      const o = ac.createOscillator(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
      o.type = 'sawtooth'; o.frequency.value = 1500; lfo.frequency.value = 23; lg.gain.value = 70; lfo.connect(lg); lg.connect(o.frequency);
      o.frequency.exponentialRampToValueAtTime(900, n + dur);
      const bp = this.filt('bandpass', 1600, 4); this.env(g, n, 0.04, 0.05, dur);
      o.connect(bp); bp.connect(g); g.connect(this.master); o.start(n); lfo.start(n); o.stop(n + dur + 0.1); lfo.stop(n + dur + 0.1);
    },
    hit() { this.noiseHit('lowpass', 900, 0.7, 0.003, 0.7, 0.35); this.tone('sine', 110, 38, 0.005, 0.8, 0.45); },
    thud() { this.tone('sine', 95, 34, 0.005, 0.9, 0.35); this.noiseHit('lowpass', 220, 0.7, 0.004, 0.5, 0.2); },
    mew(p) {
      const ac = this.ac, n = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(), bp = this.filt('bandpass', 1500, 1.2);
      const k = p || 1; o.type = 'triangle';
      o.frequency.setValueAtTime(650 * k, n); o.frequency.exponentialRampToValueAtTime(1150 * k, n + 0.12); o.frequency.exponentialRampToValueAtTime(620 * k, n + 0.5);
      const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 8; lg.gain.value = 25; lfo.connect(lg); lg.connect(o.frequency);
      this.env(g, n, 0.04, 0.22, 0.46); o.connect(bp); bp.connect(g); g.connect(this.master);
      o.start(n); lfo.start(n); o.stop(n + 0.6); lfo.stop(n + 0.6);
    },
    purr(dur) {
      const ac = this.ac, n = ac.currentTime, s = this.src(), lp = this.filt('lowpass', 170, 1), am = ac.createGain(), out = ac.createGain();
      const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 24; lg.gain.value = 0.5; am.gain.value = 0.5; lfo.connect(lg); lg.connect(am.gain);
      out.gain.setValueAtTime(0.0001, n); out.gain.exponentialRampToValueAtTime(0.5, n + 0.4); out.gain.setValueAtTime(0.5, n + dur - 0.6); out.gain.exponentialRampToValueAtTime(0.0001, n + dur);
      s.connect(lp); lp.connect(am); am.connect(out); out.connect(this.master); s.start(n); lfo.start(n); s.stop(n + dur + 0.1); lfo.stop(n + dur + 0.1);
    },
    roar() {
      const ac = this.ac, n = ac.currentTime, dur = 2.1;
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(110, n); o.frequency.exponentialRampToValueAtTime(70, n + dur);
      const ws = ac.createWaveShaper(), cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(x * 4); } ws.curve = cv;
      const lp = this.filt('lowpass', 300, 2); lp.frequency.setValueAtTime(300, n); lp.frequency.exponentialRampToValueAtTime(1400, n + 0.3); lp.frequency.exponentialRampToValueAtTime(240, n + dur);
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, n); g.gain.exponentialRampToValueAtTime(0.55, n + 0.15); g.gain.setValueAtTime(0.55, n + 1.0); g.gain.exponentialRampToValueAtTime(0.0001, n + dur);
      const s = this.src(), sg = ac.createGain(); sg.gain.value = 0.6; s.connect(sg); sg.connect(ws);
      o.connect(ws); ws.connect(lp); lp.connect(g); g.connect(this.master); o.start(n); s.start(n); o.stop(n + dur + 0.1); s.stop(n + dur + 0.1);
    },
    creak() { const n = this.ac.currentTime; for (let i = 0; i < 3; i++) this.tone('sawtooth', 220 + i * 30, 160, 0.02, 0.05, 0.12, n + i * 0.11); },
    bell(m, when, v) {
      const f = 440 * Math.pow(2, (m - 69) / 12), n = when || this.ac.currentTime;
      this.tone('sine', f, f, 0.005, 0.16 * (v || 1), 1.6, n); this.tone('sine', f * 2.76, f * 2.76, 0.005, 0.035 * (v || 1), 0.6, n);
    },
    pad(ms, dur) {
      const ac = this.ac, n = ac.currentTime;
      for (const m of ms) {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = 440 * Math.pow(2, (m - 69) / 12);
        g.gain.setValueAtTime(0.0001, n); g.gain.exponentialRampToValueAtTime(0.035, n + 1.2); g.gain.setValueAtTime(0.035, n + dur - 1.5); g.gain.exponentialRampToValueAtTime(0.0001, n + dur);
        o.connect(g); g.connect(this.master); o.start(n); o.stop(n + dur + 0.1);
      }
    },
    chime() { const n = this.ac.currentTime; [72, 76, 79, 84, 88].forEach((m, i) => this.bell(m, n + i * 0.09, 0.8)); },
    finale() {
      const n = this.ac.currentTime + 0.1, mel = [72, 76, 79, 84, 83, 79, 76, 79, 77, 81, 84, 88, 86, 84, 79, 76, 72, 76, 79, 84, 88, 84, 79, 81, 79, 76, 74, 72];
      mel.forEach((m, i) => this.bell(m, n + i * 0.4, i % 4 === 0 ? 1 : 0.7));
      this.pad([48, 55, 64], 12);
    },
  };
  const EVENTS = [
    [0.2, 'whoosh'], [2.6, 'flutter'], [5.2, 'flutter'], [7.8, 'flutter'], [10.4, 'flutter'], [10.5, 'pop'], [11.8, 'pop'],
    [12, 'whoosh'], [14.5, 'mew', 1.1], [15.0, 'mew', 0.95], [15.6, 'hit'], [15.6, 'skid'],
    [22, 'whoosh'], [23.8, 'mew', 1.05], [24.6, 'mew', 1.2], [26.4, 'mew', 1.15], [26.75, 'flutter'], [28.4, 'flutter'],
    [30.4, 'pad', [55, 60, 64], 3.6], [31.4, 'purr', 2.6], [32.2, 'mew', 0.9],
    [34, 'whoosh'], [34.4, 'chime'], [37.2, 'whoosh'], [38.1, 'thud'], [38.7, 'thud'], [39.3, 'thud'], [39.4, 'hit'], [39.4, 'roar'],
    [42.3, 'purr', 3.2], [44.9, 'creak'], [47.5, 'whoosh'], [47.8, 'finale'],
  ];
  function fireEvents(a, b) {
    if (!AU.on || b - a > 0.5 || b <= a) return;
    for (const ev of EVENTS) if (ev[0] > a && ev[0] <= b) { try { AU[ev[1]](ev[2], ev[3]); } catch (err) { /* audio is optional */ } }
  }

  // ======================= PLAYBACK + CONTROLS =======================
  const $ = id => document.getElementById(id);
  const ui = { play: $('bPlay'), replay: $('bReplay'), sound: $('bSound'), tl: $('tl'), fill: $('fill'), knob: $('knob'), ticks: $('ticks'), chap: $('chap'), time: $('time') };
  const ICON = {
    play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12.5-7.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path d="M6 4.5h4.2v15H6zM13.8 4.5H18v15h-4.2z"/></svg>',
    soundOn: '<svg viewBox="0 0 24 24"><path d="M3 9h4l5-4.5v15L7 15H3z"/><path d="M15 8.2a5 5 0 0 1 0 7.6l-1.3-1.4a3.2 3.2 0 0 0 0-4.8zM17.6 5.4a9 9 0 0 1 0 13.2l-1.3-1.4a7 7 0 0 0 0-10.4z"/></svg>',
    soundOff: '<svg viewBox="0 0 24 24"><path d="M3 9h4l5-4.5v15L7 15H3z"/><path d="M15.2 9.4l1.4-1.4 2.1 2.1 2.1-2.1 1.4 1.4-2.1 2.1 2.1 2.1-1.4 1.4-2.1-2.1-2.1 2.1-1.4-1.4 2.1-2.1z"/></svg>',
  };
  let T = 0, playing = true, dragging = false, last = performance.now(), idleTimer = 0;
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.has('t')) T = clamp(parseFloat(hash.get('t')) || 0, 0, 120);
  if (hash.has('pause')) playing = false;

  for (const [ct] of CHAPTERS) { if (ct <= 0) continue; const d = document.createElement('div'); d.className = 'tick'; d.style.left = (ct / DUR * 100) + '%'; ui.ticks.appendChild(d); }
  function setPlaying(v) {
    if (v && T >= DUR && !playing) T = 0;
    playing = v; ui.play.innerHTML = v ? ICON.pause : ICON.play;
    ui.play.setAttribute('aria-label', v ? 'Pause' : 'Play'); ui.play.title = v ? 'Pause (Space)' : 'Play (Space)';
    poke();
  }
  function setSoundIcon() {
    ui.sound.innerHTML = AU.on ? ICON.soundOn : ICON.soundOff; ui.sound.classList.toggle('on', AU.on);
    ui.sound.setAttribute('aria-label', AU.on ? 'Sound on' : 'Sound off'); ui.sound.title = AU.on ? 'Mute (M)' : 'Sound on (M)';
  }
  function toggleSound() { AU.setOn(!AU.on); setSoundIcon(); poke(); }
  function replay() { T = 0; setPlaying(true); }
  function seekFromEvent(e) { const r = ui.tl.getBoundingClientRect(); T = clamp((e.clientX - r.left) / r.width, 0, 1) * DUR; }
  function poke() {
    document.body.classList.remove('idle'); clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { if (playing && !dragging) document.body.classList.add('idle'); }, 2600);
  }
  ui.play.addEventListener('click', () => setPlaying(!playing));
  ui.replay.addEventListener('click', replay);
  ui.sound.addEventListener('click', toggleSound);
  ui.tl.addEventListener('pointerdown', e => { dragging = true; ui.tl.setPointerCapture(e.pointerId); seekFromEvent(e); poke(); });
  ui.tl.addEventListener('pointermove', e => { if (dragging) seekFromEvent(e); });
  const endDrag = () => { dragging = false; poke(); };
  ui.tl.addEventListener('pointerup', endDrag); ui.tl.addEventListener('pointercancel', endDrag);
  ui.tl.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') { T = clamp(T - 2, 0, DUR); e.preventDefault(); }
    if (e.key === 'ArrowRight') { T = clamp(T + 2, 0, DUR); e.preventDefault(); }
  });
  canvas.addEventListener('click', () => setPlaying(!playing));
  ['pointermove', 'pointerdown', 'touchstart'].forEach(ev => window.addEventListener(ev, poke, { passive: true }));
  window.addEventListener('keydown', e => {
    if (e.target && e.target.tagName === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;
    if (e.key === ' ' || e.key === 'k') { setPlaying(!playing); e.preventDefault(); }
    else if (e.key === 'r' || e.key === 'R') replay();
    else if (e.key === 'm' || e.key === 'M') toggleSound();
    else if (e.key === 'ArrowLeft' && e.target === document.body) T = clamp(T - 2, 0, DUR);
    else if (e.key === 'ArrowRight' && e.target === document.body) T = clamp(T + 2, 0, DUR);
    poke();
  });
  window.addEventListener('resize', resize);

  const fmt = s => { s = Math.floor(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  let lastLabel = '';
  function updateUI() {
    const tc = Math.min(T, DUR), pct = tc / DUR * 100;
    ui.fill.style.width = pct + '%'; ui.knob.style.left = pct + '%';
    let ch = CHAPTERS[0][1]; for (const [ct, name] of CHAPTERS) if (tc >= ct) ch = name;
    const label = ch + '|' + fmt(tc);
    if (label !== lastLabel) { lastLabel = label; ui.chap.textContent = ch; ui.time.textContent = fmt(tc) + ' / ' + fmt(DUR); ui.tl.setAttribute('aria-valuenow', String(Math.round(tc))); }
  }
  function frame(now) {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
    const prev = T;
    if (playing && !dragging) T += dt;
    AU.update(T, playing && !dragging);
    if (playing && !dragging) fireEvents(prev, T);
    render(T); updateUI();
    requestAnimationFrame(frame);
  }
  window.__touge = { seek: v => { T = v; }, get t() { return T; } };
  resize(); setPlaying(playing); setSoundIcon(); poke();
  requestAnimationFrame(frame);
})();
