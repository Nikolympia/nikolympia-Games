/* Road Hopper — hop across roads, rivers and railways in a chunky 3D world. Nikolympia Games.
 * Score = furthest row reached + 5 per coin. One tap = one hop forward; swipe or arrows to turn. */
import NK3D from '../nk3d.js';
import * as THREE from 'three';

(function () {
  'use strict';
  const T = 2;                 // metres per tile
  const HALF = 4;              // playable columns: -4 … 4
  const WRAP = 13;             // movers wrap between −WRAP and +WRAP columns
  const HOP = 0.12;            // seconds per hop
  const A = NKArcade.create({
    three: true,
    id: 'road-hopper',
    collection: 'road_hopper_leaderboard',
    title: 'Road Hopper',
    tagline: 'Hop across busy roads, rivers and railways. How far can you get?',
    width: 960, height: 600,
    accent: '#facc15', accent2: '#fb7185',
    unit: (s) => Number(s).toLocaleString() + ' pts',
    xpFromScore: (s) => s / 4,
    controls: 'Tap or ↑ / W to hop forward · swipe or arrows / WASD to hop sideways and back',
    modes: [
      { id: 'classic', name: 'Classic', desc: 'The world creeps forward. Keep hopping.' },
      { id: 'rush', name: 'Rush', desc: 'The world chases you twice as fast. Nerves of steel.' },
    ],
    howTo: [
      '<b>Tap</b> (or press ↑) to hop forward one row. <b>Swipe</b> or use the arrows to hop left, right or back.',
      'Cars and trucks squash you. Time your hops between them.',
      'In rivers, hop onto <b>logs</b> and <b>lily pads</b> — the water is deadly, and logs carry you sideways.',
      'When a railway <b>light flashes red</b>, a train is coming. Wait!',
      'Don’t dawdle: the world slowly moves forward, and if you fall off the bottom of the screen the run ends.',
      'Every row is a point; every <b>coin</b> is +5.',
      'Reach new rows to unlock new <b>hoppers</b> in the menu: Snow Fox, Frog, Shadow, Robot, Golden and Neon.',
    ],
    achievements: [
      { id: 'r25', name: 'First Steps', desc: 'Reach row 25.' },
      { id: 'r100', name: 'Commuter', desc: 'Reach row 100.' },
      { id: 'r250', name: 'Road Warrior', desc: 'Reach row 250.' },
      { id: 'r500', name: 'Hopper Legend', desc: 'Reach row 500.' },
      { id: 'coins10', name: 'Pocket Money', desc: 'Grab 10 coins in one run.' },
      { id: 'coins50', name: 'Piggy Bank', desc: 'Grab 50 coins in one run.' },
      { id: 'log', name: 'Lumberjack', desc: 'Ride logs across 5 rivers in one run.' },
      { id: 'train', name: 'Close Call', desc: 'Cross a railway less than half a second before the train.' },
      { id: 'rush100', name: 'Adrenaline', desc: 'Reach row 100 in Rush mode.' },
    ],
  });

  // ── palette ──
  const C = {
    grassA: 0x7cc64a, grassB: 0x72bb42, grassSide: 0x4f8a30, road: 0x3b4047, roadSide: 0x2b2f35, line: 0xf5f5f5,
    water: 0x2f95e0, waterSide: 0x1f6fa8, rail: 0x8a7c6a, railSide: 0x6b5f50, steel: 0xb9c2cc, sleeper: 0x5a3f2a,
    trunk: 0x7a4a26, leafA: 0x2f9a45, leafB: 0x46b355, rock: 0x9aa3ad, log: 0x8b5a2b, logEnd: 0xc9955c, pad: 0x3cb371,
  };
  // hopper skins: unlocked by the furthest row you have ever reached (kept on this device; purely cosmetic)
  const SKINS = [
    { id: 'fox', name: 'Fox', row: 0, fur: 0xff9a3c, belly: 0xfff4e0 },
    { id: 'snow', name: 'Snow Fox', row: 25, fur: 0xeef3f8, belly: 0xffffff },
    { id: 'frog', name: 'Frog', row: 60, fur: 0x4cc35a, belly: 0xd9f99d },
    { id: 'night', name: 'Shadow', row: 120, fur: 0x2b2f3a, belly: 0x9aa3b5 },
    { id: 'robot', name: 'Robot', row: 200, fur: 0xa9b4c2, belly: 0x38e1ff, metal: true, glow: 0x38e1ff },
    { id: 'gold', name: 'Golden', row: 350, fur: 0xf6c544, belly: 0xfff3c4, metal: true },
    { id: 'neon', name: 'Neon', row: 500, fur: 0xff4fa8, belly: 0xffe0f1, glow: 0xff4fa8 },
  ];
  const RHS = 'nk_road_hopper';
  const store = (() => { try { return Object.assign({ skin: 'fox', bestRow: 0 }, JSON.parse(localStorage.getItem(RHS) || '{}')); } catch (_) { return { skin: 'fox', bestRow: 0 }; } })();
  const saveStore = () => { try { localStorage.setItem(RHS, JSON.stringify(store)); } catch (_) {} };
  function applySkin() {
    if (!M) return;
    const sk = SKINS.find((k) => k.id === store.skin && store.bestRow >= k.row) || SKINS[0];
    M.fur.color.setHex(sk.fur); M.belly.color.setHex(sk.belly);
    M.fur.metalness = sk.metal ? 0.75 : 0; M.fur.roughness = sk.metal ? 0.3 : 0.7;
    M.fur.emissive.setHex(sk.glow || 0); M.fur.emissiveIntensity = sk.glow ? 0.35 : 0;
    M.belly.emissive.setHex(sk.glow || 0); M.belly.emissiveIntensity = sk.glow ? 0.6 : 0;
  }
  function renderSkins() {
    if (!A.menuExtra) return;
    A.menuExtra.innerHTML = `<span class="nk-label">Hopper · best row ${store.bestRow}</span><div class="rh-skins">${SKINS.map((k) => {
      const open = store.bestRow >= k.row, on = open && store.skin === k.id;
      return `<button class="rh-skin ${on ? 'on' : ''} ${open ? '' : 'locked'}" data-skin="${k.id}" title="${open ? k.name : 'Reach row ' + k.row}"><i style="background:#${k.fur.toString(16).padStart(6, '0')};box-shadow:inset 0 -6px 0 #${k.belly.toString(16).padStart(6, '0')}"></i><small>${open ? k.name : '🔒 ' + k.row}</small></button>`;
    }).join('')}</div>`;
    A.menuExtra.querySelectorAll('[data-skin]').forEach((b) => b.addEventListener('click', () => {
      const k = SKINS.find((x) => x.id === b.dataset.skin);
      if (store.bestRow < k.row) { A.sfx('hurt'); A.toast(`Reach row ${k.row} to unlock ${k.name}.`); return; }
      store.skin = k.id; saveStore(); applySkin(); A.sfx('click'); renderSkins();
    }));
  }
  {
    const st2 = document.createElement('style');
    st2.textContent = `.rh-skins{display:grid;grid-template-columns:repeat(auto-fill,minmax(70px,1fr));gap:6px;margin:4px 0 8px}.rh-skin{display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px 4px;border-radius:10px;border:1px solid var(--border);background:rgba(255,255,255,.04);color:inherit;cursor:pointer}.rh-skin i{width:30px;height:30px;border-radius:8px;display:block}.rh-skin small{font-size:.68rem;font-weight:700}.rh-skin.on{border-color:var(--nk-accent);background:color-mix(in srgb,var(--nk-accent) 16%,transparent)}.rh-skin.locked{opacity:.5}`;
    document.head.appendChild(st2);
  }
  const CAR_COLS = [0xef4444, 0x3b82f6, 0xfacc15, 0xa855f7, 0xf97316, 0x10b981, 0xec4899, 0xf8fafc, 0x14b8a6];

  let V = null, root = null, G = null, M = null;
  // DOM overlay: first-hop hint and a red edge when the world is about to catch you
  const ov = document.createElement('div');
  ov.innerHTML = `<div class="rh-hint" id="rh-hint">${matchMedia('(pointer:coarse)').matches ? 'Tap to hop · swipe to turn' : 'Press ↑ to hop · ← → ↓ to turn'}</div><div class="rh-danger" id="rh-danger"></div>`;
  const st = document.createElement('style');
  st.textContent = `.rh-hint{position:absolute;left:50%;top:15%;transform:translateX(-50%);z-index:6;pointer-events:none;padding:10px 18px;border-radius:999px;background:rgba(0,0,0,.45);color:#fff;font:800 16px system-ui,sans-serif;letter-spacing:.02em;animation:rhBob 1s ease-in-out infinite alternate}
  .rh-danger{position:absolute;left:0;right:0;bottom:0;height:34%;z-index:5;pointer-events:none;background:linear-gradient(0deg,rgba(239,68,68,.55),rgba(239,68,68,0));opacity:0;transition:opacity .2s}
  @keyframes rhBob{from{transform:translate(-50%,0)}to{transform:translate(-50%,-8px)}}`;
  document.head.appendChild(st);
  A.stage.appendChild(ov);
  const hintEl = ov.querySelector('#rh-hint'), dangerEl = ov.querySelector('#rh-danger');
  hintEl.style.display = 'none';
  const rows = new Map();         // row index → row
  let pl = null, camRow = 0, camCol = 0, started = false, maxRow = 0, coins = 0, rivers = 0, score = 0, dead = null, nextMove = null;
  const parts = [];

  // ── materials & shared geometry ──
  function buildShared() {
    const RB = V.RoundedBoxGeometry;
    const std = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.85, metalness: 0 }, o));
    M = {
      grassA: std(C.grassA), grassB: std(C.grassB), grassSide: std(C.grassSide), road: std(C.road, { roughness: 0.95 }), roadSide: std(C.roadSide),
      line: std(C.line, { roughness: 0.6 }), water: std(C.water, { roughness: 0.15, metalness: 0.1, emissive: 0x0a3a66, emissiveIntensity: 0.25 }), waterSide: std(C.waterSide, { roughness: 0.2 }),
      rail: std(C.rail), railSide: std(C.railSide), steel: std(C.steel, { metalness: 0.7, roughness: 0.35 }), sleeper: std(C.sleeper),
      trunk: std(C.trunk), leafA: std(C.leafA), leafB: std(C.leafB), rock: std(C.rock, { roughness: 0.7 }), log: std(C.log), logEnd: std(C.logEnd), pad: std(C.pad),
      dark: std(0x1f2328, { roughness: 0.5 }), glass: std(0x9fd8ff, { roughness: 0.1, metalness: 0.2 }), lamp: new THREE.MeshBasicMaterial({ color: 0xfff3b0 }),
      tail: new THREE.MeshBasicMaterial({ color: 0xff3b3b }), coin: std(0xffd447, { metalness: 0.45, roughness: 0.3, emissive: 0xb07a00, emissiveIntensity: 0.55 }),
      sigOff: std(0x3a0b0b), sigOn: new THREE.MeshBasicMaterial({ color: 0xff2a2a }), white: std(0xffffff), black: std(0x111111), foam: std(0xe8f6ff, { roughness: 0.3 }),
      fur: std(0xff9a3c, { roughness: 0.7 }), belly: std(0xfff4e0, { roughness: 0.8 }), nose: std(0x2a1a12),
    };
    // rippling water: a scrolling normal map over the river colour
    try { const wm = V.mat('waternormal', { color: C.water, roughness: 0.12, metalness: 0.1, repeat: [7, 0.8], normal: 0.7 }); wm.emissive = new THREE.Color(0x0a3a66); wm.emissiveIntensity = 0.25; M.water = wm; } catch (_) {}
    G = {
      tile: new THREE.BoxGeometry(T, 0.5, T), side: new THREE.BoxGeometry(T * 9, 0.5, T),
      dash: new THREE.BoxGeometry(0.7, 0.02, 0.12), trunk: new THREE.BoxGeometry(0.45, 0.9, 0.45),
      leaf1: new RB(1.5, 1.1, 1.5, 2, 0.18), leaf2: new RB(1.05, 0.8, 1.05, 2, 0.16), rock: new RB(1.3, 0.8, 1.2, 2, 0.25),
      carBody: new RB(1.85, 0.62, 1.15, 2, 0.16), carCab: new RB(1.0, 0.5, 1.0, 2, 0.14), wheel: new THREE.CylinderGeometry(0.26, 0.26, 0.2, 14),
      truckCab: new RB(1.1, 1.15, 1.2, 2, 0.14), truckBox: new RB(2.5, 1.35, 1.25, 2, 0.1), lampG: new THREE.BoxGeometry(0.06, 0.14, 0.22),
      logG: new THREE.CylinderGeometry(0.46, 0.46, 1, 14), logEndG: new THREE.CircleGeometry(0.42, 14), pad: new THREE.CylinderGeometry(0.75, 0.75, 0.08, 18),
      railG: new THREE.BoxGeometry(T * 30, 0.12, 0.12), sleeperG: new THREE.BoxGeometry(0.4, 0.08, 1.6), signal: new THREE.CylinderGeometry(0.07, 0.07, 1.8, 8), sigLamp: new THREE.SphereGeometry(0.16, 12, 10),
      trainCar: new RB(3.7, 1.5, 1.45, 2, 0.15), trainNose: new RB(1.2, 1.1, 1.4, 2, 0.3), win: new THREE.BoxGeometry(0.5, 0.36, 0.02),
      coin: new THREE.CylinderGeometry(0.34, 0.34, 0.08, 20), part: new THREE.BoxGeometry(0.16, 0.16, 0.16), foam: new THREE.BoxGeometry(T * 30, 0.03, 0.12),
    };
  }

  const shadowed = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
  const at = (col) => col * T;           // column → world x
  const zr = (row) => -row * T;          // row → world z

  // ── row generation ──
  let genRow = -8, plan = [];
  function nextType(r) {
    if (r < 3) return 'grass';
    if (!plan.length) {
      const d = Math.min(1, r / 260);
      const roll = Math.random();
      const grass = 1 + (Math.random() < 0.55 - d * 0.3 ? 1 : 0);
      for (let i = 0; i < grass; i++) plan.push('grass');
      if (roll < 0.5) { const n = 1 + ((Math.random() * (2 + d * 3)) | 0); for (let i = 0; i < n; i++) plan.push('road'); }
      else if (roll < 0.8) { const n = 1 + ((Math.random() * (1.5 + d * 2)) | 0); for (let i = 0; i < n; i++) plan.push('water'); }
      else plan.push('rail');
    }
    return plan.shift();
  }
  function makeRow(r) {
    const type = nextType(r);
    const g = new THREE.Group(); g.position.z = zr(r);
    const row = { r, type, g, blocked: new Set(), movers: [], coins: [], pads: new Set(), dir: Math.random() < 0.5 ? 1 : -1, speed: 0, train: null };
    const d = Math.min(1, Math.max(0, r) / 260);
    const ground = (mid, side) => {
      const m = shadowed(new THREE.Mesh(G.tile, mid)); m.scale.x = 9; m.position.y = -0.25; m.receiveShadow = true; m.castShadow = false; g.add(m);
      for (const s of [-1, 1]) { const e = new THREE.Mesh(G.side, side); e.position.set(s * T * 9, -0.25, 0); e.receiveShadow = true; g.add(e); }
    };
    if (type === 'grass') {
      ground(r % 2 ? M.grassA : M.grassB, M.grassSide);
      // trees and rocks: decoration outside, a few blockers inside (never a full wall)
      const n = r < 3 ? 0 : Math.min(4, (Math.random() * (1.5 + d * 3)) | 0);
      const prev = rows.get(r - 1);
      for (let i = 0; i < n; i++) {
        const c = ((Math.random() * 9) | 0) - HALF;
        if (prev && prev.type === 'grass' && prev.blocked.size >= 3 && prev.blocked.has(c)) continue;
        if (prev && prev.pads.size && prev.pads.has(c) && [...prev.pads].filter((x) => !row.blocked.has(x)).length <= 1) continue;   // a lily-pad row always leads somewhere
        row.blocked.add(c);
      }
      for (let c = -10; c <= 10; c++) if (Math.abs(c) > HALF && Math.random() < 0.42) addTree(g, c, true);
      for (const c of row.blocked) Math.random() < 0.75 ? addTree(g, c) : addRock(g, c);
      if (r > 3 && Math.random() < 0.28) { const c = ((Math.random() * 9) | 0) - HALF; if (!row.blocked.has(c)) addCoin(row, c); }
    } else if (type === 'road') {
      ground(M.road, M.roadSide);
      const pr = rows.get(r - 1);
      if (pr && pr.type === 'road') for (let c = -10; c <= 10; c++) { const ds = new THREE.Mesh(G.dash, M.line); ds.position.set(at(c), 0.01, T / 2); g.add(ds); }
      row.speed = (1.4 + Math.random() * 1.6 + d * 2.8) * (A.mode === 'rush' ? 1.15 : 1);
      const truck = Math.random() < 0.3 + d * 0.2;
      const len = truck ? 1.9 : 1.0;                        // in tiles
      const gap = Math.max(len + 2.2, 7 - d * 3 + Math.random() * 3);
      const count = Math.max(1, Math.floor((WRAP * 2) / gap));
      const off = Math.random() * gap;
      const col = CAR_COLS[(Math.random() * CAR_COLS.length) | 0];
      for (let i = 0; i < count; i++) {
        const mesh = truck ? makeTruck(col) : makeCar(CAR_COLS[(Math.random() * CAR_COLS.length) | 0]);
        mesh.rotation.y = row.dir > 0 ? 0 : Math.PI;
        g.add(mesh);
        row.movers.push({ x: -WRAP + off + i * gap + (Math.random() - 0.5) * 0.8, len, mesh });
      }
      if (r > 3 && Math.random() < 0.15) addCoin(row, ((Math.random() * 9) | 0) - HALF);
    } else if (type === 'water') {
      const w = new THREE.Mesh(G.tile, M.water); w.scale.set(9, 0.5, 1); w.position.y = -0.42; w.receiveShadow = true; g.add(w);
      for (const s of [-1, 1]) { const e = new THREE.Mesh(G.side, M.waterSide); e.position.set(s * T * 9, -0.42, 0); g.add(e); }
      const fm = new THREE.Mesh(G.foam, M.foam); fm.position.set(0, -0.15, T / 2 - 0.06); g.add(fm);
      const prevW = rows.get(r - 1);
      if (prevW && prevW.type === 'water' && prevW.dir) row.dir = -prevW.dir;
      if (Math.random() < 0.22 && !(prevW && prevW.pads.size)) {
        // lily pads: still water, a few safe stepping stones
        row.speed = 0;
        const n = 2 + ((Math.random() * 3) | 0);
        while (row.pads.size < n) row.pads.add(((Math.random() * 9) | 0) - HALF);
        for (const c of row.pads) { const p = shadowed(new THREE.Mesh(G.pad, M.pad)); p.position.set(at(c), -0.12, 0); g.add(p); }
      } else {
        row.speed = (0.9 + Math.random() * 1.1 + d * 1.2) * (A.mode === 'rush' ? 1.1 : 1);
        const len = 2 + ((Math.random() * (3 - d)) | 0);
        const gap = len + 1.6 + Math.random() * (1.2 + d * 1.6);
        const count = Math.floor((WRAP * 2) / gap), off = Math.random() * gap;
        for (let i = 0; i < count; i++) { const mesh = makeLog(len); g.add(mesh); row.movers.push({ x: -WRAP + off + i * gap, len, mesh, log: true }); }
      }
    } else if (type === 'rail') {
      ground(M.rail, M.railSide);
      for (const dz of [-0.5, 0.5]) { const s = new THREE.Mesh(G.railG, M.steel); s.position.set(0, 0.06, dz); s.castShadow = true; g.add(s); }
      for (let c = -20; c <= 20; c += 2) { const sl = new THREE.Mesh(G.sleeperG, M.sleeper); sl.position.set(c, 0.02, 0); g.add(sl); }
      const post = shadowed(new THREE.Mesh(G.signal, M.dark)); post.position.set(at(HALF + 1) - 0.4, 0.9, -T / 2 + 0.25); g.add(post);
      const lamp = new THREE.Mesh(G.sigLamp, M.sigOff); lamp.position.set(post.position.x, 1.75, post.position.z + 0.05); g.add(lamp);
      row.train = { t: 2.5 + Math.random() * 4, x: 0, active: false, warn: 0, lamp, mesh: makeTrain(), dir: row.dir };
      row.train.mesh.visible = false; g.add(row.train.mesh);
    }
    root.add(g);
    rows.set(r, row);
    return row;
  }
  function addTree(g, c, deco) {
    const t = new THREE.Group();
    const tr = shadowed(new THREE.Mesh(G.trunk, M.trunk)); tr.position.y = 0.45; t.add(tr);
    const big = Math.random() < 0.5;
    const l1 = shadowed(new THREE.Mesh(G.leaf1, Math.random() < 0.5 ? M.leafA : M.leafB)); l1.position.y = 1.35; t.add(l1);
    if (big) { const l2 = shadowed(new THREE.Mesh(G.leaf2, M.leafB)); l2.position.y = 2.2; t.add(l2); }
    t.position.set(at(c) + (deco ? (Math.random() - 0.5) * 0.6 : 0), 0, deco ? (Math.random() - 0.5) * 0.4 : 0);
    t.rotation.y = (Math.random() * 4 | 0) * Math.PI / 2;
    g.add(t);
  }
  function addRock(g, c) { const m = shadowed(new THREE.Mesh(G.rock, M.rock)); m.position.set(at(c), 0.38, 0); m.rotation.y = Math.random() * 3; g.add(m); }
  function addCoin(row, c) {
    const m = new THREE.Mesh(G.coin, M.coin); m.rotation.x = Math.PI / 2; m.position.set(at(c), 0.75, 0); m.castShadow = true;
    row.g.add(m); row.coins.push({ c, m });
  }
  function wheels(grp, xs, z) { for (const x of xs) for (const s of [-1, 1]) { const w = new THREE.Mesh(G.wheel, M.black); w.rotation.x = Math.PI / 2; w.position.set(x, 0.26, s * z); grp.add(w); } }
  function makeCar(col) {
    const g = new THREE.Group(), paint = new THREE.MeshStandardMaterial({ color: col, roughness: 0.35, metalness: 0.25 });
    const b = shadowed(new THREE.Mesh(G.carBody, paint)); b.position.y = 0.6; g.add(b);
    const cab = shadowed(new THREE.Mesh(G.carCab, M.glass)); cab.position.set(-0.1, 1.1, 0); g.add(cab);
    const roof = shadowed(new THREE.Mesh(G.carCab, paint)); roof.scale.set(0.96, 0.25, 0.96); roof.position.set(-0.1, 1.38, 0); g.add(roof);
    wheels(g, [-0.55, 0.55], 0.5);
    for (const s of [-1, 1]) { const h = new THREE.Mesh(G.lampG, M.lamp); h.position.set(0.94, 0.66, s * 0.36); g.add(h); const tl = new THREE.Mesh(G.lampG, M.tail); tl.position.set(-0.94, 0.66, s * 0.36); g.add(tl); }
    return g;
  }
  function makeTruck(col) {
    const g = new THREE.Group(), paint = new THREE.MeshStandardMaterial({ color: col, roughness: 0.4, metalness: 0.2 });
    const cab = shadowed(new THREE.Mesh(G.truckCab, paint)); cab.position.set(1.35, 0.85, 0); g.add(cab);
    const win = new THREE.Mesh(G.win, M.glass); win.scale.set(1.6, 1.2, 1); win.rotation.y = Math.PI / 2; win.position.set(1.91, 1.05, 0); g.add(win);
    const box = shadowed(new THREE.Mesh(G.truckBox, M.white)); box.position.set(-0.55, 1.0, 0); g.add(box);
    wheels(g, [-1.4, -0.4, 1.35], 0.55);
    for (const s of [-1, 1]) { const h = new THREE.Mesh(G.lampG, M.lamp); h.position.set(1.91, 0.55, s * 0.4); g.add(h); }
    return g;
  }
  function makeLog(len) {
    const g = new THREE.Group();
    const L = len * T - 0.3;
    const m = shadowed(new THREE.Mesh(G.logG, M.log)); m.scale.y = L; m.rotation.z = Math.PI / 2; m.position.y = -0.05; g.add(m);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(G.logEndG, M.logEnd); e.rotation.y = s * Math.PI / 2; e.position.set(s * L / 2 + s * 0.005, -0.05, 0); g.add(e); }
    return g;
  }
  function makeTrain() {
    const g = new THREE.Group();
    const cols = [0xdc2626, 0x2563eb, 0xf59e0b];
    const paint = new THREE.MeshStandardMaterial({ color: cols[(Math.random() * cols.length) | 0], roughness: 0.4, metalness: 0.3 });
    for (let i = 0; i < 5; i++) {
      const c = shadowed(new THREE.Mesh(G.trainCar, i === 0 ? paint : M.white)); c.position.set(-i * 3.9, 1.0, 0); g.add(c);
      for (let k = -1; k <= 1; k++) for (const s of [-1, 1]) { const w = new THREE.Mesh(G.win, M.glass); w.position.set(-i * 3.9 + k * 1.1, 1.3, s * 0.735); g.add(w); }
    }
    const nose = shadowed(new THREE.Mesh(G.trainNose, paint)); nose.position.set(2.2, 0.85, 0); g.add(nose);
    const lamp = new THREE.Mesh(G.lampG, M.lamp); lamp.scale.set(2, 2, 2); lamp.position.set(2.8, 0.95, 0); g.add(lamp);
    return g;
  }

  // ── the hopper (a chunky little fox) ──
  function makeHopper() {
    const RB = V.RoundedBoxGeometry, g = new THREE.Group(), body = new THREE.Group();
    const b = shadowed(new THREE.Mesh(new RB(0.95, 0.85, 1.05, 3, 0.2), M.fur)); b.position.y = 0.45; body.add(b);
    const belly = new THREE.Mesh(new RB(0.62, 0.5, 0.1, 2, 0.05), M.belly); belly.position.set(0, 0.36, -0.53); body.add(belly);
    const head = shadowed(new THREE.Mesh(new RB(0.8, 0.62, 0.7, 3, 0.18), M.fur)); head.position.set(0, 1.05, -0.12); body.add(head);
    const snout = new THREE.Mesh(new RB(0.42, 0.28, 0.3, 2, 0.08), M.belly); snout.position.set(0, 0.95, -0.55); body.add(snout);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), M.nose); nose.position.set(0, 1.02, -0.71); body.add(nose);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), M.black); eye.position.set(s * 0.2, 1.17, -0.46); body.add(eye);
      const ear = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.32, 4), M.fur)); ear.position.set(s * 0.25, 1.5, -0.1); ear.rotation.y = Math.PI / 4; body.add(ear);
      const foot = new THREE.Mesh(new RB(0.22, 0.12, 0.3, 1, 0.04), M.nose); foot.position.set(s * 0.25, 0.06, -0.15); body.add(foot);
    }
    const tail = shadowed(new THREE.Mesh(new RB(0.3, 0.3, 0.6, 2, 0.12), M.fur)); tail.position.set(0, 0.6, 0.62); tail.rotation.x = -0.5; body.add(tail);
    const tip = new THREE.Mesh(new RB(0.22, 0.22, 0.22, 2, 0.08), M.belly); tip.position.set(0, 0.78, 0.9); body.add(tip);
    g.add(body); g.userData.body = body;
    return g;
  }

  // ── particles (small cubes) ──
  function burst(x, y, z, mat, n, sp) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(G.part, mat); m.position.set(x, y, z); root.add(m);
      parts.push({ m, vx: (Math.random() - 0.5) * sp, vy: Math.random() * sp * 0.9 + 2, vz: (Math.random() - 0.5) * sp, life: 0.8 + Math.random() * 0.4 });
    }
  }
  // train horn: two slightly detuned saw tones (follows the site's mute switch)
  let ac = null;
  function horn() {
    try { if (JSON.parse(localStorage.getItem('nk_muted') || 'false')) return; } catch (_) {}
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const t = ac.currentTime, f = new BiquadFilterNode(ac, { type: 'lowpass', frequency: 1400 }), g = ac.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.05); g.gain.setValueAtTime(0.07, t + 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
      f.connect(g); g.connect(ac.destination);
      for (const hz of [311, 370]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz; o.connect(f); o.start(t); o.stop(t + 1.05); }
    } catch (_) {}
  }
  function updateParts(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.life -= dt; p.vy -= 18 * dt;
      p.m.position.x += p.vx * dt; p.m.position.y = Math.max(0.05, p.m.position.y + p.vy * dt); p.m.position.z += p.vz * dt;
      p.m.scale.setScalar(Math.max(0.01, p.life));
      if (p.life <= 0) { root.remove(p.m); parts.splice(i, 1); }
    }
  }

  // ── run lifecycle ──
  function clearWorld() {
    for (const r of rows.values()) root.remove(r.g);
    rows.clear(); plan = []; genRow = -8;
    for (const p of parts) root.remove(p.m); parts.length = 0;
  }
  function ensureRows() {
    while (genRow < pl.row + 22) makeRow(genRow++);
    for (const [k, r] of rows) if (k < Math.min(pl.row, camRow) - 10) { root.remove(r.g); rows.delete(k); }
  }
  function resetRun() {
    if (!V) return;
    clearWorld();
    pl = { col: 0, row: 0, hop: null, ride: null, mesh: pl ? pl.mesh : makeHopper(), face: 0, lastRail: -9 };
    if (!pl.mesh.parent) root.add(pl.mesh);
    pl.mesh.position.set(0, 0, 0); pl.mesh.rotation.set(0, 0, 0); pl.mesh.scale.set(1, 1, 1); pl.mesh.visible = true;
    pl.mesh.userData.body.scale.set(1, 1, 1);
    hintEl.style.display = 'none'; dangerEl.style.opacity = 0;
    camRow = 0; camCol = 0; started = false; maxRow = 0; coins = 0; rivers = 0; score = 0; dead = null; nextMove = null;
    ensureRows();
  }
  A.onStart = () => { resetRun(); hintEl.style.display = ''; };
  A.onMenu = () => { renderSkins(); hintEl.style.display = 'none'; dangerEl.style.opacity = 0; if (V && !pl) resetRun(); };
  A.liveScore = () => ({ score: Math.floor(score), text: `Row ${maxRow} · quit` });

  // ── input ──
  const DIRS = { up: [0, 1, 0], down: [0, -1, Math.PI], left: [-1, 0, Math.PI / 2], right: [1, 0, -Math.PI / 2] };
  function queue(d) { if (A.state !== 'playing' || dead) return; if (pl.hop) nextMove = d; else tryHop(d); }
  A.onKey = (k) => {
    if (k === 'ArrowUp' || k === 'w' || k === 'z' || k === ' ') queue('up');
    else if (k === 'ArrowDown' || k === 's') queue('down');
    else if (k === 'ArrowLeft' || k === 'a' || k === 'q') queue('left');
    else if (k === 'ArrowRight' || k === 'd') queue('right');
  };
  A.onTap = () => queue('up');
  A.onSwipe = (d) => queue(d);

  function tryHop(d) {
    const [dc, dr, face] = DIRS[d];
    const cur = rows.get(pl.row);
    const tr = pl.row + dr, trow = rows.get(tr);
    if (!trow) return;
    let tc = trow.type === 'water' && trow.speed > 0 ? pl.col + dc : Math.round(pl.col) + dc;
    pl.face = face;
    void cur;
    if (Math.abs(tc) > HALF + 0.45 || (trow.type === 'grass' && trow.blocked.has(Math.round(tc))) || (dr < 0 && tr < camRow - 6)) {
      // blocked: a little bump in place
      pl.hop = { c0: pl.col, r0: pl.row, c1: pl.col, r1: pl.row, t: 0, bump: true };
      A.sfx('bounce');
      return;
    }
    if (trow.type !== 'water') tc = Math.max(-HALF, Math.min(HALF, tc));
    pl.hop = { c0: pl.col, r0: pl.row, c1: tc, r1: tr, t: 0 };
    pl.ride = null;
    if (!started) hintEl.style.display = 'none';
    started = true;
    A.sfx('jump');
  }

  function land() {
    const h = pl.hop; pl.hop = null;
    if (h.bump) return;
    pl.col = h.c1; pl.row = h.r1;
    const row = rows.get(pl.row);
    if (pl.row > maxRow) {
      maxRow = pl.row;
      if (maxRow === 25) A.unlock('r25'); if (maxRow === 100) A.unlock('r100'); if (maxRow === 250) A.unlock('r250'); if (maxRow === 500) A.unlock('r500');
      if (maxRow === 100 && A.mode === 'rush') A.unlock('rush100');
    }
    // the train you just crossed
    const prev = rows.get(h.r0);
    if (prev && prev.type === 'rail' && prev.train.active && h.r1 > h.r0) {
      const tx = prev.train.x, front = tx + prev.train.dir * 2.8 / T, dist = (pl.col - front) * prev.train.dir;
      const speedT = 26;
      if (dist > 0 && dist / speedT < 0.5) A.unlock('train');
    }
    if (row.type === 'water') {
      if (row.speed === 0) {
        if (row.pads.has(Math.round(pl.col))) { pl.col = Math.round(pl.col); }
        else return die('splash');
      } else {
        const log = row.movers.find((m) => Math.abs(m.x - pl.col) < m.len / 2 + 0.2);
        if (!log) return die('splash');
        pl.ride = log;
        // keep the hopper on the log
        pl.col = Math.max(log.x - log.len / 2 + 0.45, Math.min(log.x + log.len / 2 - 0.45, pl.col));
        const prevRow = rows.get(h.r0);
        if (!prevRow || prevRow.type !== 'water') row.enteredRiver = true;
      }
      A.sfx('step');
    } else {
      // left a river behind? count it
      const pr = rows.get(h.r0);
      if (pr && pr.type === 'water' && h.r1 > h.r0) { rivers++; if (rivers === 5) A.unlock('log'); }
    }
    // coins
    for (const cn of row.coins) {
      if (!cn.got && cn.c === Math.round(pl.col)) {
        cn.got = true; cn.m.visible = false; coins++;
        A.sfx('coin'); burst(at(cn.c), 0.8, 0, M.coin, 8, 4);
        if (coins === 10) A.unlock('coins10'); if (coins === 50) A.unlock('coins50');
      }
    }
    if (nextMove) { const d = nextMove; nextMove = null; tryHop(d); }
  }

  function die(how) {
    if (dead) return;
    dead = { how, t: 0 };
    pl.ride = null;
    const p = pl.mesh.position;
    if (how === 'squash') { A.sfx('hurt'); A.shake(8); burst(p.x, 0.5, p.z, M.fur, 14, 6); }
    else if (how === 'splash') { A.sfx('lose'); burst(p.x, 0.1, p.z, M.foam, 18, 5); }
    else if (how === 'train') { A.sfx('explode'); A.shake(14); burst(p.x, 0.8, p.z, M.fur, 20, 10); }
    else if (how === 'swept') { A.sfx('lose'); burst(p.x, 0.1, p.z, M.foam, 12, 4); }
    else { A.sfx('lose'); }
    setTimeout(() => {
      if (A.state !== 'playing') return;
      score = maxRow + coins * 5;
      const s = Math.floor(score);
      const newSkin = SKINS.find((k) => k.row > store.bestRow && k.row <= maxRow);
      if (maxRow > store.bestRow) { store.bestRow = maxRow; saveStore(); }
      if (newSkin) setTimeout(() => A.toast(`🎉 New hopper unlocked: ${newSkin.name}!`), 1200);
      const why = { squash: 'Squashed by traffic', splash: 'Fell in the river', train: 'Hit by a train', swept: 'Swept away', caught: 'Too slow!' }[how] || 'Game over';
      A.gameOver({
        score: s, title: why, text: `Row ${maxRow} · ${coins} coins${A.mode === 'rush' ? ' · Rush' : ''}`,
        stats: [['Furthest row', maxRow], ['Coins', coins], ['Rivers crossed', rivers], ['Mode', A.mode === 'rush' ? 'Rush' : 'Classic']],
      });
    }, 900);
  }

  // ── update ──
  function update(dt) {
    if (!V || !pl) return;
    const rush = A.mode === 'rush';
    // movers
    for (const row of rows.values()) {
      for (const m of row.movers) {
        m.x += row.speed * row.dir * dt;
        if (m.x > WRAP + m.len) m.x -= WRAP * 2 + m.len * 2; else if (m.x < -WRAP - m.len) m.x += WRAP * 2 + m.len * 2;
        m.mesh.position.x = at(m.x);
        if (m.log) m.mesh.position.y = Math.sin(A.time * 2 + m.x) * 0.04;
      }
      for (const cn of row.coins) if (!cn.got) cn.m.rotation.z += dt * 3;
      const tn = row.train;
      if (tn) {
        if (!tn.active) {
          tn.t -= dt;
          tn.warn = tn.t < 1.4 ? 1 : 0;
          if (tn.t <= 0) { tn.active = true; tn.x = -tn.dir * (WRAP + 6); tn.mesh.visible = true; tn.mesh.rotation.y = tn.dir > 0 ? 0 : Math.PI; if (Math.abs(row.r - pl.row) < 8) horn(); }
        } else {
          tn.x += tn.dir * 26 * dt;
          tn.mesh.position.x = at(tn.x);
          if (tn.x * tn.dir > WRAP + 22) { tn.active = false; tn.mesh.visible = false; tn.t = 3 + Math.random() * 5; }
        }
        tn.lamp.material = (tn.warn || tn.active) && Math.sin(A.time * 14) > 0 ? M.sigOn : M.sigOff;
      }
    }
    updateParts(dt);
    if (M.water.normalMap) { M.water.normalMap.offset.x += dt * 0.03; M.water.normalMap.offset.y += dt * 0.012; }
    if (dead) {
      dead.t += dt;
      const b = pl.mesh.userData.body;
      if (dead.how === 'squash') { b.scale.y = Math.max(0.12, b.scale.y - dt * 10); b.scale.x = b.scale.z = Math.min(1.5, b.scale.x + dt * 5); }
      else if (dead.how === 'splash' || dead.how === 'swept') { pl.mesh.position.y -= dt * 3; }
      else if (dead.how === 'train') { pl.mesh.position.y += dt * 8; pl.mesh.rotation.z += dt * 12; pl.mesh.position.x += dt * 20 * (dead.dir || 1); }
      else if (dead.how === 'caught') { pl.mesh.position.y -= dt * 2; }
      return;
    }
    // hop
    if (pl.hop) {
      const h = pl.hop; h.t += dt / HOP;
      if (h.t >= 1) { land(); if (dead) return; }
    } else if (pl.ride) {
      pl.col += (rows.get(pl.row).speed * rows.get(pl.row).dir) * dt;
      if (Math.abs(pl.col) > HALF + 0.6) return die('swept');
    }
    // hazards on the current row (while hopping, the row you are mostly in)
    const hr = pl.hop && !pl.hop.bump ? (pl.hop.t < 0.5 ? pl.hop.r0 : pl.hop.r1) : pl.row;
    const hc = pl.hop && !pl.hop.bump ? pl.hop.c0 + (pl.hop.c1 - pl.hop.c0) * pl.hop.t : pl.col;
    const row = rows.get(hr);
    if (row && row.type === 'road') {
      for (const m of row.movers) if (Math.abs(m.x - hc) < m.len * 0.5 + 0.33) return die('squash');
    } else if (row && row.type === 'rail' && row.train.active) {
      const tn = row.train; const back = tn.x - tn.dir * 19.5 / T, front = tn.x + tn.dir * 2.8 / T;
      if (hc > Math.min(back, front) - 0.4 && hc < Math.max(back, front) + 0.4) { die('train'); dead.dir = tn.dir; return; }
    }
    // score
    score = maxRow + coins * 5;
    // the world creeps forward; fall off the bottom and you're caught
    if (started) camRow += (rush ? 0.7 + Math.min(1.1, maxRow * 0.006) : 0.32 + Math.min(0.8, maxRow * 0.0035)) * dt;
    camRow = Math.max(camRow, camRow + (pl.row - 2.5 - camRow) * Math.min(1, dt * 3));
    dangerEl.style.opacity = Math.max(0, Math.min(1, (camRow - 2.8 - pl.row) / 2.4)).toFixed(2);
    if (pl.row < camRow - 5.2) { dangerEl.style.opacity = 0; return die('caught'); }
    ensureRows();
    A.hud(`<span class="nk-h"><span>Score</span><b>${Math.floor(score)}</b></span><span class="nk-h"><span>Row</span><b>${maxRow}</b></span><span class="nk-h"><span>🪙</span><b>${coins}</b></span>`);
  }

  // ── render ──
  const look = new THREE.Vector3();
  function render(ctx, dt) {
    if (!V || !V.ready) return;
    if (!pl) resetRun();
    // the hopper
    let x = at(pl.col), z = zr(pl.row), y = 0;
    if (pl.hop) {
      const h = pl.hop, k = Math.min(1, h.t);
      if (h.bump) { x = at(h.c0) - Math.sin(k * Math.PI) * 0.25 * Math.sin(pl.face); z = zr(h.r0) - Math.sin(k * Math.PI) * 0.25 * Math.cos(pl.face); y = Math.sin(k * Math.PI) * 0.25; }
      else { x = at(h.c0 + (h.c1 - h.c0) * k); z = zr(h.r0 + (h.r1 - h.r0) * k); y = Math.sin(k * Math.PI) * 0.9; }
      const b = pl.mesh.userData.body; b.scale.set(1 - Math.sin(k * Math.PI) * 0.1, 1 + Math.sin(k * Math.PI) * 0.2, 1 - Math.sin(k * Math.PI) * 0.1);
    } else if (!dead) { const b = pl.mesh.userData.body; b.scale.y += (1 - b.scale.y) * Math.min(1, dt * 18); b.scale.x += (1 - b.scale.x) * Math.min(1, dt * 18); b.scale.z = b.scale.x; }
    const row = rows.get(pl.row);
    if (!dead) {
      if (row && row.type === 'water' && !pl.hop) y = row.speed ? 0.36 + Math.sin(A.time * 2 + pl.ride.x) * 0.04 : -0.06;
      pl.mesh.position.set(x, y, z);
      pl.mesh.rotation.y += ((pl.face) - pl.mesh.rotation.y) * Math.min(1, dt * 20);
    }
    // camera: angled from behind-right, following the hopper (further back on tall phone screens)
    const aspect = V.camera.aspect || 1.6;
    const k = aspect < 1 ? 1.25 + (1 - aspect) * 0.9 : 1.42;
    camCol += (pl.col * 0.5 - camCol) * Math.min(1, dt * 3);
    look.set(at(camCol), 0, zr(camRow + (aspect < 1 ? 2.4 : 3.2)));
    V.camera.fov = aspect < 1 ? 50 : 38; V.camera.updateProjectionMatrix();
    V.camera.position.set(look.x + 3.6 * k, 14 * k, look.z + 12 * k);
    V.camera.lookAt(look);
    V.sun.position.set(look.x - 8, 22, look.z + 10); V.sun.target.position.copy(look); V.sun.target.updateMatrixWorld();
    if (A.state === 'menu') { V.camera.position.x += Math.sin(performance.now() / 4000) * 2; V.camera.lookAt(look); }
    V.render(dt);
  }

  // ── 3D setup ──
  NK3D.setup(A, {
    hdr: 'kiara_1_dawn', bg: false, bgColor: 0x9fdcff, exposure: 0.72,
    sun: 2.4, sunDir: [-0.4, 1, 0.45], sunColor: 0xfff1dc, hemi: 0.3, hemiSky: 0xd8efff, hemiGround: 0x5a7a3a,
    camera: { fov: 38, fit: () => {} }, fog: [0x9fdcff, 46, 95],
  }).then((v) => {
    V = v; root = new THREE.Group(); V.scene.add(root);
    buildShared();
    applySkin(); renderSkins();
    V.camera.far = 220; V.camera.updateProjectionMatrix();
    const S = V.sun.shadow.camera; S.left = S.bottom = -26; S.right = S.top = 26; S.near = 1; S.far = 80; S.updateProjectionMatrix();
    resetRun();
    window.__rh = { get pl() { return pl; }, rows, step: (n) => { for (let i = 0; i < n && A.state === 'playing'; i++) update(1 / 60); }, queue };
  }).catch((e) => console.error('3D init failed', e));

  renderSkins();
  A.run(update, render);
})();
