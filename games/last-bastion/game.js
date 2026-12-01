/* Last Bastion — tower defense: 6 towers × 4 tiers, 7 enemy types, bosses, 3 maps, endless waves, 2× speed. */
(function () {
  'use strict';
  const W = 960, H = 600, CS = 40, GW = 24, GH = 13, UIY = GH * CS;
  const MAPS = {
    serpent: { name: 'Serpentine', pts: [[-1, 2], [20, 2], [20, 6], [3, 6], [3, 10], [24, 10]] },
    cross: { name: 'Crossroads', pts: [[-1, 6], [6, 6], [6, 1], [12, 1], [12, 11], [18, 11], [18, 4], [24, 4]] },
    spiral: { name: 'Spiral', pts: [[-1, 1], [22, 1], [22, 11], [2, 11], [2, 4], [18, 4], [18, 8], [8, 8]] },
  };
  const TOWERS = {
    blaster: { name: 'Blaster', cost: 50, color: '#38bdf8', range: 120, rate: 2.2, dmg: 9, desc: 'Fast single-target shots.' },
    cannon: { name: 'Cannon', cost: 90, color: '#fb923c', range: 115, rate: 0.7, dmg: 26, splash: 55, desc: 'Explosive splash damage.' },
    frost: { name: 'Frost', cost: 75, color: '#a5f3fc', range: 100, rate: 1.1, dmg: 4, slow: 0.45, desc: 'Slows enemies in an area.' },
    laser: { name: 'Laser', cost: 140, color: '#f472b6', range: 150, rate: 0, dps: 34, desc: 'Continuous beam, ramps up on one target.' },
    tesla: { name: 'Tesla', cost: 160, color: '#c084fc', range: 110, rate: 0.9, dmg: 22, chain: 4, desc: 'Lightning chains between enemies.' },
    sniper: { name: 'Railgun', cost: 180, color: '#fde047', range: 320, rate: 0.4, dmg: 95, desc: 'Huge range, pierces armor.' },
  };
  const TKEYS = Object.keys(TOWERS);
  const ENEMIES = {
    grunt: { hp: 40, sp: 48, gold: 5, col: '#4ade80', r: 10 },
    runner: { hp: 24, sp: 95, gold: 5, col: '#facc15', r: 8 },
    tank: { hp: 160, sp: 30, gold: 14, col: '#94a3b8', r: 14, armor: 6 },
    swarm: { hp: 12, sp: 70, gold: 2, col: '#fb7185', r: 6 },
    healer: { hp: 70, sp: 42, gold: 12, col: '#2dd4bf', r: 11, heal: true },
    shield: { hp: 90, sp: 40, gold: 12, col: '#818cf8', r: 12, shield: 60 },
    boss: { hp: 1400, sp: 24, gold: 150, col: '#ef4444', r: 22, armor: 10 },
  };

  const A = NKArcade.create({
    id: 'last-bastion',
    collection: 'last_bastion_leaderboard',
    title: 'Last Bastion',
    tagline: 'Tower defense. Six towers, four tiers each, endless waves — how long can the bastion hold?',
    width: W, height: H,
    accent: '#fb923c', accent2: '#38bdf8',
    unit: (s) => Number(s).toLocaleString() + ' pts',
    xpFromScore: (s) => s / 300,
    noAutoPause: false,
    controls: 'Click a tower below, then a grass tile to build · Click a tower to upgrade / sell · 1–6 pick tower · Space = next wave · F = 2× speed',
    modes: Object.entries(MAPS).map(([id, m]) => ({ id, name: m.name, desc: id === 'serpent' ? 'Long path — beginner friendly.' : id === 'cross' ? 'Twisting route, medium.' : 'Short spiral. Hard. ×1.3 score.' })),
    howTo: [
      'Enemies walk the path. Each one that reaches the end costs <b>lives</b> (bosses cost 5). Lose all 20 and the bastion falls.',
      'Build towers on grass with <b>gold</b>. Click a tower to <b>upgrade</b> it (4 tiers) or <b>sell</b> it for 70% back.',
      '<b>Blaster</b> fast · <b>Cannon</b> splash · <b>Frost</b> slows · <b>Laser</b> beam ramps up · <b>Tesla</b> chains · <b>Railgun</b> long range, ignores armor.',
      'Enemies: <b>tanks</b> have armor (big hits work best), <b>healers</b> mend allies, <b>shielded</b> ones need extra damage, and there is a <b>boss</b> every 10 waves.',
      'Call the next wave early (<b>Space</b>) for bonus gold. <b>F</b> toggles 2× speed.',
    ],
    achievements: [
      { id: 'w5', name: 'Holding Strong', desc: 'Survive wave 5.' },
      { id: 'w15', name: 'Iron Wall', desc: 'Survive wave 15.' },
      { id: 'w30', name: 'Unbreakable', desc: 'Survive wave 30.' },
      { id: 'boss', name: 'Giant Slayer', desc: 'Kill a boss.' },
      { id: 'max', name: 'Fully Loaded', desc: 'Upgrade a tower to tier 4.' },
      { id: 'all6', name: 'Arsenal', desc: 'Have all 6 tower types at once.' },
      { id: 'perfect10', name: 'Untouched', desc: 'Reach wave 10 without losing a life.' },
      { id: 'rich', name: 'War Chest', desc: 'Hold 2,000 gold.' },
      { id: 'kills1k', name: 'Thousand Fallen', desc: '1,000 kills in one game.' },
      { id: 'veteran', name: 'Veteran', desc: 'Play 10 runs.' },
    ],
  });
  const { particles: P, floaters: F } = A;

  let path, pathLen, segs, pathCells, towers, enemies, shots, beams, wave, gold, lives, score, kills, selected, buildType,
    spawnQ, spawnT, waveActive, speed, hover, lostLife, bossKills, betweenT;

  function buildPath(map) {
    const pts = map.pts.map(([x, y]) => ({ x: x * CS + CS / 2, y: y * CS + CS / 2 }));
    segs = []; pathLen = 0; pathCells = new Set();
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.y - a.y);
      segs.push({ a, b, len, start: pathLen }); pathLen += len;
      const [ax, ay] = map.pts[i], [bx, by] = map.pts[i + 1];
      for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) pathCells.add(x + ',' + y);
    }
    path = pts;
  }
  function posAt(d) {
    for (const s of segs) if (d <= s.start + s.len) { const t = (d - s.start) / s.len; return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t }; }
    const l = segs[segs.length - 1]; return { x: l.b.x, y: l.b.y };
  }

  A.onStart = function (mode) {
    buildPath(MAPS[mode] || MAPS.serpent);
    towers = []; enemies = []; shots = []; beams = [];
    wave = 0; gold = 220; lives = 20; score = 0; kills = 0; selected = null; buildType = 'blaster';
    spawnQ = []; spawnT = 0; waveActive = false; speed = 1; lostLife = false; bossKills = 0; betweenT = 8;
  };

  function startWave() {
    if (waveActive && spawnQ.length) return;
    if (!waveActive && betweenT > 0 && wave > 0) { const bonus = Math.ceil(betweenT * 3); gold += bonus; F.add(W - 120, UIY - 20, `Early +${bonus}g`, '#fde047'); }
    wave++; waveActive = true; betweenT = 0;
    const hpMul = Math.pow(1.13, wave - 1) * (1 + Math.max(0, wave - 20) * 0.05);
    const q = [];
    const n = 8 + Math.floor(wave * 1.6);
    for (let i = 0; i < n; i++) {
      let t = 'grunt';
      const r = Math.random();
      if (wave >= 3 && r < 0.25) t = 'runner';
      if (wave >= 5 && r > 0.8) t = 'tank';
      if (wave >= 7 && r > 0.6 && r < 0.7) t = 'healer';
      if (wave >= 9 && r > 0.7 && r < 0.8) t = 'shield';
      q.push({ t, hpMul });
      if (wave >= 4 && i % 6 === 0) for (let k = 0; k < 4; k++) q.push({ t: 'swarm', hpMul, gap: 0.15 });
    }
    if (wave % 10 === 0) q.push({ t: 'boss', hpMul: hpMul * (1 + wave / 30) });
    spawnQ = q; spawnT = 0.5;
    A.sfx('select');
  }
  function spawn(item) {
    const d = ENEMIES[item.t];
    const hp = d.hp * item.hpMul;
    enemies.push({ type: item.t, d: 0, hp, max: hp, sp: d.sp, slow: 0, r: d.r, col: d.col, armor: (d.armor || 0) * (1 + wave / 25), shield: d.shield ? d.shield * item.hpMul : 0, gold: d.gold, healT: 1, wob: Math.random() * 6 });
  }

  function towerStats(t) {
    const b = TOWERS[t.type], k = 1 + t.lvl * 0.55;
    return { range: b.range * (1 + t.lvl * 0.12), rate: b.rate * (1 + t.lvl * 0.2), dmg: (b.dmg || 0) * k, dps: (b.dps || 0) * k, splash: b.splash ? b.splash * (1 + t.lvl * 0.15) : 0, slow: b.slow ? Math.min(0.7, b.slow + t.lvl * 0.07) : 0, chain: b.chain ? b.chain + t.lvl : 0 };
  }
  const upCost = (t) => Math.round(TOWERS[t.type].cost * (0.8 + t.lvl * 0.7));
  const sellVal = (t) => Math.round(t.spent * 0.7);

  function hit(e, dmg, pierce) {
    if (e.dead) return;
    let d = pierce ? dmg : Math.max(dmg * 0.2, dmg - e.armor);
    if (e.shield > 0) { const s = Math.min(e.shield, d); e.shield -= s; d -= s * 0.7; }
    e.hp -= d; e.flash = 0.06;
    if (e.hp <= 0) {
      e.dead = true; kills++;
      const g = Math.round(e.gold * (1 + wave * 0.02));
      gold += g; score += Math.round(e.gold * 10 * (A.mode === 'spiral' ? 1.3 : 1));
      const p = posAt(e.d);
      P.emit(p.x, p.y, { n: e.type === 'boss' ? 80 : 10, color: [e.col, '#fff'], speed: e.type === 'boss' ? 300 : 140, life: 0.6 });
      if (Math.random() < 0.3 || e.type === 'boss') F.add(p.x, p.y - 10, '+' + g + 'g', '#fde047', 12);
      if (e.type === 'boss') { A.sfx('explode'); A.shake(14); bossKills++; A.unlock('boss'); } else A.sfx('step');
      if (kills >= 1000) A.unlock('kills1k');
    }
  }

  // ─── Input ───
  function cellAt(x, y) { return { gx: Math.floor(x / CS), gy: Math.floor(y / CS) }; }
  function canBuild(gx, gy) {
    return gx >= 0 && gy >= 0 && gx < GW && gy < GH && !pathCells.has(gx + ',' + gy) && !towers.some((t) => t.gx === gx && t.gy === gy);
  }
  const UI = {
    tower: (i) => ({ x: 10 + i * 112, y: UIY + 8, w: 106, h: 72 }),
    wave: { x: W - 190, y: UIY + 8, w: 180, h: 34 },
    speed: { x: W - 190, y: UIY + 46, w: 86, h: 34 },
    menu: { x: W - 96, y: UIY + 46, w: 86, h: 34 },
    up: { x: 0, y: 0, w: 120, h: 30 }, sell: { x: 0, y: 0, w: 120, h: 30 },
  };
  const inR = (p, r) => p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h;
  A.canvas.addEventListener('pointermove', (e) => { hover = A.toLogical(e.clientX, e.clientY); });
  A.canvas.addEventListener('pointerdown', (e) => {
    if (A.state !== 'playing') return;
    const p = A.toLogical(e.clientX, e.clientY);
    hover = p;
    if (selected) {
      const pr = selPanel();
      if (inR(p, pr.up)) { upgrade(selected); return; }
      if (inR(p, pr.sell)) { sell(selected); return; }
    }
    if (p.y > UIY) {
      for (let i = 0; i < TKEYS.length; i++) if (inR(p, UI.tower(i))) { buildType = TKEYS[i]; selected = null; A.sfx('click'); return; }
      if (inR(p, UI.wave)) { startWave(); return; }
      if (inR(p, UI.speed)) { speed = speed === 1 ? 2 : speed === 2 ? 3 : 1; A.sfx('click'); return; }
      if (inR(p, UI.menu)) { A.pause(); return; }
      return;
    }
    const { gx, gy } = cellAt(p.x, p.y);
    const t = towers.find((o) => o.gx === gx && o.gy === gy);
    if (t) { selected = selected === t ? null : t; A.sfx('click'); return; }
    selected = null;
    if (buildType && canBuild(gx, gy)) {
      const cost = TOWERS[buildType].cost;
      if (gold < cost) { A.sfx('hurt'); F.add(p.x, p.y, 'Need ' + cost + 'g', '#f87171', 13); return; }
      gold -= cost;
      towers.push({ type: buildType, gx, gy, x: gx * CS + CS / 2, y: gy * CS + CS / 2, lvl: 0, cd: 0, a: 0, spent: cost, target: null, ramp: 0, kills: 0 });
      A.sfx('coin');
      P.emit(gx * CS + CS / 2, gy * CS + CS / 2, { n: 14, color: TOWERS[buildType].color, speed: 120 });
      if (new Set(towers.map((x) => x.type)).size === 6) A.unlock('all6');
    }
  });
  function upgrade(t) {
    if (t.lvl >= 3) return;
    const c = upCost(t);
    if (gold < c) { A.sfx('hurt'); return; }
    gold -= c; t.spent += c; t.lvl++;
    A.sfx('power'); P.emit(t.x, t.y, { n: 24, color: [TOWERS[t.type].color, '#fff'], speed: 160 });
    if (t.lvl >= 3) A.unlock('max');
  }
  function sell(t) {
    gold += sellVal(t); towers = towers.filter((o) => o !== t); selected = null; A.sfx('coin');
  }
  A.onKey = function (k) {
    const n = parseInt(k, 10);
    if (n >= 1 && n <= 6) { buildType = TKEYS[n - 1]; selected = null; }
    if (k === ' ' || k === 'n') startWave();
    if (k === 'f') speed = speed === 1 ? 2 : speed === 2 ? 3 : 1;
    if (k === 'u' && selected) upgrade(selected);
    if ((k === 'Delete' || k === 'Backspace') && selected) sell(selected);
  };

  function selPanel() {
    const t = selected;
    let x = t.x + 30, y = t.y - 60;
    if (x + 150 > W) x = t.x - 180;
    if (y < 4) y = 4; if (y + 120 > UIY) y = UIY - 124;
    return { x, y, w: 150, h: 120, up: { x: x + 15, y: y + 50, w: 120, h: 28 }, sell: { x: x + 15, y: y + 84, w: 120, h: 28 } };
  }

  // ─── Update ───
  function update(rawDt) {
    if (gold >= 2000) A.unlock('rich');
    for (let s = 0; s < speed; s++) step(rawDt);
    A.hud(`<span class="nk-h"><span>Wave</span><b>${wave}</b></span><span class="nk-h"><span>Gold</span><b>${gold}</b></span><span class="nk-h"><span>Lives</span><b>${lives}</b></span><span class="nk-h"><span>Score</span><b>${score.toLocaleString()}</b></span>`);
  }
  function step(dt) {
    if (lives <= 0) return;
    // spawning
    if (spawnQ.length) {
      spawnT -= dt;
      if (spawnT <= 0) { const it = spawnQ.shift(); spawn(it); spawnT = it.gap || Math.max(0.25, 0.9 - wave * 0.02); }
    } else if (waveActive && !enemies.length) {
      waveActive = false; betweenT = 12;
      const bonus = 20 + wave * 5;
      gold += bonus; score += wave * 50;
      F.add(W / 2, UIY / 2, `WAVE ${wave} CLEARED  +${bonus}g`, '#4ade80', 24);
      A.sfx('win');
      if (wave >= 5) A.unlock('w5'); if (wave >= 15) A.unlock('w15'); if (wave >= 30) A.unlock('w30');
      if (wave >= 10 && !lostLife) A.unlock('perfect10');
    }
    if (!waveActive && wave > 0) { betweenT -= dt; if (betweenT <= 0) startWave(); }

    // enemies
    for (const e of enemies) {
      if (e.dead) continue;
      if (e.slow > 0) e.slow -= dt;
      const sp = e.sp * (e.slow > 0 ? 1 - e.slowAmt : 1);
      e.d += sp * dt; e.wob += dt * 8;
      if (e.flash > 0) e.flash -= dt;
      if (e.type === 'healer') {
        e.healT -= dt;
        if (e.healT <= 0) {
          e.healT = 1.5;
          const p = posAt(e.d);
          for (const o of enemies) if (!o.dead && o !== e) { const q = posAt(o.d); if (Math.hypot(q.x - p.x, q.y - p.y) < 80) o.hp = Math.min(o.max, o.hp + o.max * 0.08); }
          P.emit(p.x, p.y, { n: 8, color: '#2dd4bf', speed: 80 });
        }
      }
      if (e.d >= pathLen) {
        e.dead = true; e.leaked = true;
        const dmg = e.type === 'boss' ? 5 : 1;
        lives -= dmg; lostLife = true;
        A.sfx('hurt'); A.shake(6);
        if (lives <= 0) { lives = 0; lose(); return; }
      }
    }
    enemies = enemies.filter((e) => !e.dead);

    // towers
    beams = [];
    for (const t of towers) {
      const s = towerStats(t);
      const inRange = enemies.filter((e) => { const p = posAt(e.d); return (p.x - t.x) ** 2 + (p.y - t.y) ** 2 < s.range * s.range; });
      if (!inRange.length) { t.ramp = 0; t.target = null; continue; }
      inRange.sort((a, b) => b.d - a.d);
      const tgt = t.type === 'sniper' ? inRange.reduce((a, b) => (b.hp > a.hp ? b : a)) : inRange[0];
      const tp = posAt(tgt.d);
      t.a = Math.atan2(tp.y - t.y, tp.x - t.x);
      if (t.type === 'laser') {
        if (t.target !== tgt) { t.target = tgt; t.ramp = 0; }
        t.ramp = Math.min(3, t.ramp + dt);
        hit(tgt, s.dps * (1 + t.ramp * 0.6) * dt, false);
        beams.push({ x1: t.x, y1: t.y, x2: tp.x, y2: tp.y, w: 2 + t.ramp + t.lvl, col: '#f472b6' });
        continue;
      }
      t.cd -= dt;
      if (t.cd > 0) continue;
      t.cd = 1 / s.rate;
      if (t.type === 'frost') {
        for (const e of inRange) { e.slow = 1.2; e.slowAmt = s.slow; hit(e, s.dmg, false); }
        shots.push({ kind: 'ring', x: t.x, y: t.y, r: 0, max: s.range, t: 0.35 });
        continue;
      }
      if (t.type === 'tesla') {
        let cur = tgt, prev = { x: t.x, y: t.y }; const hitSet = new Set();
        for (let k = 0; k < s.chain && cur; k++) {
          const cp = posAt(cur.d);
          beams.push({ x1: prev.x, y1: prev.y, x2: cp.x, y2: cp.y, w: 2, col: '#c084fc', zig: true, life: 0.12 });
          hit(cur, s.dmg * Math.pow(0.85, k), false); hitSet.add(cur);
          prev = cp;
          cur = enemies.filter((e) => !hitSet.has(e) && !e.dead).map((e) => ({ e, p: posAt(e.d) })).filter((o) => Math.hypot(o.p.x - cp.x, o.p.y - cp.y) < 90).sort((a, b) => Math.hypot(a.p.x - cp.x, a.p.y - cp.y) - Math.hypot(b.p.x - cp.x, b.p.y - cp.y))[0]?.e;
        }
        shots.push({ kind: 'zap', beams: beams.filter((b) => b.zig), t: 0.12 });
        A.sfx('laser');
        continue;
      }
      if (t.type === 'sniper') {
        hit(tgt, s.dmg, true);
        shots.push({ kind: 'rail', x1: t.x, y1: t.y, x2: tp.x, y2: tp.y, t: 0.15 });
        A.sfx('laser');
        continue;
      }
      shots.push({ kind: t.type === 'cannon' ? 'shell' : 'bolt', x: t.x, y: t.y, tgt, dmg: s.dmg, splash: s.splash, sp: t.type === 'cannon' ? 380 : 620, col: TOWERS[t.type].color });
      if (t.type === 'blaster') A.sfx('shoot');
    }
    // projectiles
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      if (s.kind === 'ring' || s.kind === 'rail' || s.kind === 'zap') { s.t -= dt; if (s.kind === 'ring') s.r = s.max * (1 - s.t / 0.35); if (s.t <= 0) shots.splice(i, 1); continue; }
      const tp = s.tgt && !s.tgt.dead ? posAt(s.tgt.d) : s.last;
      if (!tp) { shots.splice(i, 1); continue; }
      s.last = tp;
      const dx = tp.x - s.x, dy = tp.y - s.y, d = Math.hypot(dx, dy);
      if (d < s.sp * dt + 4) {
        if (s.splash) {
          for (const e of enemies) { const p = posAt(e.d); if (Math.hypot(p.x - tp.x, p.y - tp.y) < s.splash) hit(e, s.dmg, false); }
          P.emit(tp.x, tp.y, { n: 16, color: ['#fb923c', '#fde047'], speed: 160, life: 0.4 });
          A.sfx('hit');
        } else if (s.tgt && !s.tgt.dead) hit(s.tgt, s.dmg, false);
        shots.splice(i, 1);
      } else { s.x += dx / d * s.sp * dt; s.y += dy / d * s.sp * dt; }
    }
  }
  function lose() {
    A.sfx('explode'); A.shake(20);
    A.gameOver({
      score: score + wave * 100, title: 'The bastion has fallen',
      text: `Wave ${wave} · ${MAPS[A.mode].name}`,
      stats: [['Wave', wave], ['Kills', kills], ['Towers', towers.length], ['Bosses', bossKills], ['Map', MAPS[A.mode].name]],
      delay: 1000,
    });
  }

  // ─── Render ───
  function render(c) {
    c.fillStyle = '#0d1a10'; c.fillRect(0, 0, W, H);
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      c.fillStyle = (x + y) % 2 ? '#13261a' : '#11221a';
      c.fillRect(x * CS, y * CS, CS, CS);
    }
    if (!path) { buildPath(MAPS[A.mode] || MAPS.serpent); }
    // path
    c.strokeStyle = '#3f2e1d'; c.lineWidth = CS - 4; c.lineJoin = 'round'; c.lineCap = 'square';
    c.beginPath(); path.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.stroke();
    c.strokeStyle = '#5b4229'; c.lineWidth = CS - 14; c.stroke();
    c.lineWidth = 1;
    const end = path[path.length - 1];
    c.fillStyle = '#1e3a8a'; c.fillRect(Math.min(end.x, W - 30) - 4, end.y - 26, 30, 52);
    c.fillStyle = '#60a5fa'; c.fillRect(Math.min(end.x, W - 30), end.y - 20, 22, 40);
    if (!towers) return;

    // hover build preview
    if (hover && hover.y < UIY && buildType && !selected) {
      const { gx, gy } = cellAt(hover.x, hover.y);
      const ok = canBuild(gx, gy) && gold >= TOWERS[buildType].cost;
      c.fillStyle = ok ? 'rgba(74,222,128,.25)' : 'rgba(248,113,113,.25)';
      c.fillRect(gx * CS, gy * CS, CS, CS);
      if (canBuild(gx, gy)) { c.strokeStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.arc(gx * CS + CS / 2, gy * CS + CS / 2, TOWERS[buildType].range, 0, 7); c.stroke(); }
    }
    // towers
    for (const t of towers) {
      const b = TOWERS[t.type];
      c.fillStyle = '#1f2937'; NKArcade.roundRect(c, t.x - 17, t.y - 17, 34, 34, 8); c.fill();
      c.strokeStyle = b.color; c.lineWidth = 2; c.stroke(); c.lineWidth = 1;
      c.save(); c.translate(t.x, t.y); c.rotate(t.a);
      c.fillStyle = b.color;
      if (t.type === 'cannon') { c.fillRect(0, -6, 18, 12); c.beginPath(); c.arc(0, 0, 10, 0, 7); c.fill(); }
      else if (t.type === 'frost') { for (let i = 0; i < 6; i++) { c.rotate(Math.PI / 3); c.fillRect(0, -2, 13, 4); } }
      else if (t.type === 'tesla') { c.beginPath(); c.arc(0, 0, 9 + Math.sin(A.time * 10) * 2, 0, 7); c.fill(); }
      else if (t.type === 'sniper') { c.fillRect(0, -3, 24, 6); c.fillRect(-8, -7, 12, 14); }
      else if (t.type === 'laser') { c.beginPath(); c.moveTo(16, 0); c.lineTo(-8, -9); c.lineTo(-8, 9); c.fill(); }
      else { c.fillRect(0, -4, 16, 8); c.beginPath(); c.arc(0, 0, 8, 0, 7); c.fill(); }
      c.restore();
      for (let i = 0; i < t.lvl; i++) { c.fillStyle = '#fde047'; c.fillRect(t.x - 14 + i * 9, t.y + 12, 6, 4); }
    }
    // enemies
    for (const e of enemies) {
      const p = posAt(e.d);
      const y = p.y + Math.sin(e.wob) * 1.5;
      c.fillStyle = e.flash > 0 ? '#fff' : e.col;
      if (e.slow > 0) { c.fillStyle = e.flash > 0 ? '#fff' : '#bae6fd'; }
      c.beginPath(); c.arc(p.x, y, e.r, 0, 7); c.fill();
      if (e.armor > 0) { c.strokeStyle = '#e2e8f0'; c.lineWidth = 2; c.stroke(); c.lineWidth = 1; }
      if (e.shield > 0) { c.strokeStyle = '#818cf8'; c.globalAlpha = 0.7; c.beginPath(); c.arc(p.x, y, e.r + 5, 0, 7); c.stroke(); c.globalAlpha = 1; }
      if (e.type === 'boss') { c.fillStyle = '#000'; c.fillRect(p.x - 8, y - 6, 5, 5); c.fillRect(p.x + 3, y - 6, 5, 5); }
      if (e.hp < e.max) {
        c.fillStyle = '#000a'; c.fillRect(p.x - e.r, y - e.r - 8, e.r * 2, 4);
        c.fillStyle = e.hp / e.max > 0.5 ? '#4ade80' : e.hp / e.max > 0.25 ? '#facc15' : '#f87171';
        c.fillRect(p.x - e.r, y - e.r - 8, e.r * 2 * e.hp / e.max, 4);
      }
    }
    // shots
    for (const s of shots) {
      if (s.kind === 'ring') { c.strokeStyle = `rgba(165,243,252,${s.t * 2})`; c.lineWidth = 3; c.beginPath(); c.arc(s.x, s.y, s.r, 0, 7); c.stroke(); c.lineWidth = 1; }
      else if (s.kind === 'rail') { c.strokeStyle = `rgba(253,224,71,${s.t * 6})`; c.lineWidth = 3; c.beginPath(); c.moveTo(s.x1, s.y1); c.lineTo(s.x2, s.y2); c.stroke(); c.lineWidth = 1; }
      else if (s.kind === 'zap') { for (const b of s.beams) zig(c, b); }
      else { c.fillStyle = s.col; c.beginPath(); c.arc(s.x, s.y, s.kind === 'shell' ? 5 : 3, 0, 7); c.fill(); }
    }
    for (const b of beams) if (!b.zig) { c.strokeStyle = b.col; c.lineWidth = b.w; c.shadowColor = b.col; c.shadowBlur = 10; c.beginPath(); c.moveTo(b.x1, b.y1); c.lineTo(b.x2, b.y2); c.stroke(); c.shadowBlur = 0; c.lineWidth = 1; }
    // selected panel
    if (selected) {
      const s = towerStats(selected);
      c.strokeStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.arc(selected.x, selected.y, s.range, 0, 7); c.stroke();
      const pr = selPanel();
      c.fillStyle = 'rgba(10,15,20,.95)'; NKArcade.roundRect(c, pr.x, pr.y, pr.w, pr.h, 10); c.fill(); c.strokeStyle = TOWERS[selected.type].color; c.stroke();
      c.fillStyle = '#fff'; c.font = '800 13px system-ui'; c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillText(`${TOWERS[selected.type].name} · Tier ${selected.lvl + 1}`, pr.x + 10, pr.y + 16);
      c.fillStyle = 'rgba(255,255,255,.6)'; c.font = '11px system-ui';
      c.fillText(selected.type === 'laser' ? `${Math.round(s.dps)} dps · range ${Math.round(s.range)}` : `${Math.round(s.dmg)} dmg · ${s.rate.toFixed(1)}/s · rng ${Math.round(s.range)}`, pr.x + 10, pr.y + 34);
      const max = selected.lvl >= 3, uc = upCost(selected);
      c.fillStyle = max ? '#334155' : gold >= uc ? '#16a34a' : '#7f1d1d'; NKArcade.roundRect(c, pr.up.x, pr.up.y, pr.up.w, pr.up.h, 7); c.fill();
      c.fillStyle = '#fff'; c.font = '800 12px system-ui'; c.textAlign = 'center';
      c.fillText(max ? 'MAX TIER' : `Upgrade ${uc}g (U)`, pr.up.x + 60, pr.up.y + 15);
      c.fillStyle = '#92400e'; NKArcade.roundRect(c, pr.sell.x, pr.sell.y, pr.sell.w, pr.sell.h, 7); c.fill();
      c.fillStyle = '#fff'; c.fillText(`Sell +${sellVal(selected)}g`, pr.sell.x + 60, pr.sell.y + 15);
    }
    P.draw(c); F.draw(c);

    // bottom UI
    c.fillStyle = '#0a0f14'; c.fillRect(0, UIY, W, H - UIY);
    c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(0, UIY, W, 1);
    TKEYS.forEach((k, i) => {
      const r = UI.tower(i), b = TOWERS[k], afford = gold >= b.cost, sel = buildType === k;
      c.fillStyle = sel ? 'rgba(251,146,60,.2)' : 'rgba(255,255,255,.04)'; NKArcade.roundRect(c, r.x, r.y, r.w, r.h, 9); c.fill();
      c.strokeStyle = sel ? '#fb923c' : 'rgba(255,255,255,.08)'; c.stroke();
      c.fillStyle = b.color; c.beginPath(); c.arc(r.x + 16, r.y + 18, 8, 0, 7); c.fill();
      c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.font = '800 13px system-ui'; c.fillText(`${i + 1} ${b.name}`, r.x + 30, r.y + 18);
      c.fillStyle = afford ? '#fde047' : '#f87171'; c.font = '800 12px system-ui'; c.fillText(b.cost + 'g', r.x + 10, r.y + 40);
      c.fillStyle = 'rgba(255,255,255,.5)'; c.font = '9.5px system-ui';
      const words = b.desc.split(' '); let line = '', ly = r.y + 56;
      for (const w of words) { if (c.measureText(line + w).width > r.w - 14) { c.fillText(line, r.x + 8, ly); line = ''; ly += 11; if (ly > r.y + r.h) break; } line += w + ' '; }
      if (ly <= r.y + r.h - 2) c.fillText(line, r.x + 8, ly);
    });
    const wr = UI.wave;
    c.fillStyle = waveActive && spawnQ.length ? '#334155' : '#ea580c'; NKArcade.roundRect(c, wr.x, wr.y, wr.w, wr.h, 8); c.fill();
    c.fillStyle = '#fff'; c.font = '800 13px system-ui'; c.textAlign = 'center';
    c.fillText(wave === 0 ? '▶ START WAVE 1' : waveActive ? (spawnQ.length ? `WAVE ${wave} INCOMING` : `▶ CALL WAVE ${wave + 1}`) : `▶ WAVE ${wave + 1} (${Math.ceil(betweenT)}s)`, wr.x + wr.w / 2, wr.y + 17);
    c.fillStyle = speed > 1 ? '#0891b2' : 'rgba(255,255,255,.08)'; NKArcade.roundRect(c, UI.speed.x, UI.speed.y, UI.speed.w, UI.speed.h, 8); c.fill();
    c.fillStyle = '#fff'; c.fillText(`${speed}× speed`, UI.speed.x + UI.speed.w / 2, UI.speed.y + 17);
    c.fillStyle = 'rgba(255,255,255,.08)'; NKArcade.roundRect(c, UI.menu.x, UI.menu.y, UI.menu.w, UI.menu.h, 8); c.fill();
    c.fillStyle = '#fff'; c.fillText('❚❚ Pause', UI.menu.x + UI.menu.w / 2, UI.menu.y + 17);
    if (wave === 0) { c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(W / 2 - 250, 200, 500, 70); c.fillStyle = '#fff'; c.font = '700 15px system-ui'; c.fillText('Build a few towers on the grass, then start wave 1.', W / 2, 225); c.fillStyle = '#fde047'; c.fillText(`You have ${gold} gold.`, W / 2, 250); }
  }
  function zig(c, b) {
    c.strokeStyle = '#e9d5ff'; c.lineWidth = 2; c.shadowColor = '#c084fc'; c.shadowBlur = 12;
    c.beginPath(); c.moveTo(b.x1, b.y1);
    const n = 5;
    for (let i = 1; i < n; i++) { const t = i / n; c.lineTo(b.x1 + (b.x2 - b.x1) * t + (Math.random() - 0.5) * 14, b.y1 + (b.y2 - b.y1) * t + (Math.random() - 0.5) * 14); }
    c.lineTo(b.x2, b.y2); c.stroke(); c.shadowBlur = 0; c.lineWidth = 1;
  }

  A.onMenu = function () { path = null; };
  A.cfg.onModeChange = function () { path = null; };
  A.run(update, render);
})();
