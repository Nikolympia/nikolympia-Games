// Nikolympia Strike v2 — loading, menus, locker, match flow (Arsenal / FFA / TDM), bots, grenades, HUD, main loop.
import * as THREE from 'three';
import {
  S, saveSettings, $, esc, getName, setName, renderer, scene, camera, vmScene, vmCam, W, loadWorld, updateSnow, setRenderScale, ENT, makeEnt, removeEnt,
  currentWeapon, matchMode, ammoOf, physics, fire, trace, eyePos, aimDir, sfx, SHOT_SND, tracer, sparks, worldFlash,
  updateFx, setCharGun, COLORS, vm, buildViewmodel, updateViewmodel, keys, toast, killFeed, renderScoreboard, requestLock, G, hooks, setMatchEndedFn,
  isTeammate, RUN, outfitFor, hashStr,
} from './main.js';
import { WEAPONS, ARSENAL, DM_LOADOUT } from './weapons.js';
import { createNet, makeId, makeRoomCode } from './net.js';
import { loadAll, store } from './assets.js';
import { setSoldierSource, makeSoldier, updateSoldier, applyOutfit } from './characters.js';
import { MAP_LIST, rayBoxes } from './maps.js';
import { OUTFITS, WEAPON_SKINS, profile, saveProfile, buyOnServer, applyWallet, syncWallet, outfitById, skinMaterial } from './skins.js';

const MATCH_SECONDS = { arsenal: 600, dm: 480, tdm: 540 };
const FRAG_LIMIT = 25, TEAM_LIMIT = 40;
const MODE_NAMES = { arsenal: 'Arsenal', dm: 'Free-for-all', tdm: 'Team Deathmatch' };
const BOT_NAMES = ['Kira', 'Dusty', 'Viper', 'Nova', 'Rook', 'Blaze', 'Echo', 'Ghost', 'Mako', 'Rex', 'Sable', 'Jinx', 'Tank', 'Pixel', 'Frost', 'Havoc'];
const DIFF = { easy: { react: 0.75, err: 0.11, hs: 0.1, turn: 4 }, normal: { react: 0.45, err: 0.055, hs: 0.22, turn: 7 }, hard: { react: 0.25, err: 0.025, hs: 0.4, turn: 11 } };
const TIPS = [
  'Headshots deal 2–3× damage. Aim for the visor!',
  'In Arsenal, getting knifed drops you back one weapon. Watch your back.',
  'Press G to throw a frag grenade — great for clearing rooms.',
  'Hold Shift to sprint, C to crouch for better accuracy.',
  'Right-click to aim down sights. The Longshot sniper zooms in.',
  'Earn coins every match and spend them in the Locker on outfits and weapon skins.',
  'Create a room and send the 5-letter code to play with friends.',
  'Team Deathmatch: first team to 40 kills wins.',
];
let lastRound = -1, endShown = false, lastStateSend = 0, endTimer = null, submitted = false, dmgFlash = 0, deathCam = null;
let curMapId = null, roundStart = 0;
const multi = { n: 0, t: 0 };
setMatchEndedFn(() => G.net && G.net.meta && G.net.meta.state === 'ended');
const r2 = (v) => Math.round(v * 100) / 100;

// ═══ Loading ══════════════════════════════════════════════════════════════
let tipI = Math.floor(Math.random() * TIPS.length);
$('#load-tip').textContent = TIPS[tipI];
const tipTimer = setInterval(() => { tipI = (tipI + 1) % TIPS.length; $('#load-tip').textContent = TIPS[tipI]; }, 3500);
loadAll(['day', 'night', 'snow'], (k, file) => {
  $('#load-bar').style.width = (k * 100).toFixed(0) + '%';
  $('#load-pct').textContent = Math.round(k * 100) + '%';
  $('#load-file').textContent = 'Loading ' + file;
}).then(() => {
  setSoldierSource(store.soldier);
  $('#load-file').textContent = 'Building map…';
  setTimeout(() => {
    switchMap(S.map === 'random' || !MAP_LIST.find((m) => m.id === S.map) ? 'dust' : S.map);
    clearInterval(tipTimer);
    $('#loading').classList.add('done');
    setTimeout(() => $('#loading').classList.add('hidden'), 700);
    initMenu();
    requestAnimationFrame(loop);
  }, 30);
}).catch((e) => { console.error(e); $('#load-file').textContent = 'Failed to load assets — check your connection and refresh.'; });

function switchMap(id) {
  if (curMapId === id && W.map) return;
  curMapId = id;
  loadWorld(id);
  drawMinimapBase();
}

// ═══ Menu ═════════════════════════════════════════════════════════════════
const nameIn = $('#name');
function refreshHeader() {
  const p = profile();
  $('#pc-coins').textContent = p.coins.toLocaleString();
  let xp = 0; try { xp = Number(JSON.parse(localStorage.getItem('nk_profile') || '{}').xp) || 0; } catch {}
  $('#pc-level').textContent = 'LV ' + (Math.floor(Math.sqrt(xp / 60)) + 1);
  if ($('#locker-coins')) $('#locker-coins').textContent = p.coins.toLocaleString();
}
window.addEventListener('nk-xp', () => { try { refreshHeader(); } catch (_) {} });
function initMenu() {
  nameIn.value = getName();
  nameIn.addEventListener('change', () => setName(nameIn.value));
  refreshHeader();
  syncWallet().then((d) => { if (d && d.ok) { refreshHeader(); if ($('#locker-coins') && document.querySelector('.lk-item')) renderLockerGrids(); } });
  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => openTab(b.dataset.tab)));
  document.querySelectorAll('[data-mode]').forEach((b) => {
    b.classList.toggle('active', b.dataset.mode === S.mode);
    b.addEventListener('click', () => { S.mode = b.dataset.mode; saveSettings(); sfx('click'); document.querySelectorAll('[data-mode]').forEach((x) => x.classList.toggle('active', x === b)); });
  });
  renderMapCards();
  const botsIn = $('#bots'); botsIn.value = S.bots; $('#bots-out').textContent = S.bots;
  botsIn.addEventListener('input', () => { S.bots = +botsIn.value; $('#bots-out').textContent = S.bots; saveSettings(); });
  $('#diff').value = S.diff; $('#diff').addEventListener('change', (e) => { S.diff = e.target.value; saveSettings(); });
  bindSetting('sens', 'sens', (v) => (+v).toFixed(2));
  bindSetting('fov', 'fov', (v) => v + '°');
  bindSetting('vol', 'vol', (v) => Math.round(v * 100) + '%');
  bindSetting('quality', 'quality', (v) => v, () => toast('Graphics quality applies after reloading the page.'));
  bindSetting('xhair', 'xhair', () => '', () => applyCrosshair());
  const fps = $('#set-fps'); fps.checked = !!S.showFps; fps.addEventListener('change', () => { S.showFps = fps.checked; saveSettings(); $('#fps').classList.toggle('hidden', !S.showFps); });
  $('#fps').classList.toggle('hidden', !S.showFps);
  applyCrosshair();
  const params = new URLSearchParams(location.search);
  if (params.get('room')) { $('#join-code').value = params.get('room').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); $('#join-code').focus(); }
  if (matchMedia('(pointer:coarse)').matches && !matchMedia('(pointer:fine)').matches) $('#mobile-note').classList.remove('hidden');
  // play-mode cards (Online / Vs Bots / Private)
  document.querySelectorAll('[data-pm]').forEach((b) => b.addEventListener('click', () => { sfx('click'); setPlayMode(b.dataset.pm); }));
  setPlayMode(params.get('room') ? 'private' : (S.pm || 'online'));
  document.querySelectorAll('[data-qm]').forEach((b) => {
    b.classList.toggle('active', b.dataset.qm === (S.qm || 'any'));
    b.addEventListener('click', () => { S.qm = b.dataset.qm; saveSettings(); sfx('click'); document.querySelectorAll('[data-qm]').forEach((x) => x.classList.toggle('active', x === b)); });
  });
  $('#btn-quick').addEventListener('click', () => quickMatch());
  $('#q-cancel').addEventListener('click', () => leave());
  $('#q-bots').addEventListener('click', () => { try { if (G.net) G.net.leave(); } catch {} location.href = location.pathname + '?play=bots'; });
  if (params.get('play') === 'bots') setTimeout(() => startSession('offline'), 50);
  refreshOnlineCount(); setInterval(() => { if (!G.net && !$('#menu').classList.contains('hidden')) refreshOnlineCount(); }, 20000);
  $('#btn-practice').addEventListener('click', () => startSession('offline'));
  $('#btn-create').addEventListener('click', () => startSession('online'));
  $('#btn-local').addEventListener('click', () => startSession('local'));
  $('#btn-join').addEventListener('click', () => joinSession($('#join-code').value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6), 'online'));
  $('#btn-join-local').addEventListener('click', () => joinSession($('#join-code').value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6), 'local'));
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
  $('#lobby-maps').innerHTML = MAP_LIST.map((x) => `<button class="lm" data-lmap="${x.id}">${x.name}</button>`).join('');
  document.querySelectorAll('[data-lmap]').forEach((b) => b.addEventListener('click', () => { if (G.isHost) { sfx('click'); G.net.setMeta({ map: b.dataset.lmap }); } }));
  loadLeaderboard();
  renderStats();
}
function bindSetting(id, key, fmt, apply) {
  document.querySelectorAll('.set-' + id).forEach((el) => {
    el.value = S[key];
    const out = el.parentElement.querySelector('output'); if (out) out.textContent = fmt(S[key]);
    el.addEventListener('input', () => {
      S[key] = el.type === 'range' ? +el.value : el.value; saveSettings();
      document.querySelectorAll('.set-' + id).forEach((o) => { o.value = S[key]; const oo = o.parentElement.querySelector('output'); if (oo) oo.textContent = fmt(S[key]); });
      if (apply) apply();
    });
  });
}
function applyCrosshair() { $('#crosshair').style.setProperty('--xc', S.xhair || '#ffffff'); }
function openTab(t) {
  sfx('click');
  document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === t));
  document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('hidden', p.id !== 'tab-' + t));
  if (t === 'locker') openLocker(); else closeLocker();
  if (t === 'stats') renderStats();
}
function renderMapCards() {
  const el = $('#map-cards');
  const list = [...MAP_LIST, { id: 'random', name: 'Random', desc: 'Surprise me.', color: '#a78bfa' }];
  el.innerHTML = list.map((m) => `<button class="map-card ${S.map === m.id ? 'active' : ''}" data-map="${m.id}" style="--mc:${m.color}"><span class="mc-thumb mc-${m.id}"></span><b>${m.name}</b><small>${m.desc}</small></button>`).join('');
  el.querySelectorAll('.map-card').forEach((b) => b.addEventListener('click', () => {
    S.map = b.dataset.map; saveSettings(); sfx('click'); renderMapCards();
    if (S.map !== 'random' && !G.inMatch) switchMap(S.map);
  }));
}
function pickMap() { return S.map === 'random' || !MAP_LIST.find((m) => m.id === S.map) ? MAP_LIST[(Math.random() * MAP_LIST.length) | 0].id : S.map; }

