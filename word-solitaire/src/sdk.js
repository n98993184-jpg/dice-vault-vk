// Global HTML5 Game Factory — Universal 10-Platform SDK Adapter
// Zero npm dependencies. Pure ES module.
// Platforms: vk, ok (via vkBridge vk_client=ok or legacy FAPI), playgama, crazygames,
//            gd (GameDistribution), gamepix, fbinstant, jiogames, yandex, telegram, mock.

const SUPPORTED_LANGS = ['en', 'ru', 'es', 'pt', 'de', 'fr', 'tr', 'ja', 'th', 'hi'];

let _gameId = 'factory_game';
let _platform = 'mock';
let _isMock = true;
let _initialized = false;
let _loadingReadySent = false;
let _gameplayActive = false;
let _adOpen = false;
let _detectedLang = 'en';
let _supportsFavorites = false;
let _supportsSocialViral = false;

// Platform handles
let _vkBridge = null;
let _playgama = null;
let _cgSDK = null;
let _ysdk = null;
let _yPlayer = null;
let _yLeaderboards = null;
let _tgWebApp = null;
let _gdRewardCallback = null;
let _gdPauseCallback = null;
let _gdResumeCallback = null;
let _jioRewardCallback = null;
let _jioCloseCallback = null;

let _mockBestScore = 0;
const _visibilityListeners = new Set();
let _visibilityBound = false;

