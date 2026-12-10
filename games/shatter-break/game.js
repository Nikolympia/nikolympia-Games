/* Shatter Break — brick breaker with power-ups, special bricks, combo chains and a boss every 5 stages. Real-time 3D (NK3D). */
import NK3D from '../nk3d.js';
(function () {
  'use strict';
  const W = 800, H = 600;
  const A = NKArcade.create({
    three: true,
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
    if (A.down('ArrowLeft', 'a')) { paddle.x -= 700 * dt; lastMouseX = null; }
    if (A.down('ArrowRight', 'd')) { paddle.x += 700 * dt; lastMouseX = null; }
    if (lastMouseX != null) paddle.x = lastMouseX;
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

  // ─── Render (3D) ───
  const U = 40;
  let V = null, T = null, S3 = null;
  NK3D.setup(A, {
    unit: U, hdr: 'venice_sunset', bg: 'hdr', bgBlur: 0.3, bgIntensity: 0.7, exposure: 1.0,
    sun: 2.6, sunDir: [-0.35, 1, 0.45], hemi: 0.3,
    camera: { tilt: 36, margin: 1.02, fov: 40 },
    bloom: { strength: 0.45, radius: 0.4, threshold: 0.9 },
    textures: ['concrete', 'blockwall', 'rust', 'planks', 'carbon', 'bluemetal'],
  }).then(build).catch((e) => console.error('3D init failed', e));

  function tntTexture() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 96;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 96); gr.addColorStop(0, '#dc2626'); gr.addColorStop(1, '#7f1d1d');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 96);
    g.fillStyle = 'rgba(0,0,0,.25)'; for (let x = 0; x < 256; x += 32) g.fillRect(x, 0, 3, 96);
    g.fillStyle = '#fef3c7'; g.fillRect(0, 34, 256, 28);
    g.fillStyle = '#111'; g.font = '900 30px Impact,system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('T N T', 128, 49);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }
  function build(v) {
    V = v; T = V.THREE;
    const sc = V.scene, BW = V.BW, BH = V.BH;
    V.pickPlaneY = 0.3;
    const floor = new T.Mesh(new T.PlaneGeometry(BW + 40, BH + 40), V.mat('concrete', { size: 3, color: 0xd6d3d1, roughness: 0.5 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
    // play field inset: dark carbon mat with a glowing deadline
    const mat = new T.Mesh(new T.PlaneGeometry(BW, BH - 0.8), V.mat('carbon', { size: 0.8, color: 0x8a94a6, roughness: 0.45, metalness: 0.3 }));
    mat.rotation.x = -Math.PI / 2; mat.position.set(0, 0.005, 0.4); mat.receiveShadow = true; sc.add(mat);
    const dead = new T.Mesh(new T.PlaneGeometry(BW, 0.06), new T.MeshBasicMaterial({ color: 0xf472b6 })); dead.rotation.x = -Math.PI / 2; dead.position.set(0, 0.01, BH / 2 - 0.3); sc.add(dead);
    // walls: brushed steel rails
    const steel = V.mat('rust', { size: 1.2, color: 0xc4c9d1, metalness: 0.8, roughness: 0.35 });
    const neon = new T.MeshStandardMaterial({ color: 0x050505, emissive: 0x22d3ee, emissiveIntensity: 2 });
    for (const [w, d, x, z] of [[BW + 1.2, 0.6, 0, -BH / 2 + 0.75 - 0.3], [0.6, BH, -BW / 2 - 0.3, 0], [0.6, BH, BW / 2 + 0.3, 0]]) {
      const r = new T.Mesh(NK3D.roundedBox(w, 0.7, d, 0.1), steel); r.position.set(x, 0.35, z); r.castShadow = r.receiveShadow = true; sc.add(r);
      const n = new T.Mesh(new T.BoxGeometry(w > d ? w - 0.4 : 0.05, 0.05, w > d ? 0.05 : d - 0.4), neon); n.position.set(x + (w > d ? 0 : x < 0 ? 0.31 : -0.31), 0.55, z + (w > d ? 0.31 : 0)); sc.add(n);
    }
    // bricks: one instanced mesh per material type
    const geo = NK3D.roundedBox(BRICK_W / U * 0.97, 0.5, BRICK_H / U * 0.94, 0.06, 2);
    const mats = {
      normal: new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, transmission: V.quality === 'high' ? 0.35 : 0, thickness: 0.4, ior: 1.5, envMapIntensity: 0.9 }),
      tough: V.mat('blockwall', { size: 0.8, color: 0xffffff }),
      steel: V.mat('corrugated', { size: 0.6, color: 0xd1d5db, metalness: 0.85, roughness: 0.4 }),
      tnt: new T.MeshStandardMaterial({ map: tntTexture(), roughness: 0.6 }),
      gold: new T.MeshPhysicalMaterial({ color: 0xffc94a, metalness: 1, roughness: 0.2, clearcoat: 0.5 }),
    };
    const inst = {};
    for (const k in mats) {
      const m = new T.InstancedMesh(geo, mats[k], 200); m.castShadow = m.receiveShadow = true; m.count = 0; m.frustumCulled = false;
      m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(200 * 3).fill(1), 3);
      sc.add(m); inst[k] = m;
    }
    // ball(s): chrome / fire
    const chrome = new T.MeshPhysicalMaterial({ color: 0xffffff, metalness: 1, roughness: 0.04, clearcoat: 1 });
    const fireM = new T.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xf97316, emissiveIntensity: 2.5, roughness: 0.3 });
    const ballGeo = new T.SphereGeometry(1, 32, 24);
    const ballMeshes = [];
    const ballLight = new T.PointLight(0x7dd3fc, 4, 6, 2); ballLight.position.y = 0.6; sc.add(ballLight);
    // paddle
    const paddleG = new T.Group();
    const padBody = new T.Mesh(new T.CapsuleGeometry(0.2, 1, 8, 20), V.mat('carbon', { size: 0.3, color: 0x9aa3b2, roughness: 0.35, metalness: 0.4 })); padBody.rotation.z = Math.PI / 2; padBody.castShadow = true; paddleG.add(padBody);
    const caps = [new T.Mesh(new T.SphereGeometry(0.24, 20, 16), chrome), new T.Mesh(new T.SphereGeometry(0.24, 20, 16), chrome)]; caps.forEach((c2) => { c2.castShadow = true; paddleG.add(c2); });
    const padNeon = new T.Mesh(new T.BoxGeometry(1, 0.05, 0.05), new T.MeshStandardMaterial({ color: 0x050505, emissive: 0xf472b6, emissiveIntensity: 2.4 })); padNeon.position.set(0, 0.05, -0.21); paddleG.add(padNeon);
    const guns = [new T.Mesh(new T.CylinderGeometry(0.06, 0.08, 0.35, 10), steel), new T.Mesh(new T.CylinderGeometry(0.06, 0.08, 0.35, 10), steel)]; guns.forEach((g) => { g.rotation.x = Math.PI / 2; paddleG.add(g); });
    sc.add(paddleG);
    // drops (capsules with a letter)
    const letterTex = {};
    for (const k of PU_KEYS) letterTex[k] = NK3D.textTexture(PU[k].t, { size: 128, font: 84, color: '#fff', shadow: 'rgba(0,0,0,.5)' });
    // boss mech
    const boss3 = new T.Group();
    const hull = new T.Mesh(NK3D.roundedBox(4, 1.2, 1.4, 0.3), V.mat('bluemetal', { size: 1.5, color: 0x8b7bd8, metalness: 0.6, roughness: 0.35 })); hull.castShadow = true; boss3.add(hull);
    const eyeMat = new T.MeshStandardMaterial({ color: 0x220011, emissive: 0xf472b6, emissiveIntensity: 2.5 });
    const eye = new T.Mesh(new T.SphereGeometry(0.42, 28, 20), eyeMat); eye.position.set(0, 0.25, 0.55); boss3.add(eye);
    const pupil = new T.Mesh(new T.SphereGeometry(0.16, 16, 12), new T.MeshStandardMaterial({ color: 0x0b0718 })); pupil.position.set(0, 0.25, 0.92); boss3.add(pupil);
    for (const sx of [-1, 1]) { const arm = new T.Mesh(new T.CylinderGeometry(0.28, 0.35, 1.2, 16), steel); arm.rotation.z = Math.PI / 2; arm.position.set(sx * 2.4, 0, 0); arm.castShadow = true; boss3.add(arm); }
    boss3.visible = false; sc.add(boss3);
    const pool = { drops: new Map(), shots: new Map(), lasers: new Map() };
    S3 = { inst, mats, chrome, fireM, ballGeo, ballMeshes, ballLight, paddleG, padBody, caps, padNeon, guns, letterTex, boss3, eye, eyeMat, pupil, pool, sc, steel };
  }

  const tmp = {};
  function M4() { return tmp.m || (tmp.m = new T.Matrix4()); }
  function C3() { return tmp.c || (tmp.c = new T.Color()); }
  function syncPool(map, list, make, place) {
    const seen = new Set();
    for (const it of list) { let o = map.get(it); if (!o) { o = make(it); S3.sc.add(o); map.set(it, o); } place(o, it); seen.add(it); }
    for (const [it, o] of map) if (!seen.has(it)) { S3.sc.remove(o); map.delete(it); }
  }
  const trailP = [];
  function render(c, dt) {
    if (!V || !S3) { c.fillStyle = '#9fb3c8'; c.font = '700 16px system-ui'; c.textAlign = 'center'; c.fillText('Loading 3D…', W / 2, H / 2); return; }
    const now = performance.now() / 1000;
    if (!paddle) {
      V.orbit(dt || 0.016, 0.05);
      for (const k in S3.inst) S3.inst[k].count = 0;
      // attract: a wall of bricks to admire
      const M = M4(), C = C3(); let n = 0;
      for (let row = 0; row < 6; row++) for (let col = 0; col < COLS; col++) {
        M.makeTranslation((LEFT + col * (BRICK_W + 2) + BRICK_W / 2) / U - V.BW / 2, 0.25 + Math.max(0, Math.sin(now * 2 + col * 0.5 + row)) * 0.15, (TOP + row * (BRICK_H + 2) + BRICK_H / 2) / U - V.BH / 2);
        S3.inst.normal.setMatrixAt(n, M); C.setHSL(((row * 24 + 300) % 360) / 360, 0.8, 0.55); S3.inst.normal.setColorAt(n, C); n++;
      }
      S3.inst.normal.count = n; S3.inst.normal.instanceMatrix.needsUpdate = true; S3.inst.normal.instanceColor.needsUpdate = true;
      S3.paddleG.visible = false; S3.boss3.visible = false; S3.ballLight.intensity = 0; for (const b of S3.ballMeshes) b.visible = false;
      V.syncParticles(0.4); V.render(dt);
      return;
    }
    if (V.cam.yaw !== 0) V.setYaw(0);
    { // phones held upright: look straight down so the board is as big as the screen width allows
      const sb = A.stage.getBoundingClientRect(), want = sb.height > sb.width * 1.05 ? 10 : 36;
      if (V.cam.tilt !== want) { V.cam.tilt = want; V.fitCamera(); }
    }
    // bricks
    const M = M4(), C = C3();
    const counts = { normal: 0, tough: 0, steel: 0, tnt: 0, gold: 0 };
    for (const b of bricks) {
      const m = S3.inst[b.type]; const i = counts[b.type]++;
      const pop = b.flash > 0 ? 1 + b.flash * 2 : 1;
      M.makeScale(pop, pop, pop); M.setPosition((b.x + b.w / 2) / U - V.BW / 2, 0.25, (b.y + b.h / 2) / U - V.BH / 2);
      m.setMatrixAt(i, M);
      if (b.type === 'normal') { C.set(brickColor(b)); m.setColorAt(i, C); }
      else if (b.type === 'tough') { const k = 0.55 + (b.hp / b.max) * 0.45; C.setRGB(k, k, k); m.setColorAt(i, C); }
      else { C.setRGB(1, 1, 1); if (b.flash > 0) C.setRGB(2, 2, 2); m.setColorAt(i, C); }
      if (b.flash > 0) b.flash -= 1 / 60;
    }
    for (const k in S3.inst) { const m = S3.inst[k]; m.count = counts[k]; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    // paddle
    const pc = effects.catch > 0 ? 0xc084fc : effects.laser > 0 ? 0xf87171 : 0xf472b6;
    const pw = paddle.w / U;
    S3.paddleG.visible = true;
    V.toWorld(paddle.x, paddle.y, 0.3, S3.paddleG.position);
    S3.padBody.scale.set(1, (pw - 0.4) / 1, 1);
    S3.caps[0].position.x = -pw / 2 + 0.2; S3.caps[1].position.x = pw / 2 - 0.2;
    S3.padNeon.scale.x = pw - 0.5; S3.padNeon.material.emissive.setHex(pc);
    S3.guns.forEach((g, i) => { g.visible = effects.laser > 0; g.position.set((i ? 1 : -1) * (pw / 2 - 0.2), 0.25, -0.15); });
    // balls
    while (S3.ballMeshes.length < balls.length) { const m = new T.Mesh(S3.ballGeo, S3.chrome); m.castShadow = true; S3.sc.add(m); S3.ballMeshes.push(m); }
    S3.ballMeshes.forEach((m, i) => {
      const b = balls[i]; m.visible = !!b; if (!b) return;
      const r = b.r / U * 1.15; m.scale.set(r, r, r);
      V.toWorld(b.x, b.y, 0.3 + (b.stuck ? 0 : 0.05), m.position);
      m.material = b.fire ? S3.fireM : S3.chrome;
      m.rotation.x += (b.vy || 0) / U * (dt || 0.016) / r; m.rotation.z -= (b.vx || 0) / U * (dt || 0.016) / r;
      if (!b.stuck) trailP.push({ x: m.position.x, y: m.position.y, z: m.position.z, color: b.fire ? '#fb923c' : '#7dd3fc', size: r * 2.2, a: 0.5, life: 0.25 });
      if (b.fire) P.emit(b.x, b.y, { n: 1, color: ['#fb923c', '#fde047'], speed: 30, life: 0.3 });
    });
    const b0 = balls[0];
    S3.ballLight.intensity = b0 ? 5 : 0;
    if (b0) { V.toWorld(b0.x, b0.y, 0.9, S3.ballLight.position); S3.ballLight.color.setHex(b0.fire ? 0xfb923c : 0x7dd3fc); }
    for (let i = trailP.length - 1; i >= 0; i--) { const p = trailP[i]; p.life -= dt || 0.016; p.a = Math.max(0, p.life * 2); if (p.life <= 0) trailP.splice(i, 1); }
    if (trailP.length > 200) trailP.splice(0, trailP.length - 200);
    V.extraParticles = trailP;
    // drops, lasers, boss shots
    syncPool(S3.pool.drops, drops, (d) => {
      const g = new T.Group(); const p = PU[d.kind];
      const body = new T.Mesh(new T.CapsuleGeometry(0.2, 0.55, 6, 16), new T.MeshPhysicalMaterial({ color: p.c, roughness: 0.2, clearcoat: 1, emissive: p.c, emissiveIntensity: 0.35 }));
      body.rotation.z = Math.PI / 2; body.castShadow = true; g.add(body);
      const lab = new T.Sprite(new T.SpriteMaterial({ map: S3.letterTex[d.kind], depthTest: false })); lab.scale.set(0.5, 0.5, 1); lab.position.y = 0.45; lab.renderOrder = 20; g.add(lab);
      return g;
    }, (o, d) => { V.toWorld(d.x, d.y, 0.35, o.position); o.children[0].rotation.x = now * 4; });
    syncPool(S3.pool.lasers, lasers, () => { const m = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 0.5, 8), new T.MeshBasicMaterial({ color: 0xfecaca })); m.rotation.x = Math.PI / 2; return m; }, (o, l) => V.toWorld(l.x, l.y, 0.45, o.position));
    syncPool(S3.pool.shots, bossShots, () => new T.Mesh(new T.SphereGeometry(0.14, 12, 10), new T.MeshStandardMaterial({ color: 0x220000, emissive: 0xff4d4d, emissiveIntensity: 3 })), (o, s2) => V.toWorld(s2.x, s2.y, 0.45, o.position));
    // boss
    S3.boss3.visible = !!boss;
    if (boss) {
      V.toWorld(boss.x, boss.y, 0.9 + Math.sin(now * 2) * 0.1, S3.boss3.position);
      S3.boss3.rotation.y = Math.sin(now) * 0.15;
      S3.eyeMat.emissive.setHex(boss.hurt > 0 ? 0xffffff : 0xf472b6);
      const ang = Math.atan2(paddle.y - boss.y, paddle.x - boss.x);
      S3.pupil.position.set(Math.cos(ang) * 0.12, 0.25, 0.92);
    }

    V.syncParticles(0.45);
    V.render(dt);

    // overlay: boss HP, hints, stage banner, floaters
    if (boss) {
      const p = V.project(boss.x, boss.y, 2.2), w = 170;
      c.fillStyle = 'rgba(0,0,0,.6)'; NKArcade.roundRect(c, p.x - w / 2, p.y, w, 9, 4); c.fill();
      const hpg = c.createLinearGradient(p.x - w / 2, 0, p.x + w / 2, 0); hpg.addColorStop(0, '#f472b6'); hpg.addColorStop(1, '#a78bfa');
      c.fillStyle = hpg; NKArcade.roundRect(c, p.x - w / 2, p.y, w * Math.max(0, boss.hp / boss.max), 9, 4); c.fill();
    }
    V.drawFloaters(c, 1);
    if (balls.some((b) => b.stuck) && A.state === 'playing') {
      c.fillStyle = 'rgba(255,255,255,.9)'; c.font = '800 15px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('Click / Space to launch', W / 2, H - 70);
    }
    if (transition > 0) {
      c.globalAlpha = Math.min(1, transition);
      NKArcade.glowText(c, boss ? `⚠ BOSS STAGE ${stage}` : `STAGE ${stage}`, W / 2, H / 2 + 40, 44, boss ? '#a78bfa' : '#22d3ee');
      c.globalAlpha = 1;
    }
  }

  A.touchButtons([{ side: 'right', buttons: [{ key: 'fire', label: '⚡', cls: 'wide' }] }]);
  // score so far counts even if you quit mid-run (Hub, menu, restart, closing the tab)
  A.liveScore = () => ({ score, text: `Stage ${stage} (quit)` });
  A.run(update, render);
})();