// ─── Locker (3D preview) ───
let L = null;
function openLocker() {
  renderLockerGrids();
  if (!L) {
    const c = $('#locker-canvas');
    const r = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true });
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.setPixelRatio(Math.min(2, devicePixelRatio));
    const sc = new THREE.Scene(); sc.environment = store.env.day;
    sc.add(new THREE.HemisphereLight(0xffffff, 0x554433, 1.2));
    const key = new THREE.DirectionalLight(0xffffff, 2.5); key.position.set(2, 4, -3); sc.add(key);
    const rim = new THREE.DirectionalLight(0x88bbff, 2); rim.position.set(-3, 2, 3); sc.add(rim);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.2, 48), new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.4, metalness: 0.3 })); floor.rotation.x = -Math.PI / 2; sc.add(floor);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50); cam.position.set(0, 1.25, -4.8); cam.lookAt(0, 1.0, 0);
    const sold = makeSoldier(outfitById(profile().outfit)); sc.add(sold.root);
    L = { r, sc, cam, sold, ang: 0.5, open: true };
    let drag = null;
    c.addEventListener('pointerdown', (e) => { drag = e.clientX; });
    window.addEventListener('pointerup', () => { drag = null; });
    window.addEventListener('pointermove', (e) => { if (drag != null && L) { L.ang += (e.clientX - drag) * 0.01; drag = e.clientX; } });
  }
  L.open = true;
  refreshLockerModel();
}
function closeLocker() { if (L) L.open = false; }
function refreshLockerModel() {
  if (!L) return;
  const p = profile();
  applyOutfit(L.sold, outfitById(p.outfit));
  setCharGun(L.sold, 'ar', p.skin);
}
function renderLocker(dt) {
  if (!L || !L.open) return;
  const c = L.r.domElement, w = c.clientWidth, h = c.clientHeight;
  if (!w || !h) return;
  if (c.width !== Math.floor(w * L.r.getPixelRatio())) { L.r.setSize(w, h, false); L.cam.aspect = w / h; L.cam.updateProjectionMatrix(); }
  L.ang += dt * 0.35; L.sold.root.rotation.y = L.ang;
  updateSoldier(L.sold, dt, 0, 0, 0, true);
  L.r.render(L.sc, L.cam);
}
function renderLockerGrids() {
  const p = profile();
  $('#locker-coins').textContent = p.coins.toLocaleString();
  const card = (kind, it, owned, eq) => `<button class="lk-item ${eq ? 'eq' : ''} ${owned ? 'own' : ''}" data-kind="${kind}" data-id="${it.id}">
    <span class="lk-sw" style="${kind === 'outfit' ? `background:#${new THREE.Color(it.body).getHexString()};box-shadow:inset 0 -10px 0 #${new THREE.Color(it.visor || 0x333333).getHexString()}` : `background-image:url(${swatch(it.id)})`}"></span>
    <b>${esc(it.name)}</b><small>${eq ? 'EQUIPPED' : owned ? 'Owned · equip' : '🪙 ' + it.price.toLocaleString()}</small></button>`;
  $('#outfit-grid').innerHTML = OUTFITS.map((o) => card('outfit', o, p.outfits.includes(o.id), p.outfit === o.id)).join('');
  $('#skin-grid').innerHTML = WEAPON_SKINS.map((o) => card('skin', o, p.skins.includes(o.id), p.skin === o.id)).join('');
  document.querySelectorAll('.lk-item').forEach((b) => b.addEventListener('click', async () => {
    const r = await buyOnServer(b.dataset.kind, b.dataset.id);
    if (!r.ok) { sfx('empty'); toast(r.msg); return; }
    sfx(r.bought ? 'buy' : 'click'); if (r.bought) toast('Unlocked and equipped!');
    renderLockerGrids(); refreshLockerModel(); refreshHeader();
  }));
}
const swCache = {};
function swatch(id) {
  if (swCache[id]) return swCache[id];
  const m = skinMaterial(id);
  if (!m) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 64, 64); gr.addColorStop(0, '#4a5058'); gr.addColorStop(1, '#22262b'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return (swCache[id] = c.toDataURL()); }
  return (swCache[id] = m.map.image.toDataURL());
}
function renderStats() {
  const p = profile(), s = p.stats;
  const acc = s.shots ? Math.round(s.hits / s.shots * 100) : 0;
  const rows = [['Matches', s.matches], ['Wins', s.wins], ['Kills', s.kills], ['Deaths', s.deaths], ['K/D', s.deaths ? (s.kills / s.deaths).toFixed(2) : s.kills], ['Headshots', s.hs], ['Accuracy', acc + '%'], ['Best streak', s.bestStreak], ['Coins', p.coins.toLocaleString()], ['Items owned', p.outfits.length + p.skins.length - 2]];
  $('#stats-body').innerHTML = rows.map(([k, v]) => `<div class="stat"><span>${k}</span><b>${v}</b></div>`).join('');
}
async function loadLeaderboard() {
  const el = $('#menu-lb');
  if (!window.NKScores) { el.innerHTML = '<p class="dim">Leaderboard offline.</p>'; return; }
  try {
    const rows = await NKScores.board('strike', 10);
    el.innerHTML = rows.length ? '<ol>' + rows.map((r) => `<li><span>${esc(r.name)}</span><small>${esc(r.text || '')}</small><b>${(Number(r.score) || 0).toLocaleString()}</b></li>`).join('') + '</ol>' : '<p class="dim">No scores yet — be the first!</p>';
  } catch { el.innerHTML = '<p class="dim">Leaderboard unavailable.</p>'; }
}
function show(id) { document.querySelector('.back').classList.toggle('hidden', id === '#hud' || id === '#queue'); for (const s of ['#menu', '#lobby', '#queue', '#hud']) $(s).classList.toggle('hidden', s !== id); if (id !== '#menu') closeLocker(); }
function err(msg) { $('#menu-err').textContent = msg; $('#menu-err').classList.toggle('hidden', !msg); }

// ═══ Sessions ═════════════════════════════════════════════════════════════
function myRecord() {
  const p = profile();
  return { name: (nameIn.value.trim() || 'Player' + G.myId.slice(0, 3)).replace(/[<>]/g, '').slice(0, 16), color: hashStr(G.myId) % COLORS.length, kills: 0, deaths: 0, level: 0, bot: false, owner: G.myId, joined: Date.now(), outfit: p.outfit, skin: p.skin, team: null };
}
async function startSession(kind) {
  err(''); setName(nameIn.value || ''); sfx('level');
  const net = createNet(kind, G.myId); G.net = net; wireNet(net);
  const mapId = pickMap();
  const meta = { code: makeRoomCode(), mode: S.mode, map: mapId, bots: kind === 'offline' ? S.bots : Math.min(S.bots, 4), diff: S.diff, state: kind === 'offline' ? 'playing' : 'lobby', round: kind === 'offline' ? 1 : 0, endAt: Date.now() + MATCH_SECONDS[S.mode] * 1000 };
  try { setBusy(true); const code = await net.create(meta, myRecord()); G.isHost = true; afterJoin(code, kind); }
  catch (e) { console.error(e); err(e.message || String(e)); G.net = null; } finally { setBusy(false); }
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
async function creditMatch(o, opts) {
  if (!window.NKWallet || !window.NKScores) return;
  const token = await NKScores.ticket('strike'); if (!token) return;
  const d = await NKWallet.call('strike', 'earn', Object.assign({ token }, o), opts);
  if (applyWallet(d)) refreshHeader();
}
// leaving mid-match still posts the kills you got
function quitSaveMatch() {
  if (submitted || !G.inMatch || !G.me) return null;
  const me = G.me, score = (me.kills || 0) * 100 + (me.hs || 0) * 30;
  if (score <= 0) return null;
  submitted = true;
  creditMatch({ kills: me.kills || 0, hs: me.hs || 0, win: false }, { keepalive: true });
  return submitScore(score, `${me.kills} kills · left match`, { keepalive: true });
}
function leave() {
  const p = quitSaveMatch();
  const go = () => { try { if (G.net) G.net.leave(); } catch {} location.href = location.pathname; };
  if (p) Promise.race([p, new Promise((r) => setTimeout(r, 1800))]).finally(go); else go();
}
window.addEventListener('pagehide', () => quitSaveMatch());
window.addEventListener('beforeunload', (ev) => {
  // safety net: ask before closing the tab mid-match (e.g. an accidental Ctrl+W)
  if (G.inMatch && G.me && !endShown) { ev.preventDefault(); ev.returnValue = ''; }
});
window.addEventListener('pagehide', () => { try { if (G.net) G.net.leave(); } catch {} });
// ═══ Matchmaking (public online rooms) ═════════════════════════════════════
// Public rooms live in fixed slots (QA1…QA6 for Arsenal, QF1… FFA, QT1… TDM) so players find each other with no code.
// The host keeps a heartbeat (meta.hb); a slot whose heartbeat is older than SLOT_FRESH is free to claim.
const QM = { slots: 6, cap: 10, fresh: 15000, letter: { arsenal: 'A', dm: 'F', tdm: 'T' } };
const mmKind = () => (new URLSearchParams(location.search).get('mm') === 'local' ? 'local' : 'online');
const slotCode = (mode, n) => 'Q' + QM.letter[mode] + n;
function setPlayMode(pm) {
  S.pm = pm; saveSettings();
  document.querySelectorAll('[data-pm]').forEach((b) => b.classList.toggle('active', b.dataset.pm === pm));
  $('#pm-online').classList.toggle('hidden', pm !== 'online');
  $('#pm-shared').classList.toggle('hidden', pm === 'online');
  $('#pm-bots').classList.toggle('hidden', pm !== 'bots');
  $('#pm-private').classList.toggle('hidden', pm !== 'private');
  err('');
}
async function scanSlots(net, modes) {
  const jobs = [];
  for (const m of modes) for (let n = 1; n <= QM.slots; n++) { const code = slotCode(m, n); jobs.push(net.peek(code).then((meta) => ({ code, mode: m, meta })).catch(() => ({ code, mode: m, meta: null }))); }
  const res = await Promise.all(jobs);
  const now = net.now ? Date.now() + (net._off || net.clockOffset || 0) : Date.now();
  return res.map((r) => ({ ...r, live: !!(r.meta && r.meta.public && r.meta.hb && now - r.meta.hb < QM.fresh) }));
}
async function refreshOnlineCount() {
  const el = $('#online-count'); if (!el) return;
  try {
    const net = createNet(mmKind(), 'peek-' + G.myId);
    const slots = await scanSlots(net, ['arsenal', 'dm', 'tdm']);
    const n = slots.filter((x) => x.live).reduce((a, x) => a + (x.meta.humans || 1), 0);
    el.textContent = n > 0 ? n + ' ONLINE' : 'LIVE';
  } catch { el.textContent = 'LIVE'; }
}
async function quickMatch() {
  err(''); setName(nameIn.value || ''); sfx('level');
  const pref = S.qm || 'any';
  const modes = pref === 'any' ? ['arsenal', 'dm', 'tdm'] : [pref];
  queueUI({ title: 'Finding a match…', sub: 'Looking for players online', searching: true });
  show('#queue'); qStart = Date.now();
  const net = createNet(mmKind(), G.myId);
  try {
    setBusy(true);
    const slots = await scanSlots(net, modes);
    // best room: someone waiting for an opponent first, then running matches with free spots
    const open = slots.filter((x) => x.live && (x.meta.humans || 1) < QM.cap)
      .sort((a, b) => ((b.meta.state === 'lobby' || b.meta.state === 'countdown') - (a.meta.state === 'lobby' || a.meta.state === 'countdown')) || ((b.meta.humans || 1) - (a.meta.humans || 1)));
    G.net = net; wireNet(net);
    for (const r of open) {
      try { await net.join(r.code, myRecord()); G.isHost = false; afterJoin(r.code, net.kind); return; }
      catch (e) { console.warn('join failed', r.code, e); }
    }
    // nobody around: open a public room and wait
    const mode = pref === 'any' ? (S.mode && QM.letter[S.mode] ? S.mode : 'arsenal') : pref;
    const order = [...Array(QM.slots).keys()].map((i) => i + 1);
    for (const n of order) {
      const meta = { mode, map: pickMap(), bots: 0, diff: 'normal', state: 'lobby', round: 0, public: true, humans: 1, endAt: Date.now() + MATCH_SECONDS[mode] * 1000 };
      const code = await net.claim(slotCode(mode, n), meta, myRecord(), QM.fresh);
      if (code) { G.isHost = true; afterJoin(code, net.kind); return; }
    }
    throw new Error('All public rooms are busy right now — try again in a moment, or create a private match.');
  } catch (e) {
    console.error(e); G.net = null; show('#menu'); setPlayMode('online');
    err((e && e.message) || String(e));
  } finally { setBusy(false); }
}
let qStart = 0, qTipT = 0;
function queueUI(o) {
  if (o.title != null) $('#q-title').textContent = o.title;
  if (o.sub != null) $('#q-sub').textContent = o.sub;
}
function renderQueue() {
  if (!G.net) return;
  const m = G.net.meta || {};
  const humans = Object.entries(G.net.players || {}).filter(([, r]) => r && !r.bot);
  $('#q-count').textContent = humans.length;
  $('#q-mode').textContent = MODE_NAMES[m.mode || 'arsenal'];
  $('#q-map').textContent = (MAP_LIST.find((x) => x.id === m.map) || {}).name || '';
  const lp = humans.map(([id, r]) => `<li>${esc(r.name)}${id === G.myId ? ' (you)' : ''}</li>`).join('');
  if ($('#q-players').innerHTML !== lp) $('#q-players').innerHTML = lp;
  const counting = m.state === 'countdown';
  $('#queue .radar').classList.toggle('found', counting || humans.length >= 2);
  $('#q-count-big').classList.toggle('hidden', !counting);
  if (m.state === 'ended' && lastRound === -1) queueUI({ title: 'Joining match…', sub: 'A round is finishing — you’ll drop into the next one in a few seconds.' });
  else if (counting) queueUI({ title: 'Player found!', sub: 'Match starting…' });
  else if (humans.length >= 2) queueUI({ title: 'Player found!', sub: 'Getting ready…' });
  else queueUI({ title: 'Waiting for players…', sub: 'You’re in an online room. The match starts as soon as someone joins.' });
}
function queueTick() {
  if ($('#queue').classList.contains('hidden')) return;
  const s = Math.floor((Date.now() - qStart) / 1000);
  $('#q-time').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  const m = G.net && G.net.meta;
  if (m && m.state === 'countdown') $('#q-count-big').textContent = Math.max(1, Math.ceil(((m.startAt || 0) - G.net.now()) / 1000));
  if (Date.now() - qTipT > 4500) { qTipT = Date.now(); $('#q-tip').textContent = '💡 ' + TIPS[(Math.random() * TIPS.length) | 0]; }
}
setInterval(queueTick, 250);
// host duties for public rooms: heartbeat, auto start when a 2nd player joins
setInterval(() => {
  const net = G.net; if (!net || !G.isHost || !net.meta || !net.meta.public) return;
  const m = net.meta, now = net.now();
  const humans = Object.values(net.players || {}).filter((r) => r && !r.bot).length;
  const upd = {};
  if (!m.hb || now - m.hb > 3000) upd.hb = now;
  if (m.humans !== humans) upd.humans = humans;
  if (m.state === 'lobby' && humans >= 2) Object.assign(upd, { state: 'countdown', startAt: now + 5000 });
  if (m.state === 'countdown' && humans < 2) Object.assign(upd, { state: 'lobby' });
  if (Object.keys(upd).length) net.setMeta(upd);
  if (m.state === 'countdown' && humans >= 2 && now >= (m.startAt || 0)) hostStartMatch();
}, 1000);

function hostStartMatch() {
  if (!G.isHost) return;
  const m = G.net.meta;
  const nextMap = m.round > 0 ? MAP_LIST[(MAP_LIST.findIndex((x) => x.id === m.map) + 1) % MAP_LIST.length].id : m.map;
  const extra = {};
  if (m.public) { const humans = Object.values(G.net.players || {}).filter((r) => r && !r.bot).length; extra.bots = Math.max(0, 4 - humans); }
  G.net.setMeta({ state: 'playing', map: nextMap, round: (m.round || 0) + 1, endAt: G.net.now() + MATCH_SECONDS[m.mode || 'arsenal'] * 1000, winner: null, ...extra });
}

// ═══ Net wiring ═══════════════════════════════════════════════════════════
function wireNet(net) {
  net.on('players', onPlayers); net.on('meta', onMeta); net.on('state', onState); net.on('event', onEvent);
  hooks.localShot = (e, ev) => shotVisuals(ev, true);
  hooks.grenade = () => { if (G.me && G.locked && G.inMatch) throwGrenade(G.me); };
}
function onPlayers(players) {
  for (const [id, rec] of Object.entries(players || {})) {
    if (!rec) continue;
    let e = ENT.get(id);
    if (e && !e.mine && e.model.outfitKey !== rec.outfit + '|' + rec.team) { applyOutfit(e.model, outfitFor(rec)); e.model.outfitKey = rec.outfit + '|' + rec.team; }
    if (!e) { e = makeEnt(id, rec); if (id === G.myId) G.me = e; }
    if (!e.mine) { e.kills = rec.kills || 0; e.deaths = rec.deaths || 0; e.level = rec.level || 0; e.name = rec.name || e.name; e.bot = !!rec.bot; e.team = rec.team || null; e.skin = rec.skin || 'factory'; }
  }
  for (const id of [...ENT.keys()]) if (!(players || {})[id] && id !== G.myId) removeEnt(id);
  const m = G.net.meta || {};
  if (m.host && !(players || {})[m.host]) {
    const humans = Object.entries(players).filter(([, r]) => r && !r.bot).sort((a, b) => (a[1].joined || 0) - (b[1].joined || 0));
    if (humans.length && humans[0][0] === G.myId) { G.isHost = true; G.net.setMeta({ host: G.myId, hb: G.net.now() }); toast('You are now the host.'); if (G.inMatch && G.net.meta.state === 'playing') setTimeout(syncBots, 300); }
  }
  renderLobby(); renderQueue();
}
function onMeta(m) {
  if (!m) return;
  G.isHost = m.host === G.myId;
  if (!G.me) return;
  renderLobby();
  if (m.map && m.map !== curMapId) switchMap(m.map);
  if (m.public && (m.state === 'lobby' || m.state === 'countdown')) { G.inMatch = false; if ($('#queue').classList.contains('hidden')) qStart = Date.now(); show('#queue'); renderQueue(); return; }
  if (m.public && m.state === 'ended' && lastRound === -1) { show('#queue'); renderQueue(); return; }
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
    if (shooter) shooter.lastShot = performance.now();
    if (ev.to) applyHit(ev);
  } else if (ev.type === 'k') onKill(ev);
  else if (ev.type === 'g') { const o = ENT.get(ev.from); if (!o || !o.mine) spawnNade(ev.from, new THREE.Vector3(...ev.p), new THREE.Vector3(...ev.v)); }
  else if (ev.type === 'win') { if (G.isHost && G.net.meta.state === 'playing' && winIsReal(ev.id)) G.net.setMeta({ state: 'ended', winner: ev.id, endedAt: G.net.now() }); }
}
function shotVisuals(ev, local) {
  const o = new THREE.Vector3(...ev.o), e = new THREE.Vector3(...ev.e);
  const Wp = WEAPONS[ev.w] || WEAPONS.ar;
  if (!Wp.melee) { tracer(o, e); if (!local || ev.from !== G.myId) worldFlash(o); }
  if (!local && ev.to == null && !Wp.melee) sparks(e, 2, 0xffd27a, 2);
  if (ev.from === G.myId) sfx(SHOT_SND[Wp.model] || 'rifle', null, 0.9);
  else sfx(SHOT_SND[Wp.model] || 'rifle', o, 1);
  if (ev.to && ENT.get(ev.to)) sparks(e, 6, 0xff5a4a, 2.5);
}
function damage(v, dmg, fromId, w, hs) {
  if (!v || !v.mine || !v.alive || v.spawnProt > 0) return;
  v.hp -= dmg;
  const shooter = ENT.get(fromId);
  if (v === G.me) { dmgFlash = Math.min(1, dmgFlash + dmg / 60); sfx('hurt'); if (shooter && shooter !== v) showDamageDir(shooter); }
  else if (v.ai && shooter && shooter !== v) { v.ai.target = shooter; v.ai.seeT = Math.max(v.ai.seeT, 0.2); }
  if (v.hp <= 0) {
    v.hp = 0; v.alive = false; v.deaths++; v.respawnT = 3.2; v.deadT = 0; v.streak = 0;
    G.net.setPlayer(v.id, { deaths: v.deaths });
    G.net.sendEvent({ type: 'k', killer: fromId, victim: v.id, w, hs: hs || 0 });
    if (v === G.me) {
      deathCam = { killer: fromId, t: 0 }; $('#respawn').classList.remove('hidden');
      const k = ENT.get(fromId);
      $('#killer-name').textContent = k && k !== v ? `${k.name} · ${(WEAPONS[w] || {}).name || w} · ${Math.max(0, Math.ceil(k.hp))} HP left` : 'Self-inflicted';
    }
  }
}
// Every hit is checked by the victim's own game before it counts: a real weapon, no more damage than that
// weapon can do, within its range, and no faster than it can fire. Stops "one-shot everyone" cheats.
const HIT_LOG = new Map();
function applyHit(ev) {
  const W = WEAPONS[ev.w], v = ENT.get(ev.to), sh = ENT.get(ev.from);
  if (!W || W.hidden || !v || !v.mine || !sh || sh === v || !sh.alive || isTeammate(sh, v)) return;
  let dmg = Number(ev.dmg);
  if (!(dmg > 0)) return;
  dmg = Math.min(dmg, Math.ceil(W.dmg * Math.max(W.hs || 1, 1.5) * (W.pellets || 1)));
  if (sh.pos && v.pos && sh.pos.distanceTo(v.pos) > (W.melee ? 4.5 : (W.range || 120) * 1.4 + 6)) return;
  if (matchMode() === 'arsenal' && ev.w !== 'knife') { const L = sh.level || 0; if (![L - 1, L, L + 1].some((i) => ARSENAL[Math.max(0, Math.min(i, ARSENAL.length - 1))] === ev.w)) return; }
  const now = performance.now(), key = ev.from + '|' + ev.w;
  const log = (HIT_LOG.get(key) || []).filter((t) => now - t < 1000);
  const perSec = Math.max(2, Math.ceil(((W.rpm || 600) / 60) * 1.5));
  if (log.length >= perSec) { HIT_LOG.set(key, log); return; }
  log.push(now); HIT_LOG.set(key, log);
  if (HIT_LOG.size > 400) HIT_LOG.clear();
  damage(v, dmg, ev.from, ev.w, ev.hs ? 1 : 0);
}
/** A "match won" message only counts if the winner really met the win condition. */
function winIsReal(id) {
  const mode = matchMode();
  if (String(id || '').startsWith('team:')) return mode === 'tdm' && teamScore(String(id).slice(5)) >= TEAM_LIMIT;
  const w = ENT.get(id);
  if (!w) return false;
  if (mode === 'arsenal') return (w.level || 0) >= ARSENAL.length - 1;
  if (mode === 'dm') return (w.kills || 0) >= FRAG_LIMIT;
  return false;
}
function onKill(ev) {
  killFeed(ev.killer, ev.victim, ev.w, ev.hs);
  const v = ENT.get(ev.victim), k = ENT.get(ev.killer);
  if (v && !v.mine) { v.alive = false; v.deadT = 0; }
  if (v && v.mine && matchMode() === 'arsenal' && WEAPONS[ev.w] && WEAPONS[ev.w].melee && ev.w !== 'grenade' && ev.killer !== ev.victim && v.level > 0) {
    v.level--; G.net.setPlayer(v.id, { level: v.level });
    if (v === G.me) { toast('🔪 Knifed! You dropped a weapon level.', 'bad'); buildViewmodel(); }
  }
  if (!k || !k.mine || ev.killer === ev.victim || isTeammate(k, v)) return;
  k.kills++; k.streak = (k.streak || 0) + 1; if (ev.hs) k.hs = (k.hs || 0) + 1;
  const upd = { kills: k.kills };
  let won = false;
  if (matchMode() === 'arsenal') {
    k.level++; k.ammo = {}; k.reloadT = 0;
    if (k.level >= ARSENAL.length) { won = true; k.level = ARSENAL.length - 1; }
    upd.level = k.level;
  } else if (matchMode() === 'dm' && k.kills >= FRAG_LIMIT) won = true;
  G.net.setPlayer(k.id, upd);
  if (matchMode() === 'tdm' && teamScore(k.team) >= TEAM_LIMIT) G.net.sendEvent({ type: 'win', id: 'team:' + k.team });
  if (k === G.me) {
    sfx('kill');
    toast(`${ev.hs ? '🎯 HEADSHOT · ' : ''}Eliminated <b>${esc(v ? v.name : 'enemy')}</b>`, ev.hs ? 'hs' : '');
    const now = performance.now();
    multi.n = now - multi.t < 4000 ? multi.n + 1 : 1; multi.t = now;
    const mk = { 2: 'DOUBLE KILL', 3: 'TRIPLE KILL', 4: 'MULTI KILL', 5: 'RAMPAGE' }[Math.min(5, multi.n)];
    const sk = { 5: 'KILLING SPREE', 10: 'UNSTOPPABLE', 15: 'GODLIKE', 20: 'LEGENDARY' }[k.streak];
    if (mk || sk) announce(sk || mk, sk ? 'gold' : '');
    RUN.bestStreak = Math.max(RUN.bestStreak || 0, k.streak);
    if (matchMode() === 'arsenal' && !won) {
      sfx('level'); buildViewmodel();
      $('#wlevel-pop').textContent = (k.level === ARSENAL.length - 1 ? '⚔ FINAL WEAPON: ' : '▲ ') + WEAPONS[ARSENAL[k.level]].name;
      $('#wlevel-pop').classList.remove('pop'); void $('#wlevel-pop').offsetWidth; $('#wlevel-pop').classList.add('pop');
    }
  }
  if (won) G.net.sendEvent({ type: 'win', id: k.id });
}
function teamScore(t) { return [...ENT.values()].filter((e) => e.team === t).reduce((a, e) => a + e.kills, 0); }
function announce(text, cls) { const el = $('#streak'); el.textContent = text; el.className = cls || ''; void el.offsetWidth; el.classList.add('show'); sfx('streak'); }
function showDamageDir(src) {
  const me = G.me;
  const ang = Math.atan2(src.pos.x - me.pos.x, src.pos.z - me.pos.z);
  const el = document.createElement('div'); el.className = 'dmgdir'; el.style.transform = `rotate(${-(ang - (me.yaw + Math.PI))}rad)`;
  $('#dmgdirs').appendChild(el); setTimeout(() => el.remove(), 900);
}

// ═══ Grenades ═════════════════════════════════════════════════════════════
const nades = [];
const nadeGeo = new THREE.SphereGeometry(0.09, 12, 8), nadeMat = new THREE.MeshStandardMaterial({ color: 0x3f4f2f, roughness: 0.6, metalness: 0.4 });
function throwGrenade(e) {
  if (!e.alive || (e.nades || 0) <= 0 || (e.nadeCD || 0) > 0) return;
  e.nades--; e.nadeCD = 1.2;
  const d = aimDir(e, 0);
  const p = eyePos(e).addScaledVector(d, 0.6);
  const v = d.clone().multiplyScalar(17).add(new THREE.Vector3(e.vel.x * 0.5, 3.2, e.vel.z * 0.5));
  spawnNade(e.id, p, v);
  G.net.sendEvent({ type: 'g', from: e.id, p: [p.x, p.y, p.z].map(r2), v: [v.x, v.y, v.z].map(r2) });
  if (e === G.me) { sfx('pin'); setTimeout(() => sfx('throw'), 80); vm.swing = 0.25; }
}
function spawnNade(owner, p, v) {
  const m = new THREE.Mesh(nadeGeo, nadeMat); m.castShadow = true; m.position.copy(p); scene.add(m);
  nades.push({ owner, pos: p.clone(), vel: v.clone(), t: 2.3, mesh: m });
}
function updateNades(dt) {
  for (let i = nades.length - 1; i >= 0; i--) {
    const n = nades[i];
    n.vel.y -= 20 * dt;
    const step = n.vel.clone().multiplyScalar(dt), len = step.length();
    if (len > 1e-5) {
      const d = step.clone().divideScalar(len);
      const hit = rayBoxes(W.map.boxes, n.pos.x, n.pos.y, n.pos.z, d.x || 1e-9, d.y || 1e-9, d.z || 1e-9, len + 0.09);
      if (hit) {
        n.pos.addScaledVector(d, Math.max(0, hit.t - 0.1));
        const comp = ['x', 'y', 'z'][hit.normal.findIndex((x) => x !== 0)];
        n.vel[comp] *= -0.42; n.vel.multiplyScalar(0.72);
        if (Math.abs(n.vel[comp]) > 1.5) sfx('bounce', n.pos, 0.6);
      } else n.pos.add(step);
    }
    n.mesh.position.copy(n.pos); n.mesh.rotation.x += dt * 8;
    n.t -= dt;
    if (n.t <= 0) { explode(n); scene.remove(n.mesh); nades.splice(i, 1); }
  }
}
function explode(n) {
  const p = n.pos;
  sfx('boom', p, 1.4);
  sparks(p, 40, 0xffb347, 9); sparks(p, 20, 0x555555, 4);
  for (let i = 0; i < 3; i++) worldFlash(p.clone().add(new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.5, Math.random() - 0.5)));
  const light = new THREE.PointLight(0xffa040, 60, 18, 1.6); light.position.copy(p); light.position.y += 0.5; scene.add(light);
  setTimeout(() => scene.remove(light), 120);
  const dc = camera.position.distanceTo(p);
  if (dc < 18) { G.camKick += (18 - dc) * 0.006; dmgFlash = Math.max(dmgFlash, (18 - dc) / 40); }
  const R = 7;
  for (const e of ENT.values()) {
    if (!e.mine || !e.alive) continue;
    const c = new THREE.Vector3(e.pos.x, e.pos.y + 1, e.pos.z), d = c.distanceTo(p);
    if (d > R) continue;
    const dir = c.clone().sub(p).normalize();
    if (rayBoxes(W.map.boxes, p.x, p.y + 0.1, p.z, dir.x || 1e-9, dir.y || 1e-9, dir.z || 1e-9, d - 0.3)) continue;
    const owner = ENT.get(n.owner);
    if (owner && owner !== e && isTeammate(owner, e)) continue;
    damage(e, Math.round(130 * (1 - d / R) + 10), n.owner, 'grenade', 0);
  }
}

// ═══ Round flow ═══════════════════════════════════════════════════════════
function assignTeam(e) {
  if (matchMode() !== 'tdm') { e.team = null; return; }
  const red = [...ENT.values()].filter((o) => o !== e && o.team === 'red').length, blue = [...ENT.values()].filter((o) => o !== e && o.team === 'blue').length;
  e.team = red <= blue ? 'red' : 'blue';
}
function beginRound() {
  G.inMatch = true; submitted = false; endShown = false; roundStart = performance.now(); if (window.NKScores) NKScores.startRun('strike');
  Object.assign(RUN, { shots: 0, hits: 0, hsHits: 0, bestStreak: 0 });
  show('#hud'); $('#end').classList.add('hidden');
  const mineList = [...ENT.values()].filter((e) => e.mine).sort((a, b) => (a.bot ? 1 : 0) - (b.bot ? 1 : 0));
  // Teams: at round start every client computes the same split from the shared player list; late joiners balance by count.
  const m0 = G.net.meta, fresh = G.net.now() - ((m0.endAt || 0) - MATCH_SECONDS[matchMode()] * 1000) < 4000;
  const order = Object.entries(G.net.players || {}).filter(([, r]) => r).sort((a, b) => ((a[1].bot ? 1 : 0) - (b[1].bot ? 1 : 0)) || ((a[1].joined || 0) - (b[1].joined || 0)) || (a[0] < b[0] ? -1 : 1)).map(([id]) => id);
  for (const e of mineList) e.team = null;
  for (const e of mineList) {
    if (matchMode() === 'tdm' && fresh && order.includes(e.id)) e.team = order.indexOf(e.id) % 2 ? 'blue' : 'red';
    else assignTeam(e);
    Object.assign(e, { kills: 0, deaths: 0, level: 0, hs: 0, streak: 0, ammo: {}, reloadT: 0 });
    G.net.setPlayer(e.id, { kills: 0, deaths: 0, level: 0, team: e.team });
    applyOutfit(e.model, outfitFor({ outfit: e.outfit, team: e.team }));
    spawn(e);
  }
  buildViewmodel();
  if (G.isHost) syncBots();
  if (!G.locked) setTimeout(() => { if (G.locked) return; if (matchMedia('(pointer:coarse)').matches && !matchMedia('(pointer:fine)').matches) requestLock(); else $('#pause').classList.remove('hidden'); }, 50);
  const m = G.net.meta;
  $('#round-banner').innerHTML = `<small>${(MAP_LIST.find((x) => x.id === m.map) || {}).name || ''}</small>${MODE_NAMES[matchMode()]}`;
  $('#round-banner').classList.remove('show'); void $('#round-banner').offsetWidth; $('#round-banner').classList.add('show');
  toast(matchMode() === 'arsenal' ? `Get a kill with all ${ARSENAL.length} weapons — the Golden Knife kill wins!` : matchMode() === 'tdm' ? `You're on <b style="color:${G.me.team === 'red' ? '#f87171' : '#60a5fa'}">${(G.me.team || '').toUpperCase()}</b> team — first to ${TEAM_LIMIT} kills.` : `First to ${FRAG_LIMIT} kills. Keys 1–6 switch weapons.`);
}
function syncBots() {
  const want = G.net.meta.bots || 0;
  const mine = [...ENT.values()].filter((e) => e.bot && e.owner === G.myId);
  for (let i = mine.length; i < want; i++) {
    const id = 'bot-' + makeId(5);
    const used = new Set([...ENT.values()].map((e) => e.name));
    const nm = 'BOT ' + (BOT_NAMES.find((n) => !used.has('BOT ' + n)) || 'Unit' + i);
    const out = OUTFITS[(hashStr(id) + i) % OUTFITS.length].id;
    const rec = { name: nm, color: (hashStr(id) + i * 5) % COLORS.length, kills: 0, deaths: 0, level: 0, bot: true, owner: G.myId, joined: Date.now(), outfit: out, skin: WEAPON_SKINS[hashStr(id) % WEAPON_SKINS.length].id, team: null };
    const e = makeEnt(id, rec); e.mine = true;
    assignTeam(e); rec.team = e.team; applyOutfit(e.model, outfitFor(rec));
    e.ai = { path: [], target: null, seeT: 0, strafe: 1, strafeT: 0, repath: 0, stuckT: 0, lastPos: new THREE.Vector3(), think: 0, aimOff: new THREE.Vector2(), nadeT: 4 + Math.random() * 6 };
    G.net.setPlayer(id, rec);
    spawn(e);
  }
  for (let i = want; i < mine.length; i++) { G.net.removePlayer(mine[i].id); removeEnt(mine[i].id); }
}
function spawn(e) {
  const enemies = [...ENT.values()].filter((o) => o !== e && o.alive && !isTeammate(o, e));
  const pool = matchMode() === 'tdm' && e.team ? W.map.teamSpawns[e.team] : W.map.spawns;
  let best = null, bestScore = -1;
  for (const sp of pool) {
    const d = enemies.length ? Math.min(...enemies.map((o) => o.pos.distanceTo(sp))) : 50;
    const score = Math.min(d, 40) + Math.random() * 12;
    if (score > bestScore) { bestScore = score; best = sp; }
  }
  e.pos.copy(best); e.pos.x += (Math.random() - 0.5) * 1.5; e.pos.z += (Math.random() - 0.5) * 1.5; e.vel.set(0, 0, 0);
  e.yaw = Math.atan2(best.x, best.z); e.pitch = 0;
  if (e.bot && matchMode() !== 'arsenal') e.weapon = DM_LOADOUT[(Math.random() * (DM_LOADOUT.length - 1)) | 0];
  Object.assign(e, { hp: 100, alive: true, spawnProt: 1.6, ammo: {}, reloadT: 0, fireCD: 0.3, burstLeft: 0, recoil: 0, nades: 1, nadeCD: 0 });
  if (e === G.me) { $('#respawn').classList.add('hidden'); deathCam = null; buildViewmodel(); }
}
function showEnd(m) {
  G.inMatch = true;
  if (document.exitPointerLock) document.exitPointerLock();
  $('#pause').classList.add('hidden');
  let title, iWon = false;
  if (String(m.winner || '').startsWith('team:')) { const t = m.winner.slice(5); iWon = G.me.team === t; title = `${t.toUpperCase()} TEAM WINS`; $('#end').dataset.team = t; }
  else {
    const w = ENT.get(m.winner) || [...ENT.values()].sort((a, b) => b.kills - a.kills)[0];
    iWon = !!w && w.id === G.myId; title = iWon ? '🏆 VICTORY!' : w ? `${w.name} wins!` : 'Match over'; $('#end').dataset.team = '';
  }
  $('#end-title').textContent = title;
  $('#end').classList.toggle('won', iWon);
  renderScoreboard($('#end-board'));
  $('#end').classList.remove('hidden');
  sfx(iWon ? 'win' : 'kill');
  if (!submitted && G.me) {
    submitted = true;
    const me = G.me, score = me.kills * 100 + (me.hs || 0) * 30 + (iWon ? 1000 : 0);
    const coins = 25 + me.kills * 10 + (me.hs || 0) * 5 + (iWon ? 150 : 0);
    const xp = 15 + me.kills * 6 + (iWon ? 80 : 0);
    const p = profile();
    p.coins += coins; // shown now; the server credits the real amount below
    creditMatch({ kills: me.kills, hs: me.hs || 0, win: iWon });
    Object.assign(p.stats, { kills: p.stats.kills + me.kills, deaths: p.stats.deaths + me.deaths, wins: p.stats.wins + (iWon ? 1 : 0), matches: p.stats.matches + 1, hs: p.stats.hs + (me.hs || 0), shots: p.stats.shots + RUN.shots, hits: p.stats.hits + RUN.hits, bestStreak: Math.max(p.stats.bestStreak, RUN.bestStreak || 0) });
    saveProfile(p); addXp(xp); refreshHeader();
    if (window.NKProfile) NKProfile.earn('strike', { xp, kills: me.kills, win: iWon }).then(() => refreshHeader());
    const acc = RUN.shots ? Math.round(RUN.hits / RUN.shots * 100) : 0;
    $('#end-rewards').innerHTML = `<div><span>Kills</span><b>${me.kills}</b></div><div><span>Deaths</span><b>${me.deaths}</b></div><div><span>Headshots</span><b>${me.hs || 0}</b></div><div><span>Accuracy</span><b>${acc}%</b></div><div class="gold"><span>Coins</span><b>+${coins} 🪙</b></div><div class="xp"><span>XP</span><b>+${xp}</b></div>`;
    submitScore(score, `${me.kills}K ${me.deaths}D · ${MODE_NAMES[matchMode()]}${iWon ? ' · WIN' : ''}`);
    try { const k = 'nk_best_nikolympia-strike'; if (score > (+localStorage.getItem(k) || 0)) localStorage.setItem(k, String(score)); } catch {}
  }
  let n = 12;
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
  } catch {}
}
async function submitScore(score, text, opts) {
  if (!window.NKScores || score <= 0) return;
  const r = await NKScores.submit('strike', { score: Math.floor(score), seconds: Math.round((performance.now() - roundStart) / 1000), text: String(text || ''), name: getName() || 'Player' }, opts);
  if (!r.ok && r.error !== 'already counted') console.warn('strike score not posted', r.error);
}
function renderLobby() {
  if (!G.net) return;
  const m = G.net.meta || {};
  const list = Object.entries(G.net.players || {}).filter(([, r]) => r);
  const lp = list.map(([id, r]) => `<li><i class="dot" style="background:#${COLORS[(r.color || 0) % COLORS.length].toString(16).padStart(6, '0')}"></i>${esc(r.name)}${r.bot ? ' <small>BOT</small>' : ''}${id === m.host ? ' <small class="host">HOST</small>' : ''}${id === G.myId ? ' <small>(you)</small>' : ''}</li>`).join('');
  if ($('#lobby-players').innerHTML !== lp) $('#lobby-players').innerHTML = lp;
  $('#lobby-count').textContent = list.filter(([, r]) => !r.bot).length;
  $('#btn-start').classList.toggle('hidden', !G.isHost);
  $('#lobby-wait').classList.toggle('hidden', G.isHost);
  $('#lobby-host-opts').classList.toggle('hidden', !G.isHost);
  document.querySelectorAll('[data-lmode]').forEach((b) => b.classList.toggle('active', b.dataset.lmode === (m.mode || 'arsenal')));
  document.querySelectorAll('[data-lmap]').forEach((b) => b.classList.toggle('active', b.dataset.lmap === m.map));
  $('#lobby-bots').value = m.bots || 0; $('#lobby-bots-out').textContent = m.bots || 0;
  $('#lobby-info').textContent = `${MODE_NAMES[m.mode || 'arsenal']} · ${(MAP_LIST.find((x) => x.id === m.map) || {}).name || ''}`;
}