const MOCK_LEADERBOARD_BASE = [
  { name: 'EmeraldKing', score: 48200 },
  { name: 'NovaFlow', score: 36900 },
  { name: 'ЗолотойМастер', score: 28450 },
  { name: 'SakuraZen', score: 21300 },
  { name: 'PrismKnight', score: 15800 },
  { name: 'WordSage', score: 11200 },
  { name: 'CrystalAce', score: 7400 },
  { name: 'HexaRunner', score: 4100 },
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

function normalizeLang(raw, fallback = 'en') {
  const code = String(raw || fallback).toLowerCase().slice(0, 2);
  return SUPPORTED_LANGS.includes(code) ? code : fallback;
}

function detectBrowserLang() {
  try {
    const raw =
      (typeof navigator !== 'undefined' &&
        (navigator.language || (navigator.languages && navigator.languages[0]))) ||
      'en';
    return normalizeLang(raw, 'en');
  } catch {
    return 'en';
  }
}

function setRootCssVar(name, value) {
  try {
    if (typeof document !== 'undefined' && document.documentElement?.style) {
      document.documentElement.style.setProperty(name, value);
    }
  } catch {}
}

function storageKey(key) {
  return `${_gameId}__${key}`;
}

function notifyVisibility(paused) {
  for (const cb of _visibilityListeners) {
    try {
      cb(paused);
    } catch (err) {
      console.warn('[UniversalSDK] visibility listener error:', err);
    }
  }
}

function bindGlobalVisibility() {
  if (_visibilityBound || typeof document === 'undefined') return;
  _visibilityBound = true;

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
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

function makeAdLifecycle({ onOpen, onClose, onError }) {
  const wasPlaying = _gameplayActive;
  let finished = false;
  return {
    enter() {
      _adOpen = true;
      if (wasPlaying) gameplayStop();
      notifyVisibility(true);
      try {
        onOpen?.();
      } catch {}
    },
    close(arg) {
      if (finished) return;
      finished = true;
      _adOpen = false;
      if (!isDocHidden()) notifyVisibility(false);
      if (wasPlaying) gameplayStart();
      try {
        onClose?.(arg);
      } catch {}
    },
    error(err) {
      if (finished) return;
      finished = true;
      _adOpen = false;
      if (!isDocHidden()) notifyVisibility(false);
      if (wasPlaying) gameplayStart();
      try {
        onError?.(err);
      } catch {}
    },
  };
}

// ============================================================================
// Platform Initializers
// ============================================================================

function withTimeout(promise, ms = 1800, label = 'timeout') {
  return Promise.race([
    Promise.resolve(promise),
    new Promise((_, reject) => setTimeout(() => reject(new Error(label)), ms)),
  ]);
}

async function initVKOrOK(params) {
  const bridge = window.vkBridge;
  if (!bridge || typeof bridge.send !== 'function') return false;

  // Only invoke VKWebAppInit when genuinely running inside VK / OK iframe or mobile WebView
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
    const vkClient = (params.get('vk_client') || '').toLowerCase();
    _platform = vkClient === 'ok' ? 'ok' : 'vk';
    _isMock = false;
    _supportsSocialViral = true;

    const vkLang = params.get('vk_language');
    _detectedLang = vkLang ? normalizeLang(vkLang, 'ru') : 'ru';

    // Default safe-area insets for VK/OK mobile webviews
    const vkPlat = (params.get('vk_platform') || '').toLowerCase();
    const isMobileVK = vkPlat.includes('mobile') || vkPlat.includes('android') || vkPlat.includes('iphone');
    setRootCssVar('--vk-top-inset', isMobileVK ? '44px' : '0px');
    setRootCssVar('--vk-banner-height', '0px');

    // Detect Favorites support cleanly via supportsAsync
    try {
      if (_platform === 'ok') {
        _supportsFavorites = false;
      } else if (typeof bridge.supportsAsync === 'function') {
        _supportsFavorites = Boolean(await withTimeout(bridge.supportsAsync('VKWebAppAddToFavorites'), 1200));
      } else if (typeof bridge.supports === 'function') {
        _supportsFavorites = Boolean(bridge.supports('VKWebAppAddToFavorites'));
      } else {
        _supportsFavorites = _platform === 'vk';
      }
    } catch {
      _supportsFavorites = _platform === 'vk';
    }

    if (typeof bridge.subscribe === 'function') {
      bridge.subscribe((event) => {
        const type = event?.detail?.type;
        const data = event?.detail?.data;
        if (type === 'VKWebAppViewHide') {
          if (_gameplayActive) gameplayStop();
          notifyVisibility(true);
        } else if (type === 'VKWebAppViewRestore') {
          if (!_adOpen && !isDocHidden()) notifyVisibility(false);
        } else if (type === 'VKWebAppUpdateConfig' && data?.insets) {
          const top = Number(data.insets.top || 0);
          if (top >= 0) setRootCssVar('--vk-top-inset', `${top}px`);
        }
      });
    }

    return true;
  } catch (err) {
    console.warn('[UniversalSDK] VKWebAppInit failed:', err);
    _vkBridge = null;
    return false;
  }
}

async function initPlaygama() {
  const b = window.bridge;
  if (!b || typeof b.initialize !== 'function') return false;
  try {
    await withTimeout(b.initialize(), 2500, 'Playgama init timeout');
    _playgama = b;
    _platform = 'playgama';
    _isMock = false;
    _detectedLang = normalizeLang(b.platform?.language || detectBrowserLang(), 'en');
    _supportsSocialViral = Boolean(
      b.social?.isShareSupported || b.social?.isInviteFriendsSupported
    );
    _supportsFavorites = Boolean(b.social?.isAddToFavoritesSupported);

    if (typeof b.game?.on === 'function') {
      b.game.on('visibility_state_changed', (state) => {
        const hidden = state === 'hidden';
        if (hidden && _gameplayActive) gameplayStop();
        if (!hidden && _adOpen) return;
        notifyVisibility(hidden);
      });
    }
    return true;
  } catch (err) {
    console.warn('[UniversalSDK] Playgama bridge init failed:', err);
    _playgama = null;
    return false;
  }
}

async function initCrazyGames() {
  const sdk = window.CrazyGames?.SDK;
  if (!sdk) return false;
  try {
    if (typeof sdk.init === 'function') {
      await withTimeout(sdk.init(), 2500, 'CrazyGames init timeout');
    }
    _cgSDK = sdk;
    _platform = 'crazygames';
    _isMock = false;
    _supportsSocialViral = false;
    _supportsFavorites = false;
    _detectedLang = detectBrowserLang();
    return true;
  } catch (err) {
    console.warn('[UniversalSDK] CrazyGames SDK init failed:', err);
    _cgSDK = null;
    return false;
  }
}

async function initGameDistribution() {
  if (!window.gdsdk) return false;
  _platform = 'gd';
  _isMock = false;
  _supportsSocialViral = false;
  _supportsFavorites = false;
  _detectedLang = detectBrowserLang();

  // Wire GD_OPTIONS event router (preserving any existing handler)
  const prevHandler = window.GD_OPTIONS?.onEvent;
  window.GD_OPTIONS = window.GD_OPTIONS || {};
  window.GD_OPTIONS.onEvent = (event) => {
    try {
      prevHandler?.(event);
    } catch {}
    const name = event?.name;
    if (name === 'SDK_GAME_PAUSE') {
      _gdPauseCallback?.();
      notifyVisibility(true);
    } else if (name === 'SDK_GAME_START') {
      _gdResumeCallback?.();
      if (!isDocHidden()) notifyVisibility(false);
    } else if (name === 'SDK_REWARDED_WATCH_COMPLETE') {
      _gdRewardCallback?.();
    }
  };

  try {
    window.gdsdk.preloadAd?.('rewarded')?.catch?.(() => {});
  } catch {}
  return true;
}

async function initGamePix() {
  if (!window.GamePix) return false;
  _platform = 'gamepix';
  _isMock = false;
  _supportsSocialViral = false;
  _supportsFavorites = false;
  _detectedLang = normalizeLang(window.GamePix.lang?.() || detectBrowserLang(), 'en');
  return true;
}

async function initFBInstant() {
  const fb = window.FBInstant;
  if (!fb || typeof fb.initializeAsync !== 'function') return false;
  try {
    await fb.initializeAsync();
    _platform = 'fbinstant';
    _isMock = false;
    _supportsSocialViral = true;
    _supportsFavorites = false;
    _detectedLang = normalizeLang(fb.getLocale?.() || detectBrowserLang(), 'en');
    fb.onPause?.(() => {
      if (_gameplayActive) gameplayStop();
      notifyVisibility(true);
    });
    return true;
  } catch (err) {
    console.warn('[UniversalSDK] FBInstant init failed:', err);
    return false;
  }
}

async function initJioGames() {
  if (!window.JioGames) return false;
  _platform = 'jiogames';
  _isMock = false;
  _supportsSocialViral = false;
  _supportsFavorites = false;
  _detectedLang = detectBrowserLang();

  // Standard JioGames global ad callbacks
  window.onAdMediaEnd = () => {
    _jioRewardCallback?.();
  };
  window.onAdClosed = () => {
    _jioCloseCallback?.(true);
  };
  window.onAdFailedToLoad = () => {
    _jioCloseCallback?.(false);
  };

  try {
    window.JioGames.cacheAd?.('interstitial');
    window.JioGames.cacheAd?.('rewarded');
  } catch {}
  return true;
}

async function initYandex() {
  if (!window.YaGames || typeof window.YaGames.init !== 'function') return false;
  try {
    _ysdk = await window.YaGames.init();
    _platform = 'yandex';
    _isMock = false;
    _supportsSocialViral = false;
    _supportsFavorites = false;

    const sdkLang = _ysdk?.environment?.i18n?.lang;
    if (sdkLang) _detectedLang = normalizeLang(sdkLang, 'en');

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
      _yPlayer = await _ysdk.getPlayer({ scopes: false });
    } catch {
      _yPlayer = null;
    }

    try {
      if (typeof _ysdk.getLeaderboards === 'function') {
        _yLeaderboards = await _ysdk.getLeaderboards();
      }
    } catch {}

    return true;
  } catch (err) {
    console.warn('[UniversalSDK] YaGames.init failed:', err);
    _ysdk = null;
    return false;
  }
}

