// Match flow, bots, networking glue, HUD and the main loop.
import * as THREE from './lib/three.module.min.js';
import {
  S, saveSettings, $, esc, getName, setName, renderer, scene, camera, vmScene, vmCam, MAP, NAV, ENT, makeEnt, removeEnt,
  currentWeapon, matchMode, ammoOf, physics, fire, trace, eyePos, aimDir, startReload, sfx, SHOT_SND, tracer, sparks, worldFlash,
  updateFx, setCharGun, COLORS, vm, buildViewmodel, updateViewmodel, keys, toast, killFeed, renderScoreboard, requestLock, triggerPull, G, hooks, setMatchEndedFn,
} from './main.js';
import { WEAPONS, ARSENAL, DM_LOADOUT } from './weapons.js';
import { createNet, makeId, makeRoomCode } from './net.js';

const MATCH_SECONDS = { arsenal: 600, dm: 480 };
const FRAG_LIMIT = 25;
const BOT_NAMES = ['Kira', 'Dusty', 'Viper', 'Nova', 'Rook', 'Blaze', 'Echo', 'Ghost', 'Mako', 'Rex', 'Sable', 'Jinx', 'Tank', 'Pixel'];
const DIFF = { easy: { react: 0.75, err: 0.11, hs: 0.1, turn: 4 }, normal: { react: 0.45, err: 0.055, hs: 0.22, turn: 7 }, hard: { react: 0.25, err: 0.025, hs: 0.4, turn: 11 } };
const hash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };

let lastRound = -1, endShown = false, lastStateSend = 0, endTimer = null, submitted = false, dmgFlash = 0, deathCam = null;
setMatchEndedFn(() => G.net && G.net.meta && G.net.meta.state === 'ended');

// ═══ Menu / settings UI ═════════════════════════════════════════════════════
const nameIn = $('#name');
nameIn.value = getName();
nameIn.addEventListener('change', () => setName(nameIn.value));
document.querySelectorAll('[data-mode]').forEach((b) => {
  b.classList.toggle('active', b.dataset.mode === S.mode);
  b.addEventListener('click', () => { S.mode = b.dataset.mode; saveSettings(); document.querySelectorAll('[data-mode]').forEach((x) => x.classList.toggle('active', x === b)); });
});
const botsIn = $('#bots'), botsOut = $('#bots-out');
botsIn.value = S.bots; botsOut.textContent = S.bots;
botsIn.addEventListener('input', () => { S.bots = +botsIn.value; botsOut.textContent = S.bots; saveSettings(); });
$('#diff').value = S.diff; $('#diff').addEventListener('change', (e) => { S.diff = e.target.value; saveSettings(); });
function bindSetting(id, key, fmt, apply) {
  document.querySelectorAll('.set-' + id).forEach((el) => {
    el.value = S[key];
    const out = el.parentElement.querySelector('output');
    if (out) out.textContent = fmt(S[key]);
    el.addEventListener('input', () => {
      S[key] = el.type === 'range' ? +el.value : el.value; saveSettings();
      document.querySelectorAll('.set-' + id).forEach((o) => { o.value = S[key]; const oo = o.parentElement.querySelector('output'); if (oo) oo.textContent = fmt(S[key]); });
      if (apply) apply();
    });
  });
}
bindSetting('sens', 'sens', (v) => (+v).toFixed(2));
bindSetting('fov', 'fov', (v) => v + '°');
bindSetting('vol', 'vol', (v) => Math.round(v * 100) + '%');
bindSetting('quality', 'quality', (v) => v, () => toast('Graphics quality applies after reloading the page.'));

const params = new URLSearchParams(location.search);
if (params.get('room')) { $('#join-code').value = params.get('room').toUpperCase(); $('#join-code').focus(); }
if (matchMedia('(pointer:coarse)').matches && !matchMedia('(pointer:fine)').matches) $('#mobile-note').classList.remove('hidden');

$('#btn-practice').addEventListener('click', () => startSession('offline'));
$('#btn-create').addEventListener('click', () => startSession('online'));
$('#btn-local').addEventListener('click', () => startSession('local'));
$('#btn-join').addEventListener('click', () => joinSession($('#join-code').value.trim().toUpperCase(), 'online'));
$('#btn-join-local').addEventListener('click', () => joinSession($('#join-code').value.trim().toUpperCase(), 'local'));
$('#join-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#btn-join').click(); });
$('#btn-start').addEventListener('click', () => hostStartMatch());
$('#btn-leave').addEventListener('click', () => leave());
$('#btn-leave2').addEventListener('click', () => leave());
$('#btn-resume').addEventListener('click', () => requestLock());
$('#btn-copy').addEventListener('click', () => {
  const t = $('#lobby-link').textContent;
  (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('Invite link copied!'), () => toast('Copy the link manually.'));
});
$('#lobby-bots').addEventListener('input', (e) => { $('#lobby-bots-out').textContent = e.target.value; if (G.isHost) G.net.setMeta({ bots: +e.target.value }); });
document.querySelectorAll('[data-lmode]').forEach((b) => b.addEventListener('click', () => { if (G.isHost) G.net.setMeta({ mode: b.dataset.lmode }); }));

function show(id) {
  for (const s of ['#menu', '#lobby', '#hud', '#end']) $(s).classList.toggle('hidden', s !== id && !(id === '#end' && s === '#hud'));
}
function err(msg) { $('#menu-err').textContent = msg; $('#menu-err').classList.toggle('hidden', !msg); }

