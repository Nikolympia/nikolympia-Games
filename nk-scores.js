/**
 * NKScores — talks to the Nikolympia score server (/api/*). Scores can only be posted with a run ticket
 * that the server issued when the run started; the server checks the score against the real time played.
 *
 *   NKScores.startRun(game)                       -> call when a run begins (gets a ticket in the background)
 *   NKScores.submit(game, {score, name, text, seconds}, {keepalive})  -> Promise<{ok, rank, best, name, error}>
 *   NKScores.board(game, limit)                   -> Promise<[{name, score, seconds, text, at}]>
 *   NKScores.tops()                               -> Promise<{game: {name, score}}>
 */
(function (global) {
  'use strict';
  const API = '/api';
  const tickets = {}; // game -> Promise<token|null>

  async function call(path, body, opts) {
    const res = await fetch(API + path, body ? {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
      keepalive: !!(opts && opts.keepalive), credentials: 'omit',
    } : { credentials: 'omit' });
    let data = {};
    try { data = await res.json(); } catch (_) {}
    if (!res.ok && data.ok == null) data.ok = false;
    data.status = res.status;
    return data;
  }

  function startRun(game) {
    tickets[game] = call('/run', { game }).then((d) => (d && d.ok ? d.token : null)).catch(() => null);
    return tickets[game];
  }

  async function submit(game, o, opts) {
    const score = Math.floor(Number(o && o.score) || 0);
    if (score <= 0) return { ok: false, error: 'no score' };
    const token = await (tickets[game] || Promise.resolve(null));
    if (!token) return { ok: false, error: 'offline' };
    try {
      return await call('/score', {
        game, token, score, name: String((o && o.name) || 'Player').slice(0, 24),
        text: String((o && o.text) || '').slice(0, 40), seconds: Math.floor(Number(o && o.seconds) || 0),
      }, opts);
    } catch (e) { return { ok: false, error: 'offline' }; }
  }

  async function board(game, limit) {
    const d = await call('/lb?game=' + encodeURIComponent(game) + '&limit=' + (limit || 50));
    if (!d.ok) throw new Error(d.error || 'unavailable');
    return d.rows || [];
  }

  async function tops() {
    const d = await call('/tops');
    if (!d.ok) throw new Error(d.error || 'unavailable');
    return d.tops || {};
  }

  /** Server-side coins/unlocks: NKWallet.call(game, 'wallet'|'earn'|'buy', extra, {keepalive}) */
  const WALLET_KEY = 'nk_wallet';
  async function walletCall(game, action, extra, opts) {
    const body = Object.assign({ wallet: localStorage.getItem(WALLET_KEY) || '' }, extra || {});
    try { const u = typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser; if (u) body.idToken = await u.getIdToken(); } catch (_) {}
    try {
      const res = await fetch(API + '/econ/' + game + '/' + action, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: !!(opts && opts.keepalive), credentials: 'omit' });
      const d = await res.json();
      if (d && d.wallet) localStorage.setItem(WALLET_KEY, d.wallet);
      return d || { ok: false };
    } catch (e) { return { ok: false, error: 'offline' }; }
  }
  global.NKWallet = { call: walletCall };

  /** Player level: XP lives on the server; the local profile only mirrors it. */
  function playerName() { try { return String(JSON.parse(localStorage.getItem('nk_player_name') || '""') || '').slice(0, 20); } catch (_) { return ''; } }
  function readProfile() { try { return JSON.parse(localStorage.getItem('nk_profile') || '{}') || {}; } catch (_) { return {}; } }
  function mirrorXp(d) {
    if (!d || typeof d.xp !== 'number') return null;
    const p = readProfile(); p.xp = d.xp;
    try { localStorage.setItem('nk_profile', JSON.stringify(p)); } catch (_) {}
    try { global.dispatchEvent(new CustomEvent('nk-xp', { detail: d.xp })); } catch (_) {}
    return d.xp;
  }
  async function profileCall(action, extra, opts) {
    const body = Object.assign({ wallet: localStorage.getItem(WALLET_KEY) || '', name: playerName() }, extra || {});
    try { const u = typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser; if (u) body.idToken = await u.getIdToken(); } catch (_) {}
    try {
      const res = await fetch(API + '/profile/' + action, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: !!(opts && opts.keepalive), credentials: 'omit' });
      const d = await res.json();
      if (d && d.wallet) localStorage.setItem(WALLET_KEY, d.wallet);
      mirrorXp(d);
      return d;
    } catch (e) { return { ok: false, error: 'offline' }; }
  }
  const NKProfile = {
    /** Load the real level from the server (first time: brings this device's old XP over once, capped). */
    sync() {
      const extra = {};
      if (!localStorage.getItem('nk_xp_legacy_sent')) extra.legacyXp = Number(readProfile().xp) || 0;
      return profileCall('sync', extra).then((d) => { if (d && d.ok) localStorage.setItem('nk_xp_legacy_sent', '1'); return d; });
    },
    /** Ask the server to credit XP for the run that used this game's ticket. */
    async earn(game, o, opts) {
      const token = await (tickets[game] || Promise.resolve(null));
      if (!token) return { ok: false, error: 'offline' };
      return profileCall('earn', Object.assign({ token }, o || {}), opts);
    },
  };
  global.NKProfile = NKProfile;
  // installable app + faster repeat visits (https only)
  try { if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {}); } catch (_) {}
  // every page that loads this file shows the server's level
  if (global.document) setTimeout(() => { NKProfile.sync(); }, 300);

  /** Play counts + ratings for every game, and voting (one vote per connection per game). */
  const NKStats = {
    _p: null,
    all(force) { if (!this._p || force) this._p = call('/stats').then((d) => (d.ok ? d.games : {})).catch(() => ({})); return this._p; },
    async vote(game, v) { try { const d = await call('/vote', { game, v }); this._p = null; return d; } catch (_) { return { ok: false }; } },
    weekly(game) { return call('/weekly' + (game ? '?game=' + encodeURIComponent(game) : '')).catch(() => ({ ok: false })); },
    fmt(n) { n = Number(n) || 0; return n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(n); },
  };
  global.NKStats = NKStats;

  global.NKScores = { startRun, submit, board, tops, hasTicket: (g) => !!tickets[g], ticket: (g) => tickets[g] || Promise.resolve(null) };
})(typeof window !== 'undefined' ? window : globalThis);
