(function () {
  "use strict";

  const D = window.MangaDraw;
  const S = window.MangaScenes;
  const AudioEngine = window.MangaAudio;

  const LOGICAL_W = 1920;
  const LOGICAL_H = 1080;

  const stageRoot = document.getElementById("stage-root");
  const canvas = document.getElementById("manga-canvas");
  const ctx = canvas.getContext("2d");

  const hud = document.getElementById("hud");
  const chapterLabel = document.getElementById("chapter-label");
  const timeReadout = document.getElementById("time-readout");
  const timelineWrap = document.getElementById("timeline-wrap");
  const timelineTrack = document.getElementById("timeline-track");
  const timelineFill = document.getElementById("timeline-fill");
  const timelineThumb = document.getElementById("timeline-thumb");
  const timelineChapters = document.getElementById("timeline-chapters");
  const chapterNav = document.getElementById("chapter-nav");

  const btnPlay = document.getElementById("btn-play");
  const btnReplay = document.getElementById("btn-replay");
  const btnSound = document.getElementById("btn-sound");
  const soundLabel = document.getElementById("sound-label");

  const audio = new AudioEngine();
  let patterns = null;

  // Playback state
  let playing = true;
  let ended = false;
  let storyTime = 0;
  let ambientExtra = 0;
  let lastFrameMs = 0;
  let scrubbing = false;
  let wasPlayingBeforeScrub = true;
  let userTouchedSound = false;
  let idleTimer = null;

  // Viewport transform cache
  let viewScale = 1;
  let viewOffsetX = 0;
  let viewOffsetY = 0;
  let dpr = 1;

  function formatTime(sec) {
    const clamped = Math.max(0, Math.min(S.TOTAL_DURATION, sec));
    const m = Math.floor(clamped / 60);
    const s = Math.floor(clamped % 60);
    return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }

  function resizeCanvas() {
    const rect = stageRoot.getBoundingClientRect();
    const cssW = Math.max(1, rect.width);
    const cssH = Math.max(1, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    // Letterbox/fit 16:9 cleanly inside any iframe or viewport without clipping or scrollbars
    const scaleX = cssW / LOGICAL_W;
    const scaleY = cssH / LOGICAL_H;
    viewScale = Math.min(scaleX, scaleY);
    viewOffsetX = (cssW - LOGICAL_W * viewScale) * 0.5;
    viewOffsetY = (cssH - LOGICAL_H * viewScale) * 0.5;
  }

  function buildChapterUI() {
    timelineChapters.innerHTML = "";
    chapterNav.innerHTML = "";

    for (let i = 0; i < S.CHAPTERS.length; i++) {
      const ch = S.CHAPTERS[i];

      // Divider ticks on timeline track
      if (i > 0) {
        const div = document.createElement("div");
        div.className = "timeline-divider";
        div.style.left = ((ch.start / S.TOTAL_DURATION) * 100) + "%";
        timelineChapters.appendChild(div);
      }

      // Chapter jump button
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chapter-btn";
      b.dataset.chapter = String(ch.id);
      b.title = "Jump to Ch." + ch.code + " — " + ch.title;
      b.innerHTML = "<span>" + ch.code + "</span> <span class=\"ch-name\">" + ch.title + "</span>";
      b.addEventListener("click", function (ev) {
        ev.stopPropagation();
        trySilentUnlock();
        seekTo(ch.start);
        if (!playing) setPlaying(true);
      });
      chapterNav.appendChild(b);
    }
  }

  function syncSoundUI() {
    const on = audio.enabled && audio.unlocked;
    btnSound.classList.toggle("sound-on", on);
    btnSound.setAttribute("aria-pressed", on ? "true" : "false");
    soundLabel.textContent = on ? "SFX ON" : "SFX";
  }

  function trySilentUnlock() {
    if (!userTouchedSound && !audio.unlocked) {
      audio.unlockAndEnable();
      audio.resetCues(storyTime);
      syncSoundUI();
    }
  }

  function setPlaying(nextPlay) {
    if (nextPlay && ended) {
      storyTime = 0;
      ambientExtra = 0;
      ended = false;
      audio.resetCues(0);
    }
    playing = nextPlay;
    stageRoot.classList.toggle("paused", !playing);
    stageRoot.classList.toggle("ended", ended);
    audio.setPaused(!playing);
    bumpHudActivity();
  }

  function replay() {
    storyTime = 0;
    ambientExtra = 0;
    ended = false;
    playing = true;
    stageRoot.classList.remove("paused", "ended");
    audio.resetCues(0);
    audio.setPaused(false);
    updateHud();
    bumpHudActivity();
  }

  function seekTo(sec) {
    storyTime = D.clamp(sec, 0, S.TOTAL_DURATION);
    ambientExtra = 0;
    ended = storyTime >= S.TOTAL_DURATION;
    stageRoot.classList.toggle("ended", ended);
    audio.resetCues(storyTime);
    updateHud();
    bumpHudActivity();
  }

  function updateHud() {
    const pct = (storyTime / S.TOTAL_DURATION) * 100;
    timelineFill.style.width = pct + "%";
    timelineThumb.style.left = pct + "%";
    timelineWrap.setAttribute("aria-valuenow", storyTime.toFixed(1));

    const ch = S.getChapterAt(storyTime);
    chapterLabel.textContent = "CH." + ch.code + " // " + ch.title;
    timeReadout.textContent = formatTime(storyTime) + " / " + formatTime(S.TOTAL_DURATION);

    const btns = chapterNav.querySelectorAll(".chapter-btn");
    for (let i = 0; i < btns.length; i++) {
      btns[i].classList.toggle("current", i === ch.id);
    }
  }

  function bumpHudActivity() {
    hud.classList.remove("idle");
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(function () {
      if (playing && !ended && !scrubbing) {
        hud.classList.add("idle");
      }
    }, 2800);
  }

  // Timeline scrubbing pointer helpers
  function seekFromPointer(clientX) {
    const rect = timelineTrack.getBoundingClientRect();
    const ratio = D.clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    seekTo(ratio * S.TOTAL_DURATION);
  }

  timelineWrap.addEventListener("pointerdown", function (ev) {
    ev.stopPropagation();
    trySilentUnlock();
    scrubbing = true;
    wasPlayingBeforeScrub = playing;
    playing = false;
    audio.setPaused(true);
    timelineWrap.setPointerCapture(ev.pointerId);
    seekFromPointer(ev.clientX);
  });

  timelineWrap.addEventListener("pointermove", function (ev) {
    if (!scrubbing) return;
    seekFromPointer(ev.clientX);
  });

  timelineWrap.addEventListener("pointerup", function (ev) {
    if (!scrubbing) return;
    scrubbing = false;
    if (timelineWrap.hasPointerCapture(ev.pointerId)) {
      timelineWrap.releasePointerCapture(ev.pointerId);
    }
    if (wasPlayingBeforeScrub && storyTime < S.TOTAL_DURATION) {
      setPlaying(true);
    } else {
      stageRoot.classList.toggle("paused", !playing);
    }
  });

  // Button listeners
  btnPlay.addEventListener("click", function (ev) {
    ev.stopPropagation();
    trySilentUnlock();
    setPlaying(!playing);
  });

  btnReplay.addEventListener("click", function (ev) {
    ev.stopPropagation();
    trySilentUnlock();
    replay();
  });

  btnSound.addEventListener("click", function (ev) {
    ev.stopPropagation();
    userTouchedSound = true;
    audio.toggle();
    audio.resetCues(storyTime);
    audio.setPaused(!playing);
    syncSoundUI();
    bumpHudActivity();
  });

  // Clicking on the manga canvas unlocks audio silently & toggles Play/Pause
  canvas.addEventListener("click", function () {
    const unlockedNow = !userTouchedSound && !audio.unlocked;
    trySilentUnlock();
    // If this first click unlocked sound while playing, keep playing smoothly rather than abruptly pausing!
    if (unlockedNow && playing && !ended) {
      bumpHudActivity();
      return;
    }
    setPlaying(!playing);
  });

  stageRoot.addEventListener("pointermove", bumpHudActivity);

  // Keyboard shortcuts
  window.addEventListener("keydown", function (ev) {
    if (ev.code === "Space") {
      ev.preventDefault();
      trySilentUnlock();
      setPlaying(!playing);
    } else if (ev.key === "r" || ev.key === "R") {
      trySilentUnlock();
      replay();
    } else if (ev.key === "m" || ev.key === "M") {
      userTouchedSound = true;
      audio.toggle();
      audio.resetCues(storyTime);
      syncSoundUI();
    } else if (ev.code === "ArrowRight") {
      ev.preventDefault();
      seekTo(storyTime + 3.0);
    } else if (ev.code === "ArrowLeft") {
      ev.preventDefault();
      seekTo(storyTime - 3.0);
    }
  });

  window.addEventListener("resize", resizeCanvas);

  // Render loop
  function frame(nowMs) {
    if (!lastFrameMs) lastFrameMs = nowMs;
    const dt = Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;

    if (playing) {
      if (!ended) {
        storyTime += dt;
        if (storyTime >= S.TOTAL_DURATION) {
          storyTime = S.TOTAL_DURATION;
          ended = true;
          stageRoot.classList.add("ended");
          audio.setPaused(true);
          bumpHudActivity();
        }
      } else {
        // Keep final splash alive (breathing tiger, drifting petals, sunset glow)
        ambientExtra += dt;
      }
    }

    audio.update(storyTime, playing && !ended);
    updateHud();

    // Clear full viewport with dark manga ink margin
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#0b0c10";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Transform into logical 1920x1080 manga page space
    ctx.save();
    ctx.setTransform(
      viewScale * dpr,
      0,
      0,
      viewScale * dpr,
      viewOffsetX * dpr,
      viewOffsetY * dpr
    );

    ctx.beginPath();
    ctx.rect(0, 0, LOGICAL_W, LOGICAL_H);
    ctx.clip();

    const renderTime = ended ? (S.TOTAL_DURATION + ambientExtra) : storyTime;
    S.renderFrame(ctx, renderTime, patterns);
    ctx.restore();

    requestAnimationFrame(frame);
  }

  // Boot immediately (auto-play visuals without waiting for audio unlock)
  resizeCanvas();
  patterns = D.createPatterns(ctx);
  buildChapterUI();
  syncSoundUI();
  updateHud();
  bumpHudActivity();
  requestAnimationFrame(frame);
})();
