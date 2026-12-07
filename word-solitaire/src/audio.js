// Word Solitaire: Associations — Procedural Web Audio Synthesizer
// Crisp linen card flicks, warm wood snaps, harmonic stack chimes, category fanfares.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.paused = false;
    this._bindUnlock();
  }

  _bindUnlock() {
    if (typeof window === 'undefined') return;
    const unlock = () => {
      this._ensure();
      if (this.ctx && this.ctx.state === 'suspended' && !this.paused) {
        this.ctx.resume().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  _ensure() {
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
    return Boolean(this._ensure() && this.master);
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

  _tone({ freq = 440, endFreq = null, type = 'sine', duration = 0.14, gain = 0.2, delay = 0, attack = 0.005 }) {
    if (!this._canPlay()) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), start + duration);
    }
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(gain, start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(env);
    env.connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  _noise({ duration = 0.055, filterFreq = 2200, gain = 0.14, delay = 0 }) {
    if (!this._canPlay()) return;
    const ctx = this.ctx;
    const count = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, count, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < count; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (count * 0.38));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.4;
    const env = ctx.createGain();
    const start = ctx.currentTime + delay;
    env.gain.setValueAtTime(gain, start);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    src.connect(filter);
    filter.connect(env);
    env.connect(this.master);
    src.start(start);
  }

  playCardFlick() {
    if (!this._canPlay()) return;
    this._noise({ duration: 0.05, filterFreq: 2600, gain: 0.16 });
    this._tone({ freq: 420, endFreq: 560, type: 'triangle', duration: 0.045, gain: 0.09 });
  }

  playCardFlip() {
    if (!this._canPlay()) return;
    this._noise({ duration: 0.045, filterFreq: 3100, gain: 0.14 });
    this._tone({ freq: 580, endFreq: 740, type: 'sine', duration: 0.06, gain: 0.11 });
  }

  playStackChime(step = 0) {
    if (!this._canPlay()) return;
    // Ascending warm pentatonic chime as a category fills (0..5)
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
    const freq = scale[Math.min(scale.length - 1, Math.max(0, step))];
    this._noise({ duration: 0.03, filterFreq: 1900, gain: 0.09 });
    this._tone({ freq, type: 'triangle', duration: 0.18, gain: 0.19 });
    this._tone({ freq: freq * 2, type: 'sine', duration: 0.14, gain: 0.07, delay: 0.025 });
  }

  playCategoryComplete() {
    if (!this._canPlay()) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((f, i) => {
      this._tone({ freq: f, type: 'triangle', duration: 0.28, gain: 0.18, delay: i * 0.055 });
    });
  }

  playLevelWin() {
    if (!this._canPlay()) return;
    const arp = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51, 1567.98];
    arp.forEach((f, i) => {
      this._tone({ freq: f, type: i >= 4 ? 'triangle' : 'sine', duration: 0.34, gain: 0.17, delay: i * 0.06 });
    });
    this._tone({ freq: 261.63, type: 'triangle', duration: 0.55, gain: 0.16, delay: 0.04 });
  }

  playError() {
    if (!this._canPlay()) return;
    this._tone({ freq: 210, endFreq: 145, type: 'triangle', duration: 0.12, gain: 0.16 });
  }

  playMagic() {
    if (!this._canPlay()) return;
    const notes = [659.25, 880.0, 1174.66, 1567.98];
    notes.forEach((f, i) => {
      this._tone({ freq: f, type: 'sine', duration: 0.2, gain: 0.14, delay: i * 0.045 });
    });
  }

  playClick() {
    if (!this._canPlay()) return;
    this._tone({ freq: 620, endFreq: 460, type: 'sine', duration: 0.04, gain: 0.1 });
  }
}

export const audio = new SoundEngine();
export default audio;
