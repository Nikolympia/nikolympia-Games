// Nikolympia Strike — 3D multiplayer arena shooter (Arsenal gun-game + Deathmatch).
import * as THREE from 'three';
import { buildMap, rayBoxes, buildNav } from './maps.js';
import { WEAPONS, ARSENAL, DM_LOADOUT, buildGun, buildArms } from './weapons.js';
import { createNet, makeId, makeRoomCode } from './net.js';
import { initAssets, store } from './assets.js';
import { makeSoldier, updateSoldier, applyOutfit, disposeSoldier } from './characters.js';
import { profile, outfitById, OUTFITS } from './skins.js';

export const hooks = { localShot: null, grenade: null };
// ═══ Settings ═══════════════════════════════════════════════════════════════
const S = Object.assign({ sens: 1, fov: 80, vol: 0.7, quality: 'high', bots: 5, mode: 'arsenal', diff: 'normal', map: 'dust', xhair: '#ffffff', showFps: false }, (() => { try { return JSON.parse(localStorage.getItem('nk_strike_settings') || '{}'); } catch { return {}; } })());
const saveSettings = () => { try { localStorage.setItem('nk_strike_settings', JSON.stringify(S)); } catch {} };
const $ = (s) => document.querySelector(s);
const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function getName() { try { return String(JSON.parse(localStorage.getItem('nk_player_name') || '""') || '').slice(0, 16); } catch { return ''; } }
function setName(n) { try { localStorage.setItem('nk_player_name', JSON.stringify(String(n).replace(/[<>]/g, '').trim().slice(0, 16))); } catch {} }

// ═══ Renderer / scene ═══════════════════════════════════════════════════════
const canvas = $('#game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: S.quality !== 'low', powerPreference: 'high-performance' });
let renderScale = S.quality === 'high' ? Math.min(window.devicePixelRatio, 1.5) : S.quality === 'medium' ? 1 : 0.8;
renderer.setPixelRatio(renderScale);
renderer.shadowMap.enabled = S.quality !== 'low';
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.autoClear = false;
initAssets(renderer);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xd9c7a8, 80, 280);
const camera = new THREE.PerspectiveCamera(S.fov, 1, 0.05, 900);
camera.rotation.order = 'YXZ';
scene.add(camera);
const hemi = new THREE.HemisphereLight(0xcfe2ff, 0xb08f62, 0.6);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffecd0, 2.6);
sun.castShadow = S.quality !== 'low';
const SH = S.quality === 'high' ? 4096 : 2048;
sun.shadow.mapSize.set(SH, SH);
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 220 });
sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.04;
scene.add(sun); scene.add(sun.target);

/** World state: current map, nav graph, snow. */
const W = { map: null, nav: null, snow: null };
let MAP = null, NAV = null;
function loadWorld(id) {
  if (W.map) {
    scene.remove(W.map.group);
    W.map.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  }
  if (W.snow) { scene.remove(W.snow); W.snow = null; }
  const m = buildMap(scene, id);
  mergeStatic(m.group);
  W.map = MAP = m; W.nav = NAV = buildNav(m.boxes, m.bounds);
  const L = m.light;
  scene.background = store.bg[L.sky] || null;
  scene.backgroundIntensity = L.sky === 'night' ? 0.7 : 1;
  scene.environment = store.env[L.sky] || null;
  vmScene.environment = scene.environment; vmScene.environmentIntensity = 0.8;
  scene.fog.color.set(L.fog[0]); scene.fog.near = L.fog[1]; scene.fog.far = L.fog[2];
  hemi.color.set(L.hemi[0]); hemi.groundColor.set(L.hemi[1]); hemi.intensity = L.hemi[2];
  sun.color.set(L.sun[0]); sun.intensity = L.sun[1]; sun.position.set(...L.sunPos);
  renderer.toneMappingExposure = L.exposure;
  m.group.traverse((o) => { if (o.isMesh && o.material && 'envMapIntensity' in o.material) o.material.envMapIntensity = L.env; });
  if (m.snow) {
    const N = S.quality === 'low' ? 1500 : 4000, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 100; pos[i * 3 + 1] = Math.random() * 30; pos[i * 3 + 2] = (Math.random() - 0.5) * 80; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    W.snow = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.85, depthWrite: false }));
    scene.add(W.snow);
  }
  return m;
}
function updateSnow(dt) {
  if (!W.snow) return;
  const p = W.snow.geometry.attributes.position, t = performance.now() / 1000;
  for (let i = 0; i < p.count; i++) {
    let y = p.getY(i) - dt * (1.2 + (i % 7) * 0.12);
    if (y < 0) y += 30;
    p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t + i) * dt * 0.3);
  }
  p.needsUpdate = true;
}

/** Merge static map meshes per material (hundreds of draw calls → a dozen). */
function mergeStatic(group) {
  group.updateMatrixWorld(true);
  const buckets = new Map();
  for (const m of [...group.children]) {
    if (!m.isMesh || !m.geometry.index || !m.geometry.attributes.uv) continue;
    const k = m.material.uuid + (m.castShadow ? 'c' : 'n');
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(m);
  }
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    let vc = 0, ic = 0;
    for (const m of list) { vc += m.geometry.attributes.position.count; ic += m.geometry.index.count; }
    const pos = new Float32Array(vc * 3), nor = new Float32Array(vc * 3), uv = new Float32Array(vc * 2), idx = new Uint32Array(ic);
    let vo = 0, io = 0;
    const v = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const m of list) {
      const g = m.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
      nm.getNormalMatrix(m.matrixWorld);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); pos.set([v.x, v.y, v.z], (vo + i) * 3);
        v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); nor.set([v.x, v.y, v.z], (vo + i) * 3);
        uv.set([u.getX(i), u.getY(i)], (vo + i) * 2);
      }
      for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.getX(i) + vo;
      vo += p.count; io += g.index.count;
      group.remove(m); g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const mesh = new THREE.Mesh(geo, list[0].material);
    mesh.castShadow = list[0].castShadow; mesh.receiveShadow = true;
    group.add(mesh);
  }
}

// viewmodel scene (drawn on top of the world)
const vmScene = new THREE.Scene();
const vmCam = new THREE.PerspectiveCamera(62, 1, 0.01, 10);
vmScene.add(new THREE.HemisphereLight(0xfff4e0, 0x8a7458, 2.2));
const vmSun = new THREE.DirectionalLight(0xfff1dc, 2.6); vmSun.position.set(0.6, 1, 0.4); vmScene.add(vmSun);
const vmRim = new THREE.DirectionalLight(0x9ec5ff, 1.2); vmRim.position.set(-1, 0.3, -0.5); vmScene.add(vmRim);
const vmRoot = new THREE.Group(); vmScene.add(vmRoot);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = vmCam.aspect = w / h;
  camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();
