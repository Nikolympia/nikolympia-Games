/**
 * Nikolympia score server (Cloudflare Worker + Durable Object).
 *
 * Every leaderboard write goes through here; browsers can no longer write scores themselves.
 *   POST /api/run    {game}                              -> {token}   (signed ticket, issued when a run starts)
 *   POST /api/score  {token, score, name, text, seconds} -> {ok, rank, best} or {ok:false, error}
 *   GET  /api/lb?game=X&limit=N                          -> {rows:[{name,score,seconds,text,at}]}
 *   GET  /api/tops                                       -> {tops:{game:{name,score}}}
 *   POST /api/admin  {key, action, ...}                  -> moderation (delete entry / ban name / list)
 *
 * Checks on every score:
 *   - ticket signature (HMAC-SHA256, secret generated and kept server-side only)
 *   - ticket age and game match; a ticket can be reused (quit-save, then game over) but only with higher scores, max 12 times
 *   - the score must be reachable in the real time since the ticket was issued (per-game limits below)
 *   - per-IP rate limits, name/text clean-up and a slur filter, banned names
 */

import { GAMES, maxScore, ascensionPhaseOk } from './rules.js';
import { cleanName, cleanText } from './names.js';
import { Economy, setupEconomyTables } from './economy.js';

// SHA-256 of the admin key (the key itself is never stored in the repo).
const ADMIN_HASH = '64d6fa6eb084ac4680b4a616b4b3486a6712c7320a6170de11005d1724732108';
const FIREBASE_PROJECT = 'nikolympia-games';
const FIREBASE_WEB_KEY = 'AIzaSyB8al6E_vdGswtlt4u-2-_EUd_N4jvtd-A';

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer' };
const json = (obj, status = 200, extra = {}) => new Response(JSON.stringify(obj), { status, headers: { ...JSON_HEADERS, ...extra } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    // only our own pages may call the API from a browser
    const origin = req.headers.get('origin');
    if (origin && !allowedOrigin(origin, url)) return json({ ok: false, error: 'origin' }, 403);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204 });
    if (req.method === 'POST') {
      const len = Number(req.headers.get('content-length') || 0);
      if (len > 4096) return json({ ok: false, error: 'too large' }, 413);
    }
    const stub = env.SCORES.get(env.SCORES.idFromName('main'));
    const fwd = new Request(req.url, {
      method: req.method,
      headers: { 'content-type': 'application/json', 'x-ip': req.headers.get('cf-connecting-ip') || '0.0.0.0' },
      body: req.method === 'POST' ? await req.text() : undefined,
    });
    return stub.fetch(fwd);
  },
};

function allowedOrigin(origin, url) {
  try {
    const o = new URL(origin);
    return o.host === url.host || o.hostname === 'nikolympiagames.com' || o.hostname.endsWith('.nikolympiagames.com') ||
      o.hostname === 'localhost' || o.hostname === '127.0.0.1';
  } catch { return false; }
}

// ── crypto helpers ─────────────────────────────────────────────────────────
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function sha256Hex(s) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join(''); }
function safeEqual(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }

export class ScoreBoard {
  constructor(state, env) {
    this.state = state; this.env = env;
    this.sql = state.storage.sql;
    this.rate = new Map();
    this.cache = new Map();
    state.blockConcurrencyWhile(async () => {
      this.sql.exec(`CREATE TABLE IF NOT EXISTS scores (game TEXT, nkey TEXT, name TEXT, score INTEGER, seconds INTEGER, text TEXT, at INTEGER, first INTEGER, PRIMARY KEY (game, nkey))`);
      this.sql.exec(`CREATE INDEX IF NOT EXISTS scores_rank ON scores (game, score DESC)`);
      this.sql.exec(`CREATE TABLE IF NOT EXISTS tickets (nonce TEXT PRIMARY KEY, best INTEGER, uses INTEGER, exp INTEGER)`);
      this.sql.exec(`CREATE TABLE IF NOT EXISTS bans (nkey TEXT PRIMARY KEY, at INTEGER)`);
      this.sql.exec(`CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)`);
      this.sql.exec(`CREATE TABLE IF NOT EXISTS weekly (week TEXT, game TEXT, nkey TEXT, name TEXT, score INTEGER, at INTEGER, PRIMARY KEY (week, game, nkey))`);
      this.sql.exec(`CREATE TABLE IF NOT EXISTS plays (game TEXT PRIMARY KEY, n INTEGER)`);
      this.sql.exec(`CREATE TABLE IF NOT EXISTS votes (game TEXT, voter TEXT, v INTEGER, at INTEGER, PRIMARY KEY (game, voter))`);
      let secret = this.kv('secret');
      if (!secret) { secret = b64u(crypto.getRandomValues(new Uint8Array(32))); this.setKv('secret', secret); }
      this.key = await crypto.subtle.importKey('raw', unb64u(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
      setupEconomyTables(this.sql);
      this.econ = new Economy(this.sql, this.key, (t) => this.readTicket(t), (ip, k, m, w) => this.limited(ip, k, m, w));
    });
  }
  kv(k) { const r = this.sql.exec('SELECT v FROM kv WHERE k = ?', k).toArray()[0]; return r ? r.v : null; }
  setKv(k, v) { this.sql.exec('INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)', k, String(v)); }

  limited(ip, kind, max, windowMs) {
    const now = Date.now(), k = kind + ip;
    const arr = (this.rate.get(k) || []).filter((t) => now - t < windowMs);
    if (arr.length >= max) { this.rate.set(k, arr); return true; }
    arr.push(now); this.rate.set(k, arr);
    if (this.rate.size > 20000) this.rate.clear();
    return false;
  }

  async fetch(req) {
    const url = new URL(req.url), ip = req.headers.get('x-ip') || '0.0.0.0';
    let body = {};
    if (req.method === 'POST') { const raw = await req.text(); if (raw.length > 6000) return json({ ok: false, error: 'too large' }, 413); try { body = JSON.parse(raw || '{}'); } catch { return json({ ok: false, error: 'bad json' }, 400); } if (!body || typeof body !== 'object') body = {}; }
    try {
      await this.ensureImported();
      const xm = url.pathname.match(/^\/api\/profile\/(sync|earn)$/);
      if (xm) {
        if (req.method !== 'POST') return json({ ok: false }, 405);
        const [status, out] = await this.econ.handleXp(xm[1], body, ip, cleanName);
        return json(out, status);
      }
      const em = url.pathname.match(/^\/api\/econ\/([a-z]+)\/(wallet|earn|buy)$/);
      if (em) {
        if (req.method !== 'POST') return json({ ok: false }, 405);
        const [status, out] = await this.econ.handle(em[1], em[2], body, ip);
        return json(out, status);
      }
      switch (url.pathname) {
        case '/api/run': return req.method === 'POST' ? await this.startRun(body, ip) : json({ ok: false }, 405);
        case '/api/score': return req.method === 'POST' ? await this.submit(body, ip) : json({ ok: false }, 405);
        case '/api/lb': return this.board(url.searchParams.get('game'), url.searchParams.get('limit'), ip);
        case '/api/tops': return this.tops(ip);
        case '/api/weekly': return this.weekly(url.searchParams.get('game'), ip);
        case '/api/stats': return this.stats(ip);
        case '/api/vote': return req.method === 'POST' ? await this.vote(body, ip) : json({ ok: false }, 405);
        case '/api/admin': return req.method === 'POST' ? await this.admin(body, ip) : json({ ok: false }, 405);
        default: return json({ ok: false, error: 'not found' }, 404);
      }
    } catch (e) {
      console.error('api error', e && e.stack || e);
      return json({ ok: false, error: 'server' }, 500);
    }
  }

  // ── run tickets ─────────────────────────────────────────────────────────
  async startRun(b, ip) {
    const game = String(b.game || '');
    if (!GAMES[game]) return json({ ok: false, error: 'unknown game' }, 400);
    if (this.limited(ip, 'run', 40, 60_000)) return json({ ok: false, error: 'slow down' }, 429);
    if (!this.limited(ip, 'play:' + game, 6, 60_000)) this.sql.exec('INSERT INTO plays (game, n) VALUES (?, 1) ON CONFLICT(game) DO UPDATE SET n = n + 1', game);
    const payload = b64u(enc.encode(JSON.stringify({ g: game, t: Date.now(), n: b64u(crypto.getRandomValues(new Uint8Array(12))) })));
    const sig = b64u(await crypto.subtle.sign('HMAC', this.key, enc.encode(payload)));
    // old tickets are swept occasionally
    if (Math.random() < 0.02) this.sql.exec('DELETE FROM tickets WHERE exp < ?', Date.now());
    return json({ ok: true, token: payload + '.' + sig });
  }
  async readTicket(token) {
    if (typeof token !== 'string' || token.length > 400) return null;
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    let ok = false;
    try { ok = await crypto.subtle.verify('HMAC', this.key, unb64u(sig), enc.encode(payload)); } catch { ok = false; }
    if (!ok) return null;
    try { const t = JSON.parse(new TextDecoder().decode(unb64u(payload))); return t && typeof t.g === 'string' && typeof t.t === 'number' && typeof t.n === 'string' ? t : null; } catch { return null; }
  }

  // ── score submission ────────────────────────────────────────────────────
  async submit(b, ip) {
    if (this.limited(ip, 'sub', 20, 60_000)) return json({ ok: false, error: 'slow down' }, 429);
    const tk = await this.readTicket(b.token);
    if (!tk) return json({ ok: false, error: 'invalid ticket' }, 403);
    const game = tk.g, rule = GAMES[game];
    if (!rule || (b.game && b.game !== game)) return json({ ok: false, error: 'wrong game' }, 403);
    const now = Date.now(), elapsed = (now - tk.t) / 1000;
    if (elapsed > rule.maxAge) return json({ ok: false, error: 'ticket expired' }, 403);
    const score = Number(b.score);
    if (!Number.isInteger(score) || score <= 0 || score > 1999999999) return json({ ok: false, error: 'bad score' }, 400);
    if (score > maxScore(game, elapsed)) return json({ ok: false, error: 'rejected' }, 422);

    const name = cleanName(b.name), nkey = name.toLowerCase();
    if (this.sql.exec('SELECT 1 FROM bans WHERE nkey = ?', nkey).toArray().length) return json({ ok: false, error: 'rejected' }, 403);

    const prev = this.sql.exec('SELECT score, first FROM scores WHERE game = ? AND nkey = ?', game, nkey).toArray()[0];
    if (game === 'ascension' && !ascensionPhaseOk(score, prev ? prev.score : 0, prev ? prev.first : tk.t, tk.t, now)) return json({ ok: false, error: 'rejected' }, 422);
    // ticket reuse: only with a higher score, limited number of times
    const used = this.sql.exec('SELECT best, uses FROM tickets WHERE nonce = ?', tk.n).toArray()[0];
    if (used && (used.uses >= 12 || score <= used.best)) return json({ ok: false, error: 'already counted' }, 409);
    this.sql.exec('INSERT OR REPLACE INTO tickets (nonce, best, uses, exp) VALUES (?, ?, ?, ?)', tk.n, score, (used ? used.uses : 0) + 1, tk.t + rule.maxAge * 1000 + 60_000);


    const seconds = Math.max(0, Math.min(Math.floor(Number(b.seconds) || 0), Math.ceil(elapsed), 9999999));
    const text = cleanText(b.text);
    let best = score;
    if (!prev) this.sql.exec('INSERT INTO scores (game, nkey, name, score, seconds, text, at, first) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', game, nkey, name, score, seconds, text, now, Math.min(tk.t, now));
    else if (score > prev.score) this.sql.exec('UPDATE scores SET name = ?, score = ?, seconds = ?, text = ?, at = ? WHERE game = ? AND nkey = ?', name, score, seconds, text, now, game, nkey);
    else best = prev.score;
    const wk = weekKey(now);
    const wprev = this.sql.exec('SELECT score FROM weekly WHERE week = ? AND game = ? AND nkey = ?', wk, game, nkey).toArray()[0];
    if (!wprev) this.sql.exec('INSERT INTO weekly (week, game, nkey, name, score, at) VALUES (?, ?, ?, ?, ?, ?)', wk, game, nkey, name, score, now);
    else if (score > wprev.score) this.sql.exec('UPDATE weekly SET name = ?, score = ?, at = ? WHERE week = ? AND game = ? AND nkey = ?', name, score, now, wk, game, nkey);
    this.cache.clear();
    const rank = this.sql.exec('SELECT COUNT(*) AS c FROM scores WHERE game = ? AND score > ?', game, best).toArray()[0].c + 1;
    // keep each board to a sane size
    if (Math.random() < 0.05) this.sql.exec('DELETE FROM scores WHERE game = ? AND score < (SELECT score FROM scores WHERE game = ? ORDER BY score DESC LIMIT 1 OFFSET 999)', game, game);
    return json({ ok: true, name, best, rank, improved: best === score });
  }

  // ── reads ───────────────────────────────────────────────────────────────
  board(game, limit, ip) {
    if (!GAMES[game]) return json({ ok: false, error: 'unknown game' }, 400);
    if (this.limited(ip, 'read', 120, 60_000)) return json({ ok: false, error: 'slow down' }, 429);
    const n = Math.max(1, Math.min(200, parseInt(limit, 10) || 50));
    const ck = game + ':' + n, hit = this.cache.get(ck);
    if (hit) return json(hit, 200, { 'cache-control': 'public, max-age=10' });
    const rows = this.sql.exec('SELECT name, score, seconds, text, at FROM scores WHERE game = ? ORDER BY score DESC, at ASC LIMIT ?', game, n).toArray();
    const out = { ok: true, game, rows };
    this.cache.set(ck, out);
    return json(out, 200, { 'cache-control': 'public, max-age=10' });
  }
  tops(ip) {
    if (this.limited(ip, 'read', 120, 60_000)) return json({ ok: false, error: 'slow down' }, 429);
    const hit = this.cache.get('tops');
    if (hit) return json(hit, 200, { 'cache-control': 'public, max-age=15' });
    const tops = {};
    for (const g of Object.keys(GAMES)) {
      const r = this.sql.exec('SELECT name, score FROM scores WHERE game = ? ORDER BY score DESC, at ASC LIMIT 1', g).toArray()[0];
      if (r) tops[g] = r;
    }
    const out = { ok: true, tops };
    this.cache.set('tops', out);
    return json(out, 200, { 'cache-control': 'public, max-age=15' });
  }

  // ── weekly challenge: one featured game per week, board resets every Monday 00:00 UTC ──
  weekly(game, ip) {
    if (this.limited(ip, 'read', 120, 60_000)) return json({ ok: false, error: 'slow down' }, 429);
    const now = Date.now(), wk = weekKey(now), featured = weeklyGame(wk);
    const g = GAMES[game] ? game : featured;
    const ck = 'wk:' + wk + ':' + g, hit = this.cache.get(ck);
    if (hit) return json(hit, 200, { 'cache-control': 'public, max-age=15' });
    const rows = this.sql.exec('SELECT name, score, at FROM weekly WHERE week = ? AND game = ? ORDER BY score DESC, at ASC LIMIT 20', wk, g).toArray();
    const prevWk = weekKey(now - 7 * 86400_000);
    const lastChamp = this.sql.exec('SELECT name, score FROM weekly WHERE week = ? AND game = ? ORDER BY score DESC, at ASC LIMIT 1', prevWk, weeklyGame(prevWk)).toArray()[0] || null;
    const out = { ok: true, week: wk, featured, game: g, endsAt: weekEnd(now), rows, lastWeek: lastChamp ? { game: weeklyGame(prevWk), ...lastChamp } : null };
    this.cache.set(ck, out);
    return json(out, 200, { 'cache-control': 'public, max-age=15' });
  }

  // ── play counts + ratings (one vote per internet connection per game) ──
  stats(ip) {
    if (this.limited(ip, 'read', 120, 60_000)) return json({ ok: false, error: 'slow down' }, 429);
    const hit = this.cache.get('stats');
    if (hit && Date.now() - hit.at < 30_000) return json(hit.out, 200, { 'cache-control': 'public, max-age=30' });
    const games = {};
    for (const g of Object.keys(GAMES)) games[g] = { plays: 0, up: 0, down: 0 };
    for (const r of this.sql.exec('SELECT game, n FROM plays').toArray()) if (games[r.game]) games[r.game].plays = r.n;
    for (const r of this.sql.exec('SELECT game, SUM(v = 1) AS up, SUM(v = -1) AS down FROM votes GROUP BY game').toArray()) if (games[r.game]) { games[r.game].up = r.up || 0; games[r.game].down = r.down || 0; }
    const out = { ok: true, games };
    this.cache.set('stats', { at: Date.now(), out });
    return json(out, 200, { 'cache-control': 'public, max-age=30' });
  }
  async vote(b, ip) {
    if (this.limited(ip, 'vote', 20, 3600_000)) return json({ ok: false, error: 'slow down' }, 429);
    const game = String(b.game || ''), v = Number(b.v);
    if (!GAMES[game] || ![1, -1, 0].includes(v)) return json({ ok: false, error: 'bad vote' }, 400);
    const voter = b64u(await crypto.subtle.sign('HMAC', this.key, enc.encode('vote:' + ip))).slice(0, 22);
    if (v === 0) this.sql.exec('DELETE FROM votes WHERE game = ? AND voter = ?', game, voter);
    else this.sql.exec('INSERT OR REPLACE INTO votes (game, voter, v, at) VALUES (?, ?, ?, ?)', game, voter, v, Date.now());
    this.cache.delete('stats');
    const r = this.sql.exec('SELECT SUM(v = 1) AS up, SUM(v = -1) AS down FROM votes WHERE game = ?', game).toArray()[0];
    return json({ ok: true, up: r.up || 0, down: r.down || 0, mine: v });
  }

  // ── moderation ──────────────────────────────────────────────────────────
  async admin(b, ip) {
    if (this.limited(ip, 'adm', 10, 60_000)) return json({ ok: false, error: 'slow down' }, 429);
    const h = await sha256Hex(String(b.key || ''));
    if (ADMIN_HASH.startsWith('__') || !safeEqual(h, ADMIN_HASH)) return json({ ok: false, error: 'forbidden' }, 403);
    const nkey = String(b.name || '').trim().toLowerCase();
    this.cache.clear();
    switch (b.action) {
      case 'delete': // remove one player's entry from one game
        this.sql.exec('DELETE FROM scores WHERE game = ? AND nkey = ?', String(b.game || ''), nkey);
        return json({ ok: true });
      case 'ban': // remove the name from every board and block it from posting again
        this.sql.exec('DELETE FROM scores WHERE nkey = ?', nkey);
        this.sql.exec('INSERT OR REPLACE INTO bans (nkey, at) VALUES (?, ?)', nkey, Date.now());
        return json({ ok: true });
      case 'unban':
        this.sql.exec('DELETE FROM bans WHERE nkey = ?', nkey);
        return json({ ok: true });
      case 'list':
        return json({ ok: true, rows: this.sql.exec('SELECT game, name, score, seconds, text, at FROM scores ORDER BY game, score DESC').toArray(), bans: this.sql.exec('SELECT nkey FROM bans').toArray() });
      case 'profiles': // player levels, newest first (name = last name used in a game)
        return json({ ok: true, rows: this.sql.exec('SELECT wid, name, xp, updated FROM xp ORDER BY xp DESC LIMIT 500').toArray() });
      case 'setxp': {
        const xp = Math.max(0, Math.floor(Number(b.xp) || 0));
        if (typeof b.wid !== 'string' || !b.wid) return json({ ok: false, error: 'wid required' }, 400);
        this.sql.exec('UPDATE xp SET xp = ? WHERE wid = ?', xp, b.wid);
        return json({ ok: true });
      }
      case 'reimport':
        this.setKv('imported', '');
        await this.ensureImported(true);
        return json({ ok: true, imported: this.kv('imported') });
      default: return json({ ok: false, error: 'unknown action' }, 400);
    }
  }

  // ── one-time import of the old Firestore boards (same checks applied) ────────
  async ensureImported(force) {
    if (this.kv('imported') && !force) return;
    if (this.importing) return this.importing;
    if (!force && Number(this.kv('importRetryAt') || 0) > Date.now()) return;
    this.importing = (async () => {
      const report = {};
      for (const [game, rule] of Object.entries(GAMES)) {
        let docs = [];
        try { docs = await fetchFirestoreTop(rule.legacy, 500); } catch (e) { report[game] = 'error'; continue; }
        let kept = 0;
        for (const d of docs) {
          const score = Math.floor(d.score), secs = Math.floor(d.seconds);
          if (!(score > 0) || !(secs >= 0)) continue;
          if (score > maxScore(game, secs)) continue;      // impossible for the time played: dropped
          if (game === 'ascension' && score >= 1999999999) continue;
          const name = cleanName(d.name), nkey = name.toLowerCase();
          const at = d.at || Date.now();
          const prev = this.sql.exec('SELECT score FROM scores WHERE game = ? AND nkey = ?', game, nkey).toArray()[0];
          if (!prev) { this.sql.exec('INSERT INTO scores (game, nkey, name, score, seconds, text, at, first) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', game, nkey, name, score, secs, cleanText(d.text), at, 0); kept++; }
          else if (score > prev.score) this.sql.exec('UPDATE scores SET name = ?, score = ?, seconds = ?, text = ?, at = ? WHERE game = ? AND nkey = ?', name, score, secs, cleanText(d.text), at, game, nkey);
        }
        report[game] = docs.length + ' read, ' + kept + ' kept';
      }
      if (Object.values(report).includes('error')) { this.setKv('importRetryAt', Date.now() + 10 * 60_000); this.setKv('importReport', JSON.stringify(report)); }
      else this.setKv('imported', JSON.stringify({ at: Date.now(), report }));
      this.cache.clear();
    })().finally(() => { this.importing = null; });
    return this.importing;
  }
}

// Weeks start Monday 00:00 UTC. Key = the Monday's date.
function weekStart(ms) { const d = new Date(ms); const day = (d.getUTCDay() + 6) % 7; return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day); }
function weekKey(ms) { return new Date(weekStart(ms)).toISOString().slice(0, 10); }
function weekEnd(ms) { return weekStart(ms) + 7 * 86400_000; }
const WEEKLY_POOL = ['drift_city', 'road_hopper', 'sky_stacker', 'helix_drop', 'neon_slope', 'hoop_flick', 'neon_serpent', 'stack_storm', 'pulse_runner', 'astro_rampage', 'fusion_2048', 'shatter_break', 'void_survivors', 'up_or_lose', 'danmaku_survival', 'last_bastion', 'crypt_delver'];
const WEEKLY_POOL_V1 = WEEKLY_POOL.filter((g) => g !== 'drift_city' && g !== 'road_hopper' && g !== 'sky_stacker' && g !== 'helix_drop' && g !== 'neon_slope' && g !== 'hoop_flick'); // weeks before Drift City launched keep their featured game
function weeklyGame(wk) { const pool = wk < '2026-12-14' ? WEEKLY_POOL_V1 : WEEKLY_POOL; let h = 0; for (const c of wk) h = (h * 31 + c.charCodeAt(0)) >>> 0; return pool[h % pool.length]; }

async function fetchFirestoreTop(collection, limit) {
  const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT}/databases/(default)/documents:runQuery?key=${FIREBASE_WEB_KEY}`;
  const res = await fetch(url, {
    method: 'POST', headers: { 'content-type': 'application/json', referer: 'https://nikolympiagames.com/' },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: collection }], orderBy: [{ field: { fieldPath: 'score' }, direction: 'DESCENDING' }], limit } }),
  });
  if (!res.ok) throw new Error('firestore ' + res.status);
  const arr = await res.json();
  const num = (v) => v ? Number(v.integerValue ?? v.doubleValue ?? 0) : 0;
  return arr.filter((x) => x.document).map((x) => {
    const f = x.document.fields || {};
    return {
      name: f.name && f.name.stringValue, score: num(f.score), seconds: num(f.seconds), text: f.text && f.text.stringValue,
      at: f.createdAt && f.createdAt.timestampValue ? Date.parse(f.createdAt.timestampValue) : 0,
    };
  });
}
