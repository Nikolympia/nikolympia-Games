/* Pulse Runner — endless neon runner: double jump, slide, biomes, power-ups, missions, coin shop skins. */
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
    id: 'pulse-runner',
    collection: 'pulse_runner_leaderboard',
    title: 'Pulse Runner',
    tagline: 'Endless neon runner. Jump, slide, stomp — through five biomes that keep getting faster.',
    width: W, height: H,
    accent: '#22d3ee', accent2: '#f472b6',
    unit: (s) => Number(s).toLocaleString() + ' pts',
    xpFromScore: (s) => s / 120,
    controls: 'Space / ↑ / W / tap = jump (twice for double jump) · ↓ / S / swipe down = slide · P pause',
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
      if (bb.owned.includes(s.id)) { bb.skin = s.id; A.sfx('click'); }
      else if (bb.coins >= s.cost) { bb.coins -= s.cost; bb.owned.push(s.id); bb.skin = s.id; A.sfx('coin'); A.unlock('skin'); if (s.id === 'prism') A.unlock('prism'); }
      else { A.sfx('hurt'); A.toast('Not enough coins — run more!'); }
      saveBank(bb); renderShop();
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
  A.onTap = () => jump();
  A.onSwipe = (d) => { if (d === 'down') slide(); else jump(); };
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
    const b = bank(); b.coins += coinCount; saveBank(b);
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

  // ─── Render ───
  function render(c) {
    const B = BIOMES[(biome || 0) % BIOMES.length];
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, B.sky[0]); g.addColorStop(1, B.sky[1]);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    const off = bgOff || performance.now() * 0.2;
    // sun
    c.fillStyle = B.accent; c.globalAlpha = 0.25; c.beginPath(); c.arc(W * 0.75, 170, 90, 0, 7); c.fill(); c.globalAlpha = 1;
    // parallax skyline
    for (let layer = 0; layer < 2; layer++) {
      const sp = layer ? 0.35 : 0.15, base = layer ? 330 : 300;
      c.fillStyle = layer ? 'rgba(0,0,0,.45)' : 'rgba(0,0,0,.3)';
      for (let i = -1; i < 14; i++) {
        const bw = 90, x = i * bw - ((off * sp) % bw);
        const hgt = 60 + ((i + Math.floor(off * sp / bw)) * 7919 % 7) * 22 + layer * 10;
        c.fillRect(x, base - hgt, bw - 8, hgt + 100);
      }
    }
    // ground
    c.fillStyle = B.ground; c.fillRect(0, GROUND, W, H - GROUND);
    c.strokeStyle = B.line; c.lineWidth = 2; c.shadowColor = B.line; c.shadowBlur = 10;
    c.beginPath(); c.moveTo(0, GROUND); c.lineTo(W, GROUND); c.stroke(); c.shadowBlur = 0; c.lineWidth = 1;
    c.strokeStyle = 'rgba(255,255,255,.08)';
    for (let i = 0; i < 20; i++) { const x = i * 60 - (off % 60); c.beginPath(); c.moveTo(x, GROUND); c.lineTo(x - 80, H); c.stroke(); }
    if (!pl) { NKArcade.glowText(c, 'PULSE RUNNER', W / 2, 180, 60, '#22d3ee'); return; }

    for (const o of obs) {
      if (o.type === 'pit') { c.fillStyle = '#000'; c.fillRect(o.x, GROUND - 1, o.w, H); c.fillStyle = B.accent; c.globalAlpha = 0.3; c.fillRect(o.x, H - 20, o.w, 20); c.globalAlpha = 1; }
      else if (o.type === 'spike') {
        c.fillStyle = B.accent; c.shadowColor = B.accent; c.shadowBlur = 8;
        const n = Math.round(o.w / 15);
        for (let i = 0; i < n; i++) { c.beginPath(); c.moveTo(o.x + i * 15, GROUND); c.lineTo(o.x + i * 15 + 7.5, o.y); c.lineTo(o.x + i * 15 + 15, GROUND); c.fill(); }
        c.shadowBlur = 0;
      } else if (o.type === 'bar') {
        c.fillStyle = '#0008'; c.fillRect(o.x + 20, 0, 10, o.y);
        c.fillStyle = B.accent; c.fillRect(o.x, o.y, o.w, o.h);
        c.fillStyle = '#0006'; for (let i = 0; i < 4; i++) c.fillRect(o.x, o.y + 10 + i * 20, o.w, 8);
      } else if (o.type === 'block') {
        c.fillStyle = B.line; c.globalAlpha = 0.9; c.fillRect(o.x, o.y, o.w, o.h); c.globalAlpha = 1;
        c.strokeStyle = '#fff6'; c.strokeRect(o.x + 4.5, o.y + 4.5, o.w - 9, o.h - 9);
      } else if (o.type === 'drone') {
        const y = o.y + o.by;
        c.fillStyle = '#f87171'; c.shadowColor = '#f87171'; c.shadowBlur = 12;
        NKArcade.roundRect(c, o.x - 18, y - 10, 36, 20, 8); c.fill(); c.shadowBlur = 0;
        c.fillStyle = '#fff'; c.fillRect(o.x - 8, y - 3, 6, 6);
        c.strokeStyle = '#fff8'; c.beginPath(); c.moveTo(o.x - 22, y - 14 + Math.sin(A.time * 40) * 2); c.lineTo(o.x + 22, y - 14 - Math.sin(A.time * 40) * 2); c.stroke();
      } else if (o.type === 'saw') {
        const sy = o.y - Math.abs(Math.sin(o.ph)) * o.range;
        c.strokeStyle = '#fff3'; c.beginPath(); c.moveTo(o.x, GROUND); c.lineTo(o.x, o.y - o.range); c.stroke();
        c.save(); c.translate(o.x, sy); c.rotate(A.time * 14);
        c.fillStyle = '#cbd5e1';
        c.beginPath(); for (let i = 0; i < 16; i++) { const r = i % 2 ? 14 : 22; const a = i * Math.PI / 8; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fill();
        c.fillStyle = '#475569'; c.beginPath(); c.arc(0, 0, 5, 0, 7); c.fill(); c.restore();
      }
    }
    for (const co of coins) {
      const s = Math.abs(Math.sin(A.time * 5 + co.x * 0.02));
      c.fillStyle = '#fde047'; c.beginPath(); c.ellipse(co.x, co.y, 8 * s + 2, 9, 0, 0, 7); c.fill();
      c.fillStyle = '#fbbf24'; c.beginPath(); c.ellipse(co.x, co.y, (8 * s + 2) * 0.5, 5, 0, 0, 7); c.fill();
    }
    const PC = { magnet: '#f87171', shield: '#38bdf8', double: '#fde047', jet: '#c084fc' };
    const PI = { magnet: '🧲', shield: '🛡', double: '×2', jet: '🚀' };
    for (const p of powers) {
      c.fillStyle = PC[p.type]; c.globalAlpha = 0.3; c.beginPath(); c.arc(p.x, p.y + Math.sin(A.time * 4) * 6, 22, 0, 7); c.fill(); c.globalAlpha = 1;
      c.font = '20px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(PI[p.type], p.x, p.y + Math.sin(A.time * 4) * 6);
    }
    // player
    if (alive || A.state !== 'over') {
      const sliding = pl.slide > 0 && pl.onGround;
      const ph = sliding ? 22 : pl.h, pw = sliding ? 44 : pl.w;
      if (!(pl.inv > 0 && Math.sin(A.time * 40) > 0)) {
        c.save(); c.translate(pl.x, pl.y - ph / 2);
        if (!pl.onGround && effects.jet <= 0 && pl.jumps === 2) c.rotate(pl.rot);
        c.fillStyle = skinCol(A.time); c.shadowColor = c.fillStyle; c.shadowBlur = 16;
        NKArcade.roundRect(c, -pw / 2, -ph / 2, pw, ph, 8); c.fill(); c.shadowBlur = 0;
        c.fillStyle = '#05080c'; c.fillRect(pw / 2 - 12, -ph / 2 + 8, 8, 6);
        c.restore();
      }
      if (effects.shield > 0) { c.strokeStyle = '#38bdf8'; c.lineWidth = 2; c.beginPath(); c.arc(pl.x, pl.y - ph / 2, 34, 0, 7); c.stroke(); c.lineWidth = 1; }
      if (effects.jet > 0) P.emit(pl.x - 10, pl.y, { n: 2, color: ['#fb923c', '#fde047'], speed: 160, angle: Math.PI / 2 + 0.6, spread: 0.6, life: 0.3 });
    }
    P.draw(c); F.draw(c);
    // missions panel
    c.textAlign = 'left'; c.font = '700 12px system-ui';
    mission.forEach((m, i) => {
      c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(12, 12 + i * 22, 280, 19);
      c.fillStyle = m.done ? '#4ade80' : 'rgba(255,255,255,.85)';
      const prog = Math.min(m.n, Math.floor(stats[m.id]));
      c.fillText(`${m.done ? '✔' : '◻'} ${m.txt}  (${prog}/${m.n})`, 18, 26 + i * 22);
    });
    // effects
    let ex = W - 20;
    for (const k of Object.keys(effects)) if (effects[k] > 0) {
      c.textAlign = 'right'; c.fillStyle = PC[k]; c.font = '800 13px system-ui';
      c.fillText(`${PI[k]} ${k === 'shield' ? '' : effects[k].toFixed(1) + 's'}`, ex, 26); ex -= 80;
    }
    if (biomeT > 0) { c.globalAlpha = Math.min(1, biomeT); NKArcade.glowText(c, B.name.toUpperCase(), W / 2, 150, 42, B.line); c.globalAlpha = 1; }
  }

  A.run(update, render);
})();
