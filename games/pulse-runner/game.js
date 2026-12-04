/* Pulse Runner — endless runner: double jump, slide, biomes, power-ups, missions, coin shop skins. Real-time 3D (NK3D). */
import NK3D from '../nk3d.js';
(function () {
  'use strict';
  const W = 960, H = 480, GROUND = 400;
  const SKINS = [
    { id: 'pulse', name: 'Pulse', cost: 0, body: '#22d3ee', trail: '#22d3ee' },
    { id: 'ember', name: 'Ember', cost: 150, body: '#fb923c', trail: '#f87171' },
    { id: 'venom', name: 'Venom', cost: 300, body: '#4ade80', trail: '#a3e635' },
    { id: 'royal', name: 'Royal', cost: 600, body: '#c084fc', trail: '#f472b6' },
    { id: 'gold', name: 'Midas', cost: 1200, body: '#fde047', trail: '#fbbf24' },
    { id: 'prism', name: 'Prism', cost: 2500, body: 'rainbow', trail: 'rainbow' },
  ];
  const BIOMES = [
    { name: 'Neon City', sky: ['#0b1026', '#1e1b4b'], ground: '#312e81', line: '#22d3ee', accent: '#f472b6' },
    { name: 'Toxic Wastes', sky: ['#04130b', '#14532d'], ground: '#166534', line: '#a3e635', accent: '#fde047' },
    { name: 'Lava Core', sky: ['#1c0505', '#7c2d12'], ground: '#7f1d1d', line: '#fb923c', accent: '#fde047' },
    { name: 'Frost Grid', sky: ['#020c1b', '#0c4a6e'], ground: '#075985', line: '#e0f2fe', accent: '#38bdf8' },
    { name: 'Void', sky: ['#000', '#2e1065'], ground: '#1e1b4b', line: '#c084fc', accent: '#f472b6' },
  ];
  const MISSION_POOL = [
    { id: 'coins', txt: (n) => `Collect ${n} coins in a run`, n: [30, 60, 100] },
    { id: 'dist', txt: (n) => `Run ${n} m`, n: [800, 1500, 3000] },
    { id: 'jumps', txt: (n) => `Double jump ${n} times`, n: [10, 25, 40] },
    { id: 'slides', txt: (n) => `Slide under ${n} barriers`, n: [5, 12, 20] },
    { id: 'powers', txt: (n) => `Grab ${n} power-ups`, n: [2, 4, 7] },
    { id: 'drones', txt: (n) => `Stomp ${n} drones`, n: [2, 5, 10] },
  ];

  const A = NKArcade.create({
    three: true,
    id: 'pulse-runner',
    collection: 'pulse_runner_leaderboard',
    title: 'Pulse Runner',
    tagline: 'Endless neon runner. Jump, slide, stomp — through five biomes that keep getting faster.',
    width: W, height: H,
    accent: '#22d3ee', accent2: '#f472b6',
    unit: (s) => Number(s).toLocaleString() + ' pts',
    xpFromScore: (s) => s / 120,
    controls: 'Space / ↑ / W = jump (twice = double jump) · ↓ / S = slide · Touch: right side jump, left side slide',
    howTo: [
      'You run automatically. <b>Jump</b> over spikes and pits, <b>double jump</b> in mid-air, <b>slide</b> under barriers.',
      'Land on top of a <b>drone</b> to stomp it for bonus points (and a free bounce).',
      'Power-ups: <b>Magnet</b> pulls coins, <b>Shield</b> absorbs one hit, <b>×2</b> doubles points, <b>Jet</b> flies you over everything.',
      'Every 1,000 m you enter a new <b>biome</b> and the speed goes up.',
      'Finish the 3 <b>missions</b> each run for big bonuses. Coins are banked — spend them on <b>skins</b> in the menu.',
    ],
    achievements: [
      { id: 'm500', name: 'Warmed Up', desc: 'Run 500 m.' },
      { id: 'm2000', name: 'Marathoner', desc: 'Run 2,000 m.' },
      { id: 'm5000', name: 'Unstoppable', desc: 'Run 5,000 m.' },
      { id: 'biome5', name: 'World Tour', desc: 'Reach the Void biome.' },
      { id: 'coins100', name: 'Coin Magnet', desc: '100 coins in a run.' },
      { id: 'stomp10', name: 'Drone Stomper', desc: 'Stomp 10 drones in a run.' },
      { id: 'mission3', name: 'Mission Complete', desc: 'Finish all 3 missions in one run.' },
      { id: 'skin', name: 'Fresh Fit', desc: 'Buy a skin.' },
      { id: 'prism', name: 'Prismatic', desc: 'Own the Prism skin.' },
      { id: 'veteran', name: 'Veteran', desc: 'Play 10 runs.' },
    ],
  });
  const { particles: P, floaters: F } = A;

  function bank() { try { return JSON.parse(localStorage.getItem('nk_pr_bank') || '{"coins":0,"owned":["pulse"],"skin":"pulse"}'); } catch (_) { return { coins: 0, owned: ['pulse'], skin: 'pulse' }; } }
  function saveBank(b) { try { localStorage.setItem('nk_pr_bank', JSON.stringify(b)); } catch (_) {} }
  // Coins and owned skins live on the score server; the local bank is only a display copy.
  function applyWallet(d) {
    if (!d || typeof d.coins !== 'number') return;
    const b = bank(); b.coins = d.coins; b.owned = Array.isArray(d.items) ? d.items : ['pulse'];
    if (!b.owned.includes(b.skin)) b.skin = 'pulse';
    saveBank(b);
  }
  async function syncBank() {
    if (!window.NKWallet) return;
    const extra = {};
    if (!localStorage.getItem('nk_pr_legacy_sent')) { const b = bank(); extra.legacy = { coins: b.coins, data: b.owned }; }
    const d = await NKWallet.call('pulse', 'wallet', extra);
    if (d && d.ok) { localStorage.setItem('nk_pr_legacy_sent', '1'); applyWallet(d); if (A.state === 'menu') renderShop(); }
  }
  async function creditRun(opts) {
    if (!window.NKWallet || !window.NKScores || !coinCount) return;
    const token = await NKScores.ticket('pulse_runner'); if (!token) return;
    applyWallet(await NKWallet.call('pulse', 'earn', { token, coins: coinCount }, opts));
  }
  syncBank();

  function renderShop() {
    const b = bank();
    A.menuExtra.innerHTML = `<span class="nk-label">Skins · 🪙 ${b.coins} banked</span>
      <div class="nk-mode-row">${SKINS.map((s) => {
        const own = b.owned.includes(s.id), sel = b.skin === s.id;
        const sw = s.body === 'rainbow' ? 'linear-gradient(90deg,#f87171,#fde047,#4ade80,#38bdf8,#c084fc)' : s.body;
        return `<button class="nk-mode ${sel ? 'active' : ''}" data-skin="${s.id}"><b><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${sw};margin-right:5px"></i>${s.name}</b><small>${own ? (sel ? 'Equipped' : 'Owned — equip') : '🪙 ' + s.cost}</small></button>`;
      }).join('')}</div>`;
    A.menuExtra.querySelectorAll('[data-skin]').forEach((el) => el.addEventListener('click', () => {
      const bb = bank(); const s = SKINS.find((x) => x.id === el.dataset.skin);
      if (bb.owned.includes(s.id)) { bb.skin = s.id; A.sfx('click'); saveBank(bb); renderShop(); return; }
      if (bb.coins < s.cost) { A.sfx('hurt'); A.toast('Not enough coins — run more!'); return; }
      if (!window.NKWallet) { A.toast('Shop needs a connection.'); return; }
      NKWallet.call('pulse', 'buy', { id: s.id }).then((d) => {
        if (d && d.ok) { applyWallet(d); const b2 = bank(); b2.skin = s.id; saveBank(b2); A.sfx('coin'); A.unlock('skin'); if (s.id === 'prism') A.unlock('prism'); }
        else { A.sfx('hurt'); A.toast(d && d.error === 'not enough coins' ? 'Not enough coins — run more!' : 'Could not reach the server.'); applyWallet(d); }
        renderShop();
      });
    }));
  }
  A.onMenu = renderShop;

  let pl, obs, coins, powers, speed, dist, coinCount, score, biome, biomeT, effects, mission, stats, spawnX, alive, bgOff, skin, deathT;

  A.onStart = function () {
    pl = { x: 160, y: GROUND, vy: 0, w: 28, h: 44, onGround: true, jumps: 0, slide: 0, rot: 0 };
    obs = []; coins = []; powers = [];
    speed = 380; dist = 0; coinCount = 0; score = 0; biome = 0; biomeT = 2; spawnX = W + 200; alive = true; bgOff = 0;
    effects = { magnet: 0, shield: 0, double: 0, jet: 0 };
    stats = { coins: 0, dist: 0, jumps: 0, slides: 0, powers: 0, drones: 0 };
    const pool = MISSION_POOL.slice().sort(() => Math.random() - 0.5).slice(0, 3);
    mission = pool.map((m) => { const n = m.n[(Math.random() * m.n.length) | 0]; return { id: m.id, n, txt: m.txt(n), done: false }; });
    const b = bank(); skin = SKINS.find((s) => s.id === b.skin) || SKINS[0];
  };

  function jump() {
    if (!alive) return;
    if (effects.jet > 0) return;
    if (pl.onGround) { pl.vy = -720; pl.onGround = false; pl.jumps = 1; pl.slide = 0; A.sfx('jump'); }
    else if (pl.jumps < 2) { pl.vy = -640; pl.jumps = 2; stats.jumps++; A.sfx('jump'); P.emit(pl.x, pl.y, { n: 12, color: skinTrail(), speed: 150 }); }
  }
  function slide() {
    if (!alive) return;
    if (!pl.onGround) { pl.vy = Math.max(pl.vy, 900); }
    pl.slide = 0.55; A.sfx('step');
  }
  A.onKey = function (k) {
    if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'jump') jump();
    if (k === 'ArrowDown' || k === 's' || k === 'slide') slide();
  };
  A.tapOnDown = true;
  A.onTap = (x) => { if (x < W * 0.35) slide(); else jump(); };
  A.onSwipe = (d) => { if (d === 'down') slide(); };
  A.touchButtons([{ side: 'left', buttons: [{ key: 'slide', label: '▼', cls: 'wide' }] }, { side: 'right', buttons: [{ key: 'jump', label: '▲', cls: 'wide' }] }]);

  function skinCol(t) {
    if (skin.body === 'rainbow') return `hsl(${(t * 200) % 360},90%,60%)`;
    return skin.body;
  }
  function skinTrail() { return skin.trail === 'rainbow' ? ['#f87171', '#fde047', '#4ade80', '#38bdf8', '#c084fc'] : [skin.trail, '#fff']; }

  function spawnChunk() {
    const lvl = Math.min(10, dist / 600);
    const r = Math.random();
    let x = spawnX;
    if (r < 0.22) { obs.push({ type: 'spike', x, y: GROUND - 26, w: 30 + (Math.random() < lvl / 12 ? 30 : 0), h: 26 }); x += 60; }
    else if (r < 0.38) { obs.push({ type: 'bar', x, y: GROUND - 120, w: 50, h: 82 }); x += 50; }
    else if (r < 0.52) { const w = 90 + lvl * 10 + Math.random() * 40; obs.push({ type: 'pit', x, y: GROUND, w, h: 200 }); for (let i = 0; i < 4; i++) coins.push({ x: x + w * (i + 0.5) / 4, y: GROUND - 120 - Math.sin((i + 0.5) / 4 * Math.PI) * 50 }); x += w; }
    else if (r < 0.65) { obs.push({ type: 'block', x, y: GROUND - 60, w: 60, h: 60 }); for (let i = 0; i < 3; i++) coins.push({ x: x + 10 + i * 20, y: GROUND - 90 }); x += 60; }
    else if (r < 0.78 && dist > 300) { obs.push({ type: 'drone', x: x + 30, y: GROUND - 70 - Math.random() * 60, w: 36, h: 24, by: 0, ph: Math.random() * 6 }); x += 60; }
    else if (r < 0.88 && dist > 800) { obs.push({ type: 'saw', x: x + 30, y: GROUND - 30, w: 44, h: 44, ph: 0, range: 80 + Math.random() * 60 }); x += 70; }
    else { for (let i = 0; i < 6; i++) coins.push({ x: x + i * 34, y: GROUND - 40 - (Math.random() < 0.5 ? 0 : 60) }); x += 200; }
    if (Math.random() < 0.08) powers.push({ x: x + 100, y: GROUND - 150, type: ['magnet', 'shield', 'double', 'jet'][(Math.random() * 4) | 0] });
    spawnX = x + 220 + Math.random() * 200 - Math.min(120, lvl * 10);
  }

  function die() {
    if (!alive) return;
    if (effects.shield > 0) { effects.shield = 0; A.sfx('hit'); A.shake(8); F.add(pl.x, pl.y - 60, 'SHIELD BROKE', '#38bdf8'); pl.inv = 1; return; }
    if (pl.inv > 0) return;
    alive = false;
    A.sfx('explode'); A.shake(14);
    P.emit(pl.x, pl.y - pl.h / 2, { n: 60, color: skinTrail(), speed: 350, life: 1 });
    const b = bank(); b.coins += coinCount; saveBank(b); creditRun();
    const done = mission.filter((m) => m.done).length;
    A.gameOver({
      score: Math.floor(score), title: 'Wiped out',
      text: `${Math.floor(dist)} m · ${BIOMES[biome % BIOMES.length].name}`,
      stats: [['Distance', Math.floor(dist) + ' m'], ['Coins', coinCount], ['Biome', BIOMES[biome % BIOMES.length].name], ['Missions', done + '/3'], ['Drones stomped', stats.drones], ['Bank', '🪙 ' + b.coins]],
    });
  }

  function rectHit(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }

  function update(dt) {
    if (!alive) return;
    for (const k in effects) if (effects[k] > 0) effects[k] -= dt;
    if (pl.inv > 0) pl.inv -= dt;
    speed = Math.min(900, 380 + dist * 0.06 + biome * 30);
    const mv = speed * dt;
    dist += mv / 10; stats.dist = dist;
    score += mv / 10 * (effects.double > 0 ? 2 : 1);
    bgOff += mv;
    const nb = Math.floor(dist / 1000);
    if (nb > biome) { biome = nb; biomeT = 2.5; A.sfx('levelup'); if (biome >= 4) A.unlock('biome5'); }
    if (biomeT > 0) biomeT -= dt;
    if (dist >= 500) A.unlock('m500'); if (dist >= 2000) A.unlock('m2000'); if (dist >= 5000) A.unlock('m5000');

    // player physics
    const prevBottom = pl.y;
    if (effects.jet > 0) { pl.y += (GROUND - 220 - pl.y) * Math.min(1, dt * 4); pl.vy = 0; pl.onGround = false; pl.jumps = 2; }
    else {
      pl.vy += (A.down('ArrowDown', 's') && !pl.onGround ? 3200 : 2100) * dt;
      pl.y += pl.vy * dt;
    }
    const overPit = obs.some((o) => o.type === 'pit' && pl.x - 8 > o.x && pl.x + 8 < o.x + o.w);
    if (!overPit && pl.y >= GROUND && effects.jet <= 0) {
      if (!pl.onGround) { P.emit(pl.x, GROUND, { n: 6, color: '#fff8', speed: 80, angle: -Math.PI / 2, spread: 2 }); }
      pl.y = GROUND; pl.vy = 0; pl.onGround = true; pl.jumps = 0;
    } else if (pl.y < GROUND || overPit) pl.onGround = false;
    if (pl.y > H + 60) { pl.inv = 0; effects.shield = 0; die(); return; }
    if (pl.slide > 0) pl.slide -= dt;
    const sliding = pl.slide > 0 && pl.onGround;
    const ph = sliding ? 22 : pl.h;
    const box = { x: pl.x - pl.w / 2 + 4, y: pl.y - ph + 2, w: pl.w - 8, h: ph - 4 };
    pl.rot = pl.onGround ? 0 : pl.rot + dt * 10;
    if (A.time % 0.03 < dt) P.emit(pl.x - 12, pl.y - ph / 2, { n: 1, color: skinTrail(), speed: 30, life: 0.35, angle: Math.PI, spread: 0.6 });

    // world scroll
    spawnX -= mv;
    while (spawnX < W + 400) spawnChunk();
    for (let i = obs.length - 1; i >= 0; i--) {
      const o = obs[i];
      o.x -= mv;
      if (o.type === 'drone') { o.ph += dt * 3; o.by = Math.sin(o.ph) * 20; }
      if (o.type === 'saw') o.ph += dt * 2.5;
      if (o.x + o.w < -100) { obs.splice(i, 1); continue; }
      if (effects.jet > 0 || o.type === 'pit') continue;
      let r = { x: o.x, y: o.y, w: o.w, h: o.h };
      if (o.type === 'drone') r = { x: o.x - o.w / 2, y: o.y + o.by - o.h / 2, w: o.w, h: o.h };
      if (o.type === 'saw') { const sy = o.y - Math.abs(Math.sin(o.ph)) * o.range; r = { x: o.x - 18, y: sy - 18, w: 36, h: 36 }; }
      if (o.type === 'bar' && !o.counted && o.x + o.w < pl.x && sliding) { o.counted = true; stats.slides++; score += 25; F.add(pl.x, pl.y - 50, 'SLIDE +25', '#a3e635', 13); }
      if (!rectHit(box, r)) continue;
      if (o.type === 'drone' && pl.vy > 0 && prevBottom <= r.y + 12) {
        obs.splice(i, 1); pl.vy = -620; pl.jumps = 1; stats.drones++;
        score += 100 * (effects.double > 0 ? 2 : 1); A.sfx('hit');
        F.add(o.x, r.y, 'STOMP +100', '#fde047', 16);
        P.emit(o.x, r.y, { n: 20, color: ['#f87171', '#fde047'], speed: 220 });
        if (stats.drones >= 10) A.unlock('stomp10');
        continue;
      }
      if (o.type === 'block' && pl.vy >= 0 && prevBottom <= o.y + 10) { pl.y = o.y; pl.vy = 0; pl.onGround = true; pl.jumps = 0; continue; }
      die(); if (!alive) return;
    }
    // standing on blocks
    const onBlock = obs.find((o) => o.type === 'block' && pl.x + 10 > o.x && pl.x - 10 < o.x + o.w && Math.abs(pl.y - o.y) < 2);
    if (onBlock && pl.vy >= 0) { pl.y = onBlock.y; pl.onGround = true; pl.vy = 0; }

    // coins
    for (let i = coins.length - 1; i >= 0; i--) {
      const c = coins[i]; c.x -= mv;
      if (effects.magnet > 0) { const dx = pl.x - c.x, dy = pl.y - 20 - c.y, d = Math.hypot(dx, dy); if (d < 260) { c.x += dx / d * 700 * dt; c.y += dy / d * 700 * dt; } }
      if (Math.abs(c.x - pl.x) < 22 && Math.abs(c.y - (pl.y - ph / 2)) < ph / 2 + 12) {
        coins.splice(i, 1); coinCount++; stats.coins++;
        score += 10 * (effects.double > 0 ? 2 : 1);
        A.sfx('coin'); P.emit(c.x, c.y, { n: 5, color: '#fde047', speed: 90, life: 0.3 });
        if (coinCount >= 100) A.unlock('coins100');
      } else if (c.x < -20) coins.splice(i, 1);
    }
    for (let i = powers.length - 1; i >= 0; i--) {
      const p = powers[i]; p.x -= mv;
      if (Math.abs(p.x - pl.x) < 28 && Math.abs(p.y - (pl.y - ph / 2)) < ph / 2 + 18) {
        powers.splice(i, 1); stats.powers++;
        effects[p.type] = p.type === 'jet' ? 4 : p.type === 'shield' ? 999 : 10;
        A.sfx('power'); F.add(pl.x, pl.y - 70, p.type.toUpperCase(), '#fde047', 18);
      } else if (p.x < -30) powers.splice(i, 1);
    }
    // missions
    for (const m of mission) {
      if (!m.done && stats[m.id] >= m.n) {
        m.done = true; score += 500; A.sfx('win');
        A.toast(`✅ Mission: ${m.txt} <em>+500</em>`);
        if (mission.every((x) => x.done)) { A.unlock('mission3'); score += 1500; F.add(W / 2, 120, 'ALL MISSIONS +1500', '#4ade80', 24); }
      }
    }
    A.hud(`<span class="nk-h"><span>Score</span><b>${Math.floor(score).toLocaleString()}</b></span><span class="nk-h"><span>Dist</span><b>${Math.floor(dist)}m</b></span><span class="nk-h"><span>🪙</span><b>${coinCount}</b></span>`);
  }

  // ─── Render (3D) ───
  // Side-on world: logical x → world X (run direction), logical y → height above the track, depth Z toward the camera.
  const U = 40;
  const THEME = [
    { sky: 'potsdamer_platz', ground: 'asphalt', gcol: 0xbfc7d2, decor: 'concrete', dcol: 0xc9ced6, under: 0xf472b6, light: 0x22d3ee },
    { sky: 'quarry_01', ground: 'greenrust', gcol: 0xc9d6b0, decor: 'rust', dcol: 0x9aa36a, under: 0xa3e635, light: 0xa3e635 },
    { sky: 'kiara_1_dawn', ground: 'cobble', gcol: 0x9c6b5a, decor: 'sandstone', dcol: 0x8a4b3a, under: 0xff5a1f, light: 0xfb923c, lava: true },
    { sky: 'blouberg_sunrise_2', ground: 'snow', gcol: 0xe8f1ff, decor: 'snow', dcol: 0xd6e6ff, under: 0x38bdf8, light: 0xe0f2fe, ice: true },
    { sky: 'space', ground: 'bluemetal', gcol: 0x6b6f9e, decor: 'bluemetal', dcol: 0x4c4a7a, under: 0xc084fc, light: 0xc084fc },
  ];
  let V = null, T = null, S3 = null, curTheme = -1;
  NK3D.setup(A, {
    unit: U, hdr: THEME[0].sky, bg: 'hdr', bgIntensity: 0.9, exposure: 1.05,
    sun: 2.6, sunDir: [0.3, 1, 0.8], hemi: 0.35,
    mapXY: (x, y, h, out) => out.set((x - W / 2) / U, (GROUND - y) / U, h),
    unmapXY: (v) => ({ x: v.x * U + W / 2, y: GROUND - v.y * U }),
    camera: { fov: 38, fit: (V3, cam) => {
      const tanH = Math.tan(cam.fov * Math.PI / 360);
      const d = Math.max(12.5 / (tanH * cam.aspect), 6.2 / tanH);
      cam.position.set(-3.2, 3.4, d); cam.lookAt(0.6, 2.4, 0); cam.updateProjectionMatrix();
    } },
    bloom: { strength: 0.45, radius: 0.45, threshold: 0.88 },
    textures: ['asphalt', 'blockwall', 'planks', 'rust'],
    models: ['xbot', 'drone'],
  }).then(build).catch((e) => console.error('3D init failed', e));

  function hazardTexture() {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#facc15'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#111';
    for (let i = -128; i < 256; i += 36) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 18, 0); g.lineTo(i + 18 + 128, 128); g.lineTo(i + 128, 128); g.fill(); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  }
  function build(v) {
    V = v; T = V.THREE;
    const sc = V.scene;
    // ground: instanced slabs (gaps = pits), world-space UVs so the texture scrolls with the run
    const groundMats = THEME.map((th) => { const m = V.mat(th.ground, { color: th.gcol, roughness: 1 }); m.userData.u = V.worldUV(m, th.ground === 'snow' ? 4 : 3); return m; });
    const slabs = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), groundMats[0], 24); slabs.receiveShadow = true; slabs.count = 0; slabs.frustumCulled = false; sc.add(slabs);
    const edgeMat = new T.MeshStandardMaterial({ color: 0x050505, emissive: THEME[0].light, emissiveIntensity: 2 });
    const edges = new T.InstancedMesh(new T.BoxGeometry(1, 0.04, 0.05), edgeMat, 24); edges.count = 0; edges.frustumCulled = false; sc.add(edges);
    const underMat = new T.MeshStandardMaterial({ color: 0x000000, emissive: THEME[0].under, emissiveIntensity: 0.15 });
    const lavaMat = V.mat('lava', { size: 3, emissive: 0xffffff, emissiveIntensity: 1.6, emissiveMap: true });
    const under = new T.Mesh(new T.PlaneGeometry(200, 5), underMat); under.rotation.x = -Math.PI / 2; under.position.set(0, -3.1, -1.2); sc.add(under);
    const pitWall = new T.Mesh(new T.PlaneGeometry(200, 2.6), new T.MeshStandardMaterial({ color: 0x0b0d12, roughness: 1 })); pitWall.position.set(0, -1.3, -4.2); sc.add(pitWall);
    // background decor: two parallax rows of buildings / rocks / pillars
    const decorMats = THEME.map((th) => { const m = V.mat(th.decor, { color: th.dcol, roughness: 0.9 }); V.worldUV(m, 4); return m; });
    const iceMat = new T.MeshPhysicalMaterial({ color: 0xbfe3ff, roughness: 0.08, transmission: 0.7, thickness: 1.5, ior: 1.31 });
    const crystalMat = new T.MeshStandardMaterial({ color: 0x2e1065, emissive: 0x7c3aed, emissiveIntensity: 1.2, roughness: 0.2, metalness: 0.4 });
    const decor = [];
    for (let row = 0; row < 2; row++) {
      const n = 26, m = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), decorMats[0], n); m.castShadow = row === 0; m.receiveShadow = true; m.frustumCulled = false;
      const items = [];
      for (let i = 0; i < n; i++) items.push(row ? { x: -30 + i * 3.4 + Math.random() * 1.2, w: 0.8 + Math.random() * 1.2, h: 2 + Math.random() * 5, d: 0.8 + Math.random(), fy: 1 + Math.random() * 4 } : { x: -30 + i * 3.4, w: 3.3, h: 0.9 + (i % 3 === 0 ? 0.4 : 0), d: 0.6 });
      sc.add(m); decor.push({ mesh: m, items, z: row ? -14 : -4.6, speed: row ? 0.5 : 1, row });
    }
    // runner: Mixamo X Bot (run cycle), surface tinted by the equipped skin
    const bot = V.model('xbot', { height: 1.3 });
    bot.root.rotation.y = Math.PI / 2;
    let surf = null;
    bot.root.traverse((c) => { if (c.isMesh && c.material && /Limbs|Surface/i.test(c.material.name)) { c.material = c.material.clone(); surf = c.material; } });
    bot.play('run');
    const runner = new T.Group(); runner.add(bot.root); sc.add(runner);
    const shield = new T.Mesh(new T.SphereGeometry(1, 32, 20), new T.ShaderMaterial({
      uniforms: { k: { value: 0 } }, transparent: true, blending: T.AdditiveBlending, depthWrite: false,
      vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vP=mv.xyz; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform float k; varying vec3 vN; varying vec3 vP; void main(){ float f=pow(1.0-abs(dot(normalize(-vP),vN)),2.2); gl_FragColor=vec4(0.22,0.74,0.97,1.0)*f*k; }',
    })); shield.position.y = 0.7; runner.add(shield);
    const runLight = new T.PointLight(0x22d3ee, 1.2, 4, 2); runLight.position.set(0.3, 1, 1); runner.add(runLight);
    // shared materials for obstacles
    const steel = V.mat('rust', { size: 0.8, color: 0xd1d5db, metalness: 0.85, roughness: 0.3 });
    const crate = V.mat('planks', { size: 0.8, color: 0xd9b48a });
    const hazard = new T.MeshStandardMaterial({ map: hazardTexture(), roughness: 0.5, metalness: 0.2 });
    const coinMat = new T.MeshPhysicalMaterial({ color: 0xffc94a, metalness: 1, roughness: 0.18, clearcoat: 0.6, emissive: 0x5a3a00, emissiveIntensity: 0.3 });
    const coinI = new T.InstancedMesh(new T.CylinderGeometry(0.24, 0.24, 0.06, 28), coinMat, 200); coinI.count = 0; coinI.castShadow = true; coinI.frustumCulled = false; sc.add(coinI);
    const sawShape = new T.Shape();
    for (let i = 0; i < 32; i++) { const r = i % 2 ? 0.38 : 0.55, a = (i / 32) * Math.PI * 2; if (i === 0) sawShape.moveTo(Math.cos(a) * r, Math.sin(a) * r); else sawShape.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    const sawGeo = new T.ExtrudeGeometry(sawShape, { depth: 0.06, bevelEnabled: false }); sawGeo.center();
    const iconTex = {};
    for (const [k, ic] of Object.entries({ magnet: '🧲', shield: '🛡', double: '×2', jet: '🚀' })) iconTex[k] = NK3D.textTexture(ic, { size: 128, font: 72, color: '#fff' });
    S3 = { sc, slabs, edges, edgeMat, groundMats, under, underMat, lavaMat, decor, decorMats, iceMat, crystalMat, runner, bot, surf, shield, runLight, steel, crate, hazard, coinI, sawGeo, iconTex, pool: new Map() };
    applyTheme(0);
  }
  function applyTheme(i) {
    if (!S3 || curTheme === i) return;
    curTheme = i;
    const th = THEME[i];
    V.setSky(th.sky, { bgIntensity: th.sky === 'space' ? 0.9 : 0.9, bgBlur: 0 }).catch(() => {});
    S3.slabs.material = S3.groundMats[i];
    S3.edgeMat.emissive.setHex(th.light); S3.runLight.color.setHex(th.light);
    S3.under.material = th.lava ? S3.lavaMat : S3.underMat; S3.underMat.emissive.setHex(th.under);
    S3.decor.forEach((d, row) => { d.mesh.visible = row === 0 || i === 4; d.mesh.material = row === 1 ? S3.crystalMat : th.ice ? S3.iceMat : S3.decorMats[i]; });
    if (THEME[i + 1]) V.preloadSky(THEME[i + 1].sky);
  }
  function makeObstacle(o) {
    const g = new T.Group();
    if (o.type === 'spike') {
      const n = Math.round(o.w / 15);
      for (let i = 0; i < n; i++) { const c2 = new T.Mesh(new T.ConeGeometry(0.17, 0.66, 12), S3.steel); c2.position.set((i * 15 + 7.5) / U, 0.33, 0); c2.castShadow = true; g.add(c2); }
      for (let i = 0; i < n; i++) { const c2 = new T.Mesh(new T.ConeGeometry(0.17, 0.66, 12), S3.steel); c2.position.set((i * 15 + 7.5) / U, 0.33, -0.5); g.add(c2); }
    } else if (o.type === 'bar') {
      const panel = new T.Mesh(NK3D.roundedBox(o.w / U, o.h / U, 1.6, 0.05), S3.hazard); panel.position.set(o.w / U / 2, -o.h / U / 2, 0); panel.castShadow = true; g.add(panel);
      for (const z of [-0.9, 0.9]) { const pole = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 8, 8), S3.steel); pole.position.set(o.w / U / 2, 4, z); g.add(pole); }
    } else if (o.type === 'block') {
      const b = new T.Mesh(NK3D.roundedBox(o.w / U, o.h / U, 1.5, 0.04), S3.crate); b.position.set(o.w / U / 2, -o.h / U / 2, 0); b.castShadow = b.receiveShadow = true; g.add(b);
    } else if (o.type === 'drone') {
      const m = V.model('drone', { size: 0.95, center: true, cloneMat: true });
      m.root.traverse((c) => { if (c.isMesh) { c.material.color.lerp(new T.Color(0xef4444), 0.5); c.material.emissive = new T.Color(0x7f1d1d); c.material.emissiveIntensity = 0.5; } });
      m.root.rotation.y = -Math.PI / 2; g.add(m.root); g.spin = m.root;
    } else if (o.type === 'saw') {
      const pole = new T.Mesh(new T.BoxGeometry(0.1, (o.range + 40) / U, 0.1), S3.steel); pole.position.y = (o.range / 2 - 5) / U; g.add(pole);
      const saw = new T.Mesh(S3.sawGeo, S3.steel); saw.castShadow = true; g.add(saw); g.saw = saw;
    }
    return g;
  }
  function render(c, dt) {
    dt = dt || 1 / 60;
    if (!V || !S3) { c.fillStyle = '#9fb3c8'; c.font = '700 16px system-ui'; c.textAlign = 'center'; c.fillText('Loading 3D…', W / 2, H / 2); return; }
    const t = performance.now() / 1000;
    const off = bgOff || t * 300;
    applyTheme((biome || 0) % THEME.length);
    // ground slabs between pits
    const M = S3.m || (S3.m = new T.Matrix4());
    const pits = pl ? obs.filter((o) => o.type === 'pit').sort((a, b2) => a.x - b2.x) : [];
    let x0 = -400, n = 0;
    const segs = [];
    for (const p of pits) { if (p.x > x0) segs.push([x0, p.x]); x0 = Math.max(x0, p.x + p.w); }
    segs.push([x0, W + 800]);
    for (const [a, b2] of segs) {
      const wx = (a + b2) / 2, len = (b2 - a) / U;
      M.makeScale(len, 3.2, 6); M.setPosition((wx - W / 2) / U, -1.6, -1.2); S3.slabs.setMatrixAt(n, M);
      M.makeScale(len, 1, 1); M.setPosition((wx - W / 2) / U, 0.005, 1.78); S3.edges.setMatrixAt(n, M);
      n++;
    }
    S3.slabs.count = S3.edges.count = n; S3.slabs.instanceMatrix.needsUpdate = S3.edges.instanceMatrix.needsUpdate = true;
    for (const m of S3.groundMats) if (m.userData.u) m.userData.u.offset.value.set(off / U, 0);
    // parallax decor
    const C = S3.col || (S3.col = new T.Color());
    for (const d of S3.decor) {
      const span = d.items.length * 3.4;
      d.items.forEach((it, i) => {
        let x = it.x - (off / U) * d.speed; x = ((x + 30) % span + span) % span - 30;
        M.makeScale(it.w, it.h, it.d); M.setPosition(x, d.row ? it.fy + Math.sin(t + i) * 0.3 : it.h / 2, d.z - it.d / 2); d.mesh.setMatrixAt(i, M);
      });
      d.mesh.instanceMatrix.needsUpdate = true;
    }
    if (!pl) {
      // attract: run in place
      S3.runner.visible = true; V.toWorld(260, GROUND, 0, S3.runner.position); S3.runner.rotation.set(0, 0, 0);
      V.render(dt);
      return;
    }
    // obstacles
    const seen = new Set();
    for (const o of obs) {
      if (o.type === 'pit') continue;
      let g = S3.pool.get(o);
      if (!g) { g = makeObstacle(o); S3.sc.add(g); S3.pool.set(o, g); }
      seen.add(o);
      if (o.type === 'drone') { V.toWorld(o.x, o.y + o.by, 0, g.position); g.spin.rotation.x = Math.sin(t * 3) * 0.15; }
      else if (o.type === 'saw') { V.toWorld(o.x, o.y, 0, g.position); g.saw.position.y = Math.abs(Math.sin(o.ph)) * o.range / U; g.saw.rotation.z = -t * 14; }
      else V.toWorld(o.x, o.type === 'spike' ? GROUND : o.y, 0, g.position);
    }
    for (const [o, g] of S3.pool) if (!seen.has(o)) { S3.sc.remove(g); S3.pool.delete(o); }
    // coins
    const Q = S3.q || (S3.q = new T.Quaternion()), E = S3.e || (S3.e = new T.Euler()), P3 = S3.p3 || (S3.p3 = new T.Vector3()), SC = S3.sc3 || (S3.sc3 = new T.Vector3(1, 1, 1));
    let k = 0;
    for (const co of coins) { if (k >= 200) break; E.set(Math.PI / 2, 0, t * 4 + co.x * 0.02); Q.setFromEuler(E); M.compose(V.toWorld(co.x, co.y, 0, P3), Q, SC); S3.coinI.setMatrixAt(k++, M); }
    S3.coinI.count = k; S3.coinI.instanceMatrix.needsUpdate = true;
    // power-ups as glowing orbs with an icon
    const pseen = new Set();
    for (const p of powers) {
      let g = S3.pool.get(p);
      if (!g) {
        g = new T.Group();
        const col = { magnet: 0xf87171, shield: 0x38bdf8, double: 0xfde047, jet: 0xc084fc }[p.type];
        g.add(new T.Mesh(new T.SphereGeometry(0.38, 24, 16), new T.MeshPhysicalMaterial({ color: col, transmission: 0.6, roughness: 0.05, thickness: 0.6, emissive: col, emissiveIntensity: 0.5 })));
        const ic = new T.Sprite(new T.SpriteMaterial({ map: S3.iconTex[p.type], depthTest: false })); ic.scale.set(0.55, 0.55, 1); ic.renderOrder = 20; g.add(ic);
        S3.sc.add(g); S3.pool.set(p, g);
      }
      pseen.add(p); V.toWorld(p.x, p.y + Math.sin(t * 4) * 6, 0, g.position);
    }
    for (const [o, g] of S3.pool) if (!seen.has(o) && !pseen.has(o)) { S3.sc.remove(g); S3.pool.delete(o); }
    // runner
    const sliding = pl.slide > 0 && pl.onGround;
    S3.runner.visible = alive && !(pl.inv > 0 && Math.sin(t * 40) > 0);
    V.toWorld(pl.x, pl.y, 0, S3.runner.position);
    S3.runner.rotation.z = sliding ? 1.25 : (!pl.onGround && pl.jumps === 2 ? -pl.rot * 0.9 : 0);
    if (sliding) S3.runner.position.y += 0.25;
    if (S3.bot.current) S3.bot.current.timeScale = pl.onGround ? Math.min(1.8, speed / 420) : 0.35;
    if (S3.surf) { if (skin.body === 'rainbow') S3.surf.color.setHSL((t * 0.5) % 1, 0.8, 0.55); else S3.surf.color.set(skin.body); }
    S3.shield.material.uniforms.k.value = effects.shield > 0 ? 0.9 : 0;
    V.syncParticles(0);
    V.render(dt);

    // overlay
    V.drawFloaters(c, 0.6);
    c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = '700 12px system-ui';
    mission.forEach((m, i) => {
      c.fillStyle = 'rgba(0,0,0,.55)'; NKArcade.roundRect(c, 12, 12 + i * 24, 300, 20, 6); c.fill();
      c.fillStyle = m.done ? '#4ade80' : 'rgba(255,255,255,.92)';
      const prog = Math.min(m.n, Math.floor(stats[m.id]));
      c.fillText(`${m.done ? '✔' : '◻'} ${m.txt}  (${prog}/${m.n})`, 20, 22 + i * 24);
    });
    const PC = { magnet: '#f87171', shield: '#38bdf8', double: '#fde047', jet: '#c084fc' };
    const PI = { magnet: '🧲', shield: '🛡', double: '×2', jet: '🚀' };
    let ex = W - 20;
    for (const kk of Object.keys(effects)) if (effects[kk] > 0) {
      c.textAlign = 'right'; c.fillStyle = PC[kk]; c.font = '800 13px system-ui';
      c.fillText(`${PI[kk]} ${kk === 'shield' ? '' : effects[kk].toFixed(1) + 's'}`, ex, 22); ex -= 80;
    }
    const B = BIOMES[(biome || 0) % BIOMES.length];
    if (biomeT > 0) { c.globalAlpha = Math.min(1, biomeT); NKArcade.glowText(c, B.name.toUpperCase(), W / 2, 150, 42, B.line); c.globalAlpha = 1; }
  }

  // score so far counts even if you quit mid-run (Hub, menu, restart, closing the tab)
  A.liveScore = () => ({ score: Math.floor(score), text: `${Math.floor(dist)} m (quit)` });
  A.onQuitSave = () => creditRun({ keepalive: true });
  A.run(update, render);
})();
