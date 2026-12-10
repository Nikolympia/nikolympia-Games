/* Crypt Delver — turn-based roguelike: procedural floors, fog of war, 9 monsters, loot, spells, shrines, bosses every 5 floors. Real-time 3D (NK3D). */
import NK3D from '../nk3d.js';
(function () {
  'use strict';
  const T = 32, MW = 22, MH = 16, W = 960, H = 600, PX = MW * T;
  const MONS = {
    rat: { n: 'Rat', ch: 'r', col: '#a8a29e', hp: 6, atk: 2, def: 0, xp: 3, min: 1 },
    bat: { n: 'Bat', ch: 'b', col: '#c4b5fd', hp: 5, atk: 2, def: 0, xp: 4, min: 1, fast: true, erratic: true },
    goblin: { n: 'Goblin', ch: 'g', col: '#84cc16', hp: 11, atk: 4, def: 1, xp: 7, min: 2 },
    slime: { n: 'Slime', ch: 's', col: '#4ade80', hp: 16, atk: 3, def: 0, xp: 8, min: 2, split: true },
    skeleton: { n: 'Skeleton', ch: 'S', col: '#e7e5e4', hp: 18, atk: 6, def: 2, xp: 12, min: 3 },
    archer: { n: 'Skel. Archer', ch: 'A', col: '#fcd34d', hp: 12, atk: 5, def: 1, xp: 13, min: 4, ranged: 5 },
    orc: { n: 'Orc Brute', ch: 'O', col: '#f97316', hp: 32, atk: 9, def: 3, xp: 22, min: 5 },
    wraith: { n: 'Wraith', ch: 'W', col: '#93c5fd', hp: 22, atk: 9, def: 2, xp: 26, min: 7, fast: true, drain: true },
    mage: { n: 'Dark Mage', ch: 'M', col: '#e879f9', hp: 20, atk: 11, def: 1, xp: 30, min: 8, ranged: 6 },
    lich: { n: 'LICH LORD', ch: 'L', col: '#f43f5e', hp: 70, atk: 10, def: 4, xp: 150, min: 99, ranged: 6, boss: true },
    dragon: { n: 'ELDER DRAGON', ch: 'D', col: '#ef4444', hp: 130, atk: 14, def: 6, xp: 300, min: 99, ranged: 4, boss: true },
  };
  const A = NKArcade.create({
    three: true,
    id: 'crypt-delver',
    collection: 'crypt_delver_leaderboard',
    title: 'Crypt Delver',
    tagline: 'Turn-based dungeon crawler. Every floor is new. Every death is permanent. How deep can you go?',
    width: W, height: H,
    accent: '#f59e0b', accent2: '#e879f9',
    unit: (s) => Number(s).toLocaleString() + ' pts',
    xpFromScore: (s) => s / 100,
    noAutoPause: true,
    controls: 'Arrows / WASD to move & attack · Space/. wait · 1 potion · 2 blast scroll · 3 blink scroll · 4 map scroll · > or Enter on stairs',
    howTo: [
      'The game is <b>turn-based</b>: monsters act only after you do. Walk into a monster to attack it.',
      'Find the <b>stairs</b> (▼) to go deeper. Every 5th floor has a <b>boss</b> guarding them.',
      'Pick up <b>gold</b>, <b>potions</b> (heal), <b>scrolls</b> (Blast hits all nearby, Blink teleports you, Map reveals the floor), <b>weapons</b> and <b>armor</b>.',
      'Gain XP to <b>level up</b>: more HP, attack and defense. <b>Shrines</b> (✦) grant a random blessing — or a curse.',
      'Watch out: <b>archers & mages</b> shoot from range, <b>wraiths</b> drain your XP, <b>slimes</b> split, <b>spike traps</b> hide in the dark.',
    ],
    achievements: [
      { id: 'f3', name: 'Into the Dark', desc: 'Reach floor 3.' },
      { id: 'f5', name: 'Lich Slayer', desc: 'Defeat the floor 5 boss.' },
      { id: 'f10', name: 'Dragonfall', desc: 'Defeat the floor 10 boss.' },
      { id: 'f15', name: 'Abyss Walker', desc: 'Reach floor 15.' },
      { id: 'lv10', name: 'Hero', desc: 'Reach character level 10.' },
      { id: 'k100', name: 'Butcher', desc: 'Slay 100 monsters in one run.' },
      { id: 'gold500', name: 'Hoarder', desc: 'Carry 500 gold.' },
      { id: 'blast5', name: 'Fireball!', desc: 'Kill 3+ monsters with one Blast.' },
      { id: 'shrine', name: 'Faithful', desc: 'Pray at 5 shrines in one run.' },
      { id: 'veteran', name: 'Veteran', desc: 'Play 10 runs.' },
    ],
  });
  const { particles: P, floaters: F } = A;

  let map, seen, vis, pl, mons, items, floor, log, kills, turn, stairs, shrines, prayed, dead, projectiles, bossAlive;
  const rnd = (n) => (Math.random() * n) | 0;
  const at = (x, y) => (x < 0 || y < 0 || x >= MW || y >= MH ? 1 : map[y][x]);

  function say(msg, col) { log.unshift({ msg, col: col || '#e5e7eb', t: turn }); if (log.length > 6) log.pop(); }
  // ── phones held upright: the canvas side panel would cover the map, so use a bottom touch panel instead ──
  const portrait = () => { const b = A.stage.getBoundingClientRect(); return b.height > b.width * 1.05; };
  let mp = null, mpLast = '';
  function mobilePanel() {
    const on = portrait() && A.state === 'playing' && !!pl;
    if (!mp) {
      mp = document.createElement('div'); mp.className = 'cd-mpanel';
      mp.innerHTML = `<div class="cd-mp-top"><b class="cd-mp-floor"></b><span class="cd-mp-stats"></span></div>
        <div class="cd-mp-bar"><i class="hp"></i><span></span></div><div class="cd-mp-bar xp"><i class="xp"></i><span></span></div>
        <div class="cd-mp-btns">${BTNS.map((b, i) => `<button type="button" data-i="${i}" style="--c:${b.col}"></button>`).join('')}</div>
        <p class="cd-mp-log"></p>`;
      mp.querySelectorAll('button').forEach((el) => el.addEventListener('click', (e) => { e.stopPropagation(); if (A.state === 'playing') BTNS[+el.dataset.i].fn(); }));
      ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => mp.addEventListener(ev, (e) => e.stopPropagation()));
      A.stage.appendChild(mp);
    }
    mp.style.display = on ? '' : 'none';
    if (!on) return;
    const key = [floor, pl.hp, pl.max, pl.xp, pl.next, pl.atk, pl.def, pl.gold, kills, pl.pot, pl.blast, pl.blink, pl.mapsc, pl.lvl, log[0] && log[0].msg].join('|');
    if (key === mpLast) return; mpLast = key;
    mp.querySelector('.cd-mp-floor').textContent = `Floor ${floor} · Lv ${pl.lvl}`;
    mp.querySelector('.cd-mp-stats').textContent = `⚔ ${pl.atk}  🛡 ${pl.def}  🪙 ${pl.gold}  ☠ ${kills}`;
    const low = pl.hp / pl.max < 0.3;
    const [hb, xb] = mp.querySelectorAll('.cd-mp-bar');
    hb.querySelector('i').style.width = Math.max(0, 100 * pl.hp / pl.max) + '%'; hb.querySelector('i').classList.toggle('low', low);
    hb.querySelector('span').textContent = `HP ${Math.max(0, Math.floor(pl.hp))}/${pl.max}`;
    xb.querySelector('i').style.width = Math.max(0, 100 * pl.xp / pl.next) + '%'; xb.querySelector('span').textContent = `XP ${Math.floor(pl.xp)}/${pl.next}`;
    mp.querySelectorAll('button').forEach((el, i) => { el.textContent = BTNS[i].label(); });
    const l = log[0]; const lg = mp.querySelector('.cd-mp-log'); lg.textContent = l ? l.msg : ''; lg.style.color = l ? l.col : '';
  }
  (function css() {
    const st = document.createElement('style');
    st.textContent = `.cd-mpanel{position:absolute;left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom));z-index:7;background:linear-gradient(180deg,rgba(18,15,22,.9),rgba(11,9,14,.96));border:1px solid #78350f;border-radius:14px;padding:10px 10px 8px;color:#fff;font:13px system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.5)}
.cd-mp-top{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:6px}.cd-mp-floor{color:#f59e0b;font-size:16px;font-weight:900}.cd-mp-stats{font-weight:700;opacity:.9;white-space:nowrap}
.cd-mp-bar{position:relative;height:16px;border-radius:8px;background:rgba(255,255,255,.08);margin:4px 0;overflow:hidden}.cd-mp-bar i{position:absolute;inset:0 auto 0 0;background:linear-gradient(90deg,#15803d,#4ade80);transition:width .2s}.cd-mp-bar i.low{background:linear-gradient(90deg,#9f1239,#f43f5e)}.cd-mp-bar i.xp{background:linear-gradient(90deg,#6d28d9,#c084fc)}
.cd-mp-bar span{position:relative;font-size:11px;font-weight:800;padding-left:8px;line-height:16px;text-shadow:0 1px 2px #000}.cd-mp-bar.xp{height:13px}.cd-mp-bar.xp span{font-size:10px;line-height:13px}
.cd-mp-btns{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:8px}.cd-mp-btns button{min-height:40px;border-radius:9px;border:1px solid var(--c);background:rgba(255,255,255,.05);color:var(--c);font:800 12.5px system-ui;touch-action:manipulation}.cd-mp-btns button:active{background:rgba(255,255,255,.16)}
.cd-mp-log{margin:7px 2px 0;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-height:15px}`;
    document.head.appendChild(st);
  })();

  A.onStart = function () {
    pl = { x: 0, y: 0, hp: 30, max: 30, atk: 5, def: 1, lvl: 1, xp: 0, next: 20, gold: 0, pot: 2, blast: 1, blink: 1, mapsc: 0, weapon: 'Rusty Dagger', armor: 'Rags', regen: 0, cursed: 0 };
    floor = 0; log = []; kills = 0; turn = 0; prayed = 0; dead = false; projectiles = [];
    newFloor();
    say('You descend into the crypt. Good luck.', '#f59e0b');
  };

  function newFloor() {
    floor++;
    map = Array.from({ length: MH }, () => Array(MW).fill(1));
    seen = Array.from({ length: MH }, () => Array(MW).fill(false));
    mons = []; items = []; shrines = [];
    const rooms = [];
    for (let tries = 0; tries < 80 && rooms.length < 9; tries++) {
      const w = 3 + rnd(5), h = 3 + rnd(3), x = 1 + rnd(MW - w - 2), y = 1 + rnd(MH - h - 2);
      if (rooms.some((r) => x < r.x + r.w + 1 && x + w + 1 > r.x && y < r.y + r.h + 1 && y + h + 1 > r.y)) continue;
      rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) });
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) map[yy][xx] = 0;
    }
    rooms.sort((a, b) => a.cx - b.cx);
    for (let i = 1; i < rooms.length; i++) carve(rooms[i - 1], rooms[i]);
    if (rooms.length > 3) carve(rooms[0], rooms[rnd(rooms.length)]);
    const start = rooms[0], last = rooms[rooms.length - 1];
    pl.x = start.cx; pl.y = start.cy;
    stairs = { x: last.cx, y: last.cy };
    const boss = floor % 5 === 0;
    bossAlive = false;
    if (boss) {
      const b = spawnMon(floor % 10 === 0 ? 'dragon' : 'lich', last.cx - 1, last.cy);
      if (b) { bossAlive = true; say(`⚠ A ${b.n} guards the stairs!`, '#f43f5e'); }
    }
    // Difficulty curve: a few more monsters each floor, new monster types phase in gradually
    // (a type is rare on the floor it first appears and becomes common over the next floors).
    const pool = Object.entries(MONS).filter(([, m]) => m.min <= floor);
    const nMon = Math.min(16, 3 + Math.floor(floor * 0.9));
    const weights = pool.map(([, m]) => Math.min(3, 0.4 + (floor - m.min) * 0.6) * (floor - m.min > 6 ? 0.5 : 1));
    const wsum = weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < nMon; i++) {
      const r = rooms[1 + rnd(rooms.length - 1)] || last;
      let pick = Math.random() * wsum, j = 0;
      while (j < pool.length - 1 && pick > weights[j]) { pick -= weights[j]; j++; }
      spawnMon(pool[j][0], r.x + rnd(r.w), r.y + rnd(r.h));
    }
    // gear keeps pace with the monsters: every floor has one weapon or armour upgrade and a potion
    for (const type of [floor % 2 ? 'weapon' : 'armor', 'potion']) {
      const r = rooms[1 + rnd(Math.max(1, rooms.length - 1))] || last;
      const x = r.x + rnd(r.w), y = r.y + rnd(r.h);
      if (!(x === pl.x && y === pl.y) && map[y][x] === 0) items.push({ x, y, type, v: 0, hidden: false });
    }
    const nItem = 4 + rnd(4);
    for (let i = 0; i < nItem; i++) {
      const r = rooms[rnd(rooms.length)];
      const x = r.x + rnd(r.w), y = r.y + rnd(r.h);
      if (x === pl.x && y === pl.y) continue;
      const roll = Math.random();
      let type = 'gold';
      if (roll < 0.22) type = 'potion'; else if (roll < 0.32) type = 'blast'; else if (roll < 0.4) type = 'blink'; else if (roll < 0.45) type = 'mapsc';
      else if (roll < 0.5) type = 'weapon'; else if (roll < 0.56) type = 'armor'; else if (roll < 0.66) type = 'trap';
      items.push({ x, y, type, v: type === 'gold' ? 5 + rnd(10 + floor * 6) : 0, hidden: type === 'trap' });
    }
    if (Math.random() < 0.6) { const r = rooms[1 + rnd(Math.max(1, rooms.length - 2))] || start; shrines.push({ x: r.cx, y: r.y, used: false }); if (map[r.y][r.cx] !== 0) shrines.pop(); }
    computeFov();
    A.sfx('levelup');
    F.add(PX / 2, MH * T / 2, `FLOOR ${floor}`, '#f59e0b', 36);
    if (floor >= 3) A.unlock('f3'); if (floor >= 15) A.unlock('f15');
  }
  function carve(a, b) {
    let x = a.cx, y = a.cy;
    const horizFirst = Math.random() < 0.5;
    const stepX = () => { while (x !== b.cx) { map[y][x] = 0; x += Math.sign(b.cx - x); } };
    const stepY = () => { while (y !== b.cy) { map[y][x] = 0; y += Math.sign(b.cy - y); } };
    if (horizFirst) { stepX(); stepY(); } else { stepY(); stepX(); }
    map[y][x] = 0;
  }
  function spawnMon(k, x, y) {
    if (at(x, y) || (x === pl.x && y === pl.y) || mons.some((m) => m.x === x && m.y === y)) return null;
    // gentle stat scaling: HP +8%/floor, attack +5%/floor beyond the type's first floor
    const d = MONS[k], depth = Math.max(0, floor - (d.boss ? 5 : d.min));
    const sh = 1 + depth * 0.08, sa = 1 + depth * 0.05;
    const m = { k, ...d, x, y, hp: Math.round(d.hp * sh), max: Math.round(d.hp * sh), atk: Math.round(d.atk * sa), def: d.def + Math.floor(depth / 5), awake: !!d.boss, tick: 0, flash: 0 };
    mons.push(m);
    return m;
  }

  function computeFov() {
    vis = Array.from({ length: MH }, () => Array(MW).fill(false));
    const R = 6;
    for (let a = 0; a < 360; a += 2) {
      const dx = Math.cos(a * Math.PI / 180), dy = Math.sin(a * Math.PI / 180);
      let x = pl.x + 0.5, y = pl.y + 0.5;
      for (let i = 0; i <= R; i++) {
        const tx = Math.floor(x), ty = Math.floor(y);
        if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) break;
        vis[ty][tx] = true; seen[ty][tx] = true;
        if (map[ty][tx] === 1) break;
        x += dx; y += dy;
      }
    }
  }
  function los(ax, ay, bx, by) {
    let x = ax, y = ay; const dx = Math.abs(bx - ax), dy = Math.abs(by - ay), sx = Math.sign(bx - ax), sy = Math.sign(by - ay);
    let err = dx - dy;
    while (!(x === bx && y === by)) {
      const e2 = err * 2;
      if (e2 > -dy) { err -= dy; x += sx; }
      if (e2 < dx) { err += dx; y += sy; }
      if (!(x === bx && y === by) && at(x, y)) return false;
    }
    return true;
  }

  // ─── Player actions ───
  function act(dx, dy) {
    if (dead) return;
    const nx = pl.x + dx, ny = pl.y + dy;
    const m = mons.find((o) => o.x === nx && o.y === ny);
    if (m) { attack(m); endTurn(); return; }
    if (at(nx, ny)) { A.sfx('bounce'); return; }
    pl.x = nx; pl.y = ny;
    A.sfx('step');
    pickup();
    endTurn();
  }
  function attack(m) {
    const crit = Math.random() < 0.1;
    let dmg = Math.max(1, pl.atk + rnd(3) - m.def) * (crit ? 2 : 1);
    m.hp -= dmg; m.flash = 0.15; m.awake = true;
    F.add(m.x * T + T / 2, m.y * T, (crit ? 'CRIT ' : '') + dmg, crit ? '#fde047' : '#fff', crit ? 18 : 14);
    P.emit(m.x * T + T / 2, m.y * T + T / 2, { n: 8, color: m.col, speed: 100, life: 0.4 });
    A.sfx('hit');
    if (m.hp <= 0) killMon(m);
  }
  function killMon(m) {
    mons = mons.filter((o) => o !== m);
    kills++;
    say(`You slay the ${m.n}. (+${m.xp} xp)`, '#a3e635');
    P.emit(m.x * T + T / 2, m.y * T + T / 2, { n: m.boss ? 80 : 18, color: [m.col, '#fff'], speed: m.boss ? 260 : 140, life: 0.7 });
    gainXp(m.xp);
    if (m.split && m.max > 6) {
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const s = spawnMon('slime', m.x + ox, m.y + oy);
        if (s) { s.max = s.hp = Math.floor(m.max / 2); s.awake = true; s.split = s.max > 6; }
        if (mons.filter((o) => o.k === 'slime').length > 12) break;
      }
    }
    if (Math.random() < 0.25 || m.boss) items.push({ x: m.x, y: m.y, type: m.boss ? 'weapon' : Math.random() < 0.5 ? 'gold' : 'potion', v: 10 + floor * 5 });
    if (m.boss) {
      bossAlive = false; A.shake(16); A.sfx('win');
      say(`★ The ${m.n} is destroyed! The stairs are open.`, '#fde047');
      if (floor >= 5) A.unlock('f5'); if (floor >= 10 && m.k === 'dragon') A.unlock('f10');
      pl.pot += 2;
    }
    if (kills >= 100) A.unlock('k100');
  }
  function gainXp(x) {
    pl.xp += x;
    while (pl.xp >= pl.next) {
      pl.xp -= pl.next; pl.lvl++; pl.next = Math.round(pl.next * 1.45);
      pl.max += 8; pl.hp = pl.max; pl.atk += 2; if (pl.lvl % 2 === 0) pl.def += 1;
      say(`▲ Level ${pl.lvl}! HP ${pl.max}, ATK ${pl.atk}, DEF ${pl.def}`, '#fde047');
      A.sfx('levelup');
      F.add(pl.x * T + T / 2, pl.y * T - 10, 'LEVEL UP', '#fde047', 20);
      if (pl.lvl >= 10) A.unlock('lv10');
    }
  }
  const WEAPONS = ['Short Sword', 'Mace', 'War Axe', 'Runeblade', 'Flamebrand', 'Soulreaver', 'Starfall'];
  const ARMORS = ['Leather', 'Chainmail', 'Scale', 'Plate', 'Mithril', 'Dragonscale', 'Aegis'];
  function pickup() {
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (it.x !== pl.x || it.y !== pl.y) continue;
      items.splice(i, 1);
      const cx = pl.x * T + T / 2, cy = pl.y * T;
      if (it.type === 'gold') { pl.gold += it.v; say(`+${it.v} gold`, '#fde047'); A.sfx('coin'); F.add(cx, cy, '+' + it.v + 'g', '#fde047'); if (pl.gold >= 500) A.unlock('gold500'); }
      else if (it.type === 'potion') { pl.pot++; say('Found a healing potion.', '#f87171'); A.sfx('select'); }
      else if (it.type === 'blast') { pl.blast++; say('Found a Blast scroll.', '#fb923c'); A.sfx('select'); }
      else if (it.type === 'blink') { pl.blink++; say('Found a Blink scroll.', '#38bdf8'); A.sfx('select'); }
      else if (it.type === 'mapsc') { pl.mapsc++; say('Found a Map scroll.', '#a3e635'); A.sfx('select'); }
      else if (it.type === 'weapon') { const b = 1 + rnd(2) + Math.floor(floor / 3); pl.atk += b; pl.weapon = WEAPONS[Math.min(WEAPONS.length - 1, Math.floor(floor / 2))]; say(`Equipped ${pl.weapon}! ATK +${b}`, '#e879f9'); A.sfx('power'); }
      else if (it.type === 'armor') { const b = 1 + Math.floor(floor / 4); pl.def += b; pl.max += 4; pl.hp += 4; pl.armor = ARMORS[Math.min(ARMORS.length - 1, Math.floor(floor / 2))]; say(`Donned ${pl.armor}! DEF +${b}`, '#38bdf8'); A.sfx('power'); }
      else if (it.type === 'trap') { const d = 2 + Math.round(floor * 0.6); pl.hp -= d; say(`A spike trap! -${d} HP`, '#f87171'); A.sfx('hurt'); A.shake(6); F.add(cx, cy, '-' + d, '#f87171'); if (pl.hp <= 0) die('a spike trap'); }
    }
    const sh = shrines.find((s) => s.x === pl.x && s.y === pl.y && !s.used);
    if (sh) {
      sh.used = true; prayed++;
      if (prayed >= 5) A.unlock('shrine');
      const r = Math.random();
      if (r < 0.25) { pl.max += 10; pl.hp = pl.max; say('✦ The shrine blesses you: +10 max HP!', '#fde047'); }
      else if (r < 0.45) { pl.atk += 3; say('✦ Power surges: +3 ATK!', '#fde047'); }
      else if (r < 0.6) { pl.def += 2; say('✦ Stone skin: +2 DEF!', '#fde047'); }
      else if (r < 0.75) { pl.blast += 2; say('✦ Two Blast scrolls appear!', '#fde047'); }
      else if (r < 0.88) { gainXp(pl.next); say('✦ Visions of glory: instant level!', '#fde047'); }
      else { pl.hp = Math.max(1, Math.floor(pl.hp / 2)); say('✖ The shrine is cursed! HP halved.', '#f87171'); A.sfx('hurt'); }
      A.sfx('power');
    }
    if (pl.x === stairs.x && pl.y === stairs.y) say(bossAlive ? 'The stairs are sealed by the boss!' : 'Stairs down. Press > / Enter to descend.', '#f59e0b');
  }
  function descend() {
    if (dead || pl.x !== stairs.x || pl.y !== stairs.y) return;
    if (bossAlive) { say('Defeat the boss first!', '#f43f5e'); return; }
    pl.hp = Math.min(pl.max, pl.hp + Math.ceil(pl.max * 0.3));
    newFloor();
  }
  function quaff() {
    if (dead || pl.pot <= 0 || pl.hp >= pl.max) return;
    pl.pot--; const h = Math.round(pl.max * 0.5); pl.hp = Math.min(pl.max, pl.hp + h);
    say(`You drink a potion. +${h} HP`, '#f87171'); A.sfx('power');
    P.emit(pl.x * T + T / 2, pl.y * T + T / 2, { n: 16, color: '#f87171', speed: 80 });
    endTurn();
  }
  function blast() {
    if (dead || pl.blast <= 0) return;
    pl.blast--;
    let n = 0;
    for (const m of mons.slice()) {
      if (Math.abs(m.x - pl.x) <= 3 && Math.abs(m.y - pl.y) <= 3 && los(pl.x, pl.y, m.x, m.y)) {
        const d = 12 + floor * 3 + pl.lvl * 2; m.hp -= d; m.awake = true;
        F.add(m.x * T + T / 2, m.y * T, String(d), '#fb923c');
        if (m.hp <= 0) { killMon(m); n++; }
      }
    }
    if (n >= 3) A.unlock('blast5');
    P.emit(pl.x * T + T / 2, pl.y * T + T / 2, { n: 120, color: ['#fb923c', '#fde047', '#ef4444'], speed: 260, life: 0.6 });
    A.sfx('explode'); A.shake(12);
    say('🔥 Flames engulf the area!', '#fb923c');
    endTurn();
  }
  function blink() {
    if (dead || pl.blink <= 0) return;
    pl.blink--;
    for (let i = 0; i < 200; i++) {
      const x = rnd(MW), y = rnd(MH);
      if (!at(x, y) && !mons.some((m) => Math.abs(m.x - x) + Math.abs(m.y - y) < 4)) { pl.x = x; pl.y = y; break; }
    }
    say('You blink through space.', '#38bdf8'); A.sfx('laser');
    computeFov(); pickup();
  }
  function readMap() {
    if (dead || pl.mapsc <= 0) return;
    pl.mapsc--;
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (!map[y][x] || neighborsFloor(x, y)) seen[y][x] = true;
    items.forEach((i) => { if (i.type === 'trap') i.hidden = false; });
    say('The floor layout is revealed (and its traps).', '#a3e635'); A.sfx('select');
  }
  function neighborsFloor(x, y) { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (at(x + dx, y + dy) === 0) return true; return false; }

  function endTurn() {
    turn++;
    if (turn % 4 === 0 && pl.hp < pl.max) pl.hp++;
    for (const m of mons.slice()) {
      if (dead) break;
      const d = Math.abs(m.x - pl.x) + Math.abs(m.y - pl.y);
      const seesYou = vis[m.y] && vis[m.y][m.x];
      if (!m.awake && seesYou && d < 7) { m.awake = true; }
      if (!m.awake) continue;
      const actions = m.fast ? 2 : 1;
      for (let a = 0; a < actions && !dead; a++) monsterAct(m);
    }
    computeFov();
  }
  function monsterAct(m) {
    if (!mons.includes(m)) return;
    const dx = pl.x - m.x, dy = pl.y - m.y, d = Math.abs(dx) + Math.abs(dy);
    if (d === 1) { monAttack(m); return; }
    if (m.ranged && d <= m.ranged && los(m.x, m.y, pl.x, pl.y) && Math.random() < 0.6) {
      projectiles.push({ x: m.x * T + T / 2, y: m.y * T + T / 2, tx: pl.x * T + T / 2, ty: pl.y * T + T / 2, t: 0, col: m.col });
      monAttack(m, true); return;
    }
    let opts = [[Math.sign(dx), 0], [0, Math.sign(dy)]].filter(([a, b]) => a || b);
    if (Math.abs(dy) > Math.abs(dx)) opts.reverse();
    if (m.erratic && Math.random() < 0.4) opts = [[[1, 0], [-1, 0], [0, 1], [0, -1]][rnd(4)]];
    opts.push([[1, 0], [-1, 0], [0, 1], [0, -1]][rnd(4)]);
    for (const [ox, oy] of opts) {
      const nx = m.x + ox, ny = m.y + oy;
      if (at(nx, ny) || mons.some((o) => o.x === nx && o.y === ny) || (nx === pl.x && ny === pl.y)) continue;
      m.x = nx; m.y = ny; break;
    }
  }
  function monAttack(m, ranged) {
    if (Math.random() < 0.08) { F.add(pl.x * T + T / 2, pl.y * T, 'dodge', '#93c5fd', 12); return; }
    const dmg = Math.max(1, m.atk + rnd(3) - pl.def - (ranged ? 1 : 0));
    pl.hp -= dmg;
    A.sfx('hurt'); A.shake(m.boss ? 8 : 4);
    F.add(pl.x * T + T / 2, pl.y * T, '-' + dmg, '#f87171', 15);
    if (m.drain && pl.xp > 0) { pl.xp = Math.max(0, pl.xp - 5); say(`The ${m.n} drains your life essence!`, '#93c5fd'); }
    else if (Math.random() < 0.3) say(`The ${m.n} ${ranged ? 'shoots' : 'hits'} you for ${dmg}.`, '#fca5a5');
    if (pl.hp <= 0) die('a ' + m.n);
  }
  function die(cause) {
    if (dead) return;
    dead = true; pl.hp = 0;
    say(`You were slain by ${cause}.`, '#f43f5e');
    A.sfx('explode'); A.shake(12);
    P.emit(pl.x * T + T / 2, pl.y * T + T / 2, { n: 60, color: ['#f59e0b', '#f43f5e', '#fff'], speed: 200, life: 1 });
    const sc = floor * 500 + kills * 20 + pl.gold * 2 + pl.lvl * 100;
    A.gameOver({
      score: sc, title: 'You have perished',
      text: `Floor ${floor} · Lv ${pl.lvl} · ${cause}`.slice(0, 40),
      stats: [['Floor', floor], ['Level', pl.lvl], ['Kills', kills], ['Gold', pl.gold], ['Weapon', pl.weapon], ['Killed by', cause]],
      delay: 1200,
    });
  }

  A.onKey = function (k) {
    if (dead) return;
    if (k === 'ArrowUp' || k === 'w' || k === 'k') act(0, -1);
    else if (k === 'ArrowDown' || k === 's' || k === 'j') act(0, 1);
    else if (k === 'ArrowLeft' || k === 'a' || k === 'h') act(-1, 0);
    else if (k === 'ArrowRight' || k === 'd' || k === 'l') act(1, 0);
    else if (k === ' ' || k === '.') { endTurn(); }
    else if (k === '>' || k === 'Enter') descend();
    else if (k === '1' || k === 'q') quaff();
    else if (k === '2' || k === 'f') blast();
    else if (k === '3' || k === 'b') blink();
    else if (k === '4' || k === 'm') readMap();
  };
  A.onTap = function (x, y, ev) {
    // side panel buttons (screen overlay), then the board (3D pick)
    const o = ev ? A.toOverlay(ev.clientX, ev.clientY) : { x, y };
    const port = portrait();
    if (!port) {
      for (const b of BTNS) if (o.x > b.x && o.x < b.x + b.w && o.y > b.y && o.y < b.y + b.h) { b.fn(); return; }
      if (o.x > PX) return;
    }
    if (!map || x < 0 || y < 0 || x > PX || y > MH * T) return;
    const tx = Math.floor(x / T), ty = Math.floor(y / T);
    if (tx === pl.x && ty === pl.y) { if (pl.x === stairs.x && pl.y === stairs.y) descend(); else endTurn(); return; }
    const dx = tx - pl.x, dy = ty - pl.y;
    if (Math.abs(dx) > Math.abs(dy)) act(Math.sign(dx), 0); else act(0, Math.sign(dy));
  };
  A.onSwipe = (d) => { if (d === 'up') act(0, -1); if (d === 'down') act(0, 1); if (d === 'left') act(-1, 0); if (d === 'right') act(1, 0); };

  const BTNS = [
    { label: () => `1 Potion ×${pl.pot}`, x: PX + 16, y: 336, w: 112, h: 30, fn: () => quaff(), col: '#f87171' },
    { label: () => `2 Blast ×${pl.blast}`, x: PX + 132, y: 336, w: 112, h: 30, fn: () => blast(), col: '#fb923c' },
    { label: () => `3 Blink ×${pl.blink}`, x: PX + 16, y: 372, w: 112, h: 30, fn: () => blink(), col: '#38bdf8' },
    { label: () => `4 Map ×${pl.mapsc}`, x: PX + 132, y: 372, w: 112, h: 30, fn: () => readMap(), col: '#a3e635' },
    { label: () => 'Wait', x: PX + 16, y: 408, w: 112, h: 30, fn: () => endTurn(), col: '#94a3b8' },
    { label: () => '▼ Descend', x: PX + 132, y: 408, w: 112, h: 30, fn: () => descend(), col: '#f59e0b' },
  ];

  function tween(o, dt) {
    if (o.rx == null || Math.abs(o.rx - o.x) > 2 || Math.abs(o.ry - o.y) > 2) { o.rx = o.x; o.ry = o.y; return; }
    const k = Math.min(1, dt * 20);
    o.rx += (o.x - o.rx) * k; o.ry += (o.y - o.ry) * k;
  }
  function update(dt) {
    tween(pl, dt);
    for (const m of mons || []) { tween(m, dt); if (m.flash > 0) m.flash -= dt; }
    for (let i = projectiles.length - 1; i >= 0; i--) { projectiles[i].t += dt * 4; if (projectiles[i].t >= 1) projectiles.splice(i, 1); }
    if (portrait()) A.hud(""); else A.hud(`<span class="nk-h"><span>Floor</span><b>${floor}</b></span><span class="nk-h"><span>HP</span><b>${Math.max(0, pl.hp)}/${pl.max}</b></span><span class="nk-h"><span>Lv</span><b>${pl.lvl}</b></span><span class="nk-h"><span>Gold</span><b>${pl.gold}</b></span>`);
  }

  // ─── Pixel art (16×16, drawn at 2× = one 32px tile) ───
  const SPR = {
    hero: [['................', '.....AAAAAA.....', '....AABBBBAA....', '....ABCCCCBA....', '....ABCDDCBA....', '....AABBBBAA....', '.....AAAAAA.....', '...EEFFFFFFEE...', '..KEFFGGGGFFEH..', '.KKKFFFGGFFF.H..', '.KLKFFFFFFFF.H..', '.KKK.FFFFFF.MMM.', '..K..II..II..N..', '.....II..II.....', '....JJJ..JJJ....', '................'],
      { A: '#334155', B: '#94a3b8', C: '#0f172a', D: '#fbbf24', E: '#ca8a04', F: '#2563eb', G: '#fde047', H: '#e2e8f0', I: '#1e293b', J: '#57534e', K: '#92400e', L: '#fde047', M: '#78350f', N: '#a16207' }],
    rat: [['................', '................', '................', '................', '................', '................', '.........AA.....', '.......AABBA....', '..C...ABBBBBA...', '.C...ABBBBBBDA..', '.C..ABBBBBBBBBE.', '..CCABBBBBBBBA..', '....AABBBBBAA...', '.....F.F..F.F...', '................', '................'],
      { A: '#44403c', B: '#a8a29e', C: '#f9a8d4', D: '#ef4444', E: '#f472b6', F: '#57534e' }],
    bat: [['................', '................', '................', '.A............A.', '.AA...B..B...AA.', '.AAA..BBBB..AAA.', '.AAAABBBBBBAAAA.', '..AAABCBBCBAAA..', '...AA.BBBB.AA...', '...A..BDDB..A...', '.......BB.......', '................', '................', '................', '................', '................'],
      { A: '#6d28d9', B: '#3b0764', C: '#fde047', D: '#f5f5f4' }],
    goblin: [['................', '.....AAAAAA.....', '..B.ACCCCCCA.B..', '..BBCCDCCDCCBB..', '....CCCCCCCC....', '....CCEEEECC....', '.....CCCCCC.....', '....FFFFFFFF....', '...CFFGGGGFFC...', '...C.FFFFFF.C.H.', '...C.FFFFFF.CHH.', '.....II..II..H..', '.....II..II.....', '....JJJ..JJJ....', '................', '................'],
      { A: '#365314', B: '#65a30d', C: '#84cc16', D: '#dc2626', E: '#fef9c3', F: '#78350f', G: '#a16207', H: '#d6d3d1', I: '#422006', J: '#292524' }],
    slime: [['................', '................', '................', '................', '................', '......AAAA......', '....AABBBBAA....', '...ABBCBBBBBA...', '..ABBCCBBBBBBA..', '..ABBBBDBBDBBA..', '.ABBBBBDBBDBBBA.', '.ABBBBBBBBBBBBA.', '.ABBBBEEEEBBBBA.', '..ABBBBBBBBBBA..', '...AAAAAAAAAA...', '................'],
      { A: '#14532d', B: '#4ade80', C: '#dcfce7', D: '#052e16', E: '#166534' }],
    skeleton: [['.....AAAAAA.....', '....ABBBBBBA....', '....BCCBBCCB....', '....BCCBBCCB....', '....ABBDDBBA....', '.....BEBEBB.....', '......AAAA......', '....B.BBBB.B....', '...B..A..A..B.F.', '...B..BBBB..BFF.', '......A..A....F.', '......BBBB......', '.....B....B.....', '.....B....B.....', '....BB....BB....', '................'],
      { A: '#a8a29e', B: '#f5f5f4', C: '#1c1917', D: '#57534e', E: '#44403c', F: '#cbd5e1' }],
    archer: [['.....AAAAAA.....', '....ABBBBBBA....', '....BCCBBCCB.F..', '....BCCBBCCB..F.', '....ABBDDBBA...F', '.....BEBEBB....F', '......AAAA.....F', '....B.BBBBGGGGGF', '...B..A..A.....F', '...B..BBBB.....F', '......A..A....F.', '......BBBB...F..', '.....B....B.....', '.....B....B.....', '....BB....BB....', '................'],
      { A: '#a16207', B: '#fde68a', C: '#1c1917', D: '#78350f', E: '#44403c', F: '#92400e', G: '#e5e7eb' }],
    orc: [['................', '....AAAAAAAA....', '...ACCCCCCCCA...', '...CCDCCCCDCC...', '...CCCCCCCCCC...', '...CEFCCCCFEC...', '....CCCCCCCC....', '..GGHHHHHHHHGG..', '.CGHHHHHHHHHHGC.', '.CC.HHHIIHHH.CCJ', '.CC.HHHHHHHH.CJJ', '....HHHHHHHH..JJ', '....KKK..KKK..L.', '....KKK..KKK..L.', '...LLLL..LLLL...', '................'],
      { A: '#14532d', B: '#000', C: '#15803d', D: '#fde047', E: '#fef3c7', F: '#fef3c7', G: '#57534e', H: '#7c2d12', I: '#a8a29e', J: '#cbd5e1', K: '#292524', L: '#44403c' }],
    wraith: [['......AAAA......', '....AABBBBAA....', '...ABBBBBBBBA...', '...ABCCBBCCBA...', '...ABCDBBCDBA...', '...ABBBBBBBBA...', '..ABBBEEEEBBBA..', '..ABBBBBBBBBBA..', '.ABBBBBBBBBBBBA.', '.ABBBBBBBBBBBBA.', 'ABBBBBBBBBBBBBBA', 'ABBBBBBBBBBBBBBA', 'ABB.BBB.BBB.BBBA', 'AB...B...B...BBA', 'A...............', '................'],
      { A: '#1e3a8a', B: '#93c5fd', C: '#0f172a', D: '#e0f2fe', E: '#1e40af' }],
    mage: [['.......A........', '......AAA.......', '.....AABAA......', '....AAAAAAA.....', '...AAAAAAAAA....', '..CCCCCCCCCCC.G.', '....DEEDEED...G.', '....DDDDDDD..HGH', '...AAAAAAAAA..G.', '..AAAAFAAFAAA.G.', '..AAAAAFFAAAAAG.', '..AAAAAAAAAAA.G.', '..AAAAAAAAAAA.G.', '..AAAAAAAAAAA.G.', '..CCCCCCCCCCC.G.', '................'],
      { A: '#7e22ce', B: '#fde047', C: '#3b0764', D: '#1c1917', E: '#e879f9', F: '#fde047', G: '#78350f', H: '#f0abfc' }],
    lich: [['...A.A..A.A.....', '...AAAAAAAA.....', '...BBBBBBBB.....', '..BCCBBBBCCB....', '..BCDBBBBCDB....', '..BBBBEEBBBB....', '...BFBFBFBB..G..', '..HHHHHHHHHH.GGG', '.HHIHHHHHHIHH.G.', '.HHHHHJJHHHHH.G.', '.HHHHHJJHHHHH.G.', '.HHHHHHHHHHHH.G.', '.HHHHHHHHHHHH.G.', '.HHHHHHHHHHHH.G.', 'HHHHHHHHHHHHHHG.', '................'],
      { A: '#fbbf24', B: '#e7e5e4', C: '#0c0a09', D: '#f43f5e', E: '#57534e', F: '#44403c', G: '#be123c', H: '#4c0519', I: '#fbbf24', J: '#f43f5e' }],
    dragon: [['................', 'AA..........BB..', 'AAA.......CBBBB.', '.AAA.....CCBDBBE', '..AAA...CCCBBBBB', '...AAAACCCCBBFFF', '....AACCCCC.....', '....CCCCCCCAA...', '...CCGGGGCCAAA..', '..CCGGGGGGCCAAA.', '..CCGGGGGGCC.AA.', '.CC.CCCCCC.CC...', '.C...CC.CC...C..', 'CC..HH...HH..CC.', 'C...H.....H...C.', '................'],
      { A: '#991b1b', B: '#dc2626', C: '#ef4444', D: '#fde047', E: '#f5f5f4', F: '#fb923c', G: '#fca5a5', H: '#7f1d1d' }],
  };
  const sprImg = (k) => NKArcade.pixelSprite('cd' + k, SPR[k][0], SPR[k][1], 2);
  function itemSprite(type) {
    return NKArcade.sprite('it' + type, 32, 32, (g) => {
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(16, 26, 9, 3, 0, 0, 7); g.fill();
      if (type === 'gold') {
        [[11, 20], [20, 20], [15, 15], [16, 22]].forEach(([x, y]) => { const gr = g.createRadialGradient(x - 1, y - 1, 0.5, x, y, 5); gr.addColorStop(0, '#fef9c3'); gr.addColorStop(0.6, '#facc15'); gr.addColorStop(1, '#a16207'); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, 5, 3.5, 0, 0, 7); g.fill(); });
      } else if (type === 'potion') {
        g.fillStyle = '#d6d3d1'; g.fillRect(13, 6, 6, 5); g.fillStyle = '#92400e'; g.fillRect(13, 4, 6, 3);
        const gr = g.createRadialGradient(13, 16, 1, 16, 19, 8); gr.addColorStop(0, '#fecaca'); gr.addColorStop(0.5, '#ef4444'); gr.addColorStop(1, '#7f1d1d');
        g.fillStyle = gr; g.beginPath(); g.arc(16, 19, 7.5, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(12, 15, 2, 4);
      } else if (type === 'blast' || type === 'blink' || type === 'mapsc') {
        const col = type === 'blast' ? '#f97316' : type === 'blink' ? '#38bdf8' : '#84cc16';
        g.fillStyle = '#fef3c7'; g.fillRect(8, 9, 16, 14); g.fillStyle = '#d6c7a1'; g.fillRect(6, 8, 4, 16); g.fillRect(22, 8, 4, 16);
        g.fillStyle = '#a8a29e'; for (let i = 0; i < 4; i++) g.fillRect(11, 12 + i * 3, 10 - (i % 2) * 3, 1);
        g.fillStyle = col; g.beginPath(); g.arc(16, 23, 3, 0, 7); g.fill();
      } else if (type === 'weapon') {
        g.save(); g.translate(16, 16); g.rotate(-0.78);
        const gr = g.createLinearGradient(-2, 0, 2, 0); gr.addColorStop(0, '#f8fafc'); gr.addColorStop(1, '#94a3b8');
        g.fillStyle = gr; g.fillRect(-2, -13, 4, 18); g.beginPath(); g.moveTo(-2, -13); g.lineTo(0, -16); g.lineTo(2, -13); g.fill();
        g.fillStyle = '#ca8a04'; g.fillRect(-6, 5, 12, 3); g.fillStyle = '#78350f'; g.fillRect(-1.5, 8, 3, 6); g.fillStyle = '#fde047'; g.fillRect(-2, 13, 4, 3);
        g.restore();
      } else if (type === 'armor') {
        const gr = g.createLinearGradient(8, 6, 24, 26); gr.addColorStop(0, '#e2e8f0'); gr.addColorStop(1, '#475569');
        g.fillStyle = gr; g.beginPath(); g.moveTo(8, 8); g.lineTo(13, 6); g.lineTo(16, 9); g.lineTo(19, 6); g.lineTo(24, 8); g.lineTo(23, 15); g.lineTo(21, 15); g.lineTo(21, 25); g.lineTo(11, 25); g.lineTo(11, 15); g.lineTo(9, 15); g.closePath(); g.fill();
        g.fillStyle = '#38bdf8'; g.fillRect(15, 12, 2, 8);
      } else if (type === 'trap') {
        g.fillStyle = '#292524'; g.fillRect(6, 20, 20, 4);
        g.fillStyle = '#d6d3d1'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(7 + i * 5, 21); g.lineTo(9.5 + i * 5, 12); g.lineTo(12 + i * 5, 21); g.fill(); }
        g.fillStyle = '#991b1b'; g.fillRect(9, 13, 1, 2);
      }
    });
  }
  function floorTile(v) {
    return NKArcade.sprite('fl' + v, T, T, (g) => {
      const r = NKArcade.rng(100 + v);
      g.fillStyle = '#1b1720'; g.fillRect(0, 0, T, T);
      const st = [[1, 1, 14, 14], [17, 1, 14, 14], [1, 17, 14, 14], [17, 17, 14, 14]];
      st.forEach(([x, y, w, h]) => {
        const l = 13 + r() * 6;
        g.fillStyle = `hsl(270,8%,${l}%)`; g.fillRect(x, y, w, h);
        g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(x, y, w, 1);
        g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x, y + h - 1, w, 1);
        for (let i = 0; i < 10; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.25})`; g.fillRect(x + r() * w, y + r() * h, 1, 1); }
      });
      if (v === 3) { g.strokeStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.moveTo(4, 6); g.lineTo(10, 12); g.lineTo(9, 18); g.stroke(); }
      if (v === 5) { g.fillStyle = 'rgba(132,204,22,.25)'; for (let i = 0; i < 8; i++) g.fillRect(r() * T, r() * T, 2, 1); }
    }, 2);
  }
  function wallTile(front, v) {
    return NKArcade.sprite('wl' + front + v, T, T, (g) => {
      const r = NKArcade.rng(300 + v);
      if (front) {
        g.fillStyle = '#2a2430'; g.fillRect(0, 0, T, T);
        for (let row = 0; row < 4; row++) {
          const off = row % 2 ? 8 : 0;
          for (let x = -off; x < T; x += 16) {
            const l = 22 + r() * 8;
            g.fillStyle = `hsl(265,10%,${l}%)`; g.fillRect(x + 1, row * 8 + 1, 14, 6);
            g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x + 1, row * 8 + 1, 14, 1);
          }
        }
        const sh = g.createLinearGradient(0, 0, 0, T); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.35)');
        g.fillStyle = sh; g.fillRect(0, 0, T, T);
      } else {
        g.fillStyle = '#3a3342'; g.fillRect(0, 0, T, T);
        for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.12})`; g.fillRect(r() * T, r() * T, 2, 2); }
        g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(0, 0, T, 2);
      }
    }, 2);
  }

  // ─── Render (3D torch-lit dungeon) ───
  let V = null, TH = null, S3 = null, builtFloor = -1;
  NK3D.setup(A, {
    unit: T, hdr: 'st_fagans_interior', bg: 'none', bgColor: 0x040306, envIntensity: 0.12, exposure: 1.15,
    sun: 0, hemi: 0.08, hemiSky: 0x6b5a8a, hemiGround: 0x0a0806,
    camera: { tilt: 14, margin: 1.0, fov: 40 },
    bloom: { strength: 0.5, radius: 0.5, threshold: 0.85 },
    textures: ['brick', 'cobble', 'sandstone', 'rust'],
    models: ['soldier', 'xbot', 'robot', 'fox', 'parrot', 'skull', 'lantern', 'coals', 'bottle', 'coin'],
  }).then(build).catch((e) => console.error('3D init failed', e));

  function build(v) {
    V = v; TH = V.THREE;
    const sc = V.scene;
    V.follow = true;
    const wallMat = V.mat('brick', { color: 0xb8aa98, roughness: 0.95 }); V.worldUV(wallMat, 1.6);
    const floorMat = V.mat('cobble', { color: 0x9d9488, roughness: 0.9 }); V.worldUV(floorMat, 1.4);
    const walls = new TH.InstancedMesh(new TH.BoxGeometry(1, 0.7, 1), wallMat, MW * MH); walls.castShadow = walls.receiveShadow = true; walls.frustumCulled = false; walls.count = 0;
    walls.instanceColor = new TH.InstancedBufferAttribute(new Float32Array(MW * MH * 3), 3); sc.add(walls);
    const floors = new TH.InstancedMesh(new TH.BoxGeometry(1, 0.1, 1), floorMat, MW * MH); floors.receiveShadow = true; floors.frustumCulled = false; floors.count = 0;
    floors.instanceColor = new TH.InstancedBufferAttribute(new Float32Array(MW * MH * 3), 3); sc.add(floors);
    // the hero's torch: the main light, with soft shadows
    const torch = new TH.PointLight(0xffb066, 12, 8, 1.6); torch.castShadow = V.quality !== 'low'; torch.shadow.mapSize.set(512, 512); torch.shadow.bias = -0.002; torch.shadow.radius = 4; sc.add(torch);
    const hero = V.model('soldier', { height: 0.95 }); hero.play('Idle'); sc.add(hero.root);
    const flame = new TH.Mesh(new TH.SphereGeometry(0.06, 10, 8), new TH.MeshBasicMaterial({ color: 0xffd08a })); sc.add(flame);
    S3 = { sc, walls, floors, torch, hero, flame, wallTiles: [], floorTiles: [], level: new TH.Group(), mons: new Map(), items: new Map(), lights: [] };
    sc.add(S3.level);
  }
  const TW = (x, y, h, M) => { const v = V.toWorld(x * T + T / 2, y * T + T / 2, h); M.makeTranslation(v.x, v.y, v.z); return M; };
  function buildLevel() {
    const S = S3; builtFloor = floor;
    while (S.level.children.length) S.level.remove(S.level.children[0]);
    for (const l of S.lights) S.sc.remove(l); S.lights = [];
    for (const [, g] of S.mons) { S.sc.remove(g); g.m && g.m.dispose(); } S.mons.clear();
    for (const [, g] of S.items) S.sc.remove(g); S.items.clear();
    const M = new TH.Matrix4();
    S.wallTiles = []; S.floorTiles = [];
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      if (map[y][x] === 0) { S.floorTiles.push([x, y]); }
      else if (neighborsFloor(x, y)) S.wallTiles.push([x, y]);
    }
    S.floorTiles.forEach(([x, y], i) => { S.floors.setMatrixAt(i, TW(x, y, -0.05, M)); });
    S.wallTiles.forEach(([x, y], i) => { S.walls.setMatrixAt(i, TW(x, y, 0.35, M)); });
    S.floors.count = S.floorTiles.length; S.walls.count = S.wallTiles.length;
    S.floors.instanceMatrix.needsUpdate = S.walls.instanceMatrix.needsUpdate = true;
    // stairs: a dark shaft with glowing rim
    const st = new TH.Group();
    const pit = new TH.Mesh(new TH.BoxGeometry(0.8, 0.02, 0.8), new TH.MeshBasicMaterial({ color: 0x000000 })); pit.position.y = 0.01; st.add(pit);
    for (let i = 0; i < 3; i++) { const step = new TH.Mesh(new TH.BoxGeometry(0.8 - i * 0.18, 0.06, 0.2), V.mat('sandstone', { size: 0.6, color: 0x9a8b78 })); step.position.set(0, 0.02 - i * 0.001, -0.3 + i * 0.2); st.add(step); }
    const glow = new TH.PointLight(0xffa640, 3, 3, 2); glow.position.y = 0.5; st.add(glow); st.glow = glow;
    V.toWorld(stairs.x * T + T / 2, stairs.y * T + T / 2, 0, st.position); S.level.add(st); S.stairs = st;
    // shrines: real pot of glowing coals
    S.shrines = shrines.map((sh) => {
      const g = new TH.Group();
      const ped = new TH.Mesh(new TH.CylinderGeometry(0.25, 0.3, 0.45, 10), V.mat('sandstone', { size: 0.5, color: 0xa89a86 })); ped.position.y = 0.22; ped.castShadow = true; g.add(ped);
      const pot = V.model('coals', { size: 0.45 }); pot.root.position.y = 0.45; g.add(pot.root);
      const l = new TH.PointLight(0xff7a30, 4, 3.5, 2); l.position.y = 0.9; g.add(l); g.light = l;
      V.toWorld(sh.x * T + T / 2, sh.y * T + T / 2, 0, g.position); S.level.add(g); g.sh = sh;
      return g;
    });
    // decor: wall lanterns and skulls (deterministic per floor)
    const r = NKArcade.rng(floor * 131 + 7);
    let lanterns = 0;
    for (const [x, y] of S.wallTiles) {
      if (lanterns < 5 && at(x, y + 1) === 0 && r() < 0.08) {
        const ln = V.model('lantern', { height: 0.45 }); ln.root.position.set(0, 0.45, 0.62); const g = new TH.Group(); g.add(ln.root);
        const l = new TH.PointLight(0xffc27a, 3, 4, 2); l.position.set(0, 0.85, 0.75); g.add(l); g.light = l;
        V.toWorld(x * T + T / 2, y * T + T / 2, 0, g.position); S.level.add(g); lanterns++;
      }
    }
    for (const [x, y] of S.floorTiles) {
      if (r() < 0.035 && !(x === pl.x && y === pl.y) && !(x === stairs.x && y === stairs.y)) {
        const sk = V.model('skull', { size: 0.22 }); sk.root.rotation.y = r() * 6; sk.root.position.set((r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5);
        const g = new TH.Group(); g.add(sk.root); V.toWorld(x * T + T / 2, y * T + T / 2, 0, g.position); g.tile = [x, y]; S.level.add(g);
      }
    }
  }
  const MONMODEL = {
    rat: ['fox', 0.42, 0x7c6f64], bat: ['parrot', 0.35, 0x3b0764], goblin: ['xbot', 0.62, 0x65a30d], slime: [null], skeleton: ['xbot', 0.9, 0xf5f5f4],
    archer: ['xbot', 0.88, 0xfcd34d], orc: ['soldier', 1.1, 0x4d7c0f], wraith: ['xbot', 0.95, 0x93c5fd], mage: ['robot', 0.85, 0xa21caf], lich: ['skull', 1.0, null], dragon: ['robot', 1.7, 0xb91c1c],
  };
  function makeMon(m) {
    const [name, h, tint] = MONMODEL[m.k] || ['xbot', 0.9, null];
    const g = new TH.Group();
    if (!name) {
      const blob = new TH.Mesh(new TH.SphereGeometry(0.34, 28, 20), new TH.MeshPhysicalMaterial({ color: 0x4ade80, roughness: 0.08, transmission: 0.55, thickness: 0.6, clearcoat: 1, emissive: 0x14532d, emissiveIntensity: 0.4 }));
      blob.scale.y = 0.75; blob.position.y = 0.26; blob.castShadow = true; g.add(blob); g.blob = blob; return g;
    }
    const mm = V.model(name, name === 'skull' ? { size: h, center: true, cloneMat: true } : { height: h, cloneMat: !!tint });
    if (tint) mm.root.traverse((c) => { if (c.isMesh && c.material && c.material.color) c.material.color.lerp(new TH.Color(tint), 0.6); });
    if (m.k === 'wraith') mm.root.traverse((c) => { if (c.isMesh) { c.material.transparent = true; c.material.opacity = 0.55; c.material.emissive = new TH.Color(0x1e3a8a); c.material.emissiveIntensity = 0.8; } });
    if (name === 'skull') { mm.root.traverse((c) => { if (c.isMesh) { c.material.emissive = new TH.Color(0x7f1d1d); c.material.emissiveIntensity = 0.5; } }); mm.root.position.y = 0.9; g.float = mm.root; const l = new TH.PointLight(0xff2244, 5, 5, 2); l.position.y = 0.9; g.add(l); }
    if (m.k === 'dragon') { const l = new TH.PointLight(0xff5522, 6, 6, 2); l.position.y = 1.4; g.add(l); }
    const clip = mm.clips.find((c) => /idle|fly|walk/i.test(c.name)) || mm.clips[0];
    if (clip) { const a = mm.mixer.clipAction(clip); a.play(); a.time = Math.random() * clip.duration; }
    if (m.k === 'bat' || m.k === 'wraith') mm.root.position.y += 0.45;
    g.add(mm.root); g.m = mm;
    return g;
  }
  function makeItem(it) {
    const g = new TH.Group();
    if (it.type === 'gold') { const c = V.model('coin', { size: 0.35, center: true }); c.root.position.y = 0.25; g.add(c.root); g.spin = c.root; }
    else if (it.type === 'potion') { const b = V.model('bottle', { height: 0.38, cloneMat: true }); b.root.traverse((c) => { if (c.isMesh && c.material.color) c.material.color.lerp(new TH.Color(0xef4444), 0.6); }); g.add(b.root); g.spin = b.root; }
    else if (['blast', 'blink', 'mapsc'].includes(it.type)) {
      const col = { blast: 0xfb923c, blink: 0x38bdf8, mapsc: 0xa3e635 }[it.type];
      const sc2 = new TH.Mesh(new TH.CylinderGeometry(0.06, 0.06, 0.34, 12), new TH.MeshStandardMaterial({ color: 0xf3e6c4, roughness: 0.8 })); sc2.rotation.z = Math.PI / 2; sc2.position.y = 0.12; g.add(sc2);
      const band = new TH.Mesh(new TH.TorusGeometry(0.062, 0.012, 6, 16), new TH.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1 })); band.rotation.y = Math.PI / 2; band.position.y = 0.12; g.add(band); g.spin = g;
    } else if (it.type === 'weapon') {
      const blade = new TH.Mesh(new TH.BoxGeometry(0.05, 0.42, 0.015), V.mat('rust', { size: 0.3, color: 0xe5e7eb, metalness: 0.95, roughness: 0.2 })); blade.position.y = 0.38; g.add(blade);
      const guard = new TH.Mesh(new TH.BoxGeometry(0.18, 0.03, 0.04), new TH.MeshStandardMaterial({ color: 0xb45309, metalness: 0.8, roughness: 0.3 })); guard.position.y = 0.16; g.add(guard);
      const grip = new TH.Mesh(new TH.CylinderGeometry(0.02, 0.02, 0.12, 8), new TH.MeshStandardMaterial({ color: 0x3f2a1a })); grip.position.y = 0.09; g.add(grip); g.spin = g;
    } else if (it.type === 'armor') {
      const pl2 = new TH.Mesh(new TH.SphereGeometry(0.2, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), V.mat('rust', { size: 0.3, color: 0xc0c7d1, metalness: 0.9, roughness: 0.3 })); pl2.scale.set(1, 1.2, 0.6); pl2.rotation.x = -Math.PI / 2; pl2.position.y = 0.2; g.add(pl2); g.spin = g;
    } else if (it.type === 'trap') {
      for (let i = 0; i < 9; i++) { const sp = new TH.Mesh(new TH.ConeGeometry(0.04, 0.16, 6), new TH.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.9, roughness: 0.3 })); sp.position.set(((i % 3) - 1) * 0.22, 0.08, (((i / 3) | 0) - 1) * 0.22); g.add(sp); }
    }
    g.traverse((c) => { if (c.isMesh) c.castShadow = true; });
    return g;
  }

  function render(c, dt) {
    dt = dt || 1 / 60;
    if (!V || !S3) { c.fillStyle = '#9fb3c8'; c.font = '700 16px system-ui'; c.textAlign = 'center'; c.fillText('Lighting the torches…', W / 2, H / 2); return; }
    const now = performance.now() / 1000;
    if (!map) {
      // attract: hero standing in a pool of torch light inside a small crypt room
      if (!S3.attract) {
        const g = new TH.Group(), Mx = new TH.Matrix4();
        const cells = [];
        for (let y = -3; y <= 3; y++) for (let x = -4; x <= 4; x++) cells.push([x, y, Math.abs(x) === 4 || Math.abs(y) === 3]);
        const fl = new TH.InstancedMesh(S3.floors.geometry, S3.floors.material, cells.length), wl = new TH.InstancedMesh(S3.walls.geometry, S3.walls.material, cells.length);
        let nf = 0, nw = 0;
        for (const [x, y, wall] of cells) { if (wall && y < 3) { Mx.makeTranslation(x, 0.35, y); wl.setMatrixAt(nw++, Mx); } else { Mx.makeTranslation(x, -0.05, y); fl.setMatrixAt(nf++, Mx); } }
        fl.count = nf; wl.count = nw; fl.receiveShadow = wl.receiveShadow = wl.castShadow = true;
        g.add(fl, wl);
        for (const [x, z, r] of [[-2, -1, 0.5], [2.4, 1.2, 2], [1.5, -1.8, 4]]) { const sk = V.model('skull', { size: 0.24 }); sk.root.position.set(x, 0, z); sk.root.rotation.y = r; g.add(sk.root); }
        const pot = V.model('coals', { size: 0.5 }); pot.root.position.set(-2.5, 0, 1.4); g.add(pot.root);
        const pl2 = new TH.PointLight(0xff7a30, 4, 4, 2); pl2.position.set(-2.5, 0.8, 1.4); g.add(pl2);
        const ln = V.model('lantern', { height: 0.5 }); ln.root.position.set(1, 0.6, -2.38); g.add(ln.root);
        const pl3 = new TH.PointLight(0xffc27a, 3, 4, 2); pl3.position.set(1, 0.9, -2.2); g.add(pl3);
        V.toWorld(PX / 2, MH * T / 2, 0, g.position);
        S3.sc.add(g); S3.attract = g;
      }
      S3.attract.visible = true;
      V.setFrame(PX / 2, MH * T / 2, 9 * T, 6 * T);
      V.orbit(dt, 0.1);
      V.toWorld(PX / 2, MH * T / 2, 0, S3.hero.root.position);
      S3.torch.position.set(S3.hero.root.position.x + 0.4, 1.3, S3.hero.root.position.z + 0.4);
      S3.torch.intensity = 14 + Math.sin(now * 9) * 1.5;
      V.render(dt);
      return;
    }
    if (V.cam.yaw !== 0) V.setYaw(0);
    if (S3.attract) S3.attract.visible = false;
    if (builtFloor !== floor) buildLevel();
    const S = S3;
    // fog of war via per-instance brightness
    const C = S.col || (S.col = new TH.Color());
    const bright = (x, y) => (!seen[y][x] ? 0 : vis[y][x] ? 1 : 0.16);
    const M = S.m || (S.m = new TH.Matrix4());
    S.floorTiles.forEach(([x, y], i) => { const b = bright(x, y); C.setRGB(b, b, b); S.floors.setColorAt(i, C); S.floors.setMatrixAt(i, TW(x, y, b ? -0.05 : -50, M)); });
    S.wallTiles.forEach(([x, y], i) => { const b = bright(x, y); C.setRGB(b, b, b); S.walls.setColorAt(i, C); S.walls.setMatrixAt(i, TW(x, y, b ? 0.35 : -50, M)); });
    S.floors.instanceColor.needsUpdate = S.walls.instanceColor.needsUpdate = S.floors.instanceMatrix.needsUpdate = S.walls.instanceMatrix.needsUpdate = true;
    for (const ch of S.level.children) { if (ch.tile) ch.visible = vis[ch.tile[1]][ch.tile[0]]; }
    S.stairs.visible = seen[stairs.y][stairs.x]; S.stairs.glow.intensity = bossAlive ? 0 : 3 + Math.sin(now * 3);
    S.shrines.forEach((g) => { g.visible = seen[g.sh.y][g.sh.x]; g.light.intensity = g.sh.used ? 0.3 : 4 + Math.sin(now * 7) * 0.6; });
    // hero + torch
    const hx = (pl.rx != null ? pl.rx : pl.x) * T + T / 2, hy = (pl.ry != null ? pl.ry : pl.y) * T + T / 2;
    S.hero.root.visible = !dead;
    const hp = V.toWorld(hx, hy, 0);
    const moving = S.hero.root.position.distanceTo(hp) > 0.02;
    if (moving) { const dx = hp.x - S.hero.root.position.x, dz = hp.z - S.hero.root.position.z; S.hero.root.rotation.y = Math.atan2(dx, dz); }
    S.hero.root.position.copy(hp);
    S.hero.play(moving ? 'Run' : 'Idle', 0.15);
    const flick = 1 + Math.sin(now * 9) * 0.06 + Math.sin(now * 23) * 0.04;
    S.torch.position.set(hp.x + 0.2, 1.6, hp.z + 0.2); S.torch.intensity = 12 * flick;
    S.flame.position.copy(S.torch.position).add(new TH.Vector3(0, -0.15, 0));
    // camera follows the hero, framing a window of the crypt (panel sits on the right)
    const port = portrait();
    const fx = port ? hx : hx + 2.5 * T, fy = port ? hy + 2.2 * T : hy;
    S.camX = S.camX == null ? fx : S.camX + (fx - S.camX) * Math.min(1, dt * 4);
    S.camY = S.camY == null ? fy : S.camY + (fy - S.camY) * Math.min(1, dt * 4);
    Object.assign(V.frame, port ? { x: S.camX, y: S.camY, w: 9 * T, h: 15 * T } : { x: S.camX, y: S.camY, w: 17 * T, h: 12 * T });
    // monsters
    const seenM = new Set();
    for (const m of mons) {
      let g = S.mons.get(m);
      if (!g) { g = makeMon(m); S.sc.add(g); S.mons.set(m, g); }
      seenM.add(m);
      g.visible = vis[m.y][m.x];
      const mx = (m.rx != null ? m.rx : m.x) * T + T / 2, my = (m.ry != null ? m.ry : m.y) * T + T / 2;
      V.toWorld(mx, my, 0, g.position);
      g.rotation.y = Math.atan2(hx - mx, hy - my);
      if (g.float) g.float.position.y = 0.9 + Math.sin(now * 2) * 0.1;
      if (g.blob) { g.blob.scale.set(1 + Math.sin(now * 4 + m.x) * 0.08, 0.75 - Math.sin(now * 4 + m.x) * 0.08, 1 + Math.sin(now * 4 + m.x) * 0.08); }
      g.scale.setScalar((m.flash > 0 ? 1.15 : 1));
    }
    for (const [m, g] of S.mons) if (!seenM.has(m)) { S.sc.remove(g); g.m && g.m.dispose(); S.mons.delete(m); }
    // items
    const seenI = new Set();
    for (const it of items) {
      let g = S.items.get(it);
      if (!g) { g = makeItem(it); S.sc.add(g); S.items.set(it, g); V.toWorld(it.x * T + T / 2, it.y * T + T / 2, 0, g.position); }
      seenI.add(it);
      g.visible = vis[it.y][it.x] && !it.hidden;
      if (g.spin) g.spin.rotation.y = now * 1.5 + it.x;
    }
    for (const [it, g] of S.items) if (!seenI.has(it)) { S.sc.remove(g); S.items.delete(it); }
    // projectiles as glowing motes
    V.extraParticles = projectiles.map((p) => { const x = p.x + (p.tx - p.x) * p.t, y = p.y + (p.ty - p.y) * p.t; const w3 = V.toWorld(x, y, 0.6); return { x: w3.x, y: w3.y, z: w3.z, color: p.col, size: 0.5, a: 1 }; });
    V.syncParticles(0.5);
    V.render(dt);

    // ── overlay: HP bars, sleep marks, floaters, side panel ──
    for (const m of mons) {
      if (!vis[m.y][m.x]) continue;
      const mx = (m.rx != null ? m.rx : m.x) * T + T / 2, my = (m.ry != null ? m.ry : m.y) * T + T / 2;
      const p = V.project(mx, my, m.boss ? 2.0 : 1.15);
      if (!port && p.x > PX) continue;
      if (m.hp < m.max) { c.fillStyle = '#000b'; c.fillRect(p.x - 14, p.y, 28, 4); c.fillStyle = '#f43f5e'; c.fillRect(p.x - 14, p.y, 28 * m.hp / m.max, 4); }
      if (!m.awake) { c.fillStyle = 'rgba(203,213,225,.9)'; c.font = '800 12px system-ui'; c.textAlign = 'center'; c.fillText('z', p.x + 10, p.y - 4 - (now * 6 % 6)); }
    }
    V.drawFloaters(c, 1.2);
    mobilePanel();
    if (port) return;
    const pg = c.createLinearGradient(PX, 0, W, 0); pg.addColorStop(0, 'rgba(18,15,22,.92)'); pg.addColorStop(1, 'rgba(11,9,14,.96)');
    c.fillStyle = pg; NKArcade.roundRect(c, PX, 0, W - PX, H, 10); c.fill();
    c.fillStyle = '#78350f'; c.fillRect(PX, 0, 2, H);
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.drawImage(sprImg('hero'), PX + 12, 8, 48, 48);
    c.fillStyle = '#f59e0b'; c.font = '900 20px system-ui'; c.fillText(`Floor ${floor}`, PX + 66, 32);
    c.fillStyle = 'rgba(255,255,255,.55)'; c.font = '12px system-ui'; c.fillText(`Level ${pl.lvl} delver · turn ${turn}`, PX + 66, 50);
    const bar = (y, label, v, max, c1, c2) => {
      c.fillStyle = 'rgba(255,255,255,.65)'; c.font = '700 11px system-ui'; c.fillText(`${label}  ${Math.max(0, Math.floor(v))}/${max}`, PX + 16, y);
      c.fillStyle = 'rgba(255,255,255,.08)'; NKArcade.roundRect(c, PX + 16, y + 5, 228, 10, 5); c.fill();
      const gr = c.createLinearGradient(PX + 16, 0, PX + 244, 0); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
      c.fillStyle = gr; NKArcade.roundRect(c, PX + 16, y + 5, Math.max(0.01, 228 * Math.max(0, v) / max), 10, 5); c.fill();
    };
    bar(80, 'HP', pl.hp, pl.max, pl.hp / pl.max < 0.3 ? '#9f1239' : '#15803d', pl.hp / pl.max < 0.3 ? '#f43f5e' : '#4ade80');
    bar(112, 'XP', pl.xp, pl.next, '#6d28d9', '#c084fc');
    const rows = [['ATK', pl.atk, '#fb923c'], ['DEF', pl.def, '#38bdf8'], ['Gold', pl.gold, '#fde047'], ['Kills', kills, '#a3e635']];
    rows.forEach(([k, v2, col], i) => {
      const x = PX + 16 + (i % 2) * 116, y = 150 + Math.floor(i / 2) * 44;
      c.fillStyle = 'rgba(255,255,255,.05)'; NKArcade.roundRect(c, x, y, 110, 38, 8); c.fill();
      c.fillStyle = 'rgba(255,255,255,.5)'; c.font = '700 10px system-ui'; c.fillText(k, x + 8, y + 14);
      c.fillStyle = col; c.font = '900 17px system-ui'; c.fillText(String(v2), x + 8, y + 32);
    });
    c.drawImage(itemSprite('weapon'), PX + 12, 240, 24, 24); c.drawImage(itemSprite('armor'), PX + 12, 262, 24, 24);
    c.fillStyle = 'rgba(255,255,255,.75)'; c.font = '12px system-ui';
    c.fillText(pl.weapon, PX + 40, 256); c.fillText(pl.armor, PX + 40, 278);
    c.fillStyle = 'rgba(255,255,255,.4)'; c.font = '700 10px system-ui'; c.fillText('ITEMS (tap or press key)', PX + 16, 326);
    for (const b of BTNS) {
      const bg = c.createLinearGradient(0, b.y, 0, b.y + b.h); bg.addColorStop(0, 'rgba(255,255,255,.08)'); bg.addColorStop(1, 'rgba(255,255,255,.02)');
      c.fillStyle = bg; NKArcade.roundRect(c, b.x, b.y, b.w, b.h, 7); c.fill();
      c.strokeStyle = b.col; c.globalAlpha = 0.55; c.stroke(); c.globalAlpha = 1;
      c.fillStyle = b.col; c.font = '800 12px system-ui'; c.textAlign = 'center'; c.fillText(b.label(), b.x + b.w / 2, b.y + 19); c.textAlign = 'left';
    }
    c.fillStyle = 'rgba(255,255,255,.4)'; c.font = '700 10px system-ui'; c.fillText('LOG', PX + 16, 466);
    log.forEach((l, i) => {
      c.globalAlpha = 1 - i * 0.14; c.fillStyle = l.col; c.font = '11.5px system-ui';
      let msg = l.msg; while (c.measureText(msg).width > 232 && msg.length > 4) msg = msg.slice(0, -2);
      c.fillText(msg + (msg !== l.msg ? '…' : ''), PX + 16, 484 + i * 18);
    });
    c.globalAlpha = 1;
    c.fillStyle = 'rgba(255,255,255,.5)'; c.font = '12px system-ui'; c.textAlign = 'left';
    c.fillText('Walk into monsters to fight · ✦ shrine = blessing · glowing stairs = next floor · arrows / WASD / tap', 12, H - 12);
  }

  // score so far counts even if you quit mid-run (Hub, menu, restart, closing the tab)
  A.liveScore = () => (pl ? { score: floor * 500 + kills * 20 + pl.gold * 2 + pl.lvl * 100, text: `Floor ${floor} · Lv ${pl.lvl} · quit` } : { score: 0 });
  A.run(update, render);
})();