// ═══ Bots ═════════════════════════════════════════════════════════════════
function nearestNode(p) {
  let bi = 0, bd = 1e9;
  for (let i = 0; i < W.nav.length; i++) { const n = W.nav[i], d = (n.x - p.x) ** 2 + (n.z - p.z) ** 2; if (d < bd) { bd = d; bi = i; } }
  return bi;
}
function astar(a, b) {
  const NAV = W.nav;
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
  return trace(a, o, d, dist + 0.5).ent === b ? dist : 0;
}
function botUpdate(e, dt) {
  const ai = e.ai, D = DIFF[G.net.meta.diff || 'normal'] || DIFF.normal;
  const Wp = WEAPONS[currentWeapon(e)];
  ai.think -= dt;
  if (ai.think <= 0) {
    ai.think = 0.2 + Math.random() * 0.1;
    let best = null, bd = 1e9;
    for (const o of ENT.values()) {
      if (o === e || !o.alive || isTeammate(e, o)) continue;
      const d = o.pos.distanceTo(e.pos);
      if (d > 75 || d > bd) continue;
      if (canSee(e, o)) { best = o; bd = d; }
    }
    if (best !== ai.target) { ai.target = best; ai.seeT = 0; ai.aimOff.set((Math.random() - 0.5) * D.err * 6, (Math.random() - 0.5) * D.err * 4); ai.wantHead = Math.random() < D.hs; }
  }
  const t = ai.target && ai.target.alive ? ai.target : null;
  let wish = { x: 0, z: 0 }, jump = false;
  const sp = Wp.speed;
  ai.nadeT -= dt;
  if (t) {
    ai.seeT += dt;
    const o = eyePos(e), aimY = t.pos.y + (ai.wantHead ? 1.62 : 1.1) - t.crouch * 0.45;
    const dx = t.pos.x - o.x, dz = t.pos.z - o.z, dist = Math.hypot(dx, dz);
    const wantYaw = Math.atan2(-dx, -dz), wantPitch = Math.atan2(aimY - o.y, dist);
    ai.aimOff.multiplyScalar(Math.pow(0.25, dt));
    const yErr = Math.atan2(Math.sin(wantYaw + ai.aimOff.x - e.yaw), Math.cos(wantYaw + ai.aimOff.x - e.yaw));
    e.yaw += Math.max(-D.turn * dt, Math.min(D.turn * dt, yErr));
    e.pitch += (wantPitch + ai.aimOff.y - e.pitch) * Math.min(1, D.turn * 0.8 * dt);
    if (ai.nadeT <= 0 && dist > 9 && dist < 26 && Math.abs(yErr) < 0.2) { ai.nadeT = 9 + Math.random() * 10; const pp = e.pitch; e.pitch = Math.min(0.6, wantPitch + dist * 0.012); throwGrenade(e); e.pitch = pp; }
    if (ai.seeT > D.react && Math.abs(yErr) < 0.08 + (Wp.melee ? 0.3 : 0)) {
      if (Wp.melee) { if (dist < 2.2) fire(e); }
      else if (Wp.burst) { if (e.burstLeft <= 0 && e.fireCD <= 0 && e.burstT <= 0) e.burstLeft = Wp.burst; }
      else if (Wp.auto || Math.random() < dt * 4) fire(e);
    }
    ai.strafeT -= dt; if (ai.strafeT <= 0) { ai.strafeT = 0.5 + Math.random() * 1.1; ai.strafe = Math.random() < 0.5 ? -1 : 1; ai.crouch = !Wp.melee && Math.random() < 0.15; }
    const fx = dx / (dist || 1), fz = dz / (dist || 1);
    const want = Wp.melee ? 1 : dist > (Wp.scope ? 35 : Wp.pellets ? 6 : 18) ? 0.7 : dist < 4 ? -0.5 : 0;
    wish = { x: (fx * want + -fz * ai.strafe * 0.8) * sp, z: (fz * want + fx * ai.strafe * 0.8) * sp };
    if (want > 0.5 && dist > 10) wish = followPath(e, ai, t.pos, sp, dt) || wish;
  } else {
    if (!ai.path.length || ai.repath <= 0) {
      ai.repath = 6 + Math.random() * 4;
      const others = [...ENT.values()].filter((o) => o !== e && o.alive && !isTeammate(e, o));
      const goal = Math.random() < 0.65 && others.length ? others[(Math.random() * others.length) | 0].pos : null;
      ai.path = astar(nearestNode(e.pos), goal ? nearestNode(goal) : (Math.random() * W.nav.length) | 0);
    }
    ai.repath -= dt;
    wish = followPath(e, ai, null, sp * 1.15, dt) || wish;
    if (Math.hypot(wish.x, wish.z) > 0.1) { const wy = Math.atan2(-wish.x, -wish.z); const d = Math.atan2(Math.sin(wy - e.yaw), Math.cos(wy - e.yaw)); e.yaw += Math.max(-4 * dt, Math.min(4 * dt, d)); e.pitch *= 0.95; }
  }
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
  if (goalPos) { ai.repath -= dt; if (!ai.path.length || ai.repath <= 0) { ai.repath = 1.5; ai.path = astar(nearestNode(e.pos), nearestNode(goalPos)); } }
  while (ai.path.length && Math.hypot(ai.path[0].x - e.pos.x, ai.path[0].z - e.pos.z) < 1.3) ai.path.shift();
  if (!ai.path.length) return null;
  const n = ai.path[0], dx = n.x - e.pos.x, dz = n.z - e.pos.z, d = Math.hypot(dx, dz) || 1;
  return { x: dx / d * sp, z: dz / d * sp };
}

