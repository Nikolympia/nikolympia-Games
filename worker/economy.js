/**
 * Coins, upgrades and unlocks for every game that has a persistent currency, kept on the server.
 *
 *   POST /api/econ/<game>/wallet {wallet?, idToken?, legacy?}   -> {wallet, coins, levels|owned}
 *   POST /api/econ/<game>/earn   {wallet?, idToken?, token, ...run facts} -> {coins, earned}
 *   POST /api/econ/<game>/buy    {wallet?, idToken?, id}        -> {coins, levels|owned}
 *
 * Wallet owner: the signed-in Firebase account (ID token verified with Google's public keys), otherwise a
 * device wallet that the server signed ("d.<id>.<sig>"). Coins are only added for a run ticket the server
 * issued, at most what that run could earn in the real time it lasted, once per ticket. Prices live here.
 */
import { verifyFirebaseIdToken } from './firebase-auth.js';

const LEGACY_UNTIL = Date.parse('2027-01-04T00:00:00Z'); // old local coins can be brought over during the first 30 days

const lvl = (max, costs) => ({ max, costs });
export const ECON = {
  void: {
    ticket: 'void_survivors', maxAge: 4 * 3600, startCoins: 0, legacyCap: 25000, kind: 'levels',
    levels: {
      metaHp: lvl(5, [200, 500, 1200, 2800, 6000]), metaDmg: lvl(5, [200, 500, 1200, 2800, 6000]), metaSpd: lvl(5, [200, 500, 1200, 2800, 6000]),
      metaXp: lvl(5, [150, 400, 1000, 2200, 5000]), metaRange: lvl(5, [120, 350, 800, 1800, 4000]), metaStart: lvl(3, [800, 2500, 6000]),
    },
    // kills + 5 per minute survived + 50 per boss + chest coins
    earn(c, e) {
      const kills = clampInt(c.kills, 0, 10 * e + 20), secs = clampInt(c.seconds, 0, e + 5);
      const bosses = clampInt(c.bosses, 0, Math.floor(e / 120) + (e > 60 ? 1 : 0)), chest = clampInt(c.chest, 0, 15 * (Math.floor(e / 20) + 1));
      return kills + Math.floor(secs / 60) * 5 + bosses * 50 + chest;
    },
  },
  pulse: {
    ticket: 'pulse_runner', maxAge: 4 * 3600, startCoins: 0, legacyCap: 5000, kind: 'items', free: ['pulse'],
    items: { ember: 150, venom: 300, royal: 600, gold: 1200, prism: 2500 },
    earn(c, e) { return clampInt(c.coins, 0, 5 * e + 20); }, // coins picked up during the run
  },
  strike: {
    ticket: 'strike', maxAge: 3600, startCoins: 250, legacyCap: 10000, kind: 'items', free: ['o:standard', 's:factory'],
    items: {
      'o:urban': 300, 'o:woodland': 300, 'o:arctic': 500, 'o:midnight': 600, 'o:crimson': 800, 'o:shadow': 1200, 'o:gold': 2000, 'o:neon': 3000,
      's:woodland': 250, 's:desert': 250, 's:arctic': 400, 's:tiger': 600, 's:carbon': 700, 's:crimson': 900, 's:ocean': 900, 's:dragon': 1500, 's:neon': 2000, 's:gold': 3500,
    },
    // 25 per match + 10 per kill + 5 per headshot + 150 for a win (at most one kill per second of match)
    earn(c, e) {
      if (e < 15) return 0;
      const kills = clampInt(c.kills, 0, e + 5), hs = clampInt(c.hs, 0, kills);
      return 25 + kills * 10 + hs * 5 + (c.win ? 150 : 0);
    },
  },
};

function clampInt(v, lo, hi) { return Math.max(lo, Math.min(Math.floor(Number(v) || 0), Math.floor(hi))); }
const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function setupEconomyTables(sql) {
  sql.exec(`CREATE TABLE IF NOT EXISTS econ (wid TEXT, game TEXT, coins INTEGER, data TEXT, legacy INTEGER, earned INTEGER, updated INTEGER, PRIMARY KEY (wid, game))`);
  sql.exec(`CREATE TABLE IF NOT EXISTS econ_owner (wid TEXT PRIMARY KEY, merged INTEGER)`);
  sql.exec(`CREATE TABLE IF NOT EXISTS earns (nonce TEXT PRIMARY KEY, wid TEXT, credited INTEGER, exp INTEGER)`);
  sql.exec(`CREATE TABLE IF NOT EXISTS legacy_ips (iph TEXT PRIMARY KEY, at INTEGER)`);
}