// ═══ Sessions ═════════════════════════════════════════════════════════════
function myRecord() {
  return { name: (nameIn.value.trim() || 'Player' + G.myId.slice(0, 3)).replace(/[<>]/g, '').slice(0, 16), color: hash(G.myId) % COLORS.length, kills: 0, deaths: 0, level: 0, bot: false, owner: G.myId, joined: Date.now() };
}
async function startSession(kind) {
  err(''); setName(nameIn.value || '');
  sfx('level');
  const net = createNet(kind, G.myId); G.net = net; wireNet(net);
  const meta = { code: makeRoomCode(), mode: S.mode, bots: kind === 'offline' ? S.bots : Math.min(S.bots, 3), diff: S.diff, state: kind === 'offline' ? 'playing' : 'lobby', round: kind === 'offline' ? 1 : 0, endAt: Date.now() + MATCH_SECONDS[S.mode] * 1000 };
  try {
    setBusy(true);
    const code = await net.create(meta, myRecord());
    G.isHost = true;
    afterJoin(code, kind);
  } catch (e) { console.error(e); err(e.message || String(e)); G.net = null; } finally { setBusy(false); }
}
async function joinSession(code, kind) {
  err('');
  if (!/^[A-Z0-9]{5}$/.test(code)) { err('Enter the 5-character room code your friend sent you.'); return; }
  setName(nameIn.value || '');
  const net = createNet(kind, G.myId); G.net = net; wireNet(net);
  try { setBusy(true); await net.join(code, myRecord()); G.isHost = false; afterJoin(code, kind); }
  catch (e) { console.error(e); err(e.message || String(e)); G.net = null; } finally { setBusy(false); }
}
function setBusy(b) { document.querySelectorAll('#menu button').forEach((x) => (x.disabled = b)); }
function afterJoin(code, kind) {
  $('#lobby-code').textContent = code;
  const url = new URL(location.href); url.search = '?room=' + code;
  $('#lobby-link').textContent = url.toString();
  $('#lobby-kind').textContent = kind === 'local' ? 'Same-computer room (open this page in another tab and join with the code)' : 'Online room — send the code or link to your friends';
  G.me = ENT.get(G.myId) || makeEnt(G.myId, myRecord());
  G.me.mine = true;
  lastRound = -1;
  onMeta(G.net.meta);
}
function leave() {
  try { if (G.net) G.net.leave(); } catch {}
  location.href = location.pathname;
}
window.addEventListener('beforeunload', () => { try { if (G.net) G.net.leave(); } catch {} });

function hostStartMatch() {
  if (!G.isHost) return;
  G.net.setMeta({ state: 'playing', round: (G.net.meta.round || 0) + 1, endAt: G.net.now() + MATCH_SECONDS[G.net.meta.mode || 'arsenal'] * 1000, winner: null });
}

