// Dice Vault: Royal Run — Canonical Game Data & Economy Config
// 100% Fantasy Art-Deco Treasury Roguelike (Yandex Games 6+/12+ moderation safe)

export const MAX_EQUIPPED_RELICS = 4;
export const FEVER_STREAK_THRESHOLD = 3;
export const INTERSTITIAL_RUN_CADENCE = 3;

export const INVITE_REWARD_GOLD = 300;
export const INVITE_REWARD_SHIELDS = 3;
export const INVITE_COOLDOWN_MS = 12 * 60 * 60 * 1000;
export const SHARE_REWARD_GOLD = 150;
export const FAVORITE_REWARD_GOLD = 500;

/**
 * 9 Scoring Combos ordered from highest tier (9) to lowest tier (1).
 * Tier comparisons make push-your-luck step targets crisp and deterministic.
 */
export const COMBOS = [
  {
    id: 'five_kind',
    tier: 9,
    baseGold: 600,
    multBonus: 3.0,
    color: '#ffd166',
    icon: '👑',
  },
  {
    id: 'four_kind',
    tier: 8,
    baseGold: 320,
    multBonus: 2.0,
    color: '#c77dff',
    icon: '💎',
  },
  {
    id: 'full_house',
    tier: 7,
    baseGold: 220,
    multBonus: 1.6,
    color: '#ff9f1c',
    icon: '🏛️',
  },
  {
    id: 'big_straight',
    tier: 6,
    baseGold: 200,
    multBonus: 1.5,
    color: '#00f5d4',
    icon: '⚡',
  },
  {
    id: 'small_straight',
    tier: 5,
    baseGold: 130,
    multBonus: 1.3,
    color: '#34d399',
    icon: '✨',
  },
  {
    id: 'three_kind',
    tier: 4,
    baseGold: 95,
    multBonus: 1.2,
    color: '#60a5fa',
    icon: '🔱',
  },
  {
    id: 'two_pair',
    tier: 3,
    baseGold: 65,
    multBonus: 1.1,
    color: '#f8d36f',
    icon: '⚜️',
  },
  {
    id: 'one_pair',
    tier: 2,
    baseGold: 40,
    multBonus: 1.0,
    color: '#9ec4b5',
    icon: '🪙',
  },
  {
    id: 'high_sum',
    tier: 1,
    baseGold: 25,
    multBonus: 1.0,
    color: '#cbd5e1',
    icon: '🎲',
  },
];

export const COMBO_BY_ID = Object.freeze(
  Object.fromEntries(COMBOS.map((c) => [c.id, c]))
);

export const COMBO_BY_TIER = Object.freeze(
  Object.fromEntries(COMBOS.map((c) => [c.tier, c]))
);

/**
 * 8 Escalating Push-Your-Luck Ladder Steps.
 * Step 1 is guaranteed win (high_sum) for instant dopamine.
 * Step 3+ triggers Fever Mode (x2 multiplier).
 */
export const STREAK_STEPS = [
  { step: 1, mult: 1.0, label: 'x1.0', minTargetTier: 1, targetComboId: 'high_sum', riskPct: 0 },
  { step: 2, mult: 1.6, label: 'x1.6', minTargetTier: 2, targetComboId: 'one_pair', riskPct: 12 },
  { step: 3, mult: 2.5, label: 'x2.5', minTargetTier: 3, targetComboId: 'two_pair', riskPct: 28 },
  { step: 4, mult: 4.2, label: 'x4.2', minTargetTier: 4, targetComboId: 'three_kind', riskPct: 42 },
  { step: 5, mult: 7.5, label: 'x7.5', minTargetTier: 5, targetComboId: 'small_straight', riskPct: 58 },
  { step: 6, mult: 14.0, label: 'x14', minTargetTier: 6, targetComboId: 'big_straight', riskPct: 72 },
  { step: 7, mult: 28.0, label: 'x28', minTargetTier: 7, targetComboId: 'full_house', riskPct: 84 },
  { step: 8, mult: 60.0, label: 'x60', minTargetTier: 8, targetComboId: 'four_kind', riskPct: 92 },
];

