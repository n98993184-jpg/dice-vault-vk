// 3D-Feel Faceted Gemstone Dice Renderer for Dice Vault: Royal Run
// Supports all 6 skins (emerald, royal_gold, obsidian, cyber_neon, dragonfire, cosmic),
// staggered near-miss roll tumble animation, golden lock rings, and combo scoring highlights.

export const SKIN_PALETTES = {
  emerald: {
    bodyTop: '#1cc289',
    bodyMid: '#0f7f59',
    bodyBot: '#053b28',
    rim: '#f8d36f',
    rimDark: '#8c6115',
    pip: '#fff2b2',
    pipGlow: '#f8d36f',
    pipShadow: '#042519',
    facetLight: 'rgba(255, 248, 210, 0.34)',
    facetShade: 'rgba(2, 18, 12, 0.42)'
  },
  royal_gold: {
    bodyTop: '#fff0a8',
    bodyMid: '#e3ac3c',
    bodyBot: '#946110',
    rim: '#fff9df',
    rimDark: '#6e4305',
    pip: '#1f1404',
    pipGlow: '#fff4c2',
    pipShadow: '#5b3908',
    facetLight: 'rgba(255, 255, 245, 0.52)',
    facetShade: 'rgba(72, 42, 4, 0.36)'
  },
  obsidian: {
    bodyTop: '#3e3d49',
    bodyMid: '#1f1e26',
    bodyBot: '#0b0a0e',
    rim: '#ff7b29',
    rimDark: '#7a2505',
    pip: '#ffb703',
    pipGlow: '#ff6d00',
    pipShadow: '#050507',
    facetLight: 'rgba(255, 160, 90, 0.22)',
    facetShade: 'rgba(0, 0, 0, 0.55)'
  },
  cyber_neon: {
    bodyTop: '#243a73',
    bodyMid: '#131d42',
    bodyBot: '#080c1f',
    rim: '#00f5d4',
    rimDark: '#007a78',
    pip: '#ff4ecd',
    pipGlow: '#ff70db',
    pipShadow: '#050714',
    facetLight: 'rgba(0, 245, 212, 0.28)',
    facetShade: 'rgba(4, 6, 18, 0.52)'
  },
  dragonfire: {
    bodyTop: '#ef4444',
    bodyMid: '#a51822',
    bodyBot: '#4c0710',
    rim: '#f8d36f',
    rimDark: '#7c430c',
    pip: '#ffd166',
    pipGlow: '#ff9f1c',
    pipShadow: '#2b0308',
    facetLight: 'rgba(255, 214, 150, 0.32)',
    facetShade: 'rgba(32, 2, 6, 0.48)'
  },
  cosmic: {
    bodyTop: '#6d28d9',
    bodyMid: '#371475',
    bodyBot: '#12072b',
    rim: '#c77dff',
    rimDark: '#4c1d95',
    pip: '#e0f2fe',
    pipGlow: '#a78bfa',
    pipShadow: '#090318',
    facetLight: 'rgba(224, 242, 254, 0.3)',
    facetShade: 'rgba(8, 3, 22, 0.52)'
  }
};

// Classic balanced pip coordinates in 100x100 SVG space
const PIP_LAYOUTS = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 26], [72, 26], [28, 50], [72, 50], [28, 74], [72, 74]]
};

export class DiceRenderer {
  constructor(container, { onToggleLock } = {}) {
    this.container = container;
    this.onToggleLock = onToggleLock || (() => {});
    this.skinId = 'emerald';
    this.values = [6, 5, 4, 3, 6];
    this.locked = [false, false, false, false, false];
    this.scoringIndices = new Set();
    this.scoringColor = '#34d399';
    this.canLock = false;
    this.isRolling = false;
    this.isBust = false;

    this._slots = [];
    this._svgWraps = [];
    this._timers = [];
    this._animToken = 0;

    this._mount();
  }