// ═══ Simulation ═══════════════════════════════════════════════════════════
function updateMine(e, dt) {
  if (e.spawnProt > 0) e.spawnProt -= dt;
  if (e.nadeCD > 0) e.nadeCD -= dt;
  if (!e.alive) {
    e.respawnT -= dt; e.deadT += dt;
    if (e === G.me) $('#respawn-t').textContent = Math.max(0, e.respawnT).toFixed(1);
    if (e.respawnT <= 0 && G.net.meta.state === 'playing') spawn(e);
    return;
  }
  const key = currentWeapon(e), Wp = WEAPONS[key];
  if (e.fireCD > 0) e.fireCD -= dt;
  if (e.burstT > 0) e.burstT -= dt;
  e.recoil = Math.max(0, (e.recoil || 0) - dt * 0.12);
  if (e.reloadT > 0) { e.reloadT -= dt; if (e.reloadT <= 0) { e.ammo[e.reloading || key] = WEAPONS[e.reloading || key].mag; e.reloadT = 0; } }
  if (e.burstLeft > 0 && e.fireCD <= 0) {
    if (fire(e, G.scoped)) { e.burstLeft--; if (e.burstLeft <= 0) { e.burstT = Wp.burstDelay || 0.3; e.fireCD = Math.max(e.fireCD, Wp.burstDelay || 0.3); } }
    else e.burstLeft = 0;
  }
  if (e === G.me) updateMe(dt, Wp); else if (e.ai) botUpdate(e, dt);
}
let stepT = 0;
function updateMe(dt, Wp) {
  const me = G.me, active = G.locked;
  let fx = 0, fz = 0;
  if (active) { if (keys.KeyW) fz -= 1; if (keys.KeyS) fz += 1; if (keys.KeyA) fx -= 1; if (keys.KeyD) fx += 1; }
  const len = Math.hypot(fx, fz) || 1;
  const crouch = active && (keys.KeyC);
  const sprint = active && keys.ShiftLeft && fz < 0 && !crouch && !G.rightDown;
  me.crouch += ((crouch ? 1 : 0) - me.crouch) * Math.min(1, dt * 12);
  me.sprinting = sprint;
  const speed = Wp.speed * (me.crouch > 0.5 ? 0.5 : sprint ? 1.32 : 1) * (G.scoped ? 0.6 : G.rightDown ? 0.75 : 1);
  const sy = Math.sin(me.yaw), cy = Math.cos(me.yaw);
  physics(me, { x: (fx * cy + fz * sy) / len * speed, z: (-fx * sy + fz * cy) / len * speed }, active && keys.Space, dt);
  const v = Math.hypot(me.vel.x, me.vel.z);
  if (me.onGround && v > 3.2 && me.crouch < 0.5) { stepT -= dt * v / 5; if (stepT <= 0) { stepT = sprint ? 0.3 : 0.38; sfx('step', null, 0.8); } }
  if (active && G.mouseDown && Wp.auto && !sprint) fire(me, G.scoped);
  G.scoped = active && !!Wp.scope && G.rightDown && me.reloadT <= 0;
  if (G.meleeCD > 0) G.meleeCD -= dt;
}
const _a = new THREE.Vector3();
function updateRemote(e, dt) {
  const rt = performance.now() - 110, s = e.snaps;
  if (!s.length) return;
  let a = s[0], b = s[s.length - 1];
  for (let i = s.length - 1; i >= 0; i--) if (s[i].t <= rt) { a = s[i]; b = s[i + 1] || s[i]; break; }
  const k = b.t > a.t ? Math.min(1, Math.max(0, (rt - a.t) / (b.t - a.t))) : 1;
  const Lp = (p, q) => p + (q - p) * k;
  const prev = _a.copy(e.pos);
  e.pos.set(Lp(a.x, b.x), Lp(a.y, b.y), Lp(a.z, b.z));
  const dy = Math.atan2(Math.sin(b.yw - a.yw), Math.cos(b.yw - a.yw));
  e.yaw = a.yw + dy * k; e.pitch = Lp(a.pt, b.pt); e.crouch = Lp(a.c || 0, b.c || 0);
  e.vel.set((e.pos.x - prev.x) / Math.max(dt, 1e-3), 0, (e.pos.z - prev.z) / Math.max(dt, 1e-3));
  e.hp = b.hp; e.weapon = b.w || e.weapon; e.remoteWeapon = b.w;
  if (b.a && !e.alive) e.alive = true;
  if (!b.a && e.alive) { e.alive = false; e.deadT = 0; }
  if (!e.alive) e.deadT += dt;
}
function sendStates(now) {
  if (now - lastStateSend < 66) return;
  lastStateSend = now;
  for (const e of ENT.values()) if (e.mine) G.net.sendState(e.id, { x: r2(e.pos.x), y: r2(e.pos.y), z: r2(e.pos.z), yw: r2(e.yaw), pt: r2(e.pitch), c: r2(e.crouch), w: currentWeapon(e), hp: Math.max(0, Math.round(e.hp)), a: e.alive ? 1 : 0, t: now });
}
function animateChar(e, dt) {
  const m = e.model;
  const show = e.id !== G.myId || !G.inMatch;
  m.root.visible = show && (e.alive || e.deadT < 3);
  if (!m.root.visible) return;
  const dist = camera.position.distanceTo(e.pos);
  m.root.position.set(e.pos.x, e.pos.y - e.crouch * 0.1, e.pos.z);
  m.root.rotation.order = 'YXZ'; m.root.rotation.y = e.yaw;
  const sp = Math.hypot(e.vel.x, e.vel.z);
  e.animAcc = (e.animAcc || 0) + dt;
  if (dist < 35 || e.animAcc > 0.05) { updateSoldier(m, e.animAcc, sp, e.alive ? e.pitch : 0, e.crouch, e.alive); e.animAcc = 0; }
  setCharGun(m, e.mine ? currentWeapon(e) : (e.remoteWeapon || 'ar'), e.skin);
  if (!e.alive) {
    const k = Math.min(1, e.deadT / 0.5), ease = 1 - Math.pow(1 - k, 3);
    m.root.rotation.x = -ease * Math.PI / 2 * 0.98; m.root.position.y = e.pos.y + ease * 0.15;
    if (m.gun) m.gun.visible = false;
  } else { m.root.rotation.x = 0; if (m.gun) m.gun.visible = true; }
  m.tag.visible = e.alive && (!G.me || !G.inMatch || matchMode() !== 'tdm' || isTeammate(G.me, e) || dist < 25);
  m.tag.material.opacity = e.spawnProt > 0 ? 0.5 + Math.sin(performance.now() / 60) * 0.4 : 1;
}

