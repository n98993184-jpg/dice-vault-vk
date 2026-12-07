// Gem Flow: Hexa Sort — Procedural Web Audio Harmonic Crystal & Marimba Synthesizer
// Zero external MP3s. Ascending Lydian/Pentatonic pitches on cascade tile flips!

const SCALE_FREQS = [
  329.63, // E4
  369.99, // F#4
  415.30, // G#4
  493.88, // B4
  554.37, // C#5
  659.25, // E5
  739.99, // F#5
  830.61, // G#5
  987.77, // B5
  1108.73, // C#6
  1318.51, // E6
  1479.98, // F#6
  1661.22, // G#6
  1975.53, // B6
];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.paused = false;
    this._gestureBound = false;
    this._bindUnlock();
  }

  _bindUnlock() {
    if (this._gestureBound || typeof window === 'undefined') return;
    this._gestureBound = true;
    const unlock = () => {
      this._ensureCtx();
      if (this.ctx && this.ctx.state === 'suspended' && !this.paused) {
        this.ctx.resume().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  _ensureCtx() {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted || this.paused ? 0 : 0.42;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended' && !this.paused) {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _canPlay() {
    if (this.muted || this.paused) return false;
    return Boolean(this._ensureCtx() && this.master);
  }

  _syncGain() {
    if (!this.ctx || !this.master) return;
    const target = this.muted || this.paused ? 0 : 0.42;
    try {
      this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    } catch {
      this.master.gain.value = target;
    }
  }

  setMuted(m) {
    this.muted = Boolean(m);
    this._syncGain();
  }

  isMuted() {
    return this.muted;
  }

  setPaused(p) {
    this.paused = Boolean(p);
    this._syncGain();
    if (!this.ctx) return;
    if (this.paused && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    } else if (!this.paused && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _marimbaNote(freq, { delay = 0, duration = 0.2, gain = 0.22, shimmer = true } = {}) {
    if (!this._canPlay()) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;

    // Warm marimba fundamental
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(gain, start + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(env);
    env.connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.02);

    // Crystal harmonic overtone (4th harmonic decay like marimba/celesta)
    if (shimmer) {
      const over = ctx.createOscillator();
      const oEnv = ctx.createGain();
      over.type = 'triangle';
      over.frequency.setValueAtTime(freq * 2, start);
      oEnv.gain.setValueAtTime(0.0001, start);
      oEnv.gain.linearRampToValueAtTime(gain * 0.28, start + 0.004);
      oEnv.gain.exponentialRampToValueAtTime(0.0001, start + duration * 0.45);
      over.connect(oEnv);
      oEnv.connect(this.master);
      over.start(start);
      over.stop(start + duration * 0.5 + 0.02);
    }
  }

  playClick() {
    this._marimbaNote(587.33, { duration: 0.06, gain: 0.14, shimmer: false });
  }

  playPickup() {
    this._marimbaNote(440, { duration: 0.075, gain: 0.15, shimmer: false });
  }

  playPlace() {
    if (!this._canPlay()) return;
    this._marimbaNote(261.63, { duration: 0.09, gain: 0.22, shimmer: false });
    this._marimbaNote(392.0, { delay: 0.02, duration: 0.11, gain: 0.16, shimmer: true });
  }

  // Signature ASMR Hexa Sort ascending crystal/marimba tile flip!
  playTileFlip(stepIndex = 0, combo = 1) {
    if (!this._canPlay()) return;
    const idx = Math.min(SCALE_FREQS.length - 1, Math.max(0, stepIndex + (combo - 1) * 2));
    const freq = SCALE_FREQS[idx];
    this._marimbaNote(freq, { duration: 0.16, gain: 0.18, shimmer: true });
  }

  // Sparkling crystal chord when 10+ gems clear!
  playStackClear(combo = 1) {
    if (!this._canPlay()) return;
    const baseIdx = Math.min(5, Math.max(0, (combo - 1) * 2));
    const chord = [
      SCALE_FREQS[baseIdx],
      SCALE_FREQS[baseIdx + 2],
      SCALE_FREQS[baseIdx + 4],
      SCALE_FREQS[Math.min(SCALE_FREQS.length - 1, baseIdx + 6)],
    ];
    chord.forEach((f, i) => {
      this._marimbaNote(f, {
        delay: i * 0.045,
        duration: 0.34,
        gain: 0.2,
        shimmer: true,
      });
    });
  }

  playHammer() {
    if (!this._canPlay()) return;
    this._marimbaNote(185, { duration: 0.18, gain: 0.28, shimmer: false });
    this._marimbaNote(740, { delay: 0.04, duration: 0.22, gain: 0.18, shimmer: true });
    this._marimbaNote(1108.73, { delay: 0.09, duration: 0.25, gain: 0.16, shimmer: true });
  }

  playBooster() {
    if (!this._canPlay()) return;
    [554.37, 659.25, 830.61, 1108.73].forEach((f, i) => {
      this._marimbaNote(f, { delay: i * 0.04, duration: 0.22, gain: 0.17, shimmer: true });
    });
  }

  playLevelWin() {
    if (!this._canPlay()) return;
    const fanfare = [554.37, 659.25, 830.61, 1108.73, 1318.51, 1661.22];
    fanfare.forEach((f, i) => {
      this._marimbaNote(f, { delay: i * 0.065, duration: 0.42, gain: 0.22, shimmer: true });
    });
  }

  playFail() {
    if (!this._canPlay()) return;
    [329.63, 293.66, 246.94].forEach((f, i) => {
      this._marimbaNote(f, { delay: i * 0.1, duration: 0.3, gain: 0.2, shimmer: false });
    });
  }
}

export const audio = new AudioEngine();
export default audio;
