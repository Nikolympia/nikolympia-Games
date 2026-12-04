/* Astro Rampage — twin-stick space shooter: waves, enemy types, bosses, between-wave upgrade shop. Real-time 3D (NK3D). */
import NK3D from '../nk3d.js';
(function () {
  'use strict';
  const W = 960, H = 600;
  const A = NKArcade.create({
    three: true,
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
  A.canvas.addEventListener('pointermove', (e) => { const p = A.toLogical(e.clientX, e.clientY); mouse.x = p.x; mouse.y = p.y; mouse.moved = true; if (e.pointerType === 'touch' && touchMode) touchTarget = p; shopHover = A.toOverlay(e.clientX, e.clientY); });
  A.canvas.addEventListener('pointerdown', (e) => {
    if (A.state !== 'playing') return;
    if (phase === 'shop') { const o = A.toOverlay(e.clientX, e.clientY); shopClick(o.x, o.y); return; }
    const p = A.toLogical(e.clientX, e.clientY);
    mouse.x = p.x; mouse.y = p.y;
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

  // ─── Render (3D) ───
  const U = 40;
  let V = null, T = null, S3 = null;
  NK3D.setup(A, {
    unit: U, space: true, hdr: 'moonless_golf', bg: 'none', bgIntensity: 0.9, exposure: 1.1, envIntensity: 0.6,
    sun: 3.2, sunDir: [-0.8, 0.9, -0.2], sunColor: 0xfff4e0, hemi: 0.12, hemiSky: 0x8899ff, hemiGround: 0x000000,
    camera: { tilt: 22, margin: 1.0, fov: 42 },
    bloom: { strength: 0.8, radius: 0.5, threshold: 0.82 },
    textures: ['bluemetal', 'carbon', 'earth', 'moon', 'rust'],
    models: ['drone'],
  }).then(build).catch((e) => console.error('3D init failed', e));

  function build(v) {
    V = v; T = V.THREE;
    const sc = V.scene;
    // planets far below the play plane
    const earthMat = V.mat('earth', { repeat: [1, 1], roughness: 0.8 });
    earthMat.normalScale && earthMat.normalScale.set(2, 2);
    const earth = new T.Mesh(new T.SphereGeometry(70, 96, 64), earthMat);
    earth.position.set(-42, -112, 78); earth.rotation.z = 0.35; sc.add(earth);
    const clouds = new T.Mesh(new T.SphereGeometry(70.6, 96, 64), new T.MeshStandardMaterial({ map: V.texture('tex/earth_clouds.png'), transparent: true, opacity: 0.85, depthWrite: false }));
    clouds.position.copy(earth.position); sc.add(clouds);
    const atmo = new T.Mesh(new T.SphereGeometry(73, 64, 48), new T.ShaderMaterial({
      transparent: true, side: T.BackSide, blending: T.AdditiveBlending, depthWrite: false,
      vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vP=mv.xyz; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying vec3 vN; varying vec3 vP; void main(){ float f=pow(1.0-abs(dot(normalize(-vP),vN)),3.0); gl_FragColor=vec4(0.35,0.6,1.0,1.0)*f*1.4; }',
    }));
    atmo.position.copy(earth.position); sc.add(atmo);
    const moon = new T.Mesh(new T.SphereGeometry(6, 48, 32), V.mat('moon', { repeat: [1, 1], roughness: 1 }));
    moon.position.set(32, -18, -30); sc.add(moon);

    // asteroid shapes: displaced icospheres with the real lunar texture
    const rockMat = V.mat('moon', { repeat: [1, 1], color: 0xb8aea4, roughness: 0.95 });
    const rockGeos = [];
    for (let k = 0; k < 6; k++) {
      const g = new T.IcosahedronGeometry(1, 3);
      const pa = g.attributes.position, vtx = new T.Vector3();
      const seed = k * 13.7;
      for (let i = 0; i < pa.count; i++) {
        vtx.fromBufferAttribute(pa, i);
        const n = Math.sin(vtx.x * 3.1 + seed) * Math.cos(vtx.y * 2.7 - seed) * 0.16 + Math.sin(vtx.z * 5.3 + seed * 2) * 0.07 + Math.sin((vtx.x + vtx.y) * 7 + seed) * 0.03;
        vtx.multiplyScalar(0.86 + n); pa.setXYZ(i, vtx.x, vtx.y * 0.85, vtx.z);
      }
      g.computeVertexNormals();
      // spherical UVs
      const uv = g.attributes.uv;
      for (let i = 0; i < pa.count; i++) { vtx.fromBufferAttribute(pa, i).normalize(); uv.setXY(i, 0.5 + Math.atan2(vtx.z, vtx.x) / (2 * Math.PI), 0.5 + Math.asin(vtx.y) / Math.PI); }
      rockGeos.push(g);
    }

    // player ship: titanium hull, carbon wings, glass canopy, twin engines
    const hullMat = V.mat('bluemetal', { size: 0.8, color: 0xffffff, metalness: 0.35, roughness: 0.4, env: 1.4 });
    const wingMat = V.mat('carbon', { size: 0.25, color: 0x9aa3b2, metalness: 0.5, roughness: 0.3 });
    const glass = new T.MeshPhysicalMaterial({ color: 0x7dd3fc, metalness: 0, roughness: 0.03, transmission: 0.6, thickness: 0.2, clearcoat: 1, emissive: 0x0369a1, emissiveIntensity: 0.25 });
    const accent = new T.MeshStandardMaterial({ color: 0x1e1b4b, emissive: 0xa78bfa, emissiveIntensity: 1.6 });
    const ship3 = new T.Group(), body = new T.Group(); ship3.add(body);
    const fus = new T.Mesh(new T.CapsuleGeometry(0.17, 0.75, 8, 20), hullMat); fus.rotation.z = -Math.PI / 2; fus.scale.set(1, 1, 0.75); fus.castShadow = true; body.add(fus);
    const nose = new T.Mesh(new T.ConeGeometry(0.17, 0.4, 20), hullMat); nose.rotation.z = -Math.PI / 2; nose.position.x = 0.62; nose.scale.set(1, 1, 0.75); body.add(nose);
    const canopy = new T.Mesh(new T.SphereGeometry(0.15, 20, 14), glass); canopy.scale.set(1.8, 0.8, 0.9); canopy.position.set(0.25, 0.1, 0); body.add(canopy);
    const wingShape = new T.Shape(); wingShape.moveTo(0.2, 0); wingShape.lineTo(-0.35, 0.72); wingShape.lineTo(-0.55, 0.72); wingShape.lineTo(-0.4, 0); wingShape.closePath();
    for (const sgn of [1, -1]) {
      const wg = new T.Mesh(new T.ExtrudeGeometry(wingShape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 }), wingMat);
      wg.rotation.x = Math.PI / 2; wg.scale.z = 1; wg.scale.y = sgn; wg.position.y = -0.02; wg.castShadow = true; body.add(wg);
      const tip = new T.Mesh(new T.BoxGeometry(0.22, 0.04, 0.04), accent); tip.position.set(-0.47, 0, 0.72 * sgn); body.add(tip);
      const eng = new T.Mesh(new T.CylinderGeometry(0.08, 0.1, 0.42, 14), hullMat); eng.rotation.z = Math.PI / 2; eng.position.set(-0.42, 0, 0.22 * sgn); body.add(eng);
    }
    const flameMat = new T.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false });
    const flames = [1, -1].map((sgn) => { const f = new T.Mesh(new T.ConeGeometry(0.07, 0.5, 12), flameMat); f.rotation.z = Math.PI / 2; f.position.set(-0.85, 0, 0.22 * sgn); body.add(f); return f; });
    const engLight = new T.PointLight(0x60a5fa, 3, 4, 2); engLight.position.set(-1, 0.2, 0); ship3.add(engLight);
    const shield = new T.Mesh(new T.SphereGeometry(0.85, 32, 20), new T.ShaderMaterial({
      uniforms: { k: { value: 0.5 } }, transparent: true, blending: T.AdditiveBlending, depthWrite: false,
      vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vP=mv.xyz; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform float k; varying vec3 vN; varying vec3 vP; void main(){ float f=pow(1.0-abs(dot(normalize(-vP),vN)),2.5); gl_FragColor=vec4(0.22,0.74,0.97,1.0)*f*k; }',
    }));
    shield.material.opacity = 0.2;
    ship3.add(shield);
    body.scale.setScalar(1.45);
    sc.add(ship3);
    // enemy prototypes
    const gunMat = V.mat('rust', { size: 0.8, color: 0xf97316, metalness: 0.6, roughness: 0.45 });
    const coreMat = new T.MeshStandardMaterial({ color: 0x220000, emissive: 0xff3b3b, emissiveIntensity: 2.5 });
    const podMat = new T.MeshPhysicalMaterial({ color: 0xa855f7, roughness: 0.2, clearcoat: 1, emissive: 0x3b0764, emissiveIntensity: 0.6 });
    const saucerMat = V.mat('bluemetal', { size: 2, color: 0x9ca3c9, metalness: 0.8, roughness: 0.3 });
    // shared shot meshes
    const bulletI = new T.InstancedMesh(new T.CapsuleGeometry(0.05, 0.3, 4, 8), new T.MeshBasicMaterial({ color: 0xfff3b0 }), 600); bulletI.count = 0; bulletI.frustumCulled = false; sc.add(bulletI);
    const ebI = new T.InstancedMesh(new T.SphereGeometry(0.09, 10, 8), new T.MeshBasicMaterial({ color: 0xffd0d0 }), 400); ebI.count = 0; ebI.frustumCulled = false; sc.add(ebI);
    const lootI = new T.InstancedMesh(new T.OctahedronGeometry(0.13, 0), new T.MeshPhysicalMaterial({ color: 0xffd34d, metalness: 1, roughness: 0.15, emissive: 0x8a5a00, emissiveIntensity: 0.6 }), 300); lootI.count = 0; lootI.frustumCulled = false;
    lootI.instanceColor = new T.InstancedBufferAttribute(new Float32Array(900).fill(1), 3); sc.add(lootI);
    const droneMeshes = [];
    for (let k = 0; k < 4; k++) { const d = new T.Mesh(new T.SphereGeometry(0.12, 16, 12), new T.MeshStandardMaterial({ color: 0x0c4a6e, emissive: 0x38bdf8, emissiveIntensity: 2 })); d.visible = false; sc.add(d); droneMeshes.push(d); }
    S3 = { sc, earth, clouds, moon, rockGeos, rockMat, ship3, body, flames, engLight, shield, gunMat, coreMat, podMat, saucerMat, bulletI, ebI, lootI, droneMeshes, pool: new Map() };
  }

  function makeEnemy3D(e) {
    const g = new T.Group();
    if (e.type.startsWith('rock')) {
      const m = new T.Mesh(S3.rockGeos[(Math.random() * S3.rockGeos.length) | 0], S3.rockMat);
      const r = e.r / U * 1.05; m.scale.set(r, r, r); m.castShadow = m.receiveShadow = true; g.add(m); g.spinner = m;
      g.spinAxis = new T.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    } else if (e.type === 'chaser' || e.type === 'mini') {
      const m = V.model('drone', { size: e.r / U * 2.6, center: true, cloneMat: true });
      const tint = e.type === 'mini' ? 0xc084fc : 0xef4444;
      m.root.traverse((c) => { if (c.isMesh) { c.material.color.lerp(new T.Color(tint), 0.5); c.material.emissive = new T.Color(tint); c.material.emissiveIntensity = 0.25; } });
      g.add(m.root); g.facer = m.root;
    } else if (e.type === 'gunner') {
      const hex = new T.Mesh(new T.CylinderGeometry(0.46, 0.5, 0.26, 6), S3.gunMat); hex.castShadow = true; g.add(hex);
      const core = new T.Mesh(new T.SphereGeometry(0.18, 16, 12), S3.coreMat); core.position.y = 0.16; g.add(core);
      for (let i = 0; i < 3; i++) { const b = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.5, 8), S3.gunMat); b.rotation.z = Math.PI / 2; b.position.set(Math.cos(i * 2.09) * 0.45, 0.05, Math.sin(i * 2.09) * 0.45); b.rotation.y = -i * 2.09; g.add(b); }
      g.spinner2 = g;
    } else if (e.type === 'splitter') {
      const hub = new T.Group();
      for (let i = 0; i < 4; i++) { const p = new T.Mesh(new T.SphereGeometry(0.27, 20, 14), S3.podMat); p.position.set(Math.cos(i * Math.PI / 2) * 0.28, 0, Math.sin(i * Math.PI / 2) * 0.28); p.castShadow = true; hub.add(p); }
      g.add(hub); g.spinner2 = hub;
    } else if (e.type === 'boss') {
      const pts = [];
      for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new T.Vector2(Math.sin(t * Math.PI) * 2.4 * (1 - t * 0.15) + 0.05, (t - 0.5) * 0.9)); }
      const hull = new T.Mesh(new T.LatheGeometry(pts, 64), S3.saucerMat); hull.scale.set(1, 0.6, 1); hull.castShadow = true; g.add(hull);
      const dome = new T.Mesh(new T.SphereGeometry(0.9, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshPhysicalMaterial({ color: 0xc4b5fd, transmission: 0.5, roughness: 0.05, thickness: 0.5, emissive: 0x6d28d9, emissiveIntensity: 0.5 }));
      dome.position.y = 0.2; g.add(dome);
      const lights = new T.Group();
      for (let i = 0; i < 14; i++) { const l = new T.Mesh(new T.SphereGeometry(0.1, 10, 8), new T.MeshBasicMaterial({ color: i % 2 ? 0xf472b6 : 0xfde047 })); l.position.set(Math.cos(i / 14 * Math.PI * 2) * 2.25, 0, Math.sin(i / 14 * Math.PI * 2) * 2.25); lights.add(l); }
      g.add(lights); g.spinner2 = lights;
      const bl = new T.PointLight(0xa78bfa, 8, 12, 2); bl.position.y = -1; g.add(bl);
    }
    return g;
  }

  function render(c, dt) {
    dt = dt || 1 / 60;
    if (!V || !S3) { c.fillStyle = '#9fb3c8'; c.font = '700 16px system-ui'; c.textAlign = 'center'; c.fillText('Loading 3D…', W / 2, H / 2); return; }
    const t = performance.now() / 1000;
    S3.earth.rotation.y += dt * 0.01; S3.clouds.rotation.y += dt * 0.014; S3.moon.rotation.y += dt * 0.02;
    if (!ship) {
      V.orbit(dt, 0.03);
      S3.ship3.visible = true; V.toWorld(W / 2 + Math.cos(t * 0.6) * 160, H / 2 + Math.sin(t * 0.6) * 90, 0.4, S3.ship3.position);
      S3.ship3.rotation.y = -(t * 0.6 + Math.PI / 2) + Math.PI; S3.body.rotation.x = 0.3;
      V.render(dt);
      return;
    }
    if (V.cam.yaw !== 0) V.setYaw(0);
    // enemies
    const seen = new Set();
    for (const e of enemies) {
      let g = S3.pool.get(e);
      if (!g) { g = makeEnemy3D(e); S3.sc.add(g); S3.pool.set(e, g); }
      seen.add(e);
      V.toWorld(e.x, e.y, e.type === 'boss' ? 0.9 : 0.4, g.position);
      if (g.spinner) g.spinner.rotateOnAxis(g.spinAxis, dt * (e.spin || 1) * 1.2);
      if (g.facer) g.facer.rotation.y = -e.a + Math.PI / 2;
      if (g.spinner2) g.spinner2.rotation.y += dt * (e.type === 'boss' ? 0.8 : 1.5);
      g.traverse((m) => { if (m.isMesh && m.material.emissive && m.material !== S3.coreMat) { if (e.hit > 0) { m.userData.e0 ??= m.material.emissiveIntensity; } } });
      g.scale.setScalar(e.hit > 0 ? 1.12 : 1);
    }
    for (const [e, g] of S3.pool) if (!seen.has(e)) { S3.sc.remove(g); S3.pool.delete(e); }
    // ship
    const alive = ship.sh > 0;
    S3.ship3.visible = alive && !(ship.inv > 0 && Math.sin(t * 40) > 0);
    V.toWorld(ship.x, ship.y, 0.45, S3.ship3.position);
    S3.ship3.rotation.y = -ship.a;
    S3.body.rotation.x += ((-ship.vy * Math.cos(ship.a) + ship.vx * Math.sin(ship.a)) / 600 - S3.body.rotation.x) * Math.min(1, dt * 6);
    const moving = Math.hypot(ship.vx, ship.vy) > 40;
    S3.flames.forEach((f) => { const k = (moving ? 1.4 : 0.7) + Math.random() * 0.3; f.scale.set(1, k, 1); f.position.x = -0.62 - 0.25 * k; });
    S3.shield.material.uniforms.k.value = 0.25 + 0.6 * ship.sh / ship.max + (ship.inv > 0 ? 0.6 : 0);
    S3.droneMeshes.forEach((d, k) => { d.visible = alive && k < up.drone; if (!d.visible) return; const a = droneAng + k * Math.PI * 2 / up.drone; V.toWorld(ship.x + Math.cos(a) * 40, ship.y + Math.sin(a) * 40, 0.5, d.position); });
    // bullets / enemy bullets / loot (instanced)
    const M = S3.m || (S3.m = new T.Matrix4()), Q = S3.q || (S3.q = new T.Quaternion()), P3 = S3.p3 || (S3.p3 = new T.Vector3()), SC = S3.s3 || (S3.s3 = new T.Vector3(1, 1, 1)), AX = S3.ax || (S3.ax = new T.Vector3(0, 1, 0)), ZX = S3.zx || (S3.zx = new T.Vector3(0, 0, 1));
    let n = 0;
    for (const b of bullets) { if (n >= 600) break; Q.setFromAxisAngle(AX, -Math.atan2(b.vy, b.vx)); const q2 = S3.q2 || (S3.q2 = new T.Quaternion()); q2.setFromAxisAngle(ZX, Math.PI / 2); Q.multiply(q2); M.compose(V.toWorld(b.x, b.y, 0.45, P3), Q, SC); S3.bulletI.setMatrixAt(n++, M); }
    S3.bulletI.count = n; S3.bulletI.instanceMatrix.needsUpdate = true;
    n = 0; for (const b of ebullets) { if (n >= 400) break; M.makeTranslation(V.toWorld(b.x, b.y, 0.45, P3)); S3.ebI.setMatrixAt(n++, M); }
    S3.ebI.count = n; S3.ebI.instanceMatrix.needsUpdate = true;
    n = 0; const C = S3.col || (S3.col = new T.Color());
    for (const l of loot) { if (n >= 300) break; Q.setFromAxisAngle(AX, t * 4 + l.x); M.compose(V.toWorld(l.x, l.y, 0.4 + Math.sin(t * 5 + l.y) * 0.05, P3), Q, SC); S3.lootI.setMatrixAt(n, M); C.set(l.type === 'cr' ? 0xffffff : 0x4ade80); S3.lootI.setColorAt(n++, C); }
    S3.lootI.count = n; S3.lootI.instanceMatrix.needsUpdate = true; S3.lootI.instanceColor.needsUpdate = true;
    // glow for shots
    const ex = [];
    for (const b of bullets) ex.push({ ...V.toWorld(b.x, b.y, 0.45, P3), color: b.drone ? '#38bdf8' : '#fde047', size: 0.5, a: 0.7 });
    for (const b of ebullets) ex.push({ ...V.toWorld(b.x, b.y, 0.45, P3), color: '#f87171', size: 0.7, a: 0.9 });
    V.extraParticles = ex.map((p) => ({ x: p.x, y: p.y, z: p.z, color: p.color, size: p.size, a: p.a }));
    V.syncParticles(0.45);
    V.render(dt);

    // ── overlay ──
    V.drawFloaters(c, 1);
    const boss = enemies.find((e) => e.type === 'boss');
    if (boss) {
      c.fillStyle = '#0009'; NKArcade.roundRect(c, W / 2 - 200, 50, 400, 10, 5); c.fill();
      const bg = c.createLinearGradient(W / 2 - 200, 0, W / 2 + 200, 0); bg.addColorStop(0, '#f472b6'); bg.addColorStop(1, '#a78bfa');
      c.fillStyle = bg; NKArcade.roundRect(c, W / 2 - 200, 50, 400 * Math.max(0, boss.hp / boss.max), 10, 5); c.fill();
      c.fillStyle = '#fff'; c.font = '800 11px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('MOTHERSHIP', W / 2, 42);
    }
    c.fillStyle = 'rgba(0,0,0,.55)'; NKArcade.roundRect(c, 14, H - 30, 330, 22, 8); c.fill();
    c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(20, H - 24, 200, 10);
    const sg = c.createLinearGradient(20, 0, 220, 0); sg.addColorStop(0, ship.sh / ship.max < 0.3 ? '#f87171' : '#0ea5e9'); sg.addColorStop(1, ship.sh / ship.max < 0.3 ? '#fca5a5' : '#a78bfa');
    c.fillStyle = sg; c.fillRect(20, H - 24, 200 * Math.max(0, ship.sh) / ship.max, 10);
    c.fillStyle = '#fff'; c.font = '700 11px system-ui'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(`SHIELD ${Math.ceil(Math.max(0, ship.sh))}/${ship.max}`, 228, H - 19);
    if (!mouse.moved && !touchMode && !autoFire && phase === 'fight') { c.fillStyle = 'rgba(255,255,255,.75)'; c.textAlign = 'center'; c.fillText('Aim with the mouse · hold click to fire · F toggles auto-fire', W / 2, H - 50); }
    if (bombFlash > 0) { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = `rgba(255,240,200,${bombFlash})`; c.fillRect(0, 0, c.canvas.width, c.canvas.height); c.restore(); }
    if (phase === 'fight' && waveT > 0.3) {
      c.globalAlpha = Math.min(1, waveT);
      NKArcade.glowText(c, wave % 5 === 0 ? `⚠ WAVE ${wave} — MOTHERSHIP` : `WAVE ${wave}`, W / 2, H / 2 - 120, 44, wave % 5 === 0 ? '#f87171' : '#a78bfa');
      c.globalAlpha = 1;
    }
    if (phase === 'shop') drawShop(c);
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

  // score so far counts even if you quit mid-run (Hub, menu, restart, closing the tab)
  A.liveScore = () => ({ score, text: `Wave ${wave} · ${kills} kills (quit)` });
  A.run(update, render);
})();
