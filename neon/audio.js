(function () {
  "use strict";

  class MangaAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.enabled = false;
      this.unlocked = false;
      this.noiseBuffer = null;
      this.firedCues = new Set();

      // Continuous synth nodes
      this.engineOsc1 = null;
      this.engineOsc2 = null;
      this.engineFilter = null;
      this.engineGain = null;

      this.rainNode = null;
      this.rainFilter = null;
      this.rainGain = null;

      this.purrOsc = null;
      this.purrLfo = null;
      this.purrGain = null;

      this.lastTime = 0;
    }

    initContext() {
      if (this.ctx) return true;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      try {
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.0;
        this.master.connect(this.ctx.destination);
        this.noiseBuffer = this.createNoiseBuffer(2.5);
        this.setupContinuousBeds();
        return true;
      } catch (_err) {
        return false;
      }
    }

    createNoiseBuffer(seconds) {
      const length = Math.floor(this.ctx.sampleRate * seconds);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    setupContinuousBeds() {
      const ctx = this.ctx;

      // 2.3L DISI Turbo engine rumble bed
      this.engineOsc1 = ctx.createOscillator();
      this.engineOsc2 = ctx.createOscillator();
      this.engineOsc1.type = "sawtooth";
      this.engineOsc2.type = "triangle";
      this.engineOsc1.frequency.value = 82;
      this.engineOsc2.frequency.value = 164;

      this.engineFilter = ctx.createBiquadFilter();
      this.engineFilter.type = "lowpass";
      this.engineFilter.frequency.value = 320;
      this.engineFilter.Q.value = 3.2;

      this.engineGain = ctx.createGain();
      this.engineGain.gain.value = 0.0;

      this.engineOsc1.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.master);
      this.engineOsc1.start();
      this.engineOsc2.start();

      // Night wind / light drizzle bed
      this.rainNode = ctx.createBufferSource();
      this.rainNode.buffer = this.noiseBuffer;
      this.rainNode.loop = true;

      this.rainFilter = ctx.createBiquadFilter();
      this.rainFilter.type = "bandpass";
      this.rainFilter.frequency.value = 1600;
      this.rainFilter.Q.value = 0.6;

      this.rainGain = ctx.createGain();
      this.rainGain.gain.value = 0.0;

      this.rainNode.connect(this.rainFilter);
      this.rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.master);
      this.rainNode.start();

      // Deep affectionate tiger purr bed
      this.purrOsc = ctx.createOscillator();
      this.purrOsc.type = "triangle";
      this.purrOsc.frequency.value = 34;

      this.purrLfo = ctx.createOscillator();
      this.purrLfo.type = "sine";
      this.purrLfo.frequency.value = 18;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0.055;

      const purrFilter = ctx.createBiquadFilter();
      purrFilter.type = "lowpass";
      purrFilter.frequency.value = 110;

      this.purrGain = ctx.createGain();
      this.purrGain.gain.value = 0.0;

      this.purrOsc.connect(purrFilter);
      purrFilter.connect(this.purrGain);
      this.purrLfo.connect(lfoDepth);
      lfoDepth.connect(this.purrGain.gain);
      this.purrGain.connect(this.master);
      this.purrOsc.start();
      this.purrLfo.start();
    }

    unlockAndEnable() {
      if (!this.initContext()) return false;
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(function () {});
      }
      this.unlocked = true;
      this.enabled = true;
      this.fadeMaster(0.42, 0.12);
      return true;
    }

    toggle() {
      if (!this.unlocked) {
        return this.unlockAndEnable();
      }
      this.enabled = !this.enabled;
      if (this.enabled && this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(function () {});
      }
      this.fadeMaster(this.enabled ? 0.42 : 0.0, 0.1);
      return this.enabled;
    }

    setPaused(isPaused) {
      if (!this.ctx || !this.master) return;
      if (isPaused) {
        this.fadeMaster(0.0, 0.08);
      } else if (this.enabled) {
        if (this.ctx.state === "suspended") {
          this.ctx.resume().catch(function () {});
        }
        this.fadeMaster(0.42, 0.1);
      }
    }

    fadeMaster(target, duration) {
      if (!this.ctx || !this.master) return;
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(target, now, Math.max(0.02, duration));
    }

    resetCues(fromTime) {
      this.firedCues.clear();
      this.lastTime = fromTime || 0;
      // Mark earlier cues as fired so seeking doesn't trigger past sounds
      const cueTimes = this.getCueList();
      for (let i = 0; i < cueTimes.length; i++) {
        if (cueTimes[i].t < this.lastTime - 0.15) {
          this.firedCues.add(cueTimes[i].id);
        }
      }
    }

    getCueList() {
      return [
        { id: "ch1-open", t: 0.15, fn: () => this.playImpact(95, 0.25) },
        { id: "ch1-flutter1", t: 2.75, fn: () => this.playTurboFlutter() },
        { id: "ch1-panel3", t: 4.55, fn: () => this.playWhoosh(0.16) },
        { id: "ch1-panel4", t: 7.45, fn: () => this.playWhoosh(0.22) },
        { id: "ch1-flutter2", t: 9.2, fn: () => this.playTurboFlutter() },

        { id: "ch2-open", t: 11.55, fn: () => this.playWhoosh(0.18) },
        { id: "ch2-mew1", t: 12.6, fn: () => this.playKittenMew(1.0) },
        { id: "ch2-mew2", t: 13.45, fn: () => this.playKittenMew(1.18) },
        { id: "ch2-react", t: 14.05, fn: () => this.playImpact(140, 0.18) },
        { id: "ch2-brake", t: 15.65, fn: () => this.playTireScreech() },

        { id: "ch3-open", t: 21.6, fn: () => this.playWhoosh(0.15) },
        { id: "ch3-mew3", t: 22.3, fn: () => this.playKittenMew(0.95) },
        { id: "ch3-dash", t: 24.6, fn: () => this.playTurboFlutter() },
        { id: "ch3-vet", t: 27.1, fn: () => this.playWhoosh(0.18) },
        { id: "ch3-warm", t: 29.1, fn: () => this.playWarmChime() },

        { id: "ch4-skip", t: 32.05, fn: () => this.playTaikoHit() },
        { id: "ch4-paw", t: 34.35, fn: () => this.playImpact(58, 0.34) },
        { id: "ch4-swish", t: 36.65, fn: () => this.playWhoosh(0.2) },
        { id: "ch4-roar", t: 38.9, fn: () => this.playTigerRoar() },

        { id: "ch5-chord1", t: 43.1, fn: () => this.playEndingChord([261.63, 329.63, 392.0, 493.88], 3.4) },
        { id: "ch5-chord2", t: 46.5, fn: () => this.playEndingChord([220.0, 261.63, 329.63, 392.0], 3.4) },
        { id: "ch5-chord3", t: 49.9, fn: () => this.playEndingChord([174.61, 220.0, 261.63, 349.23], 4.2) }
      ];
    }

    update(t, isPlaying) {
      if (!this.ctx || !this.enabled || !isPlaying) return;

      const now = this.ctx.currentTime;

      // Update continuous engine bed
      let engVol = 0.0;
      let engFreq = 72;
      let engCutoff = 260;

      if (t >= 0.0 && t < 11.5) {
        // Spirited touge climb with shifts
        const revWave = Math.sin(t * 1.45) * 0.5 + 0.5;
        engVol = 0.13;
        engFreq = 68 + revWave * 54 + (t > 7.4 ? 18 : 0);
        engCutoff = 260 + revWave * 420;
      } else if (t >= 11.5 && t < 15.6) {
        engVol = 0.09;
        engFreq = 95 - (t - 11.5) * 4;
        engCutoff = 280;
      } else if (t >= 15.6 && t < 19.2) {
        // Braking hard down to idle
        const k = Math.max(0, 1 - (t - 15.6) / 3.2);
        engVol = 0.04 + k * 0.07;
        engFreq = 46 + k * 55;
        engCutoff = 160 + k * 240;
      } else if (t >= 24.4 && t < 28.9) {
        // Urgent downhill sprint to vet
        const rev2 = Math.sin((t - 24.4) * 2.1) * 0.5 + 0.5;
        engVol = 0.12;
        engFreq = 76 + rev2 * 48;
        engCutoff = 320 + rev2 * 360;
      }

      this.engineGain.gain.setTargetAtTime(engVol, now, 0.08);
      this.engineOsc1.frequency.setTargetAtTime(engFreq, now, 0.06);
      this.engineOsc2.frequency.setTargetAtTime(engFreq * 2.01, now, 0.06);
      this.engineFilter.frequency.setTargetAtTime(engCutoff, now, 0.08);

      // Night rain / wind bed in Chapters 2 & 3
      const rainVol = (t >= 11.4 && t < 29.0) ? 0.065 : (t < 11.4 ? 0.025 : 0.0);
      this.rainGain.gain.setTargetAtTime(rainVol, now, 0.18);

      // Gentle tiger purr in Chapter 5
      const purrVol = (t >= 43.2 && t <= 54.0) ? 0.095 : 0.0;
      this.purrGain.gain.setTargetAtTime(purrVol, now, 0.25);

      // Trigger discrete timeline cues
      const cues = this.getCueList();
      for (let i = 0; i < cues.length; i++) {
        const cue = cues[i];
        if (!this.firedCues.has(cue.id) && t >= cue.t && t < cue.t + 0.5) {
          this.firedCues.add(cue.id);
          cue.fn();
        }
      }
      this.lastTime = t;
    }

    playTurboFlutter() {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      // Classic STU-TU-TU-TU compressor surge flutter
      const pulses = [0, 0.085, 0.17, 0.255, 0.34];
      for (let i = 0; i < pulses.length; i++) {
        const start = now + pulses[i];
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;

        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(2400 - i * 260, start);
        bp.Q.value = 5.5;

        const gain = ctx.createGain();
        const peak = 0.22 * (1 - i * 0.15);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(peak, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.075);

        src.connect(bp);
        bp.connect(gain);
        gain.connect(this.master);
        src.start(start);
        src.stop(start + 0.085);
      }
    }

    playTireScreech() {
      const ctx = this.ctx;
      const now = ctx.currentTime;

      // Squealing rubber harmonic + filtered noise
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = "sawtooth";
      osc2.type = "square";
      osc1.frequency.setValueAtTime(1180, now);
      osc1.frequency.exponentialRampToValueAtTime(760, now + 1.55);
      osc2.frequency.setValueAtTime(1235, now);
      osc2.frequency.exponentialRampToValueAtTime(790, now + 1.55);

      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1400, now);
      bp.Q.value = 6;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.08);
      gain.gain.setValueAtTime(0.14, now + 1.1);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.75);

      osc1.connect(bp);
      osc2.connect(bp);
      bp.connect(gain);
      gain.connect(this.master);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 1.8);
      osc2.stop(now + 1.8);

      // Braking impact thud
      this.playImpact(78, 0.28);
    }

    playKittenMew(pitchScale) {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const p = pitchScale || 1.0;

      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(680 * p, now);
      osc.frequency.exponentialRampToValueAtTime(1080 * p, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(620 * p, now + 0.42);

      const formant = ctx.createBiquadFilter();
      formant.type = "bandpass";
      formant.frequency.setValueAtTime(1450 * p, now);
      formant.Q.value = 3.5;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      osc.connect(formant);
      formant.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.48);
    }

    playImpact(baseFreq, volume) {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(baseFreq || 100, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.26);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume || 0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.3);
    }

    playTaikoHit() {
      this.playImpact(125, 0.36);
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(600, now);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      src.connect(lp);
      lp.connect(gain);
      gain.connect(this.master);
      src.start(now);
      src.stop(now + 0.2);
    }

    playWhoosh(vol) {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(320, now);
      bp.frequency.exponentialRampToValueAtTime(1600, now + 0.14);
      bp.frequency.exponentialRampToValueAtTime(420, now + 0.28);
      bp.Q.value = 1.4;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(vol || 0.16, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(this.master);
      src.start(now);
      src.stop(now + 0.32);
    }

    playWarmChime() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      const ctx = this.ctx;
      const now = ctx.currentTime;
      for (let i = 0; i < notes.length; i++) {
        const start = now + i * 0.14;
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(notes[i], start);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.11, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 1.1);
        osc.connect(gain);
        gain.connect(this.master);
        osc.start(start);
        osc.stop(start + 1.15);
      }
    }

    playTigerRoar() {
      const ctx = this.ctx;
      const now = ctx.currentTime;

      // Deep vocal growl oscillator
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(135, now);
      osc.frequency.linearRampToValueAtTime(92, now + 0.45);
      osc.frequency.exponentialRampToValueAtTime(52, now + 1.4);

      const growlFilter = ctx.createBiquadFilter();
      growlFilter.type = "bandpass";
      growlFilter.frequency.setValueAtTime(460, now);
      growlFilter.frequency.exponentialRampToValueAtTime(210, now + 1.35);
      growlFilter.Q.value = 2.4;

      const oscGain = ctx.createGain();
      oscGain.gain.setValueAtTime(0.001, now);
      oscGain.gain.linearRampToValueAtTime(0.28, now + 0.16);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 1.45);

      osc.connect(growlFilter);
      growlFilter.connect(oscGain);
      oscGain.connect(this.master);
      osc.start(now);
      osc.stop(now + 1.5);

      // Breath roar noise layer
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const noiseBp = ctx.createBiquadFilter();
      noiseBp.type = "bandpass";
      noiseBp.frequency.setValueAtTime(700, now);
      noiseBp.frequency.exponentialRampToValueAtTime(280, now + 1.3);
      noiseBp.Q.value = 1.6;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.24, now + 0.18);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);

      src.connect(noiseBp);
      noiseBp.connect(nGain);
      nGain.connect(this.master);
      src.start(now);
      src.stop(now + 1.45);
    }

    playEndingChord(freqs, duration) {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      for (let i = 0; i < freqs.length; i++) {
        const start = now + i * 0.08;
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freqs[i], start);

        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 1100;

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.075, start + 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

        osc.connect(lp);
        lp.connect(gain);
        gain.connect(this.master);
        osc.start(start);
        osc.stop(start + duration + 0.1);
      }
    }
  }

  window.MangaAudio = MangaAudio;
})();
