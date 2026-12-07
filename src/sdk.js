// Dice Vault: Royal Run — Multi-Platform SDK Adapter (VK Bridge + OK FAPI5 + Yandex Games v2 + Local Mock)
// Zero external dependencies. Cleanly abstracts Ads, Payments, Cloud Save, Leaderboards, Lifecycle Pause, and Viral Social APIs.

import { SHOP_PRODUCTS } from './gameData.js';

export const SAVE_STORAGE_KEY = 'dice_vault_save_v1';
export const LEADERBOARD_NAME = 'royal_vault_score';

const SUPPORTED_LANGS = ['ru', 'en', 'tr', 'es', 'de', 'pt'];

let _platform = 'mock'; // 'vk' | 'ok' | 'yandex' | 'mock'
let _isVKBridgeOK = false; // true when VK Game is cross-published inside Odnoklassniki (vk_client=ok)
let _supportsFavorites = false;
let _mockCurrencyOverride = null; // optional ?platform=vk|ok preview in mock mode
let _ysdk = null;
let _player = null;
let _payments = null;
let _leaderboards = null;
let _vkBridge = null;
let _okReady = false;
let _okAdLoaded = false;

let _isMock = true;
let _initialized = false;
let _loadingReadySent = false;
let _gameplayActive = false;
let _adOpen = false;
let _detectedLang = 'ru';
let _mockBestScore = 0;

// Pending OK FAPI5 callback resolvers routed via window.API_callback
const _okPending = {
  loadAd: null,
  showLoadedAd: null,
  showAd: null,
  showPayment: null,
  showInvite: null,
  postMediatopic: null,
};

const _visibilityListeners = new Set();
let _visibilityBound = false;

const MOCK_LEADERBOARD_BASE = [
  { name: 'EmeraldKing', score: 128400 },
  { name: 'ЗолотойМастер', score: 94200 },
  { name: 'ArcaneRoller', score: 67850 },
  { name: 'КубУдачи', score: 45100 },
  { name: 'VaultRunner', score: 31900 },
  { name: 'GildedFox', score: 19400 },
  { name: 'DragonDice', score: 11250 },
  { name: 'RelicHunter', score: 5800 },
];

function isDocHidden() {
  return typeof document !== 'undefined' && Boolean(document.hidden);
}

function getSearchParams() {
  try {
    if (typeof window !== 'undefined' && window.location?.search) {
      return new URLSearchParams(window.location.search);
    }
  } catch {}
  return new URLSearchParams();
}

function normalizeLang(raw, fallback = 'ru') {
  const code = String(raw || fallback).toLowerCase().slice(0, 2);
  return SUPPORTED_LANGS.includes(code) ? code : fallback;
}

function detectBrowserLang() {
  try {
    const raw =
      (typeof navigator !== 'undefined' &&
        (navigator.language || (navigator.languages && navigator.languages[0]))) ||
      'ru';
    return normalizeLang(raw, 'en');
  } catch {
    return 'ru';
  }
}

function notifyVisibility(paused) {
  for (const cb of _visibilityListeners) {
    try {
      cb(paused);
    } catch (err) {
      console.warn('[SDK] visibility callback error:', err);
    }
  }
}

function bindGlobalVisibility() {
  if (_visibilityBound || typeof document === 'undefined') return;
  _visibilityBound = true;

  document.addEventListener('visibilitychange', () => {
    const hidden = document.hidden;
    if (hidden) {
      if (_gameplayActive) gameplayStop();
      notifyVisibility(true);
    } else if (!_adOpen) {
      notifyVisibility(false);
    }
  });

  if (typeof window !== 'undefined') {
    window.addEventListener('blur', () => {
      if (!_adOpen) notifyVisibility(true);
    });
    window.addEventListener('focus', () => {
      if (!isDocHidden() && !_adOpen) notifyVisibility(false);
    });
  }
}

function setupOKCallbackRouter() {
  if (typeof window === 'undefined') return;
  window.API_callback = (method, result, data) => {
    if (method === 'loadAd') {
      _okAdLoaded = result === 'ok';
      const resolver = _okPending.loadAd;
      _okPending.loadAd = null;
      resolver?.({ result, data });
      return;
    }

    if (method === 'showLoadedAd') {
      _okAdLoaded = false;
      const resolver = _okPending.showLoadedAd;
      _okPending.showLoadedAd = null;
      resolver?.({ result, data });
      // Automatically preload next ad after display completes
      try {
        window.FAPI?.UI?.loadAd?.();
      } catch {}
      return;
    }

    if (method === 'showAd') {
      const resolver = _okPending.showAd;
      _okPending.showAd = null;
      resolver?.({ result, data });
      return;
    }

    if (method === 'showPayment') {
      const resolver = _okPending.showPayment;
      _okPending.showPayment = null;
      resolver?.({ result, data });
      return;
    }

    if (method === 'showInvite') {
      const resolver = _okPending.showInvite;
      _okPending.showInvite = null;
      resolver?.({ result, data });
      return;
    }

    if (method === 'postMediatopic') {
      const resolver = _okPending.postMediatopic;
      _okPending.postMediatopic = null;
      resolver?.({ result, data });
    }
  };
}

