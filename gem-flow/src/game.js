// Gem Flow: Hexa Sort — Complete Canvas2D Tactile Hexa Sort Engine & Meta Controller
// Zero external dependencies. Imports Universal Multi-Platform SDK from ./sdk.js.

import * as sdk from './sdk.js';
import { audio } from './audio.js';
import { SUPPORTED_LANGS, LANG_LABELS, setLang, getLang, t } from './i18n.js';

const SAVE_KEY = 'gem_flow_hexa_v1';
const CLEAR_THRESHOLD = 10;
const INTERSTITIAL_LEVEL_CADENCE = 3;
const ISO_Y = 0.79; // Vertical foreshortening for isometric 3D gemstone stack depth

// 7 Vivid Faceted Gem Colors (with inner geometric marks for colorblind accessibility)
const GEM_COLORS = [
  { id: 0, top: '#5eead4', mid: '#10b981', side: '#047857', rim: '#a7f3d0', glyph: 'diamond' },
  { id: 1, top: '#fda4af', mid: '#f43f5e', side: '#9f1239', rim: '#ffe4e6', glyph: 'triangle' },
  { id: 2, top: '#7dd3fc', mid: '#0ea5e9', side: '#0369a1', rim: '#e0f2fe', glyph: 'circle' },
  { id: 3, top: '#fef08a', mid: '#f59e0b', side: '#b45309', rim: '#fef9c3', glyph: 'star' },
  { id: 4, top: '#e9d5ff', mid: '#a855f7', side: '#6b21a8', rim: '#f3e8ff', glyph: 'hex' },
  { id: 5, top: '#99f6e4', mid: '#14b8a6', side: '#115e59', rim: '#ccfbf1', glyph: 'bar' },
  { id: 6, top: '#fbcfe8', mid: '#ec4899', side: '#9d174d', rim: '#fce7f3', glyph: 'ring' },
];

// 5 Unlockable Luxury Board Themes
const THEMES = [
  {
    id: 'emerald',
    icon: '💎',
    cost: 0,
    swatch: 'linear-gradient(135deg, #10b981, #064e3b)',
    cellFill: 'rgba(13, 56, 43, 0.85)',
    cellStroke: 'rgba(248, 211, 111, 0.34)',
    cellHover: 'rgba(52, 211, 153, 0.42)',
    lockedFill: 'rgba(8, 26, 20, 0.55)',
    lockedStroke: 'rgba(248, 211, 111, 0.45)',
    trayFill: 'rgba(5, 25, 19, 0.72)',
    trayStroke: 'rgba(248, 211, 111, 0.25)',
    accent: '#f8d36f',
  },
  {
    id: 'sakura',
    icon: '🌸',
    cost: 300,
    swatch: 'linear-gradient(135deg, #ff8fab, #4a1942)',
    cellFill: 'rgba(52, 24, 68, 0.86)',
    cellStroke: 'rgba(255, 158, 187, 0.38)',
    cellHover: 'rgba(255, 158, 187, 0.4)',
    lockedFill: 'rgba(26, 11, 38, 0.55)',
    lockedStroke: 'rgba(255, 209, 102, 0.48)',
    trayFill: 'rgba(30, 14, 42, 0.74)',
    trayStroke: 'rgba(255, 158, 187, 0.28)',
    accent: '#ff9ebb',
  },
  {
    id: 'taj',
    icon: '🏛️',
    cost: 600,
    swatch: 'linear-gradient(135deg, #ffd166, #6b1d34)',
    cellFill: 'rgba(68, 24, 39, 0.88)',
    cellStroke: 'rgba(255, 209, 102, 0.42)',
    cellHover: 'rgba(255, 209, 102, 0.38)',
    lockedFill: 'rgba(34, 12, 20, 0.58)',
    lockedStroke: 'rgba(255, 209, 102, 0.52)',
    trayFill: 'rgba(38, 14, 24, 0.76)',
    trayStroke: 'rgba(255, 209, 102, 0.3)',
    accent: '#ffd166',
  },
  {
    id: 'sahara',
    icon: '☀️',
    cost: 1000,
    swatch: 'linear-gradient(135deg, #ff9f1c, #5c2c10)',
    cellFill: 'rgba(72, 38, 18, 0.88)',
    cellStroke: 'rgba(255, 183, 3, 0.4)',
    cellHover: 'rgba(46, 196, 182, 0.4)',
    lockedFill: 'rgba(38, 20, 10, 0.58)',
    lockedStroke: 'rgba(255, 183, 3, 0.5)',
    trayFill: 'rgba(42, 22, 10, 0.76)',
    trayStroke: 'rgba(255, 183, 3, 0.28)',
    accent: '#ffb703',
  },
  {
    id: 'neon',
    icon: '⚡',
    cost: 1500,
    swatch: 'linear-gradient(135deg, #00f5d4, #24104f)',
    cellFill: 'rgba(18, 28, 68, 0.9)',
    cellStroke: 'rgba(0, 245, 212, 0.42)',
    cellHover: 'rgba(255, 78, 205, 0.42)',
    lockedFill: 'rgba(9, 14, 38, 0.6)',
    lockedStroke: 'rgba(255, 78, 205, 0.52)',
    trayFill: 'rgba(10, 16, 44, 0.78)',
    trayStroke: 'rgba(0, 245, 212, 0.3)',
    accent: '#00f5d4',
  },
];

const DAILY_REWARDS = [
  { day: 1, coins: 100, hammers: 0, refreshes: 0, icon: '◈' },
  { day: 2, coins: 120, hammers: 1, refreshes: 0, icon: '🔨' },
  { day: 3, coins: 200, hammers: 0, refreshes: 1, icon: '🔄' },
  { day: 4, coins: 250, hammers: 1, refreshes: 0, icon: '💎' },
  { day: 5, coins: 350, hammers: 1, refreshes: 1, icon: '✨' },
  { day: 6, coins: 500, hammers: 2, refreshes: 1, icon: '🏆' },
  { day: 7, coins: 800, hammers: 3, refreshes: 3, icon: '👑' },
];

const HEX_DIRS = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

// Deterministic seeded PRNG for 100+ procedural levels
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let tVal = Math.imul(a ^ (a >>> 15), 1 | a);
    tVal = (tVal + Math.imul(tVal ^ (tVal >>> 7), 61 | tVal)) ^ tVal;
    return ((tVal ^ (tVal >>> 14)) >>> 0) / 4294967296;
  };
}

function getTodayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatNum(n) {
  return Math.floor(Number(n) || 0)
    .toLocaleString('en-US')
    .replace(/,/g, ' ');
}

function hexKey(q, r) {
  return `${q},${r}`;
}

function topRunInfo(stack) {
  if (!stack || stack.length === 0) return { color: -1, count: 0 };
  const color = stack[stack.length - 1];
  let count = 1;
  for (let i = stack.length - 2; i >= 0; i--) {
    if (stack[i] === color) count++;
    else break;
  }
  return { color, count };
}

function countColorSegments(stack) {
  if (!stack || stack.length === 0) return 0;
  let segs = 1;
  for (let i = 1; i < stack.length; i++) {
    if (stack[i] !== stack[i - 1]) segs++;
  }
  return segs;
}