function setRenderScale(k) { renderScale = k; renderer.setPixelRatio(k); resize(); }

// ═══ Audio (synth) ═════════════════════════════════════════════════════════
let AC = null, master = null;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.connect(AC.destination); } catch { return null; } }
  if (AC.state === 'suspended') AC.resume();
  master.gain.value = S.vol;
  return AC;
}
let noiseBuf = null;
function noise() {
  if (!noiseBuf) { noiseBuf = AC.createBuffer(1, AC.sampleRate * 1.5, AC.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = AC.createBufferSource(); s.buffer = noiseBuf; return s;
}
/** Play a synthesized sound. pos (Vector3) makes it spatial. */
function sfx(kind, pos, vol = 1) {
  const a = audio(); if (!a) return;
  const t = a.currentTime;
  let out = master, gainMul = vol;
  if (pos) {
    const d = pos.distanceTo(camera.position);
    gainMul *= Math.max(0, 1 - d / 90) ** 1.6;
    if (gainMul < 0.01) return;
    const pan = a.createStereoPanner();
    const rel = pos.clone().sub(camera.position).applyAxisAngle(new THREE.Vector3(0, 1, 0), -camera.rotation.y);
    pan.pan.value = Math.max(-1, Math.min(1, rel.x / (Math.abs(rel.z) + 2)));
    pan.connect(master); out = pan;
  }
  const G = (v) => { const g = a.createGain(); g.gain.value = v * gainMul; g.connect(out); return g; };
  const env = (g, peak, dur, att = 0.002) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak * gainMul, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); };
  const burst = (dur, freq, q, peak, type = 'bandpass') => { const n = noise(), f = a.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = G(0); env(g, peak, dur); n.connect(f); f.connect(g); n.start(t, Math.random()); n.stop(t + dur + 0.05); };
  const osc = (type, f0, f1, dur, peak, delay = 0) => { const o = a.createOscillator(), g = G(0); o.type = type; o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + delay + dur); g.gain.setValueAtTime(0.0001, t + delay); g.gain.exponentialRampToValueAtTime(peak * gainMul, t + delay + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur); o.connect(g); o.start(t + delay); o.stop(t + delay + dur + 0.05); };
  switch (kind) {
    case 'rifle': burst(0.16, 1800, 0.8, 0.55); burst(0.25, 300, 0.7, 0.6, 'lowpass'); osc('triangle', 160, 50, 0.12, 0.5); break;
    case 'smg': burst(0.1, 2200, 0.9, 0.45); burst(0.14, 400, 0.7, 0.45, 'lowpass'); osc('triangle', 180, 60, 0.08, 0.35); break;
    case 'lmg': burst(0.18, 1500, 0.8, 0.55); burst(0.3, 250, 0.6, 0.65, 'lowpass'); osc('triangle', 130, 45, 0.14, 0.55); break;
    case 'pistol': burst(0.12, 2600, 1, 0.45); osc('triangle', 220, 70, 0.08, 0.35); break;
    case 'heavy': burst(0.3, 1200, 0.6, 0.7); burst(0.45, 180, 0.5, 0.8, 'lowpass'); osc('sawtooth', 110, 35, 0.25, 0.4); break;
    case 'shotgun': burst(0.35, 900, 0.5, 0.8); burst(0.5, 160, 0.5, 0.9, 'lowpass'); osc('triangle', 90, 35, 0.3, 0.6); break;
    case 'sniper': burst(0.5, 1400, 0.5, 0.8); burst(0.9, 120, 0.4, 0.9, 'lowpass'); osc('sawtooth', 90, 30, 0.6, 0.45); break;
    case 'knife': burst(0.12, 4000, 2, 0.3, 'highpass'); break;
    case 'reload': osc('square', 900, 600, 0.04, 0.12); osc('square', 600, 400, 0.05, 0.12, 0.18); burst(0.05, 3000, 2, 0.2); break;
    case 'empty': osc('square', 1400, 1200, 0.03, 0.1); break;
    case 'step': burst(0.06, 500 + Math.random() * 300, 1.5, 0.12, 'lowpass'); break;
    case 'land': burst(0.12, 300, 1, 0.3, 'lowpass'); break;
    case 'hit': osc('square', 1800, 1700, 0.05, 0.12); break;
    case 'hs': osc('sine', 2400, 2350, 0.18, 0.25); osc('sine', 3600, 3500, 0.12, 0.12); break;
    case 'kill': osc('triangle', 660, 660, 0.1, 0.25); osc('triangle', 990, 990, 0.18, 0.25, 0.08); break;
    case 'hurt': osc('sawtooth', 160, 80, 0.15, 0.3); burst(0.1, 600, 1, 0.3); break;
    case 'impact': burst(0.05, 2500 + Math.random() * 2000, 2, 0.15); break;
    case 'level': [523, 659, 784, 1047].forEach((f, i) => osc('triangle', f, f, 0.12, 0.2, i * 0.07)); break;
    case 'win': [392, 523, 659, 784, 1047, 1319].forEach((f, i) => osc('triangle', f, f, 0.2, 0.22, i * 0.09)); break;
    case 'boom': burst(0.9, 500, 0.4, 1.0, 'lowpass'); burst(1.4, 90, 0.4, 1.0, 'lowpass'); osc('sine', 70, 28, 0.9, 0.9); break;
    case 'throw': burst(0.18, 1200, 1, 0.25); break;
    case 'bounce': osc('triangle', 900, 500, 0.05, 0.2); break;
    case 'pin': osc('square', 2600, 2400, 0.04, 0.1); osc('square', 1800, 1700, 0.05, 0.1, 0.06); break;
    case 'streak': [659, 880, 1175].forEach((f, i) => osc('square', f, f, 0.12, 0.12, i * 0.06)); break;
    case 'click': osc('square', 1200, 1100, 0.03, 0.08); break;
    case 'buy': [784, 1047, 1319].forEach((f, i) => osc('triangle', f, f, 0.12, 0.2, i * 0.06)); break;
  }
}
const SHOT_SND = { rifle: 'rifle', rifle2: 'rifle', lmg: 'lmg', smg: 'smg', shotgun: 'shotgun', sniper: 'sniper', pistol: 'pistol', pistol2: 'heavy', revolver: 'heavy', knife: 'knife' };

