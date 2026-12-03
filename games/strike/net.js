// Networking for Nikolympia Strike.
// Three transports with one API:
//   'online'  — Firebase Realtime Database (play with friends anywhere, room codes)
//   'local'   — BroadcastChannel (several tabs on one computer; handy for testing)
//   'offline' — practice vs bots, nothing leaves the browser
// Every event is delivered to everyone INCLUDING the sender, so game logic runs one path.

const RTDB_URL = (typeof window !== 'undefined' && window.NK_RTDB_URL) || (typeof firebaseConfig !== 'undefined' && firebaseConfig.databaseURL) || 'https://nikolympia-games-default-rtdb.firebaseio.com';

export function makeId(n = 8) {
  const a = 'abcdefghijkmnpqrstuvwxyz23456789';
  let s = ''; for (let i = 0; i < n; i++) s += a[(Math.random() * a.length) | 0];
  return s;
}
export function makeRoomCode() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = ''; for (let i = 0; i < 5; i++) s += a[(Math.random() * a.length) | 0];
  return s;
}

class Base {
  constructor(id) {
    this.id = id; this.players = {}; this.meta = {};
    this.h = { players: [], state: [], event: [], meta: [] };
    this.clockOffset = 0;
  }
  on(kind, cb) { this.h[kind].push(cb); }
  emit(kind, ...a) { for (const cb of this.h[kind]) { try { cb(...a); } catch (e) { console.error(e); } } }
  now() { return Date.now() + this.clockOffset; }
}

// ─── Offline (practice) ─────────────────────────────────────────────────────
class Offline extends Base {
  constructor(id) { super(id); this.kind = 'offline'; }
  async create(meta, me) { this.meta = { ...meta, host: this.id }; this.players[this.id] = me; this.emit('meta', this.meta); this.emit('players', this.players); return 'SOLO'; }
  setPlayer(pid, fields) { this.players[pid] = { ...(this.players[pid] || {}), ...fields }; this.emit('players', this.players); }
  removePlayer(pid) { delete this.players[pid]; this.emit('players', this.players); }
  sendState() {}
  sendEvent(ev) { ev.t = this.now(); setTimeout(() => this.emit('event', ev), 0); }
  setMeta(fields) { this.meta = { ...this.meta, ...fields }; this.emit('meta', this.meta); }
  leave() {}
}