// ═══ Net wiring ═══════════════════════════════════════════════════════════
function wireNet(net) {
  net.on('players', onPlayers);
  net.on('meta', onMeta);
  net.on('state', onState);
  net.on('event', onEvent);
  hooks.localShot = (e, ev) => shotVisuals(ev, true);
}
function onPlayers(players) {
  for (const [id, rec] of Object.entries(players || {})) {
    if (!rec) continue;
    let e = ENT.get(id);
    if (!e) { e = makeEnt(id, rec); if (id === G.myId) G.me = e; }
    if (!e.mine) { e.kills = rec.kills || 0; e.deaths = rec.deaths || 0; e.level = rec.level || 0; e.name = rec.name || e.name; e.bot = !!rec.bot; }
  }
  for (const id of [...ENT.keys()]) if (!(players || {})[id] && id !== G.myId) removeEnt(id);
  // host migration
  const m = G.net.meta || {};
  if (m.host && !(players || {})[m.host]) {
    const humans = Object.entries(players).filter(([, r]) => r && !r.bot).sort((a, b) => (a[1].joined || 0) - (b[1].joined || 0));
    if (humans.length && humans[0][0] === G.myId) { G.net.setMeta({ host: G.myId }); toast('You are now the host.'); }
  }
  renderLobby();
}
function onMeta(m) {
  if (!m) return;
  G.isHost = m.host === G.myId;
  if (!G.me) return;
  renderLobby();
  if (m.state === 'lobby') { G.inMatch = false; show('#lobby'); return; }
  if (m.state === 'playing') {
    if (m.round !== lastRound) { lastRound = m.round; beginRound(); }
    endShown = false; $('#end').classList.add('hidden');
    return;
  }
  if (m.state === 'ended' && !endShown) { endShown = true; showEnd(m); }
}
function onState(id, st) {
  const e = ENT.get(id);
  if (!e || e.mine || !st) return;
  e.snaps.push({ t: performance.now(), ...st });
  if (e.snaps.length > 30) e.snaps.shift();
}
function onEvent(ev) {
  if (!ev || !G.me) return;
  if (ev.type === 's') {
    const shooter = ENT.get(ev.from);
    if (!shooter || !shooter.mine) shotVisuals(ev, false);
    if (ev.to) applyHit(ev);
  } else if (ev.type === 'k') onKill(ev);
  else if (ev.type === 'win') { if (G.isHost && G.net.meta.state === 'playing') G.net.setMeta({ state: 'ended', winner: ev.id, endedAt: G.net.now() }); }
}
function shotVisuals(ev, local) {
  const o = new THREE.Vector3(...ev.o), e = new THREE.Vector3(...ev.e);
  const W = WEAPONS[ev.w] || WEAPONS.ar;
  if (!W.melee) { tracer(o, e); if (!local || ev.from !== G.myId) worldFlash(o); }
  if (!local && ev.to == null && !W.melee) sparks(e, 2, 0xffd27a, 2);
  if (ev.from === G.myId) sfx(SHOT_SND[W.model] || 'rifle', null, 0.9);
  else sfx(SHOT_SND[W.model] || 'rifle', o, 1);
  if (ev.to) { const v = ENT.get(ev.to); if (v) sparks(e, 5, 0xff5a4a, 2.5); }
}
function applyHit(ev) {
  const v = ENT.get(ev.to);
  if (!v || !v.mine || !v.alive || v.spawnProt > 0) return;
  v.hp -= ev.dmg;
  const shooter = ENT.get(ev.from);
  if (v === G.me) {
    dmgFlash = Math.min(1, dmgFlash + ev.dmg / 60); sfx('hurt');
    if (shooter) showDamageDir(shooter);
  } else if (v.ai && shooter) { v.ai.target = shooter; v.ai.seeT = Math.max(v.ai.seeT, 0.2); }
  if (v.hp <= 0) {
    v.hp = 0; v.alive = false; v.deaths++; v.respawnT = 3.2; v.deadT = 0;
    G.net.setPlayer(v.id, { deaths: v.deaths });
    G.net.sendEvent({ type: 'k', killer: ev.from, victim: v.id, w: ev.w, hs: ev.hs || 0 });
    if (v === G.me) { deathCam = { killer: ev.from, t: 0 }; $('#respawn').classList.remove('hidden'); }
  }
}
function onKill(ev) {
  killFeed(ev.killer, ev.victim, ev.w, ev.hs);
  const v = ENT.get(ev.victim), k = ENT.get(ev.killer);
  if (v && !v.mine) { v.alive = false; v.deadT = 0; }
  if (v && v.mine && matchMode() === 'arsenal' && WEAPONS[ev.w] && WEAPONS[ev.w].melee && ev.killer !== ev.victim && v.level > 0) {
    v.level--; G.net.setPlayer(v.id, { level: v.level });
    if (v === G.me) { toast('🔪 Knifed! You dropped a weapon level.', 'bad'); buildViewmodel(); }
  }
  if (k && v) sparks(new THREE.Vector3(v.pos.x, v.pos.y + 1, v.pos.z), 14, 0xffffff, 3);
  if (!k || !k.mine || ev.killer === ev.victim) return;
  k.kills++; k.streak = (k.streak || 0) + 1; if (ev.hs) k.hs = (k.hs || 0) + 1;
  const upd = { kills: k.kills };
  let won = false;
  if (matchMode() === 'arsenal') {
    k.level++;
    k.ammo = {}; k.reloadT = 0;
    if (k.level >= ARSENAL.length) { won = true; k.level = ARSENAL.length - 1; }
    upd.level = k.level;
  } else if (k.kills >= FRAG_LIMIT) won = true;
  G.net.setPlayer(k.id, upd);
  if (k === G.me) {
    sfx('kill');
    const vn = v ? v.name : 'enemy';
    toast(`${ev.hs ? '🎯 HEADSHOT · ' : ''}Eliminated <b>${esc(vn)}</b>${k.streak >= 3 ? ` · ${k.streak} streak!` : ''}`, ev.hs ? 'hs' : '');
    if (matchMode() === 'arsenal' && !won) {
      sfx('level'); buildViewmodel();
      const next = WEAPONS[ARSENAL[k.level]].name;
      $('#wlevel-pop').textContent = (k.level === ARSENAL.length - 1 ? '⚔ FINAL WEAPON: ' : '▲ ') + next;
      $('#wlevel-pop').classList.remove('pop'); void $('#wlevel-pop').offsetWidth; $('#wlevel-pop').classList.add('pop');
    }
  }
  if (won) G.net.sendEvent({ type: 'win', id: k.id });
}
function showDamageDir(src) {
  const me = G.me;
  const ang = Math.atan2(src.pos.x - me.pos.x, src.pos.z - me.pos.z);
  const rel = ang - (me.yaw + Math.PI);
  const el = document.createElement('div'); el.className = 'dmgdir';
  el.style.transform = `rotate(${-rel}rad)`;
  $('#dmgdirs').appendChild(el); setTimeout(() => el.remove(), 900);
}