/**
 * 12 Balatro-style Arcane Relics / Charms.
 * Up to 4 can be equipped simultaneously for build synergies.
 */
export const RELICS = [
  {
    id: 'golden_sixes',
    icon: '6️⃣',
    rarity: 'common',
    cost: 180,
    upgradeMult: 1.65,
    maxLevel: 5,
    effectType: 'six_gold_bonus',
    valuePerLevel: 20, // +20 base gold per 6 on table
  },
  {
    id: 'pair_booster',
    icon: '⚜️',
    rarity: 'common',
    cost: 220,
    upgradeMult: 1.65,
    maxLevel: 5,
    effectType: 'pair_mult_pct',
    valuePerLevel: 25, // +25% gold on One Pair & Two Pair
  },
  {
    id: 'vault_magnet',
    icon: '🧲',
    rarity: 'common',
    cost: 260,
    upgradeMult: 1.7,
    maxLevel: 5,
    effectType: 'all_gold_pct',
    valuePerLevel: 12, // +12% all vault gold earned
  },
  {
    id: 'lucky_reroll',
    icon: '🔄',
    rarity: 'rare',
    cost: 450,
    upgradeMult: 2.1,
    maxLevel: 3,
    effectType: 'extra_reroll',
    valuePerLevel: 1, // +1 tactical reroll per step
  },
  {
    id: 'straight_compass',
    icon: '🧭',
    rarity: 'rare',
    cost: 480,
    upgradeMult: 1.75,
    maxLevel: 5,
    effectType: 'straight_bonus_pct',
    valuePerLevel: 35, // +35% gold on Straights
  },
  {
    id: 'royal_triad',
    icon: '🔱',
    rarity: 'rare',
    cost: 500,
    upgradeMult: 1.75,
    maxLevel: 5,
    effectType: 'trips_bonus_pct',
    valuePerLevel: 30, // +30% gold on 3/4/5 of a Kind & Full House
  },
  {
    id: 'fever_spark',
    icon: '🔥',
    rarity: 'rare',
    cost: 520,
    upgradeMult: 1.8,
    maxLevel: 5,
    effectType: 'fever_bonus_mult',
    valuePerLevel: 0.35, // +0.35x bonus multiplier during Fever Mode
  },
  {
    id: 'gilded_interest',
    icon: '💰',
    rarity: 'rare',
    cost: 600,
    upgradeMult: 1.8,
    maxLevel: 5,
    effectType: 'cashout_interest_pct',
    valuePerLevel: 10, // +10% bonus gold upon Cash Out
  },
  {
    id: 'streak_crown',
    icon: '👑',
    rarity: 'epic',
    cost: 700,
    upgradeMult: 1.85,
    maxLevel: 5,
    effectType: 'streak_mult_pct',
    valuePerLevel: 15, // +15% extra ladder multiplier scaling
  },
  {
    id: 'phoenix_shield',
    icon: '🛡️',
    rarity: 'epic',
    cost: 850,
    upgradeMult: 2.0,
    maxLevel: 3,
    effectType: 'auto_save_chance',
    valuePerLevel: 15, // +15% chance to auto-deflect a vault lock (bust)
  },
  {
    id: 'alchemist_die',
    icon: '⚗️',
    rarity: 'epic',
    cost: 900,
    upgradeMult: 2.0,
    maxLevel: 3,
    effectType: 'wild_nudge_chance',
    valuePerLevel: 12, // +12% chance on reroll to nudge a die toward the target combo
  },
  {
    id: 'arcane_prism',
    icon: '🔮',
    rarity: 'mythic',
    cost: 1600,
    upgradeMult: 2.2,
    maxLevel: 3,
    effectType: 'global_mult_flat',
    valuePerLevel: 0.5, // +0.5x flat global multiplier on every winning roll
  },
];

export const RELIC_BY_ID = Object.freeze(
  Object.fromEntries(RELICS.map((r) => [r.id, r]))
);

/**
 * 6 Collectible Gemstone Dice Skins synced with docs/STYLE_GUIDE.md
 */
