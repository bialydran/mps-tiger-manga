(function () {
  "use strict";

  const PALETTE = {
    ink: "#0d0e12",
    inkSoft: "#1a1c24",
    charcoal: "#2c303b",
    slate: "#596070",
    midGray: "#9297a3",
    paper: "#f4f0e6",
    paperBright: "#fbf9f3",
    red: "#e62436",
    redGlow: "#ff3b4e",
    headlight: "#fff6d1",
    vetTeal: "#1de2b8",
    vetGlow: "#52ffd8",
    amber: "#f59222",
    tigerOrange: "#ef8418",
    tigerGold: "#ffae38",
    warmSunset: "#ffb65c",
    warmRose: "#f06856"
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(t) {
    const c = clamp(t, 0, 1);
    return c * c * (3 - 2 * c);
  }

  function easeOutBack(t) {
    const c = clamp(t, 0, 1);
    const c1 = 1.45;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
  }

  function easeOutCubic(t) {
    const c = clamp(t, 0, 1);
    return 1 - Math.pow(1 - c, 3);
  }

  // Deterministic pseudo-random helper for stable manga hatching/rain/petals
  function hash(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  // Build reusable procedural screentone patterns once
  function createPatterns(ctx) {
    const patterns = {};

    function makeHalftone(spacing, radius, color, bg) {
      const c = document.createElement("canvas");
      c.width = spacing;
      c.height = spacing;
      const g = c.getContext("2d");
      if (bg) {
        g.fillStyle = bg;
        g.fillRect(0, 0, spacing, spacing);
      }
      g.fillStyle = color;
      g.beginPath();
      g.arc(spacing * 0.25, spacing * 0.25, radius, 0, Math.PI * 2);
      g.arc(spacing * 0.75, spacing * 0.75, radius, 0, Math.PI * 2);
      g.fill();
      return ctx.createPattern(c, "repeat");
    }

    function makeHatch(size, color, lineW, doubleCross) {
      const c = document.createElement("canvas");
      c.width = size;
      c.height = size;
      const g = c.getContext("2d");
      g.strokeStyle = color;
      g.lineWidth = lineW;
      g.beginPath();
      g.moveTo(0, size);
      g.lineTo(size, 0);
      g.moveTo(-size / 2, size / 2);
      g.lineTo(size / 2, -size / 2);
      g.moveTo(size / 2, size * 1.5);
      g.lineTo(size * 1.5, size / 2);
      if (doubleCross) {
        g.moveTo(0, 0);
        g.lineTo(size, size);
      }
      g.stroke();
      return ctx.createPattern(c, "repeat");
    }

    patterns.toneLight = makeHalftone(10, 1.35, "rgba(13,14,18,0.22)");
    patterns.toneMid = makeHalftone(9, 1.95, "rgba(13,14,18,0.42)");
    patterns.toneDark = makeHalftone(8, 2.35, "rgba(13,14,18,0.68)");
    patterns.toneWhite = makeHalftone(10, 1.5, "rgba(244,240,230,0.22)");
    patterns.toneAmber = makeHalftone(10, 1.8, "rgba(245,146,34,0.28)");
    patterns.hatch = makeHatch(12, "rgba(13,14,18,0.26)", 1.1, false);
    patterns.crossHatch = makeHatch(14, "rgba(13,14,18,0.34)", 1.15, true);

    return patterns;
  }

  // Polygon helpers
  function getPolyBounds(pts) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      if (pts[i][0] < minX) minX = pts[i][0];
      if (pts[i][1] < minY) minY = pts[i][1];
      if (pts[i][0] > maxX) maxX = pts[i][0];
      if (pts[i][1] > maxY) maxY = pts[i][1];
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) * 0.5, cy: (minY + maxY) * 0.5 };
  }

  function tracePoly(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.closePath();
  }

  // Render an animated manga panel clipped to a polygon with reveal animation & crisp ink border
  function drawPanel(ctx, pts, opts, renderFn) {
    const o = opts || {};
    const reveal = o.reveal !== undefined ? clamp(o.reveal, 0, 1) : 1;
    if (reveal <= 0.001) return;

    const bounds = getPolyBounds(pts);
    const anim = o.anim || "slam";
    const shakeX = o.shakeX || 0;
    const shakeY = o.shakeY || 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    if (reveal < 0.999) {
      const e = easeOutCubic(reveal);
      const eb = easeOutBack(reveal);
      ctx.globalAlpha = clamp(reveal * 2.2, 0, 1);
      if (anim === "slam") {
        const s = lerp(1.09, 1.0, eb);
        ctx.translate(bounds.cx, bounds.cy);
        ctx.scale(s, s);
        ctx.translate(-bounds.cx, -bounds.cy);
      } else if (anim === "slide-left") {
        ctx.translate((1 - e) * 110, 0);
      } else if (anim === "slide-right") {
        ctx.translate(-(1 - e) * 110, 0);
      } else if (anim === "slide-up") {
        ctx.translate(0, (1 - e) * 90);
      } else if (anim === "slide-down") {
        ctx.translate(0, -(1 - e) * 90);
      } else if (anim === "pop") {
        const s = lerp(0.86, 1.0, eb);
        ctx.translate(bounds.cx, bounds.cy);
        ctx.scale(s, s);
        ctx.translate(-bounds.cx, -bounds.cy);
      }
    }

    // Subtle manga ink drop shadow onto paper gutter
    if (!o.noShadow) {
      ctx.save();
      ctx.translate(6, 7);
      tracePoly(ctx, pts);
      ctx.fillStyle = "rgba(13, 14, 18, 0.22)";
      ctx.fill();
      ctx.restore();
    }

    // Panel clip & contents
    ctx.save();
    tracePoly(ctx, pts);
    ctx.clip();

    ctx.fillStyle = o.bg || PALETTE.paper;
    ctx.fillRect(bounds.x - 10, bounds.y - 10, bounds.w + 20, bounds.h + 20);

    if (renderFn) {
      renderFn(ctx, bounds);
    }

    // Subtle inner dark vignette for depth
    if (o.innerInkEdge) {
      tracePoly(ctx, pts);
      ctx.strokeStyle = "rgba(13,14,18,0.4)";
      ctx.lineWidth = 10;
      ctx.stroke();
    }
    ctx.restore();

    // Crisp manga ink border
    tracePoly(ctx, pts);
    ctx.strokeStyle = o.borderColor || PALETTE.ink;
    ctx.lineWidth = o.borderWidth || 6.5;
    ctx.lineJoin = "miter";
    ctx.miterLimit = 4;
    ctx.stroke();

    // Optional bright inner hairline for dark night panels
    if (o.doubleRim) {
      ctx.save();
      tracePoly(ctx, pts);
      ctx.clip();
      tracePoly(ctx, pts);
      ctx.strokeStyle = "rgba(244,240,230,0.45)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  // Manga directional speed lines
  function drawSpeedLines(ctx, bounds, angleRad, count, time, color, alpha) {
    ctx.save();
    ctx.translate(bounds.cx, bounds.cy);
    ctx.rotate(angleRad);
    const span = Math.hypot(bounds.w, bounds.h) * 0.65;
    ctx.fillStyle = color || PALETTE.ink;
    ctx.globalAlpha = alpha !== undefined ? alpha : 0.72;

    for (let i = 0; i < count; i++) {
      const h1 = hash(i * 17.3);
      const h2 = hash(i * 43.1);
      const y = (h1 - 0.5) * span * 1.65;
      const speed = 900 + h2 * 1400;
      const len = 120 + hash(i * 91.7) * 320;
      const thick = 1.2 + hash(i * 11.9) * 3.8;
      const travel = ((time * speed + h2 * 2000) % (span * 2.4)) - span * 1.2;

      ctx.beginPath();
      ctx.moveTo(travel - len * 0.5, y);
      ctx.lineTo(travel, y - thick * 0.5);
      ctx.lineTo(travel + len * 0.5, y);
      ctx.lineTo(travel, y + thick * 0.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Manga radial focus lines (shuchu-sen)
  function drawRadialSpeedLines(ctx, cx, cy, innerR, outerR, count, time, color, alpha) {
    ctx.save();
    ctx.fillStyle = color || PALETTE.ink;
    ctx.globalAlpha = alpha !== undefined ? alpha : 0.85;
    const step = (Math.PI * 2) / count;
    const jitterFrame = Math.floor(time * 24);

    for (let i = 0; i < count; i++) {
      const a = i * step + (hash(i * 3.7 + jitterFrame * 0.13) - 0.5) * step * 0.55;
      const rIn = innerR * (0.78 + hash(i * 13.1 + jitterFrame * 0.21) * 0.42);
      const spread = (0.008 + hash(i * 29.3) * 0.016);

      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
      ctx.lineTo(cx + Math.cos(a - spread) * outerR, cy + Math.sin(a - spread) * outerR);
      ctx.lineTo(cx + Math.cos(a + spread) * outerR, cy + Math.sin(a + spread) * outerR);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // High-contrast inverted manga impact frame
  function drawImpactFrame(ctx, w, h, progress, accentColor) {
    ctx.save();
    const invert = Math.floor(progress * 10) % 2 === 0;
    ctx.fillStyle = invert ? PALETTE.ink : PALETTE.paperBright;
    ctx.fillRect(0, 0, w, h);

    // Jagged starburst
    const cx = w * 0.5;
    const cy = h * 0.5;
    const spikes = 36;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2 + progress * 0.4;
      const r = i % 2 === 0 ? 1200 : 180 + hash(i * 19.7) * 280;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = invert ? PALETTE.paperBright : PALETTE.ink;
    ctx.fill();

    // Diagonal accent slash
    if (accentColor) {
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.62);
      ctx.lineTo(w, h * 0.22);
      ctx.lineTo(w, h * 0.34);
      ctx.lineTo(0, h * 0.78);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Stylized manga SFX text (with outline, ink shadow, vibration & optional kana sub-text)
  function drawMangaSFX(ctx, text, x, y, opts) {
    const o = opts || {};
    const size = o.size || 64;
    const rot = o.rot || 0;
    const fill = o.fill || PALETTE.paperBright;
    const stroke = o.stroke || PALETTE.ink;
    const accent = o.accent || null;
    const shake = o.shake || 0;
    const time = o.time || 0;
    const scale = o.scale !== undefined ? o.scale : 1;

    if (scale <= 0.01) return;

    const jx = shake ? (hash(Math.floor(time * 30) * 7.1 + x) - 0.5) * shake : 0;
    const jy = shake ? (hash(Math.floor(time * 30) * 13.7 + y) - 0.5) * shake : 0;

    ctx.save();
    ctx.translate(x + jx, y + jy);
    ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.transform(1, 0, o.skew !== undefined ? o.skew : -0.18, 1, 0, 0);

    ctx.font = "900 italic " + size + "px 'Impact', 'Arial Black', 'Segoe UI Black', sans-serif";
    ctx.textAlign = o.align || "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";

    // Offset hard comic drop shadow
    ctx.fillStyle = stroke;
    ctx.fillText(text, 6, 7);

    // Outer white halo if requested (for dark backgrounds)
    if (o.halo) {
      ctx.strokeStyle = o.halo;
      ctx.lineWidth = Math.max(12, size * 0.24);
      ctx.strokeText(text, 0, 0);
    }

    // Thick ink outline
    ctx.strokeStyle = stroke;
    ctx.lineWidth = Math.max(7, size * 0.15);
    ctx.strokeText(text, 0, 0);

    // Inner fill
    if (accent) {
      const grad = ctx.createLinearGradient(0, -size * 0.5, 0, size * 0.5);
      grad.addColorStop(0, fill);
      grad.addColorStop(1, accent);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = fill;
    }
    ctx.fillText(text, 0, 0);

    // Optional Japanese katakana companion right below/beside
    if (o.kana) {
      const kSize = Math.round(size * 0.44);
      ctx.font = "900 " + kSize + "px 'Yu Gothic', 'Meiryo', 'Hiragino Kaku Gothic ProN', sans-serif";
      const ky = o.kanaOffsetY !== undefined ? o.kanaOffsetY : size * 0.68;
      const kx = o.kanaOffsetX || 12;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = Math.max(5, kSize * 0.22);
      ctx.strokeText(o.kana, kx, ky);
      ctx.fillStyle = o.kanaFill || fill;
      ctx.fillText(o.kana, kx, ky);
    }

    ctx.restore();
  }

  // Manga Speech Bubble (oval or jagged shout)
  function drawSpeechBubble(ctx, x, y, w, h, lines, opts) {
    const o = opts || {};
    const scale = o.scale !== undefined ? o.scale : 1;
    if (scale <= 0.01) return;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    ctx.fillStyle = o.bg || PALETTE.paperBright;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4.2;
    ctx.lineJoin = "round";

    if (o.shout) {
      // Jagged manga shout bubble
      const spikes = 16;
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const a = (i / (spikes * 2)) * Math.PI * 2;
        const rx = i % 2 === 0 ? w * 0.58 : w * 0.44;
        const ry = i % 2 === 0 ? h * 0.62 : h * 0.44;
        const px = Math.cos(a) * rx;
        const py = Math.sin(a) * ry;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Rounded manga oval + optional tail
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (o.tailX !== undefined && o.tailY !== undefined) {
        const tx = o.tailX - x;
        const ty = o.tailY - y;
        const ang = Math.atan2(ty, tx);
        const bx1 = Math.cos(ang - 0.22) * (w * 0.44);
        const by1 = Math.sin(ang - 0.22) * (h * 0.44);
        const bx2 = Math.cos(ang + 0.22) * (w * 0.44);
        const by2 = Math.sin(ang + 0.22) * (h * 0.44);
        ctx.beginPath();
        ctx.moveTo(bx1, by1);
        ctx.lineTo(tx, ty);
        ctx.lineTo(bx2, by2);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(bx1, by1);
        ctx.lineTo(tx, ty);
        ctx.lineTo(bx2, by2);
        ctx.stroke();
      }
    }

    const fontSize = o.fontSize || 23;
    ctx.fillStyle = o.textColor || PALETTE.ink;
    ctx.font = (o.bold ? "900 " : "800 ") + fontSize + "px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const lh = fontSize * 1.24;
    const startY = -((lines.length - 1) * lh) * 0.5;
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], 0, startY + i * lh);
    }
    ctx.restore();
  }

  // Manga narrator caption box
  function drawCaptionBox(ctx, x, y, w, h, lines, opts) {
    const o = opts || {};
    const alpha = o.alpha !== undefined ? o.alpha : 1;
    if (alpha <= 0.01) return;

    ctx.save();
    ctx.globalAlpha = alpha;
    const dark = !!o.dark;

    // Subtle offset ink shadow
    ctx.fillStyle = "rgba(13,14,18,0.45)";
    ctx.fillRect(x + 5, y + 5, w, h);

    ctx.fillStyle = dark ? PALETTE.ink : PALETTE.paperBright;
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = dark ? PALETTE.paper : PALETTE.ink;
    ctx.lineWidth = 3.5;
    ctx.strokeRect(x, y, w, h);

    ctx.strokeStyle = dark ? "rgba(244,240,230,0.4)" : "rgba(13,14,18,0.35)";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);

    const fontSize = o.fontSize || 22;
    ctx.fillStyle = dark ? PALETTE.paperBright : PALETTE.ink;
    ctx.font = "800 " + fontSize + "px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const lh = fontSize * 1.32;
    const startY = y + h * 0.5 - ((lines.length - 1) * lh) * 0.5;
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], x + w * 0.5, startY + i * lh);
    }
    ctx.restore();
  }

  // Animated rain streaks
  function drawRain(ctx, bounds, time, count, angle, color) {
    ctx.save();
    ctx.strokeStyle = color || "rgba(244,240,230,0.42)";
    ctx.lineWidth = 1.5;
    const dx = Math.sin(angle || -0.22);
    const dy = Math.cos(angle || -0.22);
    for (let i = 0; i < count; i++) {
      const hx = hash(i * 13.7);
      const hy = hash(i * 31.9);
      const speed = 620 + hash(i * 7.3) * 420;
      const len = 18 + hash(i * 23.1) * 26;
      const px = bounds.x + ((hx * bounds.w + time * speed * dx) % bounds.w + bounds.w) % bounds.w;
      const py = bounds.y + ((hy * bounds.h + time * speed * dy) % bounds.h + bounds.h) % bounds.h;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + dx * len, py + dy * len);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Animated drifting blossom petals / golden leaves
  function drawPetals(ctx, bounds, time, count, color, accentColor) {
    ctx.save();
    for (let i = 0; i < count; i++) {
      const hx = hash(i * 19.3);
      const hy = hash(i * 41.7);
      const sz = 5 + hash(i * 7.1) * 7;
      const vx = 42 + hash(i * 11.3) * 58;
      const vy = 26 + hash(i * 29.1) * 34;
      const px = bounds.x + ((hx * bounds.w + time * vx + Math.sin(time * 1.8 + i) * 32) % bounds.w + bounds.w) % bounds.w;
      const py = bounds.y + ((hy * bounds.h + time * vy) % bounds.h + bounds.h) % bounds.h;
      const rot = time * (1.2 + hash(i * 5.9)) + i;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.scale(1, 0.55 + Math.sin(time * 2.4 + i) * 0.35);
      ctx.beginPath();
      ctx.ellipse(0, 0, sz, sz * 0.52, 0, 0, Math.PI * 2);
      ctx.fillStyle = (i % 3 === 0 && accentColor) ? accentColor : (color || PALETTE.paperBright);
      ctx.fill();
      ctx.strokeStyle = "rgba(13,14,18,0.55)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // Billowing manga tire smoke puffs
  function drawSmokeCloud(ctx, x, y, radius, time, seed, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha !== undefined ? alpha : 0.9;
    const puffs = 7;
    for (let i = 0; i < puffs; i++) {
      const ang = (i / puffs) * Math.PI * 2 + seed;
      const dist = radius * (0.28 + hash(i * 9.3 + seed) * 0.45);
      const r = radius * (0.38 + hash(i * 17.1 + seed) * 0.34);
      const drift = Math.sin(time * 4 + i + seed) * 5;
      const px = x + Math.cos(ang) * dist + drift;
      const py = y + Math.sin(ang) * dist * 0.72;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.paper;
      ctx.fill();
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
    ctx.restore();
  }

  // =========================================================================
  // MAZDA 3 MPS (2ND-GEN BL HOT HATCH) RENDERERS
  // =========================================================================

  // 10-spoke MPS alloy wheel with visible crimson red brake caliper
  function drawMPSWheel(ctx, cx, cy, r, spinAngle, opts) {
    const o = opts || {};
    const ellipseX = o.ellipseX !== undefined ? o.ellipseX : 1.0;
    const brakeGlow = o.brakeGlow || 0;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(ellipseX, 1);

    // Tire outer
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = "#121318";
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Tire highlight arc
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.88, -Math.PI * 0.8, -Math.PI * 0.2);
    ctx.strokeStyle = "rgba(244,240,230,0.28)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Alloy rim barrel
    const rimR = r * 0.72;
    ctx.beginPath();
    ctx.arc(0, 0, rimR, 0, Math.PI * 2);
    ctx.fillStyle = "#262933";
    ctx.fill();
    ctx.strokeStyle = PALETTE.paper;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Brake rotor disc
    ctx.beginPath();
    ctx.arc(0, 0, rimR * 0.74, 0, Math.PI * 2);
    ctx.fillStyle = "#6c7280";
    ctx.fill();

    // Signature RED BRAKE CALIPER (mounted toward rear/top-right of rotor)
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, rimR * 0.78, -0.58, 0.45);
    ctx.arc(0, 0, rimR * 0.42, 0.45, -0.58, true);
    ctx.closePath();
    ctx.fillStyle = brakeGlow > 0.3 ? PALETTE.redGlow : PALETTE.red;
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    if (brakeGlow > 0.1) {
      ctx.shadowColor = PALETTE.redGlow;
      ctx.shadowBlur = 18 * brakeGlow;
      ctx.fill();
    }
    ctx.restore();

    // 10-spoke MPS alloy spokes (rotating)
    ctx.save();
    ctx.rotate(spinAngle);
    ctx.strokeStyle = "#d9dce4";
    ctx.lineWidth = Math.max(2, r * 0.095);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * rimR * 0.26, Math.sin(a) * rimR * 0.26);
      ctx.lineTo(Math.cos(a) * rimR * 0.94, Math.sin(a) * rimR * 0.94);
      ctx.stroke();
    }
    // Center cap
    ctx.beginPath();
    ctx.arc(0, 0, rimR * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = "#171920";
    ctx.fill();
    ctx.strokeStyle = PALETTE.paper;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  // Front 3/4 Hero Mazda 3 MPS (2nd-Gen BL): central hood scoop, wide grinning lower grille, sharp headlights, 5-door hatchback
  function drawMPSFront34(ctx, cx, cy, scale, opts) {
    const o = opts || {};
    const wheelSpin = o.wheelSpin || 0;
    const brakeGlow = o.brakeGlow || 0;
    const beams = o.beams !== undefined ? o.beams : 1;
    const patterns = o.patterns;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // Volumetric Headlight Beams (behind/over front nose)
    if (beams > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      // Left beam (near)
      const g1 = ctx.createLinearGradient(-155, 22, -520, 165);
      g1.addColorStop(0, "rgba(255, 246, 209, " + (0.68 * beams) + ")");
      g1.addColorStop(1, "rgba(255, 246, 209, 0)");
      ctx.fillStyle = g1;
      ctx.beginPath();
      ctx.moveTo(-148, 12);
      ctx.lineTo(-560, 110);
      ctx.lineTo(-420, 235);
      ctx.lineTo(-132, 36);
      ctx.closePath();
      ctx.fill();

      // Right beam (far)
      const g2 = ctx.createLinearGradient(58, 22, -250, 210);
      g2.addColorStop(0, "rgba(255, 246, 209, " + (0.55 * beams) + ")");
      g2.addColorStop(1, "rgba(255, 246, 209, 0)");
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.moveTo(58, 12);
      ctx.lineTo(-320, 175);
      ctx.lineTo(-140, 245);
      ctx.lineTo(70, 34);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Ground contact shadow
    ctx.beginPath();
    ctx.ellipse(25, 118, 260, 36, -0.04, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(8, 9, 12, 0.72)";
    ctx.fill();

    // Far-side rear wheel
    drawMPSWheel(ctx, 225, 72, 46, wheelSpin, { ellipseX: 0.62, brakeGlow: brakeGlow });

    // Main BL Hatchback Body Silhouette
    ctx.beginPath();
    ctx.moveTo(-198, 56);      // front right bumper lip
    ctx.lineTo(-188, 6);       // front nose corner
    ctx.quadraticCurveTo(-150, -32, -88, -48); // hood edge
    ctx.lineTo(-22, -108);     // A-pillar windshield base to roof
    ctx.quadraticCurveTo(68, -124, 172, -102); // 5-door hatchback roof
    ctx.lineTo(222, -110);     // PROMINENT REAR ROOF SPOILER lip!
    ctx.lineTo(214, -92);
    ctx.lineTo(256, -34);      // sloped hatchback C-pillar
    ctx.lineTo(264, 34);       // rear bumper
    ctx.lineTo(246, 78);       // rear lower arch
    ctx.lineTo(176, 86);       // side skirt rear
    ctx.lineTo(138, 102);      // front wheel arch rear
    ctx.lineTo(-42, 108);      // front chin splitter
    ctx.quadraticCurveTo(-146, 110, -198, 76);
    ctx.closePath();

    // Crisp manga silver/white-ink metallic body shading
    const bodyGrad = ctx.createLinearGradient(-150, -110, 210, 105);
    bodyGrad.addColorStop(0, PALETTE.paperBright);
    bodyGrad.addColorStop(0.42, "#dcd8ce");
    bodyGrad.addColorStop(0.75, "#8f95a3");
    bodyGrad.addColorStop(1, "#373c48");
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Screentone shading on lower flank
    if (patterns && patterns.toneMid) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = patterns.toneMid;
      ctx.fillRect(-210, 32, 490, 90);
      ctx.restore();
    }

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4.6;
    ctx.lineJoin = "round";
    ctx.stroke();

    // Windshield + Side Windows (5-door greenhouse)
    ctx.beginPath();
    ctx.moveTo(-80, -44);
    ctx.lineTo(-18, -100);
    ctx.lineTo(108, -98);
    ctx.lineTo(70, -34);
    ctx.closePath();
    ctx.fillStyle = "#161922";
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // Dynamic manga windshield diagonal glint
    ctx.beginPath();
    ctx.moveTo(-45, -45);
    ctx.lineTo(2, -96);
    ctx.lineTo(24, -96);
    ctx.lineTo(-20, -43);
    ctx.closePath();
    ctx.fillStyle = "rgba(244,240,230,0.34)";
    ctx.fill();

    // Side 5-door windows (front + rear door + C-pillar quarter glass)
    ctx.beginPath();
    ctx.moveTo(86, -34);
    ctx.lineTo(118, -94);
    ctx.lineTo(192, -88);
    ctx.lineTo(228, -36);
    ctx.closePath();
    ctx.fillStyle = "#191c25";
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.stroke();

    // B-pillar and C-pillar window dividers
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(154, -91);
    ctx.lineTo(148, -34);
    ctx.moveTo(194, -87);
    ctx.lineTo(202, -35);
    ctx.stroke();

    // Side mirror
    ctx.beginPath();
    ctx.ellipse(84, -26, 16, 10, -0.1, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.paper;
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.stroke();

    // =====================================================================
    // UNMISTAKABLE CENTRAL HOOD SCOOP (Top-Mount Intercooler Vent!)
    // =====================================================================
    ctx.save();
    // Raised sculpted hood scoop dome
    ctx.beginPath();
    ctx.moveTo(-104, -24);
    ctx.quadraticCurveTo(-56, -42, -8, -28);
    ctx.lineTo(10, -48);
    ctx.quadraticCurveTo(-38, -60, -82, -44);
    ctx.closePath();
    ctx.fillStyle = PALETTE.paperBright;
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.6;
    ctx.stroke();

    // Dark recessed intercooler intake mouth
    ctx.beginPath();
    ctx.moveTo(-100, -24);
    ctx.quadraticCurveTo(-56, -38, -12, -26);
    ctx.lineTo(-16, -15);
    ctx.quadraticCurveTo(-56, -24, -95, -15);
    ctx.closePath();
    ctx.fillStyle = PALETTE.ink;
    ctx.fill();
    // Subtle inner mesh line
    ctx.strokeStyle = "rgba(244,240,230,0.45)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-88, -21);
    ctx.quadraticCurveTo(-55, -30, -22, -21);
    ctx.stroke();
    ctx.restore();

    // Aggressive Sculpted Hood Creases
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-148, -2);
    ctx.quadraticCurveTo(-118, -26, -72, -44);
    ctx.moveTo(28, 4);
    ctx.quadraticCurveTo(30, -22, 56, -38);
    ctx.stroke();

    // =====================================================================
    // ICONIC 2ND-GEN BL GRINNING 5-POINT LOWER GRILLE + FOG PODS
    // =====================================================================
    ctx.beginPath();
    ctx.moveTo(-166, 36);
    ctx.quadraticCurveTo(-68, 22, 16, 38);
    ctx.lineTo(2, 84);
    ctx.quadraticCurveTo(-72, 92, -154, 78);
    ctx.closePath();
    ctx.fillStyle = PALETTE.ink;
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Horizontal sporty black grille bar + Mazda crest badge
    ctx.fillStyle = "#262a35";
    ctx.fillRect(-156, 48, 162, 11);
    ctx.beginPath();
    ctx.ellipse(-74, 24, 15, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.paperBright;
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Grille honeycomb crosshatch lines
    ctx.strokeStyle = "rgba(244,240,230,0.22)";
    ctx.lineWidth = 1.2;
    for (let gx = -148; gx <= 4; gx += 14) {
      ctx.beginPath();
      ctx.moveTo(gx, 36);
      ctx.lineTo(gx - 8, 82);
      ctx.stroke();
    }

    // Left & Right Aggressive Fog Light Pods
    ctx.fillStyle = "#161820";
    ctx.beginPath();
    ctx.moveTo(-194, 34);
    ctx.lineTo(-172, 38);
    ctx.lineTo(-168, 72);
    ctx.lineTo(-192, 66);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-181, 54, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = beams > 0.1 ? PALETTE.headlight : "#8a8f9b";
    ctx.fill();

    ctx.fillStyle = "#161820";
    ctx.beginPath();
    ctx.moveTo(26, 40);
    ctx.lineTo(66, 34);
    ctx.lineTo(60, 74);
    ctx.lineTo(18, 80);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(43, 56, 8, 0, Math.PI * 2);
    ctx.fillStyle = beams > 0.1 ? PALETTE.headlight : "#8a8f9b";
    ctx.fill();

    // Sharp Swept-Back Projector Headlights
    function drawHeadlight(pts, glowX, glowY) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fillStyle = beams > 0.1 ? PALETTE.headlight : "#d8dde6";
      ctx.fill();
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3.2;
      ctx.stroke();

      if (beams > 0.1) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(glowX, glowY, 12, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = PALETTE.headlight;
        ctx.shadowBlur = 24 * beams;
        ctx.fill();
        ctx.restore();
      }
    }

    // Far headlight (driver left)
    drawHeadlight([[-188, 6], [-142, 4], [-132, 24], [-184, 24]], -162, 14);
    // Near headlight (sweeping along sculpted fender)
    drawHeadlight([[4, 16], [76, -8], [88, 12], [18, 30]], 42, 13);

    // Flared MPS Front Fender Arch & Side Character Line
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(92, 16);
    ctx.quadraticCurveTo(160, 10, 248, -14);
    ctx.stroke();

    // Front Wheel Arch cutout + Near Front 10-Spoke Wheel w/ Red Caliper
    ctx.beginPath();
    ctx.arc(118, 72, 62, Math.PI * 1.05, Math.PI * 1.98);
    ctx.fillStyle = PALETTE.ink;
    ctx.fill();
    drawMPSWheel(ctx, 118, 78, 56, wheelSpin, { ellipseX: 0.72, brakeGlow: brakeGlow });

    // Subtle Door Handle & Lower Side Skirt Line
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(156, 76);
    ctx.lineTo(222, 64);
    ctx.stroke();

    ctx.restore();
  }

  // Rear 3/4 Drifting Mazda 3 MPS: 5-door hatch, extended roof spoiler, dual chrome exhaust + backfire pop, crimson taillights, red calipers
  function drawMPSRear34(ctx, cx, cy, scale, opts) {
    const o = opts || {};
    const wheelSpin = o.wheelSpin || 0;
    const brakeIntensity = o.brakeIntensity !== undefined ? o.brakeIntensity : 0.8;
    const backfire = o.backfire || 0;
    const patterns = o.patterns;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // Ground shadow
    ctx.beginPath();
    ctx.ellipse(0, 116, 250, 34, 0.03, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(8,9,12,0.72)";
    ctx.fill();

    // Far front wheel
    drawMPSWheel(ctx, -206, 74, 44, wheelSpin, { ellipseX: 0.65, brakeGlow: brakeIntensity });

    // 5-Door Hatchback Rear 3/4 Silhouette
    ctx.beginPath();
    ctx.moveTo(-252, 46);      // front nose
    ctx.lineTo(-244, 4);       // front hood
    ctx.lineTo(-190, -14);     // hood scoop bump!
    ctx.lineTo(-152, -26);     // raised central hood scoop silhouette!
    ctx.lineTo(-124, -18);
    ctx.lineTo(-68, -94);      // A-pillar
    ctx.quadraticCurveTo(38, -114, 140, -104); // roofline
    ctx.lineTo(176, -118);     // EXTENDED MPS REAR ROOF SPOILER!
    ctx.lineTo(188, -102);
    ctx.lineTo(166, -90);      // spoiler under-cut
    ctx.lineTo(212, -24);      // rear hatch glass slope
    ctx.lineTo(226, 22);       // rear bumper upper
    ctx.lineTo(222, 82);       // rear bumper lower
    ctx.lineTo(146, 98);       // rear diffuser corner
    ctx.lineTo(54, 102);       // rear wheel arch
    ctx.lineTo(-175, 92);      // side skirt
    ctx.closePath();

    const grad = ctx.createLinearGradient(-220, -105, 220, 100);
    grad.addColorStop(0, PALETTE.paperBright);
    grad.addColorStop(0.5, "#cfd2da");
    grad.addColorStop(1, "#4d5260");
    ctx.fillStyle = grad;
    ctx.fill();

    if (patterns && patterns.toneMid) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = patterns.toneMid;
      ctx.fillRect(-260, 22, 500, 90);
      ctx.restore();
    }

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4.6;
    ctx.lineJoin = "round";
    ctx.stroke();

    // Rear hatch glass
    ctx.beginPath();
    ctx.moveTo(80, -86);
    ctx.lineTo(156, -86);
    ctx.lineTo(194, -26);
    ctx.lineTo(96, -24);
    ctx.closePath();
    ctx.fillStyle = "#141720";
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // Side 5-door windows
    ctx.beginPath();
    ctx.moveTo(-110, -24);
    ctx.lineTo(-60, -86);
    ctx.lineTo(52, -88);
    ctx.lineTo(66, -24);
    ctx.closePath();
    ctx.fillStyle = "#191c25";
    ctx.fill();
    ctx.stroke();
    // Door pillar divider
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-8, -87);
    ctx.lineTo(-12, -24);
    ctx.stroke();

    // Black Rear Diffuser Lower Valence
    ctx.beginPath();
    ctx.moveTo(86, 62);
    ctx.lineTo(220, 56);
    ctx.lineTo(216, 86);
    ctx.lineTo(94, 96);
    ctx.closePath();
    ctx.fillStyle = "#14161c";
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.stroke();

    // =====================================================================
    // DUAL CHROME EXHAUST TIPS (Signature 2nd-Gen MPS Dual Outlets!)
    // =====================================================================
    function drawExhaust(ex, ey) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(ex, ey, 14, 10, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#dfe3ec";
      ctx.fill();
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(ex + 2, ey, 8.5, 6.2, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#0b0c10";
      ctx.fill();

      // Turbo exhaust pop / backfire flame!
      if (backfire > 0.1) {
        ctx.beginPath();
        ctx.moveTo(ex + 6, ey - 7);
        ctx.lineTo(ex + 46 * backfire, ey - 2);
        ctx.lineTo(ex + 28 * backfire, ey + 4);
        ctx.lineTo(ex + 54 * backfire, ey + 9);
        ctx.lineTo(ex + 6, ey + 8);
        ctx.closePath();
        ctx.fillStyle = PALETTE.amber;
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(ex + 16 * backfire, ey + 1, 12 * backfire, 5 * backfire, 0, 0, Math.PI * 2);
        ctx.fillStyle = "#8ce4ff";
        ctx.fill();
      }
      ctx.restore();
    }
    drawExhaust(112, 82);
    drawExhaust(200, 74);

    // License plate recess + tiny MPS badge
    ctx.fillStyle = PALETTE.paperBright;
    ctx.fillRect(138, 34, 46, 20);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(138, 34, 46, 20);
    ctx.fillStyle = PALETTE.red;
    ctx.font = "900 11px sans-serif";
    ctx.fillText("MPS", 94, 24);

    // =====================================================================
    // SWEEPING CRIMSON TAILLIGHTS + BRAKE LIGHT STREAKS
    // =====================================================================
    ctx.save();
    if (brakeIntensity > 0.2) {
      ctx.shadowColor = PALETTE.redGlow;
      ctx.shadowBlur = 28 * brakeIntensity;
    }
    // Left taillight (near)
    ctx.beginPath();
    ctx.moveTo(64, -6);
    ctx.lineTo(136, -12);
    ctx.lineTo(128, 12);
    ctx.lineTo(74, 14);
    ctx.closePath();
    ctx.fillStyle = PALETTE.redGlow;
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Right taillight (wrap-around)
    ctx.beginPath();
    ctx.moveTo(186, -14);
    ctx.lineTo(222, -16);
    ctx.lineTo(224, 6);
    ctx.lineTo(182, 8);
    ctx.closePath();
    ctx.fillStyle = PALETTE.redGlow;
    ctx.fill();
    ctx.stroke();

    // High-mount spoiler brake LED strip
    ctx.fillStyle = PALETTE.redGlow;
    ctx.fillRect(156, -104, 24, 5);
    ctx.restore();

    // Near Rear Wheel (10-spoke alloy + red caliper)
    ctx.beginPath();
    ctx.arc(34, 72, 60, Math.PI * 1.02, Math.PI * 1.98);
    ctx.fillStyle = PALETTE.ink;
    ctx.fill();
    drawMPSWheel(ctx, 34, 78, 54, wheelSpin, { ellipseX: 0.78, brakeGlow: brakeIntensity });

    // Front Wheel (near side)
    ctx.beginPath();
    ctx.arc(-154, 68, 52, Math.PI * 1.05, Math.PI * 1.95);
    ctx.fillStyle = PALETTE.ink;
    ctx.fill();
    drawMPSWheel(ctx, -154, 72, 46, wheelSpin, { ellipseX: 0.74, brakeGlow: brakeIntensity });

    ctx.restore();
  }

  // Side Profile Mazda 3 MPS (used for dramatic brake-skid lockup & parked happily at home!)
  function drawMPSSideProfile(ctx, cx, cy, scale, opts) {
    const o = opts || {};
    const facing = o.facing !== undefined ? o.facing : 1; // 1 = facing right, -1 = facing left
    const pitch = o.pitch || 0; // positive = front nose diving under hard braking
    const wheelSpin = o.wheelSpin || 0;
    const brakeGlow = o.brakeGlow || 0;
    const beams = o.beams || 0;
    const hazards = o.hazards || 0;
    const warmTint = o.warmTint || 0;
    const patterns = o.patterns;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale * facing, scale);

    // Ground contact shadow
    ctx.beginPath();
    ctx.ellipse(0, 96, 290, 26, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(10,11,15,0.62)";
    ctx.fill();

    // Body pitch under braking
    ctx.save();
    ctx.rotate(pitch);

    // Headlight beam cone (pointing right in local coords)
    if (beams > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const bg = ctx.createLinearGradient(268, 12, 640, 82);
      bg.addColorStop(0, "rgba(255,246,209," + (0.72 * beams) + ")");
      bg.addColorStop(1, "rgba(255,246,209,0)");
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(265, -2);
      ctx.lineTo(660, -24);
      ctx.lineTo(640, 125);
      ctx.lineTo(265, 28);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 2nd-Gen BL 5-Door Hot Hatch Body Silhouette
    ctx.beginPath();
    ctx.moveTo(-266, 48);      // rear lower bumper
    ctx.lineTo(-276, 12);      // rear bumper upper
    ctx.lineTo(-244, -46);     // rear hatch glass slope
    ctx.lineTo(-258, -82);     // PROMINENT REAR ROOF SPOILER!
    ctx.lineTo(-234, -92);     // spoiler top
    ctx.lineTo(-190, -86);     // hatch roof join
    ctx.quadraticCurveTo(-50, -108, 48, -86); // arched hatchback roof
    ctx.lineTo(138, -28);      // raked windshield A-pillar
    // Prominent Central Hood Scoop bulge on the bonnet!
    ctx.lineTo(164, -26);
    ctx.lineTo(192, -36);      // raised scoop crest!
    ctx.lineTo(214, -22);      // front intake drop
    ctx.quadraticCurveTo(256, -12, 278, 18); // aggressive nose
    ctx.lineTo(282, 58);       // front splitter lip
    ctx.lineTo(258, 72);       // front under-bumper
    ctx.lineTo(234, 72);
    ctx.lineTo(116, 74);       // side skirt
    ctx.lineTo(-136, 72);
    ctx.lineTo(-244, 68);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, -104, 0, 80);
    if (warmTint > 0.2) {
      grad.addColorStop(0, "#fff8ec");
      grad.addColorStop(0.45, "#e6ddd0");
      grad.addColorStop(0.75, "#9e9893");
      grad.addColorStop(1, "#4e494d");
    } else {
      grad.addColorStop(0, PALETTE.paperBright);
      grad.addColorStop(0.48, "#d5d7df");
      grad.addColorStop(0.82, "#79808f");
      grad.addColorStop(1, "#333845");
    }
    ctx.fillStyle = grad;
    ctx.fill();

    if (patterns && patterns.toneLight) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = patterns.toneLight;
      ctx.fillRect(-280, 18, 570, 62);
      ctx.restore();
    }

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4.6;
    ctx.lineJoin = "round";
    ctx.stroke();

    // Hood Scoop Intake Accent Cutout
    ctx.beginPath();
    ctx.moveTo(192, -35);
    ctx.lineTo(212, -23);
    ctx.lineTo(204, -19);
    ctx.lineTo(186, -28);
    ctx.closePath();
    ctx.fillStyle = PALETTE.ink;
    ctx.fill();

    // 5-Door Greenhouse Side Windows
    ctx.beginPath();
    ctx.moveTo(-208, -28);
    ctx.lineTo(-182, -74);
    ctx.quadraticCurveTo(-52, -92, 42, -74);
    ctx.lineTo(112, -26);
    ctx.closePath();
    ctx.fillStyle = warmTint > 0.2 ? "#2b252e" : "#151822";
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // Glossy window reflections
    ctx.fillStyle = warmTint > 0.2 ? "rgba(255,198,128,0.42)" : "rgba(244,240,230,0.28)";
    ctx.beginPath();
    ctx.moveTo(-120, -28);
    ctx.lineTo(-88, -78);
    ctx.lineTo(-56, -78);
    ctx.lineTo(-88, -28);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-20, -28);
    ctx.lineTo(14, -75);
    ctx.lineTo(34, -72);
    ctx.lineTo(0, -28);
    ctx.closePath();
    ctx.fill();

    // B-pillar & Rear Door C-pillar
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-36, -82);
    ctx.lineTo(-32, -26);
    ctx.moveTo(-136, -78);
    ctx.lineTo(-144, -27);
    ctx.stroke();

    // Side Mirror & Door Seam / Handles
    ctx.fillStyle = PALETTE.paper;
    ctx.beginPath();
    ctx.ellipse(98, -24, 15, 9, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.8;
    ctx.stroke();

    ctx.strokeStyle = "rgba(13,14,18,0.6)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-32, -24);
    ctx.lineTo(-34, 62);
    ctx.moveTo(-160, 4);
    ctx.quadraticCurveTo(10, -4, 162, 4);
    ctx.stroke();

    // Door handles
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(-20, -8, 22, 6);
    ctx.fillRect(-118, -8, 22, 6);

    // Aggressive Front Lower Grille Side Cut + Headlight
    ctx.beginPath();
    ctx.moveTo(234, 24);
    ctx.lineTo(278, 22);
    ctx.lineTo(278, 56);
    ctx.lineTo(242, 58);
    ctx.closePath();
    ctx.fillStyle = PALETTE.ink;
    ctx.fill();

    // Swept Projector Headlight
    ctx.beginPath();
    ctx.moveTo(222, -2);
    ctx.lineTo(270, 6);
    ctx.lineTo(274, 20);
    ctx.lineTo(232, 16);
    ctx.closePath();
    ctx.fillStyle = beams > 0.05 ? PALETTE.headlight : "#e5e8f0";
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Rear Swept Crimson Taillight
    ctx.save();
    if (brakeGlow > 0.2) {
      ctx.shadowColor = PALETTE.redGlow;
      ctx.shadowBlur = 24 * brakeGlow;
    }
    ctx.beginPath();
    ctx.moveTo(-266, -18);
    ctx.lineTo(-222, -16);
    ctx.lineTo(-234, 4);
    ctx.lineTo(-270, 4);
    ctx.closePath();
    ctx.fillStyle = brakeGlow > 0.2 ? PALETTE.redGlow : PALETTE.red;
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();

    // Blinking Amber Hazard Lights (rescue scene)
    if (hazards > 0.5) {
      ctx.save();
      ctx.shadowColor = PALETTE.amber;
      ctx.shadowBlur = 20;
      ctx.fillStyle = PALETTE.amber;
      ctx.beginPath();
      ctx.arc(256, 15, 7, 0, Math.PI * 2);
      ctx.arc(-264, -2, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Rear Dual Exhaust Chrome Tip
    ctx.fillStyle = "#dfe3ec";
    ctx.fillRect(-274, 52, 22, 12);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(-274, 52, 22, 12);

    // Wheel wells
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.arc(174, 62, 57, Math.PI, Math.PI * 2);
    ctx.arc(-176, 62, 57, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.restore(); // end body pitch

    // Front & Rear 10-spoke MPS alloy wheels with Red Brake Calipers
    drawMPSWheel(ctx, 174, 66, 51, wheelSpin, { brakeGlow: brakeGlow });
    drawMPSWheel(ctx, -176, 66, 51, wheelSpin, { brakeGlow: brakeGlow });

    ctx.restore();
  }

  // Twin-pod Glowing MPS Boost & RPM Gauge Cluster
  function drawMPSGauges(ctx, cx, cy, scale, opts) {
    const o = opts || {};
    const rpmNorm = clamp(o.rpmNorm !== undefined ? o.rpmNorm : 0.78, 0, 1);
    const boostNorm = clamp(o.boostNorm !== undefined ? o.boostNorm : 0.85, 0, 1);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // Carbon-style dash hood
    ctx.beginPath();
    ctx.moveTo(-250, 95);
    ctx.quadraticCurveTo(-240, -110, -110, -118);
    ctx.lineTo(110, -118);
    ctx.quadraticCurveTo(240, -110, 250, 95);
    ctx.closePath();
    ctx.fillStyle = "#11131a";
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 5;
    ctx.stroke();

    function drawDial(dx, dy, r, label, unit, ticks, redStart, valNorm, accentColor) {
      ctx.save();
      ctx.translate(dx, dy);

      // Outer metallic chrome-ink ring
      ctx.beginPath();
      ctx.arc(0, 0, r + 8, 0, Math.PI * 2);
      ctx.fillStyle = "#2b303d";
      ctx.fill();
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3.5;
      ctx.stroke();

      // Dial face
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = "#0b0d12";
      ctx.fill();

      // Backlit crimson-blue MPS ring glow
      ctx.beginPath();
      ctx.arc(0, 0, r - 6, Math.PI * 0.75, Math.PI * 2.25);
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 4;
      ctx.stroke();

      // Redline arc
      const startA = Math.PI * 0.75;
      const sweep = Math.PI * 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, r - 12, startA + sweep * redStart, startA + sweep);
      ctx.strokeStyle = PALETTE.redGlow;
      ctx.lineWidth = 10;
      ctx.stroke();

      // Tick marks & numbers
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "800 15px monospace";
      for (let i = 0; i <= ticks; i++) {
        const frac = i / ticks;
        const a = startA + sweep * frac;
        const isRed = frac >= redStart;
        ctx.strokeStyle = isRed ? PALETTE.redGlow : PALETTE.paperBright;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (r - 20), Math.sin(a) * (r - 20));
        ctx.lineTo(Math.cos(a) * (r - 6), Math.sin(a) * (r - 6));
        ctx.stroke();

        ctx.fillStyle = isRed ? PALETTE.redGlow : PALETTE.paperBright;
        const lbl = label === "RPM" ? String(i) : (i === 0 ? "-.5" : i === ticks ? "1.2" : (i === Math.floor(ticks / 2) ? "0.4" : ""));
        if (lbl) {
          ctx.fillText(lbl, Math.cos(a) * (r - 34), Math.sin(a) * (r - 34));
        }
      }

      // Label
      ctx.fillStyle = PALETTE.paper;
      ctx.font = "900 14px sans-serif";
      ctx.fillText(label, 0, r * 0.42);
      ctx.fillStyle = PALETTE.redGlow;
      ctx.font = "700 11px monospace";
      ctx.fillText(unit, 0, r * 0.62);

      // Glowing Needle
      const needleA = startA + sweep * valNorm;
      ctx.save();
      ctx.rotate(needleA);
      ctx.shadowColor = PALETTE.redGlow;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(-14, -3.5);
      ctx.lineTo(r - 14, 0);
      ctx.lineTo(-14, 3.5);
      ctx.closePath();
      ctx.fillStyle = PALETTE.redGlow;
      ctx.fill();
      ctx.restore();

      // Center hub
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fillStyle = "#1e222c";
      ctx.fill();
      ctx.strokeStyle = PALETTE.paper;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.restore();
    }

    drawDial(-112, 0, 88, "RPM", "x1000 // MPS", 8, 0.82, rpmNorm, "rgba(230,36,54,0.45)");
    drawDial(112, 0, 88, "BOOST", "TURBO BAR", 6, 0.72, boostNorm, "rgba(245,146,34,0.45)");

    // Center digital gear & LED boost bar
    ctx.fillStyle = "#191c24";
    ctx.fillRect(-20, -40, 40, 80);
    ctx.strokeStyle = PALETTE.red;
    ctx.lineWidth = 2;
    ctx.strokeRect(-20, -40, 40, 80);
    ctx.fillStyle = PALETTE.redGlow;
    ctx.font = "900 28px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(rpmNorm > 0.72 ? "3" : "2", 0, -8);
    ctx.fillStyle = PALETTE.amber;
    ctx.font = "800 11px monospace";
    ctx.fillText("MPS", 0, 22);

    ctx.restore();
  }

  // =========================================================================
  // MANGA CHARACTERS: YOUNG GUY & STYLISH GOTH GIRL
  // =========================================================================

  function drawGothGirl(ctx, x, y, scale, opts) {
    const o = opts || {};
    const facing = o.facing !== undefined ? o.facing : 1;
    const expr = o.expr || "smirk"; // smirk, gasp, tender, amused, bliss
    const outfit = o.outfit || "leather"; // leather, cozy
    const time = o.time || 0;
    const wind = o.wind || 0;
    const blink = Math.sin(time * 1.7 + 1.2) > 0.965 && expr !== "gasp";
    const breathe = Math.sin(time * 2.5) * 2;

    ctx.save();
    ctx.translate(x, y + breathe);
    ctx.scale(scale * facing, scale);

    // Back flowing layered dark goth hair
    const sway = Math.sin(time * (3.5 + wind * 4)) * (4 + wind * 14);
    ctx.beginPath();
    ctx.moveTo(-46, -54);
    ctx.quadraticCurveTo(-84 - sway, -12, -74 - sway * 1.4, 72);
    ctx.lineTo(-42 - sway * 0.8, 92);
    ctx.lineTo(44 + sway * 0.4, 88);
    ctx.quadraticCurveTo(72, 10, 48, -56);
    ctx.closePath();
    ctx.fillStyle = "#111218";
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Shoulders & Outfit
    ctx.beginPath();
    ctx.moveTo(-76, 138);
    ctx.quadraticCurveTo(-72, 68, -28, 52);
    ctx.lineTo(28, 52);
    ctx.quadraticCurveTo(74, 68, 82, 138);
    ctx.closePath();
    ctx.fillStyle = outfit === "leather" ? "#161820" : "#22202a";
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4;
    ctx.stroke();

    if (outfit === "leather") {
      // Leather jacket lapels & silver asymmetric zipper
      ctx.beginPath();
      ctx.moveTo(-26, 54);
      ctx.lineTo(-50, 84);
      ctx.lineTo(-16, 110);
      ctx.lineTo(-6, 62);
      ctx.closePath();
      ctx.fillStyle = "#262936";
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(26, 54);
      ctx.lineTo(52, 86);
      ctx.lineTo(18, 112);
      ctx.lineTo(8, 62);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Lace trim inner V-neck
      ctx.beginPath();
      ctx.moveTo(-16, 56);
      ctx.lineTo(0, 102);
      ctx.lineTo(16, 56);
      ctx.closePath();
      ctx.fillStyle = "#0e0f14";
      ctx.fill();
      // Delicate white lace scallop lines
      ctx.strokeStyle = "rgba(244,240,230,0.68)";
      ctx.lineWidth = 1.6;
      for (let ly = 64; ly <= 94; ly += 8) {
        const hw = (102 - ly) * 0.34;
        ctx.beginPath();
        ctx.moveTo(-hw, ly);
        ctx.quadraticCurveTo(0, ly + 4, hw, ly);
        ctx.stroke();
      }

      // Silver jacket zipper & lapel studs
      ctx.strokeStyle = PALETTE.paperBright;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(16, 74);
      ctx.lineTo(32, 134);
      ctx.stroke();
      ctx.fillStyle = PALETTE.paperBright;
      ctx.beginPath();
      ctx.arc(-38, 82, 3, 0, Math.PI * 2);
      ctx.arc(40, 82, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Cozy relaxed goth knit sweater with lace collar
      ctx.strokeStyle = "rgba(244,240,230,0.42)";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-34, 62);
      ctx.quadraticCurveTo(0, 82, 34, 62);
      ctx.stroke();
    }

    // Neck
    ctx.beginPath();
    ctx.moveTo(-15, 28);
    ctx.lineTo(-17, 58);
    ctx.quadraticCurveTo(0, 66, 17, 58);
    ctx.lineTo(15, 28);
    ctx.closePath();
    ctx.fillStyle = PALETTE.paperBright;
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Signature Black Goth Choker with Silver O-Ring!
    ctx.fillStyle = "#0b0c10";
    ctx.fillRect(-17, 38, 34, 11);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(-17, 38, 34, 11);
    ctx.beginPath();
    ctx.arc(0, 46, 6.5, 0, Math.PI * 2);
    ctx.strokeStyle = PALETTE.paperBright;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Manga Head & Jaw Contour
    ctx.beginPath();
    ctx.moveTo(-36, -34);
    ctx.quadraticCurveTo(-40, 8, -24, 24);
    ctx.quadraticCurveTo(0, 42, 24, 24);
    ctx.quadraticCurveTo(40, 8, 36, -34);
    ctx.quadraticCurveTo(0, -68, -36, -34);
    ctx.closePath();
    ctx.fillStyle = PALETTE.paperBright;
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.4;
    ctx.stroke();

    // Subtle manga blush hatching on cheeks for tender/bliss
    if (expr === "tender" || expr === "bliss" || expr === "amused") {
      ctx.strokeStyle = "rgba(230, 36, 54, 0.38)";
      ctx.lineWidth = 1.6;
      for (let b = -1; b <= 1; b++) {
        ctx.beginPath();
        ctx.moveTo(-25 + b * 4, 8);
        ctx.lineTo(-22 + b * 4, 14);
        ctx.moveTo(21 + b * 4, 8);
        ctx.lineTo(24 + b * 4, 14);
        ctx.stroke();
      }
    }

    // Silver Hoop Earrings
    ctx.strokeStyle = PALETTE.paper;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(-38, 12, 5.5, 0, Math.PI * 2);
    ctx.stroke();

    // Expressive Goth Eyes (Winged Eyeliner!)
    function drawGothEye(ex, ey, side) {
      if (blink || expr === "bliss") {
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        if (expr === "bliss") {
          ctx.arc(ex, ey + 3, 9, Math.PI * 1.15, Math.PI * 1.85);
        } else {
          ctx.moveTo(ex - 11, ey);
          ctx.quadraticCurveTo(ex, ey + 4, ex + 11, ey);
        }
        ctx.stroke();
        // Winged flick
        ctx.beginPath();
        ctx.moveTo(ex + side * 9, ey);
        ctx.lineTo(ex + side * 16, ey - 5);
        ctx.stroke();
        return;
      }

      const openH = expr === "gasp" ? 10 : 7.5;
      // Eye white
      ctx.beginPath();
      ctx.ellipse(ex, ey, 10.5, openH, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();

      // Dark dramatic iris
      ctx.beginPath();
      ctx.arc(ex + 1.5, ey, openH * 0.72, 0, Math.PI * 2);
      ctx.fillStyle = "#222534";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + 1.5, ey, openH * 0.36, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.ink;
      ctx.fill();

      // Crisp manga specular sparkles
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(ex - 1.5, ey - 2.5, 2.6, 0, Math.PI * 2);
      ctx.arc(ex + 3.5, ey + 2.2, 1.4, 0, Math.PI * 2);
      ctx.fill();

      // Heavy Gothic Winged Upper Eyeliner!
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 4.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ex - side * 10, ey - 2);
      ctx.quadraticCurveTo(ex, ey - openH - 2, ex + side * 11, ey - 2);
      ctx.lineTo(ex + side * 18, ey - 8); // sharp wing!
      ctx.stroke();

      // Subtle lower lash line
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ex - 7, ey + openH - 1);
      ctx.lineTo(ex + 7, ey + openH - 1);
      ctx.stroke();
    }

    drawGothEye(-16, -4, -1);
    drawGothEye(18, -4, 1);

    // Expressive Eyebrows
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    if (expr === "gasp") {
      ctx.moveTo(-26, -20); ctx.quadraticCurveTo(-16, -26, -6, -20);
      ctx.moveTo(8, -20); ctx.quadraticCurveTo(18, -26, 28, -20);
    } else if (expr === "smirk") {
      ctx.moveTo(-26, -18); ctx.lineTo(-6, -15);
      ctx.moveTo(8, -16); ctx.quadraticCurveTo(18, -22, 29, -16);
    } else {
      ctx.moveTo(-25, -18); ctx.quadraticCurveTo(-16, -21, -7, -17);
      ctx.moveTo(9, -17); ctx.quadraticCurveTo(18, -21, 27, -18);
    }
    ctx.stroke();

    // Delicate anime nose dot/shadow
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.moveTo(2, 4);
    ctx.lineTo(4.5, 9);
    ctx.lineTo(1, 9.5);
    ctx.closePath();
    ctx.fill();

    // Dark Gothic Lipstick Mouth
    ctx.strokeStyle = "#3a1220";
    ctx.fillStyle = "#3a1220";
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    if (expr === "smirk") {
      ctx.moveTo(-10, 19);
      ctx.quadraticCurveTo(4, 24, 15, 16);
      ctx.stroke();
      ctx.fillStyle = "#4d1528";
      ctx.beginPath();
      ctx.ellipse(2, 20.5, 9, 3.2, -0.1, 0, Math.PI * 2);
      ctx.fill();
    } else if (expr === "gasp") {
      ctx.beginPath();
      ctx.ellipse(1, 20, 7, 8, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#180b10";
      ctx.fill();
      ctx.strokeStyle = "#52182b";
      ctx.lineWidth = 2.5;
      ctx.stroke();
    } else {
      // Warm tender / amused / bliss smile
      ctx.moveTo(-11, 18);
      ctx.quadraticCurveTo(1, 28, 13, 18);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(1, 21.5, 8.5, 2.8, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#4d1528";
      ctx.fill();
    }

    // Front Choppy Goth Bangs & Framing Strands
    ctx.beginPath();
    ctx.moveTo(-48, -28);
    ctx.quadraticCurveTo(-48, -78, 0, -76);
    ctx.quadraticCurveTo(50, -78, 48, -24);
    ctx.lineTo(42 + sway * 0.25, 24);
    ctx.lineTo(32, -8);
    ctx.lineTo(24, -26);
    ctx.lineTo(14, -10);
    ctx.lineTo(4, -28);
    ctx.lineTo(-6, -12);
    ctx.lineTo(-18, -28);
    ctx.lineTo(-28, -8);
    ctx.lineTo(-40 - sway * 0.25, 26);
    ctx.closePath();
    ctx.fillStyle = "#111218";
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Manga glossy white hair-shine ribbon across crown
    ctx.strokeStyle = "rgba(244,240,230,0.62)";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-26, -48);
    ctx.lineTo(-14, -52);
    ctx.lineTo(-8, -46);
    ctx.lineTo(6, -53);
    ctx.lineTo(16, -47);
    ctx.lineTo(28, -51);
    ctx.stroke();

    ctx.restore();
  }

  function drawGuy(ctx, x, y, scale, opts) {
    const o = opts || {};
    const facing = o.facing !== undefined ? o.facing : 1;
    const expr = o.expr || "focused"; // focused, alarm, gentle, laugh, happy
    const outfit = o.outfit || "bomber";
    const time = o.time || 0;
    const blink = Math.sin(time * 1.5 + 0.4) > 0.968 && expr !== "alarm";
    const breathe = Math.sin(time * 2.3 + 0.7) * 2;

    ctx.save();
    ctx.translate(x, y + breathe);
    ctx.scale(scale * facing, scale);

    // Broad shoulders & streetwear jacket
    ctx.beginPath();
    ctx.moveTo(-90, 144);
    ctx.quadraticCurveTo(-86, 66, -34, 52);
    ctx.lineTo(34, 52);
    ctx.quadraticCurveTo(86, 66, 92, 144);
    ctx.closePath();
    ctx.fillStyle = outfit === "bomber" ? "#252934" : "#3a3e49";
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4;
    ctx.stroke();

    // Jacket collar & inner shirt
    ctx.beginPath();
    ctx.moveTo(-26, 52);
    ctx.lineTo(-14, 144);
    ctx.lineTo(14, 144);
    ctx.lineTo(26, 52);
    ctx.closePath();
    ctx.fillStyle = PALETTE.paper;
    ctx.fill();
    ctx.stroke();

    // Jacket zipper detail
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-24, 56);
    ctx.lineTo(-14, 140);
    ctx.moveTo(24, 56);
    ctx.lineTo(14, 140);
    ctx.stroke();

    // Neck
    ctx.beginPath();
    ctx.moveTo(-18, 26);
    ctx.lineTo(-20, 60);
    ctx.quadraticCurveTo(0, 68, 20, 60);
    ctx.lineTo(18, 26);
    ctx.closePath();
    ctx.fillStyle = "#efe9dc";
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // Jaw / Head
    ctx.beginPath();
    ctx.moveTo(-38, -32);
    ctx.lineTo(-38, 6);
    ctx.lineTo(-24, 28);
    ctx.lineTo(0, 40);
    ctx.lineTo(24, 28);
    ctx.lineTo(38, 6);
    ctx.lineTo(38, -32);
    ctx.quadraticCurveTo(0, -68, -38, -32);
    ctx.closePath();
    ctx.fillStyle = "#f2ede2";
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Eyes
    function drawGuyEye(ex, ey) {
      if (blink) {
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(ex - 10, ey);
        ctx.lineTo(ex + 10, ey);
        ctx.stroke();
        return;
      }
      if (expr === "laugh" || expr === "happy") {
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.arc(ex, ey + 3, 9, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
        return;
      }
      const h = expr === "alarm" ? 9 : 6;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(ex, ey, 10, h, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.arc(ex + 1, ey, expr === "alarm" ? 4.2 : 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(ex - 1.5, ey - 2, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(ex - 11, ey - h + 1);
      ctx.lineTo(ex + 11, ey - h + 1);
      ctx.stroke();
    }

    drawGuyEye(-16, -4);
    drawGuyEye(17, -4);

    // Sharp Eyebrows
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    if (expr === "focused") {
      ctx.moveTo(-27, -18); ctx.lineTo(-5, -13);
      ctx.moveTo(6, -13); ctx.lineTo(28, -18);
    } else if (expr === "alarm") {
      ctx.moveTo(-27, -23); ctx.lineTo(-6, -18);
      ctx.moveTo(6, -18); ctx.lineTo(27, -23);
    } else {
      ctx.moveTo(-26, -17); ctx.quadraticCurveTo(-16, -21, -6, -16);
      ctx.moveTo(6, -16); ctx.quadraticCurveTo(16, -21, 26, -17);
    }
    ctx.stroke();

    // Nose
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(2, -1);
    ctx.lineTo(5, 10);
    ctx.lineTo(0, 12);
    ctx.stroke();

    // Mouth
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (expr === "focused") {
      ctx.moveTo(-11, 21);
      ctx.quadraticCurveTo(4, 24, 15, 18);
      ctx.stroke();
    } else if (expr === "alarm") {
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.ellipse(0, 22, 10, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (expr === "laugh") {
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.moveTo(-14, 18);
      ctx.lineTo(14, 18);
      ctx.quadraticCurveTo(0, 34, -14, 18);
      ctx.fill();
      ctx.fillStyle = PALETTE.paperBright;
      ctx.fillRect(-10, 19, 20, 4);
    } else {
      ctx.moveTo(-12, 20);
      ctx.quadraticCurveTo(0, 29, 13, 20);
      ctx.stroke();
    }

    // Tousled Manga Hair
    ctx.beginPath();
    ctx.moveTo(-42, -16);
    ctx.lineTo(-48, -38);
    ctx.lineTo(-34, -56);
    ctx.lineTo(-22, -74);
    ctx.lineTo(-6, -64);
    ctx.lineTo(12, -76);
    ctx.lineTo(24, -60);
    ctx.lineTo(44, -52);
    ctx.lineTo(46, -22);
    ctx.lineTo(38, -6);
    ctx.lineTo(32, -24);
    ctx.lineTo(18, -14);
    ctx.lineTo(10, -32);
    ctx.lineTo(-4, -16);
    ctx.lineTo(-16, -32);
    ctx.lineTo(-30, -14);
    ctx.closePath();
    ctx.fillStyle = "#181a22";
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // Hair highlight strokes
    ctx.strokeStyle = "rgba(244,240,230,0.45)";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-22, -52); ctx.lineTo(-10, -46);
    ctx.moveTo(6, -54); ctx.lineTo(20, -48);
    ctx.stroke();

    ctx.restore();
  }

  // =========================================================================
  // KITTENS, HOUSE CATS & THE MAGNIFICENT GIANT TIGER
  // =========================================================================

  function drawKitten(ctx, x, y, scale, opts) {
    const o = opts || {};
    const variant = o.variant || "tiger"; // tiger, tuxedo, calico
    const time = o.time || 0;
    const shiver = o.shiver ? Math.sin(time * 36 + x) * 1.8 : 0;
    const sleepy = !!o.sleepy;
    const mewing = !!o.mewing;
    const facing = o.facing !== undefined ? o.facing : 1;

    ctx.save();
    ctx.translate(x + shiver, y);
    ctx.scale(scale * facing, scale);

    const isTiger = variant === "tiger";
    const bodyFill = isTiger ? PALETTE.tigerOrange : (variant === "tuxedo" ? "#1e212a" : PALETTE.paperBright);

    // Little curled tail
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 6.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-22, 16);
    ctx.quadraticCurveTo(-40, 8, -34, -8 + Math.sin(time * 4 + x) * 4);
    ctx.stroke();
    ctx.strokeStyle = bodyFill;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Small round fuzzy body
    ctx.beginPath();
    ctx.ellipse(-4, 14, 24, 18, 0, 0, Math.PI * 2);
    ctx.fillStyle = bodyFill;
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Body stripes / patches
    if (isTiger) {
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-16, 2); ctx.lineTo(-12, 16);
      ctx.moveTo(-6, -1); ctx.lineTo(-4, 15);
      ctx.moveTo(4, 2); ctx.lineTo(3, 14);
      ctx.stroke();
    } else if (variant === "tuxedo") {
      ctx.fillStyle = PALETTE.paperBright;
      ctx.beginPath();
      ctx.ellipse(8, 17, 10, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "#2b2e38";
      ctx.beginPath();
      ctx.arc(-14, 10, 9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Adorable oversized paws (especially big on the tiger kitten!)
    const pawR = isTiger ? 8.5 : 6.2;
    ctx.fillStyle = isTiger ? PALETTE.paperBright : (variant === "tuxedo" ? PALETTE.paperBright : bodyFill);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(6, 28, pawR, pawR * 0.65, 0, 0, Math.PI * 2);
    ctx.ellipse(20, 28, pawR, pawR * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Kitten Head
    ctx.beginPath();
    ctx.ellipse(10, -10, 21, 18, 0, 0, Math.PI * 2);
    ctx.fillStyle = bodyFill;
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Rounded/pointed kitten ears
    function drawEar(ex, ey, dir) {
      ctx.beginPath();
      ctx.moveTo(ex - dir * 6, ey + 6);
      ctx.lineTo(ex + dir * 2, ey - 14);
      ctx.lineTo(ex + dir * 10, ey + 4);
      ctx.closePath();
      ctx.fillStyle = bodyFill;
      ctx.fill();
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.8;
      ctx.stroke();
      ctx.fillStyle = isTiger ? "#ffd2a6" : "#d8b4b8";
      ctx.beginPath();
      ctx.moveTo(ex - dir * 2, ey + 4);
      ctx.lineTo(ex + dir * 2, ey - 8);
      ctx.lineTo(ex + dir * 6, ey + 3);
      ctx.closePath();
      ctx.fill();
    }
    drawEar(-3, -24, -1);
    drawEar(22, -24, 1);

    // White tiger muzzle & forehead stripes!
    if (isTiger) {
      ctx.fillStyle = PALETTE.paperBright;
      ctx.beginPath();
      ctx.ellipse(10, -2, 11, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      // Forehead tiger stripes
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(10, -26); ctx.lineTo(10, -17);
      ctx.moveTo(4, -25); ctx.lineTo(6, -18);
      ctx.moveTo(16, -25); ctx.lineTo(14, -18);
      // Cheek stripes
      ctx.moveTo(-9, -10); ctx.lineTo(-2, -9);
      ctx.moveTo(29, -10); ctx.lineTo(22, -9);
      ctx.stroke();
    }

    // Big Glossy Kitten Eyes
    if (sleepy) {
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(3, -10, 4.5, 0.2, Math.PI - 0.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(17, -10, 4.5, 0.2, Math.PI - 0.2);
      ctx.stroke();
    } else {
      function drawKitEye(ex, ey) {
        ctx.fillStyle = isTiger ? PALETTE.tigerGold : "#dfe4ed";
        ctx.beginPath();
        ctx.arc(ex, ey, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = PALETTE.ink;
        ctx.beginPath();
        ctx.arc(ex, ey, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(ex - 1.5, ey - 1.6, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      drawKitEye(3, -11);
      drawKitEye(17, -11);
    }

    // Tiny nose & mouth
    ctx.fillStyle = "#e07b82";
    ctx.beginPath();
    ctx.moveTo(8, -5);
    ctx.lineTo(12, -5);
    ctx.lineTo(10, -2.5);
    ctx.closePath();
    ctx.fill();

    if (mewing) {
      ctx.fillStyle = "#c94a59";
      ctx.beginPath();
      ctx.ellipse(10, 1.5, 3.8, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else {
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(6, -1); ctx.quadraticCurveTo(8, 2, 10, -1);
      ctx.quadraticCurveTo(12, 2, 14, -1);
      ctx.stroke();
    }

    // Whiskers
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-2, -4); ctx.lineTo(-15, -6);
    ctx.moveTo(-2, -1); ctx.lineTo(-14, 1);
    ctx.moveTo(22, -4); ctx.lineTo(35, -6);
    ctx.moveTo(22, -1); ctx.lineTo(34, 1);
    ctx.stroke();

    ctx.restore();
  }

  // Grown Domestic House Cat (tuxedo / dark rescued siblings in Chapters 4–5)
  function drawHouseCat(ctx, x, y, scale, opts) {
    const o = opts || {};
    const variant = o.variant || "tuxedo";
    const time = o.time || 0;
    const curled = !!o.curled;
    const facing = o.facing !== undefined ? o.facing : 1;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale * facing, scale);

    const coat = variant === "tuxedo" ? "#1b1d24" : "#3a3e4a";

    // Swishing cat tail
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-26, 18);
    ctx.quadraticCurveTo(-58, 6 + Math.sin(time * 2.5 + x) * 8, -48, -22 + Math.sin(time * 2.5 + x) * 10);
    ctx.stroke();
    ctx.strokeStyle = coat;
    ctx.lineWidth = 5;
    ctx.stroke();

    // Body
    ctx.beginPath();
    if (curled) {
      ctx.ellipse(0, 12, 34, 20, 0, 0, Math.PI * 2);
    } else {
      ctx.ellipse(-4, 6, 26, 32, 0.12, 0, Math.PI * 2);
    }
    ctx.fillStyle = coat;
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.2;
    ctx.stroke();

    if (variant === "tuxedo") {
      ctx.fillStyle = PALETTE.paperBright;
      ctx.beginPath();
      ctx.ellipse(10, 10, 12, 18, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Head
    const hx = curled ? 20 : 12;
    const hy = curled ? -4 : -32;
    ctx.beginPath();
    ctx.ellipse(hx, hy, 20, 17, 0, 0, Math.PI * 2);
    ctx.fillStyle = coat;
    ctx.fill();
    ctx.stroke();

    // Pointed ears
    ctx.beginPath();
    ctx.moveTo(hx - 14, hy - 10); ctx.lineTo(hx - 18, hy - 30); ctx.lineTo(hx - 3, hy - 15);
    ctx.moveTo(hx + 4, hy - 15); ctx.lineTo(hx + 16, hy - 30); ctx.lineTo(hx + 16, hy - 10);
    ctx.fillStyle = coat;
    ctx.fill();
    ctx.stroke();

    // Calm eyes
    const blink = Math.sin(time * 1.4 + x) > 0.94 || curled;
    if (blink) {
      ctx.strokeStyle = PALETTE.paperBright;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(hx - 6, hy - 2, 4, 0.2, Math.PI - 0.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(hx + 8, hy - 2, 4, 0.2, Math.PI - 0.2);
      ctx.stroke();
    } else {
      ctx.fillStyle = PALETTE.tigerGold;
      ctx.beginPath();
      ctx.ellipse(hx - 6, hy - 2, 4.5, 3.5, 0, 0, Math.PI * 2);
      ctx.ellipse(hx + 8, hy - 2, 4.5, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.ink;
      ctx.fillRect(hx - 7, hy - 5, 2, 6);
      ctx.fillRect(hx + 7, hy - 5, 2, 6);
    }

    // Paws
    if (!curled) {
      ctx.fillStyle = variant === "tuxedo" ? PALETTE.paperBright : coat;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(4, 34, 8, 5, 0, 0, Math.PI * 2);
      ctx.ellipse(18, 34, 8, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  // MAGNIFICENT FULL-GROWN GIANT TIGER!
  // pose: "roar" (Chapter 4 hero reveal) or "lounging" (Chapter 5 happy family cuddle)
  function drawGiantTiger(ctx, cx, cy, scale, opts) {
    const o = opts || {};
    const pose = o.pose || "roar";
    const time = o.time || 0;
    const patterns = o.patterns;
    const breath = Math.sin(time * 2.2) * 4.5;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    if (pose === "roar") {
      // Massive muscular tiger shoulders & torso looming majestically
      ctx.beginPath();
      ctx.moveTo(-250, 190);
      ctx.quadraticCurveTo(-245, -30, -145, -110 - breath * 0.5);
      ctx.quadraticCurveTo(0, -160 - breath, 155, -105 - breath * 0.5);
      ctx.quadraticCurveTo(255, -20, 260, 190);
      ctx.closePath();

      const coatGrad = ctx.createLinearGradient(0, -150, 0, 190);
      coatGrad.addColorStop(0, PALETTE.tigerGold);
      coatGrad.addColorStop(0.5, PALETTE.tigerOrange);
      coatGrad.addColorStop(1, "#c85d0b");
      ctx.fillStyle = coatGrad;
      ctx.fill();

      // White chest mane fluff
      ctx.beginPath();
      ctx.moveTo(-78, 45);
      ctx.quadraticCurveTo(0, 195, 82, 45);
      ctx.quadraticCurveTo(0, 18, -78, 45);
      ctx.closePath();
      ctx.fillStyle = PALETTE.paperBright;
      ctx.fill();

      // Bold sculptural ink tiger stripes across massive shoulders
      ctx.fillStyle = PALETTE.ink;
      const shoulderStripes = [
        [[-228, 30], [-148, 8], [-156, 36], [-234, 58]],
        [[-214, 88], [-126, 68], [-136, 94], [-222, 118]],
        [[-188, -42], [-112, -62], [-124, -36], [-196, -18]],
        [[228, 28], [146, 6], [154, 34], [234, 56]],
        [[214, 86], [126, 66], [136, 92], [222, 116]],
        [[186, -42], [112, -60], [124, -34], [194, -18]]
      ];
      for (let i = 0; i < shoulderStripes.length; i++) {
        tracePoly(ctx, shoulderStripes[i]);
        ctx.fill();
      }

      ctx.beginPath();
      ctx.moveTo(-250, 190);
      ctx.quadraticCurveTo(-245, -30, -145, -110 - breath * 0.5);
      ctx.quadraticCurveTo(0, -160 - breath, 155, -105 - breath * 0.5);
      ctx.quadraticCurveTo(255, -20, 260, 190);
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 6.5;
      ctx.stroke();

      // Enormous Front Paws planted forward
      function drawBigPaw(px, py) {
        ctx.save();
        ctx.translate(px, py);
        ctx.beginPath();
        ctx.ellipse(0, 0, 62, 36, 0, 0, Math.PI * 2);
        ctx.fillStyle = PALETTE.paperBright;
        ctx.fill();
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 5;
        ctx.stroke();
        // Toe dividers
        ctx.beginPath();
        ctx.moveTo(-22, -4); ctx.lineTo(-26, 28);
        ctx.moveTo(0, -6); ctx.lineTo(0, 32);
        ctx.moveTo(22, -4); ctx.lineTo(26, 28);
        ctx.stroke();
        ctx.restore();
      }
      drawBigPaw(-136, 168);
      drawBigPaw(138, 168);

      // =====================================================================
      // ROYAL TIGER HEAD (broad muzzle, cheek ruffs, iconic ink stripes, roar!)
      // =====================================================================
      ctx.save();
      ctx.translate(0, -42 + breath * 0.6);

      // Rounded Tiger Ears with white back spots
      function drawTigerEar(ex, ey, dir) {
        ctx.beginPath();
        ctx.ellipse(ex, ey, 34, 30, dir * 0.35, 0, Math.PI * 2);
        ctx.fillStyle = PALETTE.ink;
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(ex - dir * 4, ey + 4, 21, 18, dir * 0.35, 0, Math.PI * 2);
        ctx.fillStyle = PALETTE.tigerOrange;
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(ex - dir * 5, ey + 6, 11, 10, 0, 0, Math.PI * 2);
        ctx.fillStyle = "#f2c39a";
        ctx.fill();
      }
      drawTigerEar(-98, -108, -1);
      drawTigerEar(98, -108, 1);

      // Wide Flared White Cheek Ruffs
      ctx.beginPath();
      ctx.moveTo(-124, -18);
      ctx.lineTo(-152, 10);
      ctx.lineTo(-132, 32);
      ctx.lineTo(-142, 54);
      ctx.lineTo(-94, 72);
      ctx.lineTo(94, 72);
      ctx.lineTo(142, 54);
      ctx.lineTo(132, 32);
      ctx.lineTo(152, 10);
      ctx.lineTo(124, -18);
      ctx.closePath();
      ctx.fillStyle = PALETTE.paperBright;
      ctx.fill();
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 5;
      ctx.stroke();

      // Main Tiger Skull / Face
      ctx.beginPath();
      ctx.moveTo(-116, -24);
      ctx.quadraticCurveTo(-118, -112, 0, -118);
      ctx.quadraticCurveTo(118, -112, 116, -24);
      ctx.quadraticCurveTo(106, 56, 58, 76);
      ctx.lineTo(-58, 76);
      ctx.quadraticCurveTo(-106, 56, -116, -24);
      ctx.closePath();
      ctx.fillStyle = PALETTE.tigerOrange;
      ctx.fill();
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 5.5;
      ctx.stroke();

      // White Muzzle Pads & Chin
      ctx.fillStyle = PALETTE.paperBright;
      ctx.beginPath();
      ctx.ellipse(-28, 32, 34, 24, -0.15, 0, Math.PI * 2);
      ctx.ellipse(28, 32, 34, 24, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3.5;
      ctx.stroke();

      // Open Playful Roar / Happy Big-Cat Mouth with Fangs!
      const jawOpen = 1 + Math.sin(time * 6) * 0.12;
      ctx.save();
      ctx.translate(0, 42);
      ctx.beginPath();
      ctx.ellipse(0, 14 * jawOpen, 38, 28 * jawOpen, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#2b0d14";
      ctx.fill();
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 4.5;
      ctx.stroke();

      // Pink tongue
      ctx.beginPath();
      ctx.ellipse(0, 26 * jawOpen, 22, 12 * jawOpen, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#e86475";
      ctx.fill();

      // Crisp white tiger fangs
      ctx.fillStyle = PALETTE.paperBright;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.4;
      // Upper fangs
      ctx.beginPath();
      ctx.moveTo(-24, -2); ctx.lineTo(-18, 17); ctx.lineTo(-11, -2); ctx.closePath();
      ctx.moveTo(11, -2); ctx.lineTo(18, 17); ctx.lineTo(24, -2); ctx.closePath();
      // Lower fangs
      ctx.moveTo(-20, 32 * jawOpen); ctx.lineTo(-15, 18 * jawOpen); ctx.lineTo(-10, 32 * jawOpen); ctx.closePath();
      ctx.moveTo(10, 32 * jawOpen); ctx.lineTo(15, 18 * jawOpen); ctx.lineTo(20, 32 * jawOpen); ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Classic Regal Tiger Stripes (Forehead "王" King mark + Cheek bars!)
      ctx.fillStyle = PALETTE.ink;
      // Central crown King stripes
      tracePoly(ctx, [[-12, -112], [12, -112], [5, -62], [-5, -62]]); ctx.fill();
      tracePoly(ctx, [[-52, -96], [52, -96], [42, -84], [-42, -84]]); ctx.fill();
      tracePoly(ctx, [[-44, -74], [44, -74], [32, -64], [-32, -64]]); ctx.fill();
      // Side temple & cheek stripes
      tracePoly(ctx, [[-112, -52], [-56, -42], [-64, -28], [-115, -36]]); ctx.fill();
      tracePoly(ctx, [[112, -52], [56, -42], [64, -28], [115, -36]]); ctx.fill();
      tracePoly(ctx, [[-128, 6], [-72, 12], [-78, 26], [-132, 22]]); ctx.fill();
      tracePoly(ctx, [[128, 6], [72, 12], [78, 26], [132, 22]]); ctx.fill();
      tracePoly(ctx, [[-120, 42], [-70, 42], [-74, 54], [-116, 56]]); ctx.fill();
      tracePoly(ctx, [[120, 42], [70, 42], [74, 54], [116, 56]]); ctx.fill();

      // Bright Amber Glowing Tiger Eyes (warm friendly fierceness!)
      function drawTigerEye(ex, ey, dir) {
        // White upper eyebrow spot
        ctx.fillStyle = PALETTE.paperBright;
        ctx.beginPath();
        ctx.ellipse(ex, ey - 16, 16, 8, dir * -0.2, 0, Math.PI * 2);
        ctx.fill();

        // Eye socket
        ctx.beginPath();
        ctx.ellipse(ex, ey, 20, 13, dir * -0.14, 0, Math.PI * 2);
        ctx.fillStyle = PALETTE.ink;
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(ex, ey, 16, 10, dir * -0.14, 0, Math.PI * 2);
        ctx.fillStyle = PALETTE.tigerGold;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex, ey, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = PALETTE.ink;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex - 3.5, ey - 3, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
      }
      drawTigerEye(-46, -24, -1);
      drawTigerEye(46, -24, 1);

      // Broad Tiger Nose
      ctx.beginPath();
      ctx.moveTo(-24, 6);
      ctx.quadraticCurveTo(0, -2, 24, 6);
      ctx.lineTo(14, 24);
      ctx.quadraticCurveTo(0, 30, -14, 24);
      ctx.closePath();
      ctx.fillStyle = "#d96a6a";
      ctx.fill();
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3.8;
      ctx.stroke();

      // Long Flowing White Whiskers
      ctx.strokeStyle = PALETTE.paperBright;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-42, 26); ctx.quadraticCurveTo(-110, 18, -172, 28);
      ctx.moveTo(-42, 35); ctx.quadraticCurveTo(-112, 36, -176, 52);
      ctx.moveTo(-38, 44); ctx.quadraticCurveTo(-102, 54, -158, 74);
      ctx.moveTo(42, 26); ctx.quadraticCurveTo(110, 18, 172, 28);
      ctx.moveTo(42, 35); ctx.quadraticCurveTo(112, 36, 176, 52);
      ctx.moveTo(38, 44); ctx.quadraticCurveTo(102, 54, 158, 74);
      ctx.stroke();

      ctx.restore(); // end head
    } else {
      // =====================================================================
      // LOUNGING AFFECTIONATE GIANT TIGER (Chapter 5 Happy Family Splash!)
      // =====================================================================
      const tailWag = Math.sin(time * 1.9) * 26;

      // Long thick striped tail swishing lazily to the left
      ctx.save();
      ctx.lineCap = "round";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 28;
      ctx.beginPath();
      ctx.moveTo(-195, 58);
      ctx.bezierCurveTo(-290, 88, -340, 20 + tailWag, -372, -32 + tailWag * 1.2);
      ctx.stroke();
      ctx.strokeStyle = PALETTE.tigerOrange;
      ctx.lineWidth = 19;
      ctx.stroke();
      // Tail stripe rings
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 9;
      ctx.setLineDash([12, 18]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Colossal sprawled tiger torso breathing warmly
      ctx.beginPath();
      ctx.moveTo(-220, 74);
      ctx.quadraticCurveTo(-240, -32, -135, -72 - breath * 0.9);
      ctx.quadraticCurveTo(10, -108 - breath * 1.2, 148, -58 - breath * 0.5);
      ctx.quadraticCurveTo(212, -24, 204, 68);
      ctx.quadraticCurveTo(12, 102, -220, 74);
      ctx.closePath();

      const bodyG = ctx.createLinearGradient(0, -105, 0, 95);
      bodyG.addColorStop(0, PALETTE.tigerGold);
      bodyG.addColorStop(0.55, PALETTE.tigerOrange);
      bodyG.addColorStop(1, "#cc610c");
      ctx.fillStyle = bodyG;
      ctx.fill();

      // White soft belly edge
      ctx.beginPath();
      ctx.ellipse(-20, 68, 170, 26, 0, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.paperBright;
      ctx.fill();

      // Crisp bold black body stripes following the curve of the giant back
      ctx.fillStyle = PALETTE.ink;
      const backStripes = [-168, -124, -78, -32, 16, 64, 110];
      for (let i = 0; i < backStripes.length; i++) {
        const sx = backStripes[i];
        const hTop = -68 - Math.cos(sx / 140) * 26 - breath * 0.8;
        ctx.beginPath();
        ctx.moveTo(sx - 10, hTop);
        ctx.lineTo(sx + 10, hTop);
        ctx.quadraticCurveTo(sx + 4, 8, sx - 6, 48);
        ctx.quadraticCurveTo(sx - 18, 6, sx - 10, hTop);
        ctx.closePath();
        ctx.fill();
      }

      if (patterns && patterns.toneAmber) {
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = patterns.toneAmber;
        ctx.fill();
        ctx.restore();
      }

      // Outer body contour
      ctx.beginPath();
      ctx.moveTo(-220, 74);
      ctx.quadraticCurveTo(-240, -32, -135, -72 - breath * 0.9);
      ctx.quadraticCurveTo(10, -108 - breath * 1.2, 148, -58 - breath * 0.5);
      ctx.quadraticCurveTo(212, -24, 204, 68);
      ctx.quadraticCurveTo(12, 102, -220, 74);
      ctx.closePath();
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 5.5;
      ctx.stroke();

      // Huge resting forepaws tucked affectionately forward
      ctx.fillStyle = PALETTE.paperBright;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.ellipse(152, 76, 52, 26, 0.12, 0, Math.PI * 2);
      ctx.ellipse(236, 72, 48, 24, -0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Happy Resting Giant Tiger Head (eyes closed in pure purring bliss!)
      ctx.save();
      ctx.translate(182, -12 + breath * 0.4);

      // Ears relaxed
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.ellipse(-54, -68, 24, 20, -0.4, 0, Math.PI * 2);
      ctx.ellipse(54, -68, 24, 20, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.tigerOrange;
      ctx.beginPath();
      ctx.ellipse(-52, -66, 14, 12, -0.4, 0, Math.PI * 2);
      ctx.ellipse(52, -66, 14, 12, 0.4, 0, Math.PI * 2);
      ctx.fill();

      // Fluffy cheek ruffs
      ctx.fillStyle = PALETTE.paperBright;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.ellipse(0, 12, 92, 60, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Main tiger head
      ctx.fillStyle = PALETTE.tigerOrange;
      ctx.beginPath();
      ctx.ellipse(0, -10, 76, 66, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // White muzzle & happy chin
      ctx.fillStyle = PALETTE.paperBright;
      ctx.beginPath();
      ctx.ellipse(-20, 20, 26, 18, -0.1, 0, Math.PI * 2);
      ctx.ellipse(20, 20, 26, 18, 0.1, 0, Math.PI * 2);
      ctx.fill();

      // Forehead stripes
      ctx.fillStyle = PALETTE.ink;
      tracePoly(ctx, [[-8, -72], [8, -72], [4, -36], [-4, -36]]); ctx.fill();
      tracePoly(ctx, [[-34, -56], [34, -56], [28, -46], [-28, -46]]); ctx.fill();
      tracePoly(ctx, [[-74, -14], [-42, -8], [-46, 2], [-76, -2]]); ctx.fill();
      tracePoly(ctx, [[74, -14], [42, -8], [46, 2], [76, -2]]); ctx.fill();

      // Blissful happy-closed curved eyes (`^  ^`)
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(-30, -8, 16, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(30, -8, 16, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();

      // Warm nose & content cat smile `:3`
      ctx.fillStyle = "#d96a6a";
      ctx.beginPath();
      ctx.moveTo(-16, 4);
      ctx.lineTo(16, 4);
      ctx.lineTo(0, 19);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-22, 24);
      ctx.quadraticCurveTo(-11, 34, 0, 22);
      ctx.quadraticCurveTo(11, 34, 22, 24);
      ctx.stroke();

      // Whiskers
      ctx.strokeStyle = PALETTE.paperBright;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-36, 16); ctx.lineTo(-102, 12);
      ctx.moveTo(-34, 24); ctx.lineTo(-98, 30);
      ctx.moveTo(36, 16); ctx.lineTo(102, 12);
      ctx.moveTo(34, 24); ctx.lineTo(98, 30);
      ctx.stroke();

      ctx.restore(); // end lounging head
    }

    ctx.restore();
  }

  window.MangaDraw = {
    PALETTE,
    clamp,
    lerp,
    smoothstep,
    easeOutBack,
    easeOutCubic,
    hash,
    createPatterns,
    getPolyBounds,
    tracePoly,
    drawPanel,
    drawSpeedLines,
    drawRadialSpeedLines,
    drawImpactFrame,
    drawMangaSFX,
    drawSpeechBubble,
    drawCaptionBox,
    drawRain,
    drawPetals,
    drawSmokeCloud,
    drawMPSWheel,
    drawMPSFront34,
    drawMPSRear34,
    drawMPSSideProfile,
    drawMPSGauges,
    drawGothGirl,
    drawGuy,
    drawKitten,
    drawHouseCat,
    drawGiantTiger
  };
})();
