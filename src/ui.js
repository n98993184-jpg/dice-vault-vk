// Dice Vault: Royal Run — Complete Interactive UI Controller
// Binds GameEngine state & events to HUD, Multiplier Ladder, 5-Dice Tray, Relics,
// Modals (Relics, Chests & Skins with 100%-sum odds, Shop, Missions, Top, Daily, Help),
// and High-Converting Overlays (Bust Rescue, Cash Out Double-Up, Chest Reveal).

import {
  COMBOS,
  STREAK_STEPS,
  RELICS,
  RELIC_BY_ID,
  DICE_SKINS,
  CHESTS,
  CHEST_BY_ID,
  DAILY_REWARDS,
  RARITY_COLORS,
  MAX_EQUIPPED_RELICS,
} from './gameData.js';
import { SUPPORTED_LANGS, LANG_LABELS, t } from './i18n.js';
import { DiceRenderer, SKIN_PALETTES } from './diceRenderer.js';

function formatNum(n) {
  const val = Math.floor(Number(n) || 0);
  return val.toLocaleString('en-US').replace(/,/g, ' ');
}

function formatCooldown(ms) {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export class GameUI {
  constructor({ engine, particles, audio }) {
    this.engine = engine;
    this.particles = particles;
    this.audio = audio;

    this.state = null;
    this.activeModal = null; // 'relics' | 'chests' | 'shop' | 'missions' | 'leaderboard' | 'daily' | 'help'
    this.chestsSubTab = 'chests'; // 'chests' | 'skins'
    this._displayedGold = 0;
    this._goldAnimRaf = null;
    this._lastRollingMask = [true, true, true, true, true];
    this._wasRolling = false;
    this._chestRevealTimer = null;
    this._chestModalActive = false;
    this._cooldownTicker = null;
    this._calloutHideTimer = null;

    this._cacheDom();
    this.diceRenderer = new DiceRenderer(this.el.diceTray, {
      onToggleLock: (idx) => this.engine.toggleLockDie(idx),
    });

    this._buildLadderNodes();
    this._buildLangMenu();
    this._bindEvents();
  }

  _cacheDom() {
    const $ = (id) => document.getElementById(id);
    this.el = {
      app: $('app'),
      hudGoldBtn: $('hud-gold-btn'),
      hudGold: $('hud-gold'),
      hudVipBadge: $('hud-vip-badge'),
      hudShieldsBtn: $('hud-shields-btn'),
      hudShields: $('hud-shields'),
      btnInvite: $('btn-invite'),
      inviteBadge: $('invite-badge'),
      inviteDot: $('invite-dot'),
      btnFavorite: $('btn-favorite'),
      favoriteDot: $('favorite-dot'),
      btnDaily: $('btn-daily'),
      dailyDot: $('daily-dot'),
      btnLang: $('btn-lang'),
      langLabel: $('lang-label'),
      langMenu: $('lang-menu'),
      btnMute: $('btn-mute'),
      muteIcon: $('mute-icon'),
      btnHelp: $('btn-help'),

      ladderStrip: $('ladder-strip'),
      targetHint: $('target-hint'),
      riskLabel: $('risk-label'),
      riskBarFill: $('risk-bar-fill'),
      riskPct: $('risk-pct'),

      feverBanner: $('fever-banner'),
      feverText: $('fever-text'),
      potLabel: $('pot-label'),
      potValue: $('pot-value'),
      runMultPill: $('run-mult-pill'),
      comboCallout: $('combo-callout'),
      comboName: $('combo-name'),
      comboGain: $('combo-gain'),
      ftueHint: $('ftue-hint'),
      diceTray: $('dice-tray'),
      lockHint: $('lock-hint'),
      btnReroll: $('btn-reroll'),
      btnRerollText: $('btn-reroll-text'),
      rerollCountBadge: $('reroll-count-badge'),
      btnRewardedReroll: $('btn-rewarded-reroll'),
      btnRewardedRerollText: $('btn-rewarded-reroll-text'),

      equippedRelics: $('equipped-relics'),
      btnRoll: $('btn-roll'),
      btnRollLabel: $('btn-roll-label'),
      btnRollSub: $('btn-roll-sub'),
      btnCashOut: $('btn-cashout'),
      btnCashOutLabel: $('btn-cashout-label'),
      btnCashOutSub: $('btn-cashout-sub'),

      navTabs: [...document.querySelectorAll('.nav-tab')],
      navChestsDot: $('nav-chests-dot'),
      navMissionsDot: $('nav-missions-dot'),

      modalBackdrop: $('modal-backdrop'),
      modalTitle: $('modal-title'),
      modalClose: $('modal-close'),
      modalBody: $('modal-body'),

      overlayBust: $('overlay-bust'),
      bustTitle: $('bust-title'),
      bustDesc: $('bust-desc'),
      bustPotAmount: $('bust-pot-amount'),
      btnBustRewarded: $('btn-bust-rewarded'),
      btnBustRewardedText: $('btn-bust-rewarded-text'),
      btnBustShield: $('btn-bust-shield'),
      btnBustShieldText: $('btn-bust-shield-text'),
      btnBustAccept: $('btn-bust-accept'),

      overlayCashOut: $('overlay-cashout'),
      cashoutTitle: $('cashout-title'),
      cashoutSub: $('cashout-sub'),
      cashoutAmount: $('cashout-amount'),
      btnCashoutDouble: $('btn-cashout-double'),
      btnCashoutDoubleText: $('btn-cashout-double-text'),
      btnCashoutShare: $('btn-cashout-share'),
      btnCashoutShareText: $('btn-cashout-share-text'),
      btnCashoutContinue: $('btn-cashout-continue'),

      overlayChest: $('overlay-chest'),
      chestStageVisual: $('chest-stage-visual'),
      chestBurstRing: $('chest-burst-ring'),
      chestIconDisplay: $('chest-icon-display'),
      chestRarityBadge: $('chest-rarity-badge'),
      chestRevealTitle: $('chest-reveal-title'),
      chestRevealDesc: $('chest-reveal-desc'),
      btnChestClaim: $('btn-chest-claim'),

      toastContainer: $('toast-container'),
    };
  }

  _buildLadderNodes() {
    this.el.ladderStrip.innerHTML = '';
    this._ladderNodes = STREAK_STEPS.map((stepObj) => {
      const node = document.createElement('div');
      node.className = 'ladder-node' + (stepObj.riskPct >= 70 ? ' high-risk' : '');
      node.dataset.step = String(stepObj.step);
      node.innerHTML = `
        <span class="ladder-step-num">${stepObj.step}</span>
        <span class="ladder-mult">${stepObj.label}</span>
      `;
      this.el.ladderStrip.appendChild(node);
      return node;
    });
  }

  _buildLangMenu() {
    this.el.langMenu.innerHTML = '';
    SUPPORTED_LANGS.forEach((code) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lang-option';
      btn.dataset.lang = code;
      btn.textContent = LANG_LABELS[code] || code.toUpperCase();
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.engine.setLanguage(code);
        this.el.langMenu.classList.add('hidden');
      });
      this.el.langMenu.appendChild(btn);
    });
  }

  _bindEvents() {
    // Top HUD actions
    this.el.hudGoldBtn.addEventListener('click', () => {
      this.audio?.playButtonClick?.();
      this.openModal('shop');
    });
    this.el.hudShieldsBtn.addEventListener('click', () => {
      this.audio?.playButtonClick?.();
      this.openModal('shop');
    });
    this.el.btnInvite.addEventListener('click', () => {
      this.audio?.playButtonClick?.();
      this.engine.inviteFriends();
    });
    this.el.btnFavorite.addEventListener('click', () => {
      this.audio?.playButtonClick?.();
      this.engine.addToFavorites();
    });
    this.el.btnDaily.addEventListener('click', () => {
      this.audio?.playButtonClick?.();
      this.openModal('daily');
    });
    this.el.btnHelp.addEventListener('click', () => {
      this.audio?.playButtonClick?.();
      this.openModal('help');
    });
    this.el.btnMute.addEventListener('click', () => {
      this.engine.toggleMute();
    });

    // Language menu popover
    this.el.btnLang.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio?.playButtonClick?.();
      this.el.langMenu.classList.toggle('hidden');
    });
    document.addEventListener('click', (e) => {
      if (!this.el.langMenu.classList.contains('hidden') && !this.el.langMenu.contains(e.target)) {
        this.el.langMenu.classList.add('hidden');
      }
    });

    // Main gameplay buttons
    this.el.btnRoll.addEventListener('click', () => {
      if (this.state?.phase === 'reroll_chance' && this.state.rerollsLeft > 0) {
        this.engine.tacticalReroll();
      } else {
        this.engine.startRoll();
      }
    });
    this.el.btnCashOut.addEventListener('click', () => {
      this.engine.cashOut();
    });
    this.el.btnReroll.addEventListener('click', () => {
      this.engine.tacticalReroll();
    });
    this.el.btnRewardedReroll.addEventListener('click', () => {
      this.engine.rewardedExtraReroll();
    });

    // Bottom Nav tabs
    this.el.navTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.tab;
        this.audio?.playButtonClick?.();
        if (this.activeModal === target) {
          this.closeModal();
        } else {
          this.openModal(target);
        }
      });
    });

    // Modal close
    this.el.modalClose.addEventListener('click', () => {
      this.audio?.playButtonClick?.();
      this.closeModal();
    });
    this.el.modalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.el.modalBackdrop) {
        this.closeModal();
      }
    });

    // Bust Overlay
    this.el.btnBustRewarded.addEventListener('click', () => {
      this.engine.rescueWithRewarded();
    });
    this.el.btnBustShield.addEventListener('click', () => {
      this.engine.rescueWithShield();
    });
    this.el.btnBustAccept.addEventListener('click', () => {
      this.audio?.playButtonClick?.();
      this.engine.acceptBust();
    });

    // Cash Out Overlay
    this.el.btnCashoutDouble.addEventListener('click', () => {
      this.engine.rewardedDoubleCashOut();
    });
    this.el.btnCashoutShare.addEventListener('click', () => {
      this.engine.shareRunResult();
    });
    this.el.btnCashoutContinue.addEventListener('click', () => {
      this.audio?.playButtonClick?.();
      this.engine.dismissCashOut();
    });

    // Chest Reveal Claim
    this.el.btnChestClaim.addEventListener('click', () => {
      this.audio?.playButtonClick?.();
      this._closeChestOverlay();
      this.engine.dismissChestReveal();
    });

    // Keyboard shortcuts for Desktop power players (Space/Enter = Roll, Esc = Close modal)
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.activeModal) this.closeModal();
        if (!this.el.langMenu.classList.contains('hidden')) {
          this.el.langMenu.classList.add('hidden');
        }
      } else if (e.code === 'Space' && !this.activeModal && !this._hasOpenOverlay()) {
        e.preventDefault();
        if (this.state?.phase === 'reroll_chance' && this.state.rerollsLeft > 0) {
          this.engine.tacticalReroll();
        } else if (!this.el.btnRoll.disabled) {
          this.engine.startRoll();
        }
      }
    });
  }

  _hasOpenOverlay() {
    return (
      !this.el.overlayBust.classList.contains('hidden') ||
      !this.el.overlayCashOut.classList.contains('hidden') ||
      !this.el.overlayChest.classList.contains('hidden')
    );
  }

  // Subscribe to Engine events for juicy particle bursts, shakes, callouts & toasts
  handleEvent(evt) {
    if (!evt) return;
    const { type, payload = {} } = evt;

    switch (type) {
      case 'roll_start': {
        this._lastRollingMask = payload.rollingMask || [true, true, true, true, true];
        this._wasRolling = true;
        this.diceRenderer.startTumble(this._lastRollingMask);
        this.el.comboCallout.classList.add('hidden');
        break;
      }
      case 'combo_win': {
        const combo = payload.combo;
        const center = this.particles.getCenter(this.el.diceTray);
        const count = combo?.tier >= 6 ? 38 : combo?.tier >= 4 ? 26 : 18;
        this.particles.burstSparks(center.x, center.y, combo?.color || '#34d399', count);
        if (combo?.tier >= 7 || payload.isMaxStreak) {
          this.particles.burstCoins(center.x, center.y - 20, 32);
        }
        this._showComboCallout(combo, payload.gain);
        this._bumpPot();
        break;
      }
      case 'fever_start': {
        const center = this.particles.getCenter(this.el.potValue);
        this.particles.burstSparks(center.x, center.y, '#ffd166', 34);
        break;
      }
      case 'bust': {
        this._triggerScreenShake();
        const center = this.particles.getCenter(this.el.diceTray);
        this.particles.burstBust(center.x, center.y, 32);
        break;
      }
      case 'phoenix_save':
      case 'rescued': {
        const center = this.particles.getCenter(this.el.potValue);
        this.particles.burstSparks(center.x, center.y, '#38bdf8', 30);
        this._bumpPot();
        break;
      }
      case 'cash_out': {
        const center = this.particles.getCenter(this.el.btnCashOut);
        this.particles.burstCoins(center.x, center.y - 40, payload.isJackpot ? 60 : 40);
        break;
      }
      case 'double_cashout': {
        const center = this.particles.getCenter(this.el.cashoutAmount);
        this.particles.burstCoins(center.x, center.y, 52);
        break;
      }
      case 'chest_opened': {
        this._openChestRevealSequence(payload);
        break;
      }
      case 'relic_upgraded':
      case 'shop_purchased':
      case 'daily_claimed':
      case 'mission_claimed':
      case 'favorite_claimed': {
        const center = this.particles.getCenter(this.el.hudGold);
        this.particles.burstSparks(center.x, center.y + 30, '#f8d36f', 24);
        break;
      }
      case 'invite_rewarded': {
        const center = this.particles.getCenter(this.el.hudShields);
        this.particles.burstSparks(center.x, center.y + 30, '#38bdf8', 28);
        break;
      }
      case 'score_shared': {
        const center = this.particles.getCenter(this.el.btnCashoutShare);
        this.particles.burstCoins(center.x, center.y, 28);
        break;
      }
      case 'toast': {
        if (payload.key) {
          const isError =
            payload.key === 'toast_not_enough_gold' ||
            payload.key === 'toast_ad_unavailable' ||
            payload.key === 'toast_cooldown' ||
            payload.key === 'toast_max_relics' ||
            payload.key === 'toast_invite_cooldown' ||
            payload.key === 'toast_social_cancelled';
          this.showToast(t(payload.key, payload.params || {}), isError);
        }
        break;
      }
      default:
        break;
    }
  }

  render(state) {
    if (!state) return;
    const prev = this.state;
    this.state = state;

    // Document title, lang attribute & Fever Aura
    document.title = t('game_title');
    if (document.documentElement.lang !== state.lang) {
      document.documentElement.lang = state.lang;
    }
    this.el.app.dataset.fever = state.isFever ? 'true' : 'false';
    this.particles.setFeverMode(state.isFever);

    // 1. Top HUD
    this._animateGoldCounter(state.gold, !prev);
    this.el.hudShields.textContent = formatNum(state.shields);
    this.el.hudVipBadge.classList.toggle('hidden', !state.vip);
    this.el.dailyDot.classList.toggle('hidden', !state.canClaimDaily);
    this.el.langLabel.textContent = LANG_LABELS[state.lang] || state.lang.toUpperCase();
    this.el.muteIcon.textContent = state.muted ? '🔇' : '🔊';

    // VK / OK social viral HUD buttons
    const showViral = Boolean(state.supportsSocialViral);
    this.el.btnInvite.classList.toggle('hidden', !showViral);
    if (showViral) {
      this.el.btnInvite.title = t('invite_tooltip');
      this.el.btnInvite.setAttribute('aria-label', t('btn_invite'));
      this.el.btnInvite.disabled = state.adBusy;
      const inviteReady = Boolean(state.canInviteReward);
      this.el.inviteBadge.classList.toggle('hidden', !inviteReady);
      this.el.inviteDot.classList.toggle('hidden', !inviteReady);
    }

    const showFav = Boolean(state.supportsFavorites) && !state.favoriteClaimed;
    this.el.btnFavorite.classList.toggle('hidden', !showFav);
    if (showFav) {
      this.el.btnFavorite.title = t('favorite_tooltip');
      this.el.btnFavorite.setAttribute('aria-label', t('btn_favorite'));
      this.el.btnFavorite.disabled = state.adBusy;
    }

    this.el.langMenu.querySelectorAll('.lang-option').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lang === state.lang);
    });

    // 2. Multiplier Ladder & Target/Risk meta
    this._renderLadder(state);

    // 3. Center Stage (Fever, Pot, Hint, Dice, Tactical Rerolls)
    this.el.feverBanner.classList.toggle('hidden', !state.isFever);
    this.el.feverText.textContent = t('fever_banner');
    this.el.potLabel.textContent = t('unbanked_pot');
    this.el.potValue.textContent = formatNum(state.unbankedPot);

    const activeMult = state.streak > 0 ? STREAK_STEPS[state.streak - 1].mult : 1.0;
    const displayMult = state.isFever ? `${activeMult}×2` : `×${activeMult}`;
    this.el.runMultPill.textContent = displayMult;

    // Tutorial / first-time 1-line hint
    if (state.showTutorialHint && state.phase === 'idle') {
      this.el.ftueHint.textContent = t('tutorial_first_roll');
      this.el.ftueHint.classList.remove('hidden');
    } else if (state.showTutorialHint && state.phase === 'step_won' && state.nextStep) {
      this.el.ftueHint.textContent = t('tutorial_push_hint', { mult: state.nextStep.mult });
      this.el.ftueHint.classList.remove('hidden');
    } else {
      this.el.ftueHint.classList.add('hidden');
    }

    // Keep combo callout clean on idle/bust and live-translated on language switch
    if (state.phase === 'idle' || state.phase === 'busted' || state.phase === 'rolling') {
      this._activeCallout = null;
      this.el.comboCallout.classList.add('hidden');
    } else if (this._activeCallout?.combo && !this.el.comboCallout.classList.contains('hidden')) {
      this.el.comboName.textContent = `${this._activeCallout.combo.icon} ${t(`combo_${this._activeCallout.combo.id}`)}`;
    }

    // Sync Dice Renderer (smooth settle when coming out of 'rolling')
    const canLock =
      (state.phase === 'reroll_chance' || state.phase === 'step_won') &&
      (state.rerollsLeft > 0 || !state.usedRewardedRerollThisStep);

    this.diceRenderer.setSkin(state.activeSkin);

    if (this._wasRolling && state.phase !== 'rolling') {
      this._wasRolling = false;
      this.diceRenderer.settleDice({
        targetValues: state.dice,
        rollingMask: this._lastRollingMask,
        locked: state.locked,
        canLock,
        scoringIndices: state.phase === 'busted' ? [] : state.scoringIndices,
        scoringColor: state.lastCombo?.color || '#34d399',
        isBust: state.phase === 'busted',
        onStopDie: (idx) => this.audio?.playDiceTick?.(idx),
      });
    } else if (state.phase !== 'rolling') {
      this.diceRenderer.syncState({
        dice: state.dice,
        locked: state.locked,
        skinId: state.activeSkin,
        canLock,
        scoringIndices: state.phase === 'busted' || state.phase === 'idle' ? [] : state.scoringIndices,
        scoringColor: state.lastCombo?.color || '#34d399',
        isBust: state.phase === 'busted',
      });
    }

    // Tactical Reroll Controls
    this._renderRerollControls(state);

    // 4. Equipped Relics Bar
    this._renderEquippedRelics(state);

    // 5. Action Dock (ROLL / PUSH LUCK & CASH OUT)
    this._renderActionDock(state);

    // 6. Bottom Navigation labels & dots
    this._renderBottomNav(state);

    // 7. Overlays (Bust, Cash Out)
    this._renderOverlays(state);

    // 8. Refresh Open Modal if any
    if (this.activeModal) {
      this._renderModalContent();
    }
  }

  _renderLadder(state) {
    const targetStep =
      state.phase === 'rolling' || state.phase === 'reroll_chance'
        ? state.currentTargetStep
        : state.nextStep || STREAK_STEPS[STREAK_STEPS.length - 1];

    this._ladderNodes.forEach((node, idx) => {
      const stepNum = idx + 1;
      node.classList.toggle('passed', stepNum < state.streak);
      node.classList.toggle('active', stepNum === state.streak);
      node.classList.toggle(
        'next-target',
        stepNum === (targetStep?.step || 0) && stepNum !== state.streak
      );
    });

    const targetComboName = targetStep ? t(`combo_${targetStep.targetComboId}`) : '';
    const isSafe = !targetStep || targetStep.riskPct === 0;

    if (state.isMaxStreak && state.phase === 'step_won') {
      this.el.targetHint.innerHTML = `<strong>${t('jackpot_title')}</strong>`;
    } else if (isSafe) {
      this.el.targetHint.innerHTML = `${t('target_label')}: <strong>${targetComboName}</strong> (${t('safe_label')})`;
    } else {
      this.el.targetHint.innerHTML = `${t('target_label')}: <strong>${targetComboName}+</strong>`;
    }

    const risk = targetStep ? targetStep.riskPct : 0;
    this.el.riskLabel.textContent = t('risk_label');
    this.el.riskBarFill.style.width = `${risk}%`;
    this.el.riskPct.textContent = `${risk}%`;
    this.el.riskPct.classList.toggle('danger', risk >= 58);
  }

  _renderRerollControls(state) {
    const inTacticalPhase = state.phase === 'reroll_chance' || state.phase === 'step_won';
    const hasFreeReroll = inTacticalPhase && state.rerollsLeft > 0;
    const canRewardedReroll =
      inTacticalPhase && state.rerollsLeft === 0 && !state.usedRewardedRerollThisStep;

    if (state.phase === 'reroll_chance') {
      const targetName = t(`combo_${state.currentTargetStep.targetComboId}`);
      this.el.lockHint.textContent = t('reroll_needed', { combo: targetName });
    } else if (inTacticalPhase && (hasFreeReroll || canRewardedReroll)) {
      this.el.lockHint.textContent = t('lock_hint');
    } else {
      this.el.lockHint.textContent = '';
    }

    this.el.btnReroll.classList.toggle('hidden', !hasFreeReroll);
    this.el.btnReroll.disabled = state.adBusy || state.phase === 'rolling';
    this.el.btnRerollText.textContent = t('btn_reroll', { n: state.rerollsLeft }).replace(/\(\d+\)/, '').trim();
    this.el.rerollCountBadge.textContent = String(state.rerollsLeft);

    this.el.btnRewardedReroll.classList.toggle('hidden', !canRewardedReroll);
    this.el.btnRewardedReroll.disabled = state.adBusy || state.phase === 'rolling';
    this.el.btnRewardedRerollText.textContent = t('btn_rewarded_reroll').replace('🎬', '').trim();
  }

  _renderEquippedRelics(state) {
    this.el.equippedRelics.innerHTML = '';
    for (let i = 0; i < MAX_EQUIPPED_RELICS; i++) {
      const id = state.equippedRelics[i];
      const slot = document.createElement('button');
      slot.type = 'button';

      if (id && RELIC_BY_ID[id]) {
        const def = RELIC_BY_ID[id];
        const lvl = state.relicLevels[id] || 1;
        slot.className = `relic-slot filled rarity-${def.rarity}`;
        slot.innerHTML = `
          <span class="relic-slot-icon">${def.icon}</span>
          <span class="relic-slot-info">
            <span class="relic-slot-name">${t(`relic_${id}_name`)}</span>
            <span class="relic-slot-lvl">Lv.${lvl}/${def.maxLevel}</span>
          </span>
        `;
      } else {
        slot.className = 'relic-slot';
        slot.innerHTML = `
          <span class="relic-slot-icon">+</span>
          <span class="relic-slot-info">
            <span class="relic-slot-name">${t('empty_slot')}</span>
          </span>
        `;
      }

      slot.addEventListener('click', () => {
        this.audio?.playButtonClick?.();
        this.openModal('relics');
      });
      this.el.equippedRelics.appendChild(slot);
    }
  }

  _renderActionDock(state) {
    const busy = state.adBusy || state.phase === 'rolling';
    const canRoll = !busy && (state.phase === 'idle' || state.phase === 'step_won');

    if (state.phase === 'step_won' && state.isMaxStreak) {
      // Step 8 reached: claim Grand Jackpot!
      this.el.btnRollLabel.textContent = t('btn_claim_jackpot', {
        amount: formatNum(state.unbankedPot),
      });
      this.el.btnRollSub.textContent = '×60 MAX';
      this.el.btnRoll.classList.remove('danger-push');
      this.el.btnRoll.disabled = busy;
    } else if (state.phase === 'step_won' && state.nextStep) {
      this.el.btnRollLabel.textContent = t('btn_push_luck', { mult: state.nextStep.mult });
      this.el.btnRollSub.textContent = `${t('target_label')}: ${t(`combo_${state.nextStep.targetComboId}`)}+`;
      this.el.btnRoll.classList.toggle('danger-push', state.nextStep.riskPct >= 58);
      this.el.btnRoll.disabled = !canRoll;
    } else if (state.phase === 'reroll_chance') {
      this.el.btnRollLabel.textContent = t('btn_reroll', { n: state.rerollsLeft });
      this.el.btnRollSub.textContent = `${t('target_label')}: ${t(`combo_${state.currentTargetStep.targetComboId}`)}+`;
      this.el.btnRoll.classList.remove('danger-push');
      this.el.btnRoll.disabled = busy || state.rerollsLeft <= 0;
    } else {
      this.el.btnRollLabel.textContent = t('btn_roll_start');
      this.el.btnRollSub.textContent = `${t('safe_label')} • x1.0`;
      this.el.btnRoll.classList.remove('danger-push');
      this.el.btnRoll.disabled = !canRoll;
    }

    const canCashOut = !busy && state.unbankedPot > 0 && state.phase !== 'busted' && state.phase !== 'cashed_out';
    this.el.btnCashOut.disabled = !canCashOut;
    this.el.btnCashOut.classList.toggle('ready-pulse', canCashOut && state.streak >= 2);
    this.el.btnCashOutLabel.textContent = t('btn_cash_out', { amount: '' }).trim();
    this.el.btnCashOutSub.textContent = `◈ ${formatNum(state.unbankedPot)}`;
  }

  _renderBottomNav(state) {
    const keyMap = {
      relics: 'tab_relics',
      chests: 'tab_chests',
      shop: 'tab_shop',
      missions: 'tab_missions',
      leaderboard: 'tab_top',
    };

    this.el.navTabs.forEach((tab) => {
      const id = tab.dataset.tab;
      tab.classList.toggle('active', this.activeModal === id);
      const labelEl = tab.querySelector('.nav-label');
      if (labelEl && keyMap[id]) {
        labelEl.textContent = t(keyMap[id]);
      }
    });

    const hasFreeChest = CHESTS.some(
      (c) => c.allowRewarded && Date.now() >= (state.chestCooldowns[c.id] || 0)
    );
    this.el.navChestsDot.classList.toggle('hidden', !hasFreeChest);
    this.el.navMissionsDot.classList.toggle('hidden', state.claimableMissionCount <= 0);
  }

  _renderOverlays(state) {
    // 1. Bust Overlay
    const showBust = state.phase === 'busted';
    this.el.overlayBust.classList.toggle('hidden', !showBust);
    if (showBust) {
      const targetCombo = t(`combo_${state.currentTargetStep.targetComboId}`);
      this.el.bustTitle.textContent = t('bust_title');
      this.el.bustDesc.textContent = t('bust_sub', { combo: targetCombo });
      this.el.bustPotAmount.textContent = formatNum(state.lastBustPot);

      const canRewarded = !state.rescuedThisRun;
      this.el.btnBustRewarded.classList.toggle('hidden', !canRewarded);
      this.el.btnBustRewarded.disabled = state.adBusy;
      this.el.btnBustRewardedText.textContent = t('btn_save_pot_ad').replace('🎬', '').trim();

      this.el.btnBustShield.classList.toggle('hidden', state.shields <= 0);
      this.el.btnBustShield.disabled = state.adBusy;
      this.el.btnBustShieldText.textContent = t('btn_use_shield', { n: state.shields })
        .replace('🛡️', '')
        .trim();

      this.el.btnBustAccept.textContent = t('btn_accept_loss');
      this.el.btnBustAccept.disabled = state.adBusy;
    }

    // 2. Cash Out Celebration Overlay
    const showCashOut = state.phase === 'cashed_out';
    this.el.overlayCashOut.classList.toggle('hidden', !showCashOut);
    if (showCashOut) {
      const isJackpot = state.isMaxStreak;
      this.el.cashoutTitle.textContent = isJackpot ? t('jackpot_title') : t('cashout_title');
      const total = state.doubleClaimed ? state.lastCashOutAmount * 2 : state.lastCashOutAmount;
      this.el.cashoutAmount.textContent = `+${formatNum(total)}`;
      this.el.cashoutSub.textContent = state.doubleClaimed
        ? t('cashout_doubled', { amount: formatNum(total) })
        : t('cashout_banked', { amount: formatNum(total) });

      this.el.btnCashoutDouble.classList.toggle('hidden', state.doubleClaimed);
      this.el.btnCashoutDouble.disabled = state.adBusy;
      this.el.btnCashoutDoubleText.textContent = t('btn_double_ad').replace('🎬', '').trim();

      const showShare = Boolean(state.supportsSocialViral);
      this.el.btnCashoutShare.classList.toggle('hidden', !showShare);
      if (showShare) {
        const shared = Boolean(state.sharedThisCashOut);
        this.el.btnCashoutShare.disabled = state.adBusy || shared;
        this.el.btnCashoutShare.classList.toggle('is-shared', shared);
        this.el.btnCashoutShareText.textContent = shared ? t('btn_shared') : t('btn_share_run');
      }

      this.el.btnCashoutContinue.textContent = t('btn_continue');
      this.el.btnCashoutContinue.disabled = state.adBusy;
    }
  }

  _openChestRevealSequence(reward) {
    if (this._chestRevealTimer) clearTimeout(this._chestRevealTimer);
    this._chestModalActive = true;

    const chest = CHEST_BY_ID[reward.chestId] || CHESTS[0];
    const rarityColor = RARITY_COLORS[reward.rarity] || '#f8d36f';

    this.el.overlayChest.classList.remove('hidden');
    this.el.chestStageVisual.className = 'chest-stage-visual shaking';
    this.el.chestBurstRing.style.background = `radial-gradient(circle, ${rarityColor}88 0%, transparent 70%)`;
    this.el.chestIconDisplay.textContent = chest.icon;
    this.el.chestRarityBadge.classList.add('hidden');
    this.el.chestRevealTitle.textContent = t(`chest_${chest.id}_name`);
    this.el.chestRevealDesc.textContent = '...';
    this.el.btnChestClaim.classList.add('hidden');

    this._chestRevealTimer = setTimeout(() => {
      this._chestRevealTimer = null;
      this.el.chestStageVisual.className = 'chest-stage-visual revealed';
      this.el.chestRarityBadge.className = `rarity-badge rarity-${reward.rarity}`;
      this.el.chestRarityBadge.textContent = t(`rarity_${reward.rarity}`);
      this.el.chestRevealTitle.textContent = t('chest_reveal_title');

      let icon = '💰';
      let desc = '';
      if (reward.type === 'skin') {
        icon = '🎲';
        desc = t('chest_new_skin', { name: t(`skin_${reward.skinId}`) });
      } else if (reward.type === 'relic_new') {
        const def = RELIC_BY_ID[reward.relicId];
        icon = def?.icon || '🧿';
        desc = t('chest_new_relic', { name: t(`relic_${reward.relicId}_name`) });
      } else if (reward.type === 'relic_upgrade') {
        const def = RELIC_BY_ID[reward.relicId];
        icon = def?.icon || '🧿';
        desc = t('chest_relic_upgrade', {
          name: t(`relic_${reward.relicId}_name`),
          lvl: reward.newLevel,
        });
      } else if (reward.type === 'shields') {
        icon = '🛡️';
        desc = t('chest_shields_prize', {
          amount: reward.amount,
          gold: formatNum(reward.gold),
        });
      } else {
        icon = '💰';
        desc = t('chest_gold_prize', { amount: formatNum(reward.amount) });
      }

      this.el.chestIconDisplay.textContent = icon;
      this.el.chestRevealDesc.textContent = desc;
      this.el.btnChestClaim.textContent = t('btn_claim');
      this.el.btnChestClaim.classList.remove('hidden');

      const center = this.particles.getCenter(this.el.chestStageVisual);
      this.particles.burstMythic(center.x, center.y, rarityColor, reward.rarity === 'mythic' ? 64 : 44);
    }, 520);
  }

  _closeChestOverlay() {
    if (this._chestRevealTimer) {
      clearTimeout(this._chestRevealTimer);
      this._chestRevealTimer = null;
    }
    this._chestModalActive = false;
    this.el.overlayChest.classList.add('hidden');
  }

  // ========================================================================
  // Modal Drawer System
  // ========================================================================

  openModal(name) {
    const wasClosed = !this.activeModal;
    this.activeModal = name;
    this.el.modalBackdrop.classList.remove('hidden');
    if (wasClosed && (this.state?.phase === 'step_won' || this.state?.phase === 'reroll_chance')) {
      this.engine.sdk?.gameplayStop?.();
    }
    if (name === 'leaderboard') {
      this.engine.refreshLeaderboard().catch(() => {});
    }
    this._stopCooldownTicker();
    if (name === 'chests') {
      this._cooldownTicker = setInterval(() => {
        if (this.activeModal === 'chests' && this.chestsSubTab === 'chests') {
          this._renderModalContent();
        }
      }, 1000);
    }
    this._renderModalContent();
    if (this.state) this._renderBottomNav(this.state);
  }

  closeModal() {
    const wasOpen = Boolean(this.activeModal);
    this.activeModal = null;
    this._stopCooldownTicker();
    this.el.modalBackdrop.classList.add('hidden');
    if (wasOpen && (this.state?.phase === 'step_won' || this.state?.phase === 'reroll_chance')) {
      this.engine.sdk?.gameplayStart?.();
    }
    if (this.state) this._renderBottomNav(this.state);
  }

  _stopCooldownTicker() {
    if (this._cooldownTicker) {
      clearInterval(this._cooldownTicker);
      this._cooldownTicker = null;
    }
  }

  _renderModalContent() {
    if (!this.state || !this.activeModal) return;
    const body = this.el.modalBody;
    body.innerHTML = '';

    switch (this.activeModal) {
      case 'relics':
        this.el.modalTitle.textContent = t('relics_title');
        this._renderRelicsModal(body, this.state);
        break;
      case 'chests':
        this.el.modalTitle.textContent = t('chests_title');
        this._renderChestsAndSkinsModal(body, this.state);
        break;
      case 'shop': {
        if (this.state.supportsPaidIAP) {
          const curLabel = this._getCurrencyLabel(this.state.currencyCode);
          this.el.modalTitle.textContent = `${t('shop_title')} (${curLabel})`;
        } else {
          this.el.modalTitle.textContent = t('shop_title');
        }
        this._renderShopModal(body, this.state);
        break;
      }
      case 'missions':
        this.el.modalTitle.textContent = t('missions_title');
        this._renderMissionsModal(body, this.state);
        break;
      case 'leaderboard':
        this.el.modalTitle.textContent = t('top_title');
        this._renderLeaderboardModal(body, this.state);
        break;
      case 'daily':
        this.el.modalTitle.textContent = t('daily_title');
        this._renderDailyModal(body, this.state);
        break;
      case 'help':
        this.el.modalTitle.textContent = t('help_title');
        this._renderHelpModal(body);
        break;
      default:
        break;
    }
  }

  _renderRelicsModal(body, state) {
    const summary = document.createElement('div');
    summary.className = 'item-desc';
    summary.textContent = t('equipped_bar_title', { n: state.equippedRelics.length });
    body.appendChild(summary);

    const grid = document.createElement('div');
    grid.className = 'card-grid';

    RELICS.forEach((def) => {
      const lvl = state.relicLevels[def.id] || 0;
      const isEquipped = state.equippedRelics.includes(def.id);
      const cost = this.engine.getRelicUpgradeCost(def.id);
      const isMax = cost === null;
      const displayVal = Number((def.valuePerLevel * Math.max(1, lvl)).toFixed(2));

      const card = document.createElement('div');
      card.className = `item-card rarity-${def.rarity}` + (isEquipped ? ' equipped' : '');
      card.innerHTML = `
        <div class="item-card-top">
          <div class="item-icon-box">${def.icon}</div>
          <div style="flex:1;min-width:0;">
            <div class="item-title-row">
              <span class="item-name">${t(`relic_${def.id}_name`)}</span>
              <span class="rarity-badge rarity-${def.rarity}">${t(`rarity_${def.rarity}`)}</span>
            </div>
            <div class="item-desc">${t(`relic_${def.id}_desc`, { v: displayVal })}</div>
            <div class="relic-slot-lvl" style="margin-top:4px;">Lv.${lvl}/${def.maxLevel}</div>
          </div>
        </div>
        <div class="item-actions"></div>
      `;

      const actions = card.querySelector('.item-actions');

      if (lvl > 0) {
        const eqBtn = document.createElement('button');
        eqBtn.type = 'button';
        eqBtn.className = `btn-card ${isEquipped ? 'equipped-btn' : 'secondary'}`;
        eqBtn.textContent = isEquipped ? t('btn_unequip') : t('btn_equip');
        eqBtn.addEventListener('click', () => this.engine.toggleEquipRelic(def.id));
        actions.appendChild(eqBtn);
      }

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'btn-card';
      if (isMax) {
        upBtn.textContent = t('btn_max');
        upBtn.disabled = true;
      } else {
        upBtn.textContent =
          lvl === 0
            ? t('btn_buy', { price: `◈ ${formatNum(cost)}` })
            : t('btn_upgrade', { price: `◈ ${formatNum(cost)}` });
        upBtn.disabled = state.gold < cost;
        upBtn.addEventListener('click', () => this.engine.buyOrUpgradeRelic(def.id));
      }
      actions.appendChild(upBtn);

      grid.appendChild(card);
    });

    body.appendChild(grid);
  }

  _renderChestsAndSkinsModal(body, state) {
    // Sub-tabs: Chests | Skins
    const subtabs = document.createElement('div');
    subtabs.className = 'modal-subtabs';

    const btnC = document.createElement('button');
    btnC.type = 'button';
    btnC.className = `subtab-btn ${this.chestsSubTab === 'chests' ? 'active' : ''}`;
    btnC.textContent = `🧰 ${t('tab_chests')}`;
    btnC.addEventListener('click', () => {
      this.audio?.playButtonClick?.();
      this.chestsSubTab = 'chests';
      this._renderModalContent();
    });

    const btnS = document.createElement('button');
    btnS.type = 'button';
    btnS.className = `subtab-btn ${this.chestsSubTab === 'skins' ? 'active' : ''}`;
    btnS.textContent = `🎲 ${t('skins_section_title')}`;
    btnS.addEventListener('click', () => {
      this.audio?.playButtonClick?.();
      this.chestsSubTab = 'skins';
      this._renderModalContent();
    });

    subtabs.append(btnC, btnS);
    body.appendChild(subtabs);

    if (this.chestsSubTab === 'chests') {
      const list = document.createElement('div');
      list.style.display = 'flex';
      list.style.flexDirection = 'column';
      list.style.gap = '10px';

      CHESTS.forEach((chest) => {
        const unlockAt = state.chestCooldowns[chest.id] || 0;
        const remainMs = Math.max(0, unlockAt - Date.now());
        const onCooldown = remainMs > 0;

        // Build transparent 100%-sum odds chips (Yandex moderation required)
        const oddsChips = chest.odds
          .filter((o) => o.chance > 0)
          .map(
            (o) =>
              `<span class="odds-chip rarity-${o.rarity}">${t(`rarity_${o.rarity}`)}: ${o.chance}%</span>`
          )
          .join('');

        const card = document.createElement('div');
        card.className = `item-card ${chest.id === 'arcane' ? 'rarity-epic' : chest.id === 'gilded' ? 'rarity-mythic' : ''}`;
        card.innerHTML = `
          <div class="item-card-top">
            <div class="item-icon-box" style="border-color:${chest.accent};">${chest.icon}</div>
            <div style="flex:1;min-width:0;">
              <div class="item-name">${t(`chest_${chest.id}_name`)}</div>
              <div class="item-desc">${t(`chest_${chest.id}_desc`)}</div>
            </div>
          </div>
          <div class="odds-list">
            <span style="font-size:11px;color:var(--text-muted);width:100%;margin-bottom:2px;">${t('chest_odds_title')}</span>
            ${oddsChips}
          </div>
          <div class="item-actions"></div>
        `;

        const actions = card.querySelector('.item-actions');

        const goldBtn = document.createElement('button');
        goldBtn.type = 'button';
        goldBtn.className = 'btn-card';
        goldBtn.textContent = t('btn_open_gold', { price: `◈ ${formatNum(chest.goldCost)}` });
        goldBtn.disabled = state.adBusy || state.gold < chest.goldCost;
        goldBtn.addEventListener('click', () => this.engine.openChest(chest.id, false));
        actions.appendChild(goldBtn);

        if (chest.allowRewarded) {
          const adBtn = document.createElement('button');
          adBtn.type = 'button';
          adBtn.className = 'btn-card rewarded-btn';
          adBtn.textContent = onCooldown
            ? t('cooldown_wait', { time: formatCooldown(remainMs) })
            : t('btn_open_ad');
          adBtn.disabled = state.adBusy || onCooldown;
          adBtn.addEventListener('click', () => this.engine.openChest(chest.id, true));
          actions.appendChild(adBtn);
        }

        list.appendChild(card);
      });

      body.appendChild(list);
    } else {
      const grid = document.createElement('div');
      grid.className = 'card-grid';

      DICE_SKINS.forEach((skin) => {
        const owned = state.ownedSkins.includes(skin.id);
        const active = state.activeSkin === skin.id;
        const pal = SKIN_PALETTES[skin.id] || SKIN_PALETTES.emerald;

        const card = document.createElement('div');
        card.className = `item-card rarity-${skin.rarity}` + (active ? ' equipped' : '');
        card.innerHTML = `
          <div class="item-card-top">
            <div class="skin-swatch" style="background:linear-gradient(135deg,${pal.bodyTop},${pal.bodyBot});border:2px solid ${pal.rim};color:${pal.pip};">⚅</div>
            <div style="flex:1;min-width:0;">
              <div class="item-title-row">
                <span class="item-name">${t(`skin_${skin.id}`)}</span>
                <span class="rarity-badge rarity-${skin.rarity}">${t(`rarity_${skin.rarity}`)}</span>
              </div>
              <div class="item-desc">${owned ? (active ? t('btn_selected') : t('btn_owned')) : `◈ ${formatNum(skin.cost)}`}</div>
            </div>
          </div>
          <div class="item-actions"></div>
        `;

        const actions = card.querySelector('.item-actions');
        const btn = document.createElement('button');
        btn.type = 'button';
        if (active) {
          btn.className = 'btn-card equipped-btn';
          btn.textContent = t('btn_selected');
          btn.disabled = true;
        } else if (owned) {
          btn.className = 'btn-card secondary';
          btn.textContent = t('btn_select');
          btn.addEventListener('click', () => this.engine.selectSkin(skin.id));
        } else {
          btn.className = 'btn-card';
          btn.textContent = t('btn_buy', { price: `◈ ${formatNum(skin.cost)}` });
          btn.disabled = state.gold < skin.cost;
          btn.addEventListener('click', () => this.engine.buySkin(skin.id));
        }
        actions.appendChild(btn);
        grid.appendChild(card);
      });

      body.appendChild(grid);
    }
  }

  _getCurrencyLabel(currencyCode) {
    if (currencyCode === 'VK_VOTES') return t('currency_vk_votes');
    if (currencyCode === 'OK') return t('currency_ok');
    return t('currency_yan');
  }

  _formatProductPrice(prod, state) {
    if (prod.priceLabel) return prod.priceLabel;
    const code = prod.currencyCode || state.currencyCode || 'YAN';
    const amount =
      prod.platformPrice ??
      (code === 'VK_VOTES' ? prod.vkPrice : code === 'OK' ? prod.okPrice : prod.yansPrice);
    return `${amount} ${this._getCurrencyLabel(code)}`;
  }

  _renderShopModal(body, state) {
    const note = document.createElement('div');
    note.className = 'item-desc';
    note.textContent = state.vip
      ? `👑 ${t('vip_active')}`
      : state.noAds
        ? `✓ ${t('no_ads_active')}`
        : state.supportsPaidIAP
          ? t('shop_yans_note')
          : t('chests_subtitle');
    body.appendChild(note);

    const grid = document.createElement('div');
    grid.className = 'card-grid';

    state.shopCatalog.forEach((prod) => {
      const alreadyOwned = prod.permanent && state.purchasedProducts.includes(prod.id);
      const badgeMarkup = prod.badge
        ? `<span class="rarity-badge rarity-mythic">${t(`badge_${prod.badge}`)}</span>`
        : '';

      const rewardDescParts = [];
      if (!state.supportsPaidIAP) {
        const r = prod.reward || {};
        if (r.gold) rewardDescParts.push(`+${formatNum(r.gold)} ◈`);
        if (r.shields) rewardDescParts.push(`+${r.shields} 🛡️`);
        if (r.skinId) rewardDescParts.push(t(`skin_${r.skinId}`));
        if (r.vip) rewardDescParts.push(t('vip_active'));
      }
      const descText =
        !state.supportsPaidIAP && rewardDescParts.length > 0
          ? rewardDescParts.join(' • ')
          : t(`shop_${prod.id}_desc`);

      const card = document.createElement('div');
      card.className = `item-card ${prod.badge === 'vip' || prod.badge === 'best_value' ? 'rarity-mythic' : ''}`;
      card.innerHTML = `
        <div class="item-card-top">
          <div class="item-icon-box">${prod.icon}</div>
          <div style="flex:1;min-width:0;">
            <div class="item-title-row">
              <span class="item-name">${t(`shop_${prod.id}_name`)}</span>
              ${badgeMarkup}
            </div>
            <div class="item-desc">${descText}</div>
          </div>
        </div>
        <div class="item-actions"></div>
      `;

      const actions = card.querySelector('.item-actions');
      const btn = document.createElement('button');
      btn.type = 'button';
      if (alreadyOwned) {
        btn.className = 'btn-card equipped-btn';
        btn.textContent = t('btn_owned');
        btn.disabled = true;
      } else if (!state.supportsPaidIAP && prod.adFreeMode === 'rewarded') {
        btn.className = 'btn-card rewarded-btn';
        btn.textContent = t('btn_open_ad');
        btn.disabled = state.adBusy;
        btn.addEventListener('click', () => this.engine.buyShopProduct(prod.id));
      } else if (!state.supportsPaidIAP && prod.adFreeMode === 'gold') {
        btn.className = 'btn-card';
        btn.textContent = `◈ ${formatNum(prod.goldPrice)}`;
        btn.disabled = state.adBusy || state.gold < prod.goldPrice;
        btn.addEventListener('click', () => this.engine.buyShopProduct(prod.id));
      } else {
        btn.className = 'btn-card';
        btn.textContent = this._formatProductPrice(prod, state);
        btn.disabled = state.adBusy;
        btn.addEventListener('click', () => this.engine.buyShopProduct(prod.id));
      }
      actions.appendChild(btn);
      grid.appendChild(card);
    });

    body.appendChild(grid);
  }

  _renderMissionsModal(body, state) {
    const list = document.createElement('div');
    list.style.display = 'flex';
    list.style.flexDirection = 'column';
    list.style.gap = '9px';

    state.missions.forEach((m) => {
      const pct = Math.min(100, Math.round((m.progress / Math.max(1, m.target)) * 100));
      const rewardParts = [`◈ ${formatNum(m.rewardGold)}`];
      if (m.rewardShields > 0) rewardParts.push(`🛡️ ${m.rewardShields}`);

      const card = document.createElement('div');
      card.className = `item-card ${m.claimable ? 'rarity-mythic' : ''}`;
      card.innerHTML = `
        <div class="item-card-top">
          <div class="item-icon-box">${m.icon}</div>
          <div style="flex:1;min-width:0;">
            <div class="item-title-row">
              <span class="item-name">${t(`mission_${m.id}`, { target: formatNum(m.target) })}</span>
              <span class="relic-slot-lvl">${rewardParts.join(' + ')}</span>
            </div>
            <div class="item-desc" style="margin:4px 0 6px;">${formatNum(m.progress)} / ${formatNum(m.target)}</div>
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          </div>
        </div>
        <div class="item-actions"></div>
      `;

      const actions = card.querySelector('.item-actions');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = m.claimable ? 'btn-card' : 'btn-card secondary';
      btn.textContent = m.claimable ? t('btn_claim') : `${pct}%`;
      btn.disabled = !m.claimable;
      btn.addEventListener('click', () => this.engine.claimMission(m.id));
      actions.appendChild(btn);
      list.appendChild(card);
    });

    body.appendChild(list);
  }

  _renderLeaderboardModal(body, state) {
    const header = document.createElement('div');
    header.className = 'item-title-row';
    header.style.padding = '2px 4px 6px';
    header.innerHTML = `
      <span class="item-desc">${t('top_best_run', { score: `◈ ${formatNum(state.stats.bestRun)}` })}</span>
      <span class="relic-slot-lvl">${
        state.leaderboard.playerRank
          ? t('top_your_rank', { rank: state.leaderboard.playerRank })
          : ''
      }</span>
    `;
    body.appendChild(header);

    const list = document.createElement('div');
    list.style.display = 'flex';
    list.style.flexDirection = 'column';
    list.style.gap = '6px';

    if (state.leaderboard.loading && state.leaderboard.entries.length === 0) {
      const loading = document.createElement('div');
      loading.className = 'item-desc';
      loading.textContent = '...';
      list.appendChild(loading);
    } else {
      state.leaderboard.entries.forEach((entry) => {
        const row = document.createElement('div');
        row.className = `lb-row ${entry.isPlayer ? 'is-me' : ''}`;
        const medal = entry.rank === 1 ? '🥇' : entry.rank === 2 ? '🥈' : entry.rank === 3 ? '🥉' : `#${entry.rank}`;
        const name = entry.isPlayer ? t('top_player_you') : entry.name;
        row.innerHTML = `
          <span class="lb-rank">${medal}</span>
          <span class="lb-name">${escapeHtml(name)}</span>
          <span class="lb-score">◈ ${formatNum(entry.score)}</span>
        `;
        list.appendChild(row);
      });
    }

    body.appendChild(list);
  }

  _renderDailyModal(body, state) {
    const len = DAILY_REWARDS.length;
    const claimedCount = state.canClaimDaily
      ? state.dailyStreak % len
      : state.dailyStreak > 0
        ? ((state.dailyStreak - 1) % len) + 1
        : 0;
    const currentIdx = state.dailyStreak % len;
    const grid = document.createElement('div');
    grid.className = 'daily-grid';

    DAILY_REWARDS.forEach((d, idx) => {
      const claimed = idx < claimedCount;
      const isCurrent = idx === currentIdx && state.canClaimDaily;
      const card = document.createElement('div');
      card.className = `daily-card ${d.day === 7 ? 'day-7' : ''} ${claimed ? 'claimed' : ''} ${isCurrent ? 'current' : ''}`;
      card.innerHTML = `
        <span style="font-size:11px;color:var(--text-muted);font-weight:700;">${t('daily_day', { d: d.day })}</span>
        <span style="font-size:24px;">${d.icon}</span>
        <span style="font-size:12px;font-weight:800;color:var(--gold-highlight);">◈ ${formatNum(d.gold)}</span>
        ${d.shields > 0 ? `<span style="font-size:11px;color:#93c5fd;font-weight:700;">+🛡️ ${d.shields}</span>` : ''}
      `;
      grid.appendChild(card);
    });

    body.appendChild(grid);

    const claimBtn = document.createElement('button');
    claimBtn.type = 'button';
    claimBtn.className = 'cta-btn cta-roll';
    claimBtn.style.marginTop = '8px';
    claimBtn.disabled = !state.canClaimDaily;
    claimBtn.textContent = state.canClaimDaily ? t('daily_ready') : t('daily_tomorrow');
    claimBtn.addEventListener('click', () => this.engine.claimDailyReward());
    body.appendChild(claimBtn);
  }

  _renderHelpModal(body) {
    const rules = document.createElement('div');
    rules.className = 'item-card';
    rules.innerHTML = `
      <div class="item-desc" style="color:var(--text-ivory);">${t('help_rule_1')}</div>
      <div class="item-desc" style="color:var(--text-ivory);">${t('help_rule_2')}</div>
      <div class="item-desc" style="color:var(--text-ivory);">${t('help_rule_3')}</div>
    `;
    body.appendChild(rules);

    const title = document.createElement('div');
    title.className = 'item-name';
    title.style.marginTop = '4px';
    title.textContent = t('help_combos_title');
    body.appendChild(title);

    const list = document.createElement('div');
    list.style.display = 'flex';
    list.style.flexDirection = 'column';
    list.style.gap = '5px';

    COMBOS.forEach((c) => {
      const row = document.createElement('div');
      row.className = 'combo-row';
      row.innerHTML = `
        <span><span style="margin-right:6px;">${c.icon}</span><strong style="color:${c.color};">${t(`combo_${c.id}`)}</strong></span>
        <span style="font-family:var(--font-numeric);font-weight:800;color:var(--gold-highlight);">◈ ${c.baseGold} • ×${c.multBonus}</span>
      `;
      list.appendChild(row);
    });

    body.appendChild(list);
  }

  // ========================================================================
  // Micro-Juice Helpers
  // ========================================================================

  _animateGoldCounter(target, immediate = false) {
    if (immediate || Math.abs(target - this._displayedGold) < 2) {
      this._displayedGold = target;
      this.el.hudGold.textContent = formatNum(target);
      return;
    }
    if (this._goldAnimRaf) cancelAnimationFrame(this._goldAnimRaf);
    const startVal = this._displayedGold;
    const startTime = performance.now();
    const duration = 360;

    const step = (now) => {
      const p = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - p, 3);
      this._displayedGold = Math.round(startVal + (target - startVal) * ease);
      this.el.hudGold.textContent = formatNum(this._displayedGold);
      if (p < 1) {
        this._goldAnimRaf = requestAnimationFrame(step);
      } else {
        this._goldAnimRaf = null;
      }
    };
    this._goldAnimRaf = requestAnimationFrame(step);
  }

  _bumpPot() {
    this.el.potValue.classList.remove('bump');
    void this.el.potValue.offsetWidth;
    this.el.potValue.classList.add('bump');
  }

  _triggerScreenShake() {
    this.el.app.classList.remove('screen-shake');
    void this.el.app.offsetWidth;
    this.el.app.classList.add('screen-shake');
  }

  _showComboCallout(combo, gain) {
    if (!combo) return;
    if (this._calloutHideTimer) clearTimeout(this._calloutHideTimer);
    this._activeCallout = { combo, gain };
    this.el.comboName.textContent = `${combo.icon} ${t(`combo_${combo.id}`)}`;
    this.el.comboName.style.color = combo.color || 'var(--gold-highlight)';
    this.el.comboGain.textContent = gain > 0 ? `+${formatNum(gain)}` : '';
    this.el.comboCallout.style.borderColor = combo.color || 'var(--gold-primary)';
    this.el.comboCallout.classList.remove('hidden', 'pop');
    void this.el.comboCallout.offsetWidth;
    this.el.comboCallout.classList.add('pop');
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
    }, 2300);
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
