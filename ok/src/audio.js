// Dice Vault: Royal Run — Procedural Web Audio API Synthesizer
// Zero external MP3/WAV assets. Clean unlock on first gesture, honors mute & tab/ad pause.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = false;
    this.paused = false;
    this._gestureBound = false;
    this._bindUnlockGesture();
  }

  _bindUnlockGesture() {
    if (this._gestureBound || typeof window === 'undefined') return;
    this._gestureBound = true;
    const unlock = () => {
      this._ensureContext();
      if (this.ctx && this.ctx.state === 'suspended' && !this.paused) {
        this.ctx.resume().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  _ensureContext() {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted || this.paused ? 0 : 0.45;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended' && !this.paused) {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _canPlay() {
    if (this.muted || this.paused) return false;
    const ctx = this._ensureContext();
    return Boolean(ctx && this.masterGain);
  }

  _syncGain() {
    if (!this.ctx || !this.masterGain) return;
    const target = this.muted || this.paused ? 0 : 0.45;
    try {
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    } catch {
      this.masterGain.gain.value = target;
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this._syncGain();
  }

  isMuted() {
    return this.muted;
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    this._syncGain();
    if (!this.ctx) return;
    if (this.paused) {
      if (this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    } else if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _tone({ freq = 440, endFreq = null, type = 'sine', duration = 0.15, gain = 0.25, delay = 0, attack = 0.006 }) {
    if (!this._canPlay()) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    }

    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(gain, start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  _noiseBurst({ duration = 0.06, delay = 0, filterFreq = 1800, gain = 0.18 }) {
    if (!this._canPlay()) return;
    const ctx = this.ctx;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.45));
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.6;

    const env = ctx.createGain();
    const start = ctx.currentTime + delay;
    env.gain.setValueAtTime(gain, start);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);
    src.start(start);
  }

  playDiceRoll() {
    if (!this._canPlay()) return;
    // Crisp gemstone tumble clatter across 5 micro-impacts
    for (let i = 0; i < 5; i++) {
      const delay = i * 0.045 + Math.random() * 0.015;
      this._noiseBurst({
        duration: 0.04,
        delay,
        filterFreq: 1400 + i * 260 + Math.random() * 250,
        gain: 0.18,
      });
      this._tone({
        freq: 280 + i * 55 + Math.random() * 40,
        endFreq: 170,
        type: 'triangle',
        duration: 0.045,
        gain: 0.12,
        delay,
      });
    }
  }

  playDiceTick(index = 0) {
    if (!this._canPlay()) return;
    const base = 520 + (index % 6) * 75;
    this._tone({
      freq: base,
      endFreq: base * 1.18,
      type: 'triangle',
      duration: 0.055,
      gain: 0.16,
    });
    this._noiseBurst({ duration: 0.025, filterFreq: 2600, gain: 0.1 });
  }

  playDiceLock(locked = true) {
    if (!this._canPlay()) return;
    if (locked) {
      // Crisp gold clasp lock
      this._tone({ freq: 740, endFreq: 1120, type: 'sine', duration: 0.08, gain: 0.22 });
      this._tone({ freq: 1480, type: 'triangle', duration: 0.07, gain: 0.12, delay: 0.03 });
    } else {
      // Soft release click
      this._tone({ freq: 620, endFreq: 390, type: 'sine', duration: 0.07, gain: 0.16 });
    }
  }

  playComboWin(tier = 2) {
    if (!this._canPlay()) return;
    const clamped = Math.max(1, Math.min(9, tier));
    // Pentatonic radiant chord ascending with combo tier
    const scale = [392.0, 440.0, 493.88, 587.33, 659.25, 783.99, 880.0, 987.77, 1174.66];
    const noteCount = clamped >= 7 ? 5 : clamped >= 4 ? 4 : 3;
    const rootIdx = Math.min(scale.length - noteCount, Math.max(0, clamped - 2));

    for (let i = 0; i < noteCount; i++) {
      const freq = scale[rootIdx + i];
      this._tone({
        freq,
        type: clamped >= 6 ? 'triangle' : 'sine',
        duration: 0.24 + clamped * 0.025,
        gain: 0.18,
        delay: i * 0.055,
      });
      if (clamped >= 5) {
        this._tone({
          freq: freq * 2,
          type: 'sine',
          duration: 0.2,
          gain: 0.07,
          delay: i * 0.055 + 0.02,
        });
      }
    }
  }

  playCashOut() {
    if (!this._canPlay()) return;
    // Shimmering gold coin cascade + warm royal chord
    const coins = [1046.5, 1318.5, 1567.98, 2093.0, 1760.0, 2349.32];
    coins.forEach((f, i) => {
      this._tone({
        freq: f,
        type: 'sine',
        duration: 0.22,
        gain: 0.14,
        delay: i * 0.045,
      });
    });
    // Warm vault bass chord
    this._tone({ freq: 261.63, type: 'triangle', duration: 0.45, gain: 0.18, delay: 0.05 });
    this._tone({ freq: 392.0, type: 'triangle', duration: 0.45, gain: 0.14, delay: 0.08 });
  }

  playBust() {
    if (!this._canPlay()) return;
    // Heavy vault door lock slam + descending low brass
    this._noiseBurst({ duration: 0.12, filterFreq: 420, gain: 0.26 });
    this._tone({ freq: 185, endFreq: 72, type: 'sawtooth', duration: 0.34, gain: 0.22 });
    this._tone({ freq: 155, endFreq: 64, type: 'triangle', duration: 0.42, gain: 0.24, delay: 0.1 });
  }

  playFeverStart() {
    if (!this._canPlay()) return;
    // Radiant ascending crystal fanfare
    const arp = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    arp.forEach((freq, i) => {
      this._tone({
        freq,
        type: 'triangle',
        duration: 0.32,
        gain: 0.2,
        delay: i * 0.05,
      });
    });
    this._tone({ freq: 261.63, endFreq: 523.25, type: 'sawtooth', duration: 0.38, gain: 0.1, delay: 0.02 });
  }

  playChestOpen(rarity = 'common') {
    if (!this._canPlay()) return;
    const profiles = {
      common: [440, 554.37, 659.25],
      rare: [523.25, 659.25, 783.99, 1046.5],
      epic: [587.33, 739.99, 880, 1174.66, 1479.98],
      mythic: [523.25, 659.25, 783.99, 987.77, 1318.51, 1567.98, 2093.0],
    };
    const notes = profiles[rarity] || profiles.common;
    this._noiseBurst({ duration: 0.08, filterFreq: 1100, gain: 0.16 });
    notes.forEach((freq, i) => {
      this._tone({
        freq,
        type: rarity === 'mythic' || rarity === 'epic' ? 'triangle' : 'sine',
        duration: 0.3 + i * 0.03,
        gain: 0.18,
        delay: 0.05 + i * 0.055,
      });
    });
  }

  playButtonClick() {
    if (!this._canPlay()) return;
    this._tone({ freq: 680, endFreq: 480, type: 'sine', duration: 0.04, gain: 0.12 });
  }

  playPurchase() {
    if (!this._canPlay()) return;
    this._tone({ freq: 880, type: 'sine', duration: 0.14, gain: 0.18 });
    this._tone({ freq: 1174.66, type: 'sine', duration: 0.22, gain: 0.2, delay: 0.08 });
    this._tone({ freq: 1760, type: 'triangle', duration: 0.28, gain: 0.14, delay: 0.15 });
  }
}

export const audio = new AudioEngine();
export default audio;