// ─── Local (BroadcastChannel) ───────────────────────────────────────────────
class Local extends Base {
  constructor(id) { super(id); this.kind = 'local'; this.seen = {}; }
  _open(code) {
    this.code = code;
    this.ch = new BroadcastChannel('nk-strike-' + code);
    this.ch.onmessage = (e) => this._msg(e.data);
    this.timer = setInterval(() => {
      for (const [pid, p] of Object.entries(this.players)) if (p.owner === this.id || pid === this.id) this.ch.postMessage({ k: 'player', pid, p });
      if (this.meta.host === this.id) this.ch.postMessage({ k: 'meta', meta: this.meta });
      const now = Date.now();
      let changed = false;
      for (const pid of Object.keys(this.players)) {
        const p = this.players[pid];
        const owner = p.owner || pid;
        if (owner !== this.id && now - (this.seen[owner] || now) > 6000) { delete this.players[pid]; changed = true; }
      }
      if (changed) this.emit('players', this.players);
    }, 1000);
    window.addEventListener('pagehide', () => this.leave());
  }
  _msg(d) {
    if (d.from) this.seen[d.from] = Date.now();
    if (d.k === 'player') { const owner = d.p.owner || d.pid; this.seen[owner] = Date.now(); this.players[d.pid] = d.p; this.emit('players', this.players); }
    else if (d.k === 'remove') { delete this.players[d.pid]; this.emit('players', this.players); }
    else if (d.k === 'state') { this.seen[d.owner || d.pid] = Date.now(); this.emit('state', d.pid, d.s); }
    else if (d.k === 'event') this.emit('event', d.ev);
    else if (d.k === 'meta') { this.meta = d.meta; this.emit('meta', this.meta); }
    else if (d.k === 'hello') { this.ch.postMessage({ k: 'helloack', from: this.id }); if (this.meta.host === this.id) this.ch.postMessage({ k: 'meta', meta: this.meta }); for (const [pid, p] of Object.entries(this.players)) if (p.owner === this.id || pid === this.id) this.ch.postMessage({ k: 'player', pid, p }); }
    else if (d.k === 'helloack') this._ack = true;
  }
  async create(meta, me) {
    const code = meta.code;
    this._open(code);
    this.meta = { ...meta, host: this.id };
    this.players[this.id] = me;
    this.ch.postMessage({ k: 'meta', meta: this.meta });
    this.emit('meta', this.meta); this.emit('players', this.players); this._pub();
    return code;
  }
  async join(code, me) {
    this._open(code);
    this.players[this.id] = me;
    this.ch.postMessage({ k: 'hello', from: this.id });
    await new Promise((r) => setTimeout(r, 700));
    if (!this.meta.host) throw new Error('Room not found on this computer. (Local rooms only work between tabs of the same browser.)');
    this.emit('players', this.players);
    return code;
  }
  setPlayer(pid, fields) { this.players[pid] = { ...(this.players[pid] || {}), ...fields }; this.ch.postMessage({ k: 'player', pid, p: this.players[pid], from: this.id }); this.emit('players', this.players); }
  removePlayer(pid) { delete this.players[pid]; this.ch.postMessage({ k: 'remove', pid }); this.emit('players', this.players); }
  sendState(pid, s) { this.ch.postMessage({ k: 'state', pid, s, owner: this.id }); }
  sendEvent(ev) { ev.t = this.now(); this.ch.postMessage({ k: 'event', ev, from: this.id }); setTimeout(() => this.emit('event', ev), 0); }
  setMeta(fields) { this.meta = { ...this.meta, ...fields }; this.ch.postMessage({ k: 'meta', meta: this.meta }); this.emit('meta', this.meta); this._pub(); }
  _pub() { if (this.meta.public && this.code) try { localStorage.setItem('nk-strike-pub-' + this.code, JSON.stringify(this.meta)); } catch {} }
  // ── matchmaking (public rooms live in fixed slots) ──
  async peek(code) { try { return JSON.parse(localStorage.getItem('nk-strike-pub-' + code) || 'null'); } catch { return null; } }
  async claim(code, meta, me, fresh) {
    const cur = await this.peek(code);
    if (cur && cur.hb && Date.now() - cur.hb < fresh) return null;
    const m = { ...meta, code, hb: Date.now() };
    try { localStorage.setItem('nk-strike-pub-' + code, JSON.stringify({ ...m, host: this.id })); } catch {}
    return this.create(m, me);
  }
  leave() {
    if (!this.ch) return;
    for (const [pid, p] of Object.entries(this.players)) if (pid === this.id || p.owner === this.id) this.ch.postMessage({ k: 'remove', pid });
    if (this.meta.public && Object.entries(this.players).filter(([k, r]) => k !== this.id && r && !r.bot && r.owner !== this.id).length === 0) try { localStorage.removeItem('nk-strike-pub-' + this.code); } catch {}
    clearInterval(this.timer); this.ch.close(); this.ch = null;
  }
}