// ═══ Round flow ═══════════════════════════════════════════════════════════
function beginRound() {
  G.inMatch = true; submitted = false; endShown = false;
  show('#hud'); $('#end').classList.add('hidden');
  for (const e of ENT.values()) if (e.mine) {
    Object.assign(e, { kills: 0, deaths: 0, level: 0, hs: 0, streak: 0, ammo: {}, reloadT: 0 });
    G.net.setPlayer(e.id, { kills: 0, deaths: 0, level: 0 });
    spawn(e);
  }
  buildViewmodel();
  if (G.isHost) syncBots();
  if (!G.locked) setTimeout(() => { if (!G.locked) $('#pause').classList.remove('hidden'); }, 50);
  toast(matchMode() === 'arsenal' ? `<b>ARSENAL</b> — get a kill with all ${ARSENAL.length} weapons. Golden Knife kill wins!` : `<b>DEATHMATCH</b> — first to ${FRAG_LIMIT} kills. Keys 1–6 switch weapons.`);
}
function syncBots() {
  const want = G.net.meta.bots || 0;
  const mine = [...ENT.values()].filter((e) => e.bot && e.owner === G.myId);
  for (let i = mine.length; i < want; i++) {
    const id = 'bot-' + makeId(5);
    const used = new Set([...ENT.values()].map((e) => e.name));
    const nm = 'BOT ' + (BOT_NAMES.find((n) => !used.has('BOT ' + n)) || 'Unit' + i);
    const rec = { name: nm, color: (hash(id) + i * 5) % COLORS.length, kills: 0, deaths: 0, level: 0, bot: true, owner: G.myId, joined: Date.now() };
    const e = makeEnt(id, rec); e.mine = true;
    e.ai = { path: [], target: null, seeT: 0, strafe: 1, strafeT: 0, repath: 0, stuckT: 0, lastPos: new THREE.Vector3(), think: 0, aimOff: new THREE.Vector2(), crouchT: 0 };
    G.net.setPlayer(id, rec);
    spawn(e);
  }
  for (let i = want; i < mine.length; i++) { G.net.removePlayer(mine[i].id); removeEnt(mine[i].id); }
}
function spawn(e) {
  const enemies = [...ENT.values()].filter((o) => o !== e && o.alive);
  let best = null, bestScore = -1;
  for (const sp of MAP.spawns) {
    const d = enemies.length ? Math.min(...enemies.map((o) => o.pos.distanceTo(sp))) : 50;
    const score = Math.min(d, 40) + Math.random() * 12;
    if (score > bestScore) { bestScore = score; best = sp; }
  }
  e.pos.copy(best); e.vel.set(0, 0, 0);
  e.yaw = Math.atan2(best.x, best.z); e.pitch = 0;
  if (e.bot && matchMode() === 'dm') e.weapon = DM_LOADOUT[(Math.random() * (DM_LOADOUT.length - 1)) | 0];
  e.hp = 100; e.alive = true; e.spawnProt = 1.6; e.ammo = {}; e.reloadT = 0; e.fireCD = 0.3; e.burstLeft = 0; e.recoil = 0;
  if (e === G.me) { $('#respawn').classList.add('hidden'); deathCam = null; buildViewmodel(); }
}
function showEnd(m) {
  G.inMatch = true;
  document.exitPointerLock && document.exitPointerLock();
  $('#pause').classList.add('hidden');
  const w = ENT.get(m.winner) || [...ENT.values()].sort((a, b) => b.kills - a.kills)[0];
  const iWon = w && w.id === G.myId;
  $('#end-title').textContent = iWon ? '🏆 VICTORY!' : w ? `${w.name} wins!` : 'Match over';
  $('#end').classList.toggle('won', iWon);
  renderScoreboard($('#end-board'));
  $('#end').classList.remove('hidden');
  sfx(iWon ? 'win' : 'kill');
  // rewards + leaderboard (once per round)
  if (!submitted && G.me) {
    submitted = true;
    const me = G.me, score = me.kills * 100 + (me.hs || 0) * 30 + (iWon ? 1000 : 0);
    addXp(15 + me.kills * 6 + (iWon ? 80 : 0));
    submitScore(score, `${me.kills}K ${me.deaths}D · ${matchMode() === 'arsenal' ? 'Arsenal' : 'DM'}${iWon ? ' · WIN' : ''}`);
    try { const k = 'nk_best_nikolympia-strike'; if (score > (+localStorage.getItem(k) || 0)) localStorage.setItem(k, String(score)); } catch {}
  }
  let n = 10;
  $('#end-next').textContent = `Next match in ${n}s`;
  clearInterval(endTimer);
  endTimer = setInterval(() => {
    n--; $('#end-next').textContent = n > 0 ? `Next match in ${n}s` : 'Starting…';
    if (n <= 0) { clearInterval(endTimer); if (G.isHost) hostStartMatch(); }
  }, 1000);
}
function addXp(xp) {
  try {
    const p = JSON.parse(localStorage.getItem('nk_profile') || '{}') || {};
    p.xp = (Number(p.xp) || 0) + xp; p.plays = (Number(p.plays) || 0) + 1;
    p.games = p.games || {}; const g = p.games['nikolympia-strike'] || { plays: 0 }; g.plays++; g.last = Date.now(); p.games['nikolympia-strike'] = g;
    localStorage.setItem('nk_profile', JSON.stringify(p));
    toast(`+${xp} XP`);
  } catch {}
}
async function submitScore(score, text) {
  const db = window.__NK_FB_DB;
  if (!db || score <= 0 || typeof firebase === 'undefined') return;
  try {
    await db.collection('strike_leaderboard').add({ name: (getName() || 'Player').slice(0, 16), score: Math.min(1999999999, Math.floor(score)), seconds: 0, text: text.slice(0, 40), createdAt: firebase.firestore.FieldValue.serverTimestamp() });
    toast('Score posted to the leaderboard');
  } catch (e) { console.warn('strike submit', e); }
}
async function loadLeaderboard() {
  const el = $('#menu-lb'), db = window.__NK_FB_DB;
  if (!db || typeof firebase === 'undefined') { el.innerHTML = '<p class="dim">Leaderboard offline.</p>'; return; }
  try {
    const snap = await db.collection('strike_leaderboard').orderBy('score', 'desc').limit(60).get();
    const best = new Map();
    snap.docs.forEach((d) => { const r = d.data(); const k = String(r.name || 'Player').toLowerCase(); if (!best.has(k) || r.score > best.get(k).score) best.set(k, r); });
    const rows = [...best.values()].sort((a, b) => b.score - a.score).slice(0, 10);
    el.innerHTML = rows.length ? '<ol>' + rows.map((r) => `<li><span>${esc(r.name)}</span><small>${esc(r.text || '')}</small><b>${Number(r.score).toLocaleString()}</b></li>`).join('') + '</ol>' : '<p class="dim">No scores yet — be the first!</p>';
  } catch { el.innerHTML = '<p class="dim">Leaderboard unavailable.</p>'; }
}
loadLeaderboard();

