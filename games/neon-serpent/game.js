/* Neon Serpent — snake with combos, power-ups, hunters, levels and 3 modes. Rendered in real-time 3D (NK3D). */
import NK3D from '../nk3d.js';
(function () {
  'use strict';
  const COLS = 32, ROWS = 24, CELL = 25;
  const A = NKArcade.create({
    three: true,
    id: 'neon-serpent',
    collection: 'neon_serpent_leaderboard',
    title: 'Neon Serpent',
    tagline: 'Snake, evolved: combos, power-ups, hunters and a maze that fights back.',
    width: COLS * CELL, height: ROWS * CELL,
    accent: '#4ade80', accent2: '#f472b6',
    unit: (s) => Number(s).toLocaleString() + ' pts',
    xpFromScore: (s) => s / 40,
    controls: 'Arrows / WASD to steer · Swipe on mobile · Space = dash (when charged) · P pause',
    modes: [
      { id: 'classic', name: 'Classic', desc: 'Walls kill. Obstacles grow.' },
      { id: 'wrap', name: 'Portal', desc: 'Edges wrap around.' },
      { id: 'maze', name: 'Maze', desc: 'New maze every level. ×1.5 score.' },
    ],
    howTo: [
      'Eat <b>orbs</b> to grow. Eat again within 3 seconds to build a <b>combo</b> (up to ×6).',
      '<b>Gold orbs</b> are worth 5× and vanish fast. <b>Blue orbs</b> shrink you by 3 (great in tight spots).',
      'Power-ups: <b>Ghost</b> (pass through yourself), <b>Magnet</b> (pulls orbs), <b>Slow-mo</b>, <b>Double</b> score.',
      'Every 8 orbs = <b>level up</b>: faster speed, new obstacles, and from level 3 <b>hunters</b> roam the board.',
      'Your <b>dash</b> charges as you eat — press <b>Space</b> to burst forward 4 tiles (jumps over a hunter!).',
    ],
    achievements: [
      { id: 'bite', name: 'First Bite', desc: 'Eat your first orb.' },
      { id: 'len25', name: 'Long Boi', desc: 'Reach length 25.' },
      { id: 'len60', name: 'Megaserpent', desc: 'Reach length 60.' },
      { id: 'combo6', name: 'Combo Fiend', desc: 'Hit a ×6 combo.' },
      { id: 'lv5', name: 'Level 5', desc: 'Reach level 5.' },
      { id: 'lv10', name: 'Level 10', desc: 'Reach level 10.' },
      { id: 'gold5', name: 'Gold Rush', desc: 'Eat 5 gold orbs in one run.' },
      { id: 's2k', name: '2,000 Club', desc: 'Score 2,000 points.' },
      { id: 's10k', name: '10K Legend', desc: 'Score 10,000 points.' },
      { id: 'dashkill', name: 'Hunter Hopper', desc: 'Dash over a hunter.' },
      { id: 'veteran', name: 'Veteran', desc: 'Play 10 runs.' },
    ],
  });
  const { ctx, particles: P, floaters: F } = A;

  let snake, dir, queue, grow, foods, walls, hunters, powers, score, level, eaten, combo, comboT,
    stepT, alive, effects, dashCharge, goldEaten, maxLen, deathT, wallSet, levelFlash, from;

  const key = (x, y) => x + ',' + y;
  const rnd = (n) => (Math.random() * n) | 0;

  function stepInterval() {
    let base = Math.max(0.045, 0.125 - (level - 1) * 0.007);
    if (effects.slow > 0) base *= 1.6;
    return base;
  }

  function free(x, y) {
    if (wallSet.has(key(x, y))) return false;
    if (snake.some((s) => s.x === x && s.y === y)) return false;
    if (foods.some((f) => f.x === x && f.y === y)) return false;
    if (powers.some((f) => f.x === x && f.y === y)) return false;
    return true;
  }
  function randomFree(minHeadDist) {
    for (let i = 0; i < 400; i++) {
      const x = rnd(COLS), y = rnd(ROWS);
      if (!free(x, y)) continue;
      if (minHeadDist && Math.abs(x - snake[0].x) + Math.abs(y - snake[0].y) < minHeadDist) continue;
      return { x, y };
    }
    return null;
  }

  function buildWalls() {
    walls = [];
    if (A.mode === 'maze') {
      const n = 3 + Math.min(level, 9);
      for (let i = 0; i < n; i++) {
        const horiz = Math.random() < 0.5;
        const len = 4 + rnd(6);
        const x0 = 2 + rnd(COLS - 4 - (horiz ? len : 0)), y0 = 2 + rnd(ROWS - 4 - (horiz ? 0 : len));
        for (let j = 0; j < len; j++) walls.push({ x: x0 + (horiz ? j : 0), y: y0 + (horiz ? 0 : j) });
      }
    } else if (A.mode === 'classic') {
      const n = Math.max(0, (level - 2) * 2);
      for (let i = 0; i < n; i++) {
        const x = 1 + rnd(COLS - 2), y = 1 + rnd(ROWS - 2);
        walls.push({ x, y });
        if (Math.random() < 0.5) walls.push({ x: x + 1, y });
      }
    }
    // keep head area clear
    const h = snake[0];
    walls = walls.filter((w) => Math.abs(w.x - h.x) + Math.abs(w.y - h.y) > 5 && !snake.some((s) => s.x === w.x && s.y === w.y) && w.x >= 0 && w.y >= 0 && w.x < COLS && w.y < ROWS);
    wallSet = new Set(walls.map((w) => key(w.x, w.y)));
  }

  function spawnFood(type) {
    const p = randomFree(4);
    if (!p) return;
    foods.push({ ...p, type: type || 'orb', t: type === 'gold' ? 6 : type === 'blue' ? 12 : Infinity, born: A.time });
  }
  const POWER_TYPES = ['ghost', 'magnet', 'slow', 'double'];
  const POWER_COL = { ghost: '#c4b5fd', magnet: '#f87171', slow: '#38bdf8', double: '#fbbf24' };
  const POWER_ICON = { ghost: '👻', magnet: '🧲', slow: '⏳', double: '×2' };
  function spawnPower() {
    const p = randomFree(5);
    if (p) powers.push({ ...p, type: POWER_TYPES[rnd(POWER_TYPES.length)], t: 9 });
  }
  function spawnHunter() {
    const p = randomFree(10);
    if (!p) return;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const d = dirs[rnd(4)];
    hunters.push({ x: p.x, y: p.y, dx: d[0], dy: d[1], t: 0 });
  }

  A.onStart = function () {
    const cx = 8, cy = (ROWS / 2) | 0;
    snake = [{ x: cx, y: cy }, { x: cx - 1, y: cy }, { x: cx - 2, y: cy }, { x: cx - 3, y: cy }];
    dir = { x: 1, y: 0 }; queue = []; grow = 0;
    foods = []; powers = []; hunters = [];
    score = 0; level = 1; eaten = 0; combo = 1; comboT = 0; stepT = 0; alive = true;
    effects = { ghost: 0, magnet: 0, slow: 0, double: 0 };
    dashCharge = 0; goldEaten = 0; maxLen = 4; deathT = 0; levelFlash = 0;
    from = snake.map((p) => ({ x: p.x, y: p.y }));
    buildWalls();
    spawnFood(); spawnFood();
  };

  function turn(nx, ny) {
    const last = queue.length ? queue[queue.length - 1] : dir;
    if ((nx === -last.x && ny === -last.y) || (nx === last.x && ny === last.y)) return;
    const wasEmpty = !queue.length;
    if (queue.length < 3) queue.push({ x: nx, y: ny });
    // Instant response: if we're past half a step, take the turn right now.
    if (wasEmpty && alive && A.state === 'playing' && stepT >= stepInterval() * 0.45) { stepT = 0; step(false); }
  }
  A.onKey = function (k) {
    if (k === 'ArrowUp' || k === 'w') turn(0, -1);
    else if (k === 'ArrowDown' || k === 's') turn(0, 1);
    else if (k === 'ArrowLeft' || k === 'a') turn(-1, 0);
    else if (k === 'ArrowRight' || k === 'd') turn(1, 0);
    else if (k === ' ' || k === 'dash') dash();
  };
  A.onSwipe = function (d) { if (d === 'up') turn(0, -1); if (d === 'down') turn(0, 1); if (d === 'left') turn(-1, 0); if (d === 'right') turn(1, 0); };
  A.onTap = function () { dash(); };
  A.touchButtons([{ side: 'right', buttons: [{ key: 'dash', label: '⚡', cls: 'wide' }] }]);

  function dash() {
    if (!alive || dashCharge < 1) return;
    dashCharge = 0;
    A.sfx('power');
    for (let i = 0; i < 4 && alive; i++) {
      const jumped = hunters.some((h) => h.x === snake[0].x + dir.x && h.y === snake[0].y + dir.y);
      step(true);
      if (jumped && alive) A.unlock('dashkill');
    }
    A.shake(6);
  }

  function die(reason) {
    if (!alive) return;
    alive = false;
    A.sfx('explode'); A.shake(14);
    snake.forEach((s, i) => P.emit(s.x * CELL + CELL / 2, s.y * CELL + CELL / 2, { n: 4, color: i % 2 ? '#4ade80' : '#22d3ee', speed: 200, life: 0.9 }));
    const mult = A.mode === 'maze' ? 1.5 : 1;
    A.gameOver({
      score: Math.floor(score),
      text: `Lv ${level} · len ${maxLen} · ${A.mode}`,
      stats: [['Level', level], ['Max length', maxLen], ['Orbs eaten', eaten], ['Mode', A.mode + (mult > 1 ? ' (×1.5)' : '')], ['Cause', reason]],
      title: reason === 'hunter' ? 'Caught by a hunter' : 'Crashed!',
      delay: 900,
    });
  }

  function step(isDash) {
    if (queue.length) dir = queue.shift();
    const h = snake[0];
    let nx = h.x + dir.x, ny = h.y + dir.y;
    if (A.mode === 'wrap') { nx = (nx + COLS) % COLS; ny = (ny + ROWS) % ROWS; }
    else if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) { die('wall'); return; }
    if (wallSet.has(key(nx, ny))) { die('wall'); return; }
    const old = snake.map((p) => ({ x: p.x, y: p.y }));
    const tailWillMove = grow === 0;
    const bodyHit = snake.some((s, i) => s.x === nx && s.y === ny && !(tailWillMove && i === snake.length - 1));
    if (bodyHit && effects.ghost <= 0) { die('self'); return; }
    if (!isDash && hunters.some((m) => m.x === nx && m.y === ny)) { die('hunter'); return; }
    snake.unshift({ x: nx, y: ny });
    if (grow > 0) grow--; else snake.pop();
    if (snake.length > maxLen) maxLen = snake.length;
    from = snake.map((_, i) => { const o = i === 0 ? old[0] : old[i - 1]; return o ? { x: o.x, y: o.y } : { x: snake[i].x, y: snake[i].y }; });
    if (isDash) from = snake.map((p) => ({ x: p.x, y: p.y }));

    // food
    for (let i = foods.length - 1; i >= 0; i--) {
      const f = foods[i];
      if (f.x === nx && f.y === ny) { foods.splice(i, 1); eat(f); }
    }
    for (let i = powers.length - 1; i >= 0; i--) {
      const p = powers[i];
      if (p.x === nx && p.y === ny) {
        powers.splice(i, 1);
        effects[p.type] = p.type === 'double' ? 10 : 7;
        A.sfx('power');
        F.add(nx * CELL + CELL / 2, ny * CELL, p.type.toUpperCase() + '!', POWER_COL[p.type], 18);
        P.emit(nx * CELL + CELL / 2, ny * CELL + CELL / 2, { n: 24, color: POWER_COL[p.type], speed: 220 });
      }
    }
  }

  function eat(f) {
    const cx = f.x * CELL + CELL / 2, cy = f.y * CELL + CELL / 2;
    if (comboT > 0) combo = Math.min(6, combo + 1); else combo = 1;
    comboT = 3;
    if (combo >= 6) A.unlock('combo6');
    const mult = combo * (effects.double > 0 ? 2 : 1) * (A.mode === 'maze' ? 1.5 : 1) * (1 + (level - 1) * 0.1);
    let base = 10, col = '#4ade80';
    if (f.type === 'gold') { base = 50; col = '#fbbf24'; goldEaten++; grow += 2; if (goldEaten >= 5) A.unlock('gold5'); A.sfx('coin'); }
    else if (f.type === 'blue') { base = 20; col = '#38bdf8'; for (let i = 0; i < 3 && snake.length > 3; i++) snake.pop(); A.sfx('merge'); }
    else { grow += 1; A.sfx('eat'); }
    const gain = Math.round(base * mult);
    score += gain;
    eaten++;
    dashCharge = Math.min(1, dashCharge + 0.2);
    F.add(cx, cy - 6, '+' + gain + (combo > 1 ? ` ×${combo}` : ''), col, 14 + combo);
    P.emit(cx, cy, { n: 14 + combo * 3, color: [col, '#fff'], speed: 160 });
    A.unlock('bite');
    if (snake.length + grow >= 25) A.unlock('len25');
    if (snake.length + grow >= 60) A.unlock('len60');
    if (score >= 2000) A.unlock('s2k');
    if (score >= 10000) A.unlock('s10k');

    if (f.type === 'orb') {
      spawnFood();
      if (Math.random() < 0.18) spawnFood('gold');
      if (Math.random() < 0.1 && snake.length > 10) spawnFood('blue');
      if (Math.random() < 0.16 && powers.length < 2) spawnPower();
    }
    if (!foods.some((x) => x.type === 'orb')) spawnFood();

    if (eaten % 8 === 0) levelUp();
  }

  function levelUp() {
    level++;
    levelFlash = 2;
    A.sfx('levelup');
    F.add(A.W / 2, A.H / 2, 'LEVEL ' + level, '#f472b6', 40);
    if (level >= 5) A.unlock('lv5');
    if (level >= 10) A.unlock('lv10');
    if (A.mode !== 'wrap' || level % 2 === 0) {
      const old = wallSet;
      buildWalls();
      if (A.mode === 'classic') { // classic keeps old walls and adds
        old.forEach((k) => { if (!wallSet.has(k)) { const [x, y] = k.split(',').map(Number); if (!snake.some((s) => s.x === x && s.y === y)) { walls.push({ x, y }); wallSet.add(k); } } });
      }
      foods = foods.filter((f) => !wallSet.has(key(f.x, f.y)));
      if (!foods.length) spawnFood();
    }
    if (level >= 3 && hunters.length < Math.min(5, Math.floor((level - 1) / 2))) spawnHunter();
  }

  function updateHunters(dt) {
    for (const m of hunters) {
      m.t += dt;
      const sp = Math.max(0.12, 0.32 - level * 0.012);
      if (m.t < sp) continue;
      m.t = 0;
      // mostly random walk, sometimes chase
      if (Math.random() < 0.3) {
        const h = snake[0];
        const dx = Math.sign(h.x - m.x), dy = Math.sign(h.y - m.y);
        if (Math.random() < 0.5 && dx) { m.dx = dx; m.dy = 0; } else if (dy) { m.dx = 0; m.dy = dy; }
      } else if (Math.random() < 0.25) {
        const d = [[1, 0], [-1, 0], [0, 1], [0, -1]][rnd(4)]; m.dx = d[0]; m.dy = d[1];
      }
      let nx = m.x + m.dx, ny = m.y + m.dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS || wallSet.has(key(nx, ny))) { m.dx *= -1; m.dy *= -1; continue; }
      m.x = nx; m.y = ny;
      if (snake.some((s) => s.x === nx && s.y === ny)) {
        if (effects.ghost > 0) continue;
        if (snake[0].x === nx && snake[0].y === ny) die('hunter');
        else { // hunter bites tail off
          const idx = snake.findIndex((s) => s.x === nx && s.y === ny);
          const lost = snake.length - idx;
          snake.splice(idx);
          score = Math.max(0, score - lost * 5);
          A.sfx('hurt'); A.shake(5);
          F.add(nx * CELL, ny * CELL, '-' + lost + ' tail', '#f87171', 14);
          if (snake.length < 2) die('hunter');
        }
      }
    }
  }

  function update(dt) {
    if (!alive) return;
    for (const k in effects) if (effects[k] > 0) effects[k] -= dt;
    if (comboT > 0) { comboT -= dt; if (comboT <= 0) combo = 1; }
    if (levelFlash > 0) levelFlash -= dt;
    for (let i = foods.length - 1; i >= 0; i--) { foods[i].t -= dt; if (foods[i].t <= 0) foods.splice(i, 1); }
    for (let i = powers.length - 1; i >= 0; i--) { powers[i].t -= dt; if (powers[i].t <= 0) powers.splice(i, 1); }
    if (!foods.some((f) => f.type === 'orb')) spawnFood();
    // magnet: pull food 1 tile toward head every so often
    if (effects.magnet > 0 && Math.random() < dt * 6) {
      const h = snake[0];
      for (const f of foods) {
        const nx = f.x + Math.sign(h.x - f.x), ny = f.y + Math.sign(h.y - f.y);
        if (!wallSet.has(key(nx, ny)) && !snake.slice(1).some((s) => s.x === nx && s.y === ny)) { f.x = nx; f.y = ny; }
      }
    }
    stepT += dt;
    const iv = stepInterval();
    while (stepT >= iv && alive) { stepT -= iv; step(false); }
    updateHunters(dt);
    // head lands on food moved by magnet
    if (alive) {
      const h = snake[0];
      for (let i = foods.length - 1; i >= 0; i--) if (foods[i].x === h.x && foods[i].y === h.y) { const f = foods.splice(i, 1)[0]; eat(f); }
    }

    const eff = Object.entries(effects).filter(([, v]) => v > 0).map(([k, v]) => `${POWER_ICON[k]} ${v.toFixed(0)}s`).join(' ');
    A.hud(`<span class="nk-h"><span>Score</span><b>${Math.floor(score).toLocaleString()}</b></span><span class="nk-h"><span>Lv</span><b>${level}</b></span><span class="nk-h"><span>Len</span><b>${snake.length}</b></span>${combo > 1 ? `<span class="nk-h"><span>Combo</span><b>×${combo}</b></span>` : ''}${eff ? `<span class="nk-h">${eff}</span>` : ''}`);
  }

  // ─── Render (real-time 3D via NK3D) ───
  const POWER_HEX = { ghost: 0xc4b5fd, magnet: 0xf87171, slow: 0x38bdf8, double: 0xfbbf24 };
  let V = null, T = null, S3 = null;
  NK3D.setup(A, {
    unit: CELL, hdr: 'potsdamer_platz', bg: 'hdr', bgBlur: 0.35, bgIntensity: 0.5, exposure: 1.1, envIntensity: 0.9,
    sun: 2.6, sunDir: [-0.45, 1, 0.6], hemi: 0.45,
    camera: { tilt: 36, margin: 1.0, fov: 36 },
    bloom: { strength: 0.55, radius: 0.45, threshold: 0.9 },
    textures: ['concrete', 'blockwall', 'bluemetal', 'asphalt'],
    models: ['avocado', 'coin', 'drone'],
  }).then(build).catch((e) => console.error('3D init failed', e));

  function scaleTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, 256, 256);
    const r = 22;
    for (let row = -1; row < 14; row++) for (let col = -1; col < 8; col++) {
      const x = col * r * 1.6 + (row % 2 ? r * 0.8 : 0), y = row * r * 0.9;
      const gr = g.createRadialGradient(x, y - r * 0.25, 1, x, y, r);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.65, '#cfcfcf'); gr.addColorStop(1, '#4a4a4a');
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r * 0.86, r * 0.62, 0, 0, Math.PI * 2); g.fill();
    }
    const t = new NK3D.THREE.CanvasTexture(c); t.wrapS = t.wrapT = NK3D.THREE.RepeatWrapping; t.repeat.set(2, 1);
    return t;
  }
  function gridTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#4ade80'; g.globalAlpha = 0.55; g.lineWidth = 2; g.strokeRect(1, 1, 126, 126);
    g.globalAlpha = 0.9; g.fillStyle = '#22d3ee'; for (const [x, y] of [[0, 0], [128, 0], [0, 128], [128, 128]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
    const t = new NK3D.THREE.CanvasTexture(c); t.wrapS = t.wrapT = NK3D.THREE.RepeatWrapping; t.repeat.set(COLS, ROWS); t.colorSpace = NK3D.THREE.SRGBColorSpace;
    return t;
  }
  function glowSpriteTex(col) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, col); gr.addColorStop(0.35, col + '88'); gr.addColorStop(1, col + '00');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const t = new NK3D.THREE.CanvasTexture(c); t.colorSpace = NK3D.THREE.SRGBColorSpace; return t;
  }

  function build(v) {
    V = v; T = V.THREE;
    const sc = V.scene, BW = V.BW, BH = V.BH;
    // ground far beyond the arena
    const ground = new T.Mesh(new T.PlaneGeometry(220, 220), V.mat('asphalt', { size: 5, color: 0x6b7280, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.62; ground.receiveShadow = true; sc.add(ground);
    // arena slab: polished concrete with a glowing tile grid
    const slab = new T.Mesh(new T.BoxGeometry(BW + 1.6, 0.6, BH + 1.6), [
      V.mat('bluemetal', { size: 2, color: 0x7b8794, roughness: 0.6, metalness: 0.5 }), V.mat('bluemetal', { size: 2, color: 0x7b8794, roughness: 0.6, metalness: 0.5 }),
      V.mat('bluemetal', { size: 3, color: 0xc8d2de, roughness: 0.6, metalness: 0.15 }), V.mat('bluemetal', { size: 3 }),
      V.mat('bluemetal', { size: 2, color: 0x7b8794, roughness: 0.6, metalness: 0.5 }), V.mat('bluemetal', { size: 2, color: 0x7b8794, roughness: 0.6, metalness: 0.5 }),
    ]);
    slab.position.y = -0.3; slab.receiveShadow = true; sc.add(slab);
    const grid = new T.Mesh(new T.PlaneGeometry(BW, BH), new T.MeshBasicMaterial({ map: gridTexture(), transparent: true, opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false }));
    grid.material.opacity = 0.22; grid.rotation.x = -Math.PI / 2; grid.position.y = 0.006; sc.add(grid);
    // rails with neon strips
    const railMat = V.mat('rust', { size: 1.5, color: 0x9ca3af, metalness: 0.6, roughness: 0.5 });
    const neon = new T.MeshStandardMaterial({ color: 0x0a0a0a, emissive: 0x4ade80, emissiveIntensity: 2.4 });
    const rails = new T.Group();
    for (const [w, d, x, z] of [[BW + 1.6, 0.8, 0, -BH / 2 - 0.4], [BW + 1.6, 0.8, 0, BH / 2 + 0.4], [0.8, BH, -BW / 2 - 0.4, 0], [0.8, BH, BW / 2 + 0.4, 0]]) {
      const r = new T.Mesh(NK3D.roundedBox(w, 0.5, d, 0.08), railMat); r.position.set(x, 0.25, z); r.castShadow = r.receiveShadow = true; rails.add(r);
      const n = new T.Mesh(new T.BoxGeometry(w > d ? w - 0.2 : 0.08, 0.06, w > d ? 0.08 : d), neon); n.position.set(x + (w > d ? 0 : (x < 0 ? 0.41 : -0.41)), 0.38, z + (w > d ? (z < 0 ? 0.41 : -0.41) : 0)); rails.add(n);
    }
    sc.add(rails);
    // corner lanterns (towers of light)
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const post = new T.Mesh(new T.CylinderGeometry(0.22, 0.3, 3.2, 12), railMat); post.position.set(x * (BW / 2 + 0.4), 1.6, z * (BH / 2 + 0.4)); post.castShadow = true; sc.add(post);
      const cap = new T.Mesh(new T.SphereGeometry(0.32, 16, 12), new T.MeshStandardMaterial({ color: 0x111111, emissive: 0x4ade80, emissiveIntensity: 3 })); cap.position.set(post.position.x, 3.3, post.position.z); sc.add(cap);
    }

    // walls: instanced concrete blocks with a glowing cap
    const wallGeo = NK3D.roundedBox(0.96, 1.0, 0.96, 0.07);
    const wallMat = V.mat('blockwall', { size: 1.2, color: 0xa3adbb, roughness: 0.9 });
    const wallI = new T.InstancedMesh(wallGeo, wallMat, 500); wallI.castShadow = wallI.receiveShadow = true; wallI.count = 0; wallI.frustumCulled = false; sc.add(wallI);
    const capI = new T.InstancedMesh(new T.BoxGeometry(0.98, 0.05, 0.98), new T.MeshStandardMaterial({ color: 0x050505, emissive: 0xf472b6, emissiveIntensity: 1.6 }), 500); capI.count = 0; capI.frustumCulled = false; sc.add(capI);

    // snake body: instanced glossy scaled spheres
    const sTex = scaleTexture();
    sTex.repeat.set(3, 1);
    const bodyMat = new T.MeshPhysicalMaterial({ color: 0xffffff, map: sTex, bumpMap: sTex, bumpScale: 0.035, roughness: 0.5, metalness: 0.0, clearcoat: 0.45, clearcoatRoughness: 0.35, envMapIntensity: 0.7, transparent: true });
    // body = one smooth tapered tube rebuilt every frame (max 1400 rings × 14 sides)
    const RINGS = 1400, SIDES = 14;
    const tubeGeo = new T.BufferGeometry();
    const tPos = new Float32Array(RINGS * (SIDES + 1) * 3), tNor = new Float32Array(RINGS * (SIDES + 1) * 3), tUv = new Float32Array(RINGS * (SIDES + 1) * 2), tCol = new Float32Array(RINGS * (SIDES + 1) * 3);
    const idx = [];
    for (let r = 0; r < RINGS - 1; r++) for (let k = 0; k < SIDES; k++) { const a = r * (SIDES + 1) + k, b = a + SIDES + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    tubeGeo.setIndex(idx);
    tubeGeo.setAttribute('position', new T.BufferAttribute(tPos, 3).setUsage(T.DynamicDrawUsage));
    tubeGeo.setAttribute('normal', new T.BufferAttribute(tNor, 3).setUsage(T.DynamicDrawUsage));
    tubeGeo.setAttribute('uv', new T.BufferAttribute(tUv, 2).setUsage(T.DynamicDrawUsage));
    tubeGeo.setAttribute('color', new T.BufferAttribute(tCol, 3).setUsage(T.DynamicDrawUsage));
    bodyMat.vertexColors = true;
    const bodyI = new T.Mesh(tubeGeo, bodyMat); bodyI.castShadow = true; bodyI.frustumCulled = false; sc.add(bodyI);
    const tail = { RINGS, SIDES, tPos, tNor, tUv, tCol, geo: tubeGeo };
    // head
    const head = new T.Group();
    const headMat = bodyMat.clone(); headMat.vertexColors = false; headMat.color = new T.Color(0x34d399);
    const skull = new T.Mesh(new T.SphereGeometry(0.5, 28, 20), headMat); skull.scale.set(1.0, 0.72, 1.35); skull.castShadow = true; head.add(skull);
    const eyeW = new T.MeshPhysicalMaterial({ color: 0xfde68a, roughness: 0.15, clearcoat: 1 });
    const eyeB = new T.MeshStandardMaterial({ color: 0x050505, roughness: 0.05 });
    for (const sgn of [1, -1]) {
      const e = new T.Mesh(new T.SphereGeometry(0.15, 16, 12), eyeW); e.position.set(0.28 * sgn, 0.2, 0.38); head.add(e);
      const pu = new T.Mesh(new T.SphereGeometry(0.08, 12, 10), eyeB); pu.position.set(0.3 * sgn, 0.24, 0.5); pu.scale.set(0.6, 1, 0.6); head.add(pu);
    }
    const tongue = new T.Mesh(new T.BoxGeometry(0.06, 0.02, 0.5), new T.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.4 })); tongue.position.set(0, -0.08, 0.75); head.add(tongue);
    sc.add(head);
    const magnetRing = new T.Mesh(new T.TorusGeometry(1.6, 0.04, 8, 48), new T.MeshBasicMaterial({ color: 0xf87171, transparent: true, opacity: 0.6, blending: T.AdditiveBlending })); magnetRing.rotation.x = -Math.PI / 2; sc.add(magnetRing);

    // pickups
    const glowTex = { orb: glowSpriteTex('#86efac'), gold: glowSpriteTex('#fbbf24'), blue: glowSpriteTex('#38bdf8') };
    for (const k of POWER_TYPES) glowTex[k] = glowSpriteTex(POWER_COL[k]);
    glowTex.hunter = glowSpriteTex('#ef4444');
    const goldMat = new T.MeshPhysicalMaterial({ color: 0xffc94a, metalness: 1, roughness: 0.18, clearcoat: 0.6 });
    const crystalMat = new T.MeshPhysicalMaterial({ color: 0x7dd3fc, metalness: 0, roughness: 0.05, transmission: 0.9, thickness: 0.6, ior: 1.6, emissive: 0x0ea5e9, emissiveIntensity: 0.35 });
    const iconTex = {};
    for (const k of POWER_TYPES) iconTex[k] = NK3D.textTexture(POWER_ICON[k], { size: 128, font: 70, color: '#fff', shadow: 'rgba(0,0,0,.6)' });
    function halo(tex, size) { const s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); s.scale.set(size, size, 1); return s; }
    function makeFood(type) {
      const g = new T.Group();
      if (type === 'orb') { const m = V.model('avocado', { size: 1.25, center: true }); m.root.rotation.z = 0.5; m.root.position.y = 0.6; g.add(m.root); g.spin = m.root; }
      else if (type === 'gold') { const m = V.model('coin', { size: 0.9, center: true }); m.root.traverse((c) => { if (c.isMesh) c.material = goldMat; }); m.root.position.y = 0.6; g.add(m.root); g.spin = m.root; }
      else { const m = new T.Mesh(new T.OctahedronGeometry(0.42, 0), crystalMat); m.position.y = 0.6; m.castShadow = true; g.add(m); g.spin = m; }
      const h = halo(glowTex[type], type === 'orb' ? 1.3 : 2.0); h.position.y = 0.05; h.material.opacity = 0.7; g.add(h);
      return g;
    }
    function makePower(type) {
      const g = new T.Group();
      const mat = new T.MeshPhysicalMaterial({ color: POWER_HEX[type], roughness: 0.1, transmission: 0.6, thickness: 0.5, emissive: POWER_HEX[type], emissiveIntensity: 0.6 });
      const m = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 0.3, 6), mat); m.rotation.x = Math.PI / 2; m.position.y = 0.75; m.castShadow = true; g.add(m); g.spin = m;
      const ic = new T.Sprite(new T.SpriteMaterial({ map: iconTex[type], depthTest: false, transparent: true })); ic.scale.set(0.7, 0.7, 1); ic.position.y = 1.45; ic.renderOrder = 20; g.add(ic);
      const h = halo(glowTex[type], 2.4); h.position.y = 0.7; g.add(h);
      return g;
    }
    function makeHunter() {
      const g = new T.Group();
      const m = V.model('drone', { size: 1.25, center: true, cloneMat: true });
      m.root.traverse((c) => { if (c.isMesh) { c.material.color.lerp(new T.Color(0xef4444), 0.45); c.material.emissive = new T.Color(0x7f1d1d); c.material.emissiveIntensity = 0.5; } });
      m.root.position.y = 0.95; g.add(m.root); g.spin = m.root;
      const beam = new T.Mesh(new T.ConeGeometry(0.55, 0.9, 20, 1, true), new T.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.22, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); beam.position.y = 0.45; g.add(beam);
      const h = halo(glowTex.hunter, 2.2); h.position.y = 0.1; g.add(h);
      return g;
    }
    const pool = new Map();
    function sync(list, make, kind) {
      const seen = new Set();
      for (const it of list) {
        let g = pool.get(it);
        if (!g) { g = make(it.type); g.kind = kind; pool.set(it, g); sc.add(g); g.px = it.x; g.py = it.y; }
        seen.add(it);
        // glide between cells
        g.px += (it.x - g.px) * Math.min(1, A.dtLast * 18); g.py += (it.y - g.py) * Math.min(1, A.dtLast * 18);
        if (Math.abs(it.x - g.px) > 2 || Math.abs(it.y - g.py) > 2) { g.px = it.x; g.py = it.y; }
        V.toWorld(g.px * CELL + CELL / 2, g.py * CELL + CELL / 2, 0, g.position);
      }
      for (const [it, g] of pool) if (g.kind === kind && !seen.has(it)) { sc.remove(g); pool.delete(it); }
    }
    S3 = { tail, wallI, capI, bodyI, head, tongue, magnetRing, sync, makeFood, makePower, makeHunter, bodyMat, headMat, pool, sc, grid, neon };
  }

  const tmpM = () => S3.tmpM || (S3.tmpM = new T.Matrix4());
  const col3 = () => S3.col || (S3.col = new T.Color());
  function render(c, dt) {
    A.dtLast = dt || 1 / 60;
    if (!V || !S3) { c.fillStyle = '#9fb3c8'; c.font = '700 16px system-ui'; c.textAlign = 'center'; c.fillText('Loading 3D arena…', A.W / 2, A.H / 2); return; }
    const t = A.time, now = performance.now() / 1000;
    const M = tmpM(), C = col3();
    // walls
    const W3 = walls || [];
    S3.wallI.count = S3.capI.count = W3.length;
    W3.forEach((w, i) => {
      M.makeTranslation(w.x - COLS / 2 + 0.5, 0.5, w.y - ROWS / 2 + 0.5); S3.wallI.setMatrixAt(i, M);
      M.makeTranslation(w.x - COLS / 2 + 0.5, 1.02, w.y - ROWS / 2 + 0.5); S3.capI.setMatrixAt(i, M);
    });
    S3.wallI.instanceMatrix.needsUpdate = S3.capI.instanceMatrix.needsUpdate = true;
    S3.neon.emissive.set(A.mode === 'wrap' ? 0xa78bfa : 0x4ade80);

    if (!snake) {
      // attract mode: orbit the empty arena with a demo serpent
      V.orbit(dt || 0.016, 0.05);
      const n = 26, pts = [];
      for (let i = 0; i < n; i++) pts.push({ x: A.W / 2 + Math.cos(now * 0.8 - i * 0.22) * 200, y: A.H / 2 + Math.sin(now * 0.8 - i * 0.22) * 120 });
      drawSnake3D(pts, { x: -Math.sin(now * 0.8), y: Math.cos(now * 0.8) }, false, false, true);
      S3.magnetRing.visible = false;
      S3.sync([], S3.makeFood, 'food'); S3.sync([], S3.makePower, 'power'); S3.sync([], S3.makeHunter, 'hunter');
      V.syncParticles(0.4); V.render(dt);
      return;
    }
    if (V.cam.yaw !== 0) V.setYaw(0);

    S3.sync(foods, S3.makeFood, 'food');
    S3.sync(powers, S3.makePower, 'power');
    S3.sync(hunters, () => S3.makeHunter(), 'hunter');
    for (const [it, g] of S3.pool) {
      g.visible = !(it.t != null && it.t < 2 && Math.sin(t * 20) > 0);
      if (g.spin) { g.spin.rotation.y = now * (g.kind === 'hunter' ? 4 : 1.6) + it.x; g.spin.position.y = (g.kind === 'hunter' ? 0.95 : 0.6) + Math.sin(now * 3 + it.x) * 0.08; }
    }

    // snake (interpolated like the 2D version)
    const k = alive ? NKArcade.clamp(stepT / stepInterval(), 0, 1) : 1;
    const pts = snake.map((s, i) => {
      const f = from && from[i] ? from[i] : s;
      if (Math.abs(f.x - s.x) > 1 || Math.abs(f.y - s.y) > 1) return { x: s.x * CELL + CELL / 2, y: s.y * CELL + CELL / 2 };
      return { x: (f.x + (s.x - f.x) * k) * CELL + CELL / 2, y: (f.y + (s.y - f.y) * k) * CELL + CELL / 2 };
    });
    drawSnake3D(pts, dir, effects.ghost > 0, effects.double > 0, alive);
    S3.magnetRing.visible = alive && effects.magnet > 0;
    if (S3.magnetRing.visible) { V.toWorld(pts[0].x, pts[0].y, 0.1, S3.magnetRing.position); const s = 1 + (now * 1.5 % 1) * 0.6; S3.magnetRing.scale.set(s, s, s); S3.magnetRing.material.opacity = 0.7 * (1 - (now * 1.5 % 1)); }

    V.syncParticles(0.5);
    V.render(dt);

    // 2D overlay: popups + meters
    V.drawFloaters(c, 1.2);
    if (comboT > 0 && combo > 1) {
      const gr = c.createLinearGradient(0, 0, A.W, 0); gr.addColorStop(0, '#f472b6'); gr.addColorStop(1, '#fbbf24');
      c.fillStyle = gr; c.fillRect(0, A.H - 4, A.W * (comboT / 3), 4);
    }
    c.fillStyle = 'rgba(0,0,0,.5)'; NKArcade.roundRect(c, 6, 6, 190, 20, 6); c.fill();
    c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(12, 12, 80, 8);
    c.fillStyle = dashCharge >= 1 ? '#fbbf24' : '#22d3ee'; c.fillRect(12, 12, 80 * dashCharge, 8);
    c.font = '700 10px system-ui'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = dashCharge >= 1 ? '#fbbf24' : 'rgba(255,255,255,.7)';
    c.fillText(dashCharge >= 1 ? 'DASH READY (Space)' : 'DASH', 98, 16);
    if (levelFlash > 0) { const b = A.overlayBox(); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = `rgba(244,114,182,${levelFlash * 0.06})`; c.fillRect(0, 0, c.canvas.width, c.canvas.height); c.restore(); }
  }

  function drawSnake3D(pts, d, ghost, rainbow, living) {
    const tl = S3.tail, SIDES = tl.SIDES, N = pts.length;
    // densify the centre line: Catmull-Rom between cell centres, 6 samples per cell, split at wrap jumps
    const line = [];
    const P = (i) => pts[Math.max(0, Math.min(N - 1, i))];
    for (let i = 0; i < N; i++) {
      const p = pts[i], q = pts[i + 1];
      if (!q || Math.hypot(q.x - p.x, q.y - p.y) > CELL * 1.5) { line.push({ x: p.x, y: p.y, i, cut: !q ? false : true }); continue; }
      const p0 = P(i - 1), p3 = P(i + 2);
      for (let k = 0; k < 6; k++) {
        const u = k / 6, u2 = u * u, u3 = u2 * u;
        const x = 0.5 * ((2 * p.x) + (-p0.x + q.x) * u + (2 * p0.x - 5 * p.x + 4 * q.x - p3.x) * u2 + (-p0.x + 3 * p.x - 3 * q.x + p3.x) * u3);
        const y = 0.5 * ((2 * p.y) + (-p0.y + q.y) * u + (2 * p0.y - 5 * p.y + 4 * q.y - p3.y) * u2 + (-p0.y + 3 * p.y - 3 * q.y + p3.y) * u3);
        line.push({ x, y, i: i + u });
      }
    }
    const L = Math.min(line.length, tl.RINGS);
    const C = col3();
    let v = 0, dist = 0;
    for (let r = 0; r < L; r++) {
      const a = line[r], b = line[Math.min(L - 1, r + 1)], z = line[Math.max(0, r - 1)];
      let tx = b.x - z.x, ty = b.y - z.y; const tlen = Math.hypot(tx, ty) || 1; tx /= tlen; ty /= tlen;
      if (r > 0) dist += Math.hypot(a.x - z.x, a.y - z.y) / CELL;
      const f = a.i / Math.max(1, N - 1);                          // 0 head → 1 tail
      let rad = 0.42 * (1 - f * 0.4);
      if (r === L - 1 || a.cut) rad *= 0.25;                       // pointed tail / wrap seam
      if (r < 3) rad *= 0.85 + r * 0.05;
      const cx = a.x / CELL - COLS / 2, cz = a.y / CELL - ROWS / 2, cy = rad * 0.92;
      const hue = rainbow ? ((a.i * 0.05 + performance.now() / 600) % 1) : (0.4 - f * 0.1);
      C.setHSL(hue, 0.75, living ? 0.36 - f * 0.14 : 0.14);
      // belly lighter: blend per side below
      for (let k = 0; k <= SIDES; k++) {
        const ang = (k / SIDES) * Math.PI * 2;
        const nx = Math.cos(ang) * -ty, nz = Math.cos(ang) * tx, ny = Math.sin(ang);
        tl.tPos[v * 3] = cx + nx * rad; tl.tPos[v * 3 + 1] = cy + ny * rad * 0.85; tl.tPos[v * 3 + 2] = cz + nz * rad;
        tl.tNor[v * 3] = nx; tl.tNor[v * 3 + 1] = ny; tl.tNor[v * 3 + 2] = nz;
        tl.tUv[v * 2] = dist * 1.2; tl.tUv[v * 2 + 1] = k / SIDES;
        const belly = ny < -0.3 ? 0.55 : 0;
        tl.tCol[v * 3] = C.r + (1 - C.r) * belly * 0.6; tl.tCol[v * 3 + 1] = C.g + (0.95 - C.g) * belly * 0.6; tl.tCol[v * 3 + 2] = C.b + (0.7 - C.b) * belly * 0.6;
        v++;
      }
    }
    tl.geo.setDrawRange(0, Math.max(0, L - 1) * SIDES * 6);
    for (const k of ['position', 'normal', 'uv', 'color']) tl.geo.attributes[k].needsUpdate = true;
    tl.geo.computeBoundingSphere();
    S3.bodyMat.opacity = ghost ? 0.45 + Math.sin(performance.now() / 100) * 0.12 : 1;
    S3.headMat.opacity = S3.bodyMat.opacity; S3.headMat.transparent = true;
    const h = pts[0];
    S3.head.visible = !!h;
    if (!h) return;
    V.toWorld(h.x, h.y, 0.34, S3.head.position);
    const want = Math.atan2(d.x, d.y);
    const cur = S3.head.rotation.y, diff = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
    S3.head.rotation.y = cur + diff * Math.min(1, (A.dtLast || 0.016) * 18);
    S3.tongue.visible = living && Math.sin(performance.now() / 140) > 0.3;
    S3.headMat.color.setHSL(rainbow ? (performance.now() / 600) % 1 : 0.4, 0.75, living ? 0.36 : 0.14);
  }


  // score so far counts even if you quit mid-run (Hub, menu, restart, closing the tab)
  A.liveScore = () => ({ score: Math.floor(score), text: `Lv ${level} · len ${maxLen} · quit` });
  A.run(update, render);
})();