// ═══ Effects ═══════════════════════════════════════════════════════════════
const fx = { tracers: [], sparks: [], decals: [], flashes: [] };
const tracerMat = new THREE.LineBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: 0.85 });
function tracer(a, b) {
  const g = new THREE.BufferGeometry().setFromPoints([a, b]);
  const l = new THREE.Line(g, tracerMat.clone()); scene.add(l);
  fx.tracers.push({ obj: l, t: 0.07 });
}
const sparkGeo = new THREE.SphereGeometry(0.03, 4, 3);
function sparks(p, n, color = 0xffcc66, speed = 4) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color, transparent: true }));
    m.position.copy(p); scene.add(m);
    fx.sparks.push({ obj: m, v: new THREE.Vector3((Math.random() - 0.5) * speed, Math.random() * speed, (Math.random() - 0.5) * speed), t: 0.35 + Math.random() * 0.25 });
  }
}
const decalTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(10,8,6,1)'); gr.addColorStop(0.35, 'rgba(30,24,18,.9)'); gr.addColorStop(1, 'rgba(60,50,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const decalMat = new THREE.MeshBasicMaterial({ map: decalTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
const decalGeo = new THREE.PlaneGeometry(0.16, 0.16);
function decal(p, n) {
  const m = new THREE.Mesh(decalGeo, decalMat);
  m.position.set(p.x + n[0] * 0.01, p.y + n[1] * 0.01, p.z + n[2] * 0.01);
  m.lookAt(m.position.x + n[0], m.position.y + n[1], m.position.z + n[2]);
  m.rotation.z = Math.random() * 6;
  scene.add(m); fx.decals.push(m);
  if (fx.decals.length > 80) scene.remove(fx.decals.shift());
}
const flashTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(0.3, 'rgba(255,200,90,.9)'); gr.addColorStop(1, 'rgba(255,120,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
function worldFlash(p) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.position.copy(p); s.scale.setScalar(0.7); scene.add(s);
  fx.flashes.push({ obj: s, t: 0.05 });
}
function updateFx(dt) {
  for (let i = fx.tracers.length - 1; i >= 0; i--) { const f = fx.tracers[i]; f.t -= dt; f.obj.material.opacity = Math.max(0, f.t / 0.07); if (f.t <= 0) { scene.remove(f.obj); f.obj.geometry.dispose(); fx.tracers.splice(i, 1); } }
  for (let i = fx.sparks.length - 1; i >= 0; i--) { const f = fx.sparks[i]; f.t -= dt; f.v.y -= 12 * dt; f.obj.position.addScaledVector(f.v, dt); f.obj.material.opacity = Math.min(1, f.t * 4); if (f.t <= 0) { scene.remove(f.obj); fx.sparks.splice(i, 1); } }
  for (let i = fx.flashes.length - 1; i >= 0; i--) { const f = fx.flashes[i]; f.t -= dt; if (f.t <= 0) { scene.remove(f.obj); f.obj.material.dispose(); fx.flashes.splice(i, 1); } }
}

// ═══ Characters ════════════════════════════════════════════════════════════
const COLORS = [0xe63946, 0x2a9d8f, 0xf4a261, 0x457b9d, 0x9b5de5, 0x06d6a0, 0xef476f, 0xffd166, 0x118ab2, 0x8ac926, 0xff7f50, 0x6a4c93];
const TEAM_COL = { red: 0xef4444, blue: 0x3b82f6 };
function nameTag(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.font = 'bold 30px system-ui,Segoe UI,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(240, g.measureText(text).width + 24);
  g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.roundRect(128 - w / 2, 10, w, 44, 12); g.fill();
  g.fillStyle = color; g.fillText(text, 128, 33);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, transparent: true }));
  s.scale.set(1.6, 0.4, 1); return s;
}
function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
function outfitFor(rec) {
  const o = Object.assign({}, outfitById(rec.outfit));
  if (rec.team) { const c = new THREE.Color(o.body); c.lerp(new THREE.Color(rec.team === 'red' ? 0xff6b6b : 0x6b9bff), 0.55); o.body = c.getHex(); }
  return o;
}
function buildCharacter(id, rec) {
  const sold = makeSoldier(outfitFor(rec));
  const col = rec.team ? TEAM_COL[rec.team] : COLORS[(rec.color || 0) % COLORS.length];
  const tag = nameTag(rec.name || 'Player', '#' + col.toString(16).padStart(6, '0'));
  tag.position.set(0, 2.25, 0); sold.root.add(tag);
  scene.add(sold.root);
  return Object.assign(sold, { tag, gun: null, gunKey: null, outfitKey: rec.outfit + '|' + rec.team });
}
function setCharGun(model, key, skin) {
  const k = key + '|' + (skin || '');
  if (model.gunKey === k) return;
  if (model.gun) model.gunHolder.remove(model.gun);
  const g = buildGun(WEAPONS[key].model, skin).group;
  g.position.set(0, 0, -0.05);
  model.gunHolder.add(g); model.gun = g; model.gunKey = k;
}

// ═══ Entities ═══════════════════════════════════════════════════════════════
const ENT = new Map();      // id → entity
let net = null, me = null, myId = makeId(), inMatch = false, isHost = false;
const EYE = 1.6, RADIUS = 0.32, HEIGHT = 1.8, CROUCH_DROP = 0.5;

function makeEnt(id, rec) {
  const e = {
    id, name: rec.name || 'Player', color: rec.color || 0, bot: !!rec.bot, owner: rec.owner || id, team: rec.team || null, outfit: rec.outfit || 'standard', skin: rec.skin || 'factory',
    pos: new THREE.Vector3(0, 0, 0), vel: new THREE.Vector3(), yaw: 0, pitch: 0, crouch: 0, onGround: false,
    hp: 100, alive: false, respawnT: 0, spawnProt: 0,
    weapon: 'ar', ammo: {}, reloadT: 0, fireCD: 0, burstLeft: 0, burstT: 0, triggerHeld: false,
    kills: rec.kills || 0, deaths: rec.deaths || 0, level: rec.level || 0, hs: 0, streak: 0,
    snaps: [], walk: 0, deadT: 0, lastStep: 0,
    model: null, ai: null,
  };
  e.mine = e.owner === myId;
  e.model = buildCharacter(id, rec);
  e.model.root.visible = false;
  ENT.set(id, e);
  return e;
}
function removeEnt(id) {
  const e = ENT.get(id); if (!e) return;
  scene.remove(e.model.root); disposeSoldier(e.model); ENT.delete(id);
}
function currentWeapon(e) {
  if (matchMode() === 'arsenal') return ARSENAL[Math.min(e.level, ARSENAL.length - 1)];
  return e.weapon;
}
function matchMode() { return (net && net.meta && net.meta.mode) || S.mode; }
function isTeammate(a, b) { return matchMode() === 'tdm' && a && b && a.team && a.team === b.team; }
const RUN = { shots: 0, hits: 0, hsHits: 0 };
function ammoOf(e, w) { if (e.ammo[w] == null) e.ammo[w] = WEAPONS[w].mag; return e.ammo[w]; }

// hitboxes from an entity's (rendered) position
function hitboxes(e) {
  const p = e.renderPos || e.pos, drop = e.crouch * CROUCH_DROP;
  return [
    { head: true, min: [p.x - 0.22, p.y + 1.45 - drop, p.z - 0.22], max: [p.x + 0.22, p.y + 1.88 - drop, p.z + 0.22] },
    { head: false, min: [p.x - 0.34, p.y, p.z - 0.34], max: [p.x + 0.34, p.y + 1.45 - drop, p.z + 0.34] },
  ];
}

