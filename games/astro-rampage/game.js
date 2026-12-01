/* Astro Rampage — twin-stick space shooter: waves, enemy types, bosses, between-wave upgrade shop. */
(function () {
  'use strict';
  const W = 960, H = 600;
  const A = NKArcade.create({
    id: 'astro-rampage',
    collection: 'astro_rampage_leaderboard',
    title: 'Astro Rampage',
    tagline: 'Twin-stick space carnage. Survive waves, loot credits, build your ship, fell motherships.',
    width: W, height: H,
    accent: '#a78bfa', accent2: '#fde047',
    unit: (s) => Number(s).toLocaleString() + ' pts',
    xpFromScore: (s) => s / 250,
    controls: 'WASD / arrows move · Mouse aim · Hold click (or F = auto-fire) · Space / E = bomb · Touch: drag to fly, auto-aim',
    howTo: [
      'Destroy every enemy to clear a <b>wave</b>. Every 5th wave a <b>Mothership</b> arrives.',
      'Enemies drop <b>credits</b> (yellow) and sometimes <b>repair</b> kits (green). Fly close — your magnet pulls them in.',
      'Between waves, spend credits in the <b>Hangar</b>: damage, fire rate, multishot, engines, shields, magnet, drones, bombs.',
      '<b>Bombs</b> (Space / E) clear bullets and blast everything nearby. You start with 1.',
      'Rocks <b>split</b>, red <b>chasers</b> ram you, orange <b>gunners</b> shoot, purple <b>splitters</b> burst into minis.',
    ],
    achievements: [
      { id: 'w1', name: 'Liftoff', desc: 'Clear wave 1.' },
      { id: 'w10', name: 'Deep Space', desc: 'Reach wave 10.' },
      { id: 'w20', name: 'Void Walker', desc: 'Reach wave 20.' },
      { id: 'boss', name: 'Mothership Down', desc: 'Destroy a mothership.' },
      { id: 'k500', name: 'Rampage', desc: '500 kills in one run.' },
      { id: 'maxgun', name: 'Bullet Storm', desc: 'Max out multishot.' },
      { id: 'bomb10', name: 'Big Boom', desc: 'Kill 10 enemies with one bomb.' },
      { id: 'rich', name: 'Space Tycoon', desc: 'Hold 2,000 credits at once.' },
      { id: 'drone3', name: 'Fleet Commander', desc: 'Own 3 drones.' },
      { id: 'veteran', name: 'Veteran', desc: 'Play 10 runs.' },
    ],
  });
  const { particles: P, floaters: F } = A;
  const TAU = Math.PI * 2;

  const UPG = [
    { id: 'dmg', name: 'Plasma Damage', desc: '+25% bullet damage', max: 10, cost: (l) => 80 + l * 70 },
    { id: 'rate', name: 'Fire Rate', desc: '+15% shots per second', max: 10, cost: (l) => 80 + l * 70 },
    { id: 'multi', name: 'Multishot', desc: '+1 bullet per volley', max: 6, cost: (l) => 200 + l * 180 },
    { id: 'speed', name: 'Engines', desc: '+10% move speed', max: 6, cost: (l) => 60 + l * 50 },
    { id: 'shield', name: 'Shield Cap', desc: '+25 max shield & full repair', max: 8, cost: (l) => 90 + l * 70 },
    { id: 'magnet', name: 'Loot Magnet', desc: 'Bigger pickup radius', max: 5, cost: (l) => 50 + l * 40 },
    { id: 'drone', name: 'Attack Drone', desc: 'Orbiting auto-turret', max: 4, cost: (l) => 300 + l * 260 },
    { id: 'bomb', name: 'Bomb', desc: '+1 screen-clearing bomb', max: 99, cost: () => 150 },
  ];

  let ship, bullets, ebullets, enemies, loot, wave, score, credits, kills, phase, shopT, waveT, spawnQ, spawnT,
    up, autoFire, touchMode, touchTarget, bombs, droneAng, shopHover, bossKills, bombFlash;
  const mouse = { x: W / 2, y: 0, down: false, moved: false };

  A.onStart = function () {
    up = { dmg: 0, rate: 0, multi: 0, speed: 0, shield: 0, magnet: 0, drone: 0, bomb: 0 };
    ship = { x: W / 2, y: H / 2, vx: 0, vy: 0, a: -Math.PI / 2, r: 13, sh: 100, max: 100, inv: 1.5, cd: 0 };
    bullets = []; ebullets = []; enemies = []; loot = []; spawnQ = [];
    wave = 0; score = 0; credits = 0; kills = 0; bombs = 1; bossKills = 0; droneAng = 0; bombFlash = 0;
    autoFire = autoFire || false;
    nextWave();
  };

  function nextWave() {
    wave++;
    phase = 'fight'; waveT = 2.2;
    const boss = wave % 5 === 0;
    spawnQ = [];
    const budget = 6 + wave * 3;
    if (boss) spawnQ.push('boss');
    for (let i = 0; i < budget; i++) {
      const r = Math.random();
      let t = 'rock';
      if (wave >= 2 && r < 0.25) t = 'chaser';
      if (wave >= 3 && r > 0.75) t = 'gunner';
      if (wave >= 6 && r > 0.9) t = 'splitter';
      spawnQ.push(t);
    }
    spawnT = 0;
  }

  function spawnEnemy(type, x, y) {
    if (x == null) {
      const side = (Math.random() * 4) | 0;
      x = side === 0 ? -30 : side === 1 ? W + 30 : Math.random() * W;
      y = side === 2 ? -30 : side === 3 ? H + 30 : Math.random() * H;
    }
    const hpMul = 1 + wave * 0.12;
    const e = { type, x, y, vx: 0, vy: 0, a: Math.random() * TAU, spin: (Math.random() - 0.5) * 2, hit: 0, cd: 1 + Math.random() * 2 };
    if (type === 'rock') Object.assign(e, { r: 30, hp: 6 * hpMul, sp: 60 + wave * 3, val: 10, size: 3 });
    if (type === 'rock2') Object.assign(e, { r: 18, hp: 3 * hpMul, sp: 90 + wave * 3, val: 6, size: 2 });
    if (type === 'rock3') Object.assign(e, { r: 10, hp: 1.5 * hpMul, sp: 120, val: 4, size: 1 });
    if (type === 'chaser') Object.assign(e, { r: 14, hp: 4 * hpMul, sp: 150 + wave * 4, val: 15 });
    if (type === 'gunner') Object.assign(e, { r: 18, hp: 8 * hpMul, sp: 70, val: 25 });
    if (type === 'splitter') Object.assign(e, { r: 22, hp: 10 * hpMul, sp: 80, val: 30 });
    if (type === 'mini') Object.assign(e, { r: 9, hp: 2 * hpMul, sp: 190, val: 5 });
    if (type === 'boss') Object.assign(e, { r: 60, hp: 250 * hpMul, max: 250 * hpMul, sp: 50, val: 500, phase: 0, x: W / 2, y: -80 });
    if (type.startsWith('rock')) { const a = Math.atan2(H / 2 - y, W / 2 - x) + (Math.random() - 0.5); e.vx = Math.cos(a) * e.sp; e.vy = Math.sin(a) * e.sp; e.verts = Array.from({ length: 10 }, () => 0.75 + Math.random() * 0.35); }
    enemies.push(e);
    return e;
  }

  function stats() {
    return {
      dmg: 1 * Math.pow(1.25, up.dmg),
      rate: 6 * Math.pow(1.15, up.rate),
      multi: 1 + up.multi,
      speed: 260 * (1 + up.speed * 0.1),
      magnet: 60 + up.magnet * 40,
    };
  }

  // ─── Input ───
  A.canvas.addEventListener('pointermove', (e) => { const p = A.toLogical(e.clientX, e.clientY); mouse.x = p.x; mouse.y = p.y; mouse.moved = true; if (e.pointerType === 'touch' && touchMode) touchTarget = p; shopHover = p; });
  A.canvas.addEventListener('pointerdown', (e) => {
    if (A.state !== 'playing') return;
    const p = A.toLogical(e.clientX, e.clientY);
    mouse.x = p.x; mouse.y = p.y;
    if (phase === 'shop') { shopClick(p.x, p.y); return; }
    if (e.pointerType === 'touch') { touchMode = true; touchTarget = p; } else mouse.down = true;
  });
  window.addEventListener('pointerup', (e) => { mouse.down = false; if (e.pointerType === 'touch') touchTarget = null; });
  A.onKey = function (k) {
    if (k === 'f' && phase === 'fight') { autoFire = !autoFire; A.toast('Auto-fire ' + (autoFire ? 'ON' : 'OFF')); }
    if (k === ' ' || k === 'e' || k === 'bomb') { if (phase === 'fight') useBomb(); }
    if (phase === 'shop') {
      const n = parseInt(k, 10);
      if (n >= 1 && n <= UPG.length) buy(UPG[n - 1]);
      if (k === 'Enter' || k === 'c') { phase = 'fight'; nextWave(); }
    }
  };
  A.touchButtons([{ side: 'right', buttons: [{ key: 'bomb', label: '💣', cls: 'wide' }] }]);

  function useBomb() {
    if (bombs <= 0) return;
    bombs--; bombFlash = 0.5;
    A.sfx('explode'); A.shake(18);
    ebullets = [];
    let n = 0;
    for (const e of enemies.slice()) {
      const d = Math.hypot(e.x - ship.x, e.y - ship.y);
      if (d < 360) { damage(e, e.type === 'boss' ? 40 : 999); if (e.hp <= 0) n++; }
    }
    if (n >= 10) A.unlock('bomb10');
    P.emit(ship.x, ship.y, { n: 80, color: ['#fde047', '#fb923c', '#fff'], speed: 600, life: 0.8 });
  }

  function buy(u) {
    const lvl = up[u.id];
    if (lvl >= u.max) return;
    const cost = u.cost(lvl);
    if (credits < cost) { A.sfx('hurt'); return; }
    credits -= cost; up[u.id]++;
    if (u.id === 'shield') { ship.max += 25; ship.sh = ship.max; }
    if (u.id === 'bomb') { bombs++; }
    if (u.id === 'multi' && up.multi >= u.max) A.unlock('maxgun');
    if (u.id === 'drone' && up.drone >= 3) A.unlock('drone3');
    A.sfx('coin');
  }
  function shopRects() {
    const cols = 4, cw = 210, ch = 120, gx = 16, x0 = (W - (cols * cw + (cols - 1) * gx)) / 2, y0 = 150;
    return UPG.map((u, i) => ({ u, x: x0 + (i % cols) * (cw + gx), y: y0 + Math.floor(i / cols) * (ch + gx), w: cw, h: ch }));
  }
  const CONT = { x: W / 2 - 130, y: 450, w: 260, h: 56 };
  function shopClick(x, y) {
    for (const r of shopRects()) if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) { buy(r.u); return; }
    if (x > CONT.x && x < CONT.x + CONT.w && y > CONT.y && y < CONT.y + CONT.h) { A.sfx('select'); nextWave(); }
  }

  // ─── Combat ───
  function damage(e, d) {
    e.hp -= d; e.hit = 0.08;
    if (e.hp <= 0 && !e.dead) killEnemy(e);
  }
  function killEnemy(e) {
    e.dead = true;
    const i = enemies.indexOf(e);
    if (i >= 0) enemies.splice(i, 1);
    kills++;
    score += e.val * (1 + wave * 0.1) | 0;
    const col = e.type === 'chaser' ? '#f87171' : e.type === 'gunner' ? '#fb923c' : e.type === 'splitter' || e.type === 'mini' ? '#c084fc' : e.type === 'boss' ? '#a78bfa' : '#94a3b8';
    P.emit(e.x, e.y, { n: e.type === 'boss' ? 150 : 10 + e.r, color: [col, '#fff'], speed: e.type === 'boss' ? 500 : 220, life: 0.8 });
    A.sfx(e.r > 25 ? 'explode' : 'hit');
    if (e.r > 25) A.shake(e.type === 'boss' ? 25 : 6);
    if (e.type === 'rock') { spawnEnemy('rock2', e.x + 8, e.y); spawnEnemy('rock2', e.x - 8, e.y); }
    if (e.type === 'rock2') { spawnEnemy('rock3', e.x + 5, e.y); spawnEnemy('rock3', e.x - 5, e.y); }
    if (e.type === 'splitter') for (let k = 0; k < 4; k++) spawnEnemy('mini', e.x + Math.cos(k) * 10, e.y + Math.sin(k) * 10);
    const n = e.type === 'boss' ? 40 : Math.max(1, Math.round(e.val / 8));
    for (let k = 0; k < n; k++) loot.push({ x: e.x + (Math.random() - 0.5) * e.r, y: e.y + (Math.random() - 0.5) * e.r, vx: (Math.random() - 0.5) * 120, vy: (Math.random() - 0.5) * 120, type: 'cr', v: 5 + wave, t: 12 });
    if (Math.random() < 0.05 || e.type === 'boss') loot.push({ x: e.x, y: e.y, vx: 0, vy: 0, type: 'hp', v: 25, t: 12 });
    if (e.type === 'boss') { bossKills++; A.unlock('boss'); bombs++; F.add(e.x, e.y, 'MOTHERSHIP DESTROYED', '#fde047', 28); }
    if (kills >= 500) A.unlock('k500');
  }

  function hurtShip(d) {
    if (ship.inv > 0) return;
    ship.sh -= d; ship.inv = 0.6;
    A.sfx('hurt'); A.shake(8);
    P.emit(ship.x, ship.y, { n: 16, color: ['#38bdf8', '#fff'], speed: 200 });
    if (ship.sh <= 0) {
      ship.sh = 0;
      P.emit(ship.x, ship.y, { n: 120, color: ['#a78bfa', '#38bdf8', '#fff', '#fde047'], speed: 450, life: 1.3 });
      A.sfx('explode');
      A.gameOver({
        score, title: 'Ship destroyed', text: `Wave ${wave} · ${kills} kills`,
        stats: [['Wave', wave], ['Kills', kills], ['Motherships', bossKills], ['Credits left', credits]],
        delay: 1100,
      });
    }
  }

  function update(dt) {
    const s = stats();
    droneAng += dt * 2.2;
    if (bombFlash > 0) bombFlash -= dt;
    if (ship.sh <= 0) return;
    if (credits >= 2000) A.unlock('rich');

    if (phase === 'shop') {
      updateLoot(dt, s);
      hud(); return;
    }
    // movement
    let mx = 0, my = 0;
    if (A.down('a', 'ArrowLeft')) mx -= 1;
    if (A.down('d', 'ArrowRight')) mx += 1;
    if (A.down('w', 'ArrowUp')) my -= 1;
    if (A.down('s', 'ArrowDown')) my += 1;
    if (touchTarget) { const dx = touchTarget.x - ship.x, dy = touchTarget.y - ship.y - 60, d = Math.hypot(dx, dy); if (d > 10) { mx = dx / d; my = dy / d; } }
    const ml = Math.hypot(mx, my) || 1;
    ship.vx += (mx / ml * s.speed - ship.vx) * Math.min(1, dt * 8);
    ship.vy += (my / ml * s.speed - ship.vy) * Math.min(1, dt * 8);
    ship.x = NKArcade.clamp(ship.x + ship.vx * dt, 15, W - 15);
    ship.y = NKArcade.clamp(ship.y + ship.vy * dt, 15, H - 15);
    if (ship.inv > 0) ship.inv -= dt;
    if (Math.abs(ship.vx) + Math.abs(ship.vy) > 80) P.emit(ship.x - Math.cos(ship.a) * 12, ship.y - Math.sin(ship.a) * 12, { n: 1, color: ['#38bdf8', '#a78bfa'], speed: 40, life: 0.3 });

    // aim
    let target = null;
    if (touchMode || (!mouse.moved && autoFire)) {
      let best = 1e9;
      for (const e of enemies) { const d = Math.hypot(e.x - ship.x, e.y - ship.y); if (d < best) { best = d; target = e; } }
      if (target) ship.a = Math.atan2(target.y - ship.y, target.x - ship.x);
    } else ship.a = Math.atan2(mouse.y - ship.y, mouse.x - ship.x);
    const firing = mouse.down || autoFire || (touchMode && target);
    ship.cd -= dt;
    if (firing && ship.cd <= 0 && waveT <= 1.5) {
      ship.cd = 1 / s.rate;
      const n = s.multi, spread = 0.09;
      for (let k = 0; k < n; k++) {
        const a = ship.a + (k - (n - 1) / 2) * spread;
        bullets.push({ x: ship.x + Math.cos(a) * 14, y: ship.y + Math.sin(a) * 14, vx: Math.cos(a) * 760, vy: Math.sin(a) * 760, d: s.dmg, t: 1 });
      }
      A.sfx('shoot');
    }
    // drones
    for (let k = 0; k < up.drone; k++) {
      const a = droneAng + k * TAU / up.drone;
      const dx = ship.x + Math.cos(a) * 40, dy = ship.y + Math.sin(a) * 40;
      if (Math.random() < dt * 3) {
        let best = 1e9, tg = null;
        for (const e of enemies) { const d = Math.hypot(e.x - dx, e.y - dy); if (d < best && d < 380) { best = d; tg = e; } }
        if (tg) { const aa = Math.atan2(tg.y - dy, tg.x - dx); bullets.push({ x: dx, y: dy, vx: Math.cos(aa) * 600, vy: Math.sin(aa) * 600, d: s.dmg * 0.7, t: 1, drone: true }); }
      }
    }

    // spawns
    if (waveT > 0) waveT -= dt;
    spawnT -= dt;
    if (spawnQ.length && spawnT <= 0 && waveT <= 1.5) {
      spawnT = Math.max(0.15, 0.8 - wave * 0.03);
      spawnEnemy(spawnQ.shift());
    }

    // bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.t -= dt;
      let hit = false;
      for (const e of enemies) {
        if ((b.x - e.x) ** 2 + (b.y - e.y) ** 2 < (e.r + 3) ** 2) {
          damage(e, b.d); hit = true;
          P.emit(b.x, b.y, { n: 3, color: '#fde047', speed: 90, life: 0.25 });
          if (e.type !== 'boss') { e.vx += b.vx * 0.02; e.vy += b.vy * 0.02; }
          break;
        }
      }
      if (hit || b.t <= 0 || b.x < -10 || b.x > W + 10 || b.y < -10 || b.y > H + 10) bullets.splice(i, 1);
    }
    for (let i = ebullets.length - 1; i >= 0; i--) {
      const b = ebullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt;
      if ((b.x - ship.x) ** 2 + (b.y - ship.y) ** 2 < (ship.r + 4) ** 2) { hurtShip(12); ebullets.splice(i, 1); continue; }
      if (b.x < -10 || b.x > W + 10 || b.y < -10 || b.y > H + 10) ebullets.splice(i, 1);
    }

    // enemies
    for (const e of enemies.slice()) {
      if (e.hit > 0) e.hit -= dt;
      e.a += e.spin * dt;
      const dx = ship.x - e.x, dy = ship.y - e.y, d = Math.hypot(dx, dy) || 1;
      if (e.type.startsWith('rock')) {
        e.x += e.vx * dt; e.y += e.vy * dt;
        if (e.x < -40) e.x = W + 40; if (e.x > W + 40) e.x = -40; if (e.y < -40) e.y = H + 40; if (e.y > H + 40) e.y = -40;
      } else if (e.type === 'chaser' || e.type === 'mini') {
        e.vx += (dx / d * e.sp - e.vx) * dt * 2; e.vy += (dy / d * e.sp - e.vy) * dt * 2;
        e.x += e.vx * dt; e.y += e.vy * dt; e.a = Math.atan2(e.vy, e.vx);
      } else if (e.type === 'gunner' || e.type === 'splitter') {
        const want = d > 260 ? 1 : d < 180 ? -1 : 0;
        e.vx += (dx / d * e.sp * want + (-dy / d) * e.sp * 0.6 - e.vx) * dt * 2;
        e.vy += (dy / d * e.sp * want + (dx / d) * e.sp * 0.6 - e.vy) * dt * 2;
        e.x = NKArcade.clamp(e.x + e.vx * dt, -20, W + 20); e.y = NKArcade.clamp(e.y + e.vy * dt, -20, H + 20);
        e.cd -= dt;
        if (e.cd <= 0 && e.type === 'gunner') {
          e.cd = Math.max(0.8, 2.2 - wave * 0.05);
          const a = Math.atan2(dy, dx);
          ebullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260 });
          A.sfx('laser');
        }
      } else if (e.type === 'boss') {
        if (e.y < 110) e.y += 60 * dt;
        e.x = W / 2 + Math.sin(A.time * 0.6) * 300;
        e.cd -= dt;
        if (e.cd <= 0) {
          e.phase = (e.phase + 1) % 3;
          const hpFrac = e.hp / e.max;
          if (e.phase === 0) { for (let k = 0; k < 18; k++) { const a = k * TAU / 18 + A.time; ebullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200 }); } }
          else if (e.phase === 1) { for (let k = -2; k <= 2; k++) { const a = Math.atan2(dy, dx) + k * 0.12; ebullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300 }); } }
          else { for (let k = 0; k < 2 + wave / 5; k++) spawnEnemy(hpFrac < 0.5 ? 'chaser' : 'mini', e.x, e.y + 40); }
          e.cd = 0.9 + hpFrac * 0.9;
          A.sfx('laser');
        }
      }
      if (!e.dead && d < e.r + ship.r) {
        hurtShip(e.type === 'boss' ? 30 : e.type === 'mini' ? 8 : 15);
        if (e.type !== 'boss') damage(e, 3);
        e.vx -= dx / d * 200; e.vy -= dy / d * 200;
      }
    }
    updateLoot(dt, s);

    if (!spawnQ.length && !enemies.length && waveT <= 0) {
      score += wave * 100;
      A.unlock('w1');
      if (wave + 1 >= 10) A.unlock('w10');
      if (wave + 1 >= 20) A.unlock('w20');
      ship.sh = Math.min(ship.max, ship.sh + ship.max * 0.25);
      phase = 'shop';
      A.sfx('win');
      ebullets = []; bullets = [];
    }
    hud();
  }
  function updateLoot(dt, s) {
    for (let i = loot.length - 1; i >= 0; i--) {
      const l = loot[i];
      const dx = ship.x - l.x, dy = ship.y - l.y, d = Math.hypot(dx, dy) || 1;
      const mag = phase === 'shop' ? 2000 : s.magnet;
      if (d < mag) { l.vx += dx / d * 900 * dt; l.vy += dy / d * 900 * dt; }
      l.vx *= Math.pow(0.1, dt); l.vy *= Math.pow(0.1, dt);
      l.x += l.vx * dt; l.y += l.vy * dt; l.t -= dt;
      if (d < 18) {
        if (l.type === 'cr') { credits += l.v; A.sfx('coin'); }
        else { ship.sh = Math.min(ship.max, ship.sh + l.v); A.sfx('power'); F.add(ship.x, ship.y - 20, '+' + l.v + ' shield', '#4ade80'); }
        loot.splice(i, 1);
      } else if (l.t <= 0) loot.splice(i, 1);
    }
  }
  function hud() {
    A.hud(`<span class="nk-h"><span>Score</span><b>${score.toLocaleString()}</b></span><span class="nk-h"><span>Wave</span><b>${wave}</b></span><span class="nk-h"><span>Credits</span><b>${credits}</b></span><span class="nk-h"><span>Bombs</span><b>${bombs}</b></span>`);
  }

  // ─── Render ───
  const stars = Array.from({ length: 160 }, () => ({ x: Math.random() * W, y: Math.random() * H, z: Math.random() }));
  function render(c) {
    c.fillStyle = '#03040a'; c.fillRect(0, 0, W, H);
    const t = performance.now() / 1000;
    for (const s of stars) {
      const x = (s.x - (ship ? ship.x * s.z * 0.05 : t * 10 * s.z)) % W;
      c.fillStyle = `rgba(200,210,255,${0.2 + s.z * 0.6})`;
      c.fillRect((x + W) % W, (s.y + t * 6 * s.z) % H, 1 + s.z, 1 + s.z);
    }
    const neb = c.createRadialGradient(W * 0.7, H * 0.3, 10, W * 0.7, H * 0.3, 400);
    neb.addColorStop(0, 'rgba(167,139,250,.12)'); neb.addColorStop(1, 'transparent');
    c.fillStyle = neb; c.fillRect(0, 0, W, H);
    if (!ship) { NKArcade.glowText(c, 'ASTRO RAMPAGE', W / 2, H / 2, 60, '#a78bfa'); return; }

    for (const l of loot) {
      c.fillStyle = l.type === 'cr' ? '#fde047' : '#4ade80';
      c.save(); c.translate(l.x, l.y); c.rotate(t * 4); c.fillRect(-4, -4, 8, 8); c.restore();
    }
    for (const e of enemies) drawEnemy(c, e);
    c.fillStyle = '#fde047';
    for (const b of bullets) { c.fillStyle = b.drone ? '#38bdf8' : '#fde047'; c.fillRect(b.x - 2, b.y - 2, 4, 4); }
    for (const b of ebullets) { c.fillStyle = '#f87171'; c.beginPath(); c.arc(b.x, b.y, 4.5, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(b.x, b.y, 2, 0, TAU); c.fill(); }
    // ship
    if (ship.sh > 0) {
      for (let k = 0; k < up.drone; k++) {
        const a = droneAng + k * TAU / up.drone;
        c.fillStyle = '#38bdf8'; c.beginPath(); c.arc(ship.x + Math.cos(a) * 40, ship.y + Math.sin(a) * 40, 5, 0, TAU); c.fill();
      }
      if (!(ship.inv > 0 && Math.sin(t * 40) > 0)) {
        c.save(); c.translate(ship.x, ship.y); c.rotate(ship.a);
        c.shadowColor = '#a78bfa'; c.shadowBlur = 16;
        c.fillStyle = '#e0e7ff';
        c.beginPath(); c.moveTo(16, 0); c.lineTo(-10, -11); c.lineTo(-5, 0); c.lineTo(-10, 11); c.closePath(); c.fill();
        c.fillStyle = '#a78bfa'; c.fillRect(-4, -3, 8, 6);
        c.restore(); c.shadowBlur = 0;
      }
      // shield ring
      c.strokeStyle = `rgba(56,189,248,${0.15 + 0.35 * ship.sh / ship.max})`; c.lineWidth = 2;
      c.beginPath(); c.arc(ship.x, ship.y, 22, -Math.PI / 2, -Math.PI / 2 + TAU * ship.sh / ship.max); c.stroke(); c.lineWidth = 1;
    }
    P.draw(c); F.draw(c);
    // bottom shield bar
    c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(20, H - 22, 220, 10);
    c.fillStyle = ship.sh / ship.max < 0.3 ? '#f87171' : '#38bdf8'; c.fillRect(20, H - 22, 220 * ship.sh / ship.max, 10);
    c.fillStyle = '#fff'; c.font = '700 11px system-ui'; c.textAlign = 'left'; c.fillText(`SHIELD ${Math.ceil(ship.sh)}/${ship.max}`, 248, H - 13);
    if (!mouse.moved && !touchMode && !autoFire && phase === 'fight') { c.fillStyle = 'rgba(255,255,255,.6)'; c.textAlign = 'center'; c.fillText('Aim with the mouse · hold click to fire · F toggles auto-fire', W / 2, H - 14); }
    if (bombFlash > 0) { c.fillStyle = `rgba(255,240,200,${bombFlash})`; c.fillRect(0, 0, W, H); }
    if (phase === 'fight' && waveT > 0.3) {
      c.globalAlpha = Math.min(1, waveT);
      NKArcade.glowText(c, wave % 5 === 0 ? `⚠ WAVE ${wave} — MOTHERSHIP` : `WAVE ${wave}`, W / 2, H / 2 - 120, 44, wave % 5 === 0 ? '#f87171' : '#a78bfa');
      c.globalAlpha = 1;
    }
    if (phase === 'shop') drawShop(c);
  }

  function drawEnemy(c, e) {
    c.save(); c.translate(e.x, e.y);
    const flash = e.hit > 0;
    if (e.type.startsWith('rock')) {
      c.rotate(e.a);
      c.fillStyle = flash ? '#fff' : '#475569'; c.strokeStyle = '#94a3b8'; c.lineWidth = 2;
      c.beginPath();
      e.verts.forEach((v, i) => { const a = i / e.verts.length * TAU; c.lineTo(Math.cos(a) * e.r * v, Math.sin(a) * e.r * v); });
      c.closePath(); c.fill(); c.stroke();
    } else if (e.type === 'chaser' || e.type === 'mini') {
      c.rotate(e.a);
      c.fillStyle = flash ? '#fff' : e.type === 'mini' ? '#c084fc' : '#f87171';
      c.shadowColor = c.fillStyle; c.shadowBlur = 10;
      c.beginPath(); c.moveTo(e.r, 0); c.lineTo(-e.r, -e.r * 0.8); c.lineTo(-e.r * 0.4, 0); c.lineTo(-e.r, e.r * 0.8); c.closePath(); c.fill();
    } else if (e.type === 'gunner') {
      c.rotate(A.time * 1.5);
      c.fillStyle = flash ? '#fff' : '#fb923c'; c.shadowColor = '#fb923c'; c.shadowBlur = 12;
      c.beginPath(); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; c.lineTo(Math.cos(a) * e.r, Math.sin(a) * e.r); } c.closePath(); c.fill();
      c.fillStyle = '#7c2d12'; c.beginPath(); c.arc(0, 0, 6, 0, TAU); c.fill();
    } else if (e.type === 'splitter') {
      c.rotate(A.time * -2);
      c.fillStyle = flash ? '#fff' : '#a855f7'; c.shadowColor = '#a855f7'; c.shadowBlur = 14;
      for (let i = 0; i < 4; i++) { c.rotate(TAU / 4); c.beginPath(); c.arc(e.r * 0.45, 0, e.r * 0.5, 0, TAU); c.fill(); }
    } else if (e.type === 'boss') {
      c.shadowColor = '#a78bfa'; c.shadowBlur = 30;
      c.fillStyle = flash ? '#fff' : '#312e81';
      c.beginPath(); c.ellipse(0, 0, e.r * 1.6, e.r * 0.7, 0, 0, TAU); c.fill();
      c.fillStyle = '#a78bfa'; c.beginPath(); c.ellipse(0, -12, e.r * 0.7, e.r * 0.45, 0, 0, TAU); c.fill();
      for (let i = 0; i < 8; i++) { const a = A.time * 2 + i * TAU / 8; c.fillStyle = i % 2 ? '#f472b6' : '#fde047'; c.beginPath(); c.arc(Math.cos(a) * e.r * 1.3, Math.sin(a) * e.r * 0.5, 4, 0, TAU); c.fill(); }
      c.shadowBlur = 0;
      c.restore();
      c.fillStyle = '#0009'; c.fillRect(W / 2 - 200, 50, 400, 10);
      c.fillStyle = '#a78bfa'; c.fillRect(W / 2 - 200, 50, 400 * Math.max(0, e.hp / e.max), 10);
      c.fillStyle = '#fff'; c.font = '800 11px system-ui'; c.textAlign = 'center'; c.fillText('MOTHERSHIP', W / 2, 44);
      return;
    }
    c.restore(); c.shadowBlur = 0;
  }

  function drawShop(c) {
    c.fillStyle = 'rgba(3,4,10,.86)'; c.fillRect(0, 0, W, H);
    NKArcade.glowText(c, `HANGAR — WAVE ${wave} CLEARED`, W / 2, 70, 32, '#a78bfa');
    c.font = '700 16px system-ui'; c.fillStyle = '#fde047'; c.textAlign = 'center';
    c.fillText(`Credits: ${credits}   ·   Shield ${Math.ceil(ship.sh)}/${ship.max}   ·   Bombs ${bombs}`, W / 2, 112);
    const hov = shopHover || { x: -1, y: -1 };
    shopRects().forEach((r, i) => {
      const lvl = up[r.u.id], maxed = lvl >= r.u.max, cost = r.u.cost(lvl), afford = credits >= cost && !maxed;
      const over = hov.x > r.x && hov.x < r.x + r.w && hov.y > r.y && hov.y < r.y + r.h;
      c.fillStyle = over ? 'rgba(167,139,250,.22)' : 'rgba(255,255,255,.05)';
      NKArcade.roundRect(c, r.x, r.y, r.w, r.h, 12); c.fill();
      c.strokeStyle = afford ? '#a78bfa' : 'rgba(255,255,255,.1)'; c.stroke();
      c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = '800 15px system-ui';
      c.fillText(`${i + 1}. ${r.u.name}`, r.x + 12, r.y + 24);
      c.fillStyle = 'rgba(255,255,255,.6)'; c.font = '12px system-ui'; c.fillText(r.u.desc, r.x + 12, r.y + 46);
      if (r.u.id !== 'bomb') {
        for (let k = 0; k < r.u.max; k++) { c.fillStyle = k < lvl ? '#a78bfa' : 'rgba(255,255,255,.12)'; c.fillRect(r.x + 12 + k * ((r.w - 24) / r.u.max), r.y + 62, (r.w - 24) / r.u.max - 3, 7); }
      }
      c.font = '800 15px system-ui'; c.fillStyle = maxed ? '#4ade80' : afford ? '#fde047' : '#f87171';
      c.fillText(maxed ? 'MAXED' : `${cost} cr`, r.x + 12, r.y + 100);
    });
    const over = hov.x > CONT.x && hov.x < CONT.x + CONT.w && hov.y > CONT.y && hov.y < CONT.y + CONT.h;
    c.fillStyle = over ? '#c4b5fd' : '#a78bfa'; NKArcade.roundRect(c, CONT.x, CONT.y, CONT.w, CONT.h, 14); c.fill();
    c.fillStyle = '#1e1b4b'; c.font = '900 18px system-ui'; c.textAlign = 'center'; c.fillText(`LAUNCH WAVE ${wave + 1} ▶`, W / 2, CONT.y + 34);
    c.fillStyle = 'rgba(255,255,255,.5)'; c.font = '12px system-ui'; c.fillText('Click a card or press 1–8 to buy · Enter to launch', W / 2, CONT.y + 80);
  }

  A.run(update, render);
})();
