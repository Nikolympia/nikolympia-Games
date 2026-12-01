/* Crypt Delver — turn-based roguelike: procedural floors, fog of war, 9 monsters, loot, spells, shrines, bosses every 5 floors. */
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
    lich: { n: 'LICH LORD', ch: 'L', col: '#f43f5e', hp: 90, atk: 13, def: 5, xp: 150, min: 99, ranged: 6, boss: true },
    dragon: { n: 'ELDER DRAGON', ch: 'D', col: '#ef4444', hp: 160, atk: 18, def: 7, xp: 300, min: 99, ranged: 4, boss: true },
  };
  const A = NKArcade.create({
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
    const pool = Object.entries(MONS).filter(([, m]) => m.min <= floor);
    const nMon = 4 + Math.floor(floor * 1.3);
    for (let i = 0; i < nMon; i++) {
      const r = rooms[1 + rnd(rooms.length - 1)] || last;
      const [k] = pool[Math.max(0, pool.length - 1 - rnd(Math.min(pool.length, 4)))];
      spawnMon(k, r.x + rnd(r.w), r.y + rnd(r.h));
    }
    const nItem = 4 + rnd(4);
    for (let i = 0; i < nItem; i++) {
      const r = rooms[rnd(rooms.length)];
      const x = r.x + rnd(r.w), y = r.y + rnd(r.h);
      if (x === pl.x && y === pl.y) continue;
      const roll = Math.random();
      let type = 'gold';
      if (roll < 0.22) type = 'potion'; else if (roll < 0.32) type = 'blast'; else if (roll < 0.4) type = 'blink'; else if (roll < 0.45) type = 'mapsc';
      else if (roll < 0.53) type = 'weapon'; else if (roll < 0.61) type = 'armor'; else if (roll < 0.72) type = 'trap';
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
    const d = MONS[k], s = 1 + (floor - 1) * 0.12;
    const m = { k, ...d, x, y, hp: Math.round(d.hp * s), max: Math.round(d.hp * s), atk: Math.round(d.atk * s), def: d.def + Math.floor(floor / 6), awake: !!d.boss, tick: 0, flash: 0 };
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
      else if (it.type === 'trap') { const d = 3 + floor; pl.hp -= d; say(`A spike trap! -${d} HP`, '#f87171'); A.sfx('hurt'); A.shake(6); F.add(cx, cy, '-' + d, '#f87171'); if (pl.hp <= 0) die('a spike trap'); }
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
    pl.hp = Math.min(pl.max, pl.hp + Math.ceil(pl.max * 0.2));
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
  A.onTap = function (x, y) {
    // side panel buttons
    for (const b of BTNS) if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) { b.fn(); return; }
    if (x > PX) return;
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

  function update(dt) {
    for (const m of mons || []) if (m.flash > 0) m.flash -= dt;
    for (let i = projectiles.length - 1; i >= 0; i--) { projectiles[i].t += dt * 4; if (projectiles[i].t >= 1) projectiles.splice(i, 1); }
    A.hud(`<span class="nk-h"><span>Floor</span><b>${floor}</b></span><span class="nk-h"><span>HP</span><b>${Math.max(0, pl.hp)}/${pl.max}</b></span><span class="nk-h"><span>Lv</span><b>${pl.lvl}</b></span><span class="nk-h"><span>Gold</span><b>${pl.gold}</b></span>`);
  }

  const ITEM_G = { gold: ['$', '#fde047'], potion: ['!', '#f87171'], blast: ['?', '#fb923c'], blink: ['?', '#38bdf8'], mapsc: ['?', '#a3e635'], weapon: ['/', '#e879f9'], armor: [']', '#38bdf8'], trap: ['^', '#f87171'] };
  function render(c) {
    c.fillStyle = '#07060a'; c.fillRect(0, 0, W, H);
    if (!map) { NKArcade.glowText(c, 'CRYPT DELVER', W / 2, H / 2, 60, '#f59e0b'); return; }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      if (!seen[y][x]) continue;
      const v = vis[y][x];
      if (map[y][x] === 1) {
        if (!neighborsFloor(x, y)) continue;
        c.fillStyle = v ? '#3b3443' : '#1d1a22'; c.fillRect(x * T, y * T, T, T);
        c.fillStyle = v ? '#4a4254' : '#231f29'; c.fillRect(x * T, y * T, T, 6);
      } else {
        c.fillStyle = v ? ((x + y) % 2 ? '#1c1820' : '#1f1a24') : '#0f0d12'; c.fillRect(x * T, y * T, T, T);
      }
    }
    // stairs, shrines, items
    if (seen[stairs.y][stairs.x]) { c.fillStyle = bossAlive ? '#7f1d1d' : '#f59e0b'; c.font = '900 22px system-ui'; c.fillText('▼', stairs.x * T + T / 2, stairs.y * T + T / 2 + 1); }
    for (const s of shrines) if (seen[s.y][s.x]) { c.fillStyle = s.used ? '#57534e' : '#fde047'; c.font = '900 20px system-ui'; c.fillText('✦', s.x * T + T / 2, s.y * T + T / 2); }
    for (const it of items) {
      if (!vis[it.y][it.x] || it.hidden) continue;
      const [ch, col] = ITEM_G[it.type];
      c.fillStyle = col; c.font = '900 20px monospace'; c.fillText(ch, it.x * T + T / 2, it.y * T + T / 2 + 1);
    }
    for (const m of mons) {
      if (!vis[m.y][m.x]) continue;
      const cx = m.x * T + T / 2, cy = m.y * T + T / 2;
      if (m.boss) { c.fillStyle = 'rgba(244,63,94,.18)'; c.beginPath(); c.arc(cx, cy, 18 + Math.sin(A.time * 4) * 2, 0, 7); c.fill(); }
      c.fillStyle = m.flash > 0 ? '#fff' : m.col; c.font = `900 ${m.boss ? 26 : 22}px monospace`;
      c.fillText(m.ch, cx, cy + 1);
      if (m.hp < m.max) { c.fillStyle = '#000a'; c.fillRect(m.x * T + 3, m.y * T + 1, T - 6, 3); c.fillStyle = '#f43f5e'; c.fillRect(m.x * T + 3, m.y * T + 1, (T - 6) * m.hp / m.max, 3); }
      if (!m.awake) { c.fillStyle = '#94a3b8'; c.font = '10px system-ui'; c.fillText('z', cx + 10, cy - 10); }
    }
    for (const p of projectiles) { c.fillStyle = p.col; c.beginPath(); c.arc(p.x + (p.tx - p.x) * p.t, p.y + (p.ty - p.y) * p.t, 4, 0, 7); c.fill(); }
    if (!dead) {
      const cx = pl.x * T + T / 2, cy = pl.y * T + T / 2;
      const glow = c.createRadialGradient(cx, cy, 4, cx, cy, 120);
      glow.addColorStop(0, 'rgba(245,158,11,.12)'); glow.addColorStop(1, 'transparent');
      c.fillStyle = glow; c.fillRect(cx - 120, cy - 120, 240, 240);
      c.fillStyle = '#fbbf24'; c.font = '900 24px monospace'; c.fillText('@', cx, cy + 1);
    }
    P.draw(c); F.draw(c);

    // side panel
    c.fillStyle = '#0d0b12'; c.fillRect(PX, 0, W - PX, H);
    c.fillStyle = 'rgba(255,255,255,.07)'; c.fillRect(PX, 0, 1, H);
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.fillStyle = '#f59e0b'; c.font = '900 20px system-ui'; c.fillText(`Floor ${floor}`, PX + 16, 32);
    c.fillStyle = 'rgba(255,255,255,.55)'; c.font = '12px system-ui'; c.fillText(`Level ${pl.lvl} delver · turn ${turn}`, PX + 16, 52);
    const bar = (y, label, v, max, col) => {
      c.fillStyle = 'rgba(255,255,255,.6)'; c.font = '700 11px system-ui'; c.fillText(`${label}  ${Math.max(0, Math.floor(v))}/${max}`, PX + 16, y);
      c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(PX + 16, y + 5, 228, 9);
      c.fillStyle = col; c.fillRect(PX + 16, y + 5, 228 * Math.max(0, v) / max, 9);
    };
    bar(80, 'HP', pl.hp, pl.max, pl.hp / pl.max < 0.3 ? '#f43f5e' : '#22c55e');
    bar(112, 'XP', pl.xp, pl.next, '#a78bfa');
    const rows = [['ATK', pl.atk, '#fb923c'], ['DEF', pl.def, '#38bdf8'], ['Gold', pl.gold, '#fde047'], ['Kills', kills, '#a3e635']];
    rows.forEach(([k, v, col], i) => {
      const x = PX + 16 + (i % 2) * 116, y = 150 + Math.floor(i / 2) * 44;
      c.fillStyle = 'rgba(255,255,255,.05)'; c.fillRect(x, y, 110, 38);
      c.fillStyle = 'rgba(255,255,255,.5)'; c.font = '700 10px system-ui'; c.fillText(k, x + 8, y + 14);
      c.fillStyle = col; c.font = '900 17px system-ui'; c.fillText(String(v), x + 8, y + 32);
    });
    c.fillStyle = 'rgba(255,255,255,.65)'; c.font = '12px system-ui';
    c.fillText(`⚔ ${pl.weapon}`, PX + 16, 258);
    c.fillText(`🛡 ${pl.armor}`, PX + 16, 278);
    c.fillStyle = 'rgba(255,255,255,.4)'; c.font = '700 10px system-ui'; c.fillText('ITEMS (tap or press key)', PX + 16, 326);
    for (const b of BTNS) {
      c.fillStyle = 'rgba(255,255,255,.06)'; NKArcade.roundRect(c, b.x, b.y, b.w, b.h, 7); c.fill();
      c.strokeStyle = b.col; c.globalAlpha = 0.5; c.stroke(); c.globalAlpha = 1;
      c.fillStyle = b.col; c.font = '800 12px system-ui'; c.textAlign = 'center'; c.fillText(b.label(), b.x + b.w / 2, b.y + 19); c.textAlign = 'left';
    }
    // log
    c.fillStyle = 'rgba(255,255,255,.4)'; c.font = '700 10px system-ui'; c.fillText('LOG', PX + 16, 466);
    log.forEach((l, i) => {
      c.globalAlpha = 1 - i * 0.14; c.fillStyle = l.col; c.font = '11.5px system-ui';
      let msg = l.msg; while (c.measureText(msg).width > 232 && msg.length > 4) msg = msg.slice(0, -2);
      c.fillText(msg + (msg !== l.msg ? '…' : ''), PX + 16, 484 + i * 18);
    });
    c.globalAlpha = 1;
    // bottom legend under map
    c.fillStyle = '#0d0b12'; c.fillRect(0, MH * T, PX, H - MH * T);
    c.fillStyle = 'rgba(255,255,255,.45)'; c.font = '12px system-ui';
    c.fillText('@ you   ▼ stairs   ✦ shrine   $ gold   ! potion   ? scroll   / weapon   ] armor   ^ trap', 14, MH * T + 30);
    c.fillText('Walk into monsters to fight. Lowercase = weak, UPPERCASE = dangerous. z = asleep.', 14, MH * T + 56);
    c.fillStyle = '#f59e0b'; c.fillText('Tap a direction / swipe on mobile', 14, MH * T + 78);
  }

  A.run(update, render);
})();