async function initTelegram() {
  const tg = window.Telegram?.WebApp;
  if (!tg || !tg.initData) return false;
  try {
    tg.ready?.();
    tg.expand?.();
    _tgWebApp = tg;
    _platform = 'telegram';
    _isMock = false;
    _supportsSocialViral = true;
    _supportsFavorites = false;
    const tgLang = tg.initDataUnsafe?.user?.language_code;
    _detectedLang = normalizeLang(tgLang || detectBrowserLang(), 'en');
    return true;
  } catch (err) {
    console.warn('[UniversalSDK] Telegram WebApp init failed:', err);
    return false;
  }
}

// ============================================================================
// Public Contract
// ============================================================================

export async function initSDK({ gameId = 'factory_game' } = {}) {
  if (_initialized) {
    return {
      platform: _platform,
      lang: _detectedLang,
      isMock: _isMock,
      supportsSocialViral: _supportsSocialViral,
      supportsFavorites: _supportsFavorites,
    };
  }

  _gameId = String(gameId || 'factory_game');
  bindGlobalVisibility();
  setRootCssVar('--vk-top-inset', '0px');
  setRootCssVar('--vk-banner-height', '0px');
  _detectedLang = detectBrowserLang();

  const params = getSearchParams();
  const isStandaloneLocalDev =
    typeof window !== 'undefined' &&
    window.self === window.top &&
    (window.location?.protocol === 'file:' ||
      window.location?.hostname === 'localhost' ||
      window.location?.hostname === '127.0.0.1' ||
      window.location?.hostname === '[::1]');

  if (!isStandaloneLocalDev && typeof window !== 'undefined') {
    let ok = false;
    if (!ok && window.vkBridge) ok = await initVKOrOK(params);
    if (!ok && window.bridge && typeof window.bridge.initialize === 'function') ok = await initPlaygama();
    if (!ok && window.CrazyGames?.SDK) ok = await initCrazyGames();
    if (!ok && window.FBInstant) ok = await initFBInstant();
    if (!ok && window.YaGames) ok = await initYandex();
    if (!ok && window.gdsdk) ok = await initGameDistribution();
    if (!ok && window.GamePix) ok = await initGamePix();
    if (!ok && window.JioGames) ok = await initJioGames();
    if (!ok && window.Telegram?.WebApp?.initData) ok = await initTelegram();

    if (!ok) {
      _platform = 'mock';
      _isMock = true;
      _supportsSocialViral = true;
      _supportsFavorites = true;
    }
  } else {
    _platform = 'mock';
    _isMock = true;
    const preview = params.get('platform');
    const noSocial = preview === 'yandex' || preview === 'crazygames' || preview === 'gd' || preview === 'gamepix';
    _supportsSocialViral = !noSocial;
    _supportsFavorites = !noSocial;
  }

  _initialized = true;
  return {
    platform: _platform,
    lang: _detectedLang,
    isMock: _isMock,
    supportsSocialViral: _supportsSocialViral,
    supportsFavorites: _supportsFavorites,
  };
}

