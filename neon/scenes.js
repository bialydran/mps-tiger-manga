(function () {
  "use strict";

  const D = window.MangaDraw;
  const P = D.PALETTE;

  const TOTAL_DURATION = 54.0;

  const CHAPTERS = [
    { id: 0, code: "01", title: "TOUGE NIGHT", start: 0.0, end: 11.5 },
    { id: 1, code: "02", title: "ROADSIDE", start: 11.5, end: 21.5 },
    { id: 2, code: "03", title: "RUSH TO THE VET", start: 21.5, end: 32.0 },
    { id: 3, code: "04", title: "YEARS LATER", start: 32.0, end: 43.0 },
    { id: 4, code: "05", title: "HOME TOGETHER", start: 43.0, end: 54.0 }
  ];

  function getChapterAt(t) {
    for (let i = CHAPTERS.length - 1; i >= 0; i--) {
      if (t >= CHAPTERS[i].start) return CHAPTERS[i];
    }
    return CHAPTERS[0];
  }

  // Subtle textured manga paper page backdrop (visible in gutters between panels)
  function drawMangaPageBg(ctx, w, h, patterns, warmMix) {
    ctx.fillStyle = warmMix > 0.5 ? "#f5ecdc" : P.paper;
    ctx.fillRect(0, 0, w, h);
    if (patterns && patterns.toneLight) {
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = patterns.toneLight;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  // Helper: mountain night ridge + crescent moon + distant city sparkles
  function drawMountainNightBg(ctx, b, time, patterns, scrollSpeed) {
    const grad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
    grad.addColorStop(0, "#0b0d14");
    grad.addColorStop(0.55, "#1d2230");
    grad.addColorStop(1, "#32384a");
    ctx.fillStyle = grad;
    ctx.fillRect(b.x, b.y, b.w, b.h);

    if (patterns && patterns.toneDark) {
      ctx.save();
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = patterns.toneDark;
      ctx.fillRect(b.x, b.y, b.w, b.h * 0.65);
      ctx.restore();
    }

    // Crisp manga crescent moon
    const mx = b.x + b.w * 0.84;
    const my = b.y + b.h * 0.24;
    ctx.save();
    ctx.fillStyle = P.paperBright;
    ctx.beginPath();
    ctx.arc(mx, my, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#111520";
    ctx.beginPath();
    ctx.arc(mx + 10, my - 5, 23, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Distant scrolling mountain peaks
    const shift = (time * (scrollSpeed || 40)) % 420;
    ctx.fillStyle = "#12151e";
    ctx.beginPath();
    ctx.moveTo(b.x - 20, b.y + b.h);
    for (let x = b.x - 420; x <= b.x + b.w + 420; x += 140) {
      const idx = Math.round(x / 140);
      const peakH = b.h * (0.34 + D.hash(idx * 11.7) * 0.24);
      ctx.lineTo(x - shift, b.y + b.h - peakH);
    }
    ctx.lineTo(b.x + b.w + 40, b.y + b.h);
    ctx.closePath();
    ctx.fill();

    // Distant valley city glow dots
    ctx.fillStyle = "rgba(255, 224, 150, 0.55)";
    for (let i = 0; i < 28; i++) {
      const lx = b.x + ((D.hash(i * 19.1) * b.w - shift * 0.4) % b.w + b.w) % b.w;
      const ly = b.y + b.h * (0.52 + D.hash(i * 37.3) * 0.14);
      const twinkle = 0.45 + 0.55 * Math.sin(time * 4 + i * 2.1);
      ctx.globalAlpha = twinkle * 0.7;
      ctx.fillRect(lx, ly, 3.2, 2.2);
    }
    ctx.globalAlpha = 1;
  }

  // =========================================================================
  // CHAPTER 1 (0.0s – 11.5s): TOUGE NIGHT — Mazda 3 MPS & Goth Girl
  // =========================================================================
  function renderChapter1(ctx, t, patterns) {
    const W = 1920, H = 1080;
    drawMangaPageBg(ctx, W, H, patterns, 0);

    // Subtle dynamic camera framing across the 4-panel spread
    let camX = 0, camY = 0, camZoom = 1.0;
    if (t < 2.55) {
      const k = D.smoothstep(t / 2.55);
      camZoom = D.lerp(1.06, 1.01, k);
      camY = D.lerp(180, 60, k);
    } else if (t < 4.45) {
      const k = D.smoothstep((t - 2.55) / 1.9);
      camZoom = D.lerp(1.01, 1.03, k);
      camX = D.lerp(0, 38, k);
      camY = D.lerp(60, 12, k);
    } else if (t < 7.35) {
      const k = D.smoothstep((t - 4.45) / 2.9);
      camZoom = D.lerp(1.03, 1.02, k);
      camX = D.lerp(38, -28, k);
      camY = D.lerp(12, 0, k);
    } else {
      const k = D.smoothstep((t - 7.35) / 4.15);
      camZoom = D.lerp(1.02, 1.06, k);
      camX = D.lerp(-28, 0, k);
      camY = D.lerp(0, -56, k);
    }

    ctx.save();
    ctx.translate(W * 0.5 + camX, H * 0.5 + camY);
    ctx.scale(camZoom, camZoom);
    ctx.translate(-W * 0.5, -H * 0.5);

    // -----------------------------------------------------------------------
    // PANEL 1: Top Wide Mountain Switchback — MPS Drifting Around Hairpin
    // -----------------------------------------------------------------------
    const p1 = [[36, 26], [1884, 26], [1884, 294], [36, 336]];
    D.drawPanel(ctx, p1, { reveal: D.clamp((t + 0.2) / 0.45, 0, 1), anim: "slam", doubleRim: true }, (c, b) => {
      drawMountainNightBg(c, b, t, patterns, 65);

      // Sweeping touge switchback asphalt road
      c.beginPath();
      c.moveTo(b.x - 20, b.y + b.h + 10);
      c.quadraticCurveTo(b.x + b.w * 0.44, b.y + b.h * 0.46, b.x + b.w + 20, b.y + b.h * 0.68);
      c.lineTo(b.x + b.w + 20, b.y + b.h + 20);
      c.closePath();
      c.fillStyle = "#20232d";
      c.fill();
      c.strokeStyle = P.paper;
      c.lineWidth = 3.5;
      c.stroke();

      // Animated dashed center lane markers rushing past
      c.save();
      c.strokeStyle = P.amber;
      c.lineWidth = 4;
      c.setLineDash([34, 34]);
      c.lineDashOffset = t * 520;
      c.beginPath();
      c.moveTo(b.x - 20, b.y + b.h * 0.94);
      c.quadraticCurveTo(b.x + b.w * 0.48, b.y + b.h * 0.62, b.x + b.w + 20, b.y + b.h * 0.85);
      c.stroke();
      c.setLineDash([]);
      c.restore();

      // Passing guardrail posts
      c.strokeStyle = P.paper;
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(b.x - 10, b.y + b.h * 0.88);
      c.quadraticCurveTo(b.x + b.w * 0.44, b.y + b.h * 0.42, b.x + b.w + 10, b.y + b.h * 0.64);
      c.stroke();

      // Glowing crimson taillight motion ribbons trailing behind the MPS
      const carX = b.x + 1120 + Math.sin(t * 1.4) * 55;
      const carY = b.y + 218 + Math.sin(t * 2.8) * 4;
      c.save();
      c.strokeStyle = P.redGlow;
      c.lineWidth = 7;
      c.shadowColor = P.redGlow;
      c.shadowBlur = 18;
      c.beginPath();
      c.moveTo(carX + 120, carY - 2);
      c.quadraticCurveTo(carX + 420, carY + 34, b.x + b.w + 40, carY + 72);
      c.stroke();
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(carX + 145, carY - 12);
      c.quadraticCurveTo(carX + 450, carY + 18, b.x + b.w + 40, carY + 48);
      c.stroke();
      c.restore();

      // Tire smoke puffs behind rear tires
      D.drawSmokeCloud(c, carX + 105, carY + 60, 42, t, 1.3, 0.72);
      D.drawSmokeCloud(c, carX + 185, carY + 68, 36, t, 4.7, 0.55);

      // Mazda 3 MPS Rear 3/4 carving the bend!
      const popPulse = Math.sin(t * 4.5) > 0.82 ? 1.0 : 0.0;
      D.drawMPSRear34(c, carX, carY, 0.72, {
        wheelSpin: -t * 24,
        brakeIntensity: 0.75 + Math.sin(t * 3) * 0.25,
        backfire: popPulse,
        patterns: patterns
      });

      // Dynamic manga speed lines
      D.drawSpeedLines(c, b, -0.1, 34, t, P.paperBright, 0.35);

      // Chapter 1 Opening Manga Title Stamp inside Panel 1 left!
      const titlePop = D.easeOutBack(D.clamp(t / 0.65, 0, 1));
      c.save();
      c.translate(b.x + 310, b.y + 130);
      c.scale(titlePop, titlePop);
      // Black ink slash bar behind title
      c.fillStyle = P.ink;
      c.beginPath();
      c.moveTo(-250, -68);
      c.lineTo(275, -80);
      c.lineTo(248, 42);
      c.lineTo(-260, 52);
      c.closePath();
      c.fill();
      c.strokeStyle = P.paperBright;
      c.lineWidth = 3;
      c.stroke();

      c.fillStyle = P.paperBright;
      c.font = "900 italic 66px 'Impact', 'Arial Black', sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("TOUGE TIGER", 0, -24);

      c.fillStyle = P.redGlow;
      c.font = "900 22px 'Yu Gothic', 'Meiryo', sans-serif";
      c.fillText("峠の虎  //  MAZDA 3 MPS", 0, 24);
      c.restore();
    });

    // -----------------------------------------------------------------------
    // PANEL 2: Mid-Left — Glowing MPS RPM & Turbo Boost Gauges (STU-TU-TU!)
    // -----------------------------------------------------------------------
    const p2Rev = D.clamp((t - 2.55) / 0.42, 0, 1);
    const p2 = [[36, 358], [842, 336], [784, 628], [36, 646]];
    D.drawPanel(ctx, p2, { reveal: p2Rev, anim: "slide-right", bg: "#0d0f15", doubleRim: true }, (c, b) => {
      const local = Math.max(0, t - 2.55);
      // Radial focus burst behind gauges
      D.drawRadialSpeedLines(c, b.cx, b.cy, 150, 520, 48, t, "rgba(230,36,54,0.34)", 0.8);
      D.drawRadialSpeedLines(c, b.cx, b.cy, 180, 520, 32, t + 0.5, P.paperBright, 0.25);

      // RPM surges high then dips on shift with turbo boost flutter!
      const flutter = local > 0.9 ? Math.sin(local * 44) * 0.14 * Math.exp(-(local - 0.9) * 1.4) : 0;
      const rpm = 0.72 + Math.sin(local * 2.4) * 0.19;
      const boost = D.clamp(0.84 + Math.sin(local * 2.4) * 0.14 + flutter, 0.15, 0.98);

      D.drawMPSGauges(c, b.cx - 10, b.cy + 8, 1.18, {
        rpmNorm: rpm,
        boostNorm: boost
      });

      // Turbo heat/pressure accent pulse
      if (local > 0.75 && local < 2.2) {
        c.fillStyle = "rgba(245, 146, 34, 0.12)";
        c.fillRect(b.x, b.y, b.w, b.h);
      }
    });

    // -----------------------------------------------------------------------
    // PANEL 3: Mid-Right — Cockpit Interior: Young Guy & Stylish Goth Girl!
    // -----------------------------------------------------------------------
    const p3Rev = D.clamp((t - 4.45) / 0.45, 0, 1);
    const p3 = [[866, 334], [1884, 316], [1884, 650], [808, 628]];
    D.drawPanel(ctx, p3, { reveal: p3Rev, anim: "slide-left", bg: "#131620", doubleRim: true }, (c, b) => {
      // Passing night pines & mountain lights rushing past rear/side windows
      c.fillStyle = "#171c28";
      c.fillRect(b.x, b.y, b.w, b.h);

      // Passing streetlight beams sweeping horizontally across the cabin!
      const lightSweep = ((t * 580) % (b.w + 480)) - 240;
      const lg = c.createLinearGradient(b.x + lightSweep - 120, b.y, b.x + lightSweep + 120, b.y);
      lg.addColorStop(0, "rgba(255,244,200,0)");
      lg.addColorStop(0.5, "rgba(255,244,200,0.22)");
      lg.addColorStop(1, "rgba(255,244,200,0)");
      c.fillStyle = lg;
      c.fillRect(b.x, b.y, b.w, b.h);

      // Passing dark pine silhouettes in window
      const treeShift = (t * 460) % 180;
      c.fillStyle = "#0b0d13";
      for (let tx = b.x - 180; tx < b.x + b.w + 180; tx += 180) {
        const px = tx - treeShift;
        c.beginPath();
        c.moveTo(px, b.y + 200);
        c.lineTo(px + 42, b.y + 52);
        c.lineTo(px + 84, b.y + 200);
        c.closePath();
        c.fill();
      }

      // Car Roofline & Rearview Mirror Frame
      c.fillStyle = P.ink;
      c.fillRect(b.x, b.y, b.w, 34);
      c.fillRect(b.cx - 56, b.y + 34, 112, 26);
      c.strokeStyle = P.paper;
      c.lineWidth = 2;
      c.strokeRect(b.cx - 54, b.y + 36, 108, 22);

      // MPS Sport Bucket Seat Bolsters behind both characters
      function drawBucketSeat(sx, sy) {
        c.fillStyle = "#1d202b";
        c.strokeStyle = P.ink;
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(sx - 108, sy + 165);
        c.quadraticCurveTo(sx - 118, sy - 40, sx - 62, sy - 92);
        c.quadraticCurveTo(sx, sy - 114, sx + 62, sy - 92);
        c.quadraticCurveTo(sx + 118, sy - 40, sx + 108, sy + 165);
        c.closePath();
        c.fill();
        c.stroke();
        // Signature crimson MPS seat stitching accents
        c.strokeStyle = P.red;
        c.lineWidth = 2.5;
        c.beginPath();
        c.moveTo(sx - 78, sy + 140); c.lineTo(sx - 68, sy - 42);
        c.moveTo(sx + 78, sy + 140); c.lineTo(sx + 68, sy - 42);
        c.stroke();
      }
      drawBucketSeat(b.x + 280, b.y + 190);
      drawBucketSeat(b.x + 735, b.y + 190);

      // Young Guy (Driver - left seat) with subtle cornering body lean!
      const lean = Math.sin(t * 2.2) * 5;
      D.drawGuy(c, b.x + 280 + lean, b.y + 188, 1.18, {
        expr: "focused",
        outfit: "bomber",
        time: t,
        facing: 1
      });

      // Sporty 3-spoke MPS Steering Wheel & Driver Hands
      c.save();
      c.translate(b.x + 280 + lean * 0.5, b.y + 288);
      c.rotate(Math.sin(t * 2.2) * 0.28);
      c.strokeStyle = P.ink;
      c.lineWidth = 18;
      c.beginPath();
      c.arc(0, 0, 74, 0, Math.PI * 2);
      c.stroke();
      c.strokeStyle = "#343947";
      c.lineWidth = 10;
      c.stroke();
      // Red 12-o'clock motorsport marker
      c.strokeStyle = P.redGlow;
      c.lineWidth = 10;
      c.beginPath();
      c.arc(0, 0, 74, -Math.PI * 0.56, -Math.PI * 0.44);
      c.stroke();
      // Spokes
      c.strokeStyle = "#5b6273";
      c.lineWidth = 12;
      c.beginPath();
      c.moveTo(-66, 0); c.lineTo(66, 0);
      c.moveTo(0, 0); c.lineTo(0, 68);
      c.stroke();
      c.restore();

      // Stylish Attractive Goth Girl (Passenger - right seat!)
      D.drawGothGirl(c, b.x + 735 + lean * 1.1, b.y + 186, 1.22, {
        expr: "smirk",
        outfit: "leather",
        time: t,
        wind: 0.75,
        facing: -1
      });

      // Subtle cockpit motion streaks
      D.drawSpeedLines(c, b, -0.05, 16, t, P.paperBright, 0.22);
    });

    // -----------------------------------------------------------------------
    // PANEL 4: Bottom-Full Hero Front 3/4 Mazda 3 MPS Roaring Out of Bend!
    // -----------------------------------------------------------------------
    const p4Rev = D.clamp((t - 7.35) / 0.48, 0, 1);
    const p4 = [[36, 668], [1884, 672], [1884, 974], [36, 974]];
    D.drawPanel(ctx, p4, { reveal: p4Rev, anim: "slide-up", bg: "#11141d", doubleRim: true }, (c, b) => {
      const local = Math.max(0, t - 7.35);
      drawMountainNightBg(c, b, t, patterns, 110);

      // Sweeping touge mountain bend asphalt rushing forward
      c.beginPath();
      c.moveTo(b.x - 20, b.y + b.h + 10);
      c.lineTo(b.x + b.w * 0.16, b.y + 68);
      c.lineTo(b.x + b.w + 20, b.y + 110);
      c.lineTo(b.x + b.w + 20, b.y + b.h + 20);
      c.closePath();
      c.fillStyle = "#1c1f28";
      c.fill();

      // Speeding asphalt streaks
      D.drawSpeedLines(c, b, 0.12, 46, t, P.paperBright, 0.32);

      // Guardrail along mountain cliff on right
      c.strokeStyle = P.paper;
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(b.x + b.w * 0.65, b.y + 88);
      c.lineTo(b.x + b.w + 20, b.y + 150);
      c.stroke();

      // Hero Mazda 3 MPS Front 3/4 surging smoothly toward camera!
      const surge = D.smoothstep(D.clamp(local / 3.8, 0, 1));
      const mpsScale = D.lerp(1.02, 1.24, surge);
      const mpsX = D.lerp(b.cx + 120, b.cx - 40, surge);
      const mpsY = b.y + 168 + Math.sin(t * 9) * 2.2;

      // Radial action focus lines centered on the surging hood scoop!
      D.drawRadialSpeedLines(c, mpsX - 40, mpsY - 10, 260, 1100, 56, t, P.paperBright, 0.24);

      D.drawMPSFront34(c, mpsX, mpsY, mpsScale, {
        wheelSpin: -t * 32,
        brakeGlow: 0.35,
        beams: 1.0,
        patterns: patterns
      });

      // Swirling autumn/night mountain leaves whipped up by the front splitter
      D.drawPetals(c, b, t * 2.4, 14, P.paper, P.red);
    });

    // -----------------------------------------------------------------------
    // OVERLAPPING MANGA SFX & SPEECH BUBBLES (Breaking Panel Gutters!)
    // -----------------------------------------------------------------------
    if (t > 0.4) {
      const s = D.easeOutBack(D.clamp((t - 0.4) / 0.35, 0, 1));
      D.drawMangaSFX(ctx, "VROOOM!!", 1620, 110, {
        size: 62, rot: -0.09, fill: P.paperBright, accent: P.redGlow, stroke: P.ink,
        kana: "ブォォン!!", kanaFill: P.paperBright, shake: 4, time: t, scale: s
      });
    }

    if (t > 2.8) {
      const s = D.easeOutBack(D.clamp((t - 2.8) / 0.32, 0, 1));
      D.drawMangaSFX(ctx, "STU-TU-TU!", 685, 354, {
        size: 52, rot: -0.14, fill: P.paperBright, accent: P.amber, stroke: P.ink,
        kana: "パシュゥゥ!", kanaFill: P.amber, shake: 5, time: t, scale: s
      });
    }

    if (t > 5.05) {
      const s = D.easeOutBack(D.clamp((t - 5.05) / 0.3, 0, 1));
      D.drawSpeechBubble(ctx, 1650, 388, 320, 108, ["Faster.", "Take the next hairpin!"], {
        scale: s, fontSize: 22, bold: true, tailX: 1565, tailY: 465
      });
    }

    if (t > 7.75) {
      const s = D.easeOutBack(D.clamp((t - 7.75) / 0.32, 0, 1));
      D.drawMangaSFX(ctx, "WOOOSH!!", 315, 780, {
        size: 68, rot: -0.08, fill: P.paperBright, stroke: P.ink, halo: P.red,
        kana: "ゴォォォ!!", kanaFill: P.paperBright, shake: 5, time: t, scale: s
      });
    }

    ctx.restore();
  }

  // =========================================================================
  // CHAPTER 2 (11.5s – 21.5s): ROADSIDE DISCOVERY & DRAMATIC BRAKE LOCKUP
  // =========================================================================
  function renderChapter2(ctx, t, patterns) {
    const W = 1920, H = 1080;
    const lt = t - 11.5; // 0..10.0s

    // High-contrast B&W Manga IMPACT FRAME right as brakes lock up!
    if (lt >= 4.05 && lt < 4.42) {
      D.drawImpactFrame(ctx, W, H, (lt - 4.05) / 0.37, P.redGlow);
      D.drawMangaSFX(ctx, "STOP!!", W * 0.5, H * 0.48, {
        size: 138, rot: -0.07, fill: P.paperBright, accent: P.redGlow, stroke: P.ink,
        kana: "キュッ!!", shake: 12, time: t
      });
      return;
    }

    drawMangaPageBg(ctx, W, H, patterns, 0);

    // -----------------------------------------------------------------------
    // PANEL 1: Top-Left Wide — Headlights Reveal Huddled Kittens by Guardrail!
    // -----------------------------------------------------------------------
    const p1 = [[36, 26], [1234, 26], [1166, 474], [36, 496]];
    D.drawPanel(ctx, p1, { reveal: D.clamp(lt / 0.42, 0, 1), anim: "slam", bg: "#0c0e14", doubleRim: true }, (c, b) => {
      // Dark rainy mountain roadside & forest wall
      c.fillStyle = "#0b0d13";
      c.fillRect(b.x, b.y, b.w, b.h);

      // Wet mountain asphalt & shoulder gravel
      c.fillStyle = "#1c202a";
      c.fillRect(b.x, b.y + 275, b.w, b.h - 275);

      // Corrugated steel mountain guardrail curving across mid-ground
      c.fillStyle = "#525866";
      c.strokeStyle = P.ink;
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(b.x - 10, b.y + 210);
      c.quadraticCurveTo(b.x + b.w * 0.52, b.y + 172, b.x + b.w + 20, b.y + 205);
      c.lineTo(b.x + b.w + 20, b.y + 260);
      c.quadraticCurveTo(b.x + b.w * 0.52, b.y + 228, b.x - 10, b.y + 266);
      c.closePath();
      c.fill();
      c.stroke();

      // Guardrail posts & red/white reflector chevrons
      for (let gx = b.x + 90; gx < b.x + b.w; gx += 175) {
        c.fillStyle = "#2b303c";
        c.fillRect(gx, b.y + 235, 16, 68);
        c.fillStyle = P.red;
        c.fillRect(gx - 2, b.y + 205, 20, 12);
      }

      // Sweeping Headlight Beam Cone discovering the kittens!
      const sweep = D.smoothstep(D.clamp(lt / 1.15, 0, 1));
      const spotX = D.lerp(b.x + 260, b.x + 740, sweep);
      const spotY = b.y + 340;

      c.save();
      const beamGrad = c.createRadialGradient(spotX, spotY, 20, spotX, spotY, 440);
      beamGrad.addColorStop(0, "rgba(255, 248, 214, 0.85)");
      beamGrad.addColorStop(0.55, "rgba(255, 244, 200, 0.34)");
      beamGrad.addColorStop(1, "rgba(255, 244, 200, 0)");
      c.fillStyle = beamGrad;
      c.beginPath();
      c.moveTo(b.x - 60, b.y + 120);
      c.lineTo(spotX + 410, spotY - 120);
      c.lineTo(spotX + 360, spotY + 190);
      c.lineTo(b.x - 60, b.y + 380);
      c.closePath();
      c.fill();
      c.restore();

      // Ground puddle reflections under the kittens
      c.fillStyle = "rgba(255, 246, 209, 0.22)";
      c.beginPath();
      c.ellipse(b.x + 710, b.y + 392, 195, 28, 0, 0, Math.PI * 2);
      c.fill();

      // THREE TINY SHIVERING KITTENS huddled by the guardrail!
      // Tuxedo kitten (left)
      D.drawKitten(c, b.x + 610, b.y + 350, 1.38, {
        variant: "tuxedo", shiver: true, time: t, facing: 1
      });
      // Calico kitten (right-back)
      D.drawKitten(c, b.x + 812, b.y + 344, 1.32, {
        variant: "calico", shiver: true, time: t + 0.5, facing: -1
      });
      // HERO STRIPED ORANGE TIGER-KITTEN front and center with big glowing amber eyes!
      D.drawKitten(c, b.x + 712, b.y + 366, 1.62, {
        variant: "tiger", shiver: true, mewing: Math.sin(t * 3.5) > 0.25, time: t + 0.2, facing: -1
      });

      // Rain sparkling in the headlights
      D.drawRain(c, b, t, 64, -0.24, "rgba(255,248,220,0.48)");

      // Subtle manga halftone shadow vignette on left edge
      if (patterns && patterns.toneDark) {
        c.fillStyle = patterns.toneDark;
        c.fillRect(b.x, b.y, 190, b.h);
      }
    });

    // -----------------------------------------------------------------------
    // PANEL 2A & 2B: Top-Right Split Reaction Cut-Ins (Guy + Goth Girl!)
    // -----------------------------------------------------------------------
    const p2aRev = D.clamp((lt - 2.45) / 0.28, 0, 1);
    const p2a = [[1256, 26], [1884, 26], [1884, 236], [1220, 254]];
    D.drawPanel(ctx, p2a, { reveal: p2aRev, anim: "slide-left", bg: P.paperBright }, (c, b) => {
      D.drawRadialSpeedLines(c, b.x + 250, b.cy, 85, 520, 44, t, P.ink, 0.72);
      D.drawGuy(c, b.x + 245, b.cy + 44, 1.68, {
        expr: "alarm", outfit: "bomber", time: t, facing: 1
      });
      D.drawSpeechBubble(c, b.x + 485, b.cy - 10, 220, 96, ["WAIT—!!"], {
        shout: true, fontSize: 30, bold: true
      });
    });

    const p2bRev = D.clamp((lt - 3.0) / 0.28, 0, 1);
    const p2b = [[1216, 276], [1884, 258], [1884, 470], [1186, 474]];
    D.drawPanel(ctx, p2b, { reveal: p2bRev, anim: "slide-left", bg: P.paperBright }, (c, b) => {
      D.drawRadialSpeedLines(c, b.x + 255, b.cy, 85, 520, 44, t + 1, P.ink, 0.72);
      D.drawGothGirl(c, b.x + 250, b.cy + 42, 1.64, {
        expr: "gasp", outfit: "leather", time: t, wind: 0.4, facing: 1
      });
      D.drawSpeechBubble(c, b.x + 492, b.cy + 4, 236, 108, ["KITTENS!!", "STOP!!"], {
        shout: true, fontSize: 25, bold: true
      });
    });

    // -----------------------------------------------------------------------
    // PANEL 3: Bottom-Full Dramatic Emergency Brake Lockup & Tire Smoke!
    // -----------------------------------------------------------------------
    const p3Rev = D.clamp((lt - 4.42) / 0.35, 0, 1);
    const skidT = Math.max(0, lt - 4.42);
    const shakeMag = skidT > 0 && skidT < 2.2 ? (1 - skidT / 2.2) * 14 : 0;
    const sx = shakeMag ? (D.hash(Math.floor(t * 40) * 3.1) - 0.5) * shakeMag : 0;
    const sy = shakeMag ? (D.hash(Math.floor(t * 40) * 7.9) - 0.5) * shakeMag : 0;

    const p3 = [[36, 516], [1884, 492], [1884, 974], [36, 974]];
    D.drawPanel(ctx, p3, { reveal: p3Rev, anim: "slam", shakeX: sx, shakeY: sy, bg: "#12151f", doubleRim: true }, (c, b) => {
      drawMountainNightBg(c, b, t, patterns, 10);

      // Wet dark touge asphalt
      c.fillStyle = "#1d202b";
      c.fillRect(b.x, b.y + 245, b.w, b.h - 245);

      // Guardrail behind the road
      c.fillStyle = "#4c5260";
      c.fillRect(b.x, b.y + 204, b.w, 26);
      c.strokeStyle = P.ink;
      c.lineWidth = 3.5;
      c.strokeRect(b.x, b.y + 204, b.w, 26);

      // Deceleration curve: car skids hard from left and halts safely before the kittens!
      const stopEase = D.easeOutCubic(D.clamp(skidT / 2.6, 0, 1));
      const carX = D.lerp(b.x + 360, b.x + 890, stopEase);
      const carY = b.y + 302;
      const pitch = (1 - stopEase) * 0.085 + 0.015; // heavy front nose dive under hard braking!

      // Black rubber skid marks burning behind the locked wheels!
      c.strokeStyle = "#08090d";
      c.lineWidth = 18;
      c.beginPath();
      c.moveTo(b.x - 20, carY + 128);
      c.lineTo(carX + 195, carY + 128);
      c.moveTo(b.x - 20, carY + 114);
      c.lineTo(carX - 210, carY + 114);
      c.stroke();

      // Blazing crimson brake-light streaks trailing behind the hatch
      const streakAlpha = D.clamp(1.2 - stopEase * 0.7, 0.25, 1);
      c.save();
      c.globalAlpha = streakAlpha;
      c.strokeStyle = P.redGlow;
      c.lineWidth = 14;
      c.shadowColor = P.redGlow;
      c.shadowBlur = 26;
      c.beginPath();
      c.moveTo(b.x - 20, carY - 14);
      c.lineTo(carX - 310, carY - 14);
      c.stroke();
      c.restore();

      // Intense horizontal manga speed lines while skidding
      if (stopEase < 0.92) {
        D.drawSpeedLines(c, b, 0, 48, t, P.paperBright, (1 - stopEase) * 0.55);
      }

      // Billowing tire smoke clouds behind the front & rear tires!
      const smokeGrow = D.clamp(skidT / 1.4, 0.2, 1);
      for (let i = 0; i < 6; i++) {
        const puffX = carX - 280 - i * 85 + (1 - stopEase) * 120;
        const puffY = carY + 95 - i * 14 - Math.sin(t * 3 + i) * 10;
        D.drawSmokeCloud(c, puffX, puffY, (42 + i * 9) * smokeGrow, t, i * 2.1, 0.85 - i * 0.08);
      }

      // Mazda 3 MPS Side Profile nose-diving with glowing RED BRAKE CALIPERS!
      D.drawMPSSideProfile(c, carX, carY, 1.24, {
        facing: 1,
        pitch: pitch,
        wheelSpin: stopEase < 0.75 ? -skidT * 4 : -3, // wheels lock up!
        brakeGlow: 1.0,
        beams: 1.0,
        patterns: patterns
      });

      // Front locked tire heavy smoke burst
      D.drawSmokeCloud(c, carX + 210, carY + 105, 58 * smokeGrow, t, 8.4, 0.92);
      D.drawSmokeCloud(c, carX + 145, carY + 122, 46 * smokeGrow, t, 3.2, 0.86);

      // The three tiny kittens safely illuminated inches ahead on the right!
      D.drawKitten(c, b.x + 1575, b.y + 392, 1.15, { variant: "tuxedo", shiver: true, time: t, facing: -1 });
      D.drawKitten(c, b.x + 1650, b.y + 402, 1.32, { variant: "tiger", shiver: true, time: t + 0.3, facing: -1 });
      D.drawKitten(c, b.x + 1735, b.y + 394, 1.12, { variant: "calico", shiver: true, time: t + 0.7, facing: -1 });

      // Rain pouring through headlights
      D.drawRain(c, b, t, 75, -0.25, "rgba(244,240,230,0.42)");
    });

    // Overlapping Manga SFX across Chapter 2
    if (lt > 1.0 && lt < 4.05) {
      const s = D.easeOutBack(D.clamp((lt - 1.0) / 0.35, 0, 1));
      D.drawMangaSFX(ctx, "MEW...", 960, 290, {
        size: 46, rot: -0.06, fill: P.paperBright, accent: P.amber, stroke: P.ink,
        kana: "ミャー…", kanaFill: P.amber, shake: 2, time: t, scale: s
      });
    }

    if (lt > 4.55) {
      const s = D.easeOutBack(D.clamp((lt - 4.55) / 0.3, 0, 1));
      D.drawMangaSFX(ctx, "SKRRRRT!!", 560, 560, {
        size: 86, rot: -0.08, fill: P.paperBright, accent: P.redGlow, stroke: P.ink, halo: P.ink,
        kana: "キキィィィッ!!", kanaFill: P.paperBright, shake: shakeMag * 0.65, time: t, scale: s
      });
    }
  }

  // =========================================================================
  // CHAPTER 3 (21.5s – 32.0s): RESCUE & MIDNIGHT RUSH TO THE VET HOSPITAL
  // =========================================================================
  function renderChapter3(ctx, t, patterns) {
    const W = 1920, H = 1080;
    const lt = t - 21.5; // 0..10.5s
    drawMangaPageBg(ctx, W, H, patterns, 0);

    // -----------------------------------------------------------------------
    // PANEL 1: Top-Left — Tender Rescue in the Rain Beside Idling MPS
    // -----------------------------------------------------------------------
    const p1 = [[36, 26], [936, 26], [902, 480], [36, 492]];
    D.drawPanel(ctx, p1, { reveal: D.clamp(lt / 0.45, 0, 1), anim: "slam", bg: "#121620", doubleRim: true }, (c, b) => {
      drawMountainNightBg(c, b, t, patterns, 0);
      c.fillStyle = "#1d212b";
      c.fillRect(b.x, b.y + 280, b.w, b.h - 280);

      // Idling Mazda 3 MPS parked in background with blinking amber hazard lights!
      const hazardOn = Math.sin(t * 8.5) > 0 ? 1 : 0;
      D.drawMPSSideProfile(c, b.x + 250, b.y + 266, 0.72, {
        facing: 1,
        brakeGlow: 0.4,
        beams: 0.5,
        hazards: hazardOn,
        patterns: patterns
      });

      // Guy crouching beside her, holding out his jacket/umbrella shelter
      D.drawGuy(c, b.x + 470, b.y + 254, 1.15, {
        expr: "gentle", outfit: "bomber", time: t, facing: 1
      });
      // Sheltering umbrella canopy above them
      c.save();
      c.fillStyle = "#1a1d26";
      c.strokeStyle = P.paper;
      c.lineWidth = 3.5;
      c.beginPath();
      c.arc(b.x + 615, b.y + 135, 195, Math.PI * 1.06, Math.PI * 1.94);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();

      // Goth Girl gently scooping up the tiny shivering kittens against her black leather & lace jacket!
      D.drawGothGirl(c, b.x + 680, b.y + 268, 1.24, {
        expr: "tender", outfit: "leather", time: t, wind: 0.15, facing: -1
      });

      // Arms & bundled kittens cradled tenderly against her dark jacket
      c.fillStyle = "#1d202a";
      c.strokeStyle = P.ink;
      c.lineWidth = 3.5;
      c.beginPath();
      c.ellipse(b.x + 636, b.y + 372, 92, 42, -0.1, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      D.drawKitten(c, b.x + 586, b.y + 356, 0.96, { variant: "tuxedo", time: t, facing: 1 });
      D.drawKitten(c, b.x + 642, b.y + 360, 1.12, { variant: "tiger", mewing: Math.sin(t * 3) > 0.3, time: t + 0.4, facing: -1 });
      D.drawKitten(c, b.x + 694, b.y + 358, 0.92, { variant: "calico", time: t + 0.8, facing: -1 });

      D.drawRain(c, b, t, 56, -0.2, "rgba(244,240,230,0.36)");

      D.drawCaptionBox(c, b.x + 28, b.y + 24, 415, 58, ["\"Got you, little ones... you're safe.\""], {
        fontSize: 21
      });
    });

    // -----------------------------------------------------------------------
    // PANEL 2: Top-Right — Racing Down the Mountain with Kittens Bundled Safe
    // -----------------------------------------------------------------------
    const p2Rev = D.clamp((lt - 2.9) / 0.42, 0, 1);
    const p2 = [[958, 26], [1884, 26], [1884, 474], [924, 480]];
    D.drawPanel(ctx, p2, { reveal: p2Rev, anim: "slide-left", bg: "#141822", doubleRim: true }, (c, b) => {
      // Fast downhill night rain streaks outside windshield
      c.fillStyle = "#141822";
      c.fillRect(b.x, b.y, b.w, b.h);
      D.drawSpeedLines(c, b, 0.14, 34, t, P.paperBright, 0.28);
      D.drawRain(c, b, t, 48, -0.35, "rgba(244,240,230,0.4)");

      // Cabin interior frame
      c.fillStyle = P.ink;
      c.fillRect(b.x, b.y, b.w, 30);

      // Guy driving focused & urgent
      D.drawGuy(c, b.x + 235, b.y + 230, 1.25, {
        expr: "focused", outfit: "bomber", time: t, facing: 1
      });

      // Goth Girl cradling the warm kitten bundle in her lap!
      D.drawGothGirl(c, b.x + 645, b.y + 236, 1.25, {
        expr: "tender", outfit: "leather", time: t, wind: 0.08, facing: -1
      });

      // Soft warm towel/jacket bundle in her arms with orange tiger kitten peeking up!
      c.fillStyle = "#2d3240";
      c.strokeStyle = P.ink;
      c.lineWidth = 3.5;
      c.beginPath();
      c.ellipse(b.x + 595, b.y + 392, 108, 52, -0.06, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      D.drawKitten(c, b.x + 545, b.y + 372, 1.05, { variant: "tuxedo", sleepy: true, time: t, facing: 1 });
      D.drawKitten(c, b.x + 610, b.y + 362, 1.26, { variant: "tiger", time: t + 0.2, facing: -1 });
      D.drawKitten(c, b.x + 668, b.y + 376, 1.0, { variant: "calico", sleepy: true, time: t + 0.5, facing: -1 });

      D.drawSpeechBubble(c, b.x + 410, b.y + 94, 390, 96, ["Hang tight — 24h vet", "clinic at the base!"], {
        fontSize: 21, bold: true, tailX: b.x + 305, tailY: b.y + 158
      });
    });

    // -----------------------------------------------------------------------
    // PANEL 3: Bottom-Left — Arriving at the Glowing 24H Vet Hospital!
    // -----------------------------------------------------------------------
    const p3Rev = D.clamp((lt - 5.45) / 0.42, 0, 1);
    const p3 = [[36, 514], [976, 502], [932, 974], [36, 974]];
    D.drawPanel(ctx, p3, { reveal: p3Rev, anim: "slide-up", bg: "#0e131b", doubleRim: true }, (c, b) => {
      const local = Math.max(0, lt - 5.45);
      // Night rain sky
      c.fillStyle = "#0e131b";
      c.fillRect(b.x, b.y, b.w, b.h);

      // Veterinary Hospital Building Silhouette (Right side of panel)
      const hx = b.x + 440, hy = b.y + 72;
      c.fillStyle = "#1c2430";
      c.strokeStyle = P.ink;
      c.lineWidth = 4;
      c.fillRect(hx, hy, 480, 290);
      c.strokeRect(hx, hy, 480, 290);

      // Warm lit hospital windows
      c.fillStyle = "rgba(255, 228, 166, 0.85)";
      for (let wx = 0; wx < 3; wx++) {
        c.fillRect(hx + 34 + wx * 145, hy + 130, 108, 72);
        c.strokeRect(hx + 34 + wx * 145, hy + 130, 108, 72);
      }
      // Glass sliding entrance doors
      c.fillStyle = "rgba(180, 255, 236, 0.65)";
      c.fillRect(hx + 185, hy + 215, 110, 75);
      c.strokeRect(hx + 185, hy + 215, 110, 75);

      // GLOWING EMERALD-TEAL NEON "24H VET HOSPITAL" SIGN!
      const neonPulse = 0.88 + Math.sin(t * 7) * 0.12;
      c.save();
      c.shadowColor = P.vetGlow;
      c.shadowBlur = 28 * neonPulse;
      c.fillStyle = "#0b1e1c";
      c.strokeStyle = P.vetGlow;
      c.lineWidth = 4.5;
      c.fillRect(hx + 22, hy + 24, 418, 76);
      c.strokeRect(hx + 22, hy + 24, 418, 76);

      // Medical cross emblem
      c.fillStyle = P.vetGlow;
      c.fillRect(hx + 52, hy + 40, 14, 44);
      c.fillRect(hx + 37, hy + 55, 44, 14);

      c.fillStyle = P.vetGlow;
      c.font = "900 32px 'Segoe UI', sans-serif";
      c.textAlign = "left";
      c.textBaseline = "middle";
      c.fillText("24H VET HOSPITAL", hx + 98, hy + 63);
      c.restore();

      // Wet parking asphalt reflecting teal neon!
      c.fillStyle = "#181d26";
      c.fillRect(b.x, b.y + 348, b.w, b.h - 348);
      c.fillStyle = "rgba(29, 226, 184, 0.16)";
      c.fillRect(hx + 20, b.y + 356, 420, 95);

      // Mazda 3 MPS rolling swiftly into the vet clinic driveway!
      const arrive = D.easeOutCubic(D.clamp(local / 1.9, 0, 1));
      const mx = D.lerp(b.x + 120, b.x + 310, arrive);
      D.drawMPSFront34(c, mx, b.y + 324, 0.88, {
        wheelSpin: -arrive * 12,
        brakeGlow: 0.7,
        beams: 0.9,
        patterns: patterns
      });

      D.drawRain(c, b, t, 58, -0.22, "rgba(180,255,240,0.34)");
    });

    // -----------------------------------------------------------------------
    // PANEL 4: Bottom-Right — Warm Cozy Vet Sanctuary: Kittens Safe & Warm!
    // -----------------------------------------------------------------------
    const p4Rev = D.clamp((lt - 7.45) / 0.48, 0, 1);
    const p4 = [[998, 500], [1884, 494], [1884, 974], [954, 974]];
    D.drawPanel(ctx, p4, { reveal: p4Rev, anim: "pop", bg: "#f9eedc" }, (c, b) => {
      // Warm amber veterinary heat lamp radial glow!
      const wg = c.createRadialGradient(b.cx, b.y + 110, 20, b.cx, b.y + 240, 520);
      wg.addColorStop(0, "#fff8e2");
      wg.addColorStop(0.45, "#f9dfb6");
      wg.addColorStop(1, "#cfa374");
      c.fillStyle = wg;
      c.fillRect(b.x, b.y, b.w, b.h);

      if (patterns && patterns.toneAmber) {
        c.save();
        c.globalAlpha = 0.25;
        c.fillStyle = patterns.toneAmber;
        c.fillRect(b.x, b.y, b.w, b.h);
        c.restore();
      }

      // Hanging heat lamp dome at top
      c.fillStyle = "#2b2f3a";
      c.strokeStyle = P.ink;
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(b.cx - 88, b.y + 72);
      c.quadraticCurveTo(b.cx, b.y + 4, b.cx + 88, b.y + 72);
      c.closePath();
      c.fill();
      c.stroke();

      // Exam table surface
      c.fillStyle = "#e8dfd2";
      c.fillRect(b.x, b.y + 332, b.w, b.h - 332);
      c.strokeStyle = P.ink;
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(b.x, b.y + 332);
      c.lineTo(b.x + b.w, b.y + 332);
      c.stroke();

      // Subtle stethoscope resting on left of exam table
      c.strokeStyle = "#252934";
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(b.x + 100, b.y + 375);
      c.bezierCurveTo(b.x + 150, b.y + 440, b.x + 220, b.y + 350, b.x + 248, b.y + 412);
      c.stroke();
      c.fillStyle = P.paperBright;
      c.beginPath();
      c.arc(b.x + 252, b.y + 418, 15, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      // Cozy plush blanket nest in center
      c.fillStyle = P.paperBright;
      c.strokeStyle = P.ink;
      c.lineWidth = 4.5;
      c.beginPath();
      c.ellipse(b.cx + 18, b.y + 324, 245, 76, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      // Three dry, warm, snoozing kittens!
      D.drawKitten(c, b.cx - 102, b.y + 286, 1.48, { variant: "tuxedo", sleepy: true, time: t, facing: 1 });
      D.drawKitten(c, b.cx + 135, b.y + 288, 1.44, { variant: "calico", sleepy: true, time: t + 0.5, facing: -1 });
      // Striped orange tiger kitten right in front, stretching its big paws warmly!
      D.drawKitten(c, b.cx + 16, b.y + 298, 1.78, { variant: "tiger", sleepy: true, time: t + 0.2, facing: 1 });

      // Floating cozy Zzz / warm hearts
      const floatY = Math.sin(t * 2.4) * 8;
      c.fillStyle = P.amber;
      c.font = "900 28px sans-serif";
      c.fillText("♥", b.cx - 155, b.y + 188 + floatY);
      c.fillText("♥", b.cx + 178, b.y + 172 - floatY);

      D.drawCaptionBox(c, b.x + b.w - 392, b.y + 24, 366, 56, ["Warmed up, fed, and safe."], {
        fontSize: 21
      });
    });

    // Overlapping Chapter 3 SFX
    if (lt > 7.8) {
      const s = D.easeOutBack(D.clamp((lt - 7.8) / 0.35, 0, 1));
      D.drawMangaSFX(ctx, "PURR...", 1230, 562, {
        size: 46, rot: -0.05, fill: P.paperBright, accent: P.amber, stroke: P.ink,
        kana: "スヤァ…", kanaFill: P.amber, time: t, scale: s
      });
    }
  }

  // =========================================================================
  // CHAPTER 4 (32.0s – 43.0s): YEARS LATER — SNAPPY TIME-SKIP & GIANT TIGER!
  // =========================================================================
  function renderChapter4(ctx, t, patterns) {
    const W = 1920, H = 1080;
    const lt = t - 32.0; // 0..11.0s

    // -----------------------------------------------------------------------
    // 0.0s – 2.0s: SNAPPY MANGA TIME-SKIP INTERSTITIAL ("THREE YEARS LATER...")
    // -----------------------------------------------------------------------
    if (lt < 2.0) {
      ctx.fillStyle = P.ink;
      ctx.fillRect(0, 0, W, H);

      // Diagonal manga paper slash expanding cleanly
      const open = D.easeOutCubic(D.clamp(lt / 0.55, 0, 1));
      ctx.save();
      ctx.beginPath();
      const bandH = open * 460;
      ctx.moveTo(0, H * 0.5 - bandH * 0.5 + 48);
      ctx.lineTo(W, H * 0.5 - bandH * 0.5 - 48);
      ctx.lineTo(W, H * 0.5 + bandH * 0.5 - 48);
      ctx.lineTo(0, H * 0.5 + bandH * 0.5 + 48);
      ctx.closePath();
      ctx.fillStyle = P.paperBright;
      ctx.fill();
      ctx.strokeStyle = P.amber;
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.restore();

      // Floating sunlit petals
      D.drawPetals(ctx, { x: 0, y: 0, w: W, h: H }, t * 1.4, 28, P.paperBright, P.amber);

      const textScale = D.easeOutBack(D.clamp((lt - 0.15) / 0.42, 0, 1));
      ctx.save();
      ctx.translate(W * 0.5, H * 0.46);
      ctx.scale(textScale, textScale);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = P.ink;
      ctx.font = "900 italic 92px 'Impact', 'Arial Black', sans-serif";
      ctx.fillText("THREE YEARS LATER...", 0, -24);

      ctx.fillStyle = P.tigerOrange;
      ctx.font = "900 34px 'Yu Gothic', 'Meiryo', sans-serif";
      ctx.fillText("「 数 年 後 … 」", 0, 48);
      ctx.restore();

      if (lt > 0.75) {
        const subA = D.clamp((lt - 0.75) / 0.35, 0, 1);
        D.drawCaptionBox(ctx, W * 0.5 - 380, H * 0.69, 760, 62, ["\"The vet swore he was just a 'big-boned tabby'...\""], {
          alpha: subA, dark: true, fontSize: 24
        });
      }
      return;
    }

    // Mini golden-ink impact flash right before the giant tiger splash panel!
    if (lt >= 6.55 && lt < 6.82) {
      D.drawImpactFrame(ctx, W, H, (lt - 6.55) / 0.27, P.tigerOrange);
      return;
    }

    drawMangaPageBg(ctx, W, H, patterns, 0.2);

    // -----------------------------------------------------------------------
    // PANEL 1: Top-Left — Normal Cat Bowls vs GIGANTIC "TIGER" Bowl & Huge Paw!
    // -----------------------------------------------------------------------
    const p1Rev = D.clamp((lt - 2.0) / 0.42, 0, 1);
    const p1 = [[36, 26], [920, 26], [880, 446], [36, 464]];
    D.drawPanel(ctx, p1, { reveal: p1Rev, anim: "slam", bg: "#f8f3e8" }, (c, b) => {
      // Sunlit wooden floor & wall
      c.fillStyle = "#efe6d5";
      c.fillRect(b.x, b.y, b.w, b.h * 0.58);
      c.fillStyle = "#d9c5a5";
      c.fillRect(b.x, b.y + b.h * 0.58, b.w, b.h * 0.42);
      c.strokeStyle = P.ink;
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(b.x, b.y + b.h * 0.58);
      c.lineTo(b.x + b.w, b.y + b.h * 0.58);
      c.stroke();

      // Sunbeam slant from window
      c.fillStyle = "rgba(255, 245, 200, 0.45)";
      c.beginPath();
      c.moveTo(b.x + 120, b.y);
      c.lineTo(b.x + 420, b.y);
      c.lineTo(b.x + 620, b.y + b.h);
      c.lineTo(b.x + 260, b.y + b.h);
      c.closePath();
      c.fill();

      // Grown domestic cats (tuxedo & dark sibling) beside tiny bowls
      D.drawHouseCat(c, b.x + 150, b.y + 275, 1.15, { variant: "tuxedo", time: t, facing: 1 });
      D.drawHouseCat(c, b.x + 286, b.y + 286, 1.08, { variant: "dark", time: t + 0.8, facing: 1 });

      // Two tiny normal cat bowls
      c.fillStyle = "#a5abb8";
      c.strokeStyle = P.ink;
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(b.x + 178, b.y + 345, 36, 14, 0, 0, Math.PI * 2);
      c.ellipse(b.x + 282, b.y + 352, 36, 14, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      // ABSURDLY MASSIVE STAINLESS FOOD BOWL labeled "TIGER"
      const bx = b.x + 565, by = b.y + 342;
      c.fillStyle = "#c9ced8";
      c.beginPath();
      c.moveTo(bx - 135, by + 46);
      c.lineTo(bx - 115, by - 26);
      c.lineTo(bx + 115, by - 26);
      c.lineTo(bx + 135, by + 46);
      c.closePath();
      c.fill();
      c.stroke();
      c.beginPath();
      c.ellipse(bx, by - 26, 115, 22, 0, 0, Math.PI * 2);
      c.fillStyle = "#8a909e";
      c.fill();
      c.stroke();
      c.fillStyle = P.ink;
      c.font = "900 32px 'Impact', sans-serif";
      c.textAlign = "center";
      c.fillText("TIGER", bx, by + 26);

      // COLOSSAL STRIPED TIGER PAW stepping heavily in from right!
      const pawDrop = D.easeOutBack(D.clamp((lt - 2.35) / 0.38, 0, 1));
      const py = D.lerp(b.y - 120, b.y + 278, pawDrop);
      c.save();
      c.translate(b.x + 768, py);
      // Giant striped leg
      c.fillStyle = P.tigerOrange;
      c.strokeStyle = P.ink;
      c.lineWidth = 5.5;
      c.beginPath();
      c.moveTo(-64, -360);
      c.lineTo(68, -360);
      c.lineTo(78, 22);
      c.lineTo(-76, 22);
      c.closePath();
      c.fill();
      c.stroke();
      // Stripes on leg
      c.fillStyle = P.ink;
      for (let sy = -280; sy <= -40; sy += 72) {
        c.beginPath();
        c.moveTo(-66, sy);
        c.lineTo(24, sy + 12);
        c.lineTo(18, sy + 32);
        c.lineTo(-68, sy + 24);
        c.closePath();
        c.fill();
      }
      // Enormous padded white paw
      c.fillStyle = P.paperBright;
      c.beginPath();
      c.ellipse(0, 32, 92, 46, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.beginPath();
      c.moveTo(-34, 24); c.lineTo(-42, 72);
      c.moveTo(0, 22); c.lineTo(0, 76);
      c.moveTo(34, 24); c.lineTo(42, 72);
      c.stroke();
      c.restore();

      // Comic floor dust puffs on paw impact!
      if (pawDrop > 0.75) {
        D.drawSmokeCloud(c, b.x + 650, b.y + 332, 24, t, 2.2, 0.75);
      }
    });

    // -----------------------------------------------------------------------
    // PANEL 2: Top-Right — Goth Girl w/ Feather Toy + Huge Looming Tiger Shadow!
    // -----------------------------------------------------------------------
    const p2Rev = D.clamp((lt - 4.4) / 0.4, 0, 1);
    const p2 = [[942, 26], [1884, 26], [1884, 458], [902, 446]];
    D.drawPanel(ctx, p2, { reveal: p2Rev, anim: "slide-left", bg: "#f6efe2" }, (c, b) => {
      // Cozy sunlit living room window
      c.fillStyle = "#efe5d4";
      c.fillRect(b.x, b.y, b.w, b.h);
      c.fillStyle = "#fff9ec";
      c.fillRect(b.x + 470, b.y + 36, 360, 210);
      c.strokeStyle = P.ink;
      c.lineWidth = 4;
      c.strokeRect(b.x + 470, b.y + 36, 360, 210);

      // HUGE LOOMING STRIPED TIGER SILHOUETTE behind sofa with glowing amber eyes!
      const bob = Math.sin(t * 3.2) * 8;
      c.save();
      c.translate(b.x + 675, b.y + 220 + bob);
      // Giant head & shoulder shadow
      c.fillStyle = "#221d1a";
      c.beginPath();
      c.ellipse(0, 45, 200, 160, 0, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.ellipse(0, -88, 128, 108, 0, 0, Math.PI * 2);
      c.fill();
      // Rounded ears
      c.beginPath();
      c.arc(-88, -162, 34, 0, Math.PI * 2);
      c.arc(88, -162, 34, 0, Math.PI * 2);
      c.fill();
      // Subtle glowing amber eyes locked playfully onto the tiny feather toy!
      c.fillStyle = P.tigerGold;
      c.beginPath();
      c.ellipse(-44, -95, 20, 11, -0.1, 0, Math.PI * 2);
      c.ellipse(44, -95, 20, 11, 0.1, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = P.ink;
      c.beginPath();
      c.arc(-48, -95, 6, 0, Math.PI * 2);
      c.arc(40, -95, 6, 0, Math.PI * 2);
      c.fill();

      // Swishing giant striped tail whipping comic wind lines!
      const swish = Math.sin(t * 5.2) * 42;
      c.strokeStyle = P.tigerOrange;
      c.lineWidth = 22;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(155, 110);
      c.quadraticCurveTo(230, 10 + swish, 195 + swish * 0.7, -95);
      c.stroke();
      c.strokeStyle = P.ink;
      c.lineWidth = 10;
      c.setLineDash([12, 16]);
      c.stroke();
      c.setLineDash([]);
      c.restore();

      // Sofa back foreground
      c.fillStyle = "#3f4452";
      c.strokeStyle = P.ink;
      c.lineWidth = 4.5;
      c.fillRect(b.x + 360, b.y + 275, 580, 180);
      c.strokeRect(b.x + 360, b.y + 275, 580, 180);

      // Goth Girl (cozy home goth sweater & choker) grinning and dangling a tiny feather wand!
      D.drawGothGirl(c, b.x + 225, b.y + 245, 1.32, {
        expr: "amused", outfit: "cozy", time: t, facing: 1
      });

      // Tiny feather cat wand dangling in front of the colossal predator
      const wandWag = Math.sin(t * 5.2) * 18;
      c.strokeStyle = P.ink;
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(b.x + 310, b.y + 315);
      c.lineTo(b.x + 455, b.y + 205 + wandWag * 0.5);
      c.stroke();
      c.strokeStyle = P.slate;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(b.x + 455, b.y + 205 + wandWag * 0.5);
      c.quadraticCurveTo(b.x + 475, b.y + 245, b.x + 465 + wandWag, b.y + 278);
      c.stroke();
      // Bright crimson feather tuft
      c.fillStyle = P.red;
      c.beginPath();
      c.ellipse(b.x + 465 + wandWag, b.y + 286, 18, 9, 0.4, 0, Math.PI * 2);
      c.fill();

      D.drawSpeechBubble(c, b.x + 205, b.y + 82, 260, 82, ["Still his favorite toy."], {
        fontSize: 20, bold: true, tailX: b.x + 220, tailY: b.y + 150
      });
    });

    // -----------------------------------------------------------------------
    // PANEL 3: Bottom-Full Hero Reveal — THE MAGNIFICENT FULL-GROWN TIGER!
    // -----------------------------------------------------------------------
    const p3Rev = D.clamp((lt - 6.82) / 0.4, 0, 1);
    const p3 = [[36, 482], [1884, 478], [1884, 974], [36, 974]];
    D.drawPanel(ctx, p3, { reveal: p3Rev, anim: "slam", bg: "#fff4df" }, (c, b) => {
      // Luminous golden-amber sunburst backdrop
      const bg = c.createRadialGradient(b.cx - 70, b.cy + 20, 40, b.cx - 70, b.cy + 20, 920);
      bg.addColorStop(0, "#fffdf5");
      bg.addColorStop(0.45, "#ffe4b0");
      bg.addColorStop(1, "#f2a949");
      c.fillStyle = bg;
      c.fillRect(b.x, b.y, b.w, b.h);

      // Explosive radial manga speed lines behind the magnificent tiger!
      D.drawRadialSpeedLines(c, b.cx - 80, b.cy + 10, 260, 1100, 72, t, P.ink, 0.42);
      D.drawRadialSpeedLines(c, b.cx - 80, b.cy + 10, 320, 1100, 40, t + 0.4, P.paperBright, 0.5);

      // Subtle living room floor edge for awesome scale contrast!
      c.fillStyle = "#d2b58e";
      c.fillRect(b.x, b.y + 392, b.w, b.h - 392);
      c.strokeStyle = P.ink;
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(b.x, b.y + 392);
      c.lineTo(b.x + b.w, b.y + 392);
      c.stroke();

      // Tiny rescued house cat looking utterly unimpressed on the left for comic scale!
      D.drawHouseCat(c, b.x + 265, b.y + 364, 1.15, { variant: "tuxedo", time: t, facing: 1 });

      // THE GIANT MAGNIFICENT TIGER!
      const tigerScale = 1.18 + Math.sin(t * 2.2) * 0.012;
      D.drawGiantTiger(c, b.cx - 80, b.y + 286, tigerScale, {
        pose: "roar",
        time: t,
        patterns: patterns
      });

      // The Guy standing right next to the colossal tiger's shoulder, laughing & scratching behind his ear!
      D.drawGuy(c, b.cx + 325, b.y + 292, 1.24, {
        expr: "laugh", outfit: "casual", time: t, facing: -1
      });
      // Guy's arm reaching playfully up to scratch the giant tiger's ear!
      c.strokeStyle = P.ink;
      c.lineWidth = 22;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(b.cx + 275, b.y + 355);
      c.quadraticCurveTo(b.cx + 165, b.y + 245, b.cx + 85, b.y + 150 + Math.sin(t * 8) * 6);
      c.stroke();
      c.strokeStyle = "#3a3e49";
      c.lineWidth = 14;
      c.stroke();

      // Wholesome floating sparkles & heart contrasting with the giant roar!
      const spY = Math.sin(t * 3.8) * 8;
      c.fillStyle = P.redGlow;
      c.font = "900 42px sans-serif";
      c.fillText("♥", b.cx + 150, b.y + 110 + spY);
      c.fillStyle = P.paperBright;
      c.strokeStyle = P.ink;
      c.lineWidth = 3;
      c.font = "900 36px sans-serif";
      c.strokeText("✦", b.cx - 325, b.y + 130 - spY);
      c.fillText("✦", b.cx - 325, b.y + 130 - spY);

      D.drawSpeechBubble(c, b.cx + 605, b.y + 150, 350, 114, ["Who's a good", "500-pound kitten?!"], {
        fontSize: 24, bold: true, tailX: b.cx + 420, tailY: b.y + 225
      });
    });

    // Overlapping Chapter 4 SFX
    if (lt > 2.45) {
      const s = D.easeOutBack(D.clamp((lt - 2.45) / 0.28, 0, 1));
      D.drawMangaSFX(ctx, "THUD...", 705, 92, {
        size: 56, rot: -0.06, fill: P.paperBright, accent: P.tigerOrange, stroke: P.ink,
        kana: "ドスン…", kanaFill: P.ink, time: t, scale: s
      });
    }

    if (lt > 4.65) {
      const s = D.easeOutBack(D.clamp((lt - 4.65) / 0.28, 0, 1));
      D.drawMangaSFX(ctx, "SWISH!", 1745, 96, {
        size: 48, rot: 0.08, fill: P.paperBright, accent: P.amber, stroke: P.ink,
        kana: "ブンッ", kanaFill: P.ink, time: t, scale: s
      });
    }

    if (lt > 6.95) {
      const s = D.easeOutBack(D.clamp((lt - 6.95) / 0.34, 0, 1));
      D.drawMangaSFX(ctx, "ROAAAR!!", 320, 560, {
        size: 84, rot: -0.1, fill: P.paperBright, accent: P.tigerOrange, stroke: P.ink, halo: P.ink,
        kana: "ガオォォ!!", kanaFill: P.tigerGold, shake: 6, time: t, scale: s
      });
    }
  }

  // =========================================================================
  // CHAPTER 5 (43.0s – 54.0s): HAPPY ENDING — WARM GOLDEN-HOUR SPLASH SPREAD
  // =========================================================================
  function renderChapter5(ctx, t, patterns) {
    const W = 1920, H = 1080;
    const lt = t - 43.0; // 0..11.0s (holds gently alive at 11.0s+)
    drawMangaPageBg(ctx, W, H, patterns, 1.0);

    // Grand Double-Page Animated Manga Splash Frame
    const splashPts = [[32, 24], [1888, 24], [1888, 976], [32, 976]];
    D.drawPanel(ctx, splashPts, { reveal: D.clamp(lt / 0.6, 0, 1), anim: "pop", borderWidth: 7.5 }, (c, b) => {
      // Slow, emotional golden-hour camera pan & gentle pullback across the spread!
      const camEase = D.smoothstep(D.clamp(lt / 7.5, 0, 1));
      const zoom = D.lerp(1.13, 1.0, camEase);
      const panX = D.lerp(-95, 0, camEase);
      const panY = D.lerp(24, 0, camEase);

      c.save();
      c.translate(b.cx + panX, b.cy + panY);
      c.scale(zoom, zoom);
      c.translate(-b.cx, -b.cy);

      // 1. Warm Sunset Sky Gradient over Distant Touge Mountains!
      const sky = c.createLinearGradient(0, b.y, 0, b.y + 620);
      sky.addColorStop(0, "#2c243a");
      sky.addColorStop(0.32, "#7e3d4c");
      sky.addColorStop(0.62, "#e87e4b");
      sky.addColorStop(0.88, "#ffd082");
      sky.addColorStop(1, "#fff3cf");
      c.fillStyle = sky;
      c.fillRect(b.x - 100, b.y - 100, b.w + 200, b.h + 200);

      if (patterns && patterns.toneWhite) {
        c.save();
        c.globalAlpha = 0.28;
        c.fillStyle = patterns.toneWhite;
        c.fillRect(b.x, b.y, b.w, 420);
        c.restore();
      }

      // Glowing Setting Sun low above the mountain pass
      const sunX = b.x + 560, sunY = b.y + 425;
      const sunGlow = c.createRadialGradient(sunX, sunY, 30, sunX, sunY, 340);
      sunGlow.addColorStop(0, "rgba(255, 250, 224, 0.95)");
      sunGlow.addColorStop(0.35, "rgba(255, 200, 110, 0.55)");
      sunGlow.addColorStop(1, "rgba(255, 160, 80, 0)");
      c.fillStyle = sunGlow;
      c.beginPath();
      c.arc(sunX, sunY, 340, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#fff9e0";
      c.beginPath();
      c.arc(sunX, sunY, 72, 0, Math.PI * 2);
      c.fill();

      // Distant Mountain Touge Ridge Silhouette (callback to Chapter 1!)
      c.fillStyle = "#483044";
      c.beginPath();
      c.moveTo(b.x - 100, b.y + 600);
      c.lineTo(b.x + 120, b.y + 390);
      c.lineTo(b.x + 360, b.y + 465);
      c.lineTo(b.x + 680, b.y + 365);
      c.lineTo(b.x + 980, b.y + 455);
      c.lineTo(b.x + 1260, b.y + 380);
      c.lineTo(b.x + b.w + 100, b.y + 460);
      c.lineTo(b.x + b.w + 100, b.y + 650);
      c.closePath();
      c.fill();

      // Hillside Grass Lawn & Warm Stone Driveway
      c.fillStyle = "#3f463d";
      c.fillRect(b.x - 100, b.y + 520, b.w + 200, 480);

      // Gravel / paved home driveway on left
      c.fillStyle = "#c9bfb2";
      c.strokeStyle = P.ink;
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(b.x - 100, b.y + 700);
      c.lineTo(b.x + 900, b.y + 625);
      c.lineTo(b.x + 960, b.y + 980);
      c.lineTo(b.x - 100, b.y + 980);
      c.closePath();
      c.fill();
      c.stroke();

      // 2. Cozy Hillside Home & Warm Lit Windows (Right Background)
      const hx = b.x + 920, hy = b.y + 185;
      // House walls
      c.fillStyle = "#ede3d3";
      c.strokeStyle = P.ink;
      c.lineWidth = 5;
      c.fillRect(hx, hy + 115, 860, 420);
      c.strokeRect(hx, hy + 115, 860, 420);

      // Sloped timber manga roof
      c.fillStyle = "#262834";
      c.beginPath();
      c.moveTo(hx - 65, hy + 135);
      c.lineTo(hx + 340, hy - 20);
      c.lineTo(hx + 940, hy + 115);
      c.closePath();
      c.fill();
      c.stroke();

      // Cozy glowing sunset-amber home windows
      c.fillStyle = "#ffdf99";
      c.fillRect(hx + 95, hy + 185, 220, 155);
      c.strokeRect(hx + 95, hy + 185, 220, 155);
      c.fillRect(hx + 455, hy + 185, 240, 155);
      c.strokeRect(hx + 455, hy + 185, 240, 155);
      // Window mullions
      c.lineWidth = 3.5;
      c.beginPath();
      c.moveTo(hx + 205, hy + 185); c.lineTo(hx + 205, hy + 340);
      c.moveTo(hx + 95, hy + 262); c.lineTo(hx + 315, hy + 262);
      c.moveTo(hx + 575, hy + 185); c.lineTo(hx + 575, hy + 340);
      c.moveTo(hx + 455, hy + 262); c.lineTo(hx + 695, hy + 262);
      c.stroke();

      // Wooden Porch Deck & Steps (Foreground Right)
      c.fillStyle = "#8a6044";
      c.fillRect(hx - 50, b.y + 628, 990, 340);
      c.strokeStyle = P.ink;
      c.lineWidth = 5;
      c.strokeRect(hx - 50, b.y + 628, 990, 340);
      // Porch step lines
      c.lineWidth = 3.5;
      c.beginPath();
      c.moveTo(hx - 50, b.y + 725); c.lineTo(hx + 940, b.y + 725);
      c.moveTo(hx - 50, b.y + 818); c.lineTo(hx + 940, b.y + 818);
      c.stroke();

      // Porch pillar
      c.fillStyle = "#4d382d";
      c.fillRect(hx - 15, hy + 135, 34, 495);
      c.strokeRect(hx - 15, hy + 135, 34, 495);

      // 3. MAZDA 3 MPS PARKED PROUDLY BY THEIR HOME!
      D.drawMPSSideProfile(c, b.x + 435, b.y + 690, 1.18, {
        facing: 1,
        pitch: 0,
        wheelSpin: 0.3,
        brakeGlow: 0.15,
        beams: 0,
        warmTint: 1.0,
        patterns: patterns
      });

      // Subtle sunset sparkle glint on the MPS hood scoop!
      const glint = 0.55 + Math.sin(t * 2.8) * 0.45;
      c.save();
      c.translate(b.x + 662, b.y + 654);
      c.globalAlpha = glint;
      c.fillStyle = "#fff9e6";
      c.beginPath();
      c.moveTo(0, -18); c.lineTo(4, -4); c.lineTo(18, 0); c.lineTo(4, 4);
      c.lineTo(0, 18); c.lineTo(-4, 4); c.lineTo(-18, 0); c.lineTo(-4, -4);
      c.closePath();
      c.fill();
      c.restore();

      // 4. HAPPY FAMILY TOGETHER ON THE PORCH!
      // Guy & Goth Girl sitting close together, leaning happily into one another
      D.drawGuy(c, b.x + 1255, b.y + 538, 1.32, {
        expr: "happy", outfit: "casual", time: t, facing: 1
      });
      D.drawGothGirl(c, b.x + 1418, b.y + 548, 1.32, {
        expr: "bliss", outfit: "cozy", time: t, wind: 0.12, facing: -1
      });

      // Guy's warm arm around her shoulder
      c.strokeStyle = P.ink;
      c.lineWidth = 22;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(b.x + 1295, b.y + 620);
      c.quadraticCurveTo(b.x + 1365, b.y + 610, b.x + 1425, b.y + 626);
      c.stroke();
      c.strokeStyle = "#3a3e49";
      c.lineWidth = 14;
      c.stroke();

      // THE GIANT AFFECTIONATE TIGER sprawled blissfully right beside & across their knees!
      D.drawGiantTiger(c, b.x + 1285, b.y + 762, 1.18, {
        pose: "lounging",
        time: t,
        patterns: patterns
      });

      // Goth Girl's hand gently petting the giant tiger's striped forehead!
      const petBob = Math.sin(t * 2.2) * 5;
      c.strokeStyle = P.ink;
      c.lineWidth = 18;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(b.x + 1465, b.y + 635);
      c.quadraticCurveTo(b.x + 1500, b.y + 675, b.x + 1475, b.y + 712 + petBob);
      c.stroke();
      c.strokeStyle = "#22202a";
      c.lineWidth = 11;
      c.stroke();

      // THE TWO RESCUED HOUSE CATS perched happily on the giant tiger's back & beside the porch!
      // Tuxedo cat curled blissfully right on top of the giant tiger's warm striped back!
      const tigerBreath = Math.sin(t * 2.2) * 4.5;
      D.drawHouseCat(c, b.x + 1218, b.y + 648 - tigerBreath, 1.05, {
        variant: "tuxedo", curled: true, time: t, facing: 1
      });
      // Sleek dark cat sitting warmly by the goth girl's side on the porch!
      D.drawHouseCat(c, b.x + 1658, b.y + 792, 1.12, {
        variant: "dark", curled: false, time: t + 0.7, facing: -1
      });

      // Warm Purr SFX aura gently floating near the tiger
      D.drawMangaSFX(ctx, "PURRRRR...", b.x + 1565, b.y + 638 + Math.sin(t * 2) * 4, {
        size: 38, rot: -0.04, fill: "#fff7e0", accent: P.amber, stroke: P.ink,
        kana: "ゴロゴロ…", kanaFill: "#fff7e0", time: t, scale: 0.95
      });

      // Warm golden sunset haze glow over foreground bottom corners
      const warmVeil = c.createLinearGradient(0, b.y, 0, b.y + b.h);
      warmVeil.addColorStop(0, "rgba(255, 190, 110, 0.05)");
      warmVeil.addColorStop(1, "rgba(255, 150, 75, 0.14)");
      c.fillStyle = warmVeil;
      c.fillRect(b.x - 100, b.y - 100, b.w + 200, b.h + 200);

      // Drifting golden petals & sunlit dust motes!
      D.drawPetals(c, b, t * 0.9, 34, "#fff2d6", P.warmSunset);

      c.restore(); // end camera pan/pullback

      // Subtle double-page manga center spine shadow
      const spine = c.createLinearGradient(b.cx - 26, 0, b.cx + 26, 0);
      spine.addColorStop(0, "rgba(13,14,18,0)");
      spine.addColorStop(0.5, "rgba(13,14,18,0.2)");
      spine.addColorStop(1, "rgba(13,14,18,0)");
      c.fillStyle = spine;
      c.fillRect(b.cx - 26, b.y, 52, b.h);
    });

    // Final Epilogue Manga Caption Box (fades in smoothly after 4.6s of Chapter 5)
    if (lt > 4.4) {
      const capA = D.smoothstep(D.clamp((lt - 4.4) / 1.1, 0, 1));
      D.drawCaptionBox(ctx, 74, 62, 748, 76, ["One mountain turn. One rescued stray. Forever family."], {
        alpha: capA, fontSize: 25
      });
    }

    // Classic Manga End Stamp ("END // 完")
    if (lt > 6.8) {
      const endA = D.smoothstep(D.clamp((lt - 6.8) / 0.9, 0, 1));
      D.drawCaptionBox(ctx, 1682, 868, 174, 72, ["END  //  完"], {
        alpha: endA, dark: true, fontSize: 24
      });
    }
  }

  // Master Frame Renderer (with crisp ink transitions between chapters)
  function renderFrame(ctx, t, patterns) {
    const W = 1920, H = 1080;
    const clampedT = D.clamp(t, 0, TOTAL_DURATION + 999);

    if (clampedT < 11.5) {
      renderChapter1(ctx, clampedT, patterns);
    } else if (clampedT < 21.5) {
      renderChapter2(ctx, clampedT, patterns);
    } else if (clampedT < 32.0) {
      renderChapter3(ctx, clampedT, patterns);
    } else if (clampedT < 43.0) {
      renderChapter4(ctx, clampedT, patterns);
    } else {
      renderChapter5(ctx, clampedT, patterns);
    }

    // Snappy brief manga ink-slash wipe on chapter seams (11.5, 21.5, 32.0, 43.0)
    const seams = [11.5, 21.5, 32.0, 43.0];
    for (let i = 0; i < seams.length; i++) {
      const d = Math.abs(clampedT - seams[i]);
      if (d < 0.22) {
        const alpha = 1 - d / 0.22;
        ctx.save();
        ctx.fillStyle = "rgba(13, 14, 18, " + (alpha * 0.92) + ")";
        ctx.fillRect(0, 0, W, H);
        // White manga page-turn speed slash
        ctx.fillStyle = "rgba(244, 240, 230, " + (alpha * 0.7) + ")";
        ctx.beginPath();
        ctx.moveTo(0, H * 0.56);
        ctx.lineTo(W, H * 0.34);
        ctx.lineTo(W, H * 0.42);
        ctx.lineTo(0, H * 0.64);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        break;
      }
    }
  }

  window.MangaScenes = {
    TOTAL_DURATION,
    CHAPTERS,
    getChapterAt,
    renderFrame
  };
})();