function renderLobby() {
  if (!G.net) return;
  const m = G.net.meta || {};
  const list = Object.entries(G.net.players || {}).filter(([, r]) => r);
  $('#lobby-players').innerHTML = list.map(([id, r]) => `<li><i class="dot" style="background:#${COLORS[(r.color || 0) % COLORS.length].toString(16).padStart(6, '0')}"></i>${esc(r.name)}${r.bot ? ' <small>BOT</small>' : ''}${id === m.host ? ' <small class="host">HOST</small>' : ''}${id === G.myId ? ' <small>(you)</small>' : ''}</li>`).join('');
  $('#lobby-count').textContent = list.filter(([, r]) => !r.bot).length;
  $('#btn-start').classList.toggle('hidden', !G.isHost);
  $('#lobby-wait').classList.toggle('hidden', G.isHost);
  $('#lobby-host-opts').classList.toggle('hidden', !G.isHost);
  document.querySelectorAll('[data-lmode]').forEach((b) => b.classList.toggle('active', b.dataset.lmode === (m.mode || 'arsenal')));
  $('#lobby-bots').value = m.bots || 0; $('#lobby-bots-out').textContent = m.bots || 0;
}

// ═══ Bots ═════════════════════════════════════════════════════════════════
function nearestNode(p) {
  let bi = 0, bd = 1e9;
  for (let i = 0; i < NAV.length; i++) { const n = NAV[i], d = (n.x - p.x) ** 2 + (n.z - p.z) ** 2; if (d < bd) { bd = d; bi = i; } }
  return bi;
}
function astar(a, b) {
  const open = new Set([a]), came = new Map(), g = new Map([[a, 0]]), f = new Map([[a, 0]]);
  const H = (i) => Math.hypot(NAV[i].x - NAV[b].x, NAV[i].z - NAV[b].z);
  let iter = 0;
  while (open.size && iter++ < 3000) {
    let cur = null, cf = 1e9;
    for (const i of open) { const v = f.get(i); if (v < cf) { cf = v; cur = i; } }
    if (cur === b) { const path = [cur]; while (came.has(cur)) { cur = came.get(cur); path.unshift(cur); } return path.map((i) => NAV[i]); }
    open.delete(cur);
    for (const nb of NAV[cur].n) {
      const tg = g.get(cur) + Math.hypot(NAV[cur].x - NAV[nb].x, NAV[cur].z - NAV[nb].z);
      if (tg < (g.get(nb) ?? 1e9)) { came.set(nb, cur); g.set(nb, tg); f.set(nb, tg + H(nb)); open.add(nb); }
    }
  }
  return [];
}
function canSee(a, b) {
  const o = eyePos(a), t = new THREE.Vector3(b.pos.x, b.pos.y + 1.2 - b.crouch * 0.4, b.pos.z);
  const d = t.clone().sub(o), dist = d.length(); d.normalize();
  const r = trace(a, o, d, dist + 0.5);
  return r.ent === b ? dist : 0;
}
function botUpdate(e, dt) {
  const ai = e.ai, D = DIFF[G.net.meta.diff || 'normal'] || DIFF.normal;
  const W = WEAPONS[currentWeapon(e)];
  ai.think -= dt;
  if (ai.think <= 0) {
    ai.think = 0.2 + Math.random() * 0.1;
    let best = null, bd = 1e9;
    for (const o of ENT.values()) {
      if (o === e || !o.alive) continue;
      const d = o.pos.distanceTo(e.pos);
      if (d > 75 || d > bd) continue;
      if (canSee(e, o)) { best = o; bd = d; }
    }
    if (best !== ai.target) { ai.target = best; ai.seeT = 0; ai.aimOff.set((Math.random() - 0.5) * D.err * 6, (Math.random() - 0.5) * D.err * 4); ai.wantHead = Math.random() < D.hs; }
  }
  const t = ai.target && ai.target.alive ? ai.target : null;
  let wish = { x: 0, z: 0 }, jump = false;
  const sp = W.speed;
  if (t) {
    ai.seeT += dt;
    const o = eyePos(e), aimY = t.pos.y + (ai.wantHead ? 1.62 : 1.1) - t.crouch * 0.45;
    const dx = t.pos.x - o.x, dz = t.pos.z - o.z, dist = Math.hypot(dx, dz);
    const wantYaw = Math.atan2(-dx, -dz), wantPitch = Math.atan2(aimY - o.y, dist);
    ai.aimOff.multiplyScalar(Math.pow(0.25, dt));
    const yErr = Math.atan2(Math.sin(wantYaw + ai.aimOff.x - e.yaw), Math.cos(wantYaw + ai.aimOff.x - e.yaw));
    e.yaw += Math.max(-D.turn * dt, Math.min(D.turn * dt, yErr));
    e.pitch += (wantPitch + ai.aimOff.y - e.pitch) * Math.min(1, D.turn * 0.8 * dt);
    if (ai.seeT > D.react && Math.abs(yErr) < 0.08 + (W.melee ? 0.3 : 0)) {
      if (W.melee) { if (dist < 2.2) fire(e); }
      else if (W.burst) { if (e.burstLeft <= 0 && e.fireCD <= 0 && e.burstT <= 0) e.burstLeft = W.burst; }
      else if (W.auto || Math.random() < dt * 4) fire(e);
    }
    // movement: strafe & keep distance; melee rushes
    ai.strafeT -= dt; if (ai.strafeT <= 0) { ai.strafeT = 0.5 + Math.random() * 1.1; ai.strafe = Math.random() < 0.5 ? -1 : 1; ai.crouch = !W.melee && Math.random() < 0.15; }
    const fx = dx / (dist || 1), fz = dz / (dist || 1);
    const want = W.melee ? 1 : dist > (W.scope ? 35 : W.pellets ? 6 : 18) ? 0.7 : dist < 4 ? -0.5 : 0;
    wish = { x: (fx * want + -fz * ai.strafe * 0.8) * sp, z: (fz * want + fx * ai.strafe * 0.8) * sp };
    if (want > 0.5 && dist > 10) wish = followPath(e, ai, t.pos, sp, dt) || wish;
  } else {
    if (!ai.path.length || ai.repath <= 0) {
      ai.repath = 6 + Math.random() * 4;
      const goal = Math.random() < 0.6 ? (() => { const hum = [...ENT.values()].filter((o) => o !== e && o.alive); return hum.length ? hum[(Math.random() * hum.length) | 0].pos : null; })() : null;
      const node = goal ? nearestNode(goal) : (Math.random() * NAV.length) | 0;
      ai.path = astar(nearestNode(e.pos), node);
    }
    ai.repath -= dt;
    wish = followPath(e, ai, null, sp, dt) || wish;
    const mv = Math.hypot(wish.x, wish.z);
    if (mv > 0.1) { const wy = Math.atan2(-wish.x, -wish.z); const d = Math.atan2(Math.sin(wy - e.yaw), Math.cos(wy - e.yaw)); e.yaw += Math.max(-4 * dt, Math.min(4 * dt, d)); e.pitch *= 0.95; }
  }
  // stuck detection
  ai.stuckT += dt;
  if (ai.stuckT > 0.8) {
    if (e.pos.distanceTo(ai.lastPos) < 0.4 && Math.hypot(wish.x, wish.z) > 1) { jump = true; ai.path = []; ai.strafe *= -1; }
    ai.lastPos.copy(e.pos); ai.stuckT = 0;
  }
  e.crouch += ((ai.crouch && t ? 1 : 0) - e.crouch) * Math.min(1, dt * 8);
  const mul = e.crouch > 0.5 ? 0.55 : 1;
  physics(e, { x: wish.x * mul, z: wish.z * mul }, jump, dt);
}
function followPath(e, ai, goalPos, sp, dt) {
  if (goalPos) {
    ai.repath -= dt;
    if (!ai.path.length || ai.repath <= 0) { ai.repath = 1.5; ai.path = astar(nearestNode(e.pos), nearestNode(goalPos)); }
  }
  while (ai.path.length && Math.hypot(ai.path[0].x - e.pos.x, ai.path[0].z - e.pos.z) < 1.3) ai.path.shift();
  if (!ai.path.length) return null;
  const n = ai.path[0], dx = n.x - e.pos.x, dz = n.z - e.pos.z, d = Math.hypot(dx, dz) || 1;
  return { x: dx / d * sp, z: dz / d * sp };
}

