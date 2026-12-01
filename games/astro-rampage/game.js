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
  function nebula(g, w, h) {
    g.fillStyle = '#02030a'; g.fillRect(0, 0, w, h);
    const r = NKArcade.rng(77);
    const blobs = [['167,139,250', 0.7, 0.3, 380], ['56,189,248', 0.2, 0.7, 340], ['244,114,182', 0.85, 0.85, 260], ['253,224,71', 0.4, 0.15, 180]];
    for (const [col, fx, fy, rad] of blobs) {
      for (let k = 0; k < 14; k++) {
        const x = fx * w + (r() - 0.5) * rad, y = fy * h + (r() - 0.5) * rad * 0.7, rr = rad * (0.3 + r() * 0.5);
        const gr = g.createRadialGradient(x, y, 0, x, y, rr);
        gr.addColorStop(0, `rgba(${col},${0.05 + r() * 0.05})`); gr.addColorStop(1, `rgba(${col},0)`);
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
      }
    }
    for (let i = 0; i < 380; i++) { const s = r() < 0.95 ? r() * 1.2 + 0.3 : 2.2; g.fillStyle = `rgba(${200 + r() * 55 | 0},${200 + r() * 55 | 0},255,${0.3 + r() * 0.7})`; g.fillRect(r() * w, r() * h, s, s); }
    // distant planet
    const px = w * 0.12, py = h * 0.22, pr = 70;
    const pg = g.createRadialGradient(px - 25, py - 25, 5, px, py, pr);
    pg.addColorStop(0, '#93c5fd'); pg.addColorStop(0.5, '#1e3a8a'); pg.addColorStop(1, '#020617');
    g.fillStyle = pg; g.beginPath(); g.arc(px, py, pr, 0, 7); g.fill();
    g.strokeStyle = 'rgba(147,197,253,.35)'; g.lineWidth = 3; g.beginPath(); g.ellipse(px, py, pr * 1.6, pr * 0.35, -0.3, 0, 7); g.stroke();
    NKArcade.vignette(g, w, h, 0.6);
  }
  const shipSprite = () => NKArcade.sprite('ship', 48, 40, (g) => {
    g.translate(20, 20);
    // wings
    const wg = g.createLinearGradient(-14, -18, -14, 18); wg.addColorStop(0, '#6366f1'); wg.addColorStop(0.5, '#c7d2fe'); wg.addColorStop(1, '#4338ca');
    g.fillStyle = wg; g.beginPath(); g.moveTo(4, 0); g.lineTo(-12, -18); g.lineTo(-18, -16); g.lineTo(-10, 0); g.lineTo(-18, 16); g.lineTo(-12, 18); g.closePath(); g.fill();
    // hull
    const hg = g.createLinearGradient(0, -8, 0, 8); hg.addColorStop(0, '#f8fafc'); hg.addColorStop(0.5, '#cbd5e1'); hg.addColorStop(1, '#64748b');
    g.fillStyle = hg; g.beginPath(); g.moveTo(26, 0); g.lineTo(6, -7); g.lineTo(-14, -5); g.lineTo(-16, 0); g.lineTo(-14, 5); g.lineTo(6, 7); g.closePath(); g.fill();
    // cockpit
    const cg = g.createLinearGradient(4, -4, 14, 4); cg.addColorStop(0, '#e0f2fe'); cg.addColorStop(1, '#0369a1');
    g.fillStyle = cg; g.beginPath(); g.ellipse(9, 0, 7, 3.5, 0, 0, 7); g.fill();
    g.fillStyle = '#a78bfa'; g.fillRect(-12, -15, 6, 3); g.fillRect(-12, 12, 6, 3);
    g.fillStyle = '#334155'; g.fillRect(-18, -4, 4, 8);
  });
  function makeRock(e) {
    const s = Math.ceil(e.r * 2.4), c = document.createElement('canvas');
    c.width = c.height = s * 2; const g = c.getContext('2d'); g.scale(2, 2); g.translate(s / 2, s / 2);
    const pathFn = () => { g.beginPath(); e.verts.forEach((v, i) => { const a = i / e.verts.length * Math.PI * 2; g.lineTo(Math.cos(a) * e.r * v, Math.sin(a) * e.r * v); }); g.closePath(); };
    const gr = g.createRadialGradient(-e.r * 0.4, -e.r * 0.4, 2, 0, 0, e.r * 1.1);
    gr.addColorStop(0, '#a8a29e'); gr.addColorStop(0.6, '#57534e'); gr.addColorStop(1, '#1c1917');
    pathFn(); g.fillStyle = gr; g.fill();
    g.save(); pathFn(); g.clip();
    const r = NKArcade.rng((e.r * 1000 + e.verts[0] * 9999) | 0);
    for (let i = 0; i < e.r / 3 + 2; i++) {
      const x = (r() - 0.5) * e.r * 1.4, y = (r() - 0.5) * e.r * 1.4, cr = 2 + r() * e.r * 0.22;
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(x, y, cr, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.arc(x - cr * 0.3, y - cr * 0.3, cr * 0.6, 0, 7); g.fill();
    }
    for (let i = 0; i < e.r * 4; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.15})`; g.fillRect((r() - 0.5) * e.r * 2, (r() - 0.5) * e.r * 2, 1.5, 1.5); }
    g.restore();
    pathFn(); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 1.5; g.stroke();
    c.s = s;
    return c;
  }
  const fighterSprite = (col, key) => NKArcade.sprite('ftr' + key, 32, 28, (g) => {
    g.translate(14, 14);
    const gr = g.createLinearGradient(0, -12, 0, 12); gr.addColorStop(0, NKArcade.shade(col, 0.4)); gr.addColorStop(0.5, col); gr.addColorStop(1, NKArcade.shade(col, -0.5));
    g.fillStyle = gr; g.beginPath(); g.moveTo(14, 0); g.lineTo(-4, -12); g.lineTo(-12, -11); g.lineTo(-6, 0); g.lineTo(-12, 11); g.lineTo(-4, 12); g.closePath(); g.fill();
    g.fillStyle = '#1f2937'; g.beginPath(); g.moveTo(10, 0); g.lineTo(0, -4); g.lineTo(0, 4); g.closePath(); g.fill();
    g.fillStyle = '#fef08a'; g.fillRect(-12, -2, 3, 4);
  });
  const gunnerSprite = () => NKArcade.sprite('gunner', 44, 44, (g) => {
    g.translate(22, 22);
    const gr = g.createRadialGradient(-6, -6, 2, 0, 0, 20); gr.addColorStop(0, '#fed7aa'); gr.addColorStop(0.5, '#ea580c'); gr.addColorStop(1, '#431407');
    g.fillStyle = gr; g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.lineTo(Math.cos(a) * 19, Math.sin(a) * 19); } g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#1c1917'; g.beginPath(); g.arc(0, 0, 8, 0, 7); g.fill();
    g.fillStyle = '#f87171'; g.beginPath(); g.arc(0, 0, 4, 0, 7); g.fill();
  });
  const podSprite = (r, key) => NKArcade.sprite('pod' + key, r * 2 + 4, r * 2 + 4, (g) => {
    g.translate(r + 2, r + 2);
    const gr = g.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r); gr.addColorStop(0, '#f5d0fe'); gr.addColorStop(0.5, '#a855f7'); gr.addColorStop(1, '#3b0764');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, r * 0.65, 0, 7); g.stroke();
  });

  const stars = Array.from({ length: 90 }, () => ({ x: Math.random() * W, y: Math.random() * H, z: 0.3 + Math.random() * 0.7 }));
  function render(c) {
    const t = performance.now() / 1000;
    c.drawImage(A.layer('neb', nebula), 0, 0, W, H);
    const ox = ship ? (ship.x - W / 2) : Math.sin(t * 0.2) * 100, oy = ship ? (ship.y - H / 2) : 0;
    for (const s of stars) {
      const x = ((s.x - ox * s.z * 0.15) % W + W) % W, y = ((s.y - oy * s.z * 0.15 + t * 14 * s.z) % H + H) % H;
      c.fillStyle = `rgba(220,230,255,${s.z})`; c.fillRect(x, y, s.z * 2, s.z * 2);
    }
    if (!ship) { NKArcade.glowText(c, 'ASTRO RAMPAGE', W / 2, H / 2, 60, '#a78bfa'); return; }

    for (const l of loot) {
      const col = l.type === 'cr' ? '#fde047' : '#4ade80';
      NKArcade.glow(c, l.x, l.y, 12, col, 0.5);
      c.save(); c.translate(l.x, l.y); c.rotate(t * 4);
      c.fillStyle = col; c.beginPath(); c.moveTo(0, -5); c.lineTo(4, 0); c.lineTo(0, 5); c.lineTo(-4, 0); c.closePath(); c.fill();
      c.restore();
    }
    for (const e of enemies) drawEnemy(c, e);
    for (const b of bullets) {
      const col = b.drone ? '#38bdf8' : '#fde047';
      NKArcade.glow(c, b.x, b.y, 10, col, 0.7);
      c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(b.x - b.vx * 0.012, b.y - b.vy * 0.012); c.stroke();
    }
    c.lineWidth = 1;
    for (const b of ebullets) { NKArcade.glow(c, b.x, b.y, 14, '#f87171', 0.8); c.fillStyle = '#fff'; c.beginPath(); c.arc(b.x, b.y, 2.5, 0, 7); c.fill(); }
    if (ship.sh > 0) {
      for (let k = 0; k < up.drone; k++) {
        const a = droneAng + k * Math.PI * 2 / up.drone, dx = ship.x + Math.cos(a) * 40, dy = ship.y + Math.sin(a) * 40;
        NKArcade.glow(c, dx, dy, 14, '#38bdf8', 0.6);
        c.fillStyle = '#e0f2fe'; c.beginPath(); c.arc(dx, dy, 4, 0, 7); c.fill();
      }
      if (!(ship.inv > 0 && Math.sin(t * 40) > 0)) {
        const moving = Math.hypot(ship.vx, ship.vy) > 40;
        c.save(); c.translate(ship.x, ship.y); c.rotate(ship.a);
        const fl = 10 + (moving ? 10 : 4) + Math.random() * 6;
        NKArcade.glow(c, -18, 0, fl, '#38bdf8', 0.8);
        c.fillStyle = '#e0f2fe'; c.beginPath(); c.moveTo(-16, -3); c.lineTo(-16 - fl * 0.8, 0); c.lineTo(-16, 3); c.fill();
        c.drawImage(shipSprite(), -20, -20, 48, 40);
        c.restore();
      }
      c.strokeStyle = `rgba(56,189,248,${0.15 + 0.35 * ship.sh / ship.max})`; c.lineWidth = 2;
      c.beginPath(); c.arc(ship.x, ship.y, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ship.sh / ship.max); c.stroke(); c.lineWidth = 1;
    }
    P.draw(c); F.draw(c);
    c.fillStyle = 'rgba(0,0,0,.5)'; NKArcade.roundRect(c, 14, H - 30, 330, 22, 8); c.fill();
    c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(20, H - 24, 200, 10);
    const sg = c.createLinearGradient(20, 0, 220, 0); sg.addColorStop(0, ship.sh / ship.max < 0.3 ? '#f87171' : '#0ea5e9'); sg.addColorStop(1, ship.sh / ship.max < 0.3 ? '#fca5a5' : '#a78bfa');
    c.fillStyle = sg; c.fillRect(20, H - 24, 200 * ship.sh / ship.max, 10);
    c.fillStyle = '#fff'; c.font = '700 11px system-ui'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(`SHIELD ${Math.ceil(ship.sh)}/${ship.max}`, 228, H - 19);
    if (!mouse.moved && !touchMode && !autoFire && phase === 'fight') { c.fillStyle = 'rgba(255,255,255,.7)'; c.textAlign = 'center'; c.fillText('Aim with the mouse · hold click to fire · F toggles auto-fire', W / 2, H - 50); }
    if (bombFlash > 0) { c.fillStyle = `rgba(255,240,200,${bombFlash})`; c.fillRect(0, 0, W, H); }
    if (phase === 'fight' && waveT > 0.3) {
      c.globalAlpha = Math.min(1, waveT);
      NKArcade.glowText(c, wave % 5 === 0 ? `⚠ WAVE ${wave} — MOTHERSHIP` : `WAVE ${wave}`, W / 2, H / 2 - 120, 44, wave % 5 === 0 ? '#f87171' : '#a78bfa');
      c.globalAlpha = 1;
    }
    if (phase === 'shop') drawShop(c);
  }

  function drawEnemy(c, e) {
    const flash = e.hit > 0;
    if (e.type.startsWith('rock')) {
      if (!e.img) e.img = makeRock(e);
      c.save(); c.translate(e.x, e.y); c.rotate(e.a);
      c.drawImage(e.img, -e.img.s / 2, -e.img.s / 2, e.img.s, e.img.s);
      c.restore();
      if (flash) NKArcade.glow(c, e.x, e.y, e.r * 1.2, '#ffffff', 0.5);
      return;
    }
    if (e.type === 'boss') {
      NKArcade.glow(c, e.x, e.y, e.r * 2.6, '#a78bfa', 0.35);
      c.save(); c.translate(e.x, e.y);
      const hg = c.createLinearGradient(0, -e.r * 0.7, 0, e.r * 0.7);
      hg.addColorStop(0, flash ? '#fff' : '#6366f1'); hg.addColorStop(0.5, '#312e81'); hg.addColorStop(1, '#0f0a2e');
      c.fillStyle = hg; c.beginPath(); c.ellipse(0, 0, e.r * 1.6, e.r * 0.62, 0, 0, 7); c.fill();
      c.strokeStyle = 'rgba(199,210,254,.5)'; c.lineWidth = 2; c.stroke();
      const dg = c.createRadialGradient(-10, -24, 2, 0, -12, e.r * 0.7); dg.addColorStop(0, '#f5f3ff'); dg.addColorStop(0.4, '#a78bfa'); dg.addColorStop(1, '#4c1d95');
      c.fillStyle = dg; c.beginPath(); c.ellipse(0, -12, e.r * 0.7, e.r * 0.45, 0, Math.PI, 0); c.fill();
      for (let i = 0; i < 10; i++) { const a = A.time * 2 + i * Math.PI / 5; const lx = Math.cos(a) * e.r * 1.3, ly = Math.sin(a) * e.r * 0.42 + 6; NKArcade.glow(c, lx, ly, 10, i % 2 ? '#f472b6' : '#fde047', 0.9); }
      c.restore();
      c.fillStyle = '#0009'; NKArcade.roundRect(c, W / 2 - 200, 50, 400, 10, 5); c.fill();
      const bg = c.createLinearGradient(W / 2 - 200, 0, W / 2 + 200, 0); bg.addColorStop(0, '#f472b6'); bg.addColorStop(1, '#a78bfa');
      c.fillStyle = bg; NKArcade.roundRect(c, W / 2 - 200, 50, 400 * Math.max(0, e.hp / e.max), 10, 5); c.fill();
      c.fillStyle = '#fff'; c.font = '800 11px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('MOTHERSHIP', W / 2, 42);
      return;
    }
    c.save(); c.translate(e.x, e.y);
    if (e.type === 'chaser' || e.type === 'mini') {
      const col = e.type === 'mini' ? '#c084fc' : '#ef4444';
      NKArcade.glow(c, 0, 0, e.r * 2, col, 0.3);
      c.rotate(e.a);
      const sc = e.r / 14;
      c.drawImage(fighterSprite(col, e.type), -14 * sc, -14 * sc, 32 * sc, 28 * sc);
    } else if (e.type === 'gunner') {
      c.rotate(A.time * 1.5);
      c.drawImage(gunnerSprite(), -22, -22, 44, 44);
    } else if (e.type === 'splitter') {
      c.rotate(A.time * -2);
      for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.drawImage(podSprite(11, 'sp'), e.r * 0.45 - 13, -13, 26, 26); }
    }
    c.restore();
    if (flash) NKArcade.glow(c, e.x, e.y, e.r * 1.4, '#ffffff', 0.6);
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