// ═══ Physics ═══════════════════════════════════════════════════════════════
function overlaps(x, y, z, h, b) {
  return x + RADIUS > b.min[0] && x - RADIUS < b.max[0] && y + h > b.min[1] && y < b.max[1] && z + RADIUS > b.min[2] && z - RADIUS < b.max[2];
}
function nearBoxes(p) {
  const out = [];
  for (const b of W.map.boxes) if (p.x + 3 > b.min[0] && p.x - 3 < b.max[0] && p.z + 3 > b.min[2] && p.z - 3 < b.max[2] && p.y + 4 > b.min[1] && p.y - 3 < b.max[1]) out.push(b);
  return out;
}
function freeAt(x, y, z, h, near) { for (const b of near) if (overlaps(x, y, z, h, b)) return false; return true; }
/** Move entity with collision; wish = {x,z} desired horizontal velocity, jump bool. */
function physics(e, wish, jump, dt) {
  const h = HEIGHT - e.crouch * CROUCH_DROP;
  const k = Math.min(1, (e.onGround ? 14 : 2.2) * dt);
  e.vel.x += (wish.x - e.vel.x) * k;
  e.vel.z += (wish.z - e.vel.z) * k;
  if (jump && e.onGround) { e.vel.y = 7.6; e.onGround = false; }
  e.vel.y -= 22 * dt;
  if (e.vel.y < -40) e.vel.y = -40;
  const near = nearBoxes(e.pos);
  const wasGround = e.onGround;
  // horizontal axes with step-up
  for (const ax of [0, 2]) {
    const d = (ax === 0 ? e.vel.x : e.vel.z) * dt;
    if (!d) continue;
    if (ax === 0) e.pos.x += d; else e.pos.z += d;
    for (const b of near) {
      if (!overlaps(e.pos.x, e.pos.y, e.pos.z, h, b)) continue;
      const rise = b.max[1] - e.pos.y;
      if (rise > 0 && rise <= 0.55 && freeAt(e.pos.x, b.max[1] + 0.001, e.pos.z, h, near)) { e.pos.y = b.max[1] + 0.001; if (e.vel.y < 0) e.vel.y = 0; continue; }
      if (ax === 0) { e.pos.x = d > 0 ? b.min[0] - RADIUS - 0.001 : b.max[0] + RADIUS + 0.001; e.vel.x = 0; }
      else { e.pos.z = d > 0 ? b.min[2] - RADIUS - 0.001 : b.max[2] + RADIUS + 0.001; e.vel.z = 0; }
    }
  }
  // vertical
  e.pos.y += e.vel.y * dt;
  e.onGround = false;
  for (const b of near) {
    if (!overlaps(e.pos.x, e.pos.y, e.pos.z, h, b)) continue;
    if (e.vel.y <= 0) { e.pos.y = b.max[1]; e.vel.y = 0; e.onGround = true; }
    else { e.pos.y = b.min[1] - h - 0.001; e.vel.y = 0; }
  }
  if (!e.onGround && e.vel.y <= 0) { // ground probe (stick to stairs going down)
    for (const b of near) if (overlaps(e.pos.x, e.pos.y - 0.06, e.pos.z, h, b)) { e.onGround = true; break; }
  }
  if (e.onGround && !wasGround && e === me) sfx('land', null, 0.6);
  e.pos.x = Math.max(W.map.bounds.minX, Math.min(W.map.bounds.maxX, e.pos.x));
  e.pos.z = Math.max(W.map.bounds.minZ, Math.min(W.map.bounds.maxZ, e.pos.z));
  if (e.pos.y < -5) { e.pos.y = 1; e.vel.y = 0; }
}

// ═══ Shooting ══════════════════════════════════════════════════════════════
const _v = new THREE.Vector3();
function aimDir(e, spread) {
  const cp = Math.cos(e.pitch);
  const d = new THREE.Vector3(-Math.sin(e.yaw) * cp, Math.sin(e.pitch), -Math.cos(e.yaw) * cp);
  if (spread > 0) {
    const r = spread * Math.sqrt(Math.random()), a = Math.random() * Math.PI * 2;
    const right = new THREE.Vector3(Math.cos(e.yaw), 0, -Math.sin(e.yaw));
    const up = new THREE.Vector3().crossVectors(right, d).normalize();
    d.addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
  }
  return d;
}
function eyePos(e) { return new THREE.Vector3(e.pos.x, e.pos.y + EYE - e.crouch * CROUCH_DROP, e.pos.z); }
/** Trace from origin along dir; returns {point, normal?, ent?, head?} */
function trace(shooter, o, d, maxT) {
  const w = rayBoxes(W.map.boxes, o.x, o.y, o.z, d.x || 1e-9, d.y || 1e-9, d.z || 1e-9, maxT);
  let best = w ? { t: w.t, normal: w.normal } : { t: maxT };
  for (const e of ENT.values()) {
    if (e === shooter || !e.alive) continue;
    for (const hb of hitboxes(e)) {
      const r = rayBoxes([hb], o.x, o.y, o.z, d.x || 1e-9, d.y || 1e-9, d.z || 1e-9, best.t);
      if (r && r.t < best.t) best = { t: r.t, ent: e, head: hb.head };
    }
  }
  best.point = o.clone().addScaledVector(d, best.t);
  return best;
}
function spreadOf(e, W, scoped) {
  const moving = Math.hypot(e.vel.x, e.vel.z) / (W.speed || 6);
  let s = (W.scope && !scoped ? W.unscopedSpread : W.spread) + W.moveSpread * Math.min(1, moving) + (e.onGround ? 0 : 0.06);
  s *= 1 - e.crouch * 0.35;
  s += (e.recoil || 0) * 0.6;
  return s;
}
/** Fire one trigger pull for an entity we own. */
function fire(e, scoped) {
  const key = currentWeapon(e), W = WEAPONS[key];
  if (e.reloadT > 0 || e.fireCD > 0 || !e.alive) return false;
  if (!W.melee && ammoOf(e, key) <= 0) { if (e === me) sfx('empty'); startReload(e); return false; }
  e.fireCD = 60 / W.rpm;
  if (!W.melee) e.ammo[key]--;
  const o = eyePos(e);
  const pellets = W.pellets || 1;
  const sp = spreadOf(e, W, scoped);
  let hitEnt = null, dmg = 0, anyHead = false, endPoint = null;
  if (W.melee) {
    let best = null;
    for (const off of [0, -0.12, 0.12]) {
      const d = aimDir({ yaw: e.yaw + off, pitch: e.pitch }, 0);
      const r = trace(e, o, d, W.range);
      if (r.ent && (!best || r.t < best.t)) best = r;
      if (!endPoint) endPoint = r.point;
    }
    if (best) { hitEnt = best.ent; dmg = W.dmg * (best.head ? 1.5 : 1); anyHead = best.head; endPoint = best.point; }
    if (e === me) vm.swing = 0.25;
  } else {
    for (let i = 0; i < pellets; i++) {
      const d = aimDir(e, sp);
      const r = trace(e, o, d, W.range * 2.5);
      if (i === 0 || r.ent) endPoint = r.point;
      if (r.ent) {
        const fall = r.t > W.range ? Math.max(0.5, 1 - (r.t - W.range) / W.range) : 1;
        if (!hitEnt || hitEnt === r.ent) { hitEnt = r.ent; dmg += W.dmg * (r.head ? W.hs : 1) * fall; anyHead = anyHead || r.head; }
      } else if (r.normal && (e === me || r.t < 60)) {
        decal(r.point, r.normal); if (i % 3 === 0) sparks(r.point, 3, 0xffd27a, 3);
        if (i === 0) sfx('impact', r.point, 0.5);
      }
    }
    e.recoil = Math.min(0.08, (e.recoil || 0) + W.recoil);
    if (e === me) { vm.kick += W.recoil * 6; kickCamera(W); }
  }
  const muzzle = e === me ? vmMuzzleWorld() : o.clone().add(new THREE.Vector3(-Math.sin(e.yaw) * 0.6, -0.25, -Math.cos(e.yaw) * 0.6));
  const ev = { type: 's', from: e.id, w: key, o: [r2(muzzle.x), r2(muzzle.y), r2(muzzle.z)], e: [r2(endPoint.x), r2(endPoint.y), r2(endPoint.z)] };
  if (hitEnt && isTeammate(e, hitEnt)) hitEnt = null;
  if (hitEnt) { ev.to = hitEnt.id; ev.dmg = Math.round(dmg); ev.hs = anyHead ? 1 : 0; }
  if (e === me) { RUN.shots++; if (hitEnt) { RUN.hits++; if (anyHead) RUN.hsHits++; } }
  net.sendEvent(ev);
  if (hooks.localShot) hooks.localShot(e, ev);
  if (e === me) {
    if (hitEnt) { hitMarker(anyHead); sfx(anyHead ? 'hs' : 'hit'); }
    vm.flash = 0.05;
    if (!W.melee && e.ammo[key] <= 0) setTimeout(() => startReload(e), 250);
  }
  return true;
}
const r2 = (v) => Math.round(v * 100) / 100;
function startReload(e) {
  const key = currentWeapon(e), W = WEAPONS[key];
  if (W.melee || e.reloadT > 0 || ammoOf(e, key) >= W.mag || !e.alive) return;
  e.reloadT = W.reload; e.reloading = key;
  if (e === me) sfx('reload');
}