function awaitOKCallback(slot, triggerFn, timeoutMs = 45000) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (payload) => {
      if (settled) return;
      settled = true;
      if (_okPending[slot] === finish) _okPending[slot] = null;
      clearTimeout(timer);
      resolve(payload);
    };
    const timer = setTimeout(() => finish({ result: 'error', data: 'timeout' }), timeoutMs);
    _okPending[slot] = finish;
    try {
      triggerFn();
    } catch (err) {
      finish({ result: 'error', data: err?.message || 'invoke_error' });
    }
  });
}

function getActiveStorageKey() {
  return _isVKBridgeOK || _platform === 'ok' ? `${SAVE_STORAGE_KEY}_ok` : SAVE_STORAGE_KEY;
}

function applyVKInsets({ topInset = null, bannerHeight = null } = {}) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (topInset !== null && Number.isFinite(topInset)) {
    root.style.setProperty('--vk-top-inset', `${Math.max(0, Math.round(topInset))}px`);
  }
  if (bannerHeight !== null && Number.isFinite(bannerHeight)) {
    root.style.setProperty('--vk-banner-height', `${Math.max(0, Math.round(bannerHeight))}px`);
  }
}

function withTimeout(promise, ms = 1800, label = 'timeout') {
  return Promise.race([
    Promise.resolve(promise),
    new Promise((_, reject) => setTimeout(() => reject(new Error(label)), ms)),
  ]);
}

async function initVKAdapter(params) {
  const bridge = window.vkBridge;
  if (!bridge || typeof bridge.send !== 'function') return false;

  const inIframe = typeof window !== 'undefined' && window.self !== window.top;
  const isInVKContext =
    params.has('vk_app_id') ||
    params.has('vk_user_id') ||
    params.has('vk_platform') ||
    params.has('vk_client') ||
    (typeof bridge.isEmbedded === 'function' && bridge.isEmbedded()) ||
    (typeof bridge.isWebView === 'function' && bridge.isWebView()) ||
    inIframe;
  if (!isInVKContext) return false;

  try {
    await withTimeout(bridge.send('VKWebAppInit'), 1800, 'VKWebAppInit timeout');
    _vkBridge = bridge;
    _platform = 'vk';
    _isMock = false;

    // Detect VK Games auto-published inside Odnoklassniki (vk_client=ok)
    const vkClient = String(params.get('vk_client') || '').toLowerCase();
    const vkPlatform = String(params.get('vk_platform') || '').toLowerCase();
    _isVKBridgeOK = vkClient === 'ok' || vkPlatform.includes('ok');

    // Reserve safe top clearance for native VK/OK mobile floating capsule (••• | ×)
    const isMobileClient =
      vkPlatform.startsWith('mobile_') || vkPlatform === 'mobile_web' || vkPlatform === 'ipad';
    if (isMobileClient) {
      applyVKInsets({ topInset: 46 });
    }

    // VKWebAppAddToFavorites is unsupported on OK; verify support cleanly
    if (_isVKBridgeOK) {
      _supportsFavorites = false;
    } else if (typeof bridge.supportsAsync === 'function') {
      try {
        _supportsFavorites = Boolean(await bridge.supportsAsync('VKWebAppAddToFavorites'));
      } catch {
        _supportsFavorites = true;
      }
    } else {
      _supportsFavorites = true;
    }

    const vkLang = params.get('vk_language');
    _detectedLang = vkLang ? normalizeLang(vkLang, 'ru') : 'ru';

    if (typeof bridge.subscribe === 'function') {
      bridge.subscribe((event) => {
        const type = event?.detail?.type;
        const data = event?.detail?.data || {};
        if (type === 'VKWebAppViewHide') {
          if (_gameplayActive) gameplayStop();
          notifyVisibility(true);
        } else if (type === 'VKWebAppViewRestore') {
          if (!_adOpen && !isDocHidden()) notifyVisibility(false);
        } else if (type === 'VKWebAppUpdateConfig') {
          if (data.insets && typeof data.insets.top === 'number') {
            applyVKInsets({ topInset: Math.max(data.insets.top, isMobileClient ? 44 : 0) });
          }
        } else if (type === 'VKWebAppBannerAdUpdated') {
          const h = data.result === false ? 0 : Number(data.banner_height || 0);
          applyVKInsets({ bannerHeight: h });
        } else if (type === 'VKWebAppBannerAdClosedByUser') {
          applyVKInsets({ bannerHeight: 0 });
        }
      });
    }

    // Warm up VK/OK native ads availability cache (recommended by VK moderation guide)
    bridge.send('VKWebAppCheckNativeAds', { ad_format: 'reward' }).catch(() => {});
    bridge.send('VKWebAppCheckNativeAds', { ad_format: 'interstitial' }).catch(() => {});

    return true;
  } catch (err) {
    console.warn('[SDK] VKWebAppInit failed:', err);
    _vkBridge = null;
    return false;
  }
}

