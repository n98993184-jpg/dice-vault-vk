// Word Solitaire: Associations — Complete Game Engine, Tactile Card UI & Universal SDK Wiring
// Warm Ivory & Botanical Emerald tabletop solitaire with single-tap smart move + pointer drag-and-drop.

import {
  initSDK,
  loadingReady,
  loadingProgress,
  gameplayStart,
  gameplayStop,
  happyTime,
  showInterstitial,
  showRewarded,
  showBanner,
  saveData,
  loadData,
  submitScore,
  getLeaderboard,
  inviteFriends,
  shareScore,
  addToFavorites,
  onVisibilityChange,
} from './sdk.js';
import { DECKS, STUDY_DECORATIONS, getDeckForLang } from './decks.js';
import { SUPPORTED_LANGS, LANG_LABELS, setLang, getLang, t } from './i18n.js';
import { audio } from './audio.js';

const SAVE_KEY = 'word_solitaire_v1';
const INTERSTITIAL_LEVEL_CADENCE = 2;

// ============================================================================
// Lightweight Canvas2D Botanical Petal & Gold Sparkle Particle System
// ============================================================================
class ParticleFX {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.items = [];
    this.paused = false;
    this.running = false;
    this.raf = null;
    this.last = 0;
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this._onResize = () => this.resize();
    this._tick = (now) => this._step(now);
    if (this.canvas) {
      this.resize();
      window.addEventListener('resize', this._onResize, { passive: true });
    }
  }

  resize() {
    if (!this.canvas || !this.ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.floor(this.w * dpr);
    this.canvas.height = Math.floor(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  setPaused(p) {
    this.paused = Boolean(p);
    if (this.paused && this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = null;
      this.running = false;
    } else if (!this.paused && this.items.length > 0) {
      this._ensure();
    }
  }

  getCenter(el) {
    if (el && typeof el.getBoundingClientRect === 'function') {
      const r = el.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) {
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }
    }
    return { x: this.w * 0.5, y: this.h * 0.35 };
  }

  burst(x, y, colors = ['#f9e092', '#34d399', '#fffdf6'], count = 28) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 110 + Math.random() * 260;
      this.items.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 70,
        g: 420 + Math.random() * 140,
        size: 4.5 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 9,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.55,
        color: colors[i % colors.length],
        shape: i % 2 === 0 ? 'petal' : 'diamond',
      });
    }
    this._ensure();
  }

  celebration() {
    this.burst(this.w * 0.28, this.h * 0.35, ['#f9e092', '#34d399', '#fffdf6', '#fb7185'], 34);
    this.burst(this.w * 0.72, this.h * 0.35, ['#f9e092', '#38bdf8', '#fffdf6', '#34d399'], 34);
  }

  _ensure() {
    if (this.running || this.paused || !this.ctx) return;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this._tick);
  }

  _step(now) {
    if (this.paused) {
      this.running = false;
      this.raf = null;
      return;
    }
    const dt = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);

    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.items.splice(i, 1);
        continue;
      }
      p.vx *= Math.pow(0.96, dt * 60);
      p.vy = p.vy * Math.pow(0.97, dt * 60) + p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;

      const tNorm = p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - tNorm * tNorm);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      const s = p.size * (1 - tNorm * 0.3);
      if (p.shape === 'petal') {
        ctx.beginPath();
        ctx.ellipse(0, 0, s * 1.15, s * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.72, 0);
        ctx.lineTo(0, s);
        ctx.lineTo(-s * 0.72, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    if (this.items.length > 0) {
      this.raf = requestAnimationFrame(this._tick);
    } else {
      this.running = false;
      this.raf = null;
      ctx.clearRect(0, 0, this.w, this.h);
    }
  }
}

// ============================================================================
// Pure Solitaire Utilities
// ============================================================================
function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function cloneBoardSnapshot(state) {
  return {
    movesLeft: state.movesLeft,
    stock: state.stock.map((c) => ({ ...c })),
    waste: state.waste.map((c) => ({ ...c })),
    foundations: state.foundations.map((f) => ({
      ...f,
      cards: f.cards.map((c) => ({ ...c })),
    })),
    tableau: state.tableau.map((col) => col.map((c) => ({ ...c }))),
  };
}

function getLevelConfig(level) {
  if (level === 1) return { numCats: 3, wordsPerCat: 4, numCols: 4, baseMoves: 28 };
  if (level === 2) return { numCats: 4, wordsPerCat: 4, numCols: 4, baseMoves: 34 };
  if (level === 3) return { numCats: 4, wordsPerCat: 5, numCols: 4, baseMoves: 40 };
  if (level <= 5) return { numCats: 5, wordsPerCat: 5, numCols: 5, baseMoves: 48 };
  if (level <= 8) return { numCats: 5, wordsPerCat: 6, numCols: 5, baseMoves: 56 };
  return { numCats: 6, wordsPerCat: 6, numCols: 5, baseMoves: 64 };
}

// ============================================================================
// Main Word Solitaire Controller
// ============================================================================
class WordSolitaireGame {
  constructor() {
    this.fx = new ParticleFX(document.getElementById('fx-canvas'));
    this.sdkInfo = {
      platform: 'mock',
      lang: 'en',
      isMock: true,
      supportsSocialViral: true,
      supportsFavorites: true,
    };

    // Persistent meta-progression
    this.meta = {
      level: 1,
      levelsCleared: 0,
      stars: 0,
      jokers: 2,
      unlockedDecor: [],
      muted: false,
      lang: 'en',
      favoriteClaimed: false,
      lastInviteAt: 0,
      recentCatIds: [],
    };

    // Active deal state
    this.deal = {
      level: 1,
      wordsPerCat: 4,
      movesLeft: 28,
      stock: [],
      waste: [],
      foundations: [], // { catId, title, icon, color, target, cards: [], completed: false }
      tableau: [], // array of columns, each array of cards
      undoStack: [],
      freeUndos: 2,
      freeHints: 1,
      phase: 'playing', // 'playing' | 'won' | 'lost'
      winStarsEarned: 0,
      winDoubled: false,
      winShared: false,
      justFlippedUid: null,
      shakeUid: null,
    };

    // Interaction state
    this.selected = null; // { zone: 'waste' | 'tableau', colIdx, cardIdx, count }
    this.hint = null; // { sourceZone, colIdx, cardIdx, targetZone, targetIdx }
    this.activeModal = null; // 'study' | 'help' | 'leaderboard'
    this.adBusy = false;
    this.drag = null;
    this._saveTimer = null;
    this._hintTimer = null;
    this._leaderboard = { entries: [], loading: false };

    this._cacheDom();
    this._buildLangMenu();
    this._bindEvents();
  }