// ═══ Minimap ══════════════════════════════════════════════════════════════
let mmBase = null;
function drawMinimapBase() {
  const S2 = 200, c = document.createElement('canvas'); c.width = c.height = S2; const g = c.getContext('2d');
  const b = W.map.bounds, sc = Math.min(S2 / (b.maxX - b.minX + 4), S2 / (b.maxZ - b.minZ + 4));
  const ox = (S2 - (b.maxX - b.minX + 4) * sc) / 2, oz = (S2 - (b.maxZ - b.minZ + 4) * sc) / 2;
  g.fillStyle = 'rgba(10,14,20,.82)'; g.fillRect(0, 0, S2, S2);
  for (const bx of W.map.boxes) {
    if (bx.max[1] < 0.8 || bx.min[1] > 3) continue;
    g.fillStyle = bx.max[1] > 3 ? 'rgba(203,213,225,.55)' : 'rgba(148,163,184,.35)';
    g.fillRect(ox + (bx.min[0] - b.minX + 2) * sc, oz + (bx.min[2] - b.minZ + 2) * sc, Math.max(1, (bx.max[0] - bx.min[0]) * sc), Math.max(1, (bx.max[2] - bx.min[2]) * sc));
  }
  mmBase = { c, sc, b, ox, oz };
}
function drawMinimap() {
  const cv = $('#minimap'); if (!mmBase || !G.me) return;
  const g = cv.getContext('2d'), S2 = cv.width;
  g.clearRect(0, 0, S2, S2); g.drawImage(mmBase.c, 0, 0, S2, S2);
  const P = (x, z) => [(mmBase.ox + (x - mmBase.b.minX + 2) * mmBase.sc) * S2 / 200, (mmBase.oz + (z - mmBase.b.minZ + 2) * mmBase.sc) * S2 / 200];
  const now = performance.now();
  for (const e of ENT.values()) {
    if (e === G.me || !e.alive) continue;
    const mate = isTeammate(G.me, e);
    if (!mate && !(now - (e.lastShot || -1e9) < 2500)) continue;
    const [x, y] = P(e.pos.x, e.pos.z);
    g.fillStyle = mate ? '#60a5fa' : '#ef4444'; g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill();
  }
  const [x, y] = P(G.me.pos.x, G.me.pos.z);
  g.save(); g.translate(x, y); g.rotate(-G.me.yaw);
  g.fillStyle = '#fbbf24'; g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 5); g.lineTo(0, 2); g.lineTo(-5, 5); g.closePath(); g.fill();
  g.restore();
}

