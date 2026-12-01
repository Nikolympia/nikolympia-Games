/* Neon Serpent — snake with combos, power-ups, hunters, levels and 3 modes. */
(function () {
  'use strict';
  const COLS = 32, ROWS = 24, CELL = 25;
  const A = NKArcade.create({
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

  // ─── Render ───
  const HUES = 16;
  function segSprite(i) {
    return NKArcade.sprite('seg' + i, 40, 40, (g) => {
      const hue = 150 - i * 5;
      const gr = g.createRadialGradient(15, 13, 2, 20, 20, 20);
      gr.addColorStop(0, `hsl(${hue},100%,85%)`);
      gr.addColorStop(0.35, `hsl(${hue},90%,58%)`);
      gr.addColorStop(1, `hsl(${hue + 20},90%,22%)`);
      g.fillStyle = gr; g.beginPath(); g.arc(20, 20, 19, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(14, 12, 6, 3.5, -0.6, 0, Math.PI * 2); g.fill();
    });
  }
  function orbSprite(col, key) {
    return NKArcade.sprite('orb' + key, 40, 40, (g) => {
      const gr = g.createRadialGradient(15, 14, 1, 20, 20, 18);
      gr.addColorStop(0, '#fff'); gr.addColorStop(0.3, col); gr.addColorStop(1, NKArcade.shade(col, -0.6));
      g.fillStyle = gr; g.beginPath(); g.arc(20, 20, 17, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5; g.beginPath(); g.arc(20, 20, 15, 3.6, 5.2); g.stroke();
    });
  }
  function wallSprite() {
    return NKArcade.sprite('wall', CELL, CELL, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, CELL);
      gr.addColorStop(0, '#3b4a63'); gr.addColorStop(1, '#151c28');
      g.fillStyle = gr; g.fillRect(0, 0, CELL, CELL);
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 0, CELL, 2); g.fillRect(0, 0, 2, CELL);
      g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, CELL - 2, CELL, 2); g.fillRect(CELL - 2, 0, 2, CELL);
      g.fillStyle = 'rgba(148,163,184,.5)';
      [[5, 5], [CELL - 7, 5], [5, CELL - 7], [CELL - 7, CELL - 7]].forEach(([x, y]) => g.fillRect(x, y, 2, 2));
      g.strokeStyle = 'rgba(244,114,182,.35)'; g.beginPath(); g.moveTo(6, CELL / 2); g.lineTo(CELL - 6, CELL / 2); g.stroke();
    });
  }
  function background(g, w, h) {
    const gr = g.createRadialGradient(w / 2, h * 0.4, 50, w / 2, h / 2, w * 0.75);
    gr.addColorStop(0, '#0b1f1a'); gr.addColorStop(0.6, '#060d12'); gr.addColorStop(1, '#020406');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // floor tiles
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      g.fillStyle = (x + y) % 2 ? 'rgba(74,222,128,.025)' : 'rgba(34,211,238,.02)';
      g.fillRect(x * CELL + 1, y * CELL + 1, CELL - 2, CELL - 2);
    }
    g.strokeStyle = 'rgba(74,222,128,.07)'; g.lineWidth = 1; g.beginPath();
    for (let x = 0; x <= COLS; x++) { g.moveTo(x * CELL + 0.5, 0); g.lineTo(x * CELL + 0.5, h); }
    for (let y = 0; y <= ROWS; y++) { g.moveTo(0, y * CELL + 0.5); g.lineTo(w, y * CELL + 0.5); }
    g.stroke();
    // circuit traces
    const r = NKArcade.rng(42);
    g.strokeStyle = 'rgba(34,211,238,.06)'; g.lineWidth = 2;
    for (let i = 0; i < 26; i++) {
      let x = (r() * COLS | 0) * CELL, y = (r() * ROWS | 0) * CELL;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 4; k++) { if (r() < 0.5) x += (r() < 0.5 ? -1 : 1) * CELL * (1 + (r() * 3 | 0)); else y += (r() < 0.5 ? -1 : 1) * CELL * (1 + (r() * 3 | 0)); g.lineTo(x, y); }
      g.stroke();
      g.fillStyle = 'rgba(34,211,238,.12)'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill();
    }
    NKArcade.vignette(g, w, h, 0.65);
  }

  function render(c) {
    c.drawImage(A.layer('bg', background), 0, 0, A.W, A.H);
    if (!snake) { drawAttract(c); return; }
    const t = A.time;
    // arena border
    c.strokeStyle = A.mode === 'wrap' ? 'rgba(167,139,250,.55)' : 'rgba(74,222,128,.55)';
    c.lineWidth = 2; if (A.mode === 'wrap') c.setLineDash([8, 6]);
    c.strokeRect(1, 1, A.W - 2, A.H - 2); c.setLineDash([]);

    const ws = wallSprite();
    for (const w of walls) {
      c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(w.x * CELL + 3, w.y * CELL + 4, CELL, CELL);
      c.drawImage(ws, w.x * CELL, w.y * CELL, CELL, CELL);
    }
    // foods
    for (const f of foods) {
      if (f.t < 2 && Math.sin(t * 20) > 0) continue;
      const cx = f.x * CELL + CELL / 2, cy = f.y * CELL + CELL / 2 + Math.sin(t * 4 + f.x) * 1.5;
      const col = f.type === 'gold' ? '#fbbf24' : f.type === 'blue' ? '#38bdf8' : '#f472b6';
      NKArcade.glow(c, cx, cy, 26 + Math.sin(t * 6 + f.y) * 3, col, 0.5);
      c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(cx + 2, cy + 9, 7, 2.5, 0, 0, 7); c.fill();
      const sz = CELL * 0.72;
      c.drawImage(orbSprite(col, f.type), cx - sz / 2, cy - sz / 2, sz, sz);
      if (f.type === 'gold') { c.strokeStyle = `rgba(251,191,36,${0.5 + Math.sin(t * 8) * 0.3})`; c.lineWidth = 1.5; c.beginPath(); c.arc(cx, cy, 13 + (t * 20 % 6), 0, 7); c.stroke(); }
    }
    for (const p of powers) {
      if (p.t < 2 && Math.sin(t * 20) > 0) continue;
      const cx = p.x * CELL + CELL / 2, cy = p.y * CELL + CELL / 2;
      NKArcade.glow(c, cx, cy, 30, POWER_COL[p.type], 0.55);
      c.save(); c.translate(cx, cy); c.rotate(t * 1.5);
      c.fillStyle = 'rgba(10,14,20,.9)'; c.strokeStyle = POWER_COL[p.type]; c.lineWidth = 2;
      c.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; c.lineTo(Math.cos(a) * 12, Math.sin(a) * 12); } c.closePath(); c.fill(); c.stroke();
      c.restore();
      c.font = '700 12px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff';
      c.fillText(POWER_ICON[p.type], cx, cy + 1);
    }
    for (const m of hunters) {
      const cx = m.x * CELL + CELL / 2, cy = m.y * CELL + CELL / 2;
      NKArcade.glow(c, cx, cy, 30, '#ef4444', 0.55);
      c.save(); c.translate(cx, cy); c.rotate(t * 5);
      const gr = c.createRadialGradient(-2, -2, 1, 0, 0, 12); gr.addColorStop(0, '#fecaca'); gr.addColorStop(0.4, '#ef4444'); gr.addColorStop(1, '#7f1d1d');
      c.fillStyle = gr; c.beginPath();
      for (let i = 0; i < 10; i++) { const r = i % 2 ? 5 : 12; const a = i * Math.PI / 5; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      c.closePath(); c.fill(); c.restore();
      c.fillStyle = '#fff'; c.fillRect(cx - 3, cy - 2, 2, 2); c.fillRect(cx + 1, cy - 2, 2, 2);
    }
    // snake (interpolated)
    const k = alive ? NKArcade.clamp(stepT / stepInterval(), 0, 1) : 1;
    const pts = snake.map((s, i) => {
      const f = from && from[i] ? from[i] : s;
      if (Math.abs(f.x - s.x) > 1 || Math.abs(f.y - s.y) > 1) return { x: s.x * CELL + CELL / 2, y: s.y * CELL + CELL / 2 };
      return { x: (f.x + (s.x - f.x) * k) * CELL + CELL / 2, y: (f.y + (s.y - f.y) * k) * CELL + CELL / 2 };
    });
    const ghost = effects.ghost > 0;
    c.globalAlpha = ghost ? 0.5 + Math.sin(t * 10) * 0.15 : 1;
    // shadow + body tube
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = CELL * 0.8;
    c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p.x + 3, p.y + 5) : c.moveTo(p.x + 3, p.y + 5))); c.stroke();
    c.strokeStyle = '#0f5132'; c.lineWidth = CELL * 0.62;
    c.beginPath(); let prev = null;
    pts.forEach((p) => { if (prev && Math.hypot(p.x - prev.x, p.y - prev.y) > CELL * 1.5) c.moveTo(p.x, p.y); else if (!prev) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y); prev = p; });
    c.stroke();
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      const sz = (i === 0 ? CELL * 1.02 : CELL * (0.86 - Math.min(0.3, i / snake.length * 0.3)));
      const hi = effects.double > 0 ? ((i + (t * 10 | 0)) % HUES) : Math.min(HUES - 1, Math.floor(i / Math.max(1, snake.length) * HUES));
      c.drawImage(segSprite(hi), p.x - sz / 2, p.y - sz / 2, sz, sz);
    }
    c.globalAlpha = 1;
    if (alive) {
      const h = pts[0];
      NKArcade.glow(c, h.x, h.y, 34, '#4ade80', 0.35);
      const px = -dir.y, py = dir.x;
      for (const sgn of [1, -1]) {
        const ex = h.x + dir.x * 4 + px * 5 * sgn, ey = h.y + dir.y * 4 + py * 5 * sgn;
        c.fillStyle = '#fff'; c.beginPath(); c.arc(ex, ey, 3.6, 0, 7); c.fill();
        c.fillStyle = '#04070a'; c.beginPath(); c.arc(ex + dir.x * 1.4, ey + dir.y * 1.4, 2, 0, 7); c.fill();
      }
      if (effects.magnet > 0) { c.strokeStyle = 'rgba(248,113,113,.35)'; c.beginPath(); c.arc(h.x, h.y, 40 + (t * 60 % 30), 0, 7); c.stroke(); }
    }
    P.draw(c); F.draw(c);
    // UI meters
    if (comboT > 0 && combo > 1) {
      const gr = c.createLinearGradient(0, 0, A.W, 0); gr.addColorStop(0, '#f472b6'); gr.addColorStop(1, '#fbbf24');
      c.fillStyle = gr; c.fillRect(0, A.H - 4, A.W * (comboT / 3), 4);
    }
    c.fillStyle = 'rgba(0,0,0,.45)'; NKArcade.roundRect(c, 6, 6, 190, 20, 6); c.fill();
    c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(12, 12, 80, 8);
    c.fillStyle = dashCharge >= 1 ? '#fbbf24' : '#22d3ee'; c.fillRect(12, 12, 80 * dashCharge, 8);
    c.font = '700 10px system-ui'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = dashCharge >= 1 ? '#fbbf24' : 'rgba(255,255,255,.7)';
    c.fillText(dashCharge >= 1 ? 'DASH READY (Space)' : 'DASH', 98, 16);
    if (levelFlash > 0) { c.fillStyle = `rgba(244,114,182,${levelFlash * 0.06})`; c.fillRect(0, 0, A.W, A.H); }
  }

  function drawAttract(c) {
    const t = performance.now() / 1000;
    for (let i = 19; i >= 0; i--) {
      const x = A.W / 2 + Math.cos(t + i * 0.25) * (170 + i * 3), y = A.H / 2 + Math.sin(t * 1.3 + i * 0.25) * 110;
      c.drawImage(segSprite(Math.min(HUES - 1, i)), x - 13, y - 13, 26, 26);
    }
  }

  A.run(update, render);
})();
