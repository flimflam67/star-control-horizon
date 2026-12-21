// Procedural Web Audio sound engine for STAR CONTROL: HORIZON
// Synthesizes adaptive ambient score, punchy military sci-fi combat SFX,
// and species-specific comms voice blips with zero external audio files.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.muted = false;
    this.masterVol = 0.65;
    this.musicVol = 0.34;
    this.sfxVol = 0.72;
    this.currentMood = 'title';
    this.droneNodes = [];
    this.noiseBuffer = null;
    this.pulseTimer = null;
    this.unlocked = false;
  }

  unlock() {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.masterVol;

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.005;
      comp.release.value = 0.16;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicVol;

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVol;

      this.musicGain.connect(comp);
      this.sfxGain.connect(comp);
      comp.connect(this.master);
      this.master.connect(this.ctx.destination);

      this._createNoiseBuffer();
      this._buildAmbientBed();
      this.unlocked = true;
      this.setMood(this.currentMood);
    } catch {
      // Ignore audio errors on restricted devices
    }
  }

  _createNoiseBuffer() {
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
  }

  _buildAmbientBed() {
    if (!this.ctx) return;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    filter.Q.value = 2.4;

    const padGain = this.ctx.createGain();
    padGain.gain.value = 0.16;
    filter.connect(padGain);
    padGain.connect(this.musicGain);

    const freqs = [55, 82.41, 110, 164.81];
    this.droneNodes = freqs.map((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = idx === 0 ? 'sawtooth' : idx === 1 ? 'triangle' : 'sine';
      osc.frequency.value = f;
      const g = this.ctx.createGain();
      g.gain.value = idx === 0 ? 0.35 : idx === 1 ? 0.25 : 0.18;
      osc.detune.value = (idx % 2 === 0 ? -1 : 1) * 5.5;
      osc.connect(g);
      g.connect(filter);
      osc.start();
      return { osc, g, baseFreq: f };
    });

    // Slow breathing LFO on filter cutoff
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 95;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    this.droneFilter = filter;
    this.dronePadGain = padGain;
  }

  setMood(mood) {
    this.currentMood = mood;
    if (!this.ctx || !this.droneFilter) return;
    const now = this.ctx.currentTime;
    if (this.pulseTimer) {
      clearInterval(this.pulseTimer);
      this.pulseTimer = null;
    }

    const profiles = {
      title: { cutoff: 260, gain: 0.22, freqs: [55, 82.41, 130.81, 164.81] },
      starmap: { cutoff: 220, gain: 0.18, freqs: [49, 73.42, 110, 146.83] },
      system: { cutoff: 300, gain: 0.16, freqs: [55, 92.5, 110, 164.81] },
      starbase: { cutoff: 360, gain: 0.15, freqs: [65.41, 98, 130.81, 196] },
      diplomacy: { cutoff: 240, gain: 0.17, freqs: [46.25, 69.3, 103.83, 138.59] },
      combat: { cutoff: 520, gain: 0.22, freqs: [41.2, 61.74, 82.41, 123.47] },
      victory: { cutoff: 640, gain: 0.22, freqs: [65.41, 98, 164.81, 196] },
      gameover: { cutoff: 170, gain: 0.2, freqs: [36.71, 55, 82.41, 98] },
    };

    const p = profiles[mood] || profiles.starmap;
    this.droneFilter.frequency.setTargetAtTime(p.cutoff, now, 0.9);
    this.dronePadGain.gain.setTargetAtTime(p.gain, now, 0.9);
    this.droneNodes.forEach((n, i) => {
      n.osc.frequency.setTargetAtTime(p.freqs[i] || n.baseFreq, now, 1.1);
    });

    if (mood === 'combat') {
      let step = 0;
      const pattern = [41.2, 41.2, 49.0, 41.2, 41.2, 55.0, 49.0, 41.2];
      this.pulseTimer = setInterval(() => {
        if (!this.ctx || this.currentMood !== 'combat' || this.muted) return;
        this._combatBassPulse(pattern[step % pattern.length], step % 4 === 0);
        step++;
      }, 280);
    }
  }

  _combatBassPulse(freq, accent) {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(accent ? 380 : 210, now);
    f.frequency.exponentialRampToValueAtTime(85, now + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(accent ? 0.16 : 0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(f);
    f.connect(g);
    g.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  setMuted(m) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : this.masterVol, this.ctx.currentTime, 0.04);
    }
  }

  setVolume(master, music, sfx) {
    this.masterVol = master;
    this.musicVol = music;
    this.sfxVol = sfx;
    if (!this.ctx) return;
    if (!this.muted) this.master.gain.setTargetAtTime(master, this.ctx.currentTime, 0.04);
    this.musicGain.gain.setTargetAtTime(music, this.ctx.currentTime, 0.04);
    this.sfxGain.gain.setTargetAtTime(sfx, this.ctx.currentTime, 0.04);
  }

  _ok() {
    return this.unlocked && this.ctx && !this.muted;
  }

  playUI(kind = 'click') {
    if (!this._ok()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    if (kind === 'hover') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(840, now + 0.03);
      g.gain.setValueAtTime(0.035, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    } else if (kind === 'confirm') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(380, now);
      osc.frequency.exponentialRampToValueAtTime(680, now + 0.09);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    } else if (kind === 'alert') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.setValueAtTime(390, now + 0.08);
      g.gain.setValueAtTime(0.07, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(260, now + 0.045);
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    }
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  _route(node, pan = 0) {
    if (pan && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(p);
      p.connect(this.sfxGain);
    } else {
      node.connect(this.sfxGain);
    }
  }

  playFactionMotif(faction) {
    if (!this._ok()) return;
    const motifs = {
      urquan: [110, 146.8, 110, 103.8],
      kohrah: [73.4, 77.8, 69.3],
      chenjesu: [523.3, 659.3, 784.0, 1046.5],
      spathi: [293.7, 349.2, 261.6, 392.0],
      yehat: [220, 329.6, 440, 392.0],
      melnorme: [392.0, 493.9, 587.3, 493.9],
      orz: [246.9, 311.1, 220, 370.0],
    };
    const notes = motifs[faction] || [261.6, 329.6, 392.0];
    notes.forEach((f, idx) => {
      const now = this.ctx.currentTime + idx * 0.16;
      const osc = this.ctx.createOscillator();
      osc.type = faction === 'chenjesu' ? 'sine' : faction === 'kohrah' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.055, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass'; flt.frequency.value = faction === 'chenjesu' ? 2800 : 1200;
      osc.connect(flt); flt.connect(g); g.connect(this.musicGain);
      osc.start(now); osc.stop(now + 0.36);
    });
  }

  playWeapon(kind, pan = 0) {
    if (!this._ok()) return;
    const now = this.ctx.currentTime;
    if (kind === 'railgun' || kind === 'pulse') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(kind === 'railgun' ? 1400 : 1900, now);
      f.frequency.exponentialRampToValueAtTime(220, now + 0.11);
      f.Q.value = 1.6;
      osc.frequency.setValueAtTime(kind === 'railgun' ? 360 : 520, now);
      osc.frequency.exponentialRampToValueAtTime(68, now + 0.11);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(kind === 'railgun' ? 0.13 : 0.075, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(f); f.connect(g); this._route(g, pan);
      osc.start(now); osc.stop(now + 0.13);
      this._noiseBurst(0.05, 1600, 0.06, 'lowpass', null, pan);
    } else if (kind === 'fusion' || kind === 'hellbore') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(kind === 'hellbore' ? 210 : 185, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.24);
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(1100, now);
      f.frequency.exponentialRampToValueAtTime(150, now + 0.25);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(f); f.connect(g); this._route(g, pan);
      osc.start(now); osc.stop(now + 0.29);
      this._noiseBurst(0.14, 580, 0.09, 'lowpass', null, pan);
    } else if (kind === 'missile') {
      this._noiseBurst(0.32, 950, 0.11, 'bandpass', 240, pan);
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.22);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
      osc.connect(g); this._route(g, pan);
      osc.start(now); osc.stop(now + 0.24);
    } else if (kind === 'pd') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1850, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.06);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.055, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(g); this._route(g, pan);
      osc.start(now); osc.stop(now + 0.07);
    } else if (kind === 'ring') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(95, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.9);
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(900, now);
      f.frequency.exponentialRampToValueAtTime(110, now + 0.9);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
      osc.connect(f); f.connect(g); this._route(g, pan);
      osc.start(now); osc.stop(now + 1.0);
      this._noiseBurst(0.65, 320, 0.16, 'lowpass', null, pan);
    } else if (kind === 'shard') {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(1120, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.24);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(g); this._route(g, pan);
      osc.start(now); osc.stop(now + 0.26);
    } else if (kind === 'chakram') {
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.linearRampToValueAtTime(145, now + 0.18);
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = 640; f.Q.value = 4.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.1, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(f); f.connect(g); this._route(g, pan);
      osc.start(now); osc.stop(now + 0.21);
    } else if (kind === 'shield') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(540, now + 0.08);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.045, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(g); this._route(g, pan);
      osc.start(now); osc.stop(now + 0.13);
    }
  }

  playHit(shielded = false, heavy = false, pan = 0) {
    if (!this._ok()) return;
    if (shielded) {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.08);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.055, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(g); this._route(g, pan);
      osc.start(now); osc.stop(now + 0.1);
    } else {
      this._noiseBurst(heavy ? 0.14 : 0.06, heavy ? 420 : 880, heavy ? 0.14 : 0.07, 'lowpass', null, pan);
    }
  }

  playExplosion(scale = 1.0, pan = 0) {
    if (!this._ok()) return;
    const now = this.ctx.currentTime;
    const dur = Math.min(1.6, 0.38 * scale);
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110 / Math.sqrt(scale), now);
    osc.frequency.exponentialRampToValueAtTime(22, now + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.42, 0.24 * scale), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g); this._route(g, pan);
    osc.start(now); osc.stop(now + dur + 0.05);
    this._noiseBurst(dur * 1.15, 290, Math.min(0.32, 0.19 * scale), 'lowpass', null, pan);
  }

  playWarp() {
    if (!this._ok()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(55, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.45);
    osc.frequency.exponentialRampToValueAtTime(38, now + 1.05);
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(180, now);
    f.frequency.exponentialRampToValueAtTime(2200, now + 0.45);
    f.frequency.exponentialRampToValueAtTime(160, now + 1.05);
    f.Q.value = 2.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.2, now + 0.42);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
    osc.connect(f); f.connect(g); g.connect(this.sfxGain);
    osc.start(now); osc.stop(now + 1.15);
  }

  playMineTick() {
    if (!this._ok()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520 + Math.random() * 140, now);
    osc.frequency.exponentialRampToValueAtTime(940, now + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g); g.connect(this.sfxGain);
    osc.start(now); osc.stop(now + 0.12);
  }

  playVoiceBlip(faction) {
    if (!this._ok()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const jitter = (Math.random() - 0.5) * 0.18;
    const cfg = {
      human: { type: 'triangle', f: 165 * (1 + jitter), d: 0.032, v: 0.032 },
      urquan: { type: 'sawtooth', f: 68 * (1 + jitter * 0.6), d: 0.055, v: 0.035 },
      kohrah: { type: 'square', f: 52 * (1 + jitter * 0.4), d: 0.06, v: 0.025 },
      chenjesu: { type: 'sine', f: 640 * (1 + jitter * 1.4), d: 0.065, v: 0.026 },
      spathi: { type: 'triangle', f: 410 * (1 + jitter * 1.6), d: 0.026, v: 0.03 },
      yehat: { type: 'sawtooth', f: 290 * (1 + jitter * 0.9), d: 0.035, v: 0.024 },
    }[faction] || { type: 'sine', f: 200, d: 0.03, v: 0.025 };

    osc.type = cfg.type;
    osc.frequency.setValueAtTime(cfg.f, now);
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = faction === 'chenjesu' ? 2800 : faction === 'kohrah' ? 420 : 980;
    g.gain.setValueAtTime(cfg.v, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + cfg.d);
    osc.connect(flt); flt.connect(g); g.connect(this.sfxGain);
    osc.start(now); osc.stop(now + cfg.d + 0.01);
  }

  _noiseBurst(duration, cutoff, gainVal, type = 'lowpass', endFreq = null, pan = 0) {
    if (!this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(cutoff, now);
    if (endFreq) f.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(f); f.connect(g); this._route(g, pan);
    src.start(now);
    src.stop(now + duration + 0.02);
  }
}