// ═══ Local player input ════════════════════════════════════════════════════
const keys = {};
let mouseDown = false, rightDown = false, locked = false, scoped = false;
// phones and tablets: no pointer lock — "locked" means "playing with the touch controls"
const TOUCH = matchMedia('(pointer:coarse)').matches && !matchMedia('(pointer:fine)').matches;
document.addEventListener('keydown', (e) => {
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
  keys[e.code] = true;
  if (!inMatch) return;
  if (e.code === 'Tab') { e.preventDefault(); showScoreboard(true); }
  if (!me || !locked) return;
  if (e.code === 'KeyR') startReload(me);
  if (matchMode() === 'dm') { const n = parseInt(e.key, 10); if (n >= 1 && n <= DM_LOADOUT.length) switchWeapon(DM_LOADOUT[n - 1]); }
  if (e.code === 'KeyV' || e.code === 'KeyQ') quickMelee();
  if (e.code === 'KeyG' && hooks.grenade) hooks.grenade();
});
document.addEventListener('keyup', (e) => { keys[e.code] = false; if (e.code === 'Tab') showScoreboard(false); });
document.addEventListener('mousedown', (e) => {
  if (TOUCH) return;   // phones send fake mouse events after taps; touch controls handle input
  if (!inMatch) return;
  if (!locked) { if (e.target === canvas || e.target.closest('#hud')) requestLock(); return; }
  if (e.button === 0) { mouseDown = true; if (me && me.alive) { const W = WEAPONS[currentWeapon(me)]; if (!W.auto) triggerPull(); } }
  if (e.button === 2) rightDown = true;
});
document.addEventListener('mouseup', (e) => { if (e.button === 0) { mouseDown = false; if (me) me.triggerHeld = false; } if (e.button === 2) rightDown = false; });
document.addEventListener('contextmenu', (e) => { if (inMatch) e.preventDefault(); });
document.addEventListener('mousemove', (e) => {
  if (!locked || !me) return;
  const k = 0.0022 * S.sens * (scoped ? 0.35 : rightDown ? 0.7 : 1);
  me.yaw -= e.movementX * k; me.pitch -= e.movementY * k;
  me.pitch = Math.max(-1.5, Math.min(1.5, me.pitch));
  vm.swayX += e.movementX * 0.00025; vm.swayY += e.movementY * 0.00025;
});
function setLocked(v) {
  locked = v;
  $('#pause').classList.toggle('hidden', locked || !inMatch || matchEnded());
  if (!locked) { mouseDown = false; rightDown = false; for (const k in keys) keys[k] = false; if (me) me.triggerHeld = false; }
  if (TOUCH) touchUI.show(locked && inMatch);
}
function requestLock() {
  if (TOUCH) { initAudioSafe(); setLocked(true); return; }
  try { const p = canvas.requestPointerLock({ unadjustedMovement: true }); if (p && p.catch) p.catch(() => canvas.requestPointerLock()); } catch { canvas.requestPointerLock(); } }
document.addEventListener('pointerlockchange', () => { if (!TOUCH) setLocked(document.pointerLockElement === canvas); });
if (TOUCH) { const ex = document.exitPointerLock ? document.exitPointerLock.bind(document) : null; document.exitPointerLock = () => { if (locked) setLocked(false); if (ex) try { ex(); } catch {} }; }
function initAudioSafe() { try { if (typeof AC !== 'undefined' && AC && AC.state === 'suspended') AC.resume(); } catch {} }

