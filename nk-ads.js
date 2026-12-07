/**
 * NKAds — in-game ad moments using Google's H5 Games Ads (Ad Placement API).
 * OFF until the AdSense account is approved for H5 Games Ads: then set ENABLED = true.
 * (Using adBreak without approval can cause AdSense policy problems, so nothing is called while disabled.)
 *
 *   NKAds.between(name)                 -> a short ad between games (Google decides if/when; frequency-capped)
 *   NKAds.rewarded(name, onReward)      -> optional "watch an ad for a reward"; onReward runs only after the full ad
 *   NKAds.rewardAvailable()             -> whether a rewarded ad can be offered right now
 */
(function (global) {
  'use strict';
  const ENABLED = false;           // ← flip to true once H5 Games Ads is approved in AdSense
  const TEST_MODE = false;         // ← true = Google test ads (for checking the integration)
  let ready = false, rewardReady = null;
  if (ENABLED) {
    global.adsbygoogle = global.adsbygoogle || [];
    global.adBreak = global.adConfig = function (o) { global.adsbygoogle.push(o); };
    if (TEST_MODE) { const s = document.querySelector('script[src*="adsbygoogle.js"]'); if (s) s.setAttribute('data-adbreak-test', 'on'); }
    global.adConfig({ preloadAdBreaks: 'on', sound: 'on', onReady: () => { ready = true; } });
  }
  let games = 0;
  const NKAds = {
    enabled: ENABLED,
    between(name) {
      if (!ENABLED || !ready) return;
      games++;
      if (games < 2) return; // never before the first replay
      global.adBreak({ type: 'next', name: name || 'between_games' });
    },
    rewardAvailable() { return !!(ENABLED && ready && rewardReady); },
    rewarded(name, onReward) {
      if (!ENABLED || !rewardReady) return false;
      const show = rewardReady; rewardReady = null; show();
      NKAds._onReward = onReward;
      return true;
    },
    // The game calls this when it is ready to offer a reward (e.g. on the menu); Google tells us if an ad is available.
    prepareReward(name) {
      if (!ENABLED || !ready) return;
      global.adBreak({
        type: 'reward', name: name || 'reward',
        beforeReward: (showAdFn) => { rewardReady = showAdFn; global.dispatchEvent(new Event('nk-reward-ready')); },
        adViewed: () => { const f = NKAds._onReward; NKAds._onReward = null; if (f) f(); },
        adDismissed: () => { NKAds._onReward = null; },
        afterAd: () => {},
      });
    },
  };
  global.NKAds = NKAds;
})(typeof window !== 'undefined' ? window : globalThis);