  _mount() {
    if (!this.container) return;
    this.container.innerHTML = '';
    this._slots = [];
    this._svgWraps = [];

    for (let i = 0; i < 5; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'die-slot';
      btn.dataset.index = String(i);
      btn.setAttribute('aria-label', `Die ${i + 1}`);

      const wrap = document.createElement('div');
      wrap.className = 'die-svg-wrap';
      btn.appendChild(wrap);

      const lockBadge = document.createElement('span');
      lockBadge.className = 'die-lock-badge';
      lockBadge.setAttribute('aria-hidden', 'true');
      lockBadge.textContent = '🔒';
      btn.appendChild(lockBadge);

      btn.addEventListener('click', () => {
        if (this.isRolling) return;
        this.onToggleLock(i);
      });

      this.container.appendChild(btn);
      this._slots.push(btn);
      this._svgWraps.push(wrap);
      this._drawDie(i, this.values[i]);
    }
  }

  setSkin(skinId) {
    const resolved = SKIN_PALETTES[skinId] ? skinId : 'emerald';
    if (this.skinId === resolved) return;
    this.skinId = resolved;
    for (let i = 0; i < 5; i++) {
      this._drawDie(i, this.values[i]);
    }
  }

  syncState({
    dice = this.values,
    locked = this.locked,
    skinId = this.skinId,
    canLock = false,
    scoringIndices = [],
    scoringColor = '#34d399',
    isBust = false
  }) {
    if (skinId && SKIN_PALETTES[skinId] && skinId !== this.skinId) {
      this.skinId = skinId;
    }
    this.canLock = Boolean(canLock);
    this.isBust = Boolean(isBust);
    this.scoringIndices = new Set(scoringIndices || []);
    this.scoringColor = scoringColor || '#34d399';

    if (Array.isArray(dice) && dice.length === 5 && !this.isRolling) {
      this.values = dice.map((v) => clampDie(v));
    }
    if (Array.isArray(locked) && locked.length === 5) {
      this.locked = locked.map(Boolean);
    }

    for (let i = 0; i < 5; i++) {
      if (!this.isRolling) {
        this._drawDie(i, this.values[i]);
      }
      this._updateSlotClasses(i);
    }
  }

  // Immediately start tumbling unlocked dice when engine enters 'rolling' phase
  startTumble(rollingMask = [true, true, true, true, true]) {
    this._clearTimers();
    this._animToken += 1;
    const token = this._animToken;
    this.isRolling = true;
    this.isBust = false;
    this.scoringIndices.clear();

    for (let i = 0; i < 5; i++) {
      const slot = this._slots[i];
      if (!slot) continue;
      slot.classList.remove('is-scoring', 'is-bust', 'just-landed');

      if (!rollingMask[i]) {
        this._updateSlotClasses(i);
        continue;
      }

      slot.classList.add('is-rolling');
      const intervalId = setInterval(() => {
        if (this._animToken !== token) return;
        const rnd = 1 + Math.floor(Math.random() * 6);
        this._drawDie(i, rnd);
      }, 48);
      this._timers.push({ type: 'interval', id: intervalId });
    }
  }

  // Staggered suspenseful settle onto engine's committed dice values
  settleDice({
    targetValues,
    rollingMask = [true, true, true, true, true],
    locked = this.locked,
    canLock = this.canLock,
    scoringIndices = [],
    scoringColor = '#34d399',
    isBust = false,
    onStopDie,
    onComplete
  }) {
    this._clearTimers();
    this._animToken += 1;
    const token = this._animToken;

    const finals = (targetValues || this.values).map(clampDie);
    this.locked = (locked || this.locked).map(Boolean);
    this.canLock = Boolean(canLock);
    this.scoringIndices = new Set(scoringIndices || []);
    this.scoringColor = scoringColor || '#34d399';
    this.isBust = Boolean(isBust);

    let stepIdx = 0;
    let maxDelay = 0;

    for (let i = 0; i < 5; i++) {
      const slot = this._slots[i];
      if (!slot) continue;

      if (!rollingMask[i]) {
        this.values[i] = finals[i];
        this._drawDie(i, finals[i]);
        slot.classList.remove('is-rolling');
        this._updateSlotClasses(i);
        continue;
      }

      const delay = stepIdx * 45;
      stepIdx += 1;
      if (delay > maxDelay) maxDelay = delay;

      if (delay === 0) {
        this.values[i] = finals[i];
        this._drawDie(i, finals[i]);
        slot.classList.remove('is-rolling');
        slot.classList.add('just-landed');
        if (typeof onStopDie === 'function') onStopDie(i, finals[i]);
      } else {
        slot.classList.add('is-rolling');
        const intervalId = setInterval(() => {
          if (this._animToken !== token) return;
          this._drawDie(i, 1 + Math.floor(Math.random() * 6));
        }, 46);
        this._timers.push({ type: 'interval', id: intervalId });

        const tid = setTimeout(() => {
          if (this._animToken !== token) return;
          clearInterval(intervalId);
          this.values[i] = finals[i];
          this._drawDie(i, finals[i]);
          slot.classList.remove('is-rolling');
          slot.classList.add('just-landed');
          if (typeof onStopDie === 'function') onStopDie(i, finals[i]);
        }, delay);
        this._timers.push({ type: 'timeout', id: tid });
      }
    }

    const doneTimer = setTimeout(() => {
      if (this._animToken !== token) return;
      this.isRolling = false;
      for (let i = 0; i < 5; i++) {
        this._slots[i]?.classList.remove('is-rolling', 'just-landed');
        this._updateSlotClasses(i);
      }
      if (typeof onComplete === 'function') onComplete(this.values.slice());
    }, maxDelay + 120);
    this._timers.push({ type: 'timeout', id: doneTimer });
  }

