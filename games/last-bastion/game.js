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
  function mapLayer(g, w, h) {
    const r = NKArcade.rng(1234 + (A.mode || 'x').length);
    // grass
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const v = r() * 0.08;
      g.fillStyle = `hsl(${105 + r() * 12},${38 + r() * 10}%,${20 + v * 60}%)`;
      g.fillRect(x * CS, y * CS, CS, CS);
    }
    for (let i = 0; i < 5200; i++) {
      const x = r() * w, y = r() * UIY;
      g.strokeStyle = `hsla(${95 + r() * 30},55%,${28 + r() * 22}%,.8)`;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y - 3 - r() * 4); g.stroke();
    }
    for (let i = 0; i < 70; i++) { g.fillStyle = ['#fde047', '#f9a8d4', '#e0f2fe', '#fb923c'][r() * 4 | 0]; const x = r() * w, y = r() * UIY; g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill(); }
    // path: dirt border then cobblestones
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.strokeStyle = '#3b2a18'; g.lineWidth = CS + 6;
    g.beginPath(); path.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke();
    g.strokeStyle = '#7c6146'; g.lineWidth = CS - 2; g.stroke();
    g.save(); g.beginPath(); g.lineWidth = CS - 4; path.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
    // stones: sample along path
    for (const sg of segs) {
      const n = Math.ceil(sg.len / 7);
      for (let i = 0; i <= n; i++) {
        const t = i / n, px = sg.a.x + (sg.b.x - sg.a.x) * t, py = sg.a.y + (sg.b.y - sg.a.y) * t;
        for (let k = 0; k < 4; k++) {
          const ox = (r() - 0.5) * (CS - 10), oy = (r() - 0.5) * (CS - 10), rr = 3 + r() * 4;
          const l = 42 + r() * 18;
          g.fillStyle = `hsl(30,${10 + r() * 10}%,${l}%)`;
          g.beginPath(); g.ellipse(px + ox, py + oy, rr, rr * (0.7 + r() * 0.3), r() * 3, 0, 7); g.fill();
          g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.arc(px + ox - 1, py + oy - 1, rr * 0.45, 0, 7); g.fill();
        }
      }
    }
    g.restore();
    // edge shading on path
    g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 3;
    // trees/rocks decoration on cells far from path & edges (non-buildable look avoided: only on map border row)
    for (let i = 0; i < 14; i++) {
      const x = r() * w, y = r() < 0.5 ? 6 + r() * 10 : UIY - 6 - r() * 10;
      g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(x + 3, y + 3, 8, 4, 0, 0, 7); g.fill();
      g.fillStyle = '#6b7280'; g.beginPath(); g.ellipse(x, y, 7, 5, 0, 0, 7); g.fill();
      g.fillStyle = '#9ca3af'; g.beginPath(); g.ellipse(x - 2, y - 2, 3, 2, 0, 0, 7); g.fill();
    }
    // castle at end
    const e = path[path.length - 1], cx = Math.min(e.x, w - 34), cy = e.y;
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(cx - 12, cy - 30, 50, 66);
    const cg = g.createLinearGradient(cx - 16, 0, cx + 30, 0); cg.addColorStop(0, '#94a3b8'); cg.addColorStop(1, '#475569');
    g.fillStyle = cg; g.fillRect(cx - 16, cy - 34, 44, 64);
    for (let i = 0; i < 4; i++) g.fillRect(cx - 16 + i * 12, cy - 42, 8, 8);
    g.fillStyle = '#1e1b16'; g.beginPath(); g.moveTo(cx - 4, cy + 30); g.lineTo(cx - 4, cy + 6); g.arc(cx + 6, cy + 6, 10, Math.PI, 0); g.lineTo(cx + 16, cy + 30); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1;
    for (let yy = cy - 30; yy < cy + 30; yy += 8) { g.beginPath(); g.moveTo(cx - 16, yy); g.lineTo(cx + 28, yy); g.stroke(); }
    g.fillStyle = '#ef4444'; g.beginPath(); g.moveTo(cx + 6, cy - 62); g.lineTo(cx + 24, cy - 56); g.lineTo(cx + 6, cy - 50); g.fill();
    g.fillStyle = '#334155'; g.fillRect(cx + 5, cy - 62, 2, 22);
    // spawn cave
    const s0 = path[0];
    g.fillStyle = '#0c0a09'; g.beginPath(); g.ellipse(Math.max(8, s0.x), s0.y, 22, 26, 0, 0, 7); g.fill();
    NKArcade.vignette(g, w, UIY, 0.35);
    // UI bar background
    const ug = g.createLinearGradient(0, UIY, 0, h); ug.addColorStop(0, '#1c1917'); ug.addColorStop(1, '#0c0a09');
    g.fillStyle = ug; g.fillRect(0, UIY, w, h - UIY);
    g.fillStyle = '#78350f'; g.fillRect(0, UIY, w, 3); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, UIY, w, 1);
  }
  function towerSprite(type, lvl) {
    return NKArcade.sprite('tw' + type + lvl, 44, 44, (g) => {
      g.translate(22, 22);
      // stone base
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(3, 5, 19, 17, 0, 0, 7); g.fill();
      const bg = g.createLinearGradient(0, -18, 0, 18); bg.addColorStop(0, '#a8a29e'); bg.addColorStop(1, '#44403c');
      g.fillStyle = bg; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; g.lineTo(Math.cos(a) * 18, Math.sin(a) * 18); } g.closePath(); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1.5; g.stroke();
      const col = TOWERS[type].color;
      const tg = g.createRadialGradient(-4, -4, 1, 0, 0, 13); tg.addColorStop(0, '#fff'); tg.addColorStop(0.35, col); tg.addColorStop(1, NKArcade.shade(col, -0.6));
      g.fillStyle = tg; g.beginPath(); g.arc(0, 0, 12, 0, 7); g.fill();
      for (let i = 0; i < lvl; i++) { const a = -Math.PI / 2 + (i - (lvl - 1) / 2) * 0.5; g.fillStyle = '#fde047'; g.beginPath(); g.arc(Math.cos(a) * 15.5, Math.sin(a) * 15.5, 2.4, 0, 7); g.fill(); }
    });
  }
  function turret(c, t) {
    const col = TOWERS[t.type].color, dk = NKArcade.shade(col, -0.55);
    const mg = (x, y, w, h) => { const gr = c.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#e5e7eb'); gr.addColorStop(1, '#4b5563'); c.fillStyle = gr; c.fillRect(x, y, w, h); };
    if (t.type === 'cannon') { mg(0, -6, 20, 12); c.fillStyle = '#111'; c.fillRect(17, -4, 4, 8); }
    else if (t.type === 'blaster') { mg(0, -6, 16, 4); mg(0, 2, 16, 4); }
    else if (t.type === 'sniper') { mg(0, -2.5, 28, 5); c.fillStyle = col; c.fillRect(6, -5, 8, 3); }
    else if (t.type === 'laser') { c.fillStyle = dk; c.beginPath(); c.moveTo(18, 0); c.lineTo(-4, -8); c.lineTo(-4, 8); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(14, 0, 2.5, 0, 7); c.fill(); }
    else if (t.type === 'frost') { c.strokeStyle = '#ecfeff'; c.lineWidth = 2.5; for (let i = 0; i < 6; i++) { c.rotate(Math.PI / 3); c.beginPath(); c.moveTo(0, 0); c.lineTo(13, 0); c.moveTo(8, 0); c.lineTo(11, -3); c.moveTo(8, 0); c.lineTo(11, 3); c.stroke(); } c.lineWidth = 1; }
    else if (t.type === 'tesla') { c.fillStyle = '#4b5563'; c.fillRect(-3, -3, 6, 6); }
  }
  function enemySprite(e) {
    return NKArcade.sprite('en' + e.type, e.r * 2 + 8, e.r * 2 + 8, (g) => {
      g.translate(e.r + 4, e.r + 4);
      const gr = g.createRadialGradient(-e.r * 0.35, -e.r * 0.4, 1, 0, 0, e.r);
      gr.addColorStop(0, '#fff'); gr.addColorStop(0.3, e.col); gr.addColorStop(1, NKArcade.shade(e.col, -0.65));
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, e.r, 0, 7); g.fill();
      if (e.type === 'tank' || e.type === 'boss') { g.strokeStyle = '#e2e8f0'; g.lineWidth = 2.5; g.beginPath(); g.arc(0, 0, e.r - 1, 0, 7); g.stroke(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.fillStyle = '#cbd5e1'; g.beginPath(); g.arc(Math.cos(a) * (e.r - 3), Math.sin(a) * (e.r - 3), 1.6, 0, 7); g.fill(); } }
      if (e.type === 'healer') { g.fillStyle = '#fff'; g.fillRect(-2, -6, 4, 12); g.fillRect(-6, -2, 12, 4); }
      if (e.type === 'boss') { g.fillStyle = '#fde047'; for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(i * 8 - 4, -e.r + 2); g.lineTo(i * 8, -e.r - 6); g.lineTo(i * 8 + 4, -e.r + 2); g.fill(); } }
      // eyes
      const ey = e.type === 'swarm' ? 1.3 : 2.4;
      g.fillStyle = '#fff'; g.beginPath(); g.arc(e.r * 0.35, -e.r * 0.25, ey + 0.8, 0, 7); g.arc(e.r * 0.35, e.r * 0.25, ey + 0.8, 0, 7); g.fill();
      g.fillStyle = '#111'; g.beginPath(); g.arc(e.r * 0.45, -e.r * 0.25, ey * 0.55, 0, 7); g.arc(e.r * 0.45, e.r * 0.25, ey * 0.55, 0, 7); g.fill();
    });
  }
  function dirAt(d) { const a = posAt(d), b = posAt(d + 2); return Math.atan2(b.y - a.y, b.x - a.x); }

  function render(c) {
    if (!path) { buildPath(MAPS[A.mode] || MAPS.serpent); A.dropLayer('map' + (A.mode || '')); }
    const key = 'map' + (A.mode || '');
    c.drawImage(A.layer(key, mapLayer), 0, 0, W, H);
    if (!towers) return;
    if (hover && hover.y < UIY && buildType && !selected) {
      const { gx, gy } = cellAt(hover.x, hover.y);
      const ok = canBuild(gx, gy) && gold >= TOWERS[buildType].cost;
      c.fillStyle = ok ? 'rgba(74,222,128,.3)' : 'rgba(248,113,113,.3)';
      NKArcade.roundRect(c, gx * CS + 2, gy * CS + 2, CS - 4, CS - 4, 6); c.fill();
      if (canBuild(gx, gy)) {
        c.fillStyle = 'rgba(255,255,255,.06)'; c.strokeStyle = 'rgba(255,255,255,.35)'; c.setLineDash([6, 5]);
        c.beginPath(); c.arc(gx * CS + CS / 2, gy * CS + CS / 2, TOWERS[buildType].range, 0, 7); c.fill(); c.stroke(); c.setLineDash([]);
        c.globalAlpha = 0.6; c.drawImage(towerSprite(buildType, 0), gx * CS - 2, gy * CS - 2, 44, 44); c.globalAlpha = 1;
      }
    }
    // enemies (shadows first)
    for (const e of enemies) { const p = posAt(e.d); c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(p.x + 3, p.y + e.r * 0.7, e.r, e.r * 0.45, 0, 0, 7); c.fill(); }
    for (const e of enemies) {
      const p = posAt(e.d), y = p.y + Math.sin(e.wob) * 1.5 - 2, sz = e.r * 2 + 8;
      if (e.type === 'boss') NKArcade.glow(c, p.x, y, 50, '#ef4444', 0.35);
      c.save(); c.translate(p.x, y); c.rotate(dirAt(e.d));
      c.drawImage(enemySprite(e), -sz / 2, -sz / 2, sz, sz);
      c.restore();
      if (e.flash > 0) NKArcade.glow(c, p.x, y, e.r * 1.6, '#ffffff', 0.7);
      if (e.slow > 0) { c.fillStyle = 'rgba(165,243,252,.35)'; c.beginPath(); c.arc(p.x, y, e.r + 2, 0, 7); c.fill(); }
      if (e.shield > 0) { c.strokeStyle = 'rgba(129,140,248,.85)'; c.lineWidth = 2; c.beginPath(); c.arc(p.x, y, e.r + 5, 0, 7); c.stroke(); NKArcade.glow(c, p.x, y, e.r + 10, '#818cf8', 0.15); c.lineWidth = 1; }
      if (e.hp < e.max) {
        c.fillStyle = '#000b'; NKArcade.roundRect(c, p.x - e.r - 2, y - e.r - 10, e.r * 2 + 4, 5, 2); c.fill();
        c.fillStyle = e.hp / e.max > 0.5 ? '#4ade80' : e.hp / e.max > 0.25 ? '#facc15' : '#f87171';
        c.fillRect(p.x - e.r - 1, y - e.r - 9, (e.r * 2 + 2) * Math.max(0, e.hp / e.max), 3);
      }
    }
    // towers
    for (const t of towers) {
      c.drawImage(towerSprite(t.type, t.lvl), t.x - 22, t.y - 22, 44, 44);
      c.save(); c.translate(t.x, t.y); c.rotate(t.a); turret(c, t); c.restore();
      if (t.type === 'tesla') NKArcade.glow(c, t.x, t.y, 18 + Math.sin(A.time * 10) * 3, '#c084fc', 0.6);
      if (t.type === 'laser' && t.ramp > 0) NKArcade.glow(c, t.x, t.y, 16, '#f472b6', 0.5);
    }
    for (const sh of shots) {
      if (sh.kind === 'ring') { c.strokeStyle = `rgba(165,243,252,${sh.t * 2})`; c.lineWidth = 3; c.beginPath(); c.arc(sh.x, sh.y, sh.r, 0, 7); c.stroke(); c.fillStyle = `rgba(165,243,252,${sh.t * 0.4})`; c.fill(); c.lineWidth = 1; }
      else if (sh.kind === 'rail') { c.strokeStyle = `rgba(253,224,71,${sh.t * 6})`; c.lineWidth = 4; c.beginPath(); c.moveTo(sh.x1, sh.y1); c.lineTo(sh.x2, sh.y2); c.stroke(); c.strokeStyle = `rgba(255,255,255,${sh.t * 6})`; c.lineWidth = 1.5; c.stroke(); c.lineWidth = 1; NKArcade.glow(c, sh.x2, sh.y2, 20, '#fde047', sh.t * 5); }
      else if (sh.kind === 'zap') { for (const b of sh.beams) zig(c, b); }
      else { NKArcade.glow(c, sh.x, sh.y, sh.kind === 'shell' ? 14 : 9, sh.col, 0.8); c.fillStyle = sh.kind === 'shell' ? '#292524' : '#fff'; c.beginPath(); c.arc(sh.x, sh.y, sh.kind === 'shell' ? 5 : 2.5, 0, 7); c.fill(); }
    }
    for (const b of beams) if (!b.zig) {
      NKArcade.glow(c, b.x2, b.y2, 12 + b.w * 2, b.col, 0.6);
      c.strokeStyle = b.col; c.lineWidth = b.w + 3; c.globalAlpha = 0.35; c.beginPath(); c.moveTo(b.x1, b.y1); c.lineTo(b.x2, b.y2); c.stroke();
      c.globalAlpha = 1; c.strokeStyle = '#fff'; c.lineWidth = Math.max(1, b.w * 0.5); c.stroke(); c.lineWidth = 1;
    }
    if (selected) {
      const s2 = towerStats(selected);
      c.fillStyle = 'rgba(255,255,255,.05)'; c.strokeStyle = 'rgba(255,255,255,.45)'; c.setLineDash([6, 5]); c.beginPath(); c.arc(selected.x, selected.y, s2.range, 0, 7); c.fill(); c.stroke(); c.setLineDash([]);
      const pr = selPanel();
      c.fillStyle = 'rgba(12,10,9,.95)'; NKArcade.roundRect(c, pr.x, pr.y, pr.w, pr.h, 10); c.fill(); c.strokeStyle = TOWERS[selected.type].color; c.stroke();
      c.fillStyle = '#fff'; c.font = '800 13px system-ui'; c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillText(`${TOWERS[selected.type].name} · Tier ${selected.lvl + 1}`, pr.x + 10, pr.y + 16);
      c.fillStyle = 'rgba(255,255,255,.6)'; c.font = '11px system-ui';
      c.fillText(selected.type === 'laser' ? `${Math.round(s2.dps)} dps · range ${Math.round(s2.range)}` : `${Math.round(s2.dmg)} dmg · ${s2.rate.toFixed(1)}/s · rng ${Math.round(s2.range)}`, pr.x + 10, pr.y + 34);
      const max = selected.lvl >= 3, uc = upCost(selected);
      c.fillStyle = max ? '#334155' : gold >= uc ? '#16a34a' : '#7f1d1d'; NKArcade.roundRect(c, pr.up.x, pr.up.y, pr.up.w, pr.up.h, 7); c.fill();
      c.fillStyle = '#fff'; c.font = '800 12px system-ui'; c.textAlign = 'center';
      c.fillText(max ? 'MAX TIER' : `Upgrade ${uc}g (U)`, pr.up.x + 60, pr.up.y + 15);
      c.fillStyle = '#92400e'; NKArcade.roundRect(c, pr.sell.x, pr.sell.y, pr.sell.w, pr.sell.h, 7); c.fill();
      c.fillStyle = '#fff'; c.fillText(`Sell +${sellVal(selected)}g`, pr.sell.x + 60, pr.sell.y + 15);
    }
    P.draw(c); F.draw(c);
    // bottom UI
    TKEYS.forEach((k, i) => {
      const r = UI.tower(i), b = TOWERS[k], afford = gold >= b.cost, sel = buildType === k;
      const bg = c.createLinearGradient(0, r.y, 0, r.y + r.h); bg.addColorStop(0, sel ? '#78350f' : '#292524'); bg.addColorStop(1, sel ? '#451a03' : '#1c1917');
      c.fillStyle = bg; NKArcade.roundRect(c, r.x, r.y, r.w, r.h, 9); c.fill();
      c.strokeStyle = sel ? '#fb923c' : 'rgba(255,255,255,.08)'; c.lineWidth = sel ? 2 : 1; c.stroke(); c.lineWidth = 1;
      c.drawImage(towerSprite(k, 0), r.x + 2, r.y + 2, 30, 30);
      c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.font = '800 12px system-ui'; c.fillText(`${i + 1} ${b.name}`, r.x + 34, r.y + 14);
      c.fillStyle = afford ? '#fde047' : '#f87171'; c.font = '800 12px system-ui'; c.fillText(b.cost + 'g', r.x + 34, r.y + 29);
      c.fillStyle = 'rgba(255,255,255,.5)'; c.font = '9.5px system-ui';
      const words = b.desc.split(' '); let line = '', ly = r.y + 46;
      for (const w of words) { if (c.measureText(line + w).width > r.w - 14) { c.fillText(line, r.x + 8, ly); line = ''; ly += 11; if (ly > r.y + r.h) break; } line += w + ' '; }
      if (ly <= r.y + r.h - 2) c.fillText(line, r.x + 8, ly);
    });
    const wr = UI.wave;
    const wg = c.createLinearGradient(0, wr.y, 0, wr.y + wr.h); wg.addColorStop(0, waveActive && spawnQ.length ? '#334155' : '#f97316'); wg.addColorStop(1, waveActive && spawnQ.length ? '#1e293b' : '#9a3412');
    c.fillStyle = wg; NKArcade.roundRect(c, wr.x, wr.y, wr.w, wr.h, 8); c.fill();
    c.fillStyle = '#fff'; c.font = '800 13px system-ui'; c.textAlign = 'center';
    c.fillText(wave === 0 ? '▶ START WAVE 1' : waveActive ? (spawnQ.length ? `WAVE ${wave} INCOMING` : `▶ CALL WAVE ${wave + 1}`) : `▶ WAVE ${wave + 1} (${Math.ceil(betweenT)}s)`, wr.x + wr.w / 2, wr.y + 17);
    c.fillStyle = speed > 1 ? '#0e7490' : '#292524'; NKArcade.roundRect(c, UI.speed.x, UI.speed.y, UI.speed.w, UI.speed.h, 8); c.fill();
    c.fillStyle = '#fff'; c.fillText(`${speed}× speed`, UI.speed.x + UI.speed.w / 2, UI.speed.y + 17);
    c.fillStyle = '#292524'; NKArcade.roundRect(c, UI.menu.x, UI.menu.y, UI.menu.w, UI.menu.h, 8); c.fill();
    c.fillStyle = '#fff'; c.fillText('❚❚ Pause', UI.menu.x + UI.menu.w / 2, UI.menu.y + 17);
    if (wave === 0) { c.fillStyle = 'rgba(12,10,9,.75)'; NKArcade.roundRect(c, W / 2 - 250, 200, 500, 70, 12); c.fill(); c.fillStyle = '#fff'; c.font = '700 15px system-ui'; c.fillText('Build a few towers on the grass, then start wave 1.', W / 2, 225); c.fillStyle = '#fde047'; c.fillText(`You have ${gold} gold.`, W / 2, 250); }
  }
  function zig(c, b) {
    NKArcade.glow(c, b.x2, b.y2, 16, '#c084fc', 0.7);
    c.strokeStyle = '#e9d5ff'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(b.x1, b.y1);
    const n = 5;
    for (let i = 1; i < n; i++) { const t = i / n; c.lineTo(b.x1 + (b.x2 - b.x1) * t + (Math.random() - 0.5) * 14, b.y1 + (b.y2 - b.y1) * t + (Math.random() - 0.5) * 14); }
    c.lineTo(b.x2, b.y2); c.stroke(); c.lineWidth = 1;
  }

  A.onMenu = function () { path = null; };
  A.cfg.onModeChange = function () { path = null; };
  const _st = A.onStart; A.onStart = function (m) { _st(m); A.dropLayer('map' + (A.mode || '')); };
  A.run(update, render);
})();