export function getPlatform() {
  return _platform;
}

export function getDetectedLang() {
  return _detectedLang;
}

export function isMockMode() {
  return _isMock;
}

export function onVisibilityChange(cb) {
  if (typeof cb !== 'function') return () => {};
  _visibilityListeners.add(cb);
  return () => _visibilityListeners.delete(cb);
}

export function loadingProgress(pct = 100) {
  const clamped = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
  try {
    if (_platform === 'fbinstant') window.FBInstant?.setLoadingProgress?.(clamped);
    else if (_platform === 'gamepix') window.GamePix?.updateLoading?.(clamped);
  } catch {}
}

export function loadingReady() {
  if (_loadingReadySent) return;
  _loadingReadySent = true;
  try {
    if (_platform === 'playgama') {
      _playgama?.platform?.sendMessage?.('game_ready');
    } else if (_platform === 'crazygames') {
      _cgSDK?.game?.loadingStop?.();
      _cgSDK?.game?.sdkGameLoadingStop?.();
    } else if (_platform === 'fbinstant') {
      window.FBInstant?.setLoadingProgress?.(100);
      window.FBInstant?.startGameAsync?.().catch?.(() => {});
    } else if (_platform === 'gamepix') {
      window.GamePix?.loaded?.();
    } else if (_platform === 'yandex') {
      _ysdk?.features?.LoadingAPI?.ready?.();
    }
  } catch (err) {
    console.warn('[UniversalSDK] loadingReady error:', err);
  }
}

export function gameplayStart() {
  if (_gameplayActive) return;
  _gameplayActive = true;
  try {
    if (_platform === 'crazygames') _cgSDK?.game?.gameplayStart?.();
    else if (_platform === 'yandex') _ysdk?.features?.GameplayAPI?.start?.();
    else if (_platform === 'playgama') _playgama?.platform?.sendMessage?.('gameplay_started');
  } catch {}
}

export function gameplayStop() {
  if (!_gameplayActive) return;
  _gameplayActive = false;
  try {
    if (_platform === 'crazygames') _cgSDK?.game?.gameplayStop?.();
    else if (_platform === 'yandex') _ysdk?.features?.GameplayAPI?.stop?.();
    else if (_platform === 'playgama') _playgama?.platform?.sendMessage?.('gameplay_stopped');
  } catch {}
}

export function happyTime() {
  try {
    if (_platform === 'crazygames') _cgSDK?.game?.happytime?.();
    else if (_platform === 'gamepix') window.GamePix?.happyMoment?.();
    else if (_platform === 'playgama') _playgama?.platform?.sendMessage?.('happy_time');
  } catch {}
}

// ============================================================================
// Advertising (Interstitial, Rewarded, Banner)
// ============================================================================