async function initOKAdapter(params) {
  const fapi = window.FAPI;
  if (!fapi || typeof fapi.init !== 'function') return false;

  const rParams =
    typeof fapi.Util?.getRequestParameters === 'function'
      ? fapi.Util.getRequestParameters()
      : {};
  const apiServer = params.get('api_server') || rParams.api_server;
  const apiConnection = params.get('apiconnection') || rParams.apiconnection;

  if (!apiServer || !apiConnection) return false;

  setupOKCallbackRouter();

  const okInit = await new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(() => {
      if (!done) {
        done = true;
        resolve(false);
      }
    }, 3500);

    try {
      fapi.init(
        apiServer,
        apiConnection,
        () => {
          if (!done) {
            done = true;
            clearTimeout(timer);
            resolve(true);
          }
        },
        (err) => {
          console.warn('[SDK] FAPI.init error:', err);
          if (!done) {
            done = true;
            clearTimeout(timer);
            resolve(false);
          }
        }
      );
    } catch (err) {
      console.warn('[SDK] FAPI.init threw:', err);
      if (!done) {
        done = true;
        clearTimeout(timer);
        resolve(false);
      }
    }
  });

  if (!okInit) return false;

  _okReady = true;
  _platform = 'ok';
  _isMock = false;
  _detectedLang = normalizeLang(params.get('lang') || rParams.lang || 'ru', 'ru');

  // Preload rewarded/interstitial ad right after FAPI.init
  try {
    window.FAPI?.UI?.loadAd?.();
  } catch {}

  return true;
}

async function initYandexAdapter() {
  if (!window.YaGames || typeof window.YaGames.init !== 'function') return false;
  try {
    _ysdk = await window.YaGames.init();
    _platform = 'yandex';
    _isMock = false;

    const sdkLang = _ysdk?.environment?.i18n?.lang;
    if (sdkLang) {
      _detectedLang = normalizeLang(sdkLang, 'en');
    }

    if (typeof _ysdk.on === 'function') {
      _ysdk.on('game_api_pause', () => {
        if (_gameplayActive) gameplayStop();
        notifyVisibility(true);
      });
      _ysdk.on('game_api_resume', () => {
        if (!_adOpen && !isDocHidden()) notifyVisibility(false);
      });
    }

    try {
      _player = await _ysdk.getPlayer({ scopes: false });
    } catch (err) {
      console.warn('[SDK] getPlayer fallback:', err);
      _player = null;
    }

    try {
      if (typeof _ysdk.getLeaderboards === 'function') {
        _leaderboards = await _ysdk.getLeaderboards();
      }
    } catch (err) {
      console.warn('[SDK] getLeaderboards unavailable:', err);
    }

    try {
      if (typeof _ysdk.getPayments === 'function') {
        _payments = await _ysdk.getPayments({ signed: false });
      }
    } catch (err) {
      console.warn('[SDK] getPayments unavailable:', err);
    }

    return true;
  } catch (err) {
    console.warn('[SDK] YaGames.init failed:', err);
    _ysdk = null;
    return false;
  }
}

