// Fully procedural Web Audio: synthwave soundtrack, engine hum and SFX. No audio files needed.

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.musicVol = 0.6;
    this.sfxVol = 0.8;
    this.muted = false;      // ads / pause
    this.musicOn = false;
    this.bpm = 136;
    this.step = 0;
    this.nextTime = 0;
    this.intense = 0;        // 0 lobby, 1 race
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const c = this.ctx;
      this.master = c.createGain();
      this.master.connect(c.destination);
      this.comp = c.createDynamicsCompressor();
      this.comp.threshold.value = -14;
      this.comp.connect(this.master);
      this.music = c.createGain();
      this.music.connect(this.comp);
      this.sfx = c.createGain();
      this.sfx.connect(this.comp);
      // shared noise buffer
      const len = c.sampleRate * 1;
      this.noise = c.createBuffer(1, len, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // simple echo for the lead
      this.delay = c.createDelay(1);
      this.delay.delayTime.value = (60 / this.bpm) * 0.75;
      this.fb = c.createGain(); this.fb.gain.value = 0.32;
      this.delay.connect(this.fb); this.fb.connect(this.delay);
      this.delay.connect(this.music);
      this.applyVolumes();
      this.scheduler();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 1, t, 0.05);
    this.music.gain.setTargetAtTime(this.musicVol * 0.5, t, 0.05);
    this.sfx.gain.setTargetAtTime(this.sfxVol, t, 0.05);
  }
  setMusic(v) { this.musicVol = v; this.applyVolumes(); }
  setSfx(v) { this.sfxVol = v; this.applyVolumes(); }
  setMuted(m) { this.muted = m; this.applyVolumes(); }

  // ---------------- music sequencer ----------------
  startMusic(intense) { this.intense = intense; this.musicOn = true; }
  stopMusic() { this.musicOn = false; }

  scheduler() {
    const c = this.ctx;
    const spb = 60 / this.bpm / 4; // 16th notes
    const tick = () => {
      if (this.nextTime < c.currentTime) this.nextTime = c.currentTime + 0.05;
      while (this.nextTime < c.currentTime + 0.12) {
        if (this.musicOn && !this.muted) this.playStep(this.step, this.nextTime);
        this.step = (this.step + 1) % 256;
        this.nextTime += spb;
      }
    };
    setInterval(tick, 25);
  }

  playStep(step, t) {
    // A minor -> F -> C -> G progression, 1 bar each (16 steps)
    const prog = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
    const bar = Math.floor(step / 16) % 4;
    const s = step % 16;
    const chord = prog[bar];
    const race = this.intense > 0.5;
    const section = Math.floor(step / 64) % 4; // variation every 4 bars

    // kick
    if (s % 4 === 0 && (race || s === 0 || s === 8)) this.kick(t);
    // snare/clap
    if ((s === 4 || s === 12) && race) this.snare(t);
    // hats
    if (race && s % 2 === 1) this.hat(t, s % 4 === 3 ? 0.09 : 0.05);
    if (!race && s % 4 === 2) this.hat(t, 0.04);
    // bass: pulsing 8ths on chord root
    if (s % 2 === 0) {
      const root = chord[0] - 24 + (s % 8 === 6 ? 12 : 0);
      this.bass(t, root, race ? 0.22 : 0.14);
    }
    // arp
    if (race || section % 2 === 1) {
      const pat = [0, 1, 2, 1, 0, 2, 1, 2];
      const n = chord[pat[s % 8]] + 12 + (section === 3 && s >= 8 ? 12 : 0);
      this.lead(t, n, race ? 0.05 : 0.035);
    }
    // pad at bar start
    if (s === 0) chord.forEach((n) => this.pad(t, n, (60 / this.bpm) * 4));
  }

  mtof(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  kick(t) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 0.32);
  }
  snare(t) {
    const c = this.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.8;
    g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    src.connect(f); f.connect(g); g.connect(this.music); src.start(t, Math.random() * 0.5); src.stop(t + 0.2);
  }
  hat(t, v) {
    const c = this.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noise; f.type = 'highpass'; f.frequency.value = 7000;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    src.connect(f); f.connect(g); g.connect(this.music); src.start(t, Math.random() * 0.5); src.stop(t + 0.06);
  }
  bass(t, n, v) {
    const c = this.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.value = this.mtof(n);
    f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(180, t + 0.15);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(f); f.connect(g); g.connect(this.music); o.start(t); o.stop(t + 0.2);
  }
  lead(t, n, v) {
    const c = this.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = 'square'; o.frequency.value = this.mtof(n);
    f.type = 'lowpass'; f.frequency.value = 2400;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(f); f.connect(g); g.connect(this.music); g.connect(this.delay); o.start(t); o.stop(t + 0.14);
  }
  pad(t, n, dur) {
    const c = this.ctx, g = c.createGain(), f = c.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 1200;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.025, t + 0.4); g.gain.linearRampToValueAtTime(0, t + dur);
    [-7, 7].forEach((det) => {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = this.mtof(n); o.detune.value = det;
      o.connect(f); o.start(t); o.stop(t + dur + 0.05);
    });
    f.connect(g); g.connect(this.music);
  }

  // ---------------- engine ----------------
  engineStart() {
    if (!this.ctx || this.eng) return;
    const c = this.ctx;
    const g = c.createGain(); g.gain.value = 0;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600;
    const o1 = c.createOscillator(); o1.type = 'sawtooth';
    const o2 = c.createOscillator(); o2.type = 'square';
    const nz = c.createBufferSource(); nz.buffer = this.noise; nz.loop = true;
    const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 900; nf.Q.value = 0.5;
    const ng = c.createGain(); ng.gain.value = 0.0;
    o1.connect(f); o2.connect(f); f.connect(g); nz.connect(nf); nf.connect(ng); ng.connect(g);
    g.connect(this.sfx);
    o1.start(); o2.start(); nz.start();
    this.eng = { g, f, o1, o2, ng, nf };
  }
  engineUpdate(speedNorm, nitro) {
    if (!this.eng) return;
    const t = this.ctx.currentTime, e = this.eng;
    const base = 55 + speedNorm * 110;
    e.o1.frequency.setTargetAtTime(base, t, 0.08);
    e.o2.frequency.setTargetAtTime(base * 1.505, t, 0.08);
    e.f.frequency.setTargetAtTime(400 + speedNorm * 1400 + (nitro ? 900 : 0), t, 0.1);
    e.ng.gain.setTargetAtTime(0.05 + speedNorm * 0.12 + (nitro ? 0.15 : 0), t, 0.1);
    e.nf.frequency.setTargetAtTime(600 + speedNorm * 1500, t, 0.1);
    e.g.gain.setTargetAtTime(0.09, t, 0.2);
  }
  engineStop() {
    if (!this.eng) return;
    const e = this.eng, t = this.ctx.currentTime;
    e.g.gain.setTargetAtTime(0, t, 0.08);
    setTimeout(() => { try { e.o1.stop(); e.o2.stop(); } catch (x) {} }, 400);
    this.eng = null;
  }

  // ---------------- sfx ----------------
  tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + dur + 0.02);
  }
  noiseBurst(dur, from, to, vol = 0.3, type = 'bandpass') {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noise; src.loop = true; f.type = type; f.Q.value = 1.2;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.sfx); src.start(t); src.stop(t + dur + 0.05);
  }
  ring(combo) {
    const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
    const n = 76 + scale[Math.min(combo, scale.length - 1)];
    this.tone(this.mtof(n), 0.18, 'triangle', 0.12);
    this.tone(this.mtof(n + 12), 0.1, 'sine', 0.05);
  }
  nitro() { this.noiseBurst(0.6, 300, 4000, 0.35); this.tone(80, 0.5, 'sawtooth', 0.1, 300); }
  boostPad() { this.tone(300, 0.35, 'sawtooth', 0.12, 1200); this.noiseBurst(0.4, 800, 5000, 0.2); }
  nearMiss() { this.noiseBurst(0.35, 3000, 400, 0.4); }
  gate() {
    [0, 4, 7, 12].forEach((d, i) => this.tone(this.mtof(64 + d), 0.9, 'sawtooth', 0.07, null, i * 0.05));
    this.tone(this.mtof(88), 0.6, 'sine', 0.1, null, 0.2);
  }
  powerup() { [0, 7, 12, 19].forEach((d, i) => this.tone(this.mtof(72 + d), 0.2, 'square', 0.06, null, i * 0.06)); }
  warn() { this.tone(880, 0.12, 'square', 0.1); }
  hit() { this.noiseBurst(0.3, 2000, 200, 0.5, 'lowpass'); this.tone(120, 0.3, 'sawtooth', 0.2, 40); }
  shieldHit() { this.tone(1200, 0.4, 'sine', 0.2, 300); this.noiseBurst(0.3, 5000, 1000, 0.2); }
  crash() {
    this.noiseBurst(1.2, 6000, 100, 0.6, 'lowpass');
    this.tone(400, 1.0, 'sawtooth', 0.25, 30);
    for (let i = 0; i < 6; i++) this.tone(2000 + Math.random() * 3000, 0.06, 'square', 0.06, 200, i * 0.07);
  }
  click() { this.tone(1400, 0.05, 'square', 0.05); }
  buy() { this.tone(this.mtof(79), 0.1, 'triangle', 0.12); this.tone(this.mtof(86), 0.25, 'triangle', 0.12, null, 0.08); }
  deny() { this.tone(200, 0.2, 'square', 0.08, 120); }
  go() { this.tone(this.mtof(81), 0.5, 'sawtooth', 0.12); }
  count() { this.tone(this.mtof(69), 0.2, 'sawtooth', 0.1); }
}

export const Audio = new AudioEngine();