export const DICE_SKINS = [
  {
    id: 'emerald',
    rarity: 'common',
    cost: 0,
    unlockedByDefault: true,
    palette: {
      faceTop: '#18a574',
      faceBottom: '#074d35',
      rim: '#f8d36f',
      pip: '#fff2b2',
      pipGlow: 'rgba(255, 242, 178, 0.75)',
      accent: '#34d399',
    },
  },
  {
    id: 'royal_gold',
    rarity: 'rare',
    cost: 1200,
    unlockedByDefault: false,
    palette: {
      faceTop: '#ffe699',
      faceBottom: '#b67a19',
      rim: '#fff8dc',
      pip: '#1b1204',
      pipGlow: 'rgba(255, 248, 220, 0.45)',
      accent: '#f8d36f',
    },
  },
  {
    id: 'obsidian',
    rarity: 'rare',
    cost: 1800,
    unlockedByDefault: false,
    palette: {
      faceTop: '#2c2b33',
      faceBottom: '#0e0d12',
      rim: '#ff7b29',
      pip: '#ffb703',
      pipGlow: 'rgba(255, 123, 41, 0.8)',
      accent: '#ff7b29',
    },
  },
  {
    id: 'cyber_neon',
    rarity: 'epic',
    cost: 3200,
    unlockedByDefault: false,
    palette: {
      faceTop: '#162447',
      faceBottom: '#0b1026',
      rim: '#00f5d4',
      pip: '#ff4ecd',
      pipGlow: 'rgba(0, 245, 212, 0.85)',
      accent: '#00f5d4',
    },
  },
  {
    id: 'dragonfire',
    rarity: 'epic',
    cost: 4800,
    unlockedByDefault: false,
    palette: {
      faceTop: '#d62828',
      faceBottom: '#5e0b15',
      rim: '#f8d36f',
      pip: '#ffd166',
      pipGlow: 'rgba(255, 209, 102, 0.85)',
      accent: '#ff595e',
    },
  },
  {
    id: 'cosmic',
    rarity: 'mythic',
    cost: 8500,
    unlockedByDefault: false,
    palette: {
      faceTop: '#4a1d96',
      faceBottom: '#14092e',
      rim: '#c77dff',
      pip: '#e0f2fe',
      pipGlow: 'rgba(199, 125, 255, 0.9)',
      accent: '#c77dff',
    },
  },
];

export const SKIN_BY_ID = Object.freeze(
  Object.fromEntries(DICE_SKINS.map((s) => [s.id, s]))
);

/**
 * 3 Treasure Chest Tiers with transparent odds summing to EXACTLY 100%
 * (Required by Yandex Games moderation transparency rules).
 */
export const CHESTS = [
  {
    id: 'wooden',
    icon: '🪵',
    goldCost: 350,
    allowRewarded: true,
    cooldownSec: 180,
    accent: '#c68b59',
    odds: [
      { rarity: 'common', chance: 65 },
      { rarity: 'rare', chance: 28 },
      { rarity: 'epic', chance: 6 },
      { rarity: 'mythic', chance: 1 },
    ],
  },
  {
    id: 'gilded',
    icon: '🏆',
    goldCost: 1100,
    allowRewarded: true,
    cooldownSec: 480,
    accent: '#f8d36f',
    odds: [
      { rarity: 'common', chance: 25 },
      { rarity: 'rare', chance: 48 },
      { rarity: 'epic', chance: 22 },
      { rarity: 'mythic', chance: 5 },
    ],
  },
  {
    id: 'arcane',
    icon: '🔮',
    goldCost: 2800,
    allowRewarded: false,
    cooldownSec: 0,
    accent: '#9b5de5',
    odds: [
      { rarity: 'common', chance: 0 },
      { rarity: 'rare', chance: 35 },
      { rarity: 'epic', chance: 48 },
      { rarity: 'mythic', chance: 17 },
    ],
  },
];

export const CHEST_BY_ID = Object.freeze(
  Object.fromEntries(CHESTS.map((c) => [c.id, c]))
);

/**
 * 6 Multi-Platform In-App Products (VK Votes, OKs, Yandex Yans).
 * Exact IDs synced with VK Games, OK Games, and Yandex Games Consoles.
 */