export async function initSDK() {
  if (_initialized) {
    return {
      platform: _platform,
      ysdk: _ysdk,
      player: _player,
      lang: _detectedLang,
      isMock: _isMock,
      lbAvailable: Boolean(_leaderboards),
      paymentsAvailable: Boolean(_payments || _platform === 'yandex'),
      currencyCode: getCurrencyCode(),
      supportsSocialViral: supportsSocialViral(),
      supportsFavorites: supportsFavorites(),
      supportsPaidIAP: supportsPaidIAP(),
    };
  }

  bindGlobalVisibility();
  _detectedLang = detectBrowserLang();

  const params = getSearchParams();
  const isStandaloneLocalDev =
    typeof window !== 'undefined' &&
    window.self === window.top &&
    (window.location?.protocol === 'file:' ||
      window.location?.hostname === 'localhost' ||
      window.location?.hostname === '127.0.0.1' ||
      window.location?.hostname === '[::1]');

  // Optional local QA preview query (?platform=vk or ?platform=ok)
  const previewParam = params.get('platform');
  if (isStandaloneLocalDev && (previewParam === 'vk' || previewParam === 'ok' || previewParam === 'yandex')) {
    _mockCurrencyOverride = previewParam;
  }

  if (!isStandaloneLocalDev && typeof window !== 'undefined') {
    const hasVKHint = Boolean(window.vkBridge) && (params.has('vk_app_id') || params.has('vk_user_id') || (!window.FAPI && !window.YaGames));
    const hasOKHint = Boolean(window.FAPI) && (params.has('api_server') || params.has('apiconnection'));

    let connected = false;
    if (hasVKHint) {
      connected = await initVKAdapter(params);
    }
    if (!connected && hasOKHint) {
      connected = await initOKAdapter(params);
    }
    if (!connected && window.YaGames) {
      connected = await initYandexAdapter();
    }
    if (!connected && window.vkBridge && !hasVKHint) {
      connected = await initVKAdapter(params);
    }
    if (!connected && window.FAPI && !hasOKHint) {
      connected = await initOKAdapter(params);
    }

    if (!connected) {
      _platform = 'mock';
      _isMock = true;
    }
  } else {
    _platform = 'mock';
    _isMock = true;
  }

  _initialized = true;
  return {
    platform: _platform,
    ysdk: _ysdk,
    player: _player,
    lang: _detectedLang,
    isMock: _isMock,
    lbAvailable: Boolean(_leaderboards),
    paymentsAvailable: Boolean(_payments || _platform === 'yandex'),
    currencyCode: getCurrencyCode(),
    supportsSocialViral: supportsSocialViral(),
    supportsFavorites: supportsFavorites(),
    supportsPaidIAP: supportsPaidIAP(),
  };
}

export function supportsFavorites() {
  if (_platform === 'vk') return _supportsFavorites && !_isVKBridgeOK;
  if (_platform === 'mock') return _mockCurrencyOverride !== 'yandex' && _mockCurrencyOverride !== 'ok';
  return false;
}

export function supportsPaidIAP() {
  // Pure ad-monetized v1.0 for VK & OK (VKWebAppShowOrderBox requires a payments callback backend).
  // Yandex Games supports serverless client-side payments via ysdk.getPayments().
  if (_platform === 'yandex') return Boolean(_payments);
  return false;
}

export function getPlatform() {
  return _platform;
}

export function isMockMode() {
  return _isMock;
}

export function getDetectedLang() {
  return _detectedLang;
}

export function supportsSocialViral() {
  if (_platform === 'vk' || _platform === 'ok') return true;
  if (_platform === 'mock') return _mockCurrencyOverride !== 'yandex';
  return false;
}

export function getCurrencyCode() {
  if (_platform === 'vk' && _isVKBridgeOK) return 'OK';
  const effective = _platform === 'mock' && _mockCurrencyOverride ? _mockCurrencyOverride : _platform;
  if (effective === 'vk') return 'VK_VOTES';
  if (effective === 'ok') return 'OK';
  return 'YAN';
}

export function onVisibilityChange(cb) {
  if (typeof cb !== 'function') return () => {};
  _visibilityListeners.add(cb);
  return () => _visibilityListeners.delete(cb);
}

export function loadingReady() {
  if (_loadingReadySent) return;
  _loadingReadySent = true;
  try {
    _ysdk?.features?.LoadingAPI?.ready?.();
  } catch (err) {
    console.warn('[SDK] LoadingAPI.ready error:', err);
  }
}

export function gameplayStart() {
  if (_gameplayActive) return;
  _gameplayActive = true;
  try {
    _ysdk?.features?.GameplayAPI?.start?.();
  } catch (err) {
    console.warn('[SDK] GameplayAPI.start error:', err);
  }
}

export function gameplayStop() {
  if (!_gameplayActive) return;
  _gameplayActive = false;
  try {
    _ysdk?.features?.GameplayAPI?.stop?.();
  } catch (err) {
    console.warn('[SDK] GameplayAPI.stop error:', err);
  }
}