export class Economy {
  constructor(sql, hmacKey, readTicket, limited) { this.sql = sql; this.key = hmacKey; this.readTicket = readTicket; this.limited = limited; }

  async sign(s) { return b64u(await crypto.subtle.sign('HMAC', this.key, enc.encode(s))); }
  async newDeviceWallet() { const id = b64u(crypto.getRandomValues(new Uint8Array(16))); return 'd.' + id + '.' + (await this.sign('wallet:' + id)); }
  async deviceId(token) {
    if (typeof token !== 'string' || token.length > 200) return null;
    const [kind, id, sig] = token.split('.');
    if (kind !== 'd' || !id || !sig) return null;
    const good = await this.sign('wallet:' + id);
    if (good.length !== sig.length) return null;
    let d = 0; for (let i = 0; i < sig.length; i++) d |= sig.charCodeAt(i) ^ good.charCodeAt(i);
    return d === 0 ? 'd:' + id : null;
  }

  clean(g, data) {
    const E = ECON[g];
    if (E.kind === 'levels') {
      const m = {};
      if (data && typeof data === 'object' && !Array.isArray(data)) for (const [id, def] of Object.entries(E.levels)) { const v = clampInt(data[id], 0, def.max); if (v > 0) m[id] = v; }
      return m;
    }
    const owned = new Set(E.free);
    if (Array.isArray(data)) for (const id of data) if (has(E.items, id)) owned.add(id);
    return [...owned];
  }
  get(wid, g) {
    let r = this.sql.exec('SELECT coins, data, legacy FROM econ WHERE wid = ? AND game = ?', wid, g).toArray()[0];
    if (!r) {
      this.sql.exec('INSERT OR IGNORE INTO econ (wid, game, coins, data, legacy, earned, updated) VALUES (?, ?, ?, ?, 0, 0, ?)', wid, g, ECON[g].startCoins, JSON.stringify(this.clean(g, null)), Date.now());
      r = { coins: ECON[g].startCoins, data: JSON.stringify(this.clean(g, null)), legacy: 0 };
    }
    return { coins: r.coins, data: this.clean(g, JSON.parse(r.data || 'null')), legacy: r.legacy };
  }
  put(wid, g, w) { this.sql.exec('UPDATE econ SET coins = ?, data = ?, legacy = ?, updated = ? WHERE wid = ? AND game = ?', w.coins, JSON.stringify(w.data), w.legacy ? 1 : 0, Date.now(), wid, g); }

  /** Which wallet does this request belong to? Signing in for the first time moves the device's balances to the account. */
  async resolve(b) {
    let devTok = b.wallet, devWid = await this.deviceId(devTok);
    if (!devWid) { devTok = await this.newDeviceWallet(); devWid = await this.deviceId(devTok); }
    const uid = b.idToken ? await verifyFirebaseIdToken(b.idToken) : null;
    if (!uid) return { wid: devWid, wallet: devTok, account: false };
    const fwid = 'fb:' + uid;
    if (!this.sql.exec('SELECT 1 FROM econ_owner WHERE wid = ?', fwid).toArray().length) {
      this.sql.exec('INSERT INTO econ_owner (wid, merged) VALUES (?, ?)', fwid, Date.now());
      for (const g of Object.keys(ECON)) {
        const dv = this.get(devWid, g), ac = this.get(fwid, g);
        const data = ECON[g].kind === 'levels'
          ? Object.fromEntries(Object.keys(ECON[g].levels).map((k) => [k, Math.max(dv.data[k] || 0, ac.data[k] || 0)]))
          : [...new Set([...dv.data, ...ac.data])];
        this.put(fwid, g, { coins: Math.max(0, ac.coins + dv.coins - ECON[g].startCoins) /* both wallets began with the same starting coins */, data: this.clean(g, data), legacy: dv.legacy || ac.legacy });
        this.put(devWid, g, { coins: 0, data: this.clean(g, null), legacy: 1 });
      }
    }
    return { wid: fwid, wallet: devTok, account: true };
  }