// ═══ Per-frame simulation ═════════════════════════════════════════════════
function updateMine(e, dt) {
  if (e.spawnProt > 0) e.spawnProt -= dt;
  if (!e.alive) {
    e.respawnT -= dt; e.deadT += dt;
    if (e === G.me) $('#respawn-t').textContent = Math.max(0, e.respawnT).toFixed(1);
    if (e.respawnT <= 0 && G.net.meta.state === 'playing') spawn(e);
    return;
  }
  const key = currentWeapon(e), W = WEAPONS[key];
  if (e.fireCD > 0) e.fireCD -= dt;
  if (e.burstT > 0) e.burstT -= dt;
  e.recoil = Math.max(0, (e.recoil || 0) - dt * 0.12);
  if (e.reloadT > 0) { e.reloadT -= dt; if (e.reloadT <= 0) { e.ammo[e.reloading || key] = WEAPONS[e.reloading || key].mag; e.reloadT = 0; } }
  if (e.burstLeft > 0 && e.fireCD <= 0) {
    if (fire(e, G.scoped)) { e.burstLeft--; if (e.burstLeft <= 0) { e.burstT = W.burstDelay || 0.3; e.fireCD = Math.max(e.fireCD, W.burstDelay || 0.3); } }
    else e.burstLeft = 0;
  }
  if (e === G.me) updateMe(dt, W); else if (e.ai) botUpdate(e, dt);
}
let stepT = 0;
function updateMe(dt, W) {
  const me = G.me;
  const active = G.locked;
  let fx = 0, fz = 0;
  if (active) {
    if (keys.KeyW) fz -= 1; if (keys.KeyS) fz += 1; if (keys.KeyA) fx -= 1; if (keys.KeyD) fx += 1;
  }
  const len = Math.hypot(fx, fz) || 1;
  const crouch = active && (keys.ControlLeft || keys.KeyC);
  const walk = active && keys.ShiftLeft;
  me.crouch += ((crouch ? 1 : 0) - me.crouch) * Math.min(1, dt * 12);
  const speed = W.speed * (me.crouch > 0.5 ? 0.5 : walk ? 0.55 : 1) * (G.scoped ? 0.6 : 1);
  const sy = Math.sin(me.yaw), cy = Math.cos(me.yaw);
  const wish = { x: (fx * cy + fz * sy) / len * speed, z: (-fx * sy + fz * cy) / len * speed };
  physics(me, wish, active && keys.Space, dt);
  // footsteps
  const v = Math.hypot(me.vel.x, me.vel.z);
  if (me.onGround && v > 3.2 && !walk && me.crouch < 0.5) { stepT -= dt * v / 5; if (stepT <= 0) { stepT = 0.36; sfx('step', null, 0.8); } }
  // firing
  if (active && G.mouseDown && W.auto) fire(me, G.scoped);
  G.scoped = active && !!W.scope && G.rightDown && me.reloadT <= 0;
  if (G.meleeCD > 0) G.meleeCD -= dt;
  if (W.auto && !G.mouseDown) me.recoil = Math.max(0, (me.recoil || 0) - dt * 0.2);
}
// remote interpolation
const _a = new THREE.Vector3();
function updateRemote(e, dt) {
  const rt = performance.now() - 110;
  const s = e.snaps;
  if (!s.length) return;
  let a = s[0], b = s[s.length - 1];
  for (let i = s.length - 1; i >= 0; i--) if (s[i].t <= rt) { a = s[i]; b = s[i + 1] || s[i]; break; }
  const k = b.t > a.t ? Math.min(1, Math.max(0, (rt - a.t) / (b.t - a.t))) : 1;
  const L = (p, q) => p + (q - p) * k;
  const prev = _a.copy(e.pos);
  e.pos.set(L(a.x, b.x), L(a.y, b.y), L(a.z, b.z));
  const dy = Math.atan2(Math.sin(b.yw - a.yw), Math.cos(b.yw - a.yw));
  e.yaw = a.yw + dy * k; e.pitch = L(a.pt, b.pt); e.crouch = L(a.c || 0, b.c || 0);
  e.vel.set((e.pos.x - prev.x) / Math.max(dt, 1e-3), 0, (e.pos.z - prev.z) / Math.max(dt, 1e-3));
  e.hp = b.hp; e.weapon = b.w || e.weapon;
  if (b.a && !e.alive) { e.alive = true; }
  if (!b.a && e.alive) { e.alive = false; e.deadT = 0; }
  if (!e.alive) e.deadT += dt;
  e.remoteWeapon = b.w;
}
function sendStates(now) {
  if (now - lastStateSend < 66) return;
  lastStateSend = now;
  for (const e of ENT.values()) if (e.mine) {
    G.net.sendState(e.id, { x: r2(e.pos.x), y: r2(e.pos.y), z: r2(e.pos.z), yw: r2(e.yaw), pt: r2(e.pitch), c: r2(e.crouch), w: currentWeapon(e), hp: Math.max(0, Math.round(e.hp)), a: e.alive ? 1 : 0, t: now });
  }
}
const r2 = (v) => Math.round(v * 100) / 100;

