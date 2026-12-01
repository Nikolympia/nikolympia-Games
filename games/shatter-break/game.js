/* Shatter Break — brick breaker with power-ups, special bricks, combo chains and a boss every 5 stages. */
(function () {
  'use strict';
  const W = 800, H = 600;
  const A = NKArcade.create({
    id: 'shatter-break',
    collection: 'shatter_break_leaderboard',
    title: 'Shatter Break',
    tagline: 'Brick breaking with lasers, fireballs, multiball — and a boss every 5 stages.',
    width: W, height: H,
    accent: '#f472b6', accent2: '#22d3ee',
    unit: (s) => Number(s).toLocaleString() + ' pts',
    xpFromScore: (s) => s / 300,
    controls: 'Mouse / touch / ← → to move · Click / Space to launch & fire lasers · P pause',
    howTo: [
      'Keep the ball alive and clear every <b>breakable brick</b> to advance. You have <b>3 lives</b>.',
      'Hit several bricks in a row without touching the paddle to build a <b>chain multiplier</b>.',
      '<b>Bricks</b>: tough ones take several hits, <b>steel</b> is unbreakable, <b>TNT</b> explodes its neighbours, <b>gold</b> drops coins.',
      'Catch capsules: <b>M</b> multiball, <b>W</b> wide paddle, <b>L</b> lasers, <b>F</b> fireball, <b>S</b> slow, <b>C</b> catch, <b>+</b> extra life. Avoid the red <b>shrink</b> and <b>speed</b> ones!',
      'Every <b>5th stage</b> is a boss. Hit its core until the HP bar drains — and dodge its shots.',
    ],
    achievements: [
      { id: 'clear1', name: 'Stage Clear', desc: 'Clear your first stage.' },
      { id: 'chain15', name: 'Chain Breaker', desc: 'Get a 15× chain.' },
      { id: 'multi5', name: 'Ball Pit', desc: 'Have 5+ balls at once.' },
      { id: 'boss1', name: 'Boss Breaker', desc: 'Defeat a boss.' },
      { id: 'boss2', name: 'Double Down', desc: 'Defeat 2 bosses in one run.' },
      { id: 'stage10', name: 'Stage 10', desc: 'Reach stage 10.' },
      { id: 'tnt', name: 'Demolition', desc: 'Destroy 6 bricks with one TNT blast.' },
      { id: 'nolife', name: 'Flawless', desc: 'Clear a stage without losing a life.' },
      { id: 's50k', name: 'Shatter Star', desc: 'Score 50,000.' },
      { id: 'veteran', name: 'Veteran', desc: 'Play 10 runs.' },
    ],
  });
  const { particles: P, floaters: F } = A;

  const BRICK_W = 60, BRICK_H = 22, COLS = 12, TOP = 70, LEFT = (W - COLS * (BRICK_W + 2)) / 2;
  const PU = {
    multi: { c: '#22d3ee', t: 'M' }, wide: { c: '#4ade80', t: 'W' }, laser: { c: '#f87171', t: 'L' },
    fire: { c: '#fb923c', t: 'F' }, slow: { c: '#60a5fa', t: 'S' }, catch: { c: '#c084fc', t: 'C' },
    life: { c: '#f472b6', t: '+' }, shrink: { c: '#dc2626', t: '−', bad: true }, fast: { c: '#dc2626', t: '»', bad: true },
  };
  const PU_KEYS = Object.keys(PU);

  let paddle, balls, bricks, drops, lasers, bossShots, boss, stage, lives, score, chain, effects, lastMouseX,
    laserCD, lostThisStage, bossKills, stageT, transition, coins, bricksBroken;

  A.onStart = function () {
    stage = 1; lives = 3; score = 0; bossKills = 0; coins = 0; bricksBroken = 0;
    lastMouseX = null;
    newStage();
  };

  function newStage() {
    paddle = { x: W / 2, y: H - 40, w: 110, h: 14, baseW: 110 };
    effects = { wide: 0, laser: 0, fire: 0, slow: 0, catch: 0, shrink: 0, fast: 0 };
    balls = []; drops = []; lasers = []; bossShots = [];
    chain = 0; laserCD = 0; lostThisStage = false; stageT = 0;
    transition = 1.6;
    resetBall();
    buildStage();
  }
  function resetBall() {
    balls = [{ x: paddle.x, y: paddle.y - 12, vx: 0, vy: 0, r: 7, stuck: true, off: 0 }];
  }
  function baseSpeed() { return Math.min(620, 360 + stage * 14 + stageT * 1.5); }

  function buildStage() {
    bricks = []; boss = null;
    if (stage % 5 === 0) {
      const hp = 25 + stage * 4;
      boss = { x: W / 2, y: 130, w: 160, h: 50, hp, max: hp, vx: 120 + stage * 6, shotT: 2, hurt: 0 };
      // shield row
      for (let c = 0; c < COLS; c++) if (c % 3 !== 1) addBrick(c, 6, stage > 10 ? 'tough' : 'normal');
      return;
    }
    const seed = stage * 7919;
    const r = A.rng(seed + ((Math.random() * 1000) | 0));
    const rows = Math.min(10, 4 + Math.floor(stage / 2));
    const pattern = stage % 4;
    for (let row = 0; row < rows; row++) {
      for (let c = 0; c < COLS; c++) {
        let keep = true;
        if (pattern === 1) keep = (c + row) % 2 === 0 || row < 2;
        if (pattern === 2) keep = Math.abs(c - 5.5) < rows - row + 1.5;
        if (pattern === 3) keep = !(c > 3 && c < 8 && row > 1 && row < rows - 1);
        if (!keep) continue;
        const x = r();
        let type = 'normal';
        if (x < 0.04 + stage * 0.006) type = 'steel';
        else if (x < 0.1 + stage * 0.006) type = 'tnt';
        else if (x < 0.15 + stage * 0.006) type = 'gold';
        else if (x < 0.32 + stage * 0.02) type = 'tough';
        addBrick(c, row, type);
      }
    }
    if (!bricks.some((b) => b.type !== 'steel')) addBrick(5, 0, 'normal');
  }
  function addBrick(c, row, type) {
    const hp = type === 'tough' ? 2 + Math.min(2, Math.floor(stage / 6)) : type === 'steel' ? Infinity : 1;
    bricks.push({ x: LEFT + c * (BRICK_W + 2), y: TOP + row * (BRICK_H + 2), w: BRICK_W, h: BRICK_H, type, hp, max: hp, flash: 0 });
  }
  const BCOL = { normal: null, tough: '#94a3b8', steel: '#64748b', tnt: '#ef4444', gold: '#fbbf24' };
  function brickColor(b) {
    if (b.type === 'normal') return `hsl(${(b.y - TOP) * 1.6 + 300 + stage * 20},80%,62%)`;
    if (b.type === 'tough') return `hsl(210,25%,${40 + (b.hp / b.max) * 25}%)`;
    return BCOL[b.type];
  }

  function launch() {
    for (const b of balls) if (b.stuck) {
      b.stuck = false;
      const ang = -Math.PI / 2 + (b.off / paddle.w) * 1.2 + (Math.random() - 0.5) * 0.2;
      const sp = baseSpeed();
      b.vx = Math.cos(ang) * sp; b.vy = Math.sin(ang) * sp;
      A.sfx('bounce');
    }
  }
  function fire() {
    if (effects.laser > 0 && laserCD <= 0) {
      lasers.push({ x: paddle.x - paddle.w / 2 + 8, y: paddle.y - 8 }, { x: paddle.x + paddle.w / 2 - 8, y: paddle.y - 8 });
      laserCD = 0.22; A.sfx('laser');
    }
  }
  A.onKey = function (k) { if (k === ' ' || k === 'fire') { launch(); fire(); } };
  A.canvas.addEventListener('pointermove', (e) => { if (A.state === 'playing') lastMouseX = A.toLogical(e.clientX, e.clientY).x; });
  A.canvas.addEventListener('pointerdown', (e) => {
    if (A.state !== 'playing') return;
    lastMouseX = A.toLogical(e.clientX, e.clientY).x;
    launch(); fire();
  });

  function hitBrick(b, ball, fromBlast) {
    if (b.type === 'steel') { if (!(ball && ball.fire)) { b.flash = 0.15; A.sfx('bounce'); return false; } }
    b.hp -= ball && effects.fire > 0 ? 99 : 1;
    b.flash = 0.12;
    if (b.hp > 0) { A.sfx('brick'); score += 5; return false; }
    // destroyed
    const i = bricks.indexOf(b);
    if (i >= 0) bricks.splice(i, 1);
    bricksBroken++;
    chain++;
    const mult = 1 + Math.floor(chain / 3);
    const gain = (b.type === 'tough' ? 30 : b.type === 'gold' ? 60 : b.type === 'steel' ? 80 : 15) * mult * (1 + stage * 0.1);
    score += Math.round(gain);
    if (chain >= 15) A.unlock('chain15');
    if (chain > 2 && chain % 3 === 0) F.add(b.x + b.w / 2, b.y, chain + '× CHAIN', '#fbbf24', 14 + Math.min(10, chain / 2));
    P.emit(b.x + b.w / 2, b.y + b.h / 2, { n: 14, color: [brickColor(b) || '#fff', '#fff'], speed: 220, gravity: 400, life: 0.8 });
    A.sfx('brick');
    if (b.type === 'gold') { coins++; score += 100; F.add(b.x + b.w / 2, b.y, '+100', '#fbbf24'); A.sfx('coin'); }
    if (b.type === 'tnt') explode(b);
    if (!fromBlast && Math.random() < 0.13 + (b.type === 'gold' ? 0.3 : 0)) {
      let kind = PU_KEYS[(Math.random() * PU_KEYS.length) | 0];
      if (kind === 'life' && Math.random() < 0.6) kind = 'multi';
      drops.push({ x: b.x + b.w / 2, y: b.y + b.h / 2, kind, vy: 130 });
    }
    return true;
  }
  function explode(b) {
    A.sfx('explode'); A.shake(10);
    P.emit(b.x + b.w / 2, b.y + b.h / 2, { n: 40, color: ['#ef4444', '#fb923c', '#fde047'], speed: 340, life: 0.7 });
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    let n = 0;
    const victims = bricks.filter((o) => Math.abs(o.x + o.w / 2 - cx) < 70 && Math.abs(o.y + o.h / 2 - cy) < 30);
    for (const o of victims) { if (o.type === 'steel') continue; o.hp = 1; if (hitBrick(o, null, true)) n++; }
    if (n >= 6) A.unlock('tnt');
  }

  function collideBallRect(ball, r) {
    const nx = Math.max(r.x, Math.min(ball.x, r.x + r.w));
    const ny = Math.max(r.y, Math.min(ball.y, r.y + r.h));
    const dx = ball.x - nx, dy = ball.y - ny;
    if (dx * dx + dy * dy > ball.r * ball.r) return false;
    // resolve along the shallowest axis
    const ox = ball.x < r.x + r.w / 2 ? ball.x + ball.r - r.x : r.x + r.w - (ball.x - ball.r);
    const oy = ball.y < r.y + r.h / 2 ? ball.y + ball.r - r.y : r.y + r.h - (ball.y - ball.r);
    if (ox < oy) { ball.vx = ball.x < r.x + r.w / 2 ? -Math.abs(ball.vx) : Math.abs(ball.vx); ball.x += ball.x < r.x + r.w / 2 ? -ox : ox; }
    else { ball.vy = ball.y < r.y + r.h / 2 ? -Math.abs(ball.vy) : Math.abs(ball.vy); ball.y += ball.y < r.y + r.h / 2 ? -oy : oy; }
    return true;
  }

  function applyPower(kind) {
    const p = PU[kind];
    A.sfx(p.bad ? 'hurt' : 'power');
    F.add(paddle.x, paddle.y - 30, kind.toUpperCase(), p.c, 18);
    if (kind === 'multi') {
      const src = balls.filter((b) => !b.stuck);
      const base = src.length ? src : balls;
      const add = [];
      for (const b of base.slice(0, 4)) for (let k = 0; k < 2; k++) {
        const sp = Math.hypot(b.vx, b.vy) || baseSpeed();
        const a = Math.atan2(b.vy || -1, b.vx) + (k ? 0.5 : -0.5);
        add.push({ x: b.x, y: b.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 7, stuck: false, off: 0 });
      }
      balls.push(...add);
      if (balls.length >= 5) A.unlock('multi5');
    } else if (kind === 'life') { lives = Math.min(6, lives + 1); }
    else if (kind === 'wide') { effects.wide = 15; effects.shrink = 0; }
    else if (kind === 'shrink') { effects.shrink = 10; effects.wide = 0; }
    else if (kind === 'slow') { effects.slow = 10; effects.fast = 0; }
    else if (kind === 'fast') { effects.fast = 8; effects.slow = 0; }
    else effects[kind] = kind === 'laser' ? 12 : 10;
  }

  function loseLife() {
    lives--; lostThisStage = true; chain = 0;
    A.sfx('lose'); A.shake(10);
    if (lives <= 0) {
      A.gameOver({
        score, text: `Stage ${stage} · ${bossKills} bosses`,
        stats: [['Stage', stage], ['Bosses', bossKills], ['Bricks', bricksBroken], ['Gold', coins]],
      });
      return;
    }
    effects = { wide: 0, laser: 0, fire: 0, slow: 0, catch: 0, shrink: 0, fast: 0 };
    drops = [];
    resetBall();
  }

  function stageClear() {
    A.unlock('clear1');
    if (!lostThisStage) { A.unlock('nolife'); score += 1000 * stage; F.add(W / 2, H / 2 + 40, 'FLAWLESS +' + (1000 * stage), '#4ade80', 22); }
    score += 500 * stage;
    stage++;
    if (stage >= 10) A.unlock('stage10');
    A.sfx('win');
    newStage();
  }

  function update(dt) {
    if (transition > 0) transition -= dt;
    stageT += dt;
    for (const k in effects) if (effects[k] > 0) effects[k] -= dt;
    // paddle
    const targetW = paddle.baseW * (effects.wide > 0 ? 1.6 : 1) * (effects.shrink > 0 ? 0.6 : 1);
    paddle.w += (targetW - paddle.w) * Math.min(1, dt * 10);
    if (A.down('ArrowLeft', 'a')) { paddle.x -= 620 * dt; lastMouseX = null; }
    if (A.down('ArrowRight', 'd')) { paddle.x += 620 * dt; lastMouseX = null; }
    if (lastMouseX != null) paddle.x += (lastMouseX - paddle.x) * Math.min(1, dt * 25);
    paddle.x = NKArcade.clamp(paddle.x, paddle.w / 2, W - paddle.w / 2);
    if (A.keys[' '] || A.keys.fire) fire();
    if (laserCD > 0) laserCD -= dt;

    const spMul = effects.slow > 0 ? 0.65 : effects.fast > 0 ? 1.35 : 1;
    // balls
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i];
      b.fire = effects.fire > 0;
      if (b.stuck) { b.x = paddle.x + b.off; b.y = paddle.y - paddle.h / 2 - b.r - 1; continue; }
      // normalise speed
      const sp = baseSpeed() * spMul;
      const cur = Math.hypot(b.vx, b.vy) || 1;
      b.vx = b.vx / cur * sp; b.vy = b.vy / cur * sp;
      const steps = Math.ceil(sp * dt / 5);
      for (let s = 0; s < steps; s++) {
        b.x += b.vx * dt / steps; b.y += b.vy * dt / steps;
        if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); A.sfx('bounce'); }
        if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx); A.sfx('bounce'); }
        if (b.y < b.r + 40) { b.y = b.r + 40; b.vy = Math.abs(b.vy); A.sfx('bounce'); }
        // paddle
        const pr = { x: paddle.x - paddle.w / 2, y: paddle.y - paddle.h / 2, w: paddle.w, h: paddle.h };
        if (b.vy > 0 && b.y + b.r >= pr.y && b.y - b.r <= pr.y + pr.h && b.x >= pr.x - b.r && b.x <= pr.x + pr.w + b.r) {
          const off = NKArcade.clamp((b.x - paddle.x) / (paddle.w / 2), -1, 1);
          const ang = -Math.PI / 2 + off * 1.1;
          b.vx = Math.cos(ang) * sp; b.vy = Math.sin(ang) * sp;
          b.y = pr.y - b.r - 0.5;
          chain = 0;
          A.sfx('bounce');
          P.emit(b.x, pr.y, { n: 6, color: '#f472b6', speed: 120, angle: -Math.PI / 2, spread: 2 });
          if (effects.catch > 0) { b.stuck = true; b.off = b.x - paddle.x; }
          break;
        }
        // bricks
        for (let j = bricks.length - 1; j >= 0; j--) {
          const br = bricks[j];
          if (b.x + b.r < br.x || b.x - b.r > br.x + br.w || b.y + b.r < br.y || b.y - b.r > br.y + br.h) continue;
          if (b.fire && br.type !== 'steel') { hitBrick(br, b); continue; }
          if (collideBallRect(b, br)) { hitBrick(br, b); break; }
        }
        // boss
        if (boss && collideBallRect(b, boss)) {
          boss.hp -= b.fire ? 3 : 1; boss.hurt = 0.15; score += 50;
          A.sfx('hit'); A.shake(4);
          P.emit(b.x, b.y, { n: 10, color: ['#a78bfa', '#fff'], speed: 200 });
          if (boss.hp <= 0) killBoss();
        }
      }
      if (b.y > H + 20) balls.splice(i, 1);
    }
    if (!balls.length) { loseLife(); return; }

    // lasers
    for (let i = lasers.length - 1; i >= 0; i--) {
      const l = lasers[i]; l.y -= 900 * dt;
      let hit = false;
      for (const br of bricks) if (l.x > br.x && l.x < br.x + br.w && l.y > br.y && l.y < br.y + br.h) { hitBrick(br, null); hit = true; break; }
      if (!hit && boss && l.x > boss.x - boss.w / 2 && l.x < boss.x + boss.w / 2 && l.y < boss.y + boss.h / 2 && l.y > boss.y - boss.h / 2) {
        boss.hp -= 0.5; boss.hurt = 0.1; hit = true; if (boss.hp <= 0) killBoss();
      }
      if (hit || l.y < 40) lasers.splice(i, 1);
    }
    // drops
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i]; d.y += d.vy * dt;
      if (d.y > paddle.y - 12 && d.y < paddle.y + 12 && Math.abs(d.x - paddle.x) < paddle.w / 2 + 12) { applyPower(d.kind); drops.splice(i, 1); }
      else if (d.y > H + 20) drops.splice(i, 1);
    }
    // boss
    if (boss) {
      const bx = boss;
      bx.x += bx.vx * dt;
      if (bx.x < bx.w / 2 + 10 || bx.x > W - bx.w / 2 - 10) bx.vx *= -1;
      bx.y = 130 + Math.sin(A.time * 1.3) * 30;
      if (bx.hurt > 0) bx.hurt -= dt;
      bx.shotT -= dt;
      if (bx.shotT <= 0) {
        bx.shotT = Math.max(0.6, 1.8 - stage * 0.05);
        const n = stage >= 10 ? 3 : 1;
        for (let k = 0; k < n; k++) {
          const a = Math.atan2(paddle.y - bx.y, paddle.x - bx.x) + (k - (n - 1) / 2) * 0.25;
          bossShots.push({ x: bx.x, y: bx.y + 20, vx: Math.cos(a) * 240, vy: Math.sin(a) * 240 });
        }
        A.sfx('shoot');
      }
    }
    for (let i = bossShots.length - 1; i >= 0; i--) {
      const s = bossShots[i]; s.x += s.vx * dt; s.y += s.vy * dt;
      if (Math.abs(s.x - paddle.x) < paddle.w / 2 && Math.abs(s.y - paddle.y) < 10) {
        bossShots.splice(i, 1);
        effects.shrink = 5; A.sfx('hurt'); A.shake(6); F.add(paddle.x, paddle.y - 20, 'ZAPPED', '#f87171');
        continue;
      }
      if (s.y > H + 10 || s.x < -10 || s.x > W + 10) bossShots.splice(i, 1);
    }

    if (!boss && !bricks.some((b) => b.type !== 'steel')) stageClear();

    const eff = Object.entries(effects).filter(([, v]) => v > 0).map(([k]) => PU[k] ? PU[k].t : '').join(' ');
    A.hud(`<span class="nk-h"><span>Score</span><b>${score.toLocaleString()}</b></span><span class="nk-h"><span>Stage</span><b>${stage}</b></span><span class="nk-h"><span>Lives</span><b>${'♥'.repeat(Math.max(0, lives))}</b></span>${chain > 2 ? `<span class="nk-h"><span>Chain</span><b>${chain}</b></span>` : ''}${eff ? `<span class="nk-h"><span>Power</span><b>${eff}</b></span>` : ''}`);
  }
  function killBoss() {
    if (!boss) return;
    P.emit(boss.x, boss.y, { n: 120, color: ['#a78bfa', '#f472b6', '#fff', '#fde047'], speed: 420, life: 1.2 });
    A.sfx('explode'); A.shake(20);
    score += 5000 * (stage / 5);
    F.add(boss.x, boss.y, 'BOSS DOWN +' + (5000 * stage / 5), '#fde047', 26);
    bossKills++;
    A.unlock('boss1'); if (bossKills >= 2) A.unlock('boss2');
    boss = null; bossShots = [];
    for (let i = 0; i < 3; i++) drops.push({ x: W / 2 + (i - 1) * 60, y: 160, kind: ['life', 'multi', 'laser'][i], vy: 140 });
  }

  // ─── Render ───
  const stars = Array.from({ length: 90 }, () => ({ x: Math.random() * W, y: Math.random() * H, s: Math.random() * 1.6 + 0.3 }));
  function render(c) {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#120818'); g.addColorStop(1, '#05070c');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    for (const s of stars) { c.fillStyle = `rgba(255,255,255,${0.2 + s.s * 0.2})`; c.fillRect(s.x, (s.y + performance.now() * 0.004 * s.s) % H, s.s, s.s); }
    c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(0, 38, W, 2);
    if (!paddle) { NKArcade.glowText(c, 'SHATTER BREAK', W / 2, H / 2, 54, '#f472b6'); return; }

    for (const b of bricks) {
      const col = brickColor(b);
      c.fillStyle = b.flash > 0 ? '#fff' : col;
      if (b.flash > 0) b.flash -= 1 / 60;
      NKArcade.roundRect(c, b.x, b.y, b.w, b.h, 4); c.fill();
      c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(b.x + 3, b.y + 2, b.w - 6, 3);
      if (b.type === 'steel') { c.strokeStyle = '#cbd5e1'; c.strokeRect(b.x + 3.5, b.y + 3.5, b.w - 7, b.h - 7); }
      if (b.type === 'tnt') { c.fillStyle = '#fff'; c.font = '900 11px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('TNT', b.x + b.w / 2, b.y + b.h / 2 + 1); }
      if (b.type === 'gold') { c.fillStyle = '#fff8'; c.beginPath(); c.arc(b.x + b.w / 2, b.y + b.h / 2, 5, 0, 7); c.fill(); }
      if (b.type === 'tough' && b.hp < b.max) { c.strokeStyle = 'rgba(0,0,0,.5)'; c.beginPath(); c.moveTo(b.x + 15, b.y + 4); c.lineTo(b.x + 28, b.y + 14); c.lineTo(b.x + 40, b.y + 8); c.stroke(); }
    }
    if (boss) {
      const bx = boss;
      c.save(); c.translate(bx.x, bx.y);
      c.shadowColor = '#a78bfa'; c.shadowBlur = 30;
      c.fillStyle = bx.hurt > 0 ? '#fff' : '#4c1d95';
      NKArcade.roundRect(c, -bx.w / 2, -bx.h / 2, bx.w, bx.h, 14); c.fill();
      c.shadowBlur = 0;
      c.fillStyle = '#f472b6'; c.beginPath(); c.arc(0, 0, 14 + Math.sin(A.time * 8) * 3, 0, 7); c.fill();
      c.fillStyle = '#0008'; c.fillRect(-bx.w / 2, -bx.h / 2 - 14, bx.w, 6);
      c.fillStyle = '#f472b6'; c.fillRect(-bx.w / 2, -bx.h / 2 - 14, bx.w * Math.max(0, bx.hp / bx.max), 6);
      c.restore();
    }
    for (const s of bossShots) { c.fillStyle = '#f87171'; c.beginPath(); c.arc(s.x, s.y, 6, 0, 7); c.fill(); }
    for (const d of drops) {
      const p = PU[d.kind];
      c.fillStyle = p.c; NKArcade.roundRect(c, d.x - 18, d.y - 9, 36, 18, 9); c.fill();
      c.fillStyle = '#fff'; c.font = '900 13px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(p.t, d.x, d.y + 1);
    }
    c.fillStyle = '#f87171'; for (const l of lasers) c.fillRect(l.x - 1.5, l.y - 10, 3, 14);
    // paddle
    c.shadowColor = effects.laser > 0 ? '#f87171' : '#f472b6'; c.shadowBlur = 18;
    c.fillStyle = effects.catch > 0 ? '#c084fc' : '#f472b6';
    NKArcade.roundRect(c, paddle.x - paddle.w / 2, paddle.y - paddle.h / 2, paddle.w, paddle.h, 7); c.fill();
    c.shadowBlur = 0;
    if (effects.laser > 0) { c.fillStyle = '#f87171'; c.fillRect(paddle.x - paddle.w / 2 + 5, paddle.y - 14, 6, 8); c.fillRect(paddle.x + paddle.w / 2 - 11, paddle.y - 14, 6, 8); }
    // balls
    for (const b of balls) {
      c.shadowColor = b.fire ? '#fb923c' : '#22d3ee'; c.shadowBlur = 16;
      c.fillStyle = b.fire ? '#fdba74' : '#e0f2fe';
      c.beginPath(); c.arc(b.x, b.y, b.r, 0, 7); c.fill();
      if (b.fire) P.emit(b.x, b.y, { n: 1, color: ['#fb923c', '#fde047'], speed: 30, life: 0.3 });
    }
    c.shadowBlur = 0;
    if (balls.some((b) => b.stuck) && A.state === 'playing') {
      c.fillStyle = 'rgba(255,255,255,.7)'; c.font = '700 14px system-ui'; c.textAlign = 'center';
      c.fillText('Click / Space to launch', W / 2, H - 80);
    }
    P.draw(c); F.draw(c);
    if (transition > 0) {
      c.globalAlpha = Math.min(1, transition);
      NKArcade.glowText(c, boss ? `⚠ BOSS STAGE ${stage}` : `STAGE ${stage}`, W / 2, H / 2 + 60, 44, boss ? '#a78bfa' : '#22d3ee');
      c.globalAlpha = 1;
    }
  }

  A.touchButtons([{ side: 'right', buttons: [{ key: 'fire', label: '⚡', cls: 'wide' }] }]);
  A.run(update, render);
})();