export function showInterstitial({ onClose, onError, onOpen } = {}) {
  const life = makeAdLifecycle({ onOpen, onClose, onError });

  // 1. VK / OK via VK Bridge (CheckNativeAds -> ShowNativeAds)
  if ((_platform === 'vk' || _platform === 'ok') && _vkBridge) {
    (async () => {
      try {
        const check = await _vkBridge.send('VKWebAppCheckNativeAds', { ad_format: 'interstitial' });
        if (check && check.result === false) {
          life.error('no_ad_available');
          return;
        }
        life.enter();
        const res = await _vkBridge.send('VKWebAppShowNativeAds', { ad_format: 'interstitial' });
        life.close(Boolean(res?.result));
      } catch (err) {
        life.error(err);
      }
    })();
    return;
  }

  // 2. Playgama Bridge
  if (_platform === 'playgama' && _playgama?.advertisement) {
    try {
      const handler = (state) => {
        if (state === 'opened') life.enter();
        else if (state === 'closed') {
          _playgama.advertisement.off?.('interstitial_state_changed', handler);
          life.close(true);
        } else if (state === 'failed') {
          _playgama.advertisement.off?.('interstitial_state_changed', handler);
          life.error('interstitial_failed');
        }
      };
      _playgama.advertisement.on?.('interstitial_state_changed', handler);
      _playgama.advertisement.showInterstitial();
      return;
    } catch (err) {
      life.error(err);
      return;
    }
  }

  // 3. CrazyGames v3
  if (_platform === 'crazygames' && _cgSDK?.ad?.requestAd) {
    try {
      _cgSDK.ad.requestAd('midgame', {
        adStarted: () => life.enter(),
        adFinished: () => life.close(true),
        adError: (err) => life.error(err),
      });
      return;
    } catch (err) {
      life.error(err);
      return;
    }
  }

  // 4. GameDistribution
  if (_platform === 'gd' && window.gdsdk?.showAd) {
    _gdPauseCallback = () => life.enter();
    _gdResumeCallback = () => {
      _gdPauseCallback = null;
      _gdResumeCallback = null;
      life.close(true);
    };
    Promise.resolve(window.gdsdk.showAd()).catch((err) => {
      _gdPauseCallback = null;
      _gdResumeCallback = null;
      life.error(err);
    });
    return;
  }

  // 5. GamePix
  if (_platform === 'gamepix' && window.GamePix?.interstitialAd) {
    life.enter();
    Promise.resolve(window.GamePix.interstitialAd())
      .then((res) => life.close(Boolean(res?.success !== false)))
      .catch((err) => life.error(err));
    return;
  }

  // 6. Facebook Instant Games
  if (_platform === 'fbinstant' && window.FBInstant?.getInterstitialAdAsync) {
    const placement = window.FB_INTERSTITIAL_ID || `${_gameId}_interstitial`;
    window.FBInstant.getInterstitialAdAsync(placement)
      .then((ad) => ad.loadAsync().then(() => ad))
      .then((ad) => {
        life.enter();
        return ad.showAsync();
      })
      .then(() => life.close(true))
      .catch((err) => life.error(err));
    return;
  }

  // 7. JioGames
  if (_platform === 'jiogames' && window.JioGames?.showAd) {
    life.enter();
    _jioCloseCallback = (ok) => {
      _jioCloseCallback = null;
      try {
        window.JioGames.cacheAd?.('interstitial');
      } catch {}
      if (ok) life.close(true);
      else life.error('jio_ad_failed');
    };
    try {
      window.JioGames.showAd('interstitial');
    } catch (err) {
      _jioCloseCallback = null;
      life.error(err);
    }
    return;
  }

  // 8. Yandex Games v2
  if (_platform === 'yandex' && _ysdk?.adv?.showFullscreenAdv) {
    try {
      _ysdk.adv.showFullscreenAdv({
        callbacks: {
          onOpen: () => life.enter(),
          onClose: (wasShown) => life.close(Boolean(wasShown)),
          onError: (err) => life.error(err),
        },
      });
      return;
    } catch (err) {
      life.error(err);
      return;
    }
  }

  // 9. Telegram (no native interstitial — pass through cleanly)
  if (_platform === 'telegram') {
    life.close(false);
    return;
  }

  // 10. Mock mode
  life.enter();
  setTimeout(() => life.close(true), 180);
}