export function getLevelConfig(levelNum) {
  const lv = Math.max(1, Math.floor(levelNum));
  const rng = mulberry32(lv * 2654435761 + 1337);

  // Color palette scales smoothly: Lv1=3, Lv2-3=4, Lv4-10=5, Lv11-24=6, Lv25+=7
  const colorCount =
    lv === 1 ? 3 : lv <= 3 ? 4 : lv <= 10 ? 5 : lv <= 24 ? 6 : 7;

  // Goal scales smoothly across 100+ levels while keeping each level brisk (1.5-3 min)
  const goal =
    lv === 1
      ? 25
      : lv === 2
      ? 35
      : lv <= 10
      ? 35 + (lv - 2) * 8
      : Math.min(300, 100 + (lv - 10) * 5);

  const rewardCoins = Math.min(180, 35 + lv * 5);

  // Build hexagonal board coords (radius 2 core = 19 cells, plus selective outer ring cells + 2-3 unlockable bonus cells)
  const cells = [];
  const added = new Set();

  for (let q = -2; q <= 2; q++) {
    for (let r = -2; r <= 2; r++) {
      const s = -q - r;
      if (Math.max(Math.abs(q), Math.abs(r), Math.abs(s)) <= 2) {
        // Optional subtle sculpted holes on higher levels (keeps visual variety across 100+ levels!)
        const isCenter = q === 0 && r === 0;
        const makeCenterHole = lv >= 6 && lv % 5 === 0 && isCenter;
        if (!makeCenterHole) {
          const k = hexKey(q, r);
          added.add(k);
          cells.push({ q, r, key: k, locked: false, stack: [], pulse: 0 });
        }
      }
    }
  }

  // Add outer ring bonus cells (locked until unlocked via Rewarded Video / Bonus Cell button)
  const outerCandidates = [
    [3, -1], [-3, 1], [3, -2], [-3, 2], [1, 2], [-1, -2], [2, 1], [-2, -1],
  ];
  // Unlock some extra outer cells natively on higher levels for bigger 23-25 cell boards
  const nativeOuterCount = lv >= 15 ? 4 : lv >= 7 ? 2 : 0;
  let outerPlaced = 0;
  for (const [q, r] of outerCandidates) {
    const k = hexKey(q, r);
    if (added.has(k)) continue;
    // Ensure adjacent to at least one existing cell
    const touchesCore = HEX_DIRS.some(([dq, dr]) => added.has(hexKey(q + dq, r + dr)));
    if (!touchesCore) continue;
    if (outerPlaced < nativeOuterCount) {
      added.add(k);
      cells.push({ q, r, key: k, locked: false, stack: [], pulse: 0 });
      outerPlaced++;
    }
  }

  // Add 2 locked golden Bonus Cells (Rewarded Video unlockable!)
  let bonusAdded = 0;
  for (const [q, r] of outerCandidates) {
    if (bonusAdded >= 2) break;
    const k = hexKey(q, r);
    if (added.has(k)) continue;
    const touchesCore = HEX_DIRS.some(([dq, dr]) => added.has(hexKey(q + dq, r + dr)));
    if (!touchesCore) continue;
    added.add(k);
    cells.push({ q, r, key: k, locked: true, stack: [], pulse: 0 });
    bonusAdded++;
  }

  // Seed 2 to 4 starter stacks on the board so the player sees immediate merge opportunities on Move 1!
  const activeCells = cells.filter((c) => !c.locked);
  const starterCount = lv === 1 ? 2 : Math.min(4, 2 + Math.floor(lv / 5));
  const usedIdx = new Set();
  for (let i = 0; i < starterCount && activeCells.length > 0; i++) {
    let pick = Math.floor(rng() * activeCells.length);
    let guard = 0;
    while (usedIdx.has(pick) && guard++ < 20) {
      pick = (pick + 1) % activeCells.length;
    }
    usedIdx.add(pick);
    const colorA = i % colorCount;
    const len = 3 + Math.floor(rng() * 3); // 3..5 matching starter gems
    activeCells[pick].stack = Array(len).fill(colorA);
  }

  return { level: lv, colorCount, goal, rewardCoins, cells };
}

class GemFlowGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');

    // Persistent player profile
    this.profile = {
      level: 1,
      coins: 120,
      totalScore: 0,
      bestScore: 0,
      hammers: 2,
      refreshes: 2,
      activeTheme: 'emerald',
      unlockedThemes: ['emerald'],
      dailyStreak: 0,
      lastDailyDate: null,
      favoriteClaimed: false,
      muted: false,
      lang: 'en',
      levelsCompletedSinceAd: 0,
    };

    // Platform flags from Universal SDK
    this.sdkInfo = {
      platform: 'mock',
      supportsSocialViral: true,
      supportsFavorites: true,
    };

    // Runtime board state
    this.cells = [];
    this.cellMap = new Map();
    this.colorCount = 4;
    this.levelGoal = 25;
    this.levelCleared = 0;
    this.levelRewardCoins = 40;
    this.levelScore = 0;
    this.tray = [null, null, null]; // Array of { stack: number[], enterAnim: 0..1 }
    this.selectedTrayIdx = -1;

    // Input & Drag state
    this.drag = {
      active: false,
      trayIdx: -1,
      pointerId: null,
      startX: 0,
      startY: 0,
      x: 0,
      y: 0,
      moved: false,
      isTouch: false,
      hoverCell: null,
    };

    // Interaction / Overlay state
    this.busy = false;
    this.adBusy = false;
    this.hammerMode = false;
    this.phase = 'playing'; // 'playing' | 'won' | 'failed'
    this.winDoubled = false;
    this.winShared = false;
    this.activeModal = null;
    this.leaderboard = { entries: [], loading: false };

    // Animation objects
    this.flyingTiles = [];
    this.particles = [];
    this.floatTexts = [];
    this.paused = false;
    this.lastTime = 0;
    this.time = 0;

    // Layout metrics (computed in resize)
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = 400;
    this.viewH = 600;
    this.hexR = 32;
    this.tileH = 6;
    this.boardCx = 200;
    this.boardCy = 240;
    this.trayY = 500;
    this.traySlots = [
      { x: 100, y: 500, r: 42 },
      { x: 200, y: 500, r: 42 },
      { x: 300, y: 500, r: 42 },
    ];

    this._cacheDom();
    this._buildLangMenu();
    this._bindDomEvents();
    this._bindCanvasInput();
  }

  _cacheDom() {
    const $ = (id) => document.getElementById(id);
    this.el = {
      app: $('app'),
      levelPill: $('level-pill'),
      hudCoins: $('hud-coins'),
      btnInvite: $('btn-invite'),
      btnFavorite: $('btn-favorite'),
      favDot: $('fav-dot'),
      btnDaily: $('btn-daily'),
      dailyDot: $('daily-dot'),
      btnThemes: $('btn-themes'),
      btnTop: $('btn-top'),
      btnLang: $('btn-lang'),
      langLabel: $('lang-label'),
      langMenu: $('lang-menu'),
      btnMute: $('btn-mute'),
      muteIcon: $('mute-icon'),

      goalText: $('goal-text'),
      goalFill: $('goal-fill'),
      scoreLabel: $('score-label'),
      hudScore: $('hud-score'),
      comboBanner: $('combo-banner'),
      hintPill: $('hint-pill'),

      btnHammer: $('btn-hammer'),
      labelHammer: $('label-hammer'),
      badgeHammer: $('badge-hammer'),
      btnRefresh: $('btn-refresh'),
      labelRefresh: $('label-refresh'),
      badgeRefresh: $('badge-refresh'),
      btnBonusCell: $('btn-bonus-cell'),
      labelBonusCell: $('label-bonus-cell'),
      badgeBonusCell: $('badge-bonus-cell'),

      modalBackdrop: $('modal-backdrop'),
      modalTitle: $('modal-title'),
      modalClose: $('modal-close'),
      modalBody: $('modal-body'),

      overlayWin: $('overlay-win'),
      winTitle: $('win-title'),
      winSub: $('win-sub'),
      winCoins: $('win-coins'),
      btnWinDouble: $('btn-win-double'),
      btnWinDoubleText: $('btn-win-double-text'),
      btnWinShare: $('btn-win-share'),
      btnWinShareText: $('btn-win-share-text'),
      btnWinNext: $('btn-win-next'),

      overlayFail: $('overlay-fail'),
      failTitle: $('fail-title'),
      failSub: $('fail-sub'),
      btnFailRescue: $('btn-fail-rescue'),
      btnFailRescueText: $('btn-fail-rescue-text'),
      btnFailRetry: $('btn-fail-retry'),

      toastContainer: $('toast-container'),
    };
  }

  _buildLangMenu() {
    this.el.langMenu.innerHTML = '';
    SUPPORTED_LANGS.forEach((code) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lang-opt';
      btn.dataset.lang = code;
      btn.textContent = LANG_LABELS[code] || code.toUpperCase();
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.profile.lang = setLang(code);
        this.el.langMenu.classList.add('hidden');
        audio.playClick();
        this._saveProfile();
        this._syncUI();
      });
      this.el.langMenu.appendChild(btn);
    });
  }

  _bindDomEvents() {
    window.addEventListener('resize', () => this._resize(), { passive: true });
    document.addEventListener('contextmenu', (e) => e.preventDefault());

    this.el.btnMute.addEventListener('click', () => {
      this.profile.muted = !this.profile.muted;
      audio.setMuted(this.profile.muted);
      this._saveProfile();
      this._syncUI();
    });

    this.el.btnLang.addEventListener('click', (e) => {
      e.stopPropagation();
      audio.playClick();
      this.el.langMenu.classList.toggle('hidden');
    });
    document.addEventListener('click', (e) => {
      if (!this.el.langMenu.classList.contains('hidden') && !this.el.langMenu.contains(e.target)) {
        this.el.langMenu.classList.add('hidden');
      }
    });

    this.el.btnThemes.addEventListener('click', () => {
      audio.playClick();
      this.openModal('themes');
    });
    this.el.btnDaily.addEventListener('click', () => {
      audio.playClick();
      this.openModal('daily');
    });
    this.el.btnTop.addEventListener('click', () => {
      audio.playClick();
      this.openModal('top');
    });
    this.el.btnInvite.addEventListener('click', () => this._handleInvite());
    this.el.btnFavorite.addEventListener('click', () => this._handleFavorite());

    this.el.modalClose.addEventListener('click', () => {
      audio.playClick();
      this.closeModal();
    });
    this.el.modalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.el.modalBackdrop) this.closeModal();
    });

    // Boosters
    this.el.btnHammer.addEventListener('click', () => this._onHammerClick());
    this.el.btnRefresh.addEventListener('click', () => this._onRefreshClick());
    this.el.btnBonusCell.addEventListener('click', () => this._onBonusCellClick());

    // Win Overlay
    this.el.btnWinDouble.addEventListener('click', () => this._onWinDouble());
    this.el.btnWinShare.addEventListener('click', () => this._onWinShare());
    this.el.btnWinNext.addEventListener('click', () => this._onWinNext());

    // Fail Overlay
    this.el.btnFailRescue.addEventListener('click', () => this._onFailRescue());
    this.el.btnFailRetry.addEventListener('click', () => {
      audio.playClick();
      this.el.overlayFail.classList.add('hidden');
      this.startLevel(this.profile.level);
    });
  }

  _bindCanvasInput() {
    const getPos = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.busy || this.adBusy || this.phase !== 'playing') return;
      const pos = getPos(e);

      // 1. Hammer mode: tap any occupied board cell to shatter it!
      if (this.hammerMode) {
        const hitCell = this._hitTestBoardCell(pos.x, pos.y);
        if (hitCell && !hitCell.locked && hitCell.stack.length > 0) {
          this._executeHammer(hitCell);
        } else {
          this.hammerMode = false;
          this._syncUI();
        }
        return;
      }

      // 2. Check tray stack hit -> begin drag or tap-select
      const trayIdx = this._hitTestTray(pos.x, pos.y);
      if (trayIdx >= 0 && this.tray[trayIdx]) {
        this.canvas.setPointerCapture(e.pointerId);
        this.drag = {
          active: true,
          trayIdx,
          pointerId: e.pointerId,
          startX: pos.x,
          startY: pos.y,
          x: pos.x,
          y: pos.y,
          moved: false,
          isTouch: e.pointerType === 'touch',
          hoverCell: null,
        };
        audio.playPickup();
        return;
      }

      // 3. Check board cell tap
      const cell = this._hitTestBoardCell(pos.x, pos.y);
      if (!cell) return;

      // Tapping a locked bonus cell directly offers unlock!
      if (cell.locked) {
        this._onBonusCellClick(cell);
        return;
      }

      // Tap-to-place if a tray stack is already selected
      if (this.selectedTrayIdx >= 0 && this.tray[this.selectedTrayIdx] && cell.stack.length === 0) {
        const idx = this.selectedTrayIdx;
        this.selectedTrayIdx = -1;
        this._placeStack(idx, cell);
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.drag.active || e.pointerId !== this.drag.pointerId) return;
      const pos = getPos(e);
      const dist = Math.hypot(pos.x - this.drag.startX, pos.y - this.drag.startY);
      if (dist > 8) this.drag.moved = true;
      this.drag.x = pos.x;
      this.drag.y = pos.y;

      if (this.drag.moved) {
        const liftY = this.drag.isTouch ? 52 : 18;
        this.drag.hoverCell = this._findNearestEmptyCell(pos.x, pos.y - liftY);
      }
    });

    const endDrag = (e) => {
      if (!this.drag.active || e.pointerId !== this.drag.pointerId) return;
      const { trayIdx, moved, hoverCell } = this.drag;
      this.drag.active = false;
      this.drag.hoverCell = null;
      try {
        this.canvas.releasePointerCapture(e.pointerId);
      } catch {}

      if (moved) {
        if (hoverCell && this.tray[trayIdx]) {
          this.selectedTrayIdx = -1;
          this._placeStack(trayIdx, hoverCell);
        }
      } else {
        // Short tap toggles tap-to-place selection
        this.selectedTrayIdx = this.selectedTrayIdx === trayIdx ? -1 : trayIdx;
      }
    };

    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
  }

  async init() {
    sdk.loadingProgress(20);
    const info = await sdk.initSDK({ gameId: 'gem-flow-hexa' });
    this.sdkInfo = {
      platform: info?.platform || sdk.getPlatform?.() || 'mock',
      supportsSocialViral: Boolean(info?.supportsSocialViral),
      supportsFavorites: Boolean(info?.supportsFavorites),
    };
    this.profile.lang = setLang(info?.lang || sdk.getDetectedLang?.() || 'en');

    sdk.onVisibilityChange((paused) => {
      this.paused = Boolean(paused);
      audio.setPaused(this.paused);
    });

    // Hydrate saved progress
    try {
      const saved = await sdk.loadData(SAVE_KEY);
      if (saved && typeof saved === 'object') {
        Object.assign(this.profile, saved);
        if (!Array.isArray(this.profile.unlockedThemes) || !this.profile.unlockedThemes.length) {
          this.profile.unlockedThemes = ['emerald'];
        }
        this.profile.lang = setLang(this.profile.lang);
        audio.setMuted(this.profile.muted);
      }
    } catch {}

    sdk.loadingProgress(80);
    this._applyTheme(this.profile.activeTheme);
    this._resize();
    this.startLevel(this.profile.level);
    this._syncUI();

    sdk.loadingProgress(100);
    sdk.loadingReady();
    sdk.showBanner();

    this.lastTime = performance.now();
    requestAnimationFrame((now) => this._loop(now));
  }

  _saveProfile() {
    sdk.saveData(SAVE_KEY, { ...this.profile }).catch(() => {});
  }

  _getThemeObj() {
    return THEMES.find((th) => th.id === this.profile.activeTheme) || THEMES[0];
  }

  _applyTheme(themeId) {
    this.profile.activeTheme = THEMES.some((th) => th.id === themeId) ? themeId : 'emerald';
    this.el.app.dataset.theme = this.profile.activeTheme;
  }

  _resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    this.viewW = Math.max(280, rect.width);
    this.viewH = Math.max(300, rect.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.floor(this.viewW * this.dpr);
    this.canvas.height = Math.floor(this.viewH * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Reserve bottom ~23% for the 3-stack tray, top ~77% for the hex board
    const trayHeight = Math.max(96, Math.min(138, this.viewH * 0.24));
    const boardAreaH = this.viewH - trayHeight - 16;
    const boardAreaW = this.viewW - 22;

    // Fit up to 7 hexes wide (radius 3) & ~6.2 hexes tall (with isometric stack headroom)
    const rFromW = boardAreaW / (Math.sqrt(3) * 6.4);
    const rFromH = boardAreaH / (9.4 * ISO_Y);
    this.hexR = Math.max(20, Math.min(44, Math.min(rFromW, rFromH)));
    this.tileH = Math.max(4.5, Math.min(8, this.hexR * 0.19));

    this.boardCx = this.viewW * 0.5;
    this.boardCy = boardAreaH * 0.54 + 6;

    this.trayY = this.viewH - trayHeight * 0.48 - 10;
    const slotSpan = Math.min(this.viewW * 0.82, 420);
    const slotR = Math.max(34, Math.min(54, slotSpan / 6.2));
    this.traySlots = [0, 1, 2].map((i) => ({
      x: this.viewW * 0.5 + (i - 1) * (slotSpan / 3),
      y: this.trayY,
      r: slotR,
    }));

    this._recomputeCellCoords();
  }

  _recomputeCellCoords() {
    const sq3 = Math.sqrt(3);
    for (const c of this.cells) {
      c.x = this.boardCx + this.hexR * sq3 * (c.q + c.r / 2);
      c.y = this.boardCy + this.hexR * 1.5 * c.r * ISO_Y;
    }
  }

  startLevel(levelNum) {
    const cfg = getLevelConfig(levelNum);
    this.profile.level = cfg.level;
    this.colorCount = cfg.colorCount;
    this.levelGoal = cfg.goal;
    this.levelRewardCoins = cfg.rewardCoins;
    this.levelCleared = 0;
    this.levelScore = 0;
    this.cells = cfg.cells;
    this.cellMap = new Map(this.cells.map((c) => [c.key, c]));
    this.flyingTiles = [];
    this.particles = [];
    this.floatTexts = [];
    this.selectedTrayIdx = -1;
    this.hammerMode = false;
    this.busy = false;
    this.phase = 'playing';
    this.winDoubled = false;
    this.winShared = false;

    this.el.overlayWin.classList.add('hidden');
    this.el.overlayFail.classList.add('hidden');

    this._recomputeCellCoords();
    this._dealTray();
    this._syncUI();
    sdk.gameplayStart();
  }

  // Generate 3 tactical, board-friendly stacks (1-2 colors, 3-6 tiles each)
  _dealTray() {
    const boardTopColors = [];
    for (const c of this.cells) {
      if (!c.locked && c.stack.length > 0) {
        boardTopColors.push(c.stack[c.stack.length - 1]);
      }
    }

    const pickColor = (exclude = -1) => {
      // 45% bias toward colors already on the board so cascades feel awesome and fair!
      if (boardTopColors.length > 0 && Math.random() < 0.45) {
        const cand = boardTopColors[Math.floor(Math.random() * boardTopColors.length)];
        if (cand !== exclude) return cand;
      }
      let c = Math.floor(Math.random() * this.colorCount);
      if (c === exclude) c = (c + 1) % this.colorCount;
      return c;
    };

    for (let i = 0; i < 3; i++) {
      const total = 3 + Math.floor(Math.random() * 4); // 3..6 gems
      const isMono = this.profile.level <= 2 ? Math.random() < 0.55 : Math.random() < 0.34;
      let stack;
      if (isMono) {
        const col = pickColor();
        stack = Array(total).fill(col);
      } else {
        const colA = pickColor();
        const colB = pickColor(colA);
        const split = 1 + Math.floor(Math.random() * (total - 1));
        stack = [...Array(split).fill(colA), ...Array(total - split).fill(colB)];
      }
      this.tray[i] = { stack, enterAnim: 0 };
    }
  }

  _hitTestTray(x, y) {
    for (let i = 0; i < 3; i++) {
      if (!this.tray[i]) continue;
      const s = this.traySlots[i];
      if (Math.hypot(x - s.x, y - (s.y - 10)) <= s.r * 1.15) {
        return i;
      }
    }
    return -1;
  }

  _hitTestBoardCell(x, y) {
    let best = null;
    let bestD = this.hexR * 1.08;
    for (const c of this.cells) {
      // Allow clicking slightly up the stack tower too
      const topOffset = Math.min(c.stack.length, 12) * this.tileH * 0.45;
      const d = Math.hypot(x - c.x, (y - (c.y - topOffset)) / ISO_Y);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  _findNearestEmptyCell(x, y) {
    let best = null;
    let bestD = this.hexR * 1.48;
    for (const c of this.cells) {
      if (c.locked || c.stack.length > 0) continue;
      const d = Math.hypot(x - c.x, (y - c.y) / ISO_Y);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  _getNeighbors(cell) {
    const out = [];
    for (const [dq, dr] of HEX_DIRS) {
      const n = this.cellMap.get(hexKey(cell.q + dq, cell.r + dr));
      if (n && !n.locked) out.push(n);
    }
    return out;
  }

  async _placeStack(trayIdx, cell) {
    const item = this.tray[trayIdx];
    if (!item || cell.locked || cell.stack.length > 0) return;

    this.busy = true;
    this.tray[trayIdx] = null;
    cell.stack = [...item.stack];
    cell.pulse = 1;
    audio.playPlace();

    // Small settle beat, then run full cascade loop
    await this._sleep(110);
    await this._runCascadeLoop();

    // Check Win / Deal New Tray / Out of Space
    if (this.levelCleared >= this.levelGoal) {
      this._triggerWin();
      this.busy = false;
      return;
    }

    if (this.tray.every((tItem) => !tItem)) {
      this._dealTray();
    }

    const hasEmpty = this.cells.some((c) => !c.locked && c.stack.length === 0);
    if (!hasEmpty && this.tray.some(Boolean)) {
      this._triggerFail();
    }

    this.busy = false;
    this._syncUI();
  }

  async _runCascadeLoop() {
    let combo = 0;
    let safety = 0;

    while (safety++ < 40) {
      // 1. Check for any 10+ matching top run clear first
      const clearedAny = await this._checkAndClearStacks(Math.max(1, combo));
      if (clearedAny) {
        if (this.levelCleared >= this.levelGoal) return;
        continue;
      }

      // 2. Find best adjacent merge step
      const move = this._findBestMergeMove();
      if (!move) break;

      combo++;
      if (combo >= 2) {
        this._showComboBanner(combo);
      }
      await this._animateTransfer(move.from, move.to, move.color, move.count, combo);
    }

    // Final clear sweep
    await this._checkAndClearStacks(Math.max(1, combo));
  }

  _findBestMergeMove() {
    let bestMove = null;
    let bestScore = -Infinity;

    for (const a of this.cells) {
      if (a.locked || a.stack.length === 0) continue;
      const runA = topRunInfo(a.stack);
      const segsA = countColorSegments(a.stack);

      for (const b of this._getNeighbors(a)) {
        if (b.stack.length === 0) continue;
        const runB = topRunInfo(b.stack);
        if (runA.color !== runB.color) continue;

        // Avoid double-checking pair (a, b) vs (b, a)
        if (a.key > b.key) continue;

        const segsB = countColorSegments(b.stack);

        // Decide direction: prefer pouring INTO monochromatic stack, or larger run, or deterministic tie-break
        let from = a;
        let to = b;
        if (segsA === 1 && segsB > 1) {
          from = b;
          to = a;
        } else if (segsB === 1 && segsA > 1) {
          from = a;
          to = b;
        } else if (runA.count > runB.count) {
          from = b;
          to = a;
        } else if (runB.count > runA.count) {
          from = a;
          to = b;
        } else {
          // Equal: pour from higher-segment stack to lower-segment stack, or deterministic key order
          if (segsA > segsB || (segsA === segsB && a.key < b.key)) {
            from = a;
            to = b;
          } else {
            from = b;
            to = a;
          }
        }

        const fromRun = topRunInfo(from.stack);
        const toRun = topRunInfo(to.stack);
        const combined = fromRun.count + toRun.count;

        // Prioritize moves that trigger a 10+ clear immediately, then monochromatic merges
        const moveScore =
          (combined >= CLEAR_THRESHOLD ? 1000 : 0) +
          (countColorSegments(to.stack) === 1 ? 100 : 0) +
          combined * 5;

        if (moveScore > bestScore) {
          bestScore = moveScore;
          bestMove = { from, to, color: fromRun.color, count: fromRun.count };
        }
      }
    }

    return bestMove;
  }

  _animateTransfer(fromCell, toCell, color, count, combo) {
    return new Promise((resolve) => {
      const staggerMs = 46;
      const flightMs = 195;
      let landed = 0;

      for (let i = 0; i < count; i++) {
        setTimeout(() => {
          if (fromCell.stack.length === 0) {
            landed++;
            if (landed >= count) resolve();
            return;
          }
          const popped = fromCell.stack.pop();
          const startZ = fromCell.stack.length;
          const endZ = toCell.stack.length + (count - 1 - i); // visual target height

          audio.playTileFlip(i, combo);

          this.flyingTiles.push({
            color: popped,
            x0: fromCell.x,
            y0: fromCell.y - startZ * this.tileH,
            x1: toCell.x,
            y1: toCell.y - Math.min(toCell.stack.length, 16) * this.tileH,
            elapsed: 0,
            duration: flightMs,
            onLand: () => {
              toCell.stack.push(popped);
              toCell.pulse = 0.65;
              landed++;
              if (landed >= count) resolve();
            },
          });
        }, i * staggerMs);
      }
    });
  }

  async _checkAndClearStacks(combo) {
    let anyCleared = false;

    for (const c of this.cells) {
      if (c.locked || c.stack.length < CLEAR_THRESHOLD) continue;
      const run = topRunInfo(c.stack);
      if (run.count < CLEAR_THRESHOLD) continue;

      anyCleared = true;
      const clearCount = run.count;
      const gemPalette = GEM_COLORS[run.color] || GEM_COLORS[0];

      audio.playStackClear(combo);
      this._spawnFloatText(c.x, c.y - Math.min(c.stack.length, 12) * this.tileH - 16, `+${clearCount} 💎`, gemPalette.top);

      // Rapid-fire pop from top of stack down!
      for (let i = 0; i < clearCount; i++) {
        c.stack.pop();
        const topY = c.y - Math.min(c.stack.length, 14) * this.tileH;
        this._spawnBurst(c.x, topY, gemPalette.top, gemPalette.mid, 5);
        this.levelCleared += 1;
        this.levelScore += 15 * combo;
        this.profile.totalScore += 15 * combo;
        if (this.profile.totalScore > this.profile.bestScore) {
          this.profile.bestScore = this.profile.totalScore;
        }
        this._syncHudQuick();
        await this._sleep(26);
      }

      // Bonus coin reward per cleared stack
      const bonusCoins = Math.round(clearCount * 0.5 * combo);
      this.profile.coins += bonusCoins;
      this._spawnBurst(c.x, c.y - 10, '#fff2b2', gemPalette.top, 18);
      this._saveProfile();
      this._syncUI();
      await this._sleep(100);
    }

    return anyCleared;
  }

  // ========================================================================
  // Boosters (Hammer, Refresh Tray, Bonus +1 Cell) & Rescue
  // ========================================================================

  _onHammerClick() {
    if (this.busy || this.adBusy || this.phase !== 'playing') return;
    audio.playClick();

    if (this.hammerMode) {
      this.hammerMode = false;
      this._syncUI();
      return;
    }

    const hasOccupied = this.cells.some((c) => !c.locked && c.stack.length > 0);
    if (!hasOccupied) {
      this.showToast(t('toast_no_stacks'), true);
      return;
    }

    if (this.profile.hammers > 0) {
      this.hammerMode = true;
      this.selectedTrayIdx = -1;
      this.showToast(t('toast_hammer_ready'));
      this._syncUI();
      return;
    }

    // Watch Rewarded Video to earn +1 Hammer
    this._runRewarded(() => {
      this.profile.hammers += 1;
      this.hammerMode = true;
      audio.playBooster();
      this._saveProfile();
      this.showToast(t('toast_hammer_ready'));
      this._syncUI();
    });
  }

  _executeHammer(cell) {
    if (this.profile.hammers <= 0) {
      this.hammerMode = false;
      this._syncUI();
      return;
    }
    this.profile.hammers -= 1;
    this.hammerMode = false;
    const topColor = cell.stack[cell.stack.length - 1] ?? 0;
    const pal = GEM_COLORS[topColor] || GEM_COLORS[0];
    const count = cell.stack.length;
    cell.stack = [];
    audio.playHammer();
    this._spawnBurst(cell.x, cell.y - 12, pal.top, '#fff2b2', 28);
    this._spawnFloatText(cell.x, cell.y - 24, `🔨 -${count}`, '#fda4af');
    this._saveProfile();
    this._syncUI();
  }

  _onRefreshClick() {
    if (this.busy || this.adBusy || this.phase !== 'playing') return;
    audio.playClick();

    const doRefresh = () => {
      this.selectedTrayIdx = -1;
      this._dealTray();
      audio.playBooster();
      this.showToast(t('toast_refreshed'));
      this._saveProfile();
      this._syncUI();
    };

    if (this.profile.refreshes > 0) {
      this.profile.refreshes -= 1;
      doRefresh();
      return;
    }

    this._runRewarded(() => {
      doRefresh();
    });
  }

  _onBonusCellClick(specificCell = null) {
    if (this.busy || this.adBusy || this.phase !== 'playing') return;
    audio.playClick();

    const targetCell =
      specificCell && specificCell.locked
        ? specificCell
        : this.cells.find((c) => c.locked);

    if (!targetCell) {
      this.showToast(t('toast_all_cells_unlocked'));
      return;
    }

    this._runRewarded(() => {
      targetCell.locked = false;
      targetCell.pulse = 1;
      audio.playBooster();
      this._spawnBurst(targetCell.x, targetCell.y, '#fff2b2', '#34d399', 26);
      this.showToast(t('toast_cell_unlocked'));
      this._syncUI();
    });
  }

  // ========================================================================
  // Level Win / Fail Rescue / Social Viral / Modals
  // ========================================================================

  _triggerWin() {
    this.phase = 'won';
    this.profile.coins += this.levelRewardCoins;
    this.profile.levelsCompletedSinceAd += 1;
    sdk.gameplayStop();
    sdk.happyTime();
    sdk.submitScore(this.profile.bestScore).catch(() => {});
    audio.playLevelWin();
    this._saveProfile();

    this._spawnBurst(this.viewW * 0.5, this.viewH * 0.38, '#fff2b2', '#34d399', 48);
    this._syncUI();
    this.el.overlayWin.classList.remove('hidden');
  }

  _onWinDouble() {
    if (this.adBusy || this.winDoubled) return;
    this._runRewarded(() => {
      this.winDoubled = true;
      this.profile.coins += this.levelRewardCoins;
      audio.playStackClear(3);
      this._spawnBurst(this.viewW * 0.5, this.viewH * 0.4, '#ffd166', '#fff2b2', 36);
      this._saveProfile();
      this._syncUI();
    });
  }

  async _onWinShare() {
    if (this.adBusy || this.winShared) return;
    audio.playClick();
    try {
      const ok = await sdk.shareScore(
        `${t('game_title')} — ${t('level_badge', { n: this.profile.level })} (${formatNum(this.profile.bestScore)})!`
      );
      if (ok !== false) {
        this.winShared = true;
        this.profile.coins += 50;
        audio.playBooster();
        this.showToast(t('toast_shared'));
        this._saveProfile();
        this._syncUI();
      }
    } catch {}
  }

  _onWinNext() {
    if (this.adBusy) return;
    audio.playClick();
    this.el.overlayWin.classList.add('hidden');
    const nextLv = this.profile.level + 1;

    if (this.profile.levelsCompletedSinceAd >= INTERSTITIAL_LEVEL_CADENCE) {
      this.profile.levelsCompletedSinceAd = 0;
      this._saveProfile();
      this.adBusy = true;
      sdk.showInterstitial({
        onClose: () => {
          this.adBusy = false;
          this.startLevel(nextLv);
        },
        onError: () => {
          this.adBusy = false;
          this.startLevel(nextLv);
        },
      });
    } else {
      this.startLevel(nextLv);
    }
  }

  _triggerFail() {
    this.phase = 'failed';
    sdk.gameplayStop();
    audio.playFail();
    this._syncUI();
    this.el.overlayFail.classList.remove('hidden');
  }

  _onFailRescue() {
    if (this.adBusy) return;
    this._runRewarded(() => {
      // Clear 3 smallest/shortest occupied stacks to immediately rescue the player!
      const occupied = this.cells
        .filter((c) => !c.locked && c.stack.length > 0)
        .sort((a, b) => a.stack.length - b.stack.length)
        .slice(0, 3);

      for (const c of occupied) {
        c.stack = [];
        this._spawnBurst(c.x, c.y, '#34d399', '#fff2b2', 20);
      }

      this.phase = 'playing';
      this.el.overlayFail.classList.add('hidden');
      audio.playBooster();
      sdk.gameplayStart();
      this.showToast(t('toast_rescued'));
      this._syncUI();
    });
  }

  async _handleInvite() {
    audio.playClick();
    try {
      const ok = await sdk.inviteFriends(t('game_title'));
      if (ok !== false) {
        this.profile.hammers += 1;
        audio.playBooster();
        this.showToast(t('toast_invited'));
        this._saveProfile();
        this._syncUI();
      }
    } catch {}
  }

  async _handleFavorite() {
    if (this.profile.favoriteClaimed) return;
    audio.playClick();
    try {
      const ok = await sdk.addToFavorites();
      if (ok !== false) {
        this.profile.favoriteClaimed = true;
        this.profile.coins += 150;
        audio.playBooster();
        this.showToast(t('toast_favorited'));
        this._saveProfile();
        this._syncUI();
      }
    } catch {}
  }

  _runRewarded(onRewarded) {
    if (this.adBusy) return;
    this.adBusy = true;
    this._syncUI();
    let rewarded = false;
    sdk.showRewarded({
      onRewarded: () => {
        rewarded = true;
        onRewarded();
      },
      onClose: () => {
        this.adBusy = false;
        this._syncUI();
      },
      onError: () => {
        this.adBusy = false;
        if (!rewarded) this.showToast(t('toast_ad_unavailable'), true);
        this._syncUI();
      },
    });
  }

  // ========================================================================
  // Modals (Themes, Daily Streak, Leaderboard)
  // ========================================================================

  openModal(kind) {
    this.activeModal = kind;
    this.el.modalBackdrop.classList.remove('hidden');
    if (this.phase === 'playing') sdk.gameplayStop();
    if (kind === 'top') {
      this._fetchLeaderboard();
    }
    this._renderModal();
  }

  closeModal() {
    this.activeModal = null;
    this.el.modalBackdrop.classList.add('hidden');
    if (this.phase === 'playing') sdk.gameplayStart();
  }

  async _fetchLeaderboard() {
    this.leaderboard.loading = true;
    this._renderModal();
    try {
      const res = await sdk.getLeaderboard(this.profile.bestScore);
      this.leaderboard = {
        entries: res?.entries || [],
        loading: false,
      };
    } catch {
      this.leaderboard.loading = false;
    }
    if (this.activeModal === 'top') this._renderModal();
  }

  _renderModal() {
    const body = this.el.modalBody;
    body.innerHTML = '';

    if (this.activeModal === 'themes') {
      this.el.modalTitle.textContent = t('modal_themes');
      THEMES.forEach((th) => {
        const unlocked = this.profile.unlockedThemes.includes(th.id);
        const active = this.profile.activeTheme === th.id;
        const card = document.createElement('div');
        card.className = `theme-card ${active ? 'active' : ''}`;
        card.innerHTML = `
          <div style="display:flex;align-items:center;gap:10px;">
            <div class="theme-swatch" style="background:${th.swatch};">${th.icon}</div>
            <div class="theme-name">${t(`theme_${th.id}`)}</div>
          </div>
        `;
        const btn = document.createElement('button');
        btn.type = 'button';
        if (active) {
          btn.className = 'btn-pill active-btn';
          btn.textContent = t('btn_active');
          btn.disabled = true;
        } else if (unlocked) {
          btn.className = 'btn-pill secondary';
          btn.textContent = t('btn_select');
          btn.addEventListener('click', () => {
            audio.playClick();
            this._applyTheme(th.id);
            this._saveProfile();
            this._renderModal();
          });
        } else {
          btn.className = 'btn-pill';
          btn.textContent = t('btn_unlock', { cost: `◈ ${th.cost}` });
          btn.disabled = this.profile.coins < th.cost;
          btn.addEventListener('click', () => {
            if (this.profile.coins < th.cost) {
              this.showToast(t('toast_not_enough_coins'), true);
              return;
            }
            this.profile.coins -= th.cost;
            this.profile.unlockedThemes.push(th.id);
            this._applyTheme(th.id);
            audio.playBooster();
            this.showToast(t('toast_theme_unlocked'));
            this._saveProfile();
            this._syncUI();
            this._renderModal();
          });
        }
        card.appendChild(btn);
        body.appendChild(card);
      });
    } else if (this.activeModal === 'daily') {
      this.el.modalTitle.textContent = t('modal_daily');
      const canClaim = this.profile.lastDailyDate !== getTodayKey();
      const len = DAILY_REWARDS.length;
      const claimedCount = canClaim
        ? this.profile.dailyStreak % len
        : this.profile.dailyStreak > 0
        ? ((this.profile.dailyStreak - 1) % len) + 1
        : 0;
      const curIdx = this.profile.dailyStreak % len;

      const grid = document.createElement('div');
      grid.className = 'daily-grid';
      DAILY_REWARDS.forEach((d, idx) => {
        const claimed = idx < claimedCount;
        const isCurrent = idx === curIdx && canClaim;
        const card = document.createElement('div');
        card.className = `daily-card ${d.day === 7 ? 'day-7' : ''} ${claimed ? 'claimed' : ''} ${isCurrent ? 'current' : ''}`;
        const extras = [];
        if (d.hammers) extras.push(`+${d.hammers}🔨`);
        if (d.refreshes) extras.push(`+${d.refreshes}🔄`);
        card.innerHTML = `
          <span style="font-size:11px;color:var(--text-muted);font-weight:700;">${t('daily_day', { d: d.day })}</span>
          <span style="font-size:22px;">${d.icon}</span>
          <span style="font-size:12px;font-weight:800;color:var(--accent-bright);">◈ ${d.coins}</span>
          ${extras.length ? `<span style="font-size:11px;color:var(--accent-secondary);font-weight:700;">${extras.join(' ')}</span>` : ''}
        `;
        grid.appendChild(card);
      });
      body.appendChild(grid);

      const claimBtn = document.createElement('button');
      claimBtn.type = 'button';
      claimBtn.className = 'cta-btn cta-primary';
      claimBtn.disabled = !canClaim;
      claimBtn.textContent = canClaim ? t('btn_claim') : t('daily_tomorrow');
      claimBtn.addEventListener('click', () => {
        if (this.profile.lastDailyDate === getTodayKey()) return;
        const reward = DAILY_REWARDS[this.profile.dailyStreak % len];
        this.profile.coins += reward.coins;
        this.profile.hammers += reward.hammers;
        this.profile.refreshes += reward.refreshes;
        this.profile.dailyStreak += 1;
        this.profile.lastDailyDate = getTodayKey();
        audio.playLevelWin();
        this.showToast(t('toast_daily_claimed'));
        this._saveProfile();
        this._syncUI();
        this._renderModal();
      });
      body.appendChild(claimBtn);
    } else if (this.activeModal === 'top') {
      this.el.modalTitle.textContent = t('modal_top');
      const bestLine = document.createElement('div');
      bestLine.style.fontSize = '13px';
      bestLine.style.color = 'var(--text-muted)';
      bestLine.textContent = t('top_best', { score: formatNum(this.profile.bestScore) });
      body.appendChild(bestLine);

      if (this.leaderboard.loading && this.leaderboard.entries.length === 0) {
        const ld = document.createElement('div');
        ld.textContent = '...';
        body.appendChild(ld);
      } else {
        this.leaderboard.entries.forEach((e) => {
          const row = document.createElement('div');
          row.className = `lb-row ${e.isPlayer ? 'is-me' : ''}`;
          const medal = e.rank === 1 ? '🥇' : e.rank === 2 ? '🥈' : e.rank === 3 ? '🥉' : `#${e.rank}`;
          const name = e.isPlayer ? t('top_you') : e.name;
          row.innerHTML = `
            <span style="font-weight:800;color:var(--accent-primary);width:28px;">${medal}</span>
            <span style="flex:1;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(name)}</span>
            <span style="font-family:var(--font-num);font-weight:800;color:var(--accent-bright);">${formatNum(e.score)}</span>
          `;
          body.appendChild(row);
        });
      }
    }
  }

  // ========================================================================
  // DOM HUD Sync
  // ========================================================================

  _syncHudQuick() {
    const pct = Math.min(100, Math.round((this.levelCleared / Math.max(1, this.levelGoal)) * 100));
    this.el.goalText.textContent = `${Math.min(this.levelCleared, this.levelGoal)} / ${this.levelGoal}`;
    this.el.goalFill.style.width = `${pct}%`;
    this.el.hudScore.textContent = formatNum(this.profile.totalScore);
  }

  _syncUI() {
    const lang = getLang();
    document.title = t('game_title');
    document.documentElement.lang = lang;

    this.el.levelPill.textContent = t('level_badge', { n: this.profile.level });
    this.el.hudCoins.textContent = formatNum(this.profile.coins);
    this.el.scoreLabel.textContent = t('score_label');
    this.el.langLabel.textContent = LANG_LABELS[lang] || lang.toUpperCase();
    this.el.muteIcon.textContent = this.profile.muted ? '🔇' : '🔊';
    this._syncHudQuick();

    // Daily badge
    const canClaimDaily = this.profile.lastDailyDate !== getTodayKey();
    this.el.dailyDot.classList.toggle('hidden', !canClaimDaily);

    // Viral HUD icons
    this.el.btnInvite.classList.toggle('hidden', !this.sdkInfo.supportsSocialViral);
    this.el.btnFavorite.classList.toggle(
      'hidden',
      !this.sdkInfo.supportsFavorites || this.profile.favoriteClaimed
    );

    // Lang menu highlight
    this.el.langMenu.querySelectorAll('.lang-opt').forEach((b) => {
      b.classList.toggle('active', b.dataset.lang === lang);
    });

    // Hint pill
    if (this.hammerMode) {
      this.el.hintPill.textContent = t('hint_hammer');
      this.el.hintPill.classList.add('hammer-mode');
    } else {
      this.el.hintPill.textContent = t('hint_controls');
      this.el.hintPill.classList.remove('hammer-mode');
    }

    // Boosters
    this.el.btnHammer.classList.toggle('active-mode', this.hammerMode);
    this.el.btnHammer.disabled = this.adBusy;
    this.el.labelHammer.textContent = this.hammerMode ? t('btn_cancel') : t('btn_hammer');
    this.el.badgeHammer.textContent = this.profile.hammers > 0 ? String(this.profile.hammers) : '🎬';
    this.el.badgeHammer.classList.toggle('ad-badge', this.profile.hammers <= 0);

    this.el.btnRefresh.disabled = this.adBusy;
    this.el.labelRefresh.textContent = t('btn_refresh');
    this.el.badgeRefresh.textContent = this.profile.refreshes > 0 ? String(this.profile.refreshes) : '🎬';
    this.el.badgeRefresh.classList.toggle('ad-badge', this.profile.refreshes <= 0);

    const lockedCount = this.cells.filter((c) => c.locked).length;
    this.el.btnBonusCell.disabled = this.adBusy || lockedCount === 0;
    this.el.labelBonusCell.textContent = t('btn_bonus_cell');
    this.el.badgeBonusCell.textContent = lockedCount > 0 ? '🎬' : '✓';
    this.el.badgeBonusCell.classList.toggle('ad-badge', lockedCount > 0);

    // Win Overlay
    const totalWinCoins = this.winDoubled ? this.levelRewardCoins * 2 : this.levelRewardCoins;
    this.el.winTitle.textContent = t('win_title');
    this.el.winSub.textContent = this.winDoubled
      ? t('win_doubled', { coins: totalWinCoins })
      : t('win_sub');
    this.el.winCoins.textContent = `+${totalWinCoins}`;
    this.el.btnWinDouble.classList.toggle('hidden', this.winDoubled);
    this.el.btnWinDouble.disabled = this.adBusy;
    this.el.btnWinDoubleText.textContent = t('btn_double_coins');
    this.el.btnWinShare.classList.toggle('hidden', !this.sdkInfo.supportsSocialViral || this.winShared);
    this.el.btnWinShareText.textContent = t('btn_share');
    this.el.btnWinNext.textContent = t('btn_next_level');
    this.el.btnWinNext.disabled = this.adBusy;

    // Fail Overlay
    this.el.failTitle.textContent = t('fail_title');
    this.el.failSub.textContent = t('fail_sub');
    this.el.btnFailRescueText.textContent = t('btn_rescue_clear');
    this.el.btnFailRescue.disabled = this.adBusy;
    this.el.btnFailRetry.textContent = t('btn_retry');
    this.el.btnFailRetry.disabled = this.adBusy;
  }

  _showComboBanner(combo) {
    const el = this.el.comboBanner;
    el.textContent = combo >= 3 ? t('cascade_text', { n: combo }) : t('combo_text', { n: combo });
    el.classList.remove('hidden');
    clearTimeout(this._comboTimer);
    this._comboTimer = setTimeout(() => el.classList.add('hidden'), 1100);
  }

  showToast(msg, isError = false) {
    const el = document.createElement('div');
    el.className = `toast ${isError ? 'error' : ''}`;
    el.textContent = msg;
    this.el.toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 2100);
  }

  // ========================================================================
  // Particles & Floating Text
  // ========================================================================

  _spawnBurst(x, y, colorA, colorB, count = 18) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 210;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 50,
        size: 3.5 + Math.random() * 4.5,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 10,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.4,
        color: i % 2 === 0 ? colorA : colorB,
      });
    }
  }

  _spawnFloatText(x, y, text, color = '#fff2b2') {
    this.floatTexts.push({ x, y, text, color, life: 0, maxLife: 0.95 });
  }

  _sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  // ========================================================================
  // 60 FPS Canvas2D Render Loop
  // ========================================================================

  _loop(now) {
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (!this.paused) {
      this.time += dt;
      this._update(dt);
      this._draw();
    }

    requestAnimationFrame((n) => this._loop(n));
  }

  _update(dt) {
    // Decay cell landing pulses
    for (const c of this.cells) {
      if (c.pulse > 0) c.pulse = Math.max(0, c.pulse - dt * 3.8);
    }

    // Tray glide-in animation
    for (const item of this.tray) {
      if (item && item.enterAnim < 1) {
        item.enterAnim = Math.min(1, item.enterAnim + dt * 4.5);
      }
    }

    // Flying flipping tiles
    for (let i = this.flyingTiles.length - 1; i >= 0; i--) {
      const ft = this.flyingTiles[i];
      ft.elapsed += dt * 1000;
      if (ft.elapsed >= ft.duration) {
        this.flyingTiles.splice(i, 1);
        ft.onLand?.();
      }
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 420 * dt;
      p.vx *= 0.96;
      p.rot += p.vrot * dt;
    }

    // Floating score popups
    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const ft = this.floatTexts[i];
      ft.life += dt;
      ft.y -= 42 * dt;
      if (ft.life >= ft.maxLife) this.floatTexts.splice(i, 1);
    }
  }

  _draw() {
    const ctx = this.ctx;
    const theme = this._getThemeObj();
    ctx.clearRect(0, 0, this.viewW, this.viewH);

    // Sort cells back-to-front by Y so isometric 3D gem stacks overlap naturally!
    const sorted = [...this.cells].sort((a, b) => a.y - b.y);

    // 1. Draw all board hex bases first
    for (const c of sorted) {
      this._drawHexBase(ctx, c, theme);
    }

    // 2. Draw ghost drop preview if dragging over a valid cell
    if (this.drag.active && this.drag.moved && this.drag.hoverCell && this.tray[this.drag.trayIdx]) {
      const hc = this.drag.hoverCell;
      ctx.save();
      ctx.globalAlpha = 0.48;
      this._drawStack(ctx, hc.x, hc.y, this.tray[this.drag.trayIdx].stack, this.hexR * 0.88, 1);
      ctx.restore();
    }

    // 3. Draw stacks back-to-front
    for (const c of sorted) {
      if (c.locked || c.stack.length === 0) continue;
      const scale = 1 + Math.sin(c.pulse * Math.PI) * 0.08;
      this._drawStack(ctx, c.x, c.y, c.stack, this.hexR * 0.88, scale);

      // Show crisp count badge on tall runs (>= 4 matching top tiles) for instant strategic clarity!
      const run = topRunInfo(c.stack);
      if (run.count >= 4) {
        const topY = c.y - (Math.min(c.stack.length, 16) - 1) * this.tileH;
        ctx.save();
        ctx.font = `800 ${Math.round(this.hexR * 0.36)}px var(--font-num), system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillText(String(run.count), c.x + 1, topY + 1);
        ctx.fillStyle = run.count >= 8 ? '#fef08a' : '#ffffff';
        ctx.fillText(String(run.count), c.x, topY);
        ctx.restore();
      }

      // Hammer target ring
      if (this.hammerMode) {
        const pulse = 0.55 + 0.45 * Math.sin(this.time * 7);
        ctx.save();
        ctx.strokeStyle = `rgba(244, 63, 94, ${pulse.toFixed(2)})`;
        ctx.lineWidth = 3;
        this._traceHex(ctx, c.x, c.y, this.hexR * 0.94);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 4. Draw flying cascade-flipping tiles
    for (const ft of this.flyingTiles) {
      const tNorm = Math.min(1, ft.elapsed / ft.duration);
      const ease = tNorm < 0.5 ? 2 * tNorm * tNorm : 1 - Math.pow(-2 * tNorm + 2, 2) / 2;
      const x = ft.x0 + (ft.x1 - ft.x0) * ease;
      const arcH = Math.max(46, Math.hypot(ft.x1 - ft.x0, ft.y1 - ft.y0) * 0.42);
      const y = ft.y0 + (ft.y1 - ft.y0) * ease - Math.sin(tNorm * Math.PI) * arcH;
      const flipScaleY = Math.max(0.22, Math.abs(Math.cos(tNorm * Math.PI)));

      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1.06, flipScaleY);
      this._drawGemTile(ctx, 0, 0, this.hexR * 0.88, ft.color, true);
      ctx.restore();
    }

    // 5. Draw 3-Stack Tray Bar at bottom
    this._drawTray(ctx, theme);

    // 6. Draw Dragged Stack on top of everything
    if (this.drag.active && this.drag.moved && this.tray[this.drag.trayIdx]) {
      const liftY = this.drag.isTouch ? 52 : 18;
      this._drawStack(
        ctx,
        this.drag.x,
        this.drag.y - liftY,
        this.tray[this.drag.trayIdx].stack,
        this.hexR * 0.94,
        1.05
      );
    }

    // 7. Draw Particles
    for (const p of this.particles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(0, -p.size);
      ctx.lineTo(p.size * 0.72, 0);
      ctx.lineTo(0, p.size);
      ctx.lineTo(-p.size * 0.72, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 8. Draw Floating Text Popups
    for (const ft of this.floatTexts) {
      const alpha = Math.max(0, 1 - Math.pow(ft.life / ft.maxLife, 1.8));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '800 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 2);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  _traceHex(ctx, cx, cy, r) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 180) * (60 * i - 30);
      const px = cx + r * Math.cos(angle);
      const py = cy + r * Math.sin(angle) * ISO_Y;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  _drawHexBase(ctx, cell, theme) {
    const isHover = this.drag.hoverCell === cell;
    const r = this.hexR * 0.95;

    ctx.save();
    // Recessed 3D shadow rim
    this._traceHex(ctx, cell.x, cell.y + 4, r);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fill();

    // Main hex well
    this._traceHex(ctx, cell.x, cell.y, r);
    if (cell.locked) {
      ctx.fillStyle = theme.lockedFill;
      ctx.fill();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = theme.lockedStroke;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw crisp golden lock + film icon on bonus cell
      ctx.font = `700 ${Math.round(this.hexR * 0.45)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = theme.accent;
      ctx.fillText('🔒', cell.x, cell.y - 1);
    } else {
      ctx.fillStyle = isHover ? theme.cellHover : theme.cellFill;
      ctx.fill();
      ctx.strokeStyle = isHover ? theme.accent : theme.cellStroke;
      ctx.lineWidth = isHover ? 2.4 : 1.25;
      ctx.stroke();

      // Subtle inner highlight ring when tap-to-place stack is selected
      if (this.selectedTrayIdx >= 0 && cell.stack.length === 0 && !isHover) {
        ctx.strokeStyle = theme.accent;
        ctx.globalAlpha = 0.25 + 0.2 * Math.sin(this.time * 5);
        ctx.lineWidth = 1.5;
        this._traceHex(ctx, cell.x, cell.y, r * 0.82);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawStack(ctx, cx, cy, stack, radius, scale = 1) {
    const maxVis = Math.min(stack.length, 16);
    const startIdx = stack.length - maxVis;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    for (let i = 0; i < maxVis; i++) {
      const colorId = stack[startIdx + i];
      const yOff = -i * this.tileH;
      const isTop = i === maxVis - 1;
      this._drawGemTile(ctx, 0, yOff, radius, colorId, isTop);
    }
    ctx.restore();
  }

  _drawGemTile(ctx, cx, cy, r, colorId, isTop) {
    const pal = GEM_COLORS[colorId] || GEM_COLORS[0];
    const depth = this.tileH + 1.5;

    // 3D Extruded Bottom Rim
    this._traceHex(ctx, cx, cy + depth, r);
    ctx.fillStyle = pal.side;
    ctx.fill();

    // Faceted Top Hex Face
    this._traceHex(ctx, cx, cy, r);
    const grad = ctx.createLinearGradient(cx - r, cy - r * ISO_Y, cx + r, cy + r * ISO_Y);
    grad.addColorStop(0, pal.top);
    grad.addColorStop(0.55, pal.mid);
    grad.addColorStop(1, pal.side);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = pal.rim;
    ctx.lineWidth = isTop ? 1.35 : 0.7;
    ctx.stroke();

    // Inner specular gemstone bevel on top tile
    if (isTop) {
      this._traceHex(ctx, cx, cy - 0.5, r * 0.66);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fill();

      // Subtle colorblind-safe center facet mark
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.lineWidth = 1.2;
      const gr = r * 0.24;
      ctx.beginPath();
      if (pal.glyph === 'diamond') {
        ctx.moveTo(cx, cy - gr);
        ctx.lineTo(cx + gr, cy);
        ctx.lineTo(cx, cy + gr);
        ctx.lineTo(cx - gr, cy);
        ctx.closePath();
      } else if (pal.glyph === 'circle' || pal.glyph === 'ring') {
        ctx.arc(cx, cy, gr * 0.85, 0, Math.PI * 2);
      } else if (pal.glyph === 'triangle') {
        ctx.moveTo(cx, cy - gr);
        ctx.lineTo(cx + gr, cy + gr * 0.8);
        ctx.lineTo(cx - gr, cy + gr * 0.8);
        ctx.closePath();
      } else if (pal.glyph === 'bar') {
        ctx.moveTo(cx - gr, cy);
        ctx.lineTo(cx + gr, cy);
      } else {
        this._traceHex(ctx, cx, cy, gr * 1.1);
      }
      ctx.stroke();
    }
  }

  _drawTray(ctx, theme) {
    const trayW = Math.min(this.viewW - 16, 460);
    const trayH = Math.max(76, this.hexR * 2.35);
    const x = (this.viewW - trayW) / 2;
    const y = this.trayY - trayH * 0.56;

    // Tray container panel
    ctx.save();
    roundRect(ctx, x, y, trayW, trayH, 16);
    ctx.fillStyle = theme.trayFill;
    ctx.fill();
    ctx.strokeStyle = theme.trayStroke;
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // 3 Slots
    for (let i = 0; i < 3; i++) {
      const slot = this.traySlots[i];
      const item = this.tray[i];
      const isDragged = this.drag.active && this.drag.moved && this.drag.trayIdx === i;
      const isSelected = this.selectedTrayIdx === i;

      // Slot pad
      this._traceHex(ctx, slot.x, slot.y + 4, this.hexR * 0.86);
      ctx.fillStyle = isSelected ? 'rgba(248, 211, 111, 0.16)' : 'rgba(0, 0, 0, 0.28)';
      ctx.fill();
      if (isSelected) {
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }

      if (item && !isDragged) {
        const ease = 1 - Math.pow(1 - item.enterAnim, 3);
        const bob = isSelected ? -6 + Math.sin(this.time * 7) * 2.5 : 0;
        const slideOffset = (1 - ease) * 36;
        ctx.save();
        ctx.globalAlpha = ease;
        this._drawStack(
          ctx,
          slot.x,
          slot.y + 2 + bob + slideOffset,
          item.stack,
          this.hexR * 0.78,
          isSelected ? 1.07 : 1
        );
        ctx.restore();
      }
    }

    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Bootstrap only in browser environment (allows clean Node unit tests of getLevelConfig!)
if (typeof document !== 'undefined') {
  const start = () => {
    const game = new GemFlowGame();
    window.__GEM_FLOW__ = game;
    game.init().catch((err) => {
      console.error('[GemFlow] Init error:', err);
      sdk.loadingReady();
    });
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
}