export function showFullscreenAdv({ onClose, onError, onOpen } = {}) {
  const wasPlaying = _gameplayActive;
  const enterAd = () => {
    _adOpen = true;
    if (wasPlaying) gameplayStop();
    notifyVisibility(true);
    try {
      onOpen?.();
    } catch {}
  };
  const exitAd = (wasShown) => {
    _adOpen = false;
    if (!isDocHidden()) notifyVisibility(false);
    if (wasPlaying) gameplayStart();
    try {
      onClose?.(Boolean(wasShown));
    } catch {}
  };
  const failAd = (err) => {
    _adOpen = false;
    if (!isDocHidden()) notifyVisibility(false);
    if (wasPlaying) gameplayStart();
    try {
      onError?.(err);
    } catch {}
  };

  // VK Bridge interstitial (works automatically in both VK and OK cross-published apps)
  if (_platform === 'vk' && _vkBridge) {
    enterAd();
    _vkBridge
      .send('VKWebAppCheckNativeAds', { ad_format: 'interstitial' })
      .catch(() => ({ result: true }))
      .then((check) => {
        if (check && check.result === false) {
          failAd('no_ad_fill');
          return;
        }
        return _vkBridge
          .send('VKWebAppShowNativeAds', { ad_format: 'interstitial' })
          .then((res) => exitAd(Boolean(res?.result)))
          .catch((err) => failAd(err));
      });
    return;
  }

  // OK FAPI5 interstitial
  if (_platform === 'ok' && _okReady && typeof window !== 'undefined' && window.FAPI?.UI) {
    enterAd();
    (async () => {
      if (typeof window.FAPI.UI.showAd === 'function') {
        const res = await awaitOKCallback('showAd', () => window.FAPI.UI.showAd(), 25000);
        if (res.result === 'ok') exitAd(true);
        else failAd(res.data);
      } else {
        if (!_okAdLoaded) {
          await awaitOKCallback('loadAd', () => window.FAPI.UI.loadAd(), 8000);
        }
        if (!_okAdLoaded) {
          failAd('ad_not_loaded');
          return;
        }
        const res = await awaitOKCallback('showLoadedAd', () => window.FAPI.UI.showLoadedAd(), 35000);
        if (res.result === 'ok') exitAd(true);
        else failAd(res.data);
      }
    })();
    return;
  }

  // Yandex Games v2 interstitial
  if (_platform === 'yandex' && _ysdk?.adv?.showFullscreenAdv) {
    try {
      _ysdk.adv.showFullscreenAdv({
        callbacks: {
          onOpen: enterAd,
          onClose: (wasShown) => exitAd(wasShown),
          onError: failAd,
        },
      });
      return;
    } catch (err) {
      failAd(err);
      return;
    }
  }

  // Local mock mode
  enterAd();
  setTimeout(() => {
    exitAd(true);
  }, 180);
}

export function showRewardedVideo({ onRewarded, onClose, onError, onOpen } = {}) {
  const wasPlaying = _gameplayActive;
  let rewarded = false;

  const enterAd = () => {
    _adOpen = true;
    if (wasPlaying) gameplayStop();
    notifyVisibility(true);
    try {
      onOpen?.();
    } catch {}
  };

  const exitAd = () => {
    _adOpen = false;
    if (!isDocHidden()) notifyVisibility(false);
    if (wasPlaying) gameplayStart();
    try {
      onClose?.(rewarded);
    } catch {}
  };

  const failAd = (err) => {
    _adOpen = false;
    if (!isDocHidden()) notifyVisibility(false);
    if (wasPlaying) gameplayStart();
    try {
      onError?.(err);
    } catch {}
  };

  // VK Bridge Rewarded Video (pre-checks availability per VK moderation guidelines)
  if (_platform === 'vk' && _vkBridge) {
    enterAd();
    _vkBridge
      .send('VKWebAppCheckNativeAds', { ad_format: 'reward' })
      .catch(() => ({ result: true }))
      .then((check) => {
        if (check && check.result === false) {
          failAd('no_ad_fill');
          return;
        }
        return _vkBridge
          .send('VKWebAppShowNativeAds', { ad_format: 'reward' })
          .then((res) => {
            if (res && res.result === true) {
              rewarded = true;
              try {
                onRewarded?.();
              } catch {}
              exitAd();
            } else {
              failAd('not_rewarded');
            }
          })
          .catch((err) => failAd(err));
      });
    return;
  }

  // OK FAPI5 Rewarded Video — strictly grants reward ONLY on result === 'ok' && data === 'ad_shown'
  if (_platform === 'ok' && _okReady && typeof window !== 'undefined' && window.FAPI?.UI) {
    enterAd();
    (async () => {
      if (!_okAdLoaded) {
        await awaitOKCallback('loadAd', () => window.FAPI.UI.loadAd(), 8000);
      }
      if (!_okAdLoaded) {
        failAd('ad_not_loaded');
        return;
      }
      const res = await awaitOKCallback('showLoadedAd', () => window.FAPI.UI.showLoadedAd(), 45000);
      if (res.result === 'ok' && res.data === 'ad_shown') {
        rewarded = true;
        try {
          onRewarded?.();
        } catch {}
        exitAd();
      } else {
        failAd(res.data || 'ad_not_completed');
      }
    })();
    return;
  }

  // Yandex Games v2 Rewarded Video
  if (_platform === 'yandex' && _ysdk?.adv?.showRewardedVideo) {
    try {
      _ysdk.adv.showRewardedVideo({
        callbacks: {
          onOpen: enterAd,
          onRewarded: () => {
            rewarded = true;
            try {
              onRewarded?.();
            } catch {}
          },
          onClose: exitAd,
          onError: failAd,
        },
      });
      return;
    } catch (err) {
      failAd(err);
      return;
    }
  }

  // Local mock mode
  enterAd();
  setTimeout(() => {
    rewarded = true;
    try {
      onRewarded?.();
    } catch {}
    exitAd();
  }, 260);
}