export function showRewarded({ onRewarded, onClose, onError, onOpen } = {}) {
  let rewarded = false;
  const grantReward = () => {
    if (rewarded) return;
    rewarded = true;
    try {
      onRewarded?.();
    } catch {}
  };
  const life = makeAdLifecycle({
    onOpen,
    onClose: () => onClose?.(rewarded),
    onError,
  });

  // 1. VK / OK via VK Bridge (CheckNativeAds -> ShowNativeAds)
  if ((_platform === 'vk' || _platform === 'ok') && _vkBridge) {
    (async () => {
      try {
        const check = await _vkBridge.send('VKWebAppCheckNativeAds', { ad_format: 'reward' });
        if (check && check.result === false) {
          life.error('no_rewarded_ad');
          return;
        }
        life.enter();
        const res = await _vkBridge.send('VKWebAppShowNativeAds', { ad_format: 'reward' });
        if (res && res.result === true) {
          grantReward();
          life.close(true);
        } else {
          life.error('not_rewarded');
        }
      } catch (err) {
        life.error(err);
      }
    })();
    return;
  }

  // 2. Playgama Bridge
  if (_platform === 'playgama' && _playgama?.advertisement) {
    try {
      const handler = (state) => {
        if (state === 'opened') life.enter();
        else if (state === 'rewarded') grantReward();
        else if (state === 'closed') {
          _playgama.advertisement.off?.('rewarded_state_changed', handler);
          life.close(rewarded);
        } else if (state === 'failed') {
          _playgama.advertisement.off?.('rewarded_state_changed', handler);
          life.error('rewarded_failed');
        }
      };
      _playgama.advertisement.on?.('rewarded_state_changed', handler);
      _playgama.advertisement.showRewarded();
      return;
    } catch (err) {
      life.error(err);
      return;
    }
  }

  // 3. CrazyGames v3
  if (_platform === 'crazygames' && _cgSDK?.ad?.requestAd) {
    try {
      _cgSDK.ad.requestAd('rewarded', {
        adStarted: () => life.enter(),
        adFinished: () => {
          grantReward();
          life.close(true);
        },
        adError: (err) => life.error(err),
      });
      return;
    } catch (err) {
      life.error(err);
      return;
    }
  }

  // 4. GameDistribution
  if (_platform === 'gd' && window.gdsdk?.showAd) {
    _gdPauseCallback = () => life.enter();
    _gdRewardCallback = () => grantReward();
    _gdResumeCallback = () => {
      _gdPauseCallback = null;
      _gdRewardCallback = null;
      _gdResumeCallback = null;
      try {
        window.gdsdk.preloadAd?.('rewarded')?.catch?.(() => {});
      } catch {}
      life.close(rewarded);
    };
    Promise.resolve(window.gdsdk.showAd('rewarded')).catch((err) => {
      _gdPauseCallback = null;
      _gdRewardCallback = null;
      _gdResumeCallback = null;
      life.error(err);
    });
    return;
  }

  // 5. GamePix
  if (_platform === 'gamepix' && window.GamePix?.rewardAd) {
    life.enter();
    Promise.resolve(window.GamePix.rewardAd())
      .then((res) => {
        if (res?.success) {
          grantReward();
          life.close(true);
        } else {
          life.error('gamepix_not_rewarded');
        }
      })
      .catch((err) => life.error(err));
    return;
  }

  // 6. Facebook Instant Games
  if (_platform === 'fbinstant' && window.FBInstant?.getRewardedVideoAsync) {
    const placement = window.FB_REWARDED_ID || `${_gameId}_rewarded`;
    window.FBInstant.getRewardedVideoAsync(placement)
      .then((ad) => ad.loadAsync().then(() => ad))
      .then((ad) => {
        life.enter();
        return ad.showAsync();
      })
      .then(() => {
        grantReward();
        life.close(true);
      })
      .catch((err) => life.error(err));
    return;
  }

  // 7. JioGames
  if (_platform === 'jiogames' && window.JioGames?.showAd) {
    life.enter();
    _jioRewardCallback = () => grantReward();
    _jioCloseCallback = (ok) => {
      _jioRewardCallback = null;
      _jioCloseCallback = null;
      try {
        window.JioGames.cacheAd?.('rewarded');
      } catch {}
      if (ok && rewarded) life.close(true);
      else life.error('jio_reward_failed');
    };
    try {
      window.JioGames.showAd('rewarded');
    } catch (err) {
      _jioRewardCallback = null;
      _jioCloseCallback = null;
      life.error(err);
    }
    return;
  }

  // 8. Yandex Games v2
  if (_platform === 'yandex' && _ysdk?.adv?.showRewardedVideo) {
    try {
      _ysdk.adv.showRewardedVideo({
        callbacks: {
          onOpen: () => life.enter(),
          onRewarded: () => grantReward(),
          onClose: () => life.close(rewarded),
          onError: (err) => life.error(err),
        },
      });
      return;
    } catch (err) {
      life.error(err);
      return;
    }
  }

  // 9. Telegram (optional Adsgram rewarded ad)
  if (_platform === 'telegram') {
    if (window.Adsgram && window.ADSGRAM_BLOCK_ID) {
      life.enter();
      try {
        const ctrl = window.Adsgram.init({ blockId: String(window.ADSGRAM_BLOCK_ID) });
        ctrl
          .show()
          .then((res) => {
            if (res?.done) {
              grantReward();
              life.close(true);
            } else {
              life.error('adsgram_incomplete');
            }
          })
          .catch((err) => life.error(err));
        return;
      } catch (err) {
        life.error(err);
        return;
      }
    }
    life.error('telegram_no_adsgram');
    return;
  }

  // 10. Local mock mode (220ms rewarded simulation)
  life.enter();
  setTimeout(() => {
    grantReward();
    life.close(true);
  }, 220);
}

export function showBanner() {
  try {
    if ((_platform === 'vk' || _platform === 'ok') && _vkBridge) {
      _vkBridge
        .send('VKWebAppShowBannerAd', { banner_location: 'bottom' })
        .then((res) => {
          const h = Number(res?.banner_height || 60);
          setRootCssVar('--vk-banner-height', `${h}px`);
        })
        .catch(() => {});
      return;
    }
    if (_platform === 'playgama') {
      _playgama?.advertisement?.showBanner?.();
      return;
    }
    if (_platform === 'yandex') {
      _ysdk?.adv?.showBannerAdv?.();
    }
  } catch (err) {
    console.warn('[UniversalSDK] showBanner error:', err);
  }
}

export function hideBanner() {
  try {
    setRootCssVar('--vk-banner-height', '0px');
    if ((_platform === 'vk' || _platform === 'ok') && _vkBridge) {
      _vkBridge.send('VKWebAppHideBannerAd').catch(() => {});
      return;
    }
    if (_platform === 'playgama') {
      _playgama?.advertisement?.hideBanner?.();
      return;
    }
    if (_platform === 'yandex') {
      _ysdk?.adv?.hideBannerAdv?.();
    }
  } catch (err) {
    console.warn('[UniversalSDK] hideBanner error:', err);
  }
}