export const SHOP_PRODUCTS = [
  {
    id: 'gold_pack_s',
    yansPrice: 25,
    vkPrice: 4,
    okPrice: 25,
    adFreeMode: 'rewarded',
    icon: '🪙',
    permanent: false,
    badge: 'popular',
    reward: { gold: 600 },
  },
  {
    id: 'shields_5',
    yansPrice: 19,
    vkPrice: 3,
    okPrice: 19,
    adFreeMode: 'rewarded',
    icon: '🛡️',
    permanent: false,
    badge: null,
    reward: { shields: 2 },
  },
  {
    id: 'starter_pack',
    yansPrice: 29,
    vkPrice: 5,
    okPrice: 29,
    adFreeMode: 'gold',
    goldPrice: 2200,
    icon: '🎁',
    permanent: true,
    badge: 'best_value',
    reward: { gold: 800, shields: 5, skinId: 'royal_gold' },
  },
  {
    id: 'gold_pack_l',
    yansPrice: 69,
    vkPrice: 10,
    okPrice: 69,
    adFreeMode: 'gold',
    goldPrice: 1200,
    icon: '💎',
    permanent: false,
    badge: 'bonus',
    reward: { shields: 5 },
  },
  {
    id: 'vip_crown',
    yansPrice: 99,
    vkPrice: 15,
    okPrice: 99,
    adFreeMode: 'gold',
    goldPrice: 6500,
    icon: '👑',
    permanent: true,
    badge: 'vip',
    reward: { vip: true, shields: 5 },
  },
  {
    id: 'no_ads',
    yansPrice: 49,
    vkPrice: 8,
    okPrice: 49,
    adFreeMode: 'hidden',
    icon: '🚫',
    permanent: true,
    badge: 'popular',
    reward: { noAds: true, gold: 500 },
  },
];

export const SHOP_PRODUCT_BY_ID = Object.freeze(
  Object.fromEntries(SHOP_PRODUCTS.map((p) => [p.id, p]))
);

/**
 * 7-Day Daily Vault Login Rewards
 */
export const DAILY_REWARDS = [
  { day: 1, gold: 300, shields: 0, icon: '🪙' },
  { day: 2, gold: 250, shields: 1, icon: '🛡️' },
  { day: 3, gold: 600, shields: 0, icon: '💰' },
  { day: 4, gold: 450, shields: 2, icon: '🛡️' },
  { day: 5, gold: 1200, shields: 0, icon: '🏆' },
  { day: 6, gold: 800, shields: 3, icon: '💎' },
  { day: 7, gold: 2500, shields: 3, icon: '👑' },
];

/**
 * 6 Engaging Progression / Repeatable Missions
 */
export const MISSIONS = [
  {
    id: 'm_rolls',
    icon: '🎲',
    statKey: 'totalRolls',
    target: 15,
    stepIncrement: 20,
    rewardGold: 400,
    rewardShields: 0,
  },
  {
    id: 'm_pairs',
    icon: '⚜️',
    statKey: 'combosScored',
    target: 10,
    stepIncrement: 15,
    rewardGold: 450,
    rewardShields: 0,
  },
  {
    id: 'm_cashout',
    icon: '💰',
    statKey: 'totalCashOuts',
    target: 3,
    stepIncrement: 4,
    rewardGold: 500,
    rewardShields: 1,
  },
  {
    id: 'm_fever',
    icon: '🔥',
    statKey: 'feverActivations',
    target: 2,
    stepIncrement: 3,
    rewardGold: 600,
    rewardShields: 1,
  },
  {
    id: 'm_chests',
    icon: '🗝️',
    statKey: 'chestsOpened',
    target: 1,
    stepIncrement: 2,
    rewardGold: 650,
    rewardShields: 0,
  },
  {
    id: 'm_big_pot',
    icon: '👑',
    statKey: 'bestRun',
    target: 1500,
    stepIncrement: 2500,
    rewardGold: 1200,
    rewardShields: 2,
  },
];

export const MISSION_BY_ID = Object.freeze(
  Object.fromEntries(MISSIONS.map((m) => [m.id, m]))
);

export const RARITY_COLORS = Object.freeze({
  common: '#9ec4b5',
  rare: '#60a5fa',
  epic: '#c77dff',
  mythic: '#ffd166',
});