// ═══ Touch controls (phones / tablets) ════════════════════════════════════
const touchUI = (() => {
  if (!TOUCH) return { show() {} };
  const st = document.createElement('style');
  st.textContent = `#tc{position:fixed;inset:0;z-index:40;pointer-events:none;touch-action:none;user-select:none;-webkit-user-select:none}#tc.hidden{display:none}
#tc .zone{position:absolute;pointer-events:auto;touch-action:none}#tc .look{inset:0}#tc .move{left:0;bottom:0;width:42%;height:58%}
#tc .stick{position:absolute;width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:50%;border:2px solid rgba(255,255,255,.28);background:rgba(0,0,0,.18);display:none}
#tc .stick i{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:rgba(255,255,255,.35)}
#tc .stick-hint{position:absolute;left:calc(env(safe-area-inset-left) + 34px);bottom:calc(env(safe-area-inset-bottom) + 34px);width:96px;height:96px;border-radius:50%;border:2px dashed rgba(255,255,255,.22);color:rgba(255,255,255,.45);font:700 11px system-ui;display:flex;align-items:center;justify-content:center;pointer-events:none}
#tc button{position:absolute;pointer-events:auto;touch-action:none;border-radius:50%;border:2px solid rgba(255,255,255,.35);background:rgba(10,14,20,.45);color:#fff;font:800 11px system-ui;letter-spacing:.04em;width:58px;height:58px;padding:0;-webkit-tap-highlight-color:transparent}
#tc button.on{background:rgba(250,204,21,.45);border-color:#facc15}#tc button:active{background:rgba(255,255,255,.3)}
#tc .fire{width:84px;height:84px;right:calc(env(safe-area-inset-right) + 22px);bottom:calc(env(safe-area-inset-bottom) + 96px);background:rgba(239,68,68,.42);border-color:rgba(254,202,202,.7);font-size:13px}
#tc .aim{right:calc(env(safe-area-inset-right) + 120px);bottom:calc(env(safe-area-inset-bottom) + 150px)}
#tc .jump{right:calc(env(safe-area-inset-right) + 32px);bottom:calc(env(safe-area-inset-bottom) + 22px)}
#tc .crouch{right:calc(env(safe-area-inset-right) + 102px);bottom:calc(env(safe-area-inset-bottom) + 22px)}
#tc .reload{right:calc(env(safe-area-inset-right) + 124px);bottom:calc(env(safe-area-inset-bottom) + 84px)}
#tc .knife{right:calc(env(safe-area-inset-right) + 190px);bottom:calc(env(safe-area-inset-bottom) + 30px);width:50px;height:50px}
#tc .nade{right:calc(env(safe-area-inset-right) + 190px);bottom:calc(env(safe-area-inset-bottom) + 92px);width:50px;height:50px}
#tc .swap{right:calc(env(safe-area-inset-right) + 22px);bottom:calc(env(safe-area-inset-bottom) + 196px);width:50px;height:50px}
#tc .menu{right:calc(env(safe-area-inset-right) + 12px);top:calc(env(safe-area-inset-top) + 12px);width:44px;height:44px;border-radius:12px;font-size:15px}
#tc .board{right:calc(env(safe-area-inset-right) + 64px);top:calc(env(safe-area-inset-top) + 12px);width:44px;height:44px;border-radius:12px;font-size:15px}
body.touch-play #minimap{left:.6rem;top:.6rem;width:110px;height:110px}body.touch-play #hud-hp{left:130px;top:.6rem;bottom:auto;width:130px;padding:.35rem .6rem}body.touch-play #hud-hp .num{font-size:1.3rem}body.touch-play #hud-hp .label{display:none}
body.touch-play #hud-ammo{right:120px;top:.6rem;bottom:auto;min-width:0;padding:.35rem .6rem}body.touch-play #ammo{font-size:1.5rem}body.touch-play #ladder,body.touch-play #wlevel{display:none}
body.touch-play #killfeed{top:64px}body.touch-play #mobile-note{display:none}
#tc .rot{position:absolute;inset:0;display:none;align-items:center;justify-content:center;text-align:center;background:rgba(3,6,9,.82);color:#fff;font:700 16px system-ui;pointer-events:auto;padding:2rem}
@media (orientation:portrait){#tc .rot{display:flex}}`;
  document.head.appendChild(st);
  const el = document.createElement('div'); el.id = 'tc'; el.className = 'hidden';
  el.innerHTML = `<div class="zone look"></div><div class="zone move"></div><div class="stick"><i></i></div><div class="stick-hint">MOVE</div>
    <button class="fire">FIRE</button><button class="aim">AIM</button><button class="jump">JUMP</button><button class="crouch">DUCK</button><button class="reload">R</button>
    <button class="knife">🔪</button><button class="nade">💣</button><button class="swap">⇄</button><button class="menu">❚❚</button><button class="board">☰</button>
    <div class="rot">↻ Turn your phone sideways to play</div>`;
  document.body.appendChild(el);
  const q = (c) => el.querySelector(c), stick = q('.stick'), knob = q('.stick i');
  let moveId = null, mx0 = 0, my0 = 0;
  const looks = new Map();   // pointerId → last x,y (look zone and the fire button both steer the camera)
  const look = (id, x, y) => {
    const p = looks.get(id); if (!p || !me) return;
    const dx = x - p.x, dy = y - p.y; p.x = x; p.y = y;
    const k = 0.0052 * S.sens * (scoped ? 0.35 : rightDown ? 0.7 : 1);
    me.yaw -= dx * k; me.pitch = Math.max(-1.5, Math.min(1.5, me.pitch - dy * k));
    vm.swayX += dx * 0.0004; vm.swayY += dy * 0.0004;
  };
  const setMove = (dx, dy) => {
    const r = 50, l = Math.hypot(dx, dy), cl = Math.min(l, r), nx = l ? dx / l * cl : 0, ny = l ? dy / l * cl : 0;
    knob.style.transform = `translate(${nx}px,${ny}px)`;
    const fx = nx / r, fy = ny / r;
    keys.KeyW = fy < -0.32; keys.KeyS = fy > 0.32; keys.KeyA = fx < -0.32; keys.KeyD = fx > 0.32;
    keys.ShiftLeft = fy < -0.9 && Math.abs(fx) < 0.45;   // push all the way forward to sprint
  };
  const mz = q('.move');
  mz.addEventListener('pointerdown', (e) => { if (moveId != null) return; moveId = e.pointerId; mz.setPointerCapture(e.pointerId); mx0 = e.clientX; my0 = e.clientY; stick.style.display = 'block'; stick.style.left = mx0 + 'px'; stick.style.top = my0 + 'px'; setMove(0, 0); e.preventDefault(); });
  mz.addEventListener('pointermove', (e) => { if (e.pointerId === moveId) setMove(e.clientX - mx0, e.clientY - my0); });
  const endMove = (e) => { if (e.pointerId !== moveId) return; moveId = null; stick.style.display = 'none'; setMove(0, 0); };
  mz.addEventListener('pointerup', endMove); mz.addEventListener('pointercancel', endMove);
  const lz = q('.look');
  lz.addEventListener('pointerdown', (e) => { lz.setPointerCapture(e.pointerId); looks.set(e.pointerId, { x: e.clientX, y: e.clientY }); e.preventDefault(); });
  lz.addEventListener('pointermove', (e) => look(e.pointerId, e.clientX, e.clientY));
  const endLook = (e) => looks.delete(e.pointerId);
  lz.addEventListener('pointerup', endLook); lz.addEventListener('pointercancel', endLook);
  // fire: hold to shoot, slide to aim at the same time
  const fb = q('.fire');
  fb.addEventListener('pointerdown', (e) => {
    e.preventDefault(); fb.setPointerCapture(e.pointerId); looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!locked || !me || !me.alive) return;
    mouseDown = true; const W = WEAPONS[currentWeapon(me)]; if (!W.auto) triggerPull();
  });
  fb.addEventListener('pointermove', (e) => look(e.pointerId, e.clientX, e.clientY));
  const endFire = (e) => { looks.delete(e.pointerId); mouseDown = false; if (me) me.triggerHeld = false; };
  fb.addEventListener('pointerup', endFire); fb.addEventListener('pointercancel', endFire);
  const tap = (c, fn) => q(c).addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (locked && me) fn(q(c)); });
  tap('.aim', (b) => { rightDown = !rightDown; b.classList.toggle('on', rightDown); });
  tap('.jump', () => { keys.Space = true; setTimeout(() => { keys.Space = false; }, 140); });
  tap('.crouch', (b) => { keys.KeyC = !keys.KeyC; b.classList.toggle('on', !!keys.KeyC); });
  tap('.reload', () => startReload(me));
  tap('.knife', () => quickMelee());
  tap('.nade', () => { if (hooks.grenade) hooks.grenade(); });
  tap('.swap', () => { if (matchMode() !== 'dm') { toast('Arsenal gives you each weapon in turn.'); return; } const i = DM_LOADOUT.indexOf(currentWeapon(me)); switchWeapon(DM_LOADOUT[(i + 1) % DM_LOADOUT.length]); });
  q('.menu').addEventListener('pointerdown', (e) => { e.preventDefault(); setLocked(false); });
  q('.board').addEventListener('pointerdown', (e) => { e.preventDefault(); const on = !q('.board').classList.contains('on'); q('.board').classList.toggle('on', on); showScoreboard(on); });
  return {
    show(on) {
      el.classList.toggle('hidden', !on); document.body.classList.toggle('touch-play', on);
      if (!on) { moveId = null; looks.clear(); stick.style.display = 'none'; q('.aim').classList.remove('on'); q('.crouch').classList.remove('on'); q('.board').classList.remove('on'); showScoreboard(false); }
    },
  };
})();
function triggerPull() {
  const W = WEAPONS[currentWeapon(me)];
  if (W.burst) { if (me.burstLeft <= 0 && me.fireCD <= 0 && me.burstT <= 0) { me.burstLeft = W.burst; } return; }
  fire(me, scoped);
}
function switchWeapon(key) {
  if (!me || me.weapon === key) return;
  me.weapon = key; me.reloadT = 0; me.fireCD = 0.35; buildViewmodel(); sfx('reload');
}
let meleeCD = 0;
function quickMelee() {
  if (!me || !me.alive || meleeCD > 0 || WEAPONS[currentWeapon(me)].melee) return;
  meleeCD = 0.8;
  const o = eyePos(me);
  let best = null;
  for (const off of [0, -0.15, 0.15]) { const r = trace(me, o, aimDir({ yaw: me.yaw + off, pitch: me.pitch }, 0), 2.4); if (r.ent && (!best || r.t < best.t)) best = r; }
  vm.swing = 0.25; sfx('knife');
  const ev = { type: 's', from: me.id, w: 'knife', o: [r2(o.x), r2(o.y), r2(o.z)], e: [r2(o.x), r2(o.y), r2(o.z)] };
  if (best && !isTeammate(me, best.ent)) { ev.to = best.ent.id; ev.dmg = 55; ev.hs = 0; hitMarker(false); sfx('hit'); }
  net.sendEvent(ev);
  if (hooks.localShot) hooks.localShot(me, ev);
}
let camKick = 0;
function kickCamera(W) { camKick += W.recoil * 1.4; me.yaw += (Math.random() - 0.5) * W.recoil * 0.6; }