export function showBannerAdv() {
  try {
    if (_platform === 'vk' && _vkBridge) {
      _vkBridge.send('VKWebAppShowBannerAd', { banner_location: 'bottom' }).catch(() => {});
      return;
    }
    _ysdk?.adv?.showBannerAdv?.();
  } catch (err) {
    console.warn('[SDK] showBannerAdv error:', err);
  }
}

export function hideBannerAdv() {
  try {
    if (_platform === 'vk' && _vkBridge) {
      _vkBridge.send('VKWebAppHideBannerAd').catch(() => {});
      return;
    }
    _ysdk?.adv?.hideBannerAdv?.();
  } catch (err) {
    console.warn('[SDK] hideBannerAdv error:', err);
  }
}

export async function saveCloudData(obj) {
  const payload = { ...obj, updatedAt: Date.now() };
  const serialized = JSON.stringify(payload);

  const storageKey = getActiveStorageKey();
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(storageKey, serialized);
    }
  } catch (err) {
    console.warn('[SDK] localStorage save failed:', err);
  }

  // VK Cloud Storage
  if (_platform === 'vk' && _vkBridge) {
    try {
      await _vkBridge.send('VKWebAppStorageSet', {
        key: storageKey,
        value: serialized,
      });
    } catch (err) {
      console.warn('[SDK] VKWebAppStorageSet failed:', err);
    }
    return true;
  }

  // OK Cloud Storage
  if (_platform === 'ok' && _okReady && typeof window !== 'undefined' && window.FAPI?.Client) {
    try {
      await new Promise((resolve) => {
        window.FAPI.Client.call(
          { method: 'storage.set', key: SAVE_STORAGE_KEY, value: serialized },
          () => resolve(true)
        );
      });
    } catch (err) {
      console.warn('[SDK] OK storage.set failed:', err);
    }
    return true;
  }

  // Yandex Cloud Storage
  if (_platform === 'yandex' && _player && typeof _player.setData === 'function') {
    try {
      await _player.setData(payload, true);
    } catch (err) {
      console.warn('[SDK] player.setData failed:', err);
    }
  }
  return true;
}

export async function loadCloudData() {
  const storageKey = getActiveStorageKey();
  let localData = null;
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(storageKey);
      if (raw) localData = JSON.parse(raw);
    }
  } catch (err) {
    console.warn('[SDK] localStorage parse error:', err);
  }

  let cloudData = null;

  if (_platform === 'vk' && _vkBridge) {
    try {
      const res = await withTimeout(
        _vkBridge.send('VKWebAppStorageGet', { keys: [storageKey] }),
        2000,
        'VKWebAppStorageGet timeout'
      );
      const raw = res?.keys?.[0]?.value;
      if (raw) cloudData = JSON.parse(raw);
    } catch (err) {
      console.warn('[SDK] VKWebAppStorageGet failed:', err);
    }
  } else if (_platform === 'ok' && _okReady && typeof window !== 'undefined' && window.FAPI?.Client) {
    try {
      cloudData = await new Promise((resolve) => {
        const timer = setTimeout(() => resolve(null), 2500);
        window.FAPI.Client.call(
          { method: 'storage.get', keys: SAVE_STORAGE_KEY },
          (status, data) => {
            clearTimeout(timer);
            try {
              const raw = data?.data?.[SAVE_STORAGE_KEY];
              resolve(raw ? JSON.parse(raw) : null);
            } catch {
              resolve(null);
            }
          }
        );
      });
    } catch (err) {
      console.warn('[SDK] OK storage.get failed:', err);
    }
  } else if (_platform === 'yandex' && _player && typeof _player.getData === 'function') {
    try {
      const res = await _player.getData();
      if (res && Object.keys(res).length > 0) {
        cloudData = res;
      }
    } catch (err) {
      console.warn('[SDK] player.getData failed:', err);
    }
  }

  if (cloudData && localData) {
    const cloudTs = Number(cloudData.updatedAt || 0);
    const localTs = Number(localData.updatedAt || 0);
    return cloudTs >= localTs ? cloudData : localData;
  }
  return cloudData || localData || null;
}

export async function submitLeaderboardScore(score) {
  const numericScore = Math.max(0, Math.floor(Number(score) || 0));
  if (numericScore > _mockBestScore) {
    _mockBestScore = numericScore;
  }

  if (_platform === 'yandex' && _leaderboards && typeof _leaderboards.setLeaderboardScore === 'function') {
    try {
      await _leaderboards.setLeaderboardScore(LEADERBOARD_NAME, numericScore);
      return true;
    } catch (err) {
      console.warn('[SDK] setLeaderboardScore error:', err);
    }
  }
  return true;
}