// character animation
function animateChar(e, dt) {
  const m = e.model;
  const show = e.id !== G.myId || !G.inMatch;
  m.root.visible = show && (e.alive || e.deadT < 2.5) && (e.alive || !e.mine || e !== G.me);
  if (!m.root.visible) return;
  m.root.position.set(e.pos.x, e.pos.y, e.pos.z);
  m.root.rotation.y = e.yaw;
  const sp = Math.hypot(e.vel.x, e.vel.z);
  e.walk += dt * sp * 1.9;
  const sw = Math.sin(e.walk) * Math.min(1, sp / 4) * 0.75;
  m.legs[0].rotation.x = sw; m.legs[1].rotation.x = -sw;
  const drop = e.crouch * 0.5;
  m.body.position.y = -drop;
  m.legs.forEach((l) => { l.rotation.x -= e.crouch * 0.9; });
  // arms hold gun forward, follow pitch
  m.arms[1].rotation.x = -Math.PI / 2 + e.pitch * 0.9; m.arms[1].rotation.z = 0;
  m.arms[0].rotation.x = -Math.PI / 2.4 + e.pitch * 0.9; m.arms[0].rotation.y = 0.5; m.arms[0].rotation.z = 0.25;
  m.head.rotation.x = -e.pitch * 0.5;
  setCharGun(m, currentWeapon(e) && e.mine ? currentWeapon(e) : (e.remoteWeapon || 'ar'));
  if (!e.alive) {
    const k = Math.min(1, e.deadT / 0.45);
    m.root.rotation.x = -k * Math.PI / 2 * 0.95; m.root.position.y = e.pos.y + k * 0.25;
  } else m.root.rotation.x = 0;
  // spawn protection shimmer
  m.tag.material.opacity = e.spawnProt > 0 ? 0.5 + Math.sin(performance.now() / 60) * 0.4 : 1;
}