// ═══ Viewmodel ═════════════════════════════════════════════════════════════
const vm = { group: null, gun: null, arms: null, key: null, kick: 0, swayX: 0, swayY: 0, bob: 0, flash: 0, swing: 0, flashSprite: null, light: null };
function buildViewmodel() {
  if (!me) return;
  const key = currentWeapon(me);
  const skinKey = key + '|' + profile().skin + '|' + profile().outfit;
  if (vm.key === skinKey && vm.group) return;
  if (vm.group) vmRoot.remove(vm.group);
  const g = new THREE.Group();
  const prof = profile();
  const gun = buildGun(WEAPONS[key].model, prof.skin);
  gun.group.position.z = -0.1;
  g.add(gun.group);
  g.scale.setScalar(0.72);
  const arms = buildArms(new THREE.Color(outfitById(profile().outfit).body).multiply(new THREE.Color(0x8a7a5a)).getHex());
  const model = WEAPONS[key].model;
  if (model === 'pistol' || model === 'pistol2' || model === 'revolver' || model === 'knife') arms.children.slice(2).forEach((c) => (c.visible = false));
  g.add(arms);
  const fs = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  fs.scale.setScalar(0.32); fs.position.copy(gun.muzzle.position).add(gun.group.position); fs.visible = false; g.add(fs);
  const light = new THREE.PointLight(0xffb347, 0, 4); light.position.copy(fs.position); g.add(light);
  vmRoot.add(g);
  Object.assign(vm, { group: g, gun, arms, key: skinKey, wkey: key, flashSprite: fs, light });
}
function vmMuzzleWorld() {
  // approximate muzzle in world space: a bit right/down/forward of the eye
  const o = eyePos(me), d = aimDir(me, 0);
  const right = new THREE.Vector3(Math.cos(me.yaw), 0, -Math.sin(me.yaw));
  return o.addScaledVector(d, 0.8).addScaledVector(right, 0.18).add(new THREE.Vector3(0, -0.14, 0));
}
function updateViewmodel(dt) {
  if (!vm.group || !me) return;
  const W = WEAPONS[vm.wkey];
  const speed = Math.hypot(me.vel.x, me.vel.z);
  vm.bob += dt * speed * 1.6 * (me.onGround ? 1 : 0.2);
  vm.kick *= Math.pow(0.0005, dt); vm.swayX *= Math.pow(0.002, dt); vm.swayY *= Math.pow(0.002, dt);
  if (vm.swing > 0) vm.swing -= dt;
  const ads = rightDown && !W.scope && !W.melee ? 1 : 0;
  vm.ads = (vm.ads || 0) + (ads - (vm.ads || 0)) * Math.min(1, dt * 14);
  const reloadK = me.reloadT > 0 ? Math.sin(Math.min(1, 1 - me.reloadT / W.reload) * Math.PI) : 0;
  const bx = Math.sin(vm.bob) * 0.012 * (1 - vm.ads * 0.8), by = Math.abs(Math.cos(vm.bob)) * 0.012 * (1 - vm.ads * 0.8);
  // ADS keeps the gun low and to the right so the centre of the screen (crosshair + target) stays clear
  const baseX = 0.16 - vm.ads * 0.05, baseY = -0.15 - vm.ads * 0.02, baseZ = -0.36 + vm.ads * 0.03;
  vm.group.position.set(baseX + bx - vm.swayX, baseY - by + vm.swayY - reloadK * 0.18 - me.crouch * 0.01, baseZ + vm.kick * 0.25);
  vm.group.rotation.set(vm.kick * 1.2 + reloadK * 0.5 + vm.swayY * 2, -vm.swayX * 2 + reloadK * 0.3, reloadK * 0.6);
  if (vm.swing > 0) { const k = Math.sin((1 - vm.swing / 0.25) * Math.PI); vm.group.rotation.y += k * 0.9; vm.group.rotation.x -= k * 0.4; vm.group.position.x -= k * 0.12; }
  if (vm.gun.mag && !W.melee) vm.gun.mag.position.y = (vm.gun.mag.userData.y0 ??= vm.gun.mag.position.y) - reloadK * 0.18;
  vm.flash -= dt;
  vm.flashSprite.visible = vm.flash > 0 && !W.melee;
  vm.flashSprite.material.rotation = Math.random() * 6;
  vm.light.intensity = vm.flash > 0 && !W.melee ? 6 : 0;
  vm.group.visible = me.alive && !scoped;
}