export async function showLeaderboardBox(score = 0) {
  const numericScore = Math.max(_mockBestScore, Math.floor(Number(score) || 0));
  if (_platform === 'vk' && _vkBridge) {
    try {
      await _vkBridge.send('VKWebAppShowLeaderBoardBox', { user_result: numericScore });
      return true;
    } catch (err) {
      console.warn('[SDK] VKWebAppShowLeaderBoardBox error:', err);
    }
  }
  return false;
}

export async function getLeaderboardEntries(playerBestScore = 0) {
  const best = Math.max(_mockBestScore, Math.floor(Number(playerBestScore) || 0));

  if (_platform === 'yandex' && _leaderboards && typeof _leaderboards.getLeaderboardEntries === 'function') {
    try {
      const res = await _leaderboards.getLeaderboardEntries(LEADERBOARD_NAME, {
        quantityTop: 10,
        includeUser: true,
        quantityAround: 3,
      });
      if (res && Array.isArray(res.entries) && res.entries.length > 0) {
        const entries = res.entries.map((entry) => ({
          rank: entry.rank,
          name: entry.player?.publicName || 'Vault Raider',
          score: entry.score,
          isPlayer:
            Boolean(_player?.getUniqueID) &&
            entry.player?.uniqueID === _player.getUniqueID(),
        }));
        const userEntry = entries.find((e) => e.isPlayer);
        return {
          entries,
          playerRank: userEntry ? userEntry.rank : res.userRank || null,
          isMock: false,
        };
      }
    } catch (err) {
      console.warn('[SDK] getLeaderboardEntries error:', err);
    }
  }

  const combined = [
    ...MOCK_LEADERBOARD_BASE.map((e) => ({ ...e, isPlayer: false })),
    { name: 'YOU', score: best, isPlayer: true },
  ].sort((a, b) => b.score - a.score);

  const entries = combined.map((item, idx) => ({
    rank: idx + 1,
    name: item.name,
    score: item.score,
    isPlayer: item.isPlayer,
  }));

  const me = entries.find((e) => e.isPlayer);
  return {
    entries: entries.slice(0, 10),
    playerRank: me ? me.rank : null,
    isMock: _platform !== 'yandex',
  };
}

export async function getPurchasesCatalog() {
  const currencyCode = getCurrencyCode();

  if (_platform === 'yandex' && _payments && typeof _payments.getCatalog === 'function') {
    try {
      const catalog = await _payments.getCatalog();
      if (Array.isArray(catalog) && catalog.length > 0) {
        return catalog.map((item) => ({
          id: item.id,
          title: item.title,
          description: item.description,
          price: item.price,
          priceValue: item.priceValue,
          priceCurrencyCode: item.priceCurrencyCode || 'YAN',
        }));
      }
    } catch (err) {
      console.warn('[SDK] getCatalog error:', err);
    }
  }

  return SHOP_PRODUCTS.map((p) => {
    const val =
      currencyCode === 'VK_VOTES'
        ? p.vkPrice
        : currencyCode === 'OK'
        ? p.okPrice
        : p.yansPrice;
    return {
      id: p.id,
      priceValue: String(val),
      priceCurrencyCode: currencyCode,
      price: null, // Engine/UI formats with localized currency string
    };
  });
}

export async function getOwnedPurchases() {
  if (_platform === 'yandex' && _payments && typeof _payments.getPurchases === 'function') {
    try {
      const purchases = await _payments.getPurchases();
      if (Array.isArray(purchases)) {
        return purchases.map((p) => ({
          productID: p.productID,
          purchaseToken: p.purchaseToken || null,
        }));
      }
    } catch (err) {
      console.warn('[SDK] getPurchases error:', err);
    }
  }
  return [];
}

