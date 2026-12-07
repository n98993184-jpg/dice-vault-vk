// Dice Vault: Royal Run — Core Push-Your-Luck Roguelike Game Engine
// Pure ES module, zero external deps. Drives dice math, relics, Fever Mode, economy, ads pacing & cloud saves.

import {
  COMBO_BY_ID,
  STREAK_STEPS,
  RELICS,
  RELIC_BY_ID,
  DICE_SKINS,
  SKIN_BY_ID,
  CHEST_BY_ID,
  SHOP_PRODUCTS,
  SHOP_PRODUCT_BY_ID,
  DAILY_REWARDS,
  MISSIONS,
  MISSION_BY_ID,
  MAX_EQUIPPED_RELICS,
  FEVER_STREAK_THRESHOLD,
  INTERSTITIAL_RUN_CADENCE,
  INVITE_REWARD_GOLD,
  INVITE_REWARD_SHIELDS,
  INVITE_COOLDOWN_MS,
  SHARE_REWARD_GOLD,
  FAVORITE_REWARD_GOLD,
} from './gameData.js';
import { setLang, getLang, t } from './i18n.js';

const ROLL_ANIM_MS = 480;

/**
 * Pure combo evaluator for 5 dice (values 1..6).
 * Returns { combo, scoringIndices, sum, sixesCount }.
 */
export function evaluateDice(dice) {
  const counts = new Map();
  let sum = 0;
  let sixesCount = 0;

  for (let i = 0; i < dice.length; i++) {
    const val = dice[i];
    sum += val;
    if (val === 6) sixesCount++;
    if (!counts.has(val)) counts.set(val, []);
    counts.get(val).push(i);
  }

  const groups = [...counts.entries()].sort((a, b) => {
    if (b[1].length !== a[1].length) return b[1].length - a[1].length;
    return b[0] - a[0];
  });

  const allIndices = [0, 1, 2, 3, 4];

  // Five of a kind
  if (groups[0][1].length === 5) {
    return { combo: COMBO_BY_ID.five_kind, scoringIndices: allIndices, sum, sixesCount };
  }

  // Four of a kind
  if (groups[0][1].length === 4) {
    return { combo: COMBO_BY_ID.four_kind, scoringIndices: [...groups[0][1]], sum, sixesCount };
  }

  // Full House (3 + 2)
  if (groups[0][1].length === 3 && groups[1] && groups[1][1].length === 2) {
    return { combo: COMBO_BY_ID.full_house, scoringIndices: allIndices, sum, sixesCount };
  }

  // Big Straight (1-2-3-4-5 or 2-3-4-5-6)
  const uniqueSorted = [...counts.keys()].sort((a, b) => a - b);
  if (
    uniqueSorted.length === 5 &&
    ((uniqueSorted[0] === 1 && uniqueSorted[4] === 5) ||
      (uniqueSorted[0] === 2 && uniqueSorted[4] === 6))
  ) {
    return { combo: COMBO_BY_ID.big_straight, scoringIndices: allIndices, sum, sixesCount };
  }

  // Small Straight (any 4 consecutive values)
  const smallTargets = [
    [1, 2, 3, 4],
    [2, 3, 4, 5],
    [3, 4, 5, 6],
  ];
  for (const seq of smallTargets) {
    if (seq.every((v) => counts.has(v))) {
      const indices = seq.map((v) => counts.get(v)[0]);
      return { combo: COMBO_BY_ID.small_straight, scoringIndices: indices, sum, sixesCount };
    }
  }

  // Three of a kind
  if (groups[0][1].length === 3) {
    return { combo: COMBO_BY_ID.three_kind, scoringIndices: [...groups[0][1]], sum, sixesCount };
  }

  // Two pair
  if (groups[0][1].length === 2 && groups[1] && groups[1][1].length === 2) {
    return {
      combo: COMBO_BY_ID.two_pair,
      scoringIndices: [...groups[0][1], ...groups[1][1]],
      sum,
      sixesCount,
    };
  }

  // One pair
  if (groups[0][1].length === 2) {
    return { combo: COMBO_BY_ID.one_pair, scoringIndices: [...groups[0][1]], sum, sixesCount };
  }

  // High Sum (fallback — always wins Step 1)
  return { combo: COMBO_BY_ID.high_sum, scoringIndices: allIndices, sum, sixesCount };
}

function randomDie() {
  return Math.floor(Math.random() * 6) + 1;
}

function getTodayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function rollWeightedRarity(odds) {
  const total = odds.reduce((acc, o) => acc + o.chance, 0);
  let r = Math.random() * total;
  for (const entry of odds) {
    r -= entry.chance;
    if (r <= 0 && entry.chance > 0) return entry.rarity;
  }
  return odds[0].rarity;
}

export class GameEngine {
  constructor({ sdk, audio }) {
    this.sdk = sdk;
    this.audio = audio;

    this._listeners = new Set();
    this._eventListeners = new Set();
    this._eventSeq = 0;
    this._rollTimer = null;
    this._saveTimer = null;

    // Persistent + runtime state
    this._state = this._createDefaultState();
  }

  _createDefaultState() {
    return {
      ready: false,
      platform: 'mock',
      currencyCode: 'YAN',
      supportsSocialViral: true,
      lang: getLang(),
      muted: false,
      isMockSDK: true,
      adBusy: false,

      // Run state
      phase: 'idle', // 'idle' | 'rolling' | 'reroll_chance' | 'step_won' | 'busted' | 'cashed_out'
      dice: [6, 5, 4, 3, 2],
      locked: [false, false, false, false, false],
      rollingMask: [false, false, false, false, false],
      scoringIndices: [],
      streak: 0,
      activeStep: 1,
      unbankedPot: 0,
      lastStepGain: 0,
      lastCombo: null,
      rerollsLeft: 1,
      usedRewardedRerollThisStep: false,
      rescuedThisRun: false,
      lastCashOutAmount: 0,
      lastCashOutStreak: 0,
      doubleClaimed: false,
      sharedThisCashOut: false,
      lastBustPot: 0,
      _stepBasePotBeforeUpgrade: 0,

      // Social / Viral progression (VK & OK)
      supportsFavorites: false,
      supportsPaidIAP: false,
      lastInviteAt: 0,
      favoriteClaimed: false,

      // Economy & Progression
      gold: 100,
      shields: 2,
      noAds: false,
      vip: false,
      relicLevels: {}, // { [id]: level }
      equippedRelics: [], // up to 4 IDs
      ownedSkins: ['emerald'],
      activeSkin: 'emerald',
      chestCooldowns: {}, // { [chestId]: unlockTimestampMs }
      lastChestReward: null,
      purchasedProducts: [],
      shopCatalog: SHOP_PRODUCTS.map((p) => ({
        ...p,
        platformPrice: p.yansPrice,
        currencyCode: 'YAN',
        priceLabel: null,
      })),

      // Daily & Missions
      dailyStreak: 0,
      lastDailyClaimDate: null,
      missionTiers: {}, // { [id]: number }

      // Stats
      stats: {
        totalRolls: 0,
        combosScored: 0,
        totalCashOuts: 0,
        feverActivations: 0,
        chestsOpened: 0,
        bestRun: 0,
        totalGoldEarned: 0,
        runsCompleted: 0,
      },

      // Leaderboard
      leaderboard: {
        entries: [],
        playerRank: null,
        loading: false,
      },

      lastEvent: null,
    };
  }

  subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  onEvent(fn) {
    if (typeof fn !== 'function') return () => {};
    this._eventListeners.add(fn);
    return () => this._eventListeners.delete(fn);
  }

  _emit(type, payload = {}) {
    const evt = { type, seq: ++this._eventSeq, payload };
    this._state.lastEvent = evt;
    for (const cb of this._eventListeners) {
      try {
        cb(evt);
      } catch (err) {
        console.error('[Engine] event listener error:', err);
      }
    }
  }

  _notify() {
    const snap = this.getState();
    for (const fn of this._listeners) {
      try {
        fn(snap);
      } catch (err) {
        console.error('[Engine] subscriber error:', err);
      }
    }
  }

  getRelicUpgradeCost(relicId) {
    const def = RELIC_BY_ID[relicId];
    if (!def) return Infinity;
    const lvl = this._state.relicLevels[relicId] || 0;
    if (lvl >= def.maxLevel) return null;
    return Math.round(def.cost * Math.pow(def.upgradeMult, lvl));
  }

  _getEquippedEffectSum(effectType) {
    let total = 0;
    for (const id of this._state.equippedRelics) {
      const def = RELIC_BY_ID[id];
      const lvl = this._state.relicLevels[id] || 0;
      if (def && lvl > 0 && def.effectType === effectType) {
        total += def.valuePerLevel * lvl;
      }
    }
    return total;
  }

  _getMaxRerolls() {
    return 1 + Math.floor(this._getEquippedEffectSum('extra_reroll'));
  }

  _getMissionsView() {
    return MISSIONS.map((m) => {
      const tier = this._state.missionTiers[m.id] || 0;
      const target = m.target + tier * m.stepIncrement;
      const progress = Number(this._state.stats[m.statKey] || 0);
      const rewardGold = Math.round(m.rewardGold * (1 + tier * 0.45));
      const rewardShields = m.rewardShields;
      return {
        ...m,
        tier,
        target,
        progress: Math.min(progress, target),
        rawProgress: progress,
        rewardGold,
        rewardShields,
        claimable: progress >= target,
      };
    });
  }

  getState() {
    const s = this._state;
    const isFever = s.streak >= FEVER_STREAK_THRESHOLD;
    const isMaxStreak = s.streak >= STREAK_STEPS.length;
    const nextStep = isMaxStreak ? null : STREAK_STEPS[s.streak];
    const currentTargetStep =
      STREAK_STEPS[Math.max(0, Math.min(STREAK_STEPS.length - 1, s.activeStep - 1))];
    const missions = this._getMissionsView();
    const claimableMissionCount = missions.filter((m) => m.claimable).length;
    const canClaimDaily = s.lastDailyClaimDate !== getTodayKey();
    const inviteRemainingMs = Math.max(0, (s.lastInviteAt || 0) + INVITE_COOLDOWN_MS - Date.now());
    const canInviteReward = inviteRemainingMs <= 0;

    return {
      ready: s.ready,
      platform: s.platform,
      currencyCode: s.currencyCode,
      supportsSocialViral: s.supportsSocialViral,
      supportsFavorites: s.supportsFavorites,
      supportsPaidIAP: s.supportsPaidIAP,
      lang: s.lang,
      muted: s.muted,
      isMockSDK: s.isMockSDK,
      adBusy: s.adBusy,
      phase: s.phase,
      dice: [...s.dice],
      locked: [...s.locked],
      rollingMask: [...s.rollingMask],
      scoringIndices: [...s.scoringIndices],
      streak: s.streak,
      activeStep: s.activeStep,
      nextStep,
      currentTargetStep,
      isFever,
      isMaxStreak,
      unbankedPot: s.unbankedPot,
      lastStepGain: s.lastStepGain,
      lastCombo: s.lastCombo,
      rerollsLeft: s.rerollsLeft,
      maxRerolls: this._getMaxRerolls(),
      usedRewardedRerollThisStep: s.usedRewardedRerollThisStep,
      rescuedThisRun: s.rescuedThisRun,
      lastCashOutAmount: s.lastCashOutAmount,
      lastCashOutStreak: s.lastCashOutStreak,
      doubleClaimed: s.doubleClaimed,
      sharedThisCashOut: s.sharedThisCashOut,
      lastBustPot: s.lastBustPot,
      lastInviteAt: s.lastInviteAt,
      canInviteReward,
      inviteCooldownRemainingSec: Math.ceil(inviteRemainingMs / 1000),
      favoriteClaimed: s.favoriteClaimed,
      gold: s.gold,
      shields: s.shields,
      noAds: s.noAds,
      vip: s.vip,
      relicLevels: { ...s.relicLevels },
      equippedRelics: [...s.equippedRelics],
      ownedSkins: [...s.ownedSkins],
      activeSkin: s.activeSkin,
      chestCooldowns: { ...s.chestCooldowns },
      lastChestReward: s.lastChestReward ? { ...s.lastChestReward } : null,
      purchasedProducts: [...s.purchasedProducts],
      shopCatalog: s.shopCatalog.map((item) => ({ ...item })),
      dailyStreak: s.dailyStreak,
      canClaimDaily,
      missions,
      claimableMissionCount,
      stats: { ...s.stats },
      leaderboard: {
        entries: [...s.leaderboard.entries],
        playerRank: s.leaderboard.playerRank,
        loading: s.leaderboard.loading,
      },
      showTutorialHint: s.stats.totalRolls < 2 && s.stats.totalCashOuts === 0,
      lastEvent: s.lastEvent,
    };
  }

  _serializeSave() {
    const s = this._state;
    return {
      v: 1,
      lang: s.lang,
      muted: s.muted,
      gold: s.gold,
      shields: s.shields,
      noAds: s.noAds,
      vip: s.vip,
      relicLevels: s.relicLevels,
      equippedRelics: s.equippedRelics,
      ownedSkins: s.ownedSkins,
      activeSkin: s.activeSkin,
      chestCooldowns: s.chestCooldowns,
      purchasedProducts: s.purchasedProducts,
      dailyStreak: s.dailyStreak,
      lastDailyClaimDate: s.lastDailyClaimDate,
      lastInviteAt: s.lastInviteAt,
      favoriteClaimed: s.favoriteClaimed,
      missionTiers: s.missionTiers,
      stats: s.stats,
    };
  }