  // Smooth staggered 3D-feel tumble animation (stops Die 0 -> Die 4 for suspenseful near-miss thrills)
  animateRoll({
    targetValues,
    locked = [false, false, false, false, false],
    onTick,
    onStopDie,
    onComplete
  }) {
    this._clearTimers();
    this._animToken += 1;
    const token = this._animToken;
    this.isRolling = true;
    this.isBust = false;
    this.scoringIndices.clear();

    const finals = (targetValues || [1, 2, 3, 4, 5]).map(clampDie);
    this.locked = locked.map(Boolean);

    // Staggered stop times with extra suspense beat on the 5th die
    const stopDelays = [220, 320, 420, 540, 690];
    let maxDelay = 0;

    for (let i = 0; i < 5; i++) {
      const slot = this._slots[i];
      if (!slot) continue;

      slot.classList.remove('is-scoring', 'is-bust', 'just-landed');

      if (this.locked[i]) {
        // Locked die stays solid with final value
        this.values[i] = finals[i];
        this._drawDie(i, finals[i]);
        this._updateSlotClasses(i);
        continue;
      }

      slot.classList.add('is-rolling');
      const stopAt = stopDelays[i];
      if (stopAt > maxDelay) maxDelay = stopAt;

      // Rapid face cycling while tumbling
      const intervalId = setInterval(() => {
        if (this._animToken !== token) return;
        const rnd = 1 + Math.floor(Math.random() * 6);
        this._drawDie(i, rnd);
      }, 52);
      this._timers.push({ type: 'interval', id: intervalId });

      // Staggered stop for each die
      const timeoutId = setTimeout(() => {
        if (this._animToken !== token) return;
        clearInterval(intervalId);
        this.values[i] = finals[i];
        this._drawDie(i, finals[i]);
        slot.classList.remove('is-rolling');
        slot.classList.add('just-landed');
        if (typeof onStopDie === 'function') {
          onStopDie(i, finals[i]);
        } else if (typeof onTick === 'function') {
          onTick(i, finals[i]);
        }
      }, stopAt);
      this._timers.push({ type: 'timeout', id: timeoutId });
    }

    const doneTimer = setTimeout(() => {
      if (this._animToken !== token) return;
      this.isRolling = false;
      for (let i = 0; i < 5; i++) {
        this._slots[i]?.classList.remove('is-rolling', 'just-landed');
        this._updateSlotClasses(i);
      }
      if (typeof onComplete === 'function') {
        onComplete(this.values.slice());
      }
    }, Math.max(maxDelay + 90, 260));
    this._timers.push({ type: 'timeout', id: doneTimer });
  }

  cancelAnimation() {
    this._clearTimers();
    this._animToken += 1;
    this.isRolling = false;
    for (let i = 0; i < 5; i++) {
      this._slots[i]?.classList.remove('is-rolling', 'just-landed');
      this._updateSlotClasses(i);
    }
  }

  _clearTimers() {
    for (const t of this._timers) {
      if (t.type === 'interval') clearInterval(t.id);
      else clearTimeout(t.id);
    }
    this._timers = [];
  }