export async function purchaseProduct(id, meta = {}) {
  const productDef = SHOP_PRODUCTS.find((p) => p.id === id);

  // VK Games Order Box (Votes)
  if (_platform === 'vk' && _vkBridge) {
    try {
      const res = await _vkBridge.send('VKWebAppShowOrderBox', {
        type: 'item',
        item: id,
      });
      const ok = Boolean(res?.success || res?.status === 'chargeable');
      return { ok, productId: id, purchaseToken: res?.order_id || null, isMock: false };
    } catch (err) {
      console.warn('[SDK] VKWebAppShowOrderBox cancelled/failed:', err);
      return { ok: false, productId: id, error: err?.message || 'cancelled' };
    }
  }

  // OK Games FAPI5 Payment (OKs)
  if (_platform === 'ok' && _okReady && typeof window !== 'undefined' && window.FAPI?.UI) {
    const title = meta.title || id;
    const desc = meta.description || title;
    const price = productDef?.okPrice ?? 29;
    const res = await awaitOKCallback(
      'showPayment',
      () => window.FAPI.UI.showPayment(title, desc, id, price, null, null, 'ok', 'true'),
      90000
    );
    return {
      ok: res.result === 'ok',
      productId: id,
      purchaseToken: res.data || null,
      isMock: false,
    };
  }

  // Yandex Games v2 Payments (Yans)
  if (_platform === 'yandex' && _payments && typeof _payments.purchase === 'function') {
    try {
      const purchase = await _payments.purchase({ id });
      if (productDef && !productDef.permanent && purchase?.purchaseToken) {
        try {
          await _payments.consumePurchase(purchase.purchaseToken);
        } catch (consumeErr) {
          console.warn('[SDK] consumePurchase warning:', consumeErr);
        }
      }
      return {
        ok: true,
        productId: id,
        purchaseToken: purchase?.purchaseToken || null,
        isMock: false,
      };
    } catch (err) {
      console.warn('[SDK] purchase cancelled/failed:', err);
      return { ok: false, productId: id, error: err?.message || 'cancelled' };
    }
  }

  // Local mock mode instant QA purchase
  await new Promise((r) => setTimeout(r, 150));
  return {
    ok: true,
    productId: id,
    purchaseToken: `mock_${id}_${Date.now()}`,
    isMock: true,
  };
}

// === Social & Viral APIs (VK Games + OK Games + Local Mock) ===

export async function inviteFriends(message = '') {
  if (_platform === 'vk' && _vkBridge) {
    try {
      const res = await _vkBridge.send('VKWebAppShowInviteBox', {});
      return { ok: Boolean(res?.success !== false), isMock: false };
    } catch (err) {
      console.warn('[SDK] VKWebAppShowInviteBox cancelled/failed:', err);
      return { ok: false, error: err?.message || 'cancelled' };
    }
  }

  if (_platform === 'ok' && _okReady && typeof window !== 'undefined' && window.FAPI?.UI) {
    const res = await awaitOKCallback(
      'showInvite',
      () => window.FAPI.UI.showInvite(message || 'Присоединяйся в Сейф Кубов!', null),
      60000
    );
    return { ok: res.result === 'ok', isMock: false };
  }

  if (_platform === 'mock' && supportsSocialViral()) {
    await new Promise((r) => setTimeout(r, 140));
    return { ok: true, isMock: true };
  }

  return { ok: false, error: 'unsupported' };
}

export async function shareScore(amount, streak, customMessage = '') {
  const text =
    customMessage ||
    `Сейф Кубов: Королевский Куш — я забрал ${amount} золота на серии ${streak}!`;

  if (_platform === 'vk' && _vkBridge) {
    try {
      if (_isVKBridgeOK) {
        // In Odnoklassniki via VK Bridge, VKWebAppShowWallPostBox is unsupported; use VKWebAppShare with no VK links
        const res = await _vkBridge.send('VKWebAppShare', {});
        return { ok: Boolean(res?.result !== false), isMock: false };
      }
      const res = await _vkBridge.send('VKWebAppShowWallPostBox', { message: text });
      return { ok: Boolean(res?.post_id || res), isMock: false };
    } catch (err) {
      console.warn('[SDK] VK share cancelled/failed:', err);
      return { ok: false, error: err?.message || 'cancelled' };
    }
  }

  if (_platform === 'ok' && _okReady && typeof window !== 'undefined' && window.FAPI?.UI) {
    const res = await awaitOKCallback(
      'postMediatopic',
      () =>
        window.FAPI.UI.postMediatopic(
          {
            media: [{ type: 'text', text }],
          },
          false
        ),
      60000
    );
    return { ok: res.result === 'ok', isMock: false };
  }

  if (_platform === 'mock' && supportsSocialViral()) {
    await new Promise((r) => setTimeout(r, 140));
    return { ok: true, isMock: true };
  }

  return { ok: false, error: 'unsupported' };
}

export async function addToFavorites() {
  if (_platform === 'vk' && _vkBridge) {
    if (_isVKBridgeOK || !_supportsFavorites) {
      return { ok: false, error: 'unsupported' };
    }
    try {
      const res = await _vkBridge.send('VKWebAppAddToFavorites');
      return { ok: Boolean(res?.result !== false), isMock: false };
    } catch (err) {
      console.warn('[SDK] VKWebAppAddToFavorites cancelled/failed:', err);
      return { ok: false, error: err?.message || 'cancelled' };
    }
  }

  if (_platform === 'ok' && _okReady) {
    // OK Games does not require a separate JS modal for favorites; allow instant reward claim cleanly
    return { ok: true, isMock: false };
  }

  if (_platform === 'mock' && supportsSocialViral()) {
    await new Promise((r) => setTimeout(r, 140));
    return { ok: true, isMock: true };
  }

  return { ok: false, error: 'unsupported' };
}