// ═══ HUD helpers ═══════════════════════════════════════════════════════════
let hmT = 0;
function hitMarker(head) { const el = $('#hitmarker'); el.classList.toggle('hs', head); el.classList.add('on'); hmT = 0.18; }
function toast(html, cls) { const el = document.createElement('div'); el.className = 'toast ' + (cls || ''); el.innerHTML = html; $('#toasts').appendChild(el); setTimeout(() => el.classList.add('out'), 2200); setTimeout(() => el.remove(), 2700); }
function killFeed(killer, victim, w, hs) {
  const k = ENT.get(killer), v = ENT.get(victim);
  const el = document.createElement('div'); el.className = 'kf' + (killer === myId || victim === myId ? ' me' : '');
  const col = (e) => e ? '#' + COLORS[e.color % COLORS.length].toString(16).padStart(6, '0') : '#fff';
  el.innerHTML = `<b style="color:${col(k)}">${esc(k ? k.name : '?')}</b><span class="kw">${esc(WEAPONS[w] ? WEAPONS[w].name : w)}${hs ? ' <i class="hsi">◎</i>' : ''}</span><b style="color:${col(v)}">${esc(v ? v.name : '?')}</b>`;
  const feed = $('#killfeed'); feed.prepend(el);
  while (feed.children.length > 6) feed.lastChild.remove();
  setTimeout(() => el.classList.add('out'), 6000); setTimeout(() => el.remove(), 6600);
}
function showScoreboard(on) { $('#scoreboard').classList.toggle('hidden', !on); if (on) renderScoreboard(); }
function sortedPlayers() {
  return [...ENT.values()].sort((a, b) => (matchMode() === 'arsenal' ? (b.level - a.level) || (b.kills - a.kills) : (b.kills - a.kills) || (a.deaths - b.deaths)));
}
function renderScoreboard(target) {
  const ars = matchMode() === 'arsenal', tdm = matchMode() === 'tdm';
  const row = (e, i) => `<tr class="${e.id === myId ? 'me' : ''}"><td>${i + 1}</td><td><i class="dot" style="background:#${(e.team ? TEAM_COL[e.team] : COLORS[e.color % COLORS.length]).toString(16).padStart(6, '0')}"></i>${esc(e.name)}${e.bot ? ' <small>BOT</small>' : ''}</td>${ars ? `<td>${e.level + 1}/${ARSENAL.length} <small>${esc(WEAPONS[ARSENAL[Math.min(e.level, ARSENAL.length - 1)]].name)}</small></td>` : ''}<td>${e.kills}</td><td>${e.deaths}</td><td>${e.deaths ? (e.kills / e.deaths).toFixed(2) : e.kills.toFixed(2)}</td></tr>`;
  const head = `<thead><tr><th>#</th><th>Player</th>${ars ? '<th>Weapon</th>' : ''}<th>K</th><th>D</th><th>K/D</th></tr></thead>`;
  let html = '';
  if (tdm) {
    for (const t of ['red', 'blue']) {
      const list = sortedPlayers().filter((e) => e.team === t);
      const score = list.reduce((a, e) => a + e.kills, 0);
      html += `<div class="sb-team ${t}"><b>${t === 'red' ? 'RED' : 'BLUE'} TEAM</b><span>${score}</span></div><table>${head}<tbody>${list.map(row).join('')}</tbody></table>`;
    }
  } else html = `<table>${head}<tbody>${sortedPlayers().map(row).join('')}</tbody></table>`;
  (target || $('#sb-body')).innerHTML = html;
}

export { S, saveSettings, $, esc, getName, setName, renderer, scene, camera, vmScene, vmCam, W, loadWorld, updateSnow, setRenderScale, ENT, isTeammate, RUN, TEAM_COL, outfitFor, hashStr, makeEnt, removeEnt, currentWeapon, matchMode, ammoOf, hitboxes, physics, fire, trace, eyePos, aimDir, startReload, sfx, SHOT_SND, tracer, sparks, worldFlash, decal, updateFx, setCharGun, COLORS, vm, buildViewmodel, updateViewmodel, keys, toast, killFeed, renderScoreboard, showScoreboard, hitMarker, requestLock, triggerPull, quickMelee, spreadOf };
export const G = {
  get net() { return net; }, set net(v) { net = v; },
  get me() { return me; }, set me(v) { me = v; },
  get myId() { return myId; },
  get inMatch() { return inMatch; }, set inMatch(v) { inMatch = v; },
  get isHost() { return isHost; }, set isHost(v) { isHost = v; },
  get locked() { return locked; },
  get mouseDown() { return mouseDown; },
  get rightDown() { return rightDown; }, set rightDown(v) { rightDown = v; },
  get scoped() { return scoped; }, set scoped(v) { scoped = v; },
  get hmT() { return hmT; }, set hmT(v) { hmT = v; },
  get camKick() { return camKick; }, set camKick(v) { camKick = v; },
  get meleeCD() { return meleeCD; }, set meleeCD(v) { meleeCD = v; },
};
let matchEndedFn = () => false;
export function setMatchEndedFn(f) { matchEndedFn = f; }
function matchEnded() { return matchEndedFn(); }