  _applyLoadedSave(data) {
    if (!data || typeof data !== 'object') return;
    const s = this._state;
    if (typeof data.gold === 'number' && Number.isFinite(data.gold)) {
      s.gold = Math.max(0, Math.floor(data.gold));
    }
    if (typeof data.shields === 'number' && Number.isFinite(data.shields)) {
      s.shields = Math.max(0, Math.floor(data.shields));
    }
    if (typeof data.noAds === 'boolean') s.noAds = data.noAds;
    if (typeof data.vip === 'boolean') s.vip = data.vip;
    if (typeof data.muted === 'boolean') {
      s.muted = data.muted;
      this.audio?.setMuted?.(s.muted);
    }
    if (typeof data.lang === 'string') {
      s.lang = setLang(data.lang);
    }
    if (data.relicLevels && typeof data.relicLevels === 'object') {
      s.relicLevels = { ...data.relicLevels };
    }
    if (Array.isArray(data.equippedRelics)) {
      s.equippedRelics = data.equippedRelics
        .filter((id) => RELIC_BY_ID[id] && (s.relicLevels[id] || 0) > 0)
        .slice(0, MAX_EQUIPPED_RELICS);
    }
    if (Array.isArray(data.ownedSkins)) {
      const set = new Set(['emerald', ...data.ownedSkins.filter((id) => SKIN_BY_ID[id])]);
      s.ownedSkins = [...set];
    }
    if (typeof data.activeSkin === 'string' && s.ownedSkins.includes(data.activeSkin)) {
      s.activeSkin = data.activeSkin;
    }
    if (data.chestCooldowns && typeof data.chestCooldowns === 'object') {
      s.chestCooldowns = { ...data.chestCooldowns };
    }
    if (Array.isArray(data.purchasedProducts)) {
      s.purchasedProducts = [...new Set(data.purchasedProducts)];
    }
    if (typeof data.dailyStreak === 'number') {
      s.dailyStreak = Math.max(0, Math.floor(data.dailyStreak));
    }
    if (typeof data.lastDailyClaimDate === 'string') {
      s.lastDailyClaimDate = data.lastDailyClaimDate;
    }
    if (typeof data.lastInviteAt === 'number' && Number.isFinite(data.lastInviteAt)) {
      s.lastInviteAt = Math.max(0, Math.floor(data.lastInviteAt));
    }
    if (typeof data.favoriteClaimed === 'boolean') {
      s.favoriteClaimed = data.favoriteClaimed;
    }
    if (data.missionTiers && typeof data.missionTiers === 'object') {
      s.missionTiers = { ...data.missionTiers };
    }
    if (data.stats && typeof data.stats === 'object') {
      s.stats = { ...s.stats, ...data.stats };
    }
  }

