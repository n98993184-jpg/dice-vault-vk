// Lightweight Canvas2D Particle System for Dice Vault: Royal Run
// Gold coin fountains, emerald/gold sparks, rising Fever embers, mythic bursts, ruby bust shards

export class ParticleSystem {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.particles = [];
    this.rings = [];
    this.feverActive = false;
    this.paused = false;
    this.running = false;
    this.rafId = null;
    this.lastTime = 0;
    this.feverSpawnAccum = 0;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this._handleResize = this.resize.bind(this);
    this._tick = this._tick.bind(this);

    if (this.canvas) {
      this.resize();
      window.addEventListener('resize', this._handleResize, { passive: true });
    }
  }

  resize() {
    if (!this.canvas || !this.ctx) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  setFeverMode(active) {
    this.feverActive = Boolean(active);
    if (this.feverActive) {
      this._ensureLoop();
    }
  }

  pause() {
    this.paused = true;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.running = false;
  }

  resume() {
    this.paused = false;
    if (this.particles.length > 0 || this.rings.length > 0 || this.feverActive) {
      this._ensureLoop();
    }
  }

  getCenter(el) {
    if (el && typeof el.getBoundingClientRect === 'function') {
      const r = el.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) {
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }
    }
    return { x: this.width * 0.5, y: this.height * 0.45 };
  }

  // Celebratory spinning gold coins fountain (Cash Out & Big Wins)
  burstCoins(x, y, count = 36) {
    const cx = x ?? this.width * 0.5;
    const cy = y ?? this.height * 0.55;
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.45;
      const speed = 260 + Math.random() * 440;
      this.particles.push({
        type: 'coin',
        x: cx + (Math.random() - 0.5) * 30,
        y: cy + (Math.random() - 0.5) * 16,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        gravity: 780 + Math.random() * 180,
        drag: 0.992,
        size: 7 + Math.random() * 6,
        spin: Math.random() * Math.PI * 2,
        spinSpeed: 8 + Math.random() * 10,
        life: 0,
        maxLife: 1.05 + Math.random() * 0.65,
        color: Math.random() > 0.25 ? '#f8d36f' : '#fff2b2',
        edgeColor: '#c9922c'
      });
    }
    this.rings.push({
      x: cx,
      y: cy,
      radius: 12,
      maxRadius: Math.min(this.width, 320) * 0.55,
      color: '#f8d36f',
      life: 0,
      maxLife: 0.48,
      lineWidth: 4
    });
    this._ensureLoop();
  }

  // Faceted emerald & gold sparks (Combo Win / Upgrade)
  burstSparks(x, y, color = '#34d399', count = 24) {
    const cx = x ?? this.width * 0.5;
    const cy = y ?? this.height * 0.45;
    const palette = [color, '#f8d36f', '#fff2b2'];
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const speed = 110 + Math.random() * 290;
      this.particles.push({
        type: 'diamond',
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: 220,
        drag: 0.955,
        size: 4 + Math.random() * 5,
        rot: Math.random() * Math.PI,
        rotSpeed: (Math.random() - 0.5) * 9,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.45,
        color: palette[i % palette.length]
      });
    }
    this._ensureLoop();
  }

  // Ruby shatter sparks (Bust / Vault Locked)
  burstBust(x, y, count = 30) {
    const cx = x ?? this.width * 0.5;
    const cy = y ?? this.height * 0.45;
    const palette = ['#e63946', '#ff6b6b', '#8b1220', '#f8d36f'];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 120 + Math.random() * 340;
      this.particles.push({
        type: 'shard',
        x: cx + (Math.random() - 0.5) * 40,
        y: cy + (Math.random() - 0.5) * 20,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 80,
        gravity: 620,
        drag: 0.97,
        size: 5 + Math.random() * 7,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 14,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.5,
        color: palette[i % palette.length]
      });
    }
    this.rings.push({
      x: cx,
      y: cy,
      radius: 16,
      maxRadius: Math.min(this.width, 340) * 0.6,
      color: '#e63946',
      life: 0,
      maxLife: 0.42,
      lineWidth: 5
    });
    this._ensureLoop();
  }

  // Arcane / Mythic explosion (Chest Open Reveal)
  burstMythic(x, y, color = '#c77dff', count = 48) {
    const cx = x ?? this.width * 0.5;
    const cy = y ?? this.height * 0.44;
    const palette = [color, '#f8d36f', '#fff2b2', '#34d399'];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 90 + Math.random() * 380;
      this.particles.push({
        type: i % 3 === 0 ? 'star' : 'diamond',
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: 110,
        drag: 0.96,
        size: 5 + Math.random() * 7,
        rot: Math.random() * Math.PI,
        rotSpeed: (Math.random() - 0.5) * 8,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.65,
        color: palette[i % palette.length]
      });
    }
    this.rings.push(
      {
        x: cx,
        y: cy,
        radius: 10,
        maxRadius: Math.min(this.width, 380) * 0.72,
        color,
        life: 0,
        maxLife: 0.55,
        lineWidth: 5
      },
      {
        x: cx,
        y: cy,
        radius: 6,
        maxRadius: Math.min(this.width, 300) * 0.52,
        color: '#f8d36f',
        life: 0,
        maxLife: 0.42,
        lineWidth: 3
      }
    );
    this._ensureLoop();
  }

  _spawnFeverEmber() {
    const edgeBias = Math.random() < 0.7;
    const x = edgeBias
      ? (Math.random() < 0.5 ? Math.random() * this.width * 0.18 : this.width - Math.random() * this.width * 0.18)
      : Math.random() * this.width;
    this.particles.push({
      type: 'ember',
      x,
      y: this.height + 10,
      vx: (Math.random() - 0.5) * 32,
      vy: -(65 + Math.random() * 115),
      gravity: -12,
      drag: 0.996,
      size: 2.5 + Math.random() * 3.5,
      wobblePhase: Math.random() * Math.PI * 2,
      life: 0,
      maxLife: 2.2 + Math.random() * 1.8,
      color: Math.random() > 0.35 ? '#ffd166' : '#ff9f1c'
    });
  }

  _ensureLoop() {
    if (this.running || this.paused || !this.ctx) return;
    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this._tick);
  }

  _tick(now) {
    if (this.paused) {
      this.running = false;
      this.rafId = null;
      return;
    }

    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (this.feverActive) {
      this.feverSpawnAccum += dt * 16;
      while (this.feverSpawnAccum >= 1) {
        this.feverSpawnAccum -= 1;
        if (this.particles.length < 180) {
          this._spawnFeverEmber();
        }
      }
    }

    this._update(dt);
    this._render();

    if (this.particles.length > 0 || this.rings.length > 0 || this.feverActive) {
      this.rafId = requestAnimationFrame(this._tick);
    } else {
      this.running = false;
      this.rafId = null;
      this.ctx.clearRect(0, 0, this.width, this.height);
    }
  }

  _update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      const dragPow = Math.pow(p.drag || 0.98, dt * 60);
      p.vx *= dragPow;
      p.vy = p.vy * dragPow + (p.gravity || 0) * dt;
      if (p.type === 'ember') {
        p.x += (p.vx + Math.sin(p.life * 3.5 + p.wobblePhase) * 20) * dt;
      } else {
        p.x += p.vx * dt;
      }
      p.y += p.vy * dt;
      if (p.spinSpeed) p.spin += p.spinSpeed * dt;
      if (p.rotSpeed) p.rot += p.rotSpeed * dt;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.rings.splice(i, 1);
      }
    }
  }

  _render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // Shockwave rings
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      const t = r.life / r.maxLife;
      const easeOut = 1 - Math.pow(1 - t, 3);
      const radius = r.radius + (r.maxRadius - r.radius) * easeOut;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t) * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.lineWidth * (1 - t * 0.7);
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const t = p.life / p.maxLife;
      const alpha = p.type === 'ember'
        ? (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85) * 0.85
        : Math.max(0, 1 - Math.pow(t, 2.2));

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);

      if (p.type === 'coin') {
        const scaleX = Math.max(0.22, Math.abs(Math.cos(p.spin)));
        ctx.scale(scaleX, 1);
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = p.edgeColor;
        ctx.stroke();
        // Specular glint
        ctx.beginPath();
        ctx.arc(-p.size * 0.25, -p.size * 0.25, p.size * 0.3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.fill();
      } else if (p.type === 'diamond') {
        ctx.rotate(p.rot);
        const s = p.size * (1 - t * 0.35);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.75, 0);
        ctx.lineTo(0, s);
        ctx.lineTo(-s * 0.75, 0);
        ctx.closePath();
        ctx.fill();
      } else if (p.type === 'star') {
        ctx.rotate(p.rot);
        const s = p.size * (1 - t * 0.25);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2;
          ctx.lineTo(Math.cos(a) * s * 1.25, Math.sin(a) * s * 1.25);
          ctx.lineTo(Math.cos(a + Math.PI / 4) * s * 0.38, Math.sin(a + Math.PI / 4) * s * 0.38);
        }
        ctx.closePath();
        ctx.fill();
      } else if (p.type === 'shard') {
        ctx.rotate(p.rot);
        const s = p.size;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.65, s * 0.5);
        ctx.lineTo(-s * 0.75, s * 0.7);
        ctx.closePath();
        ctx.fill();
      } else if (p.type === 'ember') {
        const s = p.size * (1 - t * 0.4);
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(0, 0, s, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  destroy() {
    this.pause();
    window.removeEventListener('resize', this._handleResize);
  }
}