// ═══ HUD ══════════════════════════════════════════════════════════════════
function updateHud(dt) {
  const me = G.me; if (!me) return;
  const key = currentWeapon(me), W = WEAPONS[key];
  $('#hp').textContent = Math.max(0, Math.ceil(me.hp));
  $('#hp-bar').style.width = Math.max(0, me.hp) + '%';
  $('#hp-bar').classList.toggle('low', me.hp < 35);
  $('#ammo').innerHTML = W.melee ? '∞' : me.reloadT > 0 ? '<small>RELOADING</small>' : `${ammoOf(me, key)}<small>/ ${W.mag}</small>`;
  $('#wname').textContent = W.name;
  const ars = matchMode() === 'arsenal';
  $('#wlevel').innerHTML = ars ? `Weapon <b>${me.level + 1}</b> / ${ARSENAL.length}${me.level < ARSENAL.length - 1 ? ` · next: ${WEAPONS[ARSENAL[me.level + 1]].name}` : ' · <b class="gold">KNIFE KILL WINS</b>'}` : 'Keys 1–6: Rifle · SMG · Shotgun · Sniper · Deagle · Knife';
  $('#ladder').innerHTML = ars ? ARSENAL.map((k, i) => `<i class="${i < me.level ? 'done' : i === me.level ? 'cur' : ''}" title="${WEAPONS[k].name}"></i>`).join('') : '';
  const m = G.net.meta || {};
  const left = Math.max(0, ((m.endAt || 0) - G.net.now()) / 1000);
  $('#timer').textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
  const top = [...ENT.values()].sort((a, b) => ars ? (b.level - a.level) || (b.kills - a.kills) : b.kills - a.kills)[0];
  $('#leader').innerHTML = top ? `Leader: <b>${esc(top.name)}</b> ${ars ? `(${top.level + 1}/${ARSENAL.length})` : `(${top.kills}/${FRAG_LIMIT})`}` : '';
  // crosshair spread
  const spread = me.alive ? Math.min(60, 6 + ((W.scope && !G.scoped ? W.unscopedSpread : W.spread) + W.moveSpread * Math.min(1, Math.hypot(me.vel.x, me.vel.z) / W.speed) + (me.onGround ? 0 : 0.06) + (me.recoil || 0)) * 500) : 6;
  $('#crosshair').style.setProperty('--gap', spread.toFixed(1) + 'px');
  $('#crosshair').classList.toggle('hidden', G.scoped || W.melee && false);
  $('#scope').classList.toggle('hidden', !G.scoped);
  if (G.hmT > 0) { G.hmT -= dt; if (G.hmT <= 0) $('#hitmarker').classList.remove('on'); }
  dmgFlash = Math.max(0, dmgFlash - dt * 1.5);
  $('#vignette').style.opacity = Math.max(dmgFlash, me.hp < 35 && me.alive ? 0.35 + Math.sin(performance.now() / 300) * 0.1 : 0);
  $('#prot').classList.toggle('hidden', !(me.spawnProt > 0 && me.alive));
}

// ═══ Main loop ════════════════════════════════════════════════════════════
let last = performance.now(), orbit = 0;
function loop(now) {
  requestAnimationFrame(loop);
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (G.net && G.inMatch && G.net.meta.state !== 'lobby') {
    for (const e of ENT.values()) { if (e.mine) updateMine(e, dt); else updateRemote(e, dt); }
    sendStates(now);
    if (G.isHost && G.net.meta.state === 'playing' && G.net.now() > (G.net.meta.endAt || Infinity)) {
      const top = [...ENT.values()].sort((a, b) => matchMode() === 'arsenal' ? (b.level - a.level) || (b.kills - a.kills) : b.kills - a.kills)[0];
      G.net.setMeta({ state: 'ended', winner: top ? top.id : null, endedAt: G.net.now() });
    }
  } else if (G.net) for (const e of ENT.values()) if (!e.mine) updateRemote(e, dt);
  for (const e of ENT.values()) { e.renderPos = e.pos; animateChar(e, dt); }
  updateFx(dt);
  const me = G.me;
  // camera
  if (G.inMatch && me) {
    if (me.alive) {
      camera.position.set(me.pos.x, me.pos.y + 1.6 - me.crouch * 0.5, me.pos.z);
      G.camKick *= Math.pow(0.001, dt);
      camera.rotation.set(me.pitch + G.camKick, me.yaw, 0);
    } else if (deathCam) {
      deathCam.t += dt;
      const k = ENT.get(deathCam.killer);
      camera.position.lerp(new THREE.Vector3(me.pos.x, me.pos.y + 4 + deathCam.t, me.pos.z + 3), Math.min(1, dt * 2));
      if (k && k !== me) camera.lookAt(k.pos.x, k.pos.y + 1.2, k.pos.z);
    }
    const W = WEAPONS[currentWeapon(me)];
    const targetFov = G.scoped ? 22 : G.rightDown && !W.melee && !W.scope ? S.fov * 0.82 : S.fov;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * (G.scoped ? 30 : 14));
    camera.updateProjectionMatrix();
    updateViewmodel(dt);
    updateHud(dt);
  } else {
    orbit += dt * 0.05;
    camera.position.set(Math.sin(orbit) * 42, 18 + Math.sin(orbit * 0.7) * 4, Math.cos(orbit) * 32);
    camera.lookAt(0, 2, 0);
    camera.fov = 60; camera.updateProjectionMatrix();
  }
  renderer.clear();
  renderer.render(scene, camera);
  if (G.inMatch && me && me.alive && vm.group && vm.group.visible) { renderer.clearDepth(); renderer.render(vmScene, vmCam); }
}
requestAnimationFrame(loop);
$('#loading').classList.add('hidden');
window.__strike = { G, ENT, fire };