  _scheduleSave() {
    if (this._saveTimer) clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      this.sdk?.saveCloudData?.(this._serializeSave()).catch(() => {});
    }, 300);
  }

  _formatCurrencyPrice(product, remoteCatalogItem = null) {
    const code = this._state.currencyCode;
    const platformPrice =
      code === 'VK_VOTES'
        ? product.vkPrice
        : code === 'OK'
        ? product.okPrice
        : product.yansPrice;

    if (remoteCatalogItem?.price) {
      return {
        platformPrice,
        currencyCode: remoteCatalogItem.priceCurrencyCode || code,
        priceLabel: remoteCatalogItem.price,
      };
    }

    const currencyKey =
      code === 'VK_VOTES'
        ? 'currency_vk_votes'
        : code === 'OK'
        ? 'currency_ok'
        : 'currency_yan';
    return {
      platformPrice,
      currencyCode: code,
      priceLabel: `${platformPrice} ${t(currencyKey)}`,
    };
  }

  _refreshShopPriceLabels() {
    this._state.shopCatalog = this._state.shopCatalog.map((item) => {
      const def = SHOP_PRODUCT_BY_ID[item.id] || item;
      if (item._remotePrice) {
        return { ...item, priceLabel: item._remotePrice };
      }
      const formatted = this._formatCurrencyPrice(def, null);
      return { ...item, ...formatted };
    });
  }

  async init() {
    const sdkInfo = await this.sdk.initSDK();
    this._state.platform = sdkInfo.platform || this.sdk.getPlatform?.() || 'mock';
    this._state.currencyCode = sdkInfo.currencyCode || this.sdk.getCurrencyCode?.() || 'YAN';
    this._state.supportsSocialViral =
      typeof sdkInfo.supportsSocialViral === 'boolean'
        ? sdkInfo.supportsSocialViral
        : Boolean(this.sdk.supportsSocialViral?.());
    this._state.supportsFavorites =
      typeof sdkInfo.supportsFavorites === 'boolean'
        ? sdkInfo.supportsFavorites
        : Boolean(this.sdk.supportsFavorites?.());
    this._state.supportsPaidIAP =
      typeof sdkInfo.supportsPaidIAP === 'boolean'
        ? sdkInfo.supportsPaidIAP
        : Boolean(this.sdk.supportsPaidIAP?.());
    this._state.isMockSDK = sdkInfo.isMock;
    this._state.lang = setLang(sdkInfo.lang);

    // Wire tab blur & ad open audio/gameplay pause hooks
    this.sdk.onVisibilityChange((paused) => {
      this.audio?.setPaused?.(paused);
    });

    // Load saved progress
    const saved = await this.sdk.loadCloudData();
    if (saved) {
      this._applyLoadedSave(saved);
    }

    // Restore any permanent IAPs (moderation compliance on fresh/new device)
    try {
      const ownedPurchases = await this.sdk.getOwnedPurchases?.();
      if (Array.isArray(ownedPurchases) && ownedPurchases.length > 0) {
        let restored = false;
        for (const p of ownedPurchases) {
          const prod = SHOP_PRODUCT_BY_ID[p.productID];
          if (!prod || !prod.permanent) continue;
          if (!this._state.purchasedProducts.includes(prod.id)) {
            this._state.purchasedProducts.push(prod.id);
            const r = prod.reward || {};
            if (r.noAds) this._state.noAds = true;
            if (r.vip) {
              this._state.vip = true;
              this._state.noAds = true;
            }
            if (r.skinId && SKIN_BY_ID[r.skinId] && !this._state.ownedSkins.includes(r.skinId)) {
              this._state.ownedSkins.push(r.skinId);
            }
            restored = true;
          }
        }
        if (restored) this._scheduleSave();
      }
    } catch {}

    // Ensure sticky banner stays hidden if player owns no_ads or vip_crown
    if (this._state.noAds || this._state.vip) {
      this.sdk.hideBannerAdv?.();
    }

    // Load shop catalog prices (filters paid-only items when running in serverless ad-monetized VK/OK mode)
    const activeProducts = this._state.supportsPaidIAP
      ? SHOP_PRODUCTS
      : SHOP_PRODUCTS.filter((p) => p.adFreeMode !== 'hidden');
    try {
      const catalog = this._state.supportsPaidIAP ? await this.sdk.getPurchasesCatalog() : [];
      const byId = Array.isArray(catalog) ? Object.fromEntries(catalog.map((c) => [c.id, c])) : {};
      this._state.shopCatalog = activeProducts.map((p) => {
        const remote = byId[p.id];
        const formatted = this._formatCurrencyPrice(p, remote);
        return {
          ...p,
          ...formatted,
          _remotePrice: remote?.price || null,
        };
      });
    } catch {
      this._state.shopCatalog = activeProducts.map((p) => ({
        ...p,
        ...this._formatCurrencyPrice(p, null),
        _remotePrice: null,
      }));
    }

    // Initial leaderboard fetch (non-blocking)
    this.refreshLeaderboard().catch(() => {});

    this._state.ready = true;
    this.sdk.loadingReady();
    this._notify();
    return this.getState();
  }

  setLanguage(lang) {
    this._state.lang = setLang(lang);
    this._refreshShopPriceLabels();
    this.audio?.playButtonClick?.();
    this._scheduleSave();
    this._notify();
  }

  setMuted(muted) {
    this._state.muted = Boolean(muted);
    this.audio?.setMuted?.(this._state.muted);
    this._scheduleSave();
    this._notify();
  }

  toggleMute() {
    this.setMuted(!this._state.muted);
  }

  _calculateStepGold(evalResult, stepObj, isFeverActive) {
    const { combo, sum, sixesCount } = evalResult;
    const sixBonus = sixesCount * this._getEquippedEffectSum('six_gold_bonus');
    const sumBonus = Math.round(sum * 0.6);
    const base = combo.baseGold + sixBonus + sumBonus;

    // Combo-specific relic multipliers
    let comboRelicPct = 0;
    if (combo.id === 'one_pair' || combo.id === 'two_pair') {
      comboRelicPct += this._getEquippedEffectSum('pair_mult_pct');
    } else if (combo.id === 'small_straight' || combo.id === 'big_straight') {
      comboRelicPct += this._getEquippedEffectSum('straight_bonus_pct');
    } else if (
      combo.id === 'three_kind' ||
      combo.id === 'full_house' ||
      combo.id === 'four_kind' ||
      combo.id === 'five_kind'
    ) {
      comboRelicPct += this._getEquippedEffectSum('trips_bonus_pct');
    }

    const streakCrownPct = this._getEquippedEffectSum('streak_mult_pct');
    const effectiveStepMult = stepObj.mult * (1 + streakCrownPct / 100);

    const feverBonus = this._getEquippedEffectSum('fever_bonus_mult');
    const feverMult = isFeverActive ? 2.0 + feverBonus : 1.0;

    const allGoldPct = this._getEquippedEffectSum('all_gold_pct');
    const prismFlat = this._getEquippedEffectSum('global_mult_flat');
    const vipMult = this._state.vip ? 1.25 : 1.0;

    const totalGold = Math.round(
      base *
        combo.multBonus *
        (1 + comboRelicPct / 100) *
        effectiveStepMult *
        feverMult *
        (1 + allGoldPct / 100) *
        (1 + prismFlat) *
        vipMult
    );

    return Math.max(15, totalGold);
  }

  startRoll() {
    const s = this._state;
    if (s.adBusy || s.phase === 'rolling') return;
    if (s.phase === 'busted' || s.phase === 'reroll_chance') return;

    // If starting fresh from idle or after cash out
    if (s.phase === 'idle' || s.phase === 'cashed_out') {
      s.streak = 0;
      s.unbankedPot = 0;
      s.lastStepGain = 0;
      s.rescuedThisRun = false;
      s.doubleClaimed = false;
      s.sharedThisCashOut = false;
      s.lastCashOutAmount = 0;
      s.lastCashOutStreak = 0;
      s.lastBustPot = 0;
    }

    // Cannot push past step 8; must cash out Grand Jackpot
    if (s.streak >= STREAK_STEPS.length) {
      this.cashOut();
      return;
    }

    this.sdk.gameplayStart();

    const targetStepIndex = s.streak; // 0-based for step 1..8
    s.activeStep = targetStepIndex + 1;
    s.locked = [false, false, false, false, false];
    s.rollingMask = [true, true, true, true, true];
    s.scoringIndices = [];
    s.rerollsLeft = this._getMaxRerolls();
    s.usedRewardedRerollThisStep = false;
    s._stepBasePotBeforeUpgrade = s.unbankedPot;
    s.phase = 'rolling';
    s.stats.totalRolls += 1;

    this.audio?.playDiceRoll?.();
    this._emit('roll_start', {
      rollingMask: [...s.rollingMask],
      activeStep: s.activeStep,
      isReroll: false,
    });
    this._notify();

    if (this._rollTimer) clearTimeout(this._rollTimer);
    this._rollTimer = setTimeout(() => {
      this._rollTimer = null;
      this._finishRoll({ isReroll: false, wasAlreadyWon: false });
    }, ROLL_ANIM_MS);
  }

  toggleLockDie(index) {
    const s = this._state;
    if (index < 0 || index > 4) return;
    if (s.phase !== 'reroll_chance' && s.phase !== 'step_won') return;
    // Allow locking whenever player has rerolls left OR can watch rewarded reroll
    const canPotentiallyReroll =
      s.rerollsLeft > 0 || !s.usedRewardedRerollThisStep;
    if (!canPotentiallyReroll) return;

    s.locked[index] = !s.locked[index];
    this.audio?.playDiceLock?.(s.locked[index]);
    this._emit('die_lock', { index, locked: s.locked[index] });
    this._notify();
  }

  tacticalReroll() {
    const s = this._state;
    if (s.adBusy || s.phase === 'rolling') return;
    if (s.phase !== 'reroll_chance' && s.phase !== 'step_won') return;
    if (s.rerollsLeft <= 0) return;

    // Prevent useless reroll if all 5 dice are locked
    if (s.locked.every(Boolean)) {
      s.locked = [false, false, false, false, false];
    }

    const wasAlreadyWon = s.phase === 'step_won';
    s.rerollsLeft -= 1;
    s.rollingMask = s.locked.map((isLocked) => !isLocked);
    s.phase = 'rolling';
    s.stats.totalRolls += 1;

    this.audio?.playDiceRoll?.();
    this._emit('roll_start', {
      rollingMask: [...s.rollingMask],
      activeStep: s.activeStep,
      isReroll: true,
    });
    this._notify();

    if (this._rollTimer) clearTimeout(this._rollTimer);
    this._rollTimer = setTimeout(() => {
      this._rollTimer = null;
      this._finishRoll({ isReroll: true, wasAlreadyWon });
    }, ROLL_ANIM_MS);
  }

  rewardedExtraReroll() {
    const s = this._state;
    if (s.adBusy || s.phase === 'rolling') return;
    if (s.phase !== 'reroll_chance' && s.phase !== 'step_won') return;
    if (s.usedRewardedRerollThisStep) return;

    s.adBusy = true;
    this._notify();

    this.sdk.showRewardedVideo({
      onRewarded: () => {
        s.usedRewardedRerollThisStep = true;
        s.rerollsLeft += 1;
        this.audio?.playPurchase?.();
        this._emit('rewarded_reroll_granted', { rerollsLeft: s.rerollsLeft });
      },
      onClose: () => {
        s.adBusy = false;
        this._notify();
      },
      onError: () => {
        s.adBusy = false;
        this._emit('toast', { key: 'toast_ad_unavailable' });
        this._notify();
      },
    });
  }

  _applyAlchemistNudge(newDice, unlockedIndices, targetTier) {
    const nudgeChance = this._getEquippedEffectSum('wild_nudge_chance');
    if (nudgeChance <= 0 || unlockedIndices.length === 0) return newDice;
    if (Math.random() * 100 >= nudgeChance) return newDice;

    const currentEval = evaluateDice(newDice);
    if (currentEval.combo.tier >= targetTier) return newDice;

    // Try nudging one unlocked die to hit targetTier or best improvement
    let bestDice = null;
    let bestTier = currentEval.combo.tier;

    for (const idx of unlockedIndices) {
      for (let face = 1; face <= 6; face++) {
        const candidate = [...newDice];
        candidate[idx] = face;
        const res = evaluateDice(candidate);
        if (res.combo.tier >= targetTier) {
          return candidate;
        }
        if (res.combo.tier > bestTier) {
          bestTier = res.combo.tier;
          bestDice = candidate;
        }
      }
    }
    return bestDice || newDice;
  }

  _finishRoll({ isReroll, wasAlreadyWon }) {
    const s = this._state;
    const stepObj = STREAK_STEPS[s.activeStep - 1];
    const unlockedIndices = [];
    const nextDice = [...s.dice];

    for (let i = 0; i < 5; i++) {
      if (s.rollingMask[i]) {
        nextDice[i] = randomDie();
        unlockedIndices.push(i);
      }
    }

    const finalDice = isReroll
      ? this._applyAlchemistNudge(nextDice, unlockedIndices, stepObj.minTargetTier)
      : nextDice;

    s.dice = finalDice;
    s.rollingMask = [false, false, false, false, false];

    const evalRes = evaluateDice(finalDice);
    s.lastCombo = evalRes.combo;
    s.scoringIndices = evalRes.scoringIndices;

    if (evalRes.combo.tier >= 2) {
      s.stats.combosScored += 1;
    }

    const meetsTarget = evalRes.combo.tier >= stepObj.minTargetTier;

    if (wasAlreadyWon) {
      // Upgrading an already-won step never busts; keeps best payout!
      const isFever = s.streak >= FEVER_STREAK_THRESHOLD;
      const newGain = this._calculateStepGold(evalRes, stepObj, isFever);
      if (newGain > s.lastStepGain) {
        s.lastStepGain = newGain;
        s.unbankedPot = s._stepBasePotBeforeUpgrade + newGain;
        this.audio?.playComboWin?.(evalRes.combo.tier);
        this._emit('combo_win', {
          combo: evalRes.combo,
          gain: newGain,
          streak: s.streak,
          upgraded: true,
        });
      } else {
        this.audio?.playDiceTick?.(2);
      }
      s.phase = 'step_won';
      this._scheduleSave();
      this._notify();
      return;
    }

    if (meetsTarget) {
      const prevStreak = s.streak;
      s.streak = s.activeStep;
      const justActivatedFever =
        prevStreak < FEVER_STREAK_THRESHOLD && s.streak >= FEVER_STREAK_THRESHOLD;
      const isFever = s.streak >= FEVER_STREAK_THRESHOLD;

      const stepGain = this._calculateStepGold(evalRes, stepObj, isFever);
      s.lastStepGain = stepGain;
      s.unbankedPot = s._stepBasePotBeforeUpgrade + stepGain;
      s.phase = 'step_won';

      if (justActivatedFever) {
        s.stats.feverActivations += 1;
        this.audio?.playFeverStart?.();
        this._emit('fever_start', { streak: s.streak });
      } else {
        this.audio?.playComboWin?.(evalRes.combo.tier);
      }

      this._emit('combo_win', {
        combo: evalRes.combo,
        gain: stepGain,
        streak: s.streak,
        isMaxStreak: s.streak >= STREAK_STEPS.length,
        isFever,
      });

      this._scheduleSave();
      this._notify();
      return;
    }

    // Missed target on current roll!
    if (s.rerollsLeft > 0) {
      // Near-miss tactical reroll chance!
      s.phase = 'reroll_chance';
      this.audio?.playDiceTick?.(1);
      this._emit('reroll_chance', {
        combo: evalRes.combo,
        targetComboId: stepObj.targetComboId,
        rerollsLeft: s.rerollsLeft,
      });
      this._scheduleSave();
      this._notify();
      return;
    }

    // No free rerolls left -> check Phoenix Shield auto-deflect relic!
    const phoenixChance = this._getEquippedEffectSum('auto_save_chance');
    if (phoenixChance > 0 && Math.random() * 100 < phoenixChance) {
      // Deflected! Keep current pot safe in step_won state so player can cash out or retry!
      s.phase = 'step_won';
      s.activeStep = Math.max(1, s.streak);
      this.audio?.playFeverStart?.();
      this._emit('phoenix_save', { pot: s.unbankedPot });
      this._emit('toast', { key: 'toast_phoenix_save' });
      this._scheduleSave();
      this._notify();
      return;
    }

    // Vault Locked (Bust!) -> offer Rewarded Rescue or Shield Rescue
    s.lastBustPot = s.unbankedPot;
    s.phase = 'busted';
    this.audio?.playBust?.();
    this._emit('bust', {
      lostPot: s.lastBustPot,
      targetComboId: stepObj.targetComboId,
      canRewardedRescue: !s.rescuedThisRun,
      canShieldRescue: s.shields > 0,
    });
    this._scheduleSave();
    this._notify();
  }

  cashOut() {
    const s = this._state;
    if (s.adBusy || s.phase === 'rolling') return;
    if (s.unbankedPot <= 0) return;

    const interestPct = this._getEquippedEffectSum('cashout_interest_pct');
    const finalPayout = Math.round(s.unbankedPot * (1 + interestPct / 100));

    s.gold += finalPayout;
    s.lastCashOutAmount = finalPayout;
    s.lastCashOutStreak = s.streak;
    s.doubleClaimed = false;
    s.sharedThisCashOut = false;
    s.stats.totalCashOuts += 1;
    s.stats.runsCompleted += 1;
    s.stats.totalGoldEarned += finalPayout;
    if (finalPayout > s.stats.bestRun) {
      s.stats.bestRun = finalPayout;
      this.sdk.submitLeaderboardScore(finalPayout).catch(() => {});
    }

    const wasMaxStreak = s.streak >= STREAK_STEPS.length;
    s.unbankedPot = 0;
    s.phase = 'cashed_out';

    this.sdk.gameplayStop();
    this.audio?.playCashOut?.();
    this._emit('cash_out', { amount: finalPayout, isJackpot: wasMaxStreak });
    this._scheduleSave();
    this._notify();
  }

  rewardedDoubleCashOut() {
    const s = this._state;
    if (s.adBusy || s.phase !== 'cashed_out' || s.doubleClaimed || s.lastCashOutAmount <= 0) {
      return;
    }

    s.adBusy = true;
    this._notify();

    this.sdk.showRewardedVideo({
      onRewarded: () => {
        const bonus = s.lastCashOutAmount;
        s.gold += bonus;
        s.doubleClaimed = true;
        s.stats.totalGoldEarned += bonus;
        const totalRun = bonus * 2;
        if (totalRun > s.stats.bestRun) {
          s.stats.bestRun = totalRun;
          this.sdk.submitLeaderboardScore(totalRun).catch(() => {});
        }
        this.audio?.playCashOut?.();
        this._emit('double_cashout', { bonus, total: totalRun });
        this._scheduleSave();
      },
      onClose: () => {
        s.adBusy = false;
        this._notify();
      },
      onError: () => {
        s.adBusy = false;
        this._emit('toast', { key: 'toast_ad_unavailable' });
        this._notify();
      },
    });
  }

  dismissCashOut() {
    const s = this._state;
    if (s.adBusy) return;
    s.phase = 'idle';
    s.streak = 0;
    s.activeStep = 1;
    s.unbankedPot = 0;
    s.locked = [false, false, false, false, false];
    s.scoringIndices = [];
    this._notify();
    this._maybeShowInterstitial();
  }

  rescueWithRewarded() {
    const s = this._state;
    if (s.adBusy || s.phase !== 'busted' || s.rescuedThisRun) return;

    s.adBusy = true;
    this._notify();

    this.sdk.showRewardedVideo({
      onRewarded: () => {
        s.rescuedThisRun = true;
        s.unbankedPot = s.lastBustPot;
        s.phase = 'step_won';
        s.activeStep = Math.max(1, s.streak);
        s.rerollsLeft = 0;
        this.audio?.playFeverStart?.();
        this._emit('rescued', { method: 'rewarded', pot: s.unbankedPot });
        this._emit('toast', { key: 'toast_rescued' });
        this._scheduleSave();
      },
      onClose: () => {
        s.adBusy = false;
        this._notify();
      },
      onError: () => {
        s.adBusy = false;
        this._emit('toast', { key: 'toast_ad_unavailable' });
        this._notify();
      },
    });
  }

  rescueWithShield() {
    const s = this._state;
    if (s.adBusy || s.phase !== 'busted' || s.shields <= 0) return;

    s.shields -= 1;
    s.unbankedPot = s.lastBustPot;
    s.phase = 'step_won';
    s.activeStep = Math.max(1, s.streak);
    s.rerollsLeft = 0;

    this.audio?.playFeverStart?.();
    this._emit('rescued', { method: 'shield', pot: s.unbankedPot });
    this._emit('toast', { key: 'toast_rescued' });
    this._scheduleSave();
    this._notify();
  }

  acceptBust() {
    const s = this._state;
    if (s.adBusy) return;

    s.stats.runsCompleted += 1;
    s.phase = 'idle';
    s.streak = 0;
    s.activeStep = 1;
    s.unbankedPot = 0;
    s.lastBustPot = 0;
    s.locked = [false, false, false, false, false];
    s.scoringIndices = [];

    this.sdk.gameplayStop();
    this._scheduleSave();
    this._notify();
    this._maybeShowInterstitial();
  }

  _maybeShowInterstitial() {
    const s = this._state;
    if (s.noAds || s.vip) return;
    if (s.stats.runsCompleted <= 0) return;
    if (s.stats.runsCompleted % INTERSTITIAL_RUN_CADENCE !== 0) return;

    s.adBusy = true;
    this._notify();

    this.sdk.showFullscreenAdv({
      onClose: () => {
        s.adBusy = false;
        this._notify();
      },
      onError: () => {
        s.adBusy = false;
        this._notify();
      },
    });
  }

  buyOrUpgradeRelic(id) {
    const s = this._state;
    const def = RELIC_BY_ID[id];
    if (!def) return false;

    const currentLvl = s.relicLevels[id] || 0;
    if (currentLvl >= def.maxLevel) return false;

    const cost = this.getRelicUpgradeCost(id);
    if (s.gold < cost) {
      this._emit('toast', { key: 'toast_not_enough_gold' });
      this._notify();
      return false;
    }

    s.gold -= cost;
    s.relicLevels[id] = currentLvl + 1;

    // Auto-equip newly bought relic if slot available
    if (currentLvl === 0 && s.equippedRelics.length < MAX_EQUIPPED_RELICS) {
      s.equippedRelics.push(id);
    }

    this.audio?.playPurchase?.();
    this._emit('relic_upgraded', { id, level: s.relicLevels[id] });
    this._scheduleSave();
    this._notify();
    return true;
  }

  toggleEquipRelic(id) {
    const s = this._state;
    if (!RELIC_BY_ID[id] || (s.relicLevels[id] || 0) <= 0) return false;

    const idx = s.equippedRelics.indexOf(id);
    if (idx >= 0) {
      s.equippedRelics.splice(idx, 1);
      this.audio?.playButtonClick?.();
      this._scheduleSave();
      this._notify();
      return true;
    }

    if (s.equippedRelics.length >= MAX_EQUIPPED_RELICS) {
      this._emit('toast', { key: 'toast_max_relics' });
      this._notify();
      return false;
    }

    s.equippedRelics.push(id);
    this.audio?.playDiceLock?.(true);
    this._scheduleSave();
    this._notify();
    return true;
  }

  openChest(chestId, viaRewarded = false) {
    const s = this._state;
    const chest = CHEST_BY_ID[chestId];
    if (!chest || s.adBusy) return;

    if (viaRewarded) {
      if (!chest.allowRewarded) return;
      const unlockAt = s.chestCooldowns[chestId] || 0;
      if (Date.now() < unlockAt) {
        this._emit('toast', { key: 'toast_cooldown' });
        this._notify();
        return;
      }

      s.adBusy = true;
      this._notify();

      this.sdk.showRewardedVideo({
        onRewarded: () => {
          s.chestCooldowns[chestId] = Date.now() + chest.cooldownSec * 1000;
          this._grantChestReward(chest);
        },
        onClose: () => {
          s.adBusy = false;
          this._notify();
        },
        onError: () => {
          s.adBusy = false;
          this._emit('toast', { key: 'toast_ad_unavailable' });
          this._notify();
        },
      });
      return;
    }

    // Open with Gold
    if (s.gold < chest.goldCost) {
      this._emit('toast', { key: 'toast_not_enough_gold' });
      this._notify();
      return;
    }

    s.gold -= chest.goldCost;
    this._grantChestReward(chest);
    this._notify();
  }

  _grantChestReward(chest) {
    const s = this._state;
    const rarity = rollWeightedRarity(chest.odds);
    s.stats.chestsOpened += 1;

    // 1. Check for unowned skin of matching rarity (35% chance on rare/epic/mythic)
    const unownedSkins = DICE_SKINS.filter(
      (sk) => sk.rarity === rarity && !s.ownedSkins.includes(sk.id)
    );
    if (unownedSkins.length > 0 && Math.random() < 0.38) {
      const skin = unownedSkins[Math.floor(Math.random() * unownedSkins.length)];
      s.ownedSkins.push(skin.id);
      s.activeSkin = skin.id;
      const reward = { chestId: chest.id, rarity, type: 'skin', skinId: skin.id };
      s.lastChestReward = reward;
      this.audio?.playChestOpen?.(rarity);
      this._emit('chest_opened', reward);
      this._scheduleSave();
      return;
    }

    // 2. Check for relic unlock/upgrade of matching rarity (55% chance)
    const matchingRelics = RELICS.filter(
      (r) => r.rarity === rarity && (s.relicLevels[r.id] || 0) < r.maxLevel
    );
    if (matchingRelics.length > 0 && Math.random() < 0.58) {
      const relic = matchingRelics[Math.floor(Math.random() * matchingRelics.length)];
      const prev = s.relicLevels[relic.id] || 0;
      const next = prev + 1;
      s.relicLevels[relic.id] = next;
      if (prev === 0 && s.equippedRelics.length < MAX_EQUIPPED_RELICS) {
        s.equippedRelics.push(relic.id);
      }
      const reward = {
        chestId: chest.id,
        rarity,
        type: prev === 0 ? 'relic_new' : 'relic_upgrade',
        relicId: relic.id,
        newLevel: next,
      };
      s.lastChestReward = reward;
      this.audio?.playChestOpen?.(rarity);
      this._emit('chest_opened', reward);
      this._scheduleSave();
      return;
    }

    // 3. Shields + Gold bundle OR Big Gold Jackpot scaled by chest & rarity
    const rarityMult = { common: 0.9, rare: 1.5, epic: 2.6, mythic: 5.0 }[rarity] || 1;
    if (Math.random() < 0.35) {
      const shieldCount = rarity === 'mythic' ? 5 : rarity === 'epic' ? 3 : rarity === 'rare' ? 2 : 1;
      const bonusGold = Math.round(chest.goldCost * 0.55 * rarityMult);
      s.shields += shieldCount;
      s.gold += bonusGold;
      s.stats.totalGoldEarned += bonusGold;
      const reward = {
        chestId: chest.id,
        rarity,
        type: 'shields',
        amount: shieldCount,
        gold: bonusGold,
      };
      s.lastChestReward = reward;
      this.audio?.playChestOpen?.(rarity);
      this._emit('chest_opened', reward);
      this._scheduleSave();
      return;
    }

    const goldPrize = Math.round(chest.goldCost * (1.1 + Math.random() * 0.35) * rarityMult);
    s.gold += goldPrize;
    s.stats.totalGoldEarned += goldPrize;
    const reward = { chestId: chest.id, rarity, type: 'gold', amount: goldPrize };
    s.lastChestReward = reward;
    this.audio?.playChestOpen?.(rarity);
    this._emit('chest_opened', reward);
    this._scheduleSave();
  }

  dismissChestReveal() {
    this._state.lastChestReward = null;
    this._notify();
  }

  selectSkin(skinId) {
    const s = this._state;
    if (!s.ownedSkins.includes(skinId)) return false;
    s.activeSkin = skinId;
    this.audio?.playButtonClick?.();
    this._scheduleSave();
    this._notify();
    return true;
  }

  buySkin(skinId) {
    const s = this._state;
    const skin = SKIN_BY_ID[skinId];
    if (!skin) return false;
    if (s.ownedSkins.includes(skinId)) {
      return this.selectSkin(skinId);
    }
    if (s.gold < skin.cost) {
      this._emit('toast', { key: 'toast_not_enough_gold' });
      this._notify();
      return false;
    }
    s.gold -= skin.cost;
    s.ownedSkins.push(skinId);
    s.activeSkin = skinId;
    this.audio?.playPurchase?.();
    this._emit('toast', { key: 'toast_purchased' });
    this._scheduleSave();
    this._notify();
    return true;
  }

  _grantShopProductReward(productId, product) {
    const s = this._state;
    const r = product.reward || {};
    if (r.gold) {
      s.gold += r.gold;
      s.stats.totalGoldEarned += r.gold;
    }
    if (r.shields) s.shields += r.shields;
    if (r.noAds) {
      s.noAds = true;
      this.sdk.hideBannerAdv?.();
    }
    if (r.vip) {
      s.vip = true;
      if (r.noAds) {
        s.noAds = true;
        this.sdk.hideBannerAdv?.();
      }
    }
    if (r.skinId && SKIN_BY_ID[r.skinId]) {
      if (!s.ownedSkins.includes(r.skinId)) s.ownedSkins.push(r.skinId);
      s.activeSkin = r.skinId;
    }
    if (product.permanent && !s.purchasedProducts.includes(productId)) {
      s.purchasedProducts.push(productId);
    }

    this.audio?.playPurchase?.();
    this._emit('shop_purchased', { productId, reward: r });
    this._emit('toast', { key: 'toast_purchased' });
    this._scheduleSave();
    this._notify();
  }

  async buyShopProduct(productId) {
    const s = this._state;
    const product = SHOP_PRODUCT_BY_ID[productId];
    if (!product || s.adBusy) return false;
    if (product.permanent && s.purchasedProducts.includes(productId)) {
      return false;
    }

    // Serverless Ad + Gold Vault Shop mode (VK & OK v1.0 moderation-safe: 0 broken payment callbacks)
    if (!s.supportsPaidIAP) {
      if (product.adFreeMode === 'rewarded') {
        s.adBusy = true;
        this._notify();
        this.sdk.showRewardedVideo({
          onRewarded: () => {
            s.adBusy = false;
            this._grantShopProductReward(productId, product);
          },
          onClose: (rewarded) => {
            if (!rewarded) {
              s.adBusy = false;
              this._notify();
            }
          },
          onError: () => {
            s.adBusy = false;
            this._emit('toast', { key: 'toast_ad_unavailable' });
            this._notify();
          },
        });
        return true;
      }

      if (product.adFreeMode === 'gold') {
        const cost = Number(product.goldPrice || 0);
        if (s.gold < cost) {
          this._emit('toast', { key: 'toast_not_enough_gold' });
          this._notify();
          return false;
        }
        s.gold -= cost;
        this._grantShopProductReward(productId, product);
        return true;
      }

      return false;
    }

    s.adBusy = true;
    this._notify();

    try {
      const res = await this.sdk.purchaseProduct(productId, {
        title: t(`shop_${productId}_name`),
        description: t(`shop_${productId}_desc`),
      });
      s.adBusy = false;

      if (!res || !res.ok) {
        this._notify();
        return false;
      }

      this._grantShopProductReward(productId, product);
      return true;
    } catch {
      s.adBusy = false;
      this._notify();
      return false;
    }
  }

  claimDailyReward() {
    const s = this._state;
    const today = getTodayKey();
    if (s.lastDailyClaimDate === today) return false;

    const reward = DAILY_REWARDS[s.dailyStreak % DAILY_REWARDS.length];
    s.gold += reward.gold;
    s.stats.totalGoldEarned += reward.gold;
    if (reward.shields > 0) s.shields += reward.shields;

    s.dailyStreak += 1;
    s.lastDailyClaimDate = today;

    this.audio?.playCashOut?.();
    this._emit('daily_claimed', { day: reward.day, gold: reward.gold, shields: reward.shields });
    this._emit('toast', { key: 'toast_daily_claimed' });
    this._scheduleSave();
    this._notify();
    return true;
  }

  claimMission(missionId) {
    const s = this._state;
    if (!MISSION_BY_ID[missionId]) return false;

    const view = this._getMissionsView().find((m) => m.id === missionId);
    if (!view || !view.claimable) return false;

    s.gold += view.rewardGold;
    s.stats.totalGoldEarned += view.rewardGold;
    if (view.rewardShields > 0) s.shields += view.rewardShields;

    s.missionTiers[missionId] = (s.missionTiers[missionId] || 0) + 1;

    this.audio?.playPurchase?.();
    this._emit('mission_claimed', {
      missionId,
      gold: view.rewardGold,
      shields: view.rewardShields,
    });
    this._emit('toast', { key: 'toast_mission_claimed' });
    this._scheduleSave();
    this._notify();
    return true;
  }

  async inviteFriends() {
    const s = this._state;
    if (s.adBusy || !s.supportsSocialViral) return false;

    s.adBusy = true;
    this._notify();

    try {
      const res = await this.sdk.inviteFriends?.(t('invite_text'));
      s.adBusy = false;

      if (!res || !res.ok) {
        this._emit('toast', { key: 'toast_social_cancelled' });
        this._notify();
        return false;
      }

      const now = Date.now();
      if (now >= (s.lastInviteAt || 0) + INVITE_COOLDOWN_MS) {
        s.lastInviteAt = now;
        s.shields += INVITE_REWARD_SHIELDS;
        s.gold += INVITE_REWARD_GOLD;
        s.stats.totalGoldEarned += INVITE_REWARD_GOLD;
        this.audio?.playCashOut?.();
        this._emit('invite_rewarded', {
          gold: INVITE_REWARD_GOLD,
          shields: INVITE_REWARD_SHIELDS,
        });
        this._emit('toast', { key: 'toast_invite_reward' });
        this._scheduleSave();
      } else {
        this._emit('toast', { key: 'toast_invite_cooldown' });
      }
      this._notify();
      return true;
    } catch {
      s.adBusy = false;
      this._notify();
      return false;
    }
  }

  async shareRunResult() {
    const s = this._state;
    if (s.adBusy || !s.supportsSocialViral) return false;
    if (s.phase !== 'cashed_out' || s.sharedThisCashOut || s.lastCashOutAmount <= 0) {
      return false;
    }

    s.adBusy = true;
    this._notify();

    const totalAmount = s.doubleClaimed ? s.lastCashOutAmount * 2 : s.lastCashOutAmount;
    const streakIdx = Math.max(0, Math.min(STREAK_STEPS.length - 1, (s.lastCashOutStreak || 1) - 1));
    const mult = STREAK_STEPS[streakIdx]?.mult || 1.0;
    const msg = t('share_post_text', { amount: totalAmount, mult });

    try {
      const res = await this.sdk.shareScore?.(totalAmount, s.lastCashOutStreak || 1, msg);
      s.adBusy = false;

      if (!res || !res.ok) {
        this._emit('toast', { key: 'toast_social_cancelled' });
        this._notify();
        return false;
      }

      s.sharedThisCashOut = true;
      s.gold += SHARE_REWARD_GOLD;
      s.stats.totalGoldEarned += SHARE_REWARD_GOLD;
      this.audio?.playPurchase?.();
      this._emit('score_shared', { gold: SHARE_REWARD_GOLD, amount: totalAmount });
      this._emit('toast', { key: 'toast_share_reward' });
      this._scheduleSave();
      this._notify();
      return true;
    } catch {
      s.adBusy = false;
      this._notify();
      return false;
    }
  }

  async addToFavorites() {
    const s = this._state;
    if (s.adBusy || !s.supportsSocialViral || s.favoriteClaimed) return false;

    s.adBusy = true;
    this._notify();

    try {
      const res = await this.sdk.addToFavorites?.();
      s.adBusy = false;

      if (!res || !res.ok) {
        this._emit('toast', { key: 'toast_social_cancelled' });
        this._notify();
        return false;
      }

      s.favoriteClaimed = true;
      s.gold += FAVORITE_REWARD_GOLD;
      s.stats.totalGoldEarned += FAVORITE_REWARD_GOLD;
      this.audio?.playCashOut?.();
      this._emit('favorite_claimed', { gold: FAVORITE_REWARD_GOLD });
      this._emit('toast', { key: 'toast_favorite_reward' });
      this._scheduleSave();
      this._notify();
      return true;
    } catch {
      s.adBusy = false;
      this._notify();
      return false;
    }
  }

  async refreshLeaderboard() {
    const s = this._state;
    s.leaderboard.loading = true;
    this._notify();
    try {
      const res = await this.sdk.getLeaderboardEntries(s.stats.bestRun);
      s.leaderboard = {
        entries: res.entries || [],
        playerRank: res.playerRank ?? null,
        loading: false,
      };
    } catch {
      s.leaderboard.loading = false;
    }
    this._notify();
    return s.leaderboard;
  }
}
