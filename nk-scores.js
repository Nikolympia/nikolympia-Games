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

  global.NKScores = { startRun, submit, board, tops, hasTicket: (g) => !!tickets[g], ticket: (g) => tickets[g] || Promise.resolve(null) };
})(typeof window !== 'undefined' ? window : globalThis);
