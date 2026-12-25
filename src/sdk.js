// Thin wrapper around the CrazyGames HTML5 SDK v3.
// Every call is safe when the SDK is missing (offline / local testing).

let sdk = null;
let ready = false;
let environment = 'disabled';

export const Platform = {
  async init() {
    try {
      if (window.CrazyGames && window.CrazyGames.SDK) {
        await window.CrazyGames.SDK.init();
        sdk = window.CrazyGames.SDK;
        environment = sdk.environment || 'local';
        ready = environment !== 'disabled';
      }
    } catch (e) {
      console.warn('[CrazyGames] SDK init failed, running standalone', e);
      sdk = null;
      ready = false;
    }
    return ready;
  },

  get ready() { return ready; },
  get environment() { return environment; },

  // ---------- loading / gameplay events ----------
  loadingStart() { try { ready && sdk.game.loadingStart(); } catch (e) {} },
  loadingStop() { try { ready && sdk.game.loadingStop(); } catch (e) {} },
  gameplayStart() { try { ready && sdk.game.gameplayStart(); } catch (e) {} },
  gameplayStop() { try { ready && sdk.game.gameplayStop(); } catch (e) {} },
  happytime() { try { ready && sdk.game.happytime(); } catch (e) {} },

  // ---------- ads ----------
  // type: 'midgame' | 'rewarded'. Resolves true when the ad finished (reward granted).
  showAd(type, { onStart, onEnd } = {}) {
    return new Promise((resolve) => {
      if (!ready) {
        // Standalone: rewarded ads simply grant the reward so the game is testable.
        resolve(type === 'rewarded');
        return;
      }
      let started = false;
      const end = (ok) => { if (started) onEnd && onEnd(); resolve(ok); };
      try {
        sdk.ad.requestAd(type, {
          adStarted: () => { started = true; onStart && onStart(); },
          adFinished: () => end(true),
          adError: (err) => { console.warn('[CrazyGames] ad error', err); end(false); },
        });
      } catch (e) {
        resolve(false);
      }
    });
  },

  // ---------- user ----------
  get accountsAvailable() {
    try { return ready && sdk.user && sdk.user.isUserAccountAvailable; } catch (e) { return false; }
  },
  async getUser() {
    try { return ready && sdk.user ? await sdk.user.getUser() : null; } catch (e) { return null; }
  },
  async showAuthPrompt() {
    try { return ready && sdk.user ? await sdk.user.showAuthPrompt() : null; } catch (e) { return null; }
  },
  onAuthChange(cb) {
    try { ready && sdk.user && sdk.user.addAuthListener(cb); } catch (e) {}
  },

  // ---------- data (cloud save, falls back to localStorage) ----------
  getItem(key) {
    try { if (ready && sdk.data) return sdk.data.getItem(key); } catch (e) {}
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  },
  setItem(key, value) {
    try { if (ready && sdk.data) { sdk.data.setItem(key, value); return; } } catch (e) {}
    try { window.localStorage.setItem(key, value); } catch (e) {}
  },
};