  async handle(g, action, b, ip) {
    const E = ECON[g];
    if (!E) return [404, { ok: false, error: 'unknown game' }];
    if (this.limited(ip, 'eco', 60, 60_000)) return [429, { ok: false, error: 'slow down' }];
    const who = await this.resolve(b);
    const w = this.get(who.wid, g);
    const out = (extra = {}) => [200, { ok: true, wallet: who.wallet, account: who.account, coins: w.coins, [E.kind]: w.data, ...extra }];

    if (action === 'wallet') {
      if (!w.legacy) {
        const L = b.legacy;
        const iph = (await this.sign('ip:' + g + ':' + ip)).slice(0, 22);
        const ipUsed = this.sql.exec('SELECT 1 FROM legacy_ips WHERE iph = ?', iph).toArray().length > 0;
        if (L && typeof L === 'object' && !ipUsed && Date.now() < LEGACY_UNTIL && (Number(L.coins) > 0 || L.data)) {
          this.sql.exec('INSERT OR IGNORE INTO legacy_ips (iph, at) VALUES (?, ?)', iph, Date.now());
          w.coins += clampInt(L.coins, 0, E.legacyCap) - (E.startCoins && Number(L.coins) > 0 ? Math.min(E.startCoins, w.coins) : 0);
          const ld = this.clean(g, L.data);
          if (E.kind === 'levels') for (const [k, v] of Object.entries(ld)) w.data[k] = Math.max(w.data[k] || 0, v);
          else w.data = this.clean(g, [...w.data, ...ld]);
        }
        w.legacy = 1; this.put(who.wid, g, w);
      }
      return out();
    }

    if (action === 'earn') {
      const tk = await this.readTicket(b.token);
      if (!tk || tk.g !== E.ticket) return [403, { ok: false, error: 'invalid ticket' }];
      const elapsed = (Date.now() - tk.t) / 1000;
      if (elapsed > E.maxAge) return [403, { ok: false, error: 'ticket expired' }];
      const total = E.earn(b, elapsed);
      const prev = this.sql.exec('SELECT wid, credited FROM earns WHERE nonce = ?', g + ':' + tk.n).toArray()[0];
      if (prev && prev.wid !== who.wid) return [403, { ok: false, error: 'ticket used' }];
      const add = Math.max(0, total - (prev ? prev.credited : 0));
      if (add > 0) {
        w.coins += add; this.put(who.wid, g, w);
        this.sql.exec('UPDATE econ SET earned = earned + ? WHERE wid = ? AND game = ?', add, who.wid, g);
        this.sql.exec('INSERT OR REPLACE INTO earns (nonce, wid, credited, exp) VALUES (?, ?, ?, ?)', g + ':' + tk.n, who.wid, total, tk.t + (E.maxAge + 3600) * 1000);
      }
      if (Math.random() < 0.02) this.sql.exec('DELETE FROM earns WHERE exp < ?', Date.now());
      return out({ earned: add });
    }

    if (action === 'buy') {
      if (E.kind === 'levels') {
        if (!has(E.levels, b.id)) return [400, { ok: false, error: 'unknown item' }];
        const def = E.levels[b.id], cur = w.data[b.id] || 0;
        if (cur >= def.max) return [409, { ok: false, error: 'maxed', coins: w.coins, levels: w.data }];
        if (w.coins < def.costs[cur]) return [409, { ok: false, error: 'not enough coins', coins: w.coins, levels: w.data }];
        w.coins -= def.costs[cur]; w.data[b.id] = cur + 1;
      } else {
        if (!has(E.items, b.id) && !E.free.includes(b.id)) return [400, { ok: false, error: 'unknown item' }];
        if (w.data.includes(b.id)) return out({ already: true });
        const price = E.items[b.id];
        if (w.coins < price) return [409, { ok: false, error: 'not enough coins', coins: w.coins, items: w.data }];
        w.coins -= price; w.data = this.clean(g, [...w.data, b.id]);
      }
      this.put(who.wid, g, w);
      return out();
    }
    return [404, { ok: false, error: 'not found' }];
  }
}