// ============================================================================
// Cloud & Local Persistence
// ============================================================================

export async function saveData(key, obj) {
  const fullKey = storageKey(key);
  const payload = { ...obj, updatedAt: Date.now() };
  const serialized = JSON.stringify(payload);

  // Always write localStorage mirror
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(fullKey, serialized);
    }
  } catch {}

  try {
    if ((_platform === 'vk' || _platform === 'ok') && _vkBridge) {
      await _vkBridge.send('VKWebAppStorageSet', { key: fullKey, value: serialized });
    } else if (_platform === 'playgama' && _playgama?.storage?.set) {
      await _playgama.storage.set(fullKey, serialized);
    } else if (_platform === 'crazygames' && _cgSDK?.data?.setItem) {
      _cgSDK.data.setItem(fullKey, serialized);
    } else if (_platform === 'gamepix' && window.GamePix?.localStorage?.setItem) {
      window.GamePix.localStorage.setItem(fullKey, serialized);
    } else if (_platform === 'fbinstant' && window.FBInstant?.player?.setDataAsync) {
      await window.FBInstant.player.setDataAsync({ [fullKey]: serialized });
    } else if (_platform === 'yandex' && _yPlayer?.setData) {
      await _yPlayer.setData({ [fullKey]: payload }, true);
    } else if (_platform === 'telegram' && _tgWebApp?.CloudStorage?.setItem) {
      await new Promise((resolve) => _tgWebApp.CloudStorage.setItem(fullKey, serialized, () => resolve()));
    }
  } catch (err) {
    console.warn('[UniversalSDK] cloud saveData error:', err);
  }
  return true;
}

export async function loadData(key) {
  const fullKey = storageKey(key);
  let localData = null;

  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(fullKey);
      if (raw) localData = JSON.parse(raw);
    }
  } catch {}

  let cloudData = null;
  try {
    if ((_platform === 'vk' || _platform === 'ok') && _vkBridge) {
      const res = await withTimeout(
        _vkBridge.send('VKWebAppStorageGet', { keys: [fullKey] }),
        2000,
        'VKWebAppStorageGet timeout'
      );
      const raw = res?.keys?.[0]?.value;
      if (raw) cloudData = JSON.parse(raw);
    } else if (_platform === 'playgama' && _playgama?.storage?.get) {
      const res = await withTimeout(_playgama.storage.get(fullKey), 2000, 'Playgama storage timeout');
      if (typeof res === 'string') cloudData = JSON.parse(res);
      else if (res && typeof res === 'object') cloudData = res;
    } else if (_platform === 'crazygames' && _cgSDK?.data?.getItem) {
      const raw = _cgSDK.data.getItem(fullKey);
      if (raw) cloudData = JSON.parse(raw);
    } else if (_platform === 'gamepix' && window.GamePix?.localStorage?.getItem) {
      const raw = window.GamePix.localStorage.getItem(fullKey);
      if (raw) cloudData = JSON.parse(raw);
    } else if (_platform === 'fbinstant' && window.FBInstant?.player?.getDataAsync) {
      const res = await withTimeout(window.FBInstant.player.getDataAsync([fullKey]), 2000, 'FB storage timeout');
      if (res?.[fullKey]) cloudData = JSON.parse(res[fullKey]);
    } else if (_platform === 'yandex' && _yPlayer?.getData) {
      const res = await _yPlayer.getData([fullKey]);
      if (res?.[fullKey]) cloudData = res[fullKey];
    } else if (_platform === 'telegram' && _tgWebApp?.CloudStorage?.getItem) {
      const raw = await new Promise((resolve) =>
        _tgWebApp.CloudStorage.getItem(fullKey, (err, val) => resolve(err ? null : val))
      );
      if (raw) cloudData = JSON.parse(raw);
    }
  } catch (err) {
    console.warn('[UniversalSDK] cloud loadData error:', err);
  }

  if (cloudData && localData) {
    return Number(cloudData.updatedAt || 0) >= Number(localData.updatedAt || 0)
      ? cloudData
      : localData;
  }
  return cloudData || localData || null;
}

// ============================================================================
// Leaderboards & Social Viral Helpers
// ============================================================================

export async function submitScore(score) {
  const num = Math.max(0, Math.floor(Number(score) || 0));
  if (num > _mockBestScore) _mockBestScore = num;

  try {
    if (_platform === 'gamepix' && window.GamePix?.updateScore) {
      window.GamePix.updateScore(num);
    } else if (_platform === 'jiogames' && window.JioGames?.postScore) {
      window.JioGames.postScore(num);
    } else if (_platform === 'yandex' && _yLeaderboards?.setLeaderboardScore) {
      await _yLeaderboards.setLeaderboardScore(`${_gameId}_score`, num);
    }
  } catch (err) {
    console.warn('[UniversalSDK] submitScore error:', err);
  }
  return true;
}