// ─── Online (Firebase Realtime Database) ────────────────────────────────────
class Online extends Base {
  constructor(id) { super(id); this.kind = 'online'; this.offs = []; }
  _db() {
    if (typeof firebase === 'undefined' || !firebase.database) throw new Error('Online play needs the Firebase Realtime Database SDK (blocked or offline).');
    if (!firebase.apps.length) throw new Error('Firebase is not configured.');
    return firebase.app().database(RTDB_URL);
  }
  async _attach(code) {
    const db = this._db();
    this.db = db; this.code = code;
    this.root = db.ref('strike/' + code);
    db.ref('.info/serverTimeOffset').on('value', (s) => { this.clockOffset = s.val() || 0; });
    const pRef = this.root.child('players');
    pRef.on('value', (s) => { this.players = s.val() || {}; this.emit('players', this.players); });
    this.root.child('meta').on('value', (s) => { this.meta = s.val() || {}; this.emit('meta', this.meta); });
    const st = this.root.child('state');
    const onSt = (s) => { if (s.key !== this.id) this.emit('state', s.key, s.val()); };
    st.on('child_added', onSt); st.on('child_changed', onSt);
    this.joinT = Date.now() + this.clockOffset - 2000;
    this.root.child('events').orderByChild('t').startAt(this.joinT).on('child_added', (s) => {
      const ev = s.val(); if (ev) this.emit('event', ev);
    });
    // cleanup on disconnect
    this.root.child('players/' + this.id).onDisconnect().remove();
    this.root.child('state/' + this.id).onDisconnect().remove();
  }
  async create(meta, me) {
    const db = this._db();
    let code = meta.code;
    for (let i = 0; i < 5; i++) {
      const snap = await db.ref('strike/' + code + '/meta').once('value');
      const m = snap.val();
      if (!m || Date.now() - (m.created || 0) > 6 * 3600e3) break;
      code = makeRoomCode();
    }
    await db.ref('strike/' + code).remove().catch(() => {});
    await db.ref('strike/' + code + '/meta').set({ ...meta, code, host: this.id, created: firebase.database.ServerValue.TIMESTAMP });
    await this._attach(code);
    await this.root.child('players/' + this.id).set(me);
    return code;
  }
  async join(code, me) {
    const db = this._db();
    const snap = await db.ref('strike/' + code + '/meta').once('value');
    if (!snap.exists()) throw new Error('Room ' + code + ' not found. Check the code with your friend.');
    const ps = await db.ref('strike/' + code + '/players').once('value');
    if (Object.keys(ps.val() || {}).length >= 12) throw new Error('Room is full (12 players).');
    await this._attach(code);
    await this.root.child('players/' + this.id).set(me);
    return code;
  }
  setPlayer(pid, fields) {
    if (!this.root) return;
    this.root.child('players/' + pid).update(fields);
    if (pid !== this.id && !this['_od' + pid]) { this['_od' + pid] = 1; this.root.child('players/' + pid).onDisconnect().remove(); this.root.child('state/' + pid).onDisconnect().remove(); }
  }
  removePlayer(pid) { if (this.root) { this.root.child('players/' + pid).remove(); this.root.child('state/' + pid).remove(); } }
  sendState(pid, s) { if (this.root) this.root.child('state/' + pid).set(s); }
  sendEvent(ev) {
    if (!this.root) return;
    ev.t = this.now();
    const ref = this.root.child('events').push(ev);
    setTimeout(() => ref.remove(), 5000);
  }
  setMeta(fields) { if (this.root) this.root.child('meta').update(fields); }
  // ── matchmaking (public rooms live in fixed slots so nobody needs a code) ──
  async peek(code) {
    const db = this._db();
    if (this._off == null) { try { this._off = (await db.ref('.info/serverTimeOffset').once('value')).val() || 0; } catch { this._off = 0; } this.clockOffset = this._off; }
    const s = await db.ref('strike/' + code + '/meta').once('value');
    return s.val();
  }
  async claim(code, meta, me, fresh) {
    const db = this._db();
    const now = Date.now() + (this._off || 0);
    const res = await db.ref('strike/' + code + '/meta').transaction((cur) => {
      if (cur && cur.hb && now - cur.hb < fresh) return; // someone is hosting it
      return { ...meta, code, host: this.id, created: now, hb: now };
    });
    if (!res.committed) return null;
    await Promise.all(['players', 'state', 'events'].map((k) => db.ref('strike/' + code + '/' + k).remove().catch(() => {})));
    await this._attach(code);
    await this.root.child('players/' + this.id).set(me);
    return code;
  }
  leave() {
    if (!this.root) return;
    for (const [pid, p] of Object.entries(this.players)) if (pid === this.id || (p && p.owner === this.id)) this.removePlayer(pid);
    this.root.off(); this.root.child('players').off(); this.root.child('meta').off(); this.root.child('state').off(); this.root.child('events').off();
    // last one out deletes the room
    if (Object.keys(this.players).filter((k) => k !== this.id && !(this.players[k] || {}).bot).length === 0) this.root.remove();
    this.root = null;
  }
}

export function createNet(kind, id) {
  if (kind === 'online') return new Online(id);
  if (kind === 'local') return new Local(id);
  return new Offline(id);
}