  _updateSlotClasses(i) {
    const slot = this._slots[i];
    if (!slot) return;
    const isLocked = Boolean(this.locked[i]);
    const isScoring = !this.isRolling && !this.isBust && this.scoringIndices.has(i);

    slot.classList.toggle('is-locked', isLocked);
    slot.classList.toggle('is-scoring', isScoring);
    slot.classList.toggle('is-bust', !this.isRolling && this.isBust);
    slot.disabled = !this.canLock && !isLocked;
    slot.setAttribute('aria-pressed', String(isLocked));
    slot.style.setProperty('--scoring-color', this.scoringColor);
  }

  _drawDie(index, faceValue) {
    const wrap = this._svgWraps[index];
    if (!wrap) return;
    const p = SKIN_PALETTES[this.skinId] || SKIN_PALETTES.emerald;
    const val = clampDie(faceValue);
    const uid = `d${index}_${this.skinId}`;
    const pips = PIP_LAYOUTS[val] || PIP_LAYOUTS[1];
    const pipRadius = val === 1 ? 11.5 : 8.2;

    const pipMarkup = pips
      .map(
        ([cx, cy]) => `
        <circle cx="${cx}" cy="${cy + 1.6}" r="${pipRadius}" fill="${p.pipShadow}" opacity="0.72" />
        <circle cx="${cx}" cy="${cy}" r="${pipRadius}" fill="${p.pip}" stroke="${p.pipGlow}" stroke-width="1.1" />
        <circle cx="${cx - pipRadius * 0.28}" cy="${cy - pipRadius * 0.28}" r="${(pipRadius * 0.34).toFixed(1)}" fill="#ffffff" opacity="0.75" />
      `
      )
      .join('');

    wrap.innerHTML = `
      <svg class="die-svg" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}_bg" x1="10%" y1="5%" x2="90%" y2="95%">
            <stop offset="0%" stop-color="${p.bodyTop}" />
            <stop offset="52%" stop-color="${p.bodyMid}" />
            <stop offset="100%" stop-color="${p.bodyBot}" />
          </linearGradient>
          <linearGradient id="${uid}_rim" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${p.rim}" />
            <stop offset="55%" stop-color="${p.rim}" stop-opacity="0.88" />
            <stop offset="100%" stop-color="${p.rimDark}" />
          </linearGradient>
          <linearGradient id="${uid}_sheen" x1="0%" y1="0%" x2="70%" y2="70%">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.42" />
            <stop offset="48%" stop-color="#ffffff" stop-opacity="0.06" />
            <stop offset="100%" stop-color="#ffffff" stop-opacity="0" />
          </linearGradient>
        </defs>

        <!-- Outer Beveled Rim -->
        <rect x="3" y="3" width="94" height="94" rx="19" fill="url(#${uid}_rim)" />

        <!-- Inner Gemstone Body -->
        <rect x="7" y="7" width="86" height="86" rx="15" fill="url(#${uid}_bg)" />

        <!-- 3D Faceted Top-Left Light Bevel & Bottom-Right Deep Shade -->
        <path d="M12 22 C12 14 14 12 22 12 L78 12 C84 12 87 15 88 20 L80 24 L24 24 L24 80 L20 88 C15 87 12 84 12 78 Z" fill="${p.facetLight}" />
        <path d="M88 22 L88 78 C88 86 86 88 78 88 L22 88 L26 80 L76 80 C79 80 80 79 80 76 L80 26 Z" fill="${p.facetShade}" />

        <!-- Subtle Art-Deco Engraved Inner Hairline -->
        <rect x="13" y="13" width="74" height="74" rx="11" fill="none" stroke="${p.rim}" stroke-opacity="0.32" stroke-width="1.2" />

        <!-- Diagonal Specular Glint -->
        <path d="M14 22 C14 16 16 14 22 14 L68 14 L14 68 Z" fill="url(#${uid}_sheen)" />

        <!-- Recessed Glowing Pips -->
        ${pipMarkup}
      </svg>
    `;
  }
}

function clampDie(v) {
  const n = Math.round(Number(v) || 1);
  return Math.max(1, Math.min(6, n));
}
