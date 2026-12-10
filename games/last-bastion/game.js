/* Last Bastion — tower defense: 6 towers × 4 tiers, 7 enemy types, bosses, 3 maps, endless waves, 2× speed. Real-time 3D (NK3D). */
import NK3D from '../nk3d.js';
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
    three: true,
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
  // ── phones held upright: turn the battlefield 90° so it fills the screen, and use a touch bar at the bottom ──
  const portrait = () => { const b = A.stage.getBoundingClientRect(); return b.height > b.width * 1.05; };
  let pb = null, pbKey = '';
  function cycleSpeed() { speed = speed === 1 ? 2 : speed === 2 ? 3 : 1; A.sfx('click'); }
  function portraitBar(on) {
    if (!pb) {
      pb = document.createElement('div'); pb.className = 'lb-pbar';
      ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => pb.addEventListener(ev, (e) => e.stopPropagation()));
      pb.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b || A.state !== 'playing') return;
        const a = b.dataset.a;
        if (a === 'tower') { buildType = b.dataset.k; selected = null; A.sfx('click'); }
        else if (a === 'wave') startWave();
        else if (a === 'speed') cycleSpeed();
        else if (a === 'up' && selected) upgrade(selected);
        else if (a === 'sell' && selected) sell(selected);
        else if (a === 'close') selected = null;
        pbKey = '';
      });
      A.stage.appendChild(pb);
      const st = document.createElement('style');
      st.textContent = `.lb-pbar{position:absolute;left:6px;right:6px;bottom:calc(6px + env(safe-area-inset-bottom));z-index:7;background:linear-gradient(180deg,rgba(28,25,23,.93),rgba(12,10,9,.97));border:1px solid #78350f;border-radius:14px;padding:8px;color:#fff;font:12px system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.5)}
.lb-pbar button{font:800 12px system-ui;color:#fff;border-radius:9px;border:1px solid rgba(255,255,255,.1);background:#292524;min-height:38px;touch-action:manipulation}
.lb-tw{display:grid;grid-template-columns:repeat(3,1fr);gap:5px}.lb-tw button{display:flex;align-items:center;gap:6px;padding:4px 7px;text-align:left}.lb-tw button.on{border-color:#fb923c;background:#78350f}.lb-tw i{width:12px;height:12px;border-radius:50%;flex:none}.lb-tw small{display:block;font-weight:800}.lb-tw small.no{color:#f87171}.lb-tw small.ok{color:#fde047}
.lb-row{display:flex;gap:5px;margin-top:6px}.lb-row .wave{flex:1;background:linear-gradient(#f97316,#9a3412);border:none}.lb-row .wave.busy{background:#334155}.lb-row .spd{min-width:54px}.lb-row .spd.on{background:#0e7490}
.lb-sel{display:flex;align-items:center;gap:8px;margin-bottom:6px;padding:6px 8px;border-radius:10px;background:rgba(255,255,255,.05)}.lb-sel b{font-size:13px}.lb-sel span{opacity:.65;font-size:11px;display:block}.lb-sel .grow{flex:1}.lb-sel .up{background:#16a34a}.lb-sel .up.no{background:#7f1d1d}.lb-sel .sell{background:#92400e}
.lb-hint{margin:0 0 6px;text-align:center;font-weight:700;color:#fde047}`;
      document.head.appendChild(st);
    }
    pb.style.display = on ? '' : 'none';
    if (!on) return;
    const sel = selected, uc = sel ? upCost(sel) : 0;
    const key = [gold, buildType, wave, waveActive, spawnQ.length, Math.ceil(betweenT), speed, sel && towers.indexOf(sel), sel && sel.lvl].join('|');
    if (key === pbKey) return; pbKey = key;
    let h = '';
    if (wave === 0) h += `<p class="lb-hint">Pick a tower, tap the grass to build, then start wave 1.</p>`;
    if (sel) {
      const s2 = towerStats(sel), max = sel.lvl >= 3;
      h += `<div class="lb-sel"><div class="grow"><b style="color:${TOWERS[sel.type].color}">${TOWERS[sel.type].name} · Tier ${sel.lvl + 1}</b><span>${sel.type === 'laser' ? `${Math.round(s2.dps)} dps · range ${Math.round(s2.range)}` : `${Math.round(s2.dmg)} dmg · ${s2.rate.toFixed(1)}/s · rng ${Math.round(s2.range)}`}</span></div>
        <button data-a="up" class="up ${!max && gold < uc ? 'no' : ''}">${max ? 'MAX' : `⬆ ${uc}g`}</button><button data-a="sell" class="sell">+${sellVal(sel)}g</button><button data-a="close">✕</button></div>`;
    }
    h += `<div class="lb-tw">${TKEYS.map((k) => { const b = TOWERS[k]; return `<button data-a="tower" data-k="${k}" class="${buildType === k ? 'on' : ''}"><i style="background:${b.color}"></i><span>${b.name}<small class="${gold >= b.cost ? 'ok' : 'no'}">${b.cost}g</small></span></button>`; }).join('')}</div>`;
    const busy = waveActive && spawnQ.length;
    h += `<div class="lb-row"><button data-a="wave" class="wave ${busy ? 'busy' : ''}">${wave === 0 ? '▶ Start wave 1' : waveActive ? (spawnQ.length ? `Wave ${wave} incoming` : `▶ Call wave ${wave + 1}`) : `▶ Wave ${wave + 1} (${Math.ceil(betweenT)}s)`}</button><button data-a="speed" class="spd ${speed > 1 ? 'on' : ''}">${speed}×</button></div>`;
    pb.innerHTML = h;
  }
  A.canvas.addEventListener('pointermove', (e) => { const o = portrait() ? { y: 0 } : A.toOverlay(e.clientX, e.clientY); hover = o.y > UIY ? null : A.toLogical(e.clientX, e.clientY); });
  A.canvas.addEventListener('pointerdown', (e) => {
    if (A.state !== 'playing') return;
    const port = portrait();
    const o = port ? { x: -1, y: -1 } : A.toOverlay(e.clientX, e.clientY);
    const p = A.toLogical(e.clientX, e.clientY);
    hover = o.y > UIY ? null : p;
    if (selected && !port) {
      const pr = selPanel();
      if (inR(o, pr.up)) { upgrade(selected); return; }
      if (inR(o, pr.sell)) { sell(selected); return; }
    }
    if (o.y > UIY) {
      for (let i = 0; i < TKEYS.length; i++) if (inR(o, UI.tower(i))) { buildType = TKEYS[i]; selected = null; A.sfx('click'); return; }
      if (inR(o, UI.wave)) { startWave(); return; }
      if (inR(o, UI.speed)) { speed = speed === 1 ? 2 : speed === 2 ? 3 : 1; A.sfx('click'); return; }
      if (inR(o, UI.menu)) { A.pause(); return; }
      return;
    }
    if (p.x < 0 || p.y < 0 || p.x > W || p.y > UIY) return;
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

  A.dbg = () => ({ selected: !!selected, towers: towers && towers.map((t) => [t.gx, t.gy]) });
  function selPanel() {
    const t = selected;
    const sp = V ? V.project(t.x, t.y, 1.2) : { x: t.x, y: t.y };
    let x = sp.x + 30, y = sp.y - 60;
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

  function dirAt(d) { const a = posAt(d), b = posAt(d + 2); return Math.atan2(b.y - a.y, b.x - a.x); }
  // ─── Render (3D battlefield) ───
  let V = null, T = null, S3 = null, builtFor = null;
  NK3D.setup(A, {
    unit: CS, hdr: 'forest_slope', bg: 'hdr', bgBlur: 0.08, bgIntensity: 0.95, exposure: 1.0,
    sun: 3, sunDir: [-0.5, 1, 0.35], sunColor: 0xfff2dd, hemi: 0.4, hemiSky: 0xcfe6ff, hemiGround: 0x3a4a2a,
    camera: { tilt: 40, margin: 1.0, fov: 38 },
    fog: [0x9fb4c4, 40, 110],
    textures: ['cobble', 'sand', 'brick', 'blockwall', 'rust'],
    models: ['soldier', 'fox', 'horse', 'parrot', 'xbot', 'robot', 'flag'],
  }).then(build).catch((e) => console.error('3D init failed', e));

  function build(v) {
    V = v; T = V.THREE;
    V.setFrame(W / 2, 300, W + 40, 640);
    const sc = V.scene;
    const grassMat = V.mat('grass', { size: 5, color: 0xd4e3b5, roughness: 1 });
    const ground = new T.Mesh(new T.PlaneGeometry(260, 260), grassMat); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; sc.add(ground);
    V.fitRepeat(grassMat, 260, 260, 5);
    const steel = V.mat('rust', { size: 0.6, color: 0xc7ccd4, metalness: 0.85, roughness: 0.35 });
    const dark = new T.MeshStandardMaterial({ color: 0x1f2328, metalness: 0.6, roughness: 0.4 });
    const stone = V.mat('cobble', { size: 0.8, color: 0xd6d0c4 });
    const brick = V.mat('brick', { size: 1.2, color: 0xe7e1d6 });
    const copper = new T.MeshPhysicalMaterial({ color: 0xc87533, metalness: 1, roughness: 0.3, clearcoat: 0.4 });
    const ice = new T.MeshPhysicalMaterial({ color: 0xbaf2ff, roughness: 0.05, transmission: 0.75, thickness: 0.4, ior: 1.31, emissive: 0x22d3ee, emissiveIntensity: 0.2 });
    const glowMat = (c) => new T.MeshStandardMaterial({ color: 0x111111, emissive: c, emissiveIntensity: 2.2 });
    const S = { sc, steel, dark, stone, brick, copper, ice, glowMat, pathGroup: new T.Group(), towers: new Map(), enemies: new Map(), fx: new T.Group() };
    sc.add(S.pathGroup, S.fx);
    // hover marker, range rings
    S.cell = new T.Mesh(new T.PlaneGeometry(0.92, 0.92), new T.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.35, depthWrite: false })); S.cell.rotation.x = -Math.PI / 2; sc.add(S.cell);
    S.range = new T.Mesh(new T.RingGeometry(0.97, 1, 96), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false })); S.range.rotation.x = -Math.PI / 2; sc.add(S.range);
    S.rangeFill = new T.Mesh(new T.CircleGeometry(1, 96), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, depthWrite: false })); S.rangeFill.rotation.x = -Math.PI / 2; sc.add(S.rangeFill);
    S3 = S;
  }

  function buildMap() {
    const S = S3, g = S.pathGroup;
    while (g.children.length) g.remove(g.children[0]);
    builtFor = A.mode;
    const dirt = V.mat('sand', { color: 0x8a6a4a, roughness: 1 }); V.worldUV(dirt, 2.5);
    const cob = V.mat('cobble', { color: 0xe2ddd2 }); V.worldUV(cob, 1.6);
    for (const sg of segs) {
      const len = sg.len / CS, cx = (sg.a.x + sg.b.x) / 2, cy = (sg.a.y + sg.b.y) / 2, horiz = Math.abs(sg.b.x - sg.a.x) > Math.abs(sg.b.y - sg.a.y);
      const d = new T.Mesh(new T.BoxGeometry(horiz ? len + 1.3 : 1.3, 0.04, horiz ? 1.3 : len + 1.3), dirt); V.toWorld(cx, cy, 0.02, d.position); d.receiveShadow = true; g.add(d);
      const c = new T.Mesh(new T.BoxGeometry(horiz ? len + 1 : 1, 0.06, horiz ? 1 : len + 1), cob); V.toWorld(cx, cy, 0.03, c.position); c.receiveShadow = true; g.add(c);
    }
    // castle at the end of the road
    const e = path[path.length - 1], castle = new T.Group();
    const keep = new T.Mesh(new T.BoxGeometry(1.6, 2.2, 1.6), S3.brick); keep.position.y = 1.1; keep.castShadow = keep.receiveShadow = true; castle.add(keep);
    for (const [x, z] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) {
      const tw = new T.Mesh(new T.CylinderGeometry(0.38, 0.42, 2.9, 14), S3.brick); tw.position.set(x, 1.45, z); tw.castShadow = true; castle.add(tw);
      const roof = new T.Mesh(new T.ConeGeometry(0.48, 0.8, 14), V.mat('roof', { size: 0.6 })); roof.position.set(x, 3.3, z); roof.castShadow = true; castle.add(roof);
    }
    for (let i = 0; i < 4; i++) { const m = new T.Mesh(new T.BoxGeometry(0.25, 0.25, 0.25), S3.brick); m.position.set(-0.6 + i * 0.4, 2.33, 0.8); castle.add(m); }
    const gate = new T.Mesh(new T.BoxGeometry(0.7, 1.0, 0.1), new T.MeshStandardMaterial({ color: 0x2b1d12, roughness: 0.8 })); gate.position.set(-0.81, 0.5, 0); gate.rotation.y = Math.PI / 2; castle.add(gate);
    try { const f = V.model('flag', { height: 1.2 }); f.root.position.set(0, 2.2, 0); castle.add(f.root); } catch (_) {}
    V.toWorld(Math.min(e.x, W - 20), e.y, 0, castle.position); g.add(castle);
    // cave mouth where enemies spawn
    const s0 = path[0], cave = new T.Group();
    const rockMat = V.mat('moon', { repeat: [1, 1], color: 0x8b847a, roughness: 1 });
    for (let i = 0; i < 7; i++) { const r = new T.Mesh(new T.IcosahedronGeometry(0.6 + Math.random() * 0.5, 1), rockMat); const a = Math.PI * (i / 6); r.position.set(-0.2, Math.sin(a) * 1.2, Math.cos(a) * 1.3); r.castShadow = true; cave.add(r); }
    const hole = new T.Mesh(new T.CircleGeometry(1.05, 24), new T.MeshBasicMaterial({ color: 0x050505 })); hole.rotation.y = Math.PI / 2; hole.position.set(-0.3, 0.6, 0); cave.add(hole);
    V.toWorld(Math.max(10, s0.x), s0.y, 0, cave.position); g.add(cave);
  }

  // ── towers ──
  function makeTower(t) {
    const S = S3, g = new T.Group();
    const base = new T.Mesh(new T.CylinderGeometry(0.44, 0.5, 0.5, 8), S.stone); base.position.y = 0.25; base.castShadow = base.receiveShadow = true; g.add(base);
    const ring = new T.Mesh(new T.TorusGeometry(0.4, 0.04, 8, 24), new T.MeshStandardMaterial({ color: TOWERS[t.type].color, emissive: TOWERS[t.type].color, emissiveIntensity: 0.8 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.5; g.add(ring);
    const head = new T.Group(); head.position.y = 0.62; g.add(head);
    const ty = t.type;
    if (ty === 'blaster') { const body = new T.Mesh(NK3D.roundedBox(0.42, 0.26, 0.36, 0.06), S.steel); body.castShadow = true; head.add(body); for (const z of [-0.09, 0.09]) { const b = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, 0.5, 10), S.dark); b.rotation.z = Math.PI / 2; b.position.set(0.32, 0.03, z); head.add(b); } }
    else if (ty === 'cannon') { const body = new T.Mesh(new T.SphereGeometry(0.26, 18, 14), S.steel); body.castShadow = true; head.add(body); const b = new T.Mesh(new T.CylinderGeometry(0.11, 0.14, 0.6, 16), S.dark); b.rotation.z = Math.PI / 2; b.position.x = 0.32; b.castShadow = true; head.add(b); }
    else if (ty === 'frost') { const cr = new T.Mesh(new T.OctahedronGeometry(0.28, 0), S.ice); cr.scale.y = 1.6; cr.position.y = 0.2; head.add(cr); g.spin = cr; }
    else if (ty === 'laser') { const em = new T.Mesh(new T.ConeGeometry(0.18, 0.5, 16), S.steel); em.rotation.z = -Math.PI / 2; em.position.x = 0.12; head.add(em); const tip = new T.Mesh(new T.SphereGeometry(0.07, 12, 10), S.glowMat(0xf472b6)); tip.position.x = 0.38; head.add(tip); }
    else if (ty === 'tesla') { for (let i = 0; i < 4; i++) { const c = new T.Mesh(new T.TorusGeometry(0.16 - i * 0.02, 0.035, 8, 20), S.copper); c.rotation.x = Math.PI / 2; c.position.y = i * 0.1; head.add(c); } const orb = new T.Mesh(new T.SphereGeometry(0.12, 16, 12), S.glowMat(0xc084fc)); orb.position.y = 0.46; head.add(orb); g.orb = orb; }
    else if (ty === 'sniper') { const body = new T.Mesh(NK3D.roundedBox(0.34, 0.2, 0.26, 0.05), S.steel); head.add(body); const b = new T.Mesh(new T.CylinderGeometry(0.04, 0.05, 0.95, 10), S.dark); b.rotation.z = Math.PI / 2; b.position.x = 0.5; head.add(b); const sc2 = new T.Mesh(new T.BoxGeometry(0.22, 0.05, 0.05), S.glowMat(0xfde047)); sc2.position.set(0.1, 0.13, 0); head.add(sc2); }
    g.head = head;
    g.pips = [];
    for (let i = 0; i < 3; i++) { const p = new T.Mesh(new T.SphereGeometry(0.06, 10, 8), new T.MeshStandardMaterial({ color: 0xfde047, emissive: 0xb45309, emissiveIntensity: 0.6, metalness: 0.8, roughness: 0.3 })); p.position.set(Math.cos(i * 2.1) * 0.47, 0.42, Math.sin(i * 2.1) * 0.47); p.visible = false; g.add(p); g.pips.push(p); }
    return g;
  }
  // ── enemies: real animated models ──
  const EMODEL = { grunt: ['soldier', 1.2, null], runner: ['fox', 0.8, null], tank: ['horse', 1.5, 0x8b95a5], swarm: ['parrot', 0.55, null], healer: ['xbot', 1.15, 0x2dd4bf], shield: ['xbot', 1.2, 0x818cf8], boss: ['robot', 2.4, 0xef4444] };
  function makeEnemy(e) {
    const [name, h, tint] = EMODEL[e.type];
    const m = V.model(name, { height: h, cloneMat: !!tint });
    if (tint) m.root.traverse((c) => { if (c.isMesh && c.material) { c.material.color && c.material.color.lerp(new T.Color(tint), 0.55); } });
    const clip = m.clips.find((c) => /run|walk|gallop|fly/i.test(c.name)) || m.clips[0];
    if (clip) { const a = m.mixer.clipAction(clip); a.play(); a.time = Math.random() * clip.duration; m.action = a; }
    const g = new T.Group(); g.add(m.root); g.m = m;
    if (e.type === 'swarm') m.root.position.y = 0.8;
    if (e.type === 'shield') { const b = new T.Mesh(new T.SphereGeometry(0.7, 24, 16), new T.MeshBasicMaterial({ color: 0x818cf8, transparent: true, opacity: 0.18, blending: T.AdditiveBlending, depthWrite: false })); b.position.y = 0.5; g.add(b); g.bubble = b; }
    if (e.type === 'healer') { const cross = new T.Sprite(new T.SpriteMaterial({ map: NK3D.textTexture('✚', { size: 64, font: 50, color: '#5eead4' }), depthTest: false })); cross.scale.set(0.4, 0.4, 1); cross.position.y = 1.25; g.add(cross); }
    if (e.type === 'boss') { const l = new T.PointLight(0xff3b3b, 5, 6, 2); l.position.y = 2.4; g.add(l); }
    return g;
  }
  function beamMesh(col, w) { return new T.Mesh(new T.CylinderGeometry(w, w, 1, 8, 1, true), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false })); }
  const fxPool = [];
  function fxLine(x1, y1, x2, y2, h, col, w) {
    const m = fxPool.pop() || beamMesh(0xffffff, 1);
    m.material.color.set(col);
    const a = V.toWorld(x1, y1, h), b = V.toWorld(x2, y2, h), len = a.distanceTo(b);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.scale.set(w, len, w);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.sub(a).normalize());
    S3.fx.add(m);
  }

  function render(c, dt) {
    dt = dt || 1 / 60;
    if (!path) { buildPath(MAPS[A.mode] || MAPS.serpent); }
    if (!V || !S3) { c.fillStyle = '#9fb3c8'; c.font = '700 16px system-ui'; c.textAlign = 'center'; c.fillText('Loading 3D battlefield…', W / 2, H / 2); return; }
    if (builtFor !== A.mode || !S3.pathGroup.children.length) buildMap();
    const now = performance.now() / 1000;
    if (!towers) {
      if (pb) portraitBar(false);
      V.orbit(dt, 0.04);
      for (const [k, g] of S3.towers) { S3.sc.remove(g); S3.towers.delete(k); }
      for (const [k, g] of S3.enemies) { S3.sc.remove(g); g.m.dispose(); S3.enemies.delete(k); }
      S3.cell.visible = S3.range.visible = S3.rangeFill.visible = false;
      V.render(dt);
      return;
    }
    const port = portrait();
    if (V.cam.yaw !== (port ? -90 : 0)) { V.setFrame(port ? W / 2 - 90 : W / 2, port ? UIY / 2 + 10 : 300, port ? W + 20 : W + 40, port ? UIY + 60 : 640); V.setYaw(port ? -90 : 0); }
    portraitBar(port && A.state === 'playing');
    // towers
    const tseen = new Set();
    for (const t of towers) {
      let g = S3.towers.get(t);
      if (!g) { g = makeTower(t); S3.sc.add(g); S3.towers.set(t, g); V.toWorld(t.x, t.y, 0, g.position); }
      tseen.add(t);
      g.head.rotation.y = -t.a;
      g.pips.forEach((p, i) => (p.visible = i < t.lvl));
      if (g.spin) g.spin.rotation.y += dt * 2;
      if (g.orb) g.orb.scale.setScalar(1 + Math.sin(now * 10) * 0.15);
      g.scale.setScalar(1 + t.lvl * 0.08);
    }
    for (const [t, g] of S3.towers) if (!tseen.has(t)) { S3.sc.remove(g); S3.towers.delete(t); }
    // enemies
    const eseen = new Set();
    for (const e of enemies) {
      let g = S3.enemies.get(e);
      if (!g) { g = makeEnemy(e); S3.sc.add(g); S3.enemies.set(e, g); }
      eseen.add(e);
      const p = posAt(e.d);
      V.toWorld(p.x, p.y, 0.06, g.position);
      const want = -dirAt(e.d) + Math.PI / 2;
      const cur = g.rotation.y, df = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
      g.rotation.y = cur + df * Math.min(1, dt * 10);
      if (g.m.action) g.m.action.timeScale = (e.slow > 0 ? 0.5 : 1) * (e.sp / 50) * speed;
      if (g.bubble) g.bubble.visible = e.shield > 0;
      g.scale.setScalar(e.flash > 0 ? 1.1 : 1);
    }
    for (const [e, g] of S3.enemies) if (!eseen.has(e)) { S3.sc.remove(g); g.m.dispose(); S3.enemies.delete(e); }
    // shots & beams (rebuilt each frame)
    while (S3.fx.children.length) fxPool.push(S3.fx.children.pop());
    const ex = [];
    for (const sh of shots) {
      if (sh.kind === 'ring') { const p = V.toWorld(sh.x, sh.y, 0.1); ex.push({ x: p.x, y: p.y, z: p.z, color: '#a5f3fc', size: sh.r / CS * 2.2, a: sh.t * 1.5 }); }
      else if (sh.kind === 'rail') fxLine(sh.x1, sh.y1, sh.x2, sh.y2, 0.85, 0xfde047, 0.05 * Math.min(1, sh.t * 6));
      else if (sh.kind === 'zap') { for (const b of sh.beams) { const n = 4; let px = b.x1, py = b.y1; for (let i = 1; i <= n; i++) { const tt = i / n, nx = i === n ? b.x2 : b.x1 + (b.x2 - b.x1) * tt + (Math.random() - 0.5) * 14, ny = i === n ? b.y2 : b.y1 + (b.y2 - b.y1) * tt + (Math.random() - 0.5) * 14; fxLine(px, py, nx, ny, 0.9, 0xe9d5ff, 0.03); px = nx; py = ny; } } }
      else { const p = V.toWorld(sh.x, sh.y, 0.8); ex.push({ x: p.x, y: p.y, z: p.z, color: sh.kind === 'shell' ? '#fdba74' : sh.col, size: sh.kind === 'shell' ? 0.45 : 0.3, a: 1 }); }
    }
    for (const b of beams) if (!b.zig) fxLine(b.x1, b.y1, b.x2, b.y2, 0.85, b.col, 0.02 + b.w * 0.012);
    V.extraParticles = ex;
    // hover cell + range preview / selected range
    let rangeAt = null;
    if (hover && buildType && !selected && hover.y < UIY && hover.x >= 0 && hover.x <= W) {
      const { gx, gy } = cellAt(hover.x, hover.y);
      const ok = canBuild(gx, gy) && gold >= TOWERS[buildType].cost;
      S3.cell.visible = true; S3.cell.material.color.setHex(ok ? 0x4ade80 : 0xf87171);
      V.toWorld(gx * CS + CS / 2, gy * CS + CS / 2, 0.08, S3.cell.position);
      if (canBuild(gx, gy)) rangeAt = { x: gx * CS + CS / 2, y: gy * CS + CS / 2, r: TOWERS[buildType].range };
    } else S3.cell.visible = false;
    if (selected) rangeAt = { x: selected.x, y: selected.y, r: towerStats(selected).range };
    S3.range.visible = S3.rangeFill.visible = !!rangeAt;
    if (rangeAt) { for (const m of [S3.range, S3.rangeFill]) { V.toWorld(rangeAt.x, rangeAt.y, 0.09, m.position); const r = rangeAt.r / CS; m.scale.set(r, r, r); } }
    V.syncParticles(0.6);
    V.render(dt);

    // ── overlay: HP bars, panel, floaters, bottom bar ──
    for (const e of enemies) {
      if (e.hp >= e.max) continue;
      const p = posAt(e.d), sp = V.project(p.x, p.y, (EMODEL[e.type][1] || 1) + 0.35), w = e.type === 'boss' ? 60 : 26;
      c.fillStyle = '#000b'; NKArcade.roundRect(c, sp.x - w / 2 - 1, sp.y - 1, w + 2, 6, 2); c.fill();
      c.fillStyle = e.hp / e.max > 0.5 ? '#4ade80' : e.hp / e.max > 0.25 ? '#facc15' : '#f87171';
      c.fillRect(sp.x - w / 2, sp.y, w * Math.max(0, e.hp / e.max), 4);
    }
    if (port) { V.drawFloaters(c, 1.2); return; }
    if (selected) {
      const s2 = towerStats(selected);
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
    V.drawFloaters(c, 1.2);
    // bottom bar (screen space)
    const ug = c.createLinearGradient(0, UIY, 0, H); ug.addColorStop(0, 'rgba(28,25,23,.92)'); ug.addColorStop(1, 'rgba(12,10,9,.95)');
    c.fillStyle = ug; NKArcade.roundRect(c, 0, UIY, W, H - UIY, 12); c.fill();
    c.fillStyle = '#78350f'; c.fillRect(8, UIY, W - 16, 2);
    TKEYS.forEach((k, i) => {
      const r = UI.tower(i), b = TOWERS[k], afford = gold >= b.cost, sel = buildType === k;
      const bg = c.createLinearGradient(0, r.y, 0, r.y + r.h); bg.addColorStop(0, sel ? '#78350f' : '#292524'); bg.addColorStop(1, sel ? '#451a03' : '#1c1917');
      c.fillStyle = bg; NKArcade.roundRect(c, r.x, r.y, r.w, r.h, 9); c.fill();
      c.strokeStyle = sel ? '#fb923c' : 'rgba(255,255,255,.08)'; c.lineWidth = sel ? 2 : 1; c.stroke(); c.lineWidth = 1;
      c.fillStyle = b.color; c.beginPath(); c.arc(r.x + 17, r.y + 17, 9, 0, 7); c.fill();
      c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.font = '800 12px system-ui'; c.fillText(`${i + 1} ${b.name}`, r.x + 32, r.y + 14);
      c.fillStyle = afford ? '#fde047' : '#f87171'; c.font = '800 12px system-ui'; c.fillText(b.cost + 'g', r.x + 32, r.y + 29);
      c.fillStyle = 'rgba(255,255,255,.55)'; c.font = '9.5px system-ui';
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
    if (wave === 0) { c.fillStyle = 'rgba(12,10,9,.78)'; NKArcade.roundRect(c, W / 2 - 250, 200, 500, 70, 12); c.fill(); c.fillStyle = '#fff'; c.font = '700 15px system-ui'; c.fillText('Build a few towers on the grass, then start wave 1.', W / 2, 225); c.fillStyle = '#fde047'; c.fillText(`You have ${gold} gold.`, W / 2, 250); }
  }

  A.onMenu = function () { path = null; };
  A.cfg.onModeChange = function () { path = null; };
  const _st = A.onStart; A.onStart = function (m) { _st(m); A.dropLayer('map' + (A.mode || '')); };
  // score so far counts even if you quit mid-run (Hub, menu, restart, closing the tab)
  A.liveScore = () => ({ score: score + wave * 100, text: `Wave ${wave} · ${MAPS[A.mode].name} (quit)` });
  A.run(update, render);
})();