// ═══ HUD ══════════════════════════════════════════════════════════════════
function updateHud(dt) {
  const me = G.me; if (!me) return;
  const key = currentWeapon(me), Wp = WEAPONS[key];
  $('#hp').textContent = Math.max(0, Math.ceil(me.hp));
  $('#hp-bar').style.width = Math.max(0, me.hp) + '%';
  $('#hp-bar').classList.toggle('low', me.hp < 35);
  $('#ammo').innerHTML = Wp.melee ? '∞' : me.reloadT > 0 ? '<small>RELOADING</small>' : `${ammoOf(me, key)}<small>/ ${Wp.mag}</small>`;
  $('#wname').textContent = Wp.name;
  $('#nades').textContent = '💣 ×' + (me.nades || 0) + '  (G)';
  const ars = matchMode() === 'arsenal', tdm = matchMode() === 'tdm';
  $('#wlevel').innerHTML = ars ? `Weapon <b>${me.level + 1}</b> / ${ARSENAL.length}${me.level < ARSENAL.length - 1 ? ` · next: ${WEAPONS[ARSENAL[me.level + 1]].name}` : ' · <b class="gold">KNIFE KILL WINS</b>'}` : 'Keys 1–6: Rifle · SMG · Shotgun · Sniper · Deagle · Knife';
  $('#ladder').innerHTML = ars ? ARSENAL.map((k, i) => `<i class="${i < me.level ? 'done' : i === me.level ? 'cur' : ''}" title="${WEAPONS[k].name}"></i>`).join('') : '';
  const m = G.net.meta || {};
  const left = Math.max(0, ((m.endAt || 0) - G.net.now()) / 1000);
  $('#timer').textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
  if (tdm) {
    $('#team-score').classList.remove('hidden');
    $('#ts-red').textContent = teamScore('red'); $('#ts-blue').textContent = teamScore('blue');
    $('#leader').textContent = `First to ${TEAM_LIMIT} · you are ${me.team ? me.team.toUpperCase() : ''}`;
  } else {
    $('#team-score').classList.add('hidden');
    const top = [...ENT.values()].sort((a, b) => ars ? (b.level - a.level) || (b.kills - a.kills) : b.kills - a.kills)[0];
    $('#leader').innerHTML = top ? `Leader: <b>${esc(top.name)}</b> ${ars ? `(${top.level + 1}/${ARSENAL.length})` : `(${top.kills}/${FRAG_LIMIT})`}` : '';
  }
  const spread = me.alive ? Math.min(60, 6 + ((Wp.scope && !G.scoped ? Wp.unscopedSpread : Wp.spread) + Wp.moveSpread * Math.min(1, Math.hypot(me.vel.x, me.vel.z) / Wp.speed) + (me.onGround ? 0 : 0.06) + (me.recoil || 0)) * 500) : 6;
  $('#crosshair').style.setProperty('--gap', spread.toFixed(1) + 'px');
  $('#crosshair').classList.toggle('hidden', G.scoped);
  $('#crosshair').classList.toggle('ads', !!G.rightDown && !G.scoped && !Wp.melee);
  $('#scope').classList.toggle('hidden', !G.scoped);
  if (G.hmT > 0) { G.hmT -= dt; if (G.hmT <= 0) $('#hitmarker').classList.remove('on'); }
  dmgFlash = Math.max(0, dmgFlash - dt * 1.5);
  $('#vignette').style.opacity = Math.max(dmgFlash, me.hp < 35 && me.alive ? 0.35 + Math.sin(performance.now() / 300) * 0.1 : 0);
  $('#prot').classList.toggle('hidden', !(me.spawnProt > 0 && me.alive));
  drawMinimap();
}