export async function getLeaderboard(bestScore = 0) {
  const best = Math.max(_mockBestScore, Math.floor(Number(bestScore) || 0));

  if (_platform === 'yandex' && _yLeaderboards?.getLeaderboardEntries) {
    try {
      const res = await _yLeaderboards.getLeaderboardEntries(`${_gameId}_score`, {
        quantityTop: 10,
        includeUser: true,
        quantityAround: 3,
      });
      if (Array.isArray(res?.entries) && res.entries.length > 0) {
        const entries = res.entries.map((entry) => ({
          rank: entry.rank,
          name: entry.player?.publicName || 'Player',
          score: entry.score,
          isPlayer:
            Boolean(_yPlayer?.getUniqueID) &&
            entry.player?.uniqueID === _yPlayer.getUniqueID(),
        }));
        const me = entries.find((e) => e.isPlayer);
        return { entries, playerRank: me ? me.rank : res.userRank || null, isMock: false };
      }
    } catch {}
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
  return { entries: entries.slice(0, 10), playerRank: me ? me.rank : null, isMock: true };
}

export async function inviteFriends(msg = '') {
  try {
    if ((_platform === 'vk' || _platform === 'ok') && _vkBridge) {
      const res = await _vkBridge.send('VKWebAppShowInviteBox', {});
      return { ok: Boolean(res?.success !== false), isMock: false };
    }
    if (_platform === 'playgama' && _playgama?.social?.inviteFriends) {
      await _playgama.social.inviteFriends();
      return { ok: true, isMock: false };
    }
    if (_platform === 'fbinstant' && window.FBInstant?.context?.chooseAsync) {
      await window.FBInstant.context.chooseAsync();
      return { ok: true, isMock: false };
    }
    if (_platform === 'telegram' && _tgWebApp?.openTelegramLink) {
      const text = encodeURIComponent(msg || 'Come play!');
      _tgWebApp.openTelegramLink(`https://t.me/share/url?text=${text}`);
      return { ok: true, isMock: false };
    }
    if (_platform === 'mock' && _supportsSocialViral) {
      await new Promise((r) => setTimeout(r, 140));
      return { ok: true, isMock: true };
    }
  } catch (err) {
    return { ok: false, error: err?.message || 'cancelled' };
  }
  return { ok: false, error: 'unsupported' };
}

export async function shareScore(msg = '') {
  try {
    if (_platform === 'ok' && _vkBridge) {
      // On OK via VK Bridge, prefer VKWebAppShare
      const res = await _vkBridge.send('VKWebAppShare', { link: '' });
      return { ok: Boolean(res?.result !== false), isMock: false };
    }
    if (_platform === 'vk' && _vkBridge) {
      const res = await _vkBridge.send('VKWebAppShowWallPostBox', { message: msg });
      return { ok: Boolean(res?.post_id || res), isMock: false };
    }
    if (_platform === 'playgama' && _playgama?.social?.share) {
      await _playgama.social.share();
      return { ok: true, isMock: false };
    }
    if (_platform === 'fbinstant' && window.FBInstant?.shareAsync) {
      await window.FBInstant.shareAsync({ intent: 'SHARE', text: msg, image: '' });
      return { ok: true, isMock: false };
    }
    if (_platform === 'telegram' && _tgWebApp?.openTelegramLink) {
      const text = encodeURIComponent(msg || 'Beat my score!');
      _tgWebApp.openTelegramLink(`https://t.me/share/url?text=${text}`);
      return { ok: true, isMock: false };
    }
    if (_platform === 'mock' && _supportsSocialViral) {
      await new Promise((r) => setTimeout(r, 140));
      return { ok: true, isMock: true };
    }
  } catch (err) {
    return { ok: false, error: err?.message || 'cancelled' };
  }
  return { ok: false, error: 'unsupported' };
}

export async function addToFavorites() {
  try {
    if ((_platform === 'vk' || _platform === 'ok') && _vkBridge && _supportsFavorites) {
      const res = await _vkBridge.send('VKWebAppAddToFavorites');
      return { ok: Boolean(res?.result !== false), isMock: false };
    }
    if (_platform === 'playgama' && _playgama?.social?.addToFavorites) {
      await _playgama.social.addToFavorites();
      return { ok: true, isMock: false };
    }
    if (_platform === 'mock' && _supportsFavorites) {
      await new Promise((r) => setTimeout(r, 140));
      return { ok: true, isMock: true };
    }
  } catch (err) {
    return { ok: false, error: err?.message || 'cancelled' };
  }
  return { ok: false, error: 'unsupported' };
}