  _cacheDom() {
    const $ = (id) => document.getElementById(id);
    this.el = {
      hudLevel: $('hud-level'),
      hudMovesPill: $('hud-moves-pill'),
      hudMoves: $('hud-moves'),
      btnStudy: $('btn-study'),
      hudStars: $('hud-stars'),
      studyDot: $('study-dot'),
      btnInvite: $('btn-invite'),
      btnFavorite: $('btn-favorite'),
      btnTop: $('btn-top'),
      btnLang: $('btn-lang'),
      langLabel: $('lang-label'),
      langMenu: $('lang-menu'),
      btnMute: $('btn-mute'),
      muteIcon: $('mute-icon'),
      btnHelp: $('btn-help'),

      stockPile: $('stock-pile'),
      stockCardBack: $('stock-card-back'),
      stockCount: $('stock-count'),
      stockEmptyView: $('stock-empty-view'),
      stockEmptyLabel: $('stock-empty-label'),
      wastePile: $('waste-pile'),
      foundationsGrid: $('foundations-grid'),
      ftueStrip: $('ftue-strip'),
      tableauGrid: $('tableau-grid'),
      dragLayer: $('drag-layer'),

      btnUndo: $('btn-undo'),
      lblUndo: $('lbl-undo'),
      badgeUndo: $('badge-undo'),
      btnHint: $('btn-hint'),
      lblHint: $('lbl-hint'),
      badgeHint: $('badge-hint'),
      btnJoker: $('btn-joker'),
      lblJoker: $('lbl-joker'),
      badgeJoker: $('badge-joker'),
      btnPlusMoves: $('btn-plus-moves'),
      lblPlusMoves: $('lbl-plus-moves'),

      modalBackdrop: $('modal-backdrop'),
      modalTitle: $('modal-title'),
      modalClose: $('modal-close'),
      modalBody: $('modal-body'),

      overlayWin: $('overlay-win'),
      winTitle: $('win-title'),
      winSub: $('win-sub'),
      winStarsBox: $('win-stars-box'),
      btnWinDouble: $('btn-win-double'),
      btnWinDoubleText: $('btn-win-double-text'),
      btnWinShare: $('btn-win-share'),
      btnWinShareText: $('btn-win-share-text'),
      btnWinNext: $('btn-win-next'),

      overlayLose: $('overlay-lose'),
      loseTitle: $('lose-title'),
      loseSub: $('lose-sub'),
      btnLoseRescue: $('btn-lose-rescue'),
      btnLoseRescueText: $('btn-lose-rescue-text'),
      btnLoseRetry: $('btn-lose-retry'),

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
      btn.textContent = LANG_LABELS[code];
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.changeLanguage(code);
        this.el.langMenu.classList.add('hidden');
      });
      this.el.langMenu.appendChild(btn);
    });
  }

  _bindEvents() {
    document.addEventListener('contextmenu', (e) => e.preventDefault());

    this.el.btnStudy.addEventListener('click', () => {
      audio.playClick();
      this.openModal('study');
    });
    this.el.btnTop.addEventListener('click', () => {
      audio.playClick();
      this.openModal('leaderboard');
    });
    this.el.btnHelp.addEventListener('click', () => {
      audio.playClick();
      this.openModal('help');
    });
    this.el.btnMute.addEventListener('click', () => {
      this.meta.muted = !this.meta.muted;
      audio.setMuted(this.meta.muted);
      this._scheduleSave();
      this.render();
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

    // Social viral HUD buttons
    this.el.btnInvite.addEventListener('click', () => this.handleInvite());
    this.el.btnFavorite.addEventListener('click', () => this.handleFavorite());

    // Stock draw / recycle
    this.el.stockPile.addEventListener('click', () => this.drawFromStock());

    // Boosters
    this.el.btnUndo.addEventListener('click', () => this.handleUndo());
    this.el.btnHint.addEventListener('click', () => this.handleHint());
    this.el.btnJoker.addEventListener('click', () => this.handleJoker());
    this.el.btnPlusMoves.addEventListener('click', () => this.handleRewardedMoves());

    // Modal controls
    this.el.modalClose.addEventListener('click', () => {
      audio.playClick();
      this.closeModal();
    });
    this.el.modalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.el.modalBackdrop) this.closeModal();
    });

    // Overlays
    this.el.btnWinDouble.addEventListener('click', () => this.handleWinDoubleStars());
    this.el.btnWinShare.addEventListener('click', () => this.handleWinShare());
    this.el.btnWinNext.addEventListener('click', () => this.handleNextLevel());

    this.el.btnLoseRescue.addEventListener('click', () => this.handleRewardedMoves());
    this.el.btnLoseRetry.addEventListener('click', () => {
      audio.playClick();
      this.startLevel(this.meta.level);
    });

    // Global drag pointer listeners
    window.addEventListener('pointermove', (e) => this._onPointerMove(e), { passive: false });
    window.addEventListener('pointerup', (e) => this._onPointerUp(e));
    window.addEventListener('pointercancel', () => this._cancelDrag());
    window.addEventListener('resize', () => this._updateCardMetrics(), { passive: true });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.activeModal) this.closeModal();
        this.el.langMenu.classList.add('hidden');
        this.selected = null;
        this.render();
      }
    });
  }

  async init() {
    loadingProgress(25);
    this.sdkInfo = await initSDK({ gameId: 'word-solitaire' });
    loadingProgress(60);

    onVisibilityChange((paused) => {
      audio.setPaused(paused);
      this.fx.setPaused(paused);
    });

    const detected = setLang(this.sdkInfo.lang || 'en');
    this.meta.lang = detected;

    const saved = await loadData(SAVE_KEY);
    if (saved && typeof saved === 'object') {
      if (typeof saved.level === 'number' && saved.level >= 1) this.meta.level = Math.floor(saved.level);
      if (typeof saved.levelsCleared === 'number') this.meta.levelsCleared = Math.max(0, Math.floor(saved.levelsCleared));
      if (typeof saved.stars === 'number') this.meta.stars = Math.max(0, Math.floor(saved.stars));
      if (typeof saved.jokers === 'number') this.meta.jokers = Math.max(0, Math.floor(saved.jokers));
      if (Array.isArray(saved.unlockedDecor)) this.meta.unlockedDecor = [...new Set(saved.unlockedDecor)];
      if (typeof saved.muted === 'boolean') {
        this.meta.muted = saved.muted;
        audio.setMuted(this.meta.muted);
      }
      if (typeof saved.lang === 'string') {
        this.meta.lang = setLang(saved.lang);
      }
      if (typeof saved.favoriteClaimed === 'boolean') this.meta.favoriteClaimed = saved.favoriteClaimed;
      if (typeof saved.lastInviteAt === 'number') this.meta.lastInviteAt = saved.lastInviteAt;
      if (Array.isArray(saved.recentCatIds)) this.meta.recentCatIds = saved.recentCatIds.slice(-12);
    }

    loadingProgress(100);
    this.startLevel(this.meta.level);
    loadingReady();
    showBanner();
    gameplayStart();

    if (typeof window !== 'undefined') {
      window.__WORD_SOLITAIRE__ = this;
    }
  }

  _scheduleSave() {
    if (this._saveTimer) clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      saveData(SAVE_KEY, { ...this.meta }).catch(() => {});
    }, 280);
  }

  _getStudyBonusMoves() {
    let sum = 0;
    for (const id of this.meta.unlockedDecor) {
      const d = STUDY_DECORATIONS.find((x) => x.id === id);
      if (d && d.bonusType === 'moves') sum += d.bonusValue;
    }
    return sum;
  }

  _getStudyStarsPct() {
    let sum = 0;
    for (const id of this.meta.unlockedDecor) {
      const d = STUDY_DECORATIONS.find((x) => x.id === id);
      if (d && d.bonusType === 'stars_pct') sum += d.bonusValue;
    }
    return sum;
  }

  changeLanguage(code) {
    const prevDeckLang = getLang() === 'ru' ? 'ru' : 'en';
    this.meta.lang = setLang(code);
    const nextDeckLang = this.meta.lang === 'ru' ? 'ru' : 'en';
    audio.playClick();

    // Seamlessly re-localize active deal cards if switching between RU and EN decks!
    if (prevDeckLang !== nextDeckLang) {
      const nextDeck = getDeckForLang(this.meta.lang);
      const byId = Object.fromEntries(nextDeck.map((c) => [c.id, c]));
      const localizeCard = (card) => {
        const cat = byId[card.catId];
        if (!cat) return card;
        if (card.isMaster) {
          return { ...card, word: cat.title, icon: cat.icon, catTitle: cat.title };
        }
        const entry = cat.cards[card.wordIdx] || cat.cards[0];
        return { ...card, word: entry.word, icon: entry.icon, catTitle: cat.title };
      };
      this.deal.stock = this.deal.stock.map(localizeCard);
      this.deal.waste = this.deal.waste.map(localizeCard);
      this.deal.tableau = this.deal.tableau.map((col) => col.map(localizeCard));
      this.deal.foundations = this.deal.foundations.map((f) => {
        if (!f.catId || !byId[f.catId]) return f;
        const cat = byId[f.catId];
        return { ...f, title: cat.title, icon: cat.icon, cards: f.cards.map(localizeCard) };
      });
    }

    this._scheduleSave();
    this.render();
  }

  // ==========================================================================
  // Level Generation & Deal Logic (Guaranteed Accessible Opening)
  // ==========================================================================
  startLevel(levelNum) {
    const cfg = getLevelConfig(levelNum);
    const fullDeck = getDeckForLang(this.meta.lang);

    // Prefer fresh categories not recently played
    const freshPool = fullDeck.filter((c) => !this.meta.recentCatIds.includes(c.id));
    const chosen = shuffle(freshPool.length >= cfg.numCats ? freshPool : fullDeck).slice(0, cfg.numCats);
    this.meta.recentCatIds = [...this.meta.recentCatIds, ...chosen.map((c) => c.id)].slice(-18);

    let uidCounter = 1;
    const masters = [];
    const words = [];

    for (const cat of chosen) {
      masters.push({
        uid: `c${uidCounter++}`,
        catId: cat.id,
        catTitle: cat.title,
        color: cat.color,
        isMaster: true,
        wordIdx: -1,
        word: cat.title,
        icon: cat.icon,
        faceUp: false,
      });

      const pickedIndices = shuffle([0, 1, 2, 3, 4, 5]).slice(0, cfg.wordsPerCat);
      for (const wordIdx of pickedIndices) {
        const w = cat.cards[wordIdx];
        words.push({
          uid: `c${uidCounter++}`,
          catId: cat.id,
          catTitle: cat.title,
          color: cat.color,
          isMaster: false,
          wordIdx,
          word: w.word,
          icon: w.icon,
          faceUp: false,
        });
      }
    }

    // Guarantee at least 2 Category Master cards sit face-up on Tableau tops for smooth opening!
    const shuffledMasters = shuffle(masters);
    const guaranteedMasters = shuffledMasters.splice(0, Math.min(2, cfg.numCols));
    const pool = shuffle([...shuffledMasters, ...words]);

    const colDepths = cfg.numCols === 4 ? [2, 2, 3, 3] : [2, 2, 3, 3, 3];
    const tableau = [];

    for (let col = 0; col < cfg.numCols; col++) {
      const depth = colDepths[col];
      const column = [];
      for (let r = 0; r < depth - 1; r++) {
        const card = pool.pop();
        if (card) {
          card.faceUp = false;
          column.push(card);
        }
      }
      // Top card of column is always face-up
      const topCard = col < guaranteedMasters.length ? guaranteedMasters[col] : pool.pop();
      if (topCard) {
        topCard.faceUp = true;
        column.push(topCard);
      }
      tableau.push(column);
    }

    // Remaining cards go into Stock (faceDown until drawn to Waste)
    const stock = pool.map((c) => ({ ...c, faceUp: false }));
    const foundations = Array.from({ length: cfg.numCats }, () => ({
      catId: null,
      title: '',
      icon: '',
      color: '',
      target: cfg.wordsPerCat,
      cards: [],
      completed: false,
    }));

    this.deal = {
      level: levelNum,
      wordsPerCat: cfg.wordsPerCat,
      movesLeft: cfg.baseMoves + this._getStudyBonusMoves(),
      stock,
      waste: [],
      foundations,
      tableau,
      undoStack: [],
      freeUndos: 2,
      freeHints: 1,
      phase: 'playing',
      winStarsEarned: 0,
      winDoubled: false,
      winShared: false,
      justFlippedUid: null,
      shakeUid: null,
    };

    this.selected = null;
    this.hint = null;
    gameplayStart();
    this._scheduleSave();
    this.render();
  }

  // ==========================================================================
  // Move Validation & Execution
  // ==========================================================================
  _getContiguousRunLength(colIdx, cardIdx) {
    const col = this.deal.tableau[colIdx];
    if (!col || cardIdx < 0 || cardIdx >= col.length) return 0;
    const base = col[cardIdx];
    if (!base.faceUp) return 0;
    for (let i = cardIdx + 1; i < col.length; i++) {
      if (!col[i].faceUp || col[i].catId !== base.catId) return 0;
    }
    return col.length - cardIdx;
  }

  _canMoveToFoundation(cards, foundIdx) {
    if (!cards || cards.length !== 1) return false;
    const card = cards[0];
    const slot = this.deal.foundations[foundIdx];
    if (!slot || slot.completed) return false;
    if (card.isMaster) {
      // Master opens any empty foundation slot (provided category isn't already open)
      const alreadyOpen = this.deal.foundations.some((f) => f.catId === card.catId);
      return slot.catId === null && !alreadyOpen;
    }
    return slot.catId === card.catId;
  }

  _canMoveToTableau(cards, targetColIdx, sourceZone, sourceColIdx) {
    if (!cards || cards.length === 0) return false;
    if (sourceZone === 'tableau' && sourceColIdx === targetColIdx) return false;
    const targetCol = this.deal.tableau[targetColIdx];
    if (!targetCol) return false;
    if (targetCol.length === 0) return true;
    const top = targetCol[targetCol.length - 1];
    return top.faceUp && top.catId === cards[0].catId;
  }

  _pushUndo() {
    this.deal.undoStack.push(cloneBoardSnapshot(this.deal));
    if (this.deal.undoStack.length > 30) this.deal.undoStack.shift();
  }

  _extractCards(sourceZone, colIdx, cardIdx) {
    if (sourceZone === 'waste') {
      const card = this.deal.waste.pop();
      return card ? [card] : [];
    }
    const col = this.deal.tableau[colIdx];
    const moved = col.splice(cardIdx);
    // Auto-flip newly exposed top card
    if (col.length > 0 && !col[col.length - 1].faceUp) {
      col[col.length - 1].faceUp = true;
      this.deal.justFlippedUid = col[col.length - 1].uid;
      audio.playCardFlip();
    }
    return moved;
  }

  _executeMove({ sourceZone, colIdx, cardIdx, targetZone, targetIdx, freeMove = false }) {
    if (this.deal.phase !== 'playing') return false;

    const previewCards =
      sourceZone === 'waste'
        ? this.deal.waste.length > 0
          ? [this.deal.waste[this.deal.waste.length - 1]]
          : []
        : this.deal.tableau[colIdx]?.slice(cardIdx) || [];

    if (previewCards.length === 0) return false;

    if (targetZone === 'foundation') {
      if (!this._canMoveToFoundation(previewCards, targetIdx)) return false;
    } else if (targetZone === 'tableau') {
      if (!this._canMoveToTableau(previewCards, targetIdx, sourceZone, colIdx)) return false;
    } else {
      return false;
    }

    this._pushUndo();
    this.deal.justFlippedUid = null;
    this.hint = null;
    this.selected = null;

    const moved = this._extractCards(sourceZone, colIdx, cardIdx);
    if (!freeMove) {
      this.deal.movesLeft = Math.max(0, this.deal.movesLeft - 1);
    }

    if (targetZone === 'foundation') {
      const card = moved[0];
      const slot = this.deal.foundations[targetIdx];
      if (card.isMaster) {
        slot.catId = card.catId;
        slot.title = card.catTitle;
        slot.icon = card.icon;
        slot.color = card.color;
        audio.playStackChime(0);
      } else {
        slot.cards.push(card);
        audio.playStackChime(slot.cards.length);
      }

      if (slot.cards.length >= slot.target) {
        slot.completed = true;
        this.deal.movesLeft += 2;
        audio.playCategoryComplete();
        this.showToast(t('toast_category_done', { name: slot.title }));
        const slotEl = this.el.foundationsGrid.querySelector(`[data-found-idx="${targetIdx}"]`);
        const pt = this.fx.getCenter(slotEl);
        this.fx.burst(pt.x, pt.y, ['#f9e092', '#34d399', slot.color, '#fffdf6'], 30);
      }
    } else {
      this.deal.tableau[targetIdx].push(...moved);
      audio.playCardFlick();
    }

    this._checkEndConditions();
    this.render();
    return true;
  }

  drawFromStock() {
    if (this.deal.phase !== 'playing' || this.adBusy) return;
    if (this.deal.stock.length === 0 && this.deal.waste.length === 0) return;

    this._pushUndo();
    this.selected = null;
    this.hint = null;
    this.deal.justFlippedUid = null;

    if (this.deal.stock.length > 0) {
      const card = this.deal.stock.pop();
      card.faceUp = true;
      this.deal.waste.push(card);
      this.deal.justFlippedUid = card.uid;
      this.deal.movesLeft = Math.max(0, this.deal.movesLeft - 1);
      audio.playCardFlip();
    } else {
      // Recycle waste back into stock preserving order
      this.deal.stock = this.deal.waste.reverse().map((c) => ({ ...c, faceUp: false }));
      this.deal.waste = [];
      this.deal.movesLeft = Math.max(0, this.deal.movesLeft - 1);
      audio.playCardFlick();
    }

    this._checkEndConditions();
    this.render();
  }

  _checkEndConditions() {
    const allDone = this.deal.foundations.every((f) => f.completed);
    if (allDone) {
      this.deal.phase = 'won';
      const baseStars = 15 + this.deal.foundations.length * 4 + Math.min(10, Math.floor(this.deal.movesLeft / 3));
      const bonusPct = this._getStudyStarsPct();
      const earned = Math.round(baseStars * (1 + bonusPct / 100));
      this.deal.winStarsEarned = earned;
      this.meta.stars += earned;
      this.meta.levelsCleared += 1;
      this.meta.level += 1;
      if (this.meta.levelsCleared % 3 === 0) {
        this.meta.jokers += 1;
      }

      audio.playLevelWin();
      this.fx.celebration();
      happyTime();
      gameplayStop();
      submitScore(this.meta.levelsCleared).catch(() => {});
      this._scheduleSave();
      return;
    }

    if (this.deal.movesLeft <= 0) {
      this.deal.phase = 'lost';
      audio.playError();
      gameplayStop();
    }
  }

  // ==========================================================================
  // Smart Single-Tap Handling (Foundation First -> Matching Stack -> Select)
  // ==========================================================================
  _handleCardTap(sourceZone, colIdx, cardIdx) {
    if (this.deal.phase !== 'playing' || this.adBusy) return;

    const cards =
      sourceZone === 'waste'
        ? this.deal.waste.length > 0
          ? [this.deal.waste[this.deal.waste.length - 1]]
          : []
        : this.deal.tableau[colIdx]?.slice(cardIdx) || [];
    if (cards.length === 0) return;

    // 1. If a DIFFERENT card is currently selected and this tap is on a matching Tableau column top -> complete transfer!
    if (
      this.selected &&
      sourceZone === 'tableau' &&
      !(this.selected.zone === 'tableau' && this.selected.colIdx === colIdx)
    ) {
      const ok = this._executeMove({
        sourceZone: this.selected.zone,
        colIdx: this.selected.colIdx,
        cardIdx: this.selected.cardIdx,
        targetZone: 'tableau',
        targetIdx: colIdx,
      });
      if (ok) return;
    }

    // 2. Single-card auto-move straight to Foundation!
    if (cards.length === 1) {
      for (let fi = 0; fi < this.deal.foundations.length; fi++) {
        if (this._canMoveToFoundation(cards, fi)) {
          this._executeMove({ sourceZone, colIdx, cardIdx, targetZone: 'foundation', targetIdx: fi });
          return;
        }
      }
    }

    // 3. Auto-move onto a matching-category Tableau column (avoid pointless shuffle if already on same category)
    const alreadyOnSameCat =
      sourceZone === 'tableau' &&
      cardIdx > 0 &&
      this.deal.tableau[colIdx][cardIdx - 1].faceUp &&
      this.deal.tableau[colIdx][cardIdx - 1].catId === cards[0].catId;

    if (!alreadyOnSameCat) {
      for (let ti = 0; ti < this.deal.tableau.length; ti++) {
        if (sourceZone === 'tableau' && ti === colIdx) continue;
        const targetCol = this.deal.tableau[ti];
        if (targetCol.length > 0 && this._canMoveToTableau(cards, ti, sourceZone, colIdx)) {
          this._executeMove({ sourceZone, colIdx, cardIdx, targetZone: 'tableau', targetIdx: ti });
          return;
        }
      }
    }

    // 4. If already selected and there's an empty Tableau column -> move there!
    const isSameSelection =
      this.selected &&
      this.selected.zone === sourceZone &&
      this.selected.colIdx === colIdx &&
      this.selected.cardIdx === cardIdx;

    if (isSameSelection) {
      const emptyCol = this.deal.tableau.findIndex((c, i) => c.length === 0 && !(sourceZone === 'tableau' && i === colIdx));
      if (emptyCol >= 0) {
        this._executeMove({ sourceZone, colIdx, cardIdx, targetZone: 'tableau', targetIdx: emptyCol });
        return;
      }
      this.selected = null;
      this.render();
      return;
    }

    // 5. Check if any empty column exists -> select it so user can tap destination; else give gentle shake feedback
    const hasEmptyCol = this.deal.tableau.some((c, i) => c.length === 0 && !(sourceZone === 'tableau' && i === colIdx));
    if (hasEmptyCol) {
      this.selected = { zone: sourceZone, colIdx, cardIdx, count: cards.length };
      audio.playClick();
      this.render();
    } else {
      this.selected = null;
      this.deal.shakeUid = cards[0].uid;
      audio.playError();
      this.render();
      setTimeout(() => {
        if (this.deal.shakeUid === cards[0].uid) {
          this.deal.shakeUid = null;
        }
      }, 340);
    }
  }

  _handleFoundationTap(foundIdx) {
    if (!this.selected || this.deal.phase !== 'playing') return;
    const ok = this._executeMove({
      sourceZone: this.selected.zone,
      colIdx: this.selected.colIdx,
      cardIdx: this.selected.cardIdx,
      targetZone: 'foundation',
      targetIdx: foundIdx,
    });
    if (!ok) {
      audio.playError();
      this.showToast(t('toast_cant_move'), true);
      this.selected = null;
      this.render();
    }
  }

  _handleEmptyColTap(targetColIdx) {
    if (!this.selected || this.deal.phase !== 'playing') return;
    this._executeMove({
      sourceZone: this.selected.zone,
      colIdx: this.selected.colIdx,
      cardIdx: this.selected.cardIdx,
      targetZone: 'tableau',
      targetIdx: targetColIdx,
    });
  }

  // ==========================================================================
  // Smooth Pointer Drag-and-Drop
  // ==========================================================================
  _startPointerDown(e, sourceZone, colIdx, cardIdx, cardEl) {
    if (this.deal.phase !== 'playing' || this.adBusy) return;
    if (e.button !== undefined && e.button !== 0) return;

    const cards =
      sourceZone === 'waste'
        ? this.deal.waste.length > 0
          ? [this.deal.waste[this.deal.waste.length - 1]]
          : []
        : this.deal.tableau[colIdx]?.slice(cardIdx) || [];

    if (cards.length === 0) return;
    if (sourceZone === 'tableau' && this._getContiguousRunLength(colIdx, cardIdx) === 0) return;

    const rect = cardEl.getBoundingClientRect();
    this.drag = {
      pointerId: e.pointerId,
      sourceZone,
      colIdx,
      cardIdx,
      cards,
      startX: e.clientX,
      startY: e.clientY,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
      width: rect.width,
      height: rect.height,
      active: false,
      ghostEl: null,
    };
  }

  _onPointerMove(e) {
    if (!this.drag || e.pointerId !== this.drag.pointerId) return;
    const dx = e.clientX - this.drag.startX;
    const dy = e.clientY - this.drag.startY;

    if (!this.drag.active && Math.hypot(dx, dy) > 8) {
      this.drag.active = true;
      this._createDragGhost();
      this.render();
    }

    if (this.drag.active && this.drag.ghostEl) {
      e.preventDefault();
      this.drag.ghostEl.style.left = `${e.clientX - this.drag.offsetX}px`;
      this.drag.ghostEl.style.top = `${e.clientY - this.drag.offsetY}px`;
    }
  }

  _createDragGhost() {
    this.el.dragLayer.innerHTML = '';
    const stack = document.createElement('div');
    stack.className = 'drag-stack-ghost';
    stack.style.width = `${this.drag.width}px`;
    stack.style.left = `${this.drag.startX - this.drag.offsetX}px`;
    stack.style.top = `${this.drag.startY - this.drag.offsetY}px`;

    this.drag.cards.forEach((card, idx) => {
      const node = this._buildCardElement(card, { interactive: false });
      node.style.position = 'absolute';
      node.style.top = `${idx * 24}px`;
      node.style.left = '0';
      node.style.right = '0';
      node.style.height = `${this.drag.height}px`;
      stack.appendChild(node);
    });

    this.el.dragLayer.appendChild(stack);
    this.drag.ghostEl = stack;
  }

  _onPointerUp(e) {
    if (!this.drag || e.pointerId !== this.drag.pointerId) return;
    const d = this.drag;
    this.drag = null;
    this.el.dragLayer.innerHTML = '';

    if (!d.active) {
      this._handleCardTap(d.sourceZone, d.colIdx, d.cardIdx);
      return;
    }

    // Hit-test drop targets under pointer
    const els = document.elementsFromPoint(e.clientX, e.clientY);
    for (const el of els) {
      const foundEl = el.closest?.('[data-found-idx]');
      if (foundEl) {
        const fi = Number(foundEl.dataset.foundIdx);
        if (this._executeMove({ sourceZone: d.sourceZone, colIdx: d.colIdx, cardIdx: d.cardIdx, targetZone: 'foundation', targetIdx: fi })) {
          return;
        }
      }
      const colEl = el.closest?.('[data-col-idx]');
      if (colEl) {
        const ci = Number(colEl.dataset.colIdx);
        if (this._executeMove({ sourceZone: d.sourceZone, colIdx: d.colIdx, cardIdx: d.cardIdx, targetZone: 'tableau', targetIdx: ci })) {
          return;
        }
      }
    }

    audio.playError();
    this.render();
  }

  _cancelDrag() {
    if (!this.drag) return;
    this.drag = null;
    this.el.dragLayer.innerHTML = '';
    this.render();
  }

  // ==========================================================================
  // 4 Boosters (Undo, Smart Hint, Wild Joker, +8 Moves — all Rewarded wired)
  // ==========================================================================
  handleUndo() {
    if (this.deal.phase !== 'playing' || this.adBusy || this.deal.undoStack.length === 0) return;

    const applyUndo = () => {
      const snap = this.deal.undoStack.pop();
      if (!snap) return;
      this.deal.movesLeft = snap.movesLeft;
      this.deal.stock = snap.stock;
      this.deal.waste = snap.waste;
      this.deal.foundations = snap.foundations;
      this.deal.tableau = snap.tableau;
      this.selected = null;
      this.hint = null;
      audio.playCardFlick();
      this.showToast(t('toast_undone'));
      this.render();
    };

    if (this.deal.freeUndos > 0) {
      this.deal.freeUndos -= 1;
      applyUndo();
      return;
    }

    this._runRewarded(() => {
      this.deal.freeUndos += 1;
      applyUndo();
    });
  }

  _findBestHint() {
    // 1. Any Master card -> empty Foundation
    const emptyFoundIdx = this.deal.foundations.findIndex((f) => f.catId === null);
    if (emptyFoundIdx >= 0) {
      for (let c = 0; c < this.deal.tableau.length; c++) {
        const col = this.deal.tableau[c];
        if (col.length > 0 && col[col.length - 1].isMaster) {
          return { sourceZone: 'tableau', colIdx: c, cardIdx: col.length - 1, targetZone: 'foundation', targetIdx: emptyFoundIdx };
        }
      }
      if (this.deal.waste.length > 0 && this.deal.waste[this.deal.waste.length - 1].isMaster) {
        return { sourceZone: 'waste', colIdx: -1, cardIdx: 0, targetZone: 'foundation', targetIdx: emptyFoundIdx };
      }
    }

    // 2. Any Word card -> open matching Foundation (prefer Tableau top cards)
    for (let c = 0; c < this.deal.tableau.length; c++) {
      const col = this.deal.tableau[c];
      if (col.length === 0) continue;
      const top = col[col.length - 1];
      for (let f = 0; f < this.deal.foundations.length; f++) {
        if (this._canMoveToFoundation([top], f)) {
          return { sourceZone: 'tableau', colIdx: c, cardIdx: col.length - 1, targetZone: 'foundation', targetIdx: f };
        }
      }
    }
    if (this.deal.waste.length > 0) {
      const top = this.deal.waste[this.deal.waste.length - 1];
      for (let f = 0; f < this.deal.foundations.length; f++) {
        if (this._canMoveToFoundation([top], f)) {
          return { sourceZone: 'waste', colIdx: -1, cardIdx: 0, targetZone: 'foundation', targetIdx: f };
        }
      }
    }

    // 3. Tableau stack move that uncovers a face-down card
    for (let c = 0; c < this.deal.tableau.length; c++) {
      const col = this.deal.tableau[c];
      const firstFaceUp = col.findIndex((x) => x.faceUp);
      if (firstFaceUp <= 0) continue;
      if (this._getContiguousRunLength(c, firstFaceUp) === 0) continue;
      const run = col.slice(firstFaceUp);
      for (let tc = 0; tc < this.deal.tableau.length; tc++) {
        if (tc === c) continue;
        if (this._canMoveToTableau(run, tc, 'tableau', c)) {
          return { sourceZone: 'tableau', colIdx: c, cardIdx: firstFaceUp, targetZone: 'tableau', targetIdx: tc };
        }
      }
    }

    // 4. Waste card -> matching Tableau stack
    if (this.deal.waste.length > 0) {
      const top = this.deal.waste[this.deal.waste.length - 1];
      for (let tc = 0; tc < this.deal.tableau.length; tc++) {
        if (this.deal.tableau[tc].length > 0 && this._canMoveToTableau([top], tc, 'waste', -1)) {
          return { sourceZone: 'waste', colIdx: -1, cardIdx: 0, targetZone: 'tableau', targetIdx: tc };
        }
      }
    }

    // 5. Draw from stock
    if (this.deal.stock.length > 0 || this.deal.waste.length > 0) {
      return { sourceZone: 'stock', colIdx: -1, cardIdx: -1, targetZone: 'stock', targetIdx: -1 };
    }
    return null;
  }

  handleHint() {
    if (this.deal.phase !== 'playing' || this.adBusy) return;

    const showBest = () => {
      const best = this._findBestHint();
      this.hint = best;
      audio.playMagic();
      this.showToast(best?.sourceZone === 'stock' ? t('toast_no_moves_hint') : t('toast_hint_found'));
      this.render();
      if (this._hintTimer) clearTimeout(this._hintTimer);
      this._hintTimer = setTimeout(() => {
        this.hint = null;
        this.render();
      }, 3600);
    };

    if (this.deal.freeHints > 0) {
      this.deal.freeHints -= 1;
      showBest();
      return;
    }

    this._runRewarded(() => {
      showBest();
    });
  }

  handleJoker() {
    if (this.deal.phase !== 'playing' || this.adBusy) return;

    const executeJoker = () => {
      // Find an open incomplete Foundation first, else an empty Foundation needing a Master card
      const pullFromAnywhere = (predicate) => {
        // Search tableau bottom-to-top, then stock, then waste
        for (let c = 0; c < this.deal.tableau.length; c++) {
          const col = this.deal.tableau[c];
          const idx = col.findIndex(predicate);
          if (idx >= 0) {
            const [card] = col.splice(idx, 1);
            if (col.length > 0 && !col[col.length - 1].faceUp) {
              col[col.length - 1].faceUp = true;
            }
            return card;
          }
        }
        const sIdx = this.deal.stock.findIndex(predicate);
        if (sIdx >= 0) return this.deal.stock.splice(sIdx, 1)[0];
        const wIdx = this.deal.waste.findIndex(predicate);
        if (wIdx >= 0) return this.deal.waste.splice(wIdx, 1)[0];
        return null;
      };

      let placedCard = null;
      let targetFoundIdx = -1;

      // Priority A: open incomplete foundation
      const openIdx = this.deal.foundations.findIndex((f) => f.catId !== null && !f.completed);
      if (openIdx >= 0) {
        const slot = this.deal.foundations[openIdx];
        placedCard = pullFromAnywhere((c) => !c.isMaster && c.catId === slot.catId);
        targetFoundIdx = openIdx;
      }

      // Priority B: open an empty foundation with a Master card
      if (!placedCard) {
        const emptyIdx = this.deal.foundations.findIndex((f) => f.catId === null);
        if (emptyIdx >= 0) {
          placedCard = pullFromAnywhere((c) => c.isMaster);
          targetFoundIdx = emptyIdx;
        }
      }

      if (!placedCard || targetFoundIdx < 0) return;

      this._pushUndo();
      const slot = this.deal.foundations[targetFoundIdx];
      placedCard.faceUp = true;
      if (placedCard.isMaster) {
        slot.catId = placedCard.catId;
        slot.title = placedCard.catTitle;
        slot.icon = placedCard.icon;
        slot.color = placedCard.color;
      } else {
        slot.cards.push(placedCard);
      }

      audio.playMagic();
      this.showToast(t('toast_joker_used', { word: placedCard.word }));
      const slotEl = this.el.foundationsGrid.querySelector(`[data-found-idx="${targetFoundIdx}"]`);
      const pt = this.fx.getCenter(slotEl);
      this.fx.burst(pt.x, pt.y, ['#f9e092', '#34d399', '#fffdf6'], 28);

      if (slot.cards.length >= slot.target) {
        slot.completed = true;
        this.deal.movesLeft += 2;
        audio.playCategoryComplete();
        this.showToast(t('toast_category_done', { name: slot.title }));
      }

      this._checkEndConditions();
      this._scheduleSave();
      this.render();
    };

    if (this.meta.jokers > 0) {
      this.meta.jokers -= 1;
      executeJoker();
      return;
    }

    this._runRewarded(() => {
      executeJoker();
    });
  }

  handleRewardedMoves() {
    if (this.adBusy) return;
    if (this.deal.phase !== 'playing' && this.deal.phase !== 'lost') return;

    this._runRewarded(() => {
      this.deal.movesLeft += 8;
      if (this.deal.phase === 'lost') {
        this.deal.phase = 'playing';
        gameplayStart();
      }
      audio.playMagic();
      this.showToast(t('toast_moves_added'));
      this.render();
    });
  }

  _runRewarded(onGrant) {
    this.adBusy = true;
    this.render();
    showRewarded({
      onRewarded: () => {
        try {
          onGrant();
        } catch (err) {
          console.error('[WordSolitaire] reward grant error:', err);
        }
      },
      onClose: () => {
        this.adBusy = false;
        this.render();
      },
      onError: () => {
        this.adBusy = false;
        this.showToast(t('toast_ad_unavailable'), true);
        this.render();
      },
    });
  }

  // ==========================================================================
  // Win / Viral / Study Room Handlers
  // ==========================================================================
  handleWinDoubleStars() {
    if (this.adBusy || this.deal.phase !== 'won' || this.deal.winDoubled) return;
    this._runRewarded(() => {
      const extra = this.deal.winStarsEarned;
      this.meta.stars += extra;
      this.deal.winDoubled = true;
      audio.playLevelWin();
      this.fx.celebration();
      this._scheduleSave();
      this.render();
    });
  }

  async handleWinShare() {
    if (this.adBusy || this.deal.winShared) return;
    const msg = t('share_msg', { level: this.deal.level });
    const res = await shareScore(msg);
    if (res?.ok) {
      this.deal.winShared = true;
      this.meta.stars += 15;
      audio.playMagic();
      this.showToast(t('toast_share_reward'));
      this._scheduleSave();
      this.render();
    }
  }

  handleNextLevel() {
    if (this.adBusy) return;
    audio.playClick();
    const shouldShowAd =
      this.meta.levelsCleared > 0 && this.meta.levelsCleared % INTERSTITIAL_LEVEL_CADENCE === 0;
    if (shouldShowAd) {
      this.adBusy = true;
      this.render();
      showInterstitial({
        onClose: () => {
          this.adBusy = false;
          this.startLevel(this.meta.level);
        },
        onError: () => {
          this.adBusy = false;
          this.startLevel(this.meta.level);
        },
      });
    } else {
      this.startLevel(this.meta.level);
    }
  }

  async handleInvite() {
    const res = await inviteFriends(t('invite_msg'));
    if (res?.ok) {
      const now = Date.now();
      if (now - this.meta.lastInviteAt >= 12 * 3600 * 1000) {
        this.meta.lastInviteAt = now;
        this.meta.stars += 25;
        audio.playMagic();
        this.showToast(t('toast_invite_reward'));
        this._scheduleSave();
        this.render();
      }
    }
  }

  async handleFavorite() {
    if (this.meta.favoriteClaimed) return;
    const res = await addToFavorites();
    if (res?.ok) {
      this.meta.favoriteClaimed = true;
      this.meta.stars += 35;
      audio.playMagic();
      this.showToast(t('toast_favorite_reward'));
      this._scheduleSave();
      this.render();
    }
  }

  buyDecoration(decorId) {
    const item = STUDY_DECORATIONS.find((d) => d.id === decorId);
    if (!item || this.meta.unlockedDecor.includes(decorId)) return;
    if (this.meta.stars < item.cost) {
      audio.playError();
      this.showToast(t('toast_not_enough_stars'), true);
      return;
    }
    this.meta.stars -= item.cost;
    this.meta.unlockedDecor.push(decorId);
    if (item.bonusType === 'moves' && this.deal.phase === 'playing') {
      this.deal.movesLeft += item.bonusValue;
    }
    audio.playCategoryComplete();
    this.fx.burst(window.innerWidth * 0.5, window.innerHeight * 0.3, ['#f9e092', '#34d399', '#fffdf6'], 26);
    this.showToast(t('toast_decor_unlocked'));
    this._scheduleSave();
    this.render();
  }

  // ==========================================================================
  // Modals
  // ==========================================================================
  openModal(name) {
    this.activeModal = name;
    this.el.modalBackdrop.classList.remove('hidden');
    if (this.deal.phase === 'playing') gameplayStop();
    if (name === 'leaderboard') {
      this._leaderboard.loading = true;
      this._renderModal();
      getLeaderboard(this.meta.levelsCleared)
        .then((res) => {
          this._leaderboard = { entries: res?.entries || [], loading: false };
          if (this.activeModal === 'leaderboard') this._renderModal();
        })
        .catch(() => {
          this._leaderboard.loading = false;
          if (this.activeModal === 'leaderboard') this._renderModal();
        });
    }
    this._renderModal();
  }

  closeModal() {
    this.activeModal = null;
    this.el.modalBackdrop.classList.add('hidden');
    if (this.deal.phase === 'playing') gameplayStart();
  }

  _renderModal() {
    if (!this.activeModal) return;
    const body = this.el.modalBody;
    body.innerHTML = '';

    if (this.activeModal === 'study') {
      this.el.modalTitle.textContent = t('study_title');
      const sub = document.createElement('div');
      sub.style.cssText = 'font-size:13px;color:#cde4d8;line-height:1.4;';
      sub.textContent = t('study_sub');
      body.appendChild(sub);

      const shelf = document.createElement('div');
      shelf.className = 'study-room-preview';
      STUDY_DECORATIONS.forEach((d) => {
        const owned = this.meta.unlockedDecor.includes(d.id);
        const box = document.createElement('div');
        box.className = `study-shelf-item ${owned ? 'unlocked' : ''}`;
        box.textContent = d.icon;
        box.title = t(`decor_${d.id}`);
        shelf.appendChild(box);
      });
      body.appendChild(shelf);

      const grid = document.createElement('div');
      grid.className = 'decor-grid';
      STUDY_DECORATIONS.forEach((d) => {
        const owned = this.meta.unlockedDecor.includes(d.id);
        const card = document.createElement('div');
        card.className = `decor-card ${owned ? 'owned' : ''}`;
        const perk =
          d.bonusType === 'moves'
            ? t('study_bonus_moves', { v: d.bonusValue })
            : t('study_bonus_stars', { v: d.bonusValue });
        card.innerHTML = `
          <div class="decor-top">
            <div class="decor-ico">${d.icon}</div>
            <div>
              <div class="decor-name">${t(`decor_${d.id}`)}</div>
              <div class="decor-perk">${perk}</div>
            </div>
          </div>
        `;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `btn-decor ${owned ? 'owned-btn' : ''}`;
        btn.textContent = owned ? t('study_owned') : t('study_unlock', { cost: d.cost });
        btn.disabled = owned || this.meta.stars < d.cost;
        btn.addEventListener('click', () => this.buyDecoration(d.id));
        card.appendChild(btn);
        grid.appendChild(card);
      });
      body.appendChild(grid);
      return;
    }

    if (this.activeModal === 'help') {
      this.el.modalTitle.textContent = t('help_title');
      ['help_1', 'help_2', 'help_3', 'help_tip'].forEach((k) => {
        const div = document.createElement('div');
        div.className = 'help-item';
        div.textContent = t(k);
        body.appendChild(div);
      });
      return;
    }

    if (this.activeModal === 'leaderboard') {
      this.el.modalTitle.textContent = t('top_title');
      const best = document.createElement('div');
      best.style.cssText = 'font-size:13px;color:var(--gold-bright);font-weight:800;';
      best.textContent = t('top_best', { score: this.meta.levelsCleared });
      body.appendChild(best);

      if (this._leaderboard.loading && this._leaderboard.entries.length === 0) {
        const p = document.createElement('div');
        p.className = 'help-item';
        p.textContent = '...';
        body.appendChild(p);
      } else {
        this._leaderboard.entries.forEach((e) => {
          const row = document.createElement('div');
          row.className = `lb-row ${e.isPlayer ? 'is-me' : ''}`;
          const medal = e.rank === 1 ? '🥇' : e.rank === 2 ? '🥈' : e.rank === 3 ? '🥉' : `#${e.rank}`;
          row.innerHTML = `
            <span style="font-weight:900;color:var(--gold-bright);min-width:30px;">${medal}</span>
            <span style="flex:1;font-weight:700;">${escapeHtml(e.isPlayer ? t('top_you') : e.name)}</span>
            <span style="font-weight:900;color:var(--gold-bright);">Lv. ${e.score}</span>
          `;
          body.appendChild(row);
        });
      }
    }
  }

  // ==========================================================================
  // Rendering
  // ==========================================================================
  _buildCardElement(card, { interactive = true, sourceZone = null, colIdx = -1, cardIdx = -1 } = {}) {
    const el = document.createElement('div');
    el.className = 'word-card';
    el.style.setProperty('--cat-color', card.color);

    if (!card.faceUp) {
      el.classList.add('face-down');
      el.innerHTML = `<span class="card-back-mark" aria-hidden="true">🌿</span>`;
      return el;
    }

    if (card.isMaster) {
      el.classList.add('is-master');
      el.innerHTML = `
        <span class="card-master-tag">${t('master_tag')}</span>
        <span class="card-emoji" aria-hidden="true">${card.icon}</span>
        <span class="card-word">${escapeHtml(card.word)}</span>
      `;
    } else {
      el.innerHTML = `
        <span class="card-emoji" aria-hidden="true">${card.icon}</span>
        <span class="card-word">${escapeHtml(card.word)}</span>
      `;
    }

    if (card.uid === this.deal.justFlippedUid) el.classList.add('just-flipped');
    if (card.uid === this.deal.shakeUid) el.classList.add('shake-nope');

    if (
      this.selected &&
      this.selected.zone === sourceZone &&
      this.selected.colIdx === colIdx &&
      cardIdx >= this.selected.cardIdx
    ) {
      el.classList.add('is-selected');
    }

    if (
      this.hint &&
      this.hint.sourceZone === sourceZone &&
      this.hint.colIdx === colIdx &&
      ((sourceZone === 'waste') || cardIdx === this.hint.cardIdx)
    ) {
      el.classList.add('hint-glow');
    }

    if (
      this.drag?.active &&
      this.drag.sourceZone === sourceZone &&
      this.drag.colIdx === colIdx &&
      ((sourceZone === 'waste') || cardIdx >= this.drag.cardIdx)
    ) {
      el.classList.add('is-dragging-source');
    }

    if (interactive) {
      el.addEventListener('pointerdown', (e) => this._startPointerDown(e, sourceZone, colIdx, cardIdx, el));
    }

    return el;
  }

  _updateCardMetrics() {
    const grid = this.el.tableauGrid;
    if (!grid) return;
    const h = grid.clientHeight || 360;
    const cardH = Math.max(66, Math.min(104, Math.floor(h * 0.25)));
    grid.style.setProperty('--card-h', `${cardH}px`);
  }

  render() {
    document.title = t('game_title');
    if (document.documentElement.lang !== this.meta.lang) {
      document.documentElement.lang = this.meta.lang;
    }

    // 1. HUD
    this.el.hudLevel.textContent = t('level_badge', { n: this.deal.level });
    this.el.hudMoves.textContent = String(this.deal.movesLeft);
    this.el.hudMovesPill.classList.toggle('low-moves', this.deal.movesLeft <= 5);
    this.el.hudStars.textContent = String(this.meta.stars);

    const canBuyDecor = STUDY_DECORATIONS.some(
      (d) => !this.meta.unlockedDecor.includes(d.id) && this.meta.stars >= d.cost
    );
    this.el.studyDot.classList.toggle('hidden', !canBuyDecor);

    this.el.btnInvite.classList.toggle('hidden', !this.sdkInfo.supportsSocialViral);
    this.el.btnFavorite.classList.toggle(
      'hidden',
      !this.sdkInfo.supportsFavorites || this.meta.favoriteClaimed
    );
    this.el.langLabel.textContent = LANG_LABELS[this.meta.lang] || 'EN';
    this.el.muteIcon.textContent = this.meta.muted ? '🔇' : '🔊';
    this.el.langMenu.querySelectorAll('.lang-opt').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lang === this.meta.lang);
    });

    // 2. Stock & Waste
    const hasStock = this.deal.stock.length > 0;
    this.el.stockCardBack.classList.toggle('hidden', !hasStock);
    this.el.stockEmptyView.classList.toggle('hidden', hasStock);
    this.el.stockCount.textContent = String(this.deal.stock.length);
    this.el.stockEmptyLabel.textContent = t('stock_empty');
    this.el.stockPile.classList.toggle('hint-glow', this.hint?.sourceZone === 'stock');

    this.el.wastePile.innerHTML = '';
    if (this.deal.waste.length > 0) {
      const topWaste = this.deal.waste[this.deal.waste.length - 1];
      const cardEl = this._buildCardElement(topWaste, {
        interactive: true,
        sourceZone: 'waste',
        colIdx: -1,
        cardIdx: 0,
      });
      this.el.wastePile.appendChild(cardEl);
    }

    // 3. Foundations
    const numFound = this.deal.foundations.length;
    this.el.foundationsGrid.style.setProperty('--found-cols', String(numFound));
    this.el.foundationsGrid.style.setProperty('--found-cols-mobile', String(numFound <= 4 ? numFound : 3));
    this.el.foundationsGrid.innerHTML = '';

    this.deal.foundations.forEach((slot, idx) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'foundation-slot';
      el.dataset.foundIdx = String(idx);
      if (slot.catId) {
        el.classList.add('filled');
        el.style.setProperty('--cat-color', slot.color);
      }
      if (slot.completed) el.classList.add('completed');
      if (this.hint?.targetZone === 'foundation' && this.hint.targetIdx === idx) {
        el.classList.add('hint-glow');
      }

      if (!slot.catId) {
        el.innerHTML = `
          <span class="found-empty-icon" aria-hidden="true">👑</span>
          <span class="found-empty-label">${t('foundation_hint')}</span>
        `;
      } else if (slot.completed) {
        el.innerHTML = `
          <span class="found-cat-icon" aria-hidden="true">${slot.icon}</span>
          <span class="found-cat-title">${escapeHtml(slot.title)}</span>
          <span class="found-done-check">✓ ${slot.target}/${slot.target}</span>
        `;
      } else {
        const pct = Math.round((slot.cards.length / slot.target) * 100);
        el.innerHTML = `
          <span class="found-cat-icon" aria-hidden="true">${slot.icon}</span>
          <span class="found-cat-title">${escapeHtml(slot.title)}</span>
          <div class="found-progress-row">
            <div class="found-bar"><div class="found-bar-fill" style="width:${pct}%"></div></div>
            <span class="found-count">${slot.cards.length}/${slot.target}</span>
          </div>
        `;
      }

      el.addEventListener('click', () => this._handleFoundationTap(idx));
      this.el.foundationsGrid.appendChild(el);
    });

    // 4. Gentle FTUE strip on Level 1
    const hasOpenFoundation = this.deal.foundations.some((f) => f.catId !== null);
    const totalSorted = this.deal.foundations.reduce((s, f) => s + f.cards.length, 0);
    if (this.deal.level === 1 && this.deal.phase === 'playing' && totalSorted < 2) {
      this.el.ftueStrip.textContent = hasOpenFoundation ? t('ftue_word') : t('ftue_master');
      this.el.ftueStrip.classList.remove('hidden');
    } else {
      this.el.ftueStrip.classList.add('hidden');
    }

    // 5. Tableau Columns (Dynamic Cascade Spacing — Zero Vertical Overflow!)
    this._updateCardMetrics();
    const grid = this.el.tableauGrid;
    const colCount = this.deal.tableau.length;
    grid.style.setProperty('--tab-cols', String(colCount));
    const availH = Math.max(240, grid.clientHeight || 360);
    const cardH = parseInt(grid.style.getPropertyValue('--card-h') || '88', 10);
    grid.innerHTML = '';

    this.deal.tableau.forEach((col, colIdx) => {
      const colEl = document.createElement('div');
      colEl.className = 'tableau-col';
      colEl.dataset.colIdx = String(colIdx);
      if (this.hint?.targetZone === 'tableau' && this.hint.targetIdx === colIdx) {
        colEl.classList.add('drop-highlight');
      }
      if (col.length === 0) {
        colEl.addEventListener('click', () => this._handleEmptyColTap(colIdx));
      }

      // Compute clean vertical spacing so column never overflows availH
      const maxTopSpace = Math.max(16, availH - cardH - 6);
      const stepFaceDown = 18;
      const stepFaceUp = 32;
      let rawHeight = 0;
      for (let i = 0; i < col.length - 1; i++) {
        rawHeight += col[i].faceUp ? stepFaceUp : stepFaceDown;
      }
      const scale = rawHeight > maxTopSpace ? maxTopSpace / rawHeight : 1;

      let y = 0;
      col.forEach((card, cardIdx) => {
        const cardEl = this._buildCardElement(card, {
          interactive: card.faceUp,
          sourceZone: 'tableau',
          colIdx,
          cardIdx,
        });
        cardEl.style.top = `${Math.round(y)}px`;
        cardEl.style.zIndex = String(cardIdx + 1);
        colEl.appendChild(cardEl);
        y += (card.faceUp ? stepFaceUp : stepFaceDown) * scale;
      });

      grid.appendChild(colEl);
    });

    // 6. Booster Dock
    this.el.lblUndo.textContent = t('btn_undo');
    this.el.badgeUndo.textContent = this.deal.freeUndos > 0 ? String(this.deal.freeUndos) : '🎬';
    this.el.badgeUndo.classList.toggle('is-ad', this.deal.freeUndos <= 0);
    this.el.btnUndo.disabled = this.adBusy || this.deal.phase !== 'playing' || this.deal.undoStack.length === 0;

    this.el.lblHint.textContent = t('btn_hint');
    this.el.badgeHint.textContent = this.deal.freeHints > 0 ? String(this.deal.freeHints) : '🎬';
    this.el.badgeHint.classList.toggle('is-ad', this.deal.freeHints <= 0);
    this.el.btnHint.disabled = this.adBusy || this.deal.phase !== 'playing';

    this.el.lblJoker.textContent = t('btn_joker');
    this.el.badgeJoker.textContent = this.meta.jokers > 0 ? String(this.meta.jokers) : '🎬';
    this.el.badgeJoker.classList.toggle('is-ad', this.meta.jokers <= 0);
    this.el.btnJoker.disabled = this.adBusy || this.deal.phase !== 'playing';

    this.el.lblPlusMoves.textContent = t('btn_plus_moves');
    this.el.btnPlusMoves.disabled = this.adBusy || this.deal.phase !== 'playing';

    // 7. Win / Lose Overlays
    const isWon = this.deal.phase === 'won';
    this.el.overlayWin.classList.toggle('hidden', !isWon);
    if (isWon) {
      const total = this.deal.winDoubled ? this.deal.winStarsEarned * 2 : this.deal.winStarsEarned;
      this.el.winTitle.textContent = t('win_title');
      this.el.winSub.textContent = this.deal.winDoubled
        ? t('win_stars_doubled', { n: total })
        : t('win_sub');
      this.el.winStarsBox.textContent = t('win_stars_earned', { n: total });
      this.el.btnWinDouble.classList.toggle('hidden', this.deal.winDoubled);
      this.el.btnWinDouble.disabled = this.adBusy;
      this.el.btnWinDoubleText.textContent = t('btn_double_stars');
      this.el.btnWinShare.classList.toggle('hidden', !this.sdkInfo.supportsSocialViral);
      this.el.btnWinShare.disabled = this.adBusy || this.deal.winShared;
      this.el.btnWinShareText.textContent = this.deal.winShared ? t('btn_shared') : t('btn_share');
      this.el.btnWinNext.textContent = t('btn_next_level');
      this.el.btnWinNext.disabled = this.adBusy;
    }

    const isLost = this.deal.phase === 'lost';
    this.el.overlayLose.classList.toggle('hidden', !isLost);
    if (isLost) {
      this.el.loseTitle.textContent = t('lose_title');
      this.el.loseSub.textContent = t('lose_sub');
      this.el.btnLoseRescueText.textContent = t('btn_rescue_moves');
      this.el.btnLoseRescue.disabled = this.adBusy;
      this.el.btnLoseRetry.textContent = t('btn_retry');
      this.el.btnLoseRetry.disabled = this.adBusy;
    }

    if (this.activeModal) {
      this._renderModal();
    }
  }

  showToast(message, isError = false) {
    const el = document.createElement('div');
    el.className = `toast ${isError ? 'error' : ''}`;
    el.textContent = message;
    this.el.toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 2200);
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const game = new WordSolitaireGame();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => game.init(), { once: true });
} else {
  game.init();
}