// ═══ Main loop ════════════════════════════════════════════════════════════
let last = performance.now(), orbit = 0, fpsAcc = 0, fpsN = 0, slowT = 0, fastT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const raw = (now - last) / 1000; last = now;
  const dt = Math.min(0.05, raw);
  fpsAcc += raw; fpsN++;
  if (fpsAcc > 0.5) {
    const fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0;
    if (S.showFps) $('#fps').textContent = Math.round(fps) + ' FPS';
    if (G.inMatch) {
      const max = S.quality === 'high' ? Math.min(devicePixelRatio, 1.5) : S.quality === 'medium' ? 1 : 0.8;
      if (fps < 45) { slowT++; fastT = 0; if (slowT >= 3 && renderer.getPixelRatio() > 0.6) { setRenderScale(Math.max(0.6, renderer.getPixelRatio() - 0.1)); slowT = 0; } }
      else if (fps > 58) { fastT++; slowT = 0; if (fastT >= 8 && renderer.getPixelRatio() < max) { setRenderScale(Math.min(max, renderer.getPixelRatio() + 0.1)); fastT = 0; } }
    }
  }
  if (!W.map) return;
  if (G.net && G.inMatch && G.net.meta.state !== 'lobby') {
    for (const e of ENT.values()) { if (e.mine) updateMine(e, dt); else updateRemote(e, dt); }
    sendStates(now);
    updateNades(dt);
    if (G.isHost && G.net.meta.state === 'playing' && G.net.now() > (G.net.meta.endAt || Infinity)) {
      let winner = null;
      if (matchMode() === 'tdm') winner = 'team:' + (teamScore('red') >= teamScore('blue') ? 'red' : 'blue');
      else { const top = [...ENT.values()].sort((a, b) => matchMode() === 'arsenal' ? (b.level - a.level) || (b.kills - a.kills) : b.kills - a.kills)[0]; winner = top ? top.id : null; }
      G.net.setMeta({ state: 'ended', winner, endedAt: G.net.now() });
    }
  } else if (G.net) for (const e of ENT.values()) if (!e.mine) updateRemote(e, dt);
  for (const e of ENT.values()) { e.renderPos = e.pos; animateChar(e, dt); }
  updateFx(dt); updateSnow(dt);
  const me = G.me;
  if (G.inMatch && me) {
    if (me.alive) {
      const bob = me.sprinting ? Math.sin(now / 90) * 0.03 : 0;
      camera.position.set(me.pos.x, me.pos.y + 1.6 - me.crouch * 0.5 + bob, me.pos.z);
      G.camKick *= Math.pow(0.001, dt);
      camera.rotation.set(me.pitch + G.camKick, me.yaw, 0);
    } else if (deathCam) {
      deathCam.t += dt;
      const k = ENT.get(deathCam.killer);
      camera.position.lerp(new THREE.Vector3(me.pos.x, me.pos.y + 4 + deathCam.t, me.pos.z + 3), Math.min(1, dt * 2));
      if (k && k !== me) camera.lookAt(k.pos.x, k.pos.y + 1.2, k.pos.z);
    }
    const Wp = WEAPONS[currentWeapon(me)];
    const targetFov = G.scoped ? 22 : G.rightDown && !Wp.melee && !Wp.scope ? S.fov * 0.8 : me.sprinting ? S.fov + 6 : S.fov;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * (G.scoped ? 30 : 12));
    camera.updateProjectionMatrix();
    updateViewmodel(dt);
    if (vm.group && me.sprinting) { vm.group.rotation.z += 0.5; vm.group.rotation.y += 0.4; vm.group.position.y -= 0.05; }
    updateHud(dt);
    if (W.snow) W.snow.position.set(me.pos.x, 0, me.pos.z);
  } else {
    orbit += dt * 0.04;
    camera.position.set(Math.sin(orbit) * 44, 16 + Math.sin(orbit * 0.7) * 4, Math.cos(orbit) * 34);
    camera.lookAt(0, 3, 0);
    camera.fov = 55; camera.updateProjectionMatrix();
    renderLocker(dt);
  }
  renderer.clear();
  renderer.render(scene, camera);
  if (G.inMatch && me && me.alive && vm.group && vm.group.visible) { renderer.clearDepth(); renderer.render(vmScene, vmCam); }
}
window.__strike = { G, ENT, fire, W, throwGrenade, nades };
