/* Fusion 2048 — sliding merge puzzle with animations, undo, hammer/swap powers, combo bonus, 3 modes. */
(function () {
  'use strict';
  const W = 560, H = 700;
  const A = NKArcade.create({
    id: 'fusion-2048',
    collection: 'fusion_2048_leaderboard',
    title: 'Fusion 2048',
    tagline: 'Slide, merge, fuse. Earn hammers and swaps, chain combos, chase the 2048 tile — and beyond.',
    width: W, height: H,
    accent: '#fbbf24', accent2: '#fb7185',
    unit: (s) => Number(s).toLocaleString() + ' pts',
    xpFromScore: (s) => s / 200,
    noAutoPause: true,
    controls: 'Arrows / WASD / swipe to slide · U = undo · H = hammer · X = swap',
    modes: [
      { id: 'classic', name: 'Classic 4×4', desc: 'The original. Endless.' },
      { id: 'mega', name: 'Mega 5×5', desc: 'Bigger board, bigger numbers.' },
      { id: 'rush', name: 'Rush 3:00', desc: 'Timed. Combos add +5 s.' },
    ],
    howTo: [
      'Slide all tiles in one direction. Two equal tiles <b>fuse</b> into their sum.',
      'Making <b>2+ merges in one move</b> is a combo: bonus points (and +5 s in Rush).',
      'You have <b>3 undos</b>. Reaching 128 / 512 / 2048 grants a <b>Hammer</b> (smash a tile) or <b>Swap</b> (swap two tiles).',
      'To use a power, press its button (or H / X), then click the tile(s).',
      'Game ends when no moves remain (or time runs out in Rush).',
    ],
    achievements: [
      { id: 't256', name: '256', desc: 'Make a 256 tile.' },
      { id: 't512', name: '512', desc: 'Make a 512 tile.' },
      { id: 't1024', name: '1024', desc: 'Make a 1024 tile.' },
      { id: 't2048', name: '2048!', desc: 'Make the 2048 tile.' },
      { id: 't4096', name: 'Beyond', desc: 'Make a 4096 tile.' },
      { id: 'combo4', name: 'Quad Fusion', desc: '4 merges in one move.' },
      { id: 'mega', name: 'Mega Mind', desc: 'Score 20,000 in Mega 5×5.' },
      { id: 'rush', name: 'Rush Hour', desc: 'Score 8,000 in Rush.' },
      { id: 'nounso', name: 'No Take-backs', desc: 'Reach 1024 without undo.' },
      { id: 'veteran', name: 'Veteran', desc: 'Play 10 runs.' },
    ],
  });
  const { particles: P, floaters: F } = A;

  const COL = {
    2: ['#1f2937', '#e5e7eb'], 4: ['#334155', '#e5e7eb'], 8: ['#f97316', '#fff'], 16: ['#ea580c', '#fff'], 32: ['#ef4444', '#fff'], 64: ['#dc2626', '#fff'],
    128: ['#eab308', '#1a1000'], 256: ['#facc15', '#1a1000'], 512: ['#84cc16', '#0a1400'], 1024: ['#22d3ee', '#001418'], 2048: ['#a855f7', '#fff'],
    4096: ['#ec4899', '#fff'], 8192: ['#f43f5e', '#fff'],
  };
  function tileCol(v) { return COL[v] || ['#fde047', '#000']; }

  let N, grid, tiles, nextId, score, moves, undos, history, hammer, swap, tool, swapFirst, timeLeft, alive, maxTile, usedUndo, animT, comboText;
  const BOARD = { x: 30, y: 150, s: 500 };

  A.onStart = function (mode) {
    N = mode === 'mega' ? 5 : 4;
    grid = Array.from({ length: N }, () => Array(N).fill(null));
    tiles = []; nextId = 1; score = 0; moves = 0; undos = 3; history = []; hammer = 0; swap = 0; tool = null; swapFirst = null;
    timeLeft = mode === 'rush' ? 180 : Infinity; alive = true; maxTile = 2; usedUndo = false; animT = 0;
    addRandom(); addRandom();
  };

  function cellPos(x, y) {
    const gap = 12, cs = (BOARD.s - gap * (N + 1)) / N;
    return { x: BOARD.x + gap + x * (cs + gap), y: BOARD.y + gap + y * (cs + gap), s: cs };
  }
  function addRandom() {
    const empty = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!grid[y][x]) empty.push([x, y]);
    if (!empty.length) return;
    const [x, y] = empty[(Math.random() * empty.length) | 0];
    const t = { id: nextId++, v: Math.random() < 0.9 ? 2 : 4, x, y, px: x, py: y, born: 0, pop: 0 };
    grid[y][x] = t; tiles.push(t);
  }
  function snapshot() {
    return { g: grid.map((r) => r.map((t) => (t ? t.v : 0))), score, hammer, swap, maxTile };
  }
  function restore(s) {
    tiles = []; grid = Array.from({ length: N }, () => Array(N).fill(null));
    s.g.forEach((r, y) => r.forEach((v, x) => { if (v) { const t = { id: nextId++, v, x, y, px: x, py: y, born: 1, pop: 0 }; grid[y][x] = t; tiles.push(t); } }));
    score = s.score; hammer = s.hammer; swap = s.swap; maxTile = s.maxTile;
  }

  function move(dir) {
    if (!alive) return;
    // Never drop input: finish any running animation instantly.
    if (animT > 0) { animT = 0; tiles = tiles.filter((t) => !t.dying); tiles.forEach((t) => { t.px = t.x; t.py = t.y; }); }
    tool = null; swapFirst = null;
    const snap = snapshot();
    const dx = dir === 'left' ? -1 : dir === 'right' ? 1 : 0, dy = dir === 'up' ? -1 : dir === 'down' ? 1 : 0;
    const xs = [...Array(N).keys()], ys = [...Array(N).keys()];
    if (dx > 0) xs.reverse(); if (dy > 0) ys.reverse();
    let moved = false, merges = 0, gained = 0;
    tiles.forEach((t) => { t.px = t.x; t.py = t.y; t.merged = false; });
    const removed = [];
    for (const y of ys) for (const x of xs) {
      const t = grid[y][x];
      if (!t) continue;
      let cx = x, cy = y;
      while (true) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) break;
        const o = grid[ny][nx];
        if (!o) { grid[cy][cx] = null; grid[ny][nx] = t; cx = nx; cy = ny; moved = true; continue; }
        if (o.v === t.v && !o.merged && !t.merged) {
          grid[cy][cx] = null;
          o.v *= 2; o.merged = true; o.pop = 0.18;
          t.x = nx; t.y = ny; t.dying = true; removed.push(t);
          gained += o.v; merges++; moved = true;
          if (o.v > maxTile) maxTile = o.v;
          const p = cellPos(nx, ny);
          P.emit(p.x + p.s / 2, p.y + p.s / 2, { n: 10 + Math.log2(o.v), color: [tileCol(o.v)[0], '#fff'], speed: 180, life: 0.5 });
          cx = -1; break;
        }
        break;
      }
      if (cx >= 0) { t.x = cx; t.y = cy; }
    }
    if (!moved) return;
    history.push(snap); if (history.length > 10) history.shift();
    moves++;
    animT = 0.11;
    let bonus = 0;
    if (merges >= 2) {
      bonus = Math.round(gained * 0.25 * (merges - 1));
      comboText = { t: 1, txt: `${merges}× FUSION +${bonus}` };
      if (A.mode === 'rush') { timeLeft += 5; F.add(W / 2, 120, '+5s', '#4ade80', 18); }
      if (merges >= 4) A.unlock('combo4');
    }
    score += gained + bonus;
    if (gained) A.sfx(merges >= 2 ? 'line' : 'merge'); else A.sfx('step');
    // milestones
    [[128, 'hammer'], [512, 'swap'], [1024, 'hammer'], [2048, 'swap'], [4096, 'hammer']].forEach(([v, k]) => {
      if (maxTile >= v && !milestones[v]) { milestones[v] = true; if (k === 'hammer') hammer++; else swap++; A.toast(`🎁 ${v} reached — +1 ${k === 'hammer' ? '🔨 Hammer' : '🔄 Swap'}`); A.sfx('power'); }
    });
    if (maxTile >= 256) A.unlock('t256'); if (maxTile >= 512) A.unlock('t512'); if (maxTile >= 1024) { A.unlock('t1024'); if (!usedUndo) A.unlock('nounso'); }
    if (maxTile >= 2048) A.unlock('t2048'); if (maxTile >= 4096) A.unlock('t4096');
    addRandom();
    if (!canMove()) setTimeout(() => end(), 400);
  }
  let milestones = {};
  const _start = A.onStart;
  A.onStart = function (m) { milestones = {}; _start(m); };

  function canMove() {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const t = grid[y][x];
      if (!t) return true;
      if (x + 1 < N && grid[y][x + 1] && grid[y][x + 1].v === t.v) return true;
      if (y + 1 < N && grid[y + 1][x] && grid[y + 1][x].v === t.v) return true;
    }
    return hammer > 0 || swap > 0 || undos > 0;
  }
  function stuckNoPowers() {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const t = grid[y][x];
      if (!t) return false;
      if (x + 1 < N && grid[y][x + 1] && grid[y][x + 1].v === t.v) return false;
      if (y + 1 < N && grid[y + 1][x] && grid[y + 1][x].v === t.v) return false;
    }
    return true;
  }
  function end(timeUp) {
    if (!alive) return;
    alive = false;
    if (A.mode === 'mega' && score >= 20000) A.unlock('mega');
    if (A.mode === 'rush' && score >= 8000) A.unlock('rush');
    A.gameOver({
      score, title: timeUp ? "Time's up!" : 'No moves left',
      text: `Max ${maxTile} · ${A.mode}`,
      stats: [['Max tile', maxTile], ['Moves', moves], ['Mode', A.mode], ['Undos left', undos]],
    });
  }
  function undo() {
    if (!alive || !undos || !history.length) return;
    undos--; usedUndo = true;
    restore(history.pop());
    A.sfx('select');
  }
  function useTool(t) {
    if (!alive) return;
    if (t === 'hammer' && hammer > 0) { tool = tool === 'hammer' ? null : 'hammer'; swapFirst = null; A.sfx('click'); }
    if (t === 'swap' && swap > 0) { tool = tool === 'swap' ? null : 'swap'; swapFirst = null; A.sfx('click'); }
  }
  function clickTile(x, y) {
    const t = grid[y][x];
    if (!t || !tool) return;
    if (tool === 'hammer') {
      grid[y][x] = null; tiles = tiles.filter((o) => o !== t);
      hammer--; tool = null;
      const p = cellPos(x, y);
      P.emit(p.x + p.s / 2, p.y + p.s / 2, { n: 30, color: [tileCol(t.v)[0], '#fff'], speed: 260 });
      A.sfx('explode'); A.shake(8);
      if (!tiles.length) addRandom();
    } else if (tool === 'swap') {
      if (!swapFirst) { swapFirst = { x, y }; A.sfx('click'); return; }
      const a = grid[swapFirst.y][swapFirst.x];
      if (a && a !== t) {
        grid[y][x] = a; grid[swapFirst.y][swapFirst.x] = t;
        a.px = a.x; a.py = a.y; t.px = t.x; t.py = t.y;
        [a.x, a.y, t.x, t.y] = [x, y, swapFirst.x, swapFirst.y];
        animT = 0.12; swap--; A.sfx('merge');
      }
      tool = null; swapFirst = null;
    }
  }

  // buttons in canvas
  const BTN = [
    { id: 'undo', label: () => `↶ Undo (${undos})`, x: 30, y: 668 - 0, w: 155 },
    { id: 'hammer', label: () => `🔨 Hammer (${hammer})`, x: 202, y: 668, w: 155 },
    { id: 'swap', label: () => `🔄 Swap (${swap})`, x: 374, y: 668, w: 156 },
  ];
  const ENDBTN = { x: W / 2 - 80, y: BOARD.y + BOARD.s / 2 + 22, w: 160, h: 40 };
  A.onTap = function (x, y) {
    if (alive && stuckNoPowers() && x > ENDBTN.x && x < ENDBTN.x + ENDBTN.w && y > ENDBTN.y && y < ENDBTN.y + ENDBTN.h) { end(); return; }
    for (const b of BTN) if (x > b.x && x < b.x + b.w && y > b.y - 22 && y < b.y + 20) { if (b.id === 'undo') undo(); else useTool(b.id); return; }
    for (let gy = 0; gy < N; gy++) for (let gx = 0; gx < N; gx++) {
      const p = cellPos(gx, gy);
      if (x > p.x && x < p.x + p.s && y > p.y && y < p.y + p.s) { clickTile(gx, gy); return; }
    }
  };
  A.onSwipe = (d) => move(d);
  A.tapOnDown = true;
  A.onKey = function (k) {
    if (k === 'ArrowUp' || k === 'w') move('up');
    else if (k === 'ArrowDown' || k === 's') move('down');
    else if (k === 'ArrowLeft' || k === 'a') move('left');
    else if (k === 'ArrowRight' || k === 'd') move('right');
    else if (k === 'u' || k === 'z') undo();
    else if (k === 'h') useTool('hammer');
    else if (k === 'x') useTool('swap');
    else if (k === 'e' && stuckNoPowers()) end();
  };

  function update(dt) {
    if (animT > 0) { animT -= dt; if (animT <= 0) { animT = 0; tiles = tiles.filter((t) => !t.dying); } }
    for (const t of tiles) { if (t.born < 1) t.born = Math.min(1, t.born + dt * 7); if (t.pop > 0) t.pop -= dt; }
    if (comboText) { comboText.t -= dt; if (comboText.t <= 0) comboText = null; }
    if (alive && A.mode === 'rush') { timeLeft -= dt; if (timeLeft <= 0) { timeLeft = 0; end(true); } }
    if (alive && stuckNoPowers() && !hammer && !swap && !undos) end();
    A.hud(`<span class="nk-h"><span>Score</span><b>${score.toLocaleString()}</b></span><span class="nk-h"><span>Max</span><b>${maxTile}</b></span>${A.mode === 'rush' ? `<span class="nk-h"><span>Time</span><b>${Math.floor(timeLeft / 60)}:${String(Math.floor(timeLeft % 60)).padStart(2, '0')}</b></span>` : ''}`);
  }

  function tileSprite(v, size) {
    const s = Math.round(size);
    return NKArcade.sprite('t' + v + '_' + s, s, s, (g) => {
      const [bg, fg] = tileCol(v);
      const gr = g.createLinearGradient(0, 0, 0, s);
      gr.addColorStop(0, NKArcade.shade(bg, 0.25)); gr.addColorStop(0.55, bg); gr.addColorStop(1, NKArcade.shade(bg, -0.3));
      g.fillStyle = gr; NKArcade.roundRect(g, 0, 0, s, s, 12); g.fill();
      const gl = g.createLinearGradient(0, 0, 0, s * 0.5); gl.addColorStop(0, 'rgba(255,255,255,.35)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gl; NKArcade.roundRect(g, 4, 3, s - 8, s * 0.45, 10); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2; NKArcade.roundRect(g, 1, 1, s - 2, s - 2, 12); g.stroke();
      const digits = String(v).length;
      g.font = `900 ${Math.min(s * 0.46, s * 1.55 / digits)}px system-ui,Segoe UI,sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillText(v, s / 2 + 1.5, s / 2 + 3.5);
      g.fillStyle = fg; g.fillText(v, s / 2, s / 2 + 2);
    });
  }
  function background(g, w, h) {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#1a1022'); gr.addColorStop(0.5, '#0f1320'); gr.addColorStop(1, '#1a1410');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const r = NKArcade.rng(4);
    for (let i = 0; i < 18; i++) {
      const x = r() * w, y = r() * h, s = 30 + r() * 60;
      g.save(); g.translate(x, y); g.rotate(r() * 0.6 - 0.3);
      g.fillStyle = `rgba(251,191,36,${0.02 + r() * 0.04})`; NKArcade.roundRect(g, -s / 2, -s / 2, s, s, 10); g.fill(); g.restore();
    }
    // board frame
    g.fillStyle = 'rgba(0,0,0,.45)'; NKArcade.roundRect(g, BOARD.x + 4, BOARD.y + 8, BOARD.s, BOARD.s, 18); g.fill();
    const fg = g.createLinearGradient(0, BOARD.y, 0, BOARD.y + BOARD.s); fg.addColorStop(0, '#334155'); fg.addColorStop(1, '#1e293b');
    g.fillStyle = fg; NKArcade.roundRect(g, BOARD.x, BOARD.y, BOARD.s, BOARD.s, 18); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 2; g.stroke();
    NKArcade.vignette(g, w, h, 0.45);
  }
  function render(c) {
    c.drawImage(A.layer('bg', background), 0, 0, W, H);
    NKArcade.glowText(c, 'FUSION', 100, 50, 38, '#fbbf24');
    c.font = '900 38px system-ui'; c.fillStyle = '#fb7185'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('2048', 168, 52);
    const box = (x, label, val) => {
      const bg = c.createLinearGradient(0, 20, 0, 78); bg.addColorStop(0, '#334155'); bg.addColorStop(1, '#1e293b');
      c.fillStyle = bg; NKArcade.roundRect(c, x, 20, 120, 58, 12); c.fill();
      c.fillStyle = 'rgba(255,255,255,.5)'; c.font = '700 11px system-ui'; c.textAlign = 'center'; c.fillText(label, x + 60, 36);
      c.fillStyle = '#fff'; c.font = '900 22px system-ui'; c.fillText(String(val), x + 60, 60);
    };
    box(290, 'SCORE', grid ? score.toLocaleString() : 0);
    box(420, 'BEST', A.getBest().toLocaleString());
    c.textAlign = 'left'; c.font = '13px system-ui'; c.fillStyle = 'rgba(255,255,255,.6)';
    c.fillText(N ? (A.mode === 'rush' ? `Rush — ${Math.ceil(timeLeft)}s left` : A.mode === 'mega' ? 'Mega 5×5' : 'Classic 4×4') : '', 30, 115);
    if (tool) { c.fillStyle = '#fbbf24'; c.textAlign = 'right'; c.fillText(tool === 'hammer' ? 'Click a tile to smash it' : swapFirst ? 'Click the second tile' : 'Click the first tile to swap', 530, 115); }
    const n = N || 4, gap = 12, cs = (BOARD.s - gap * (n + 1)) / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const px = BOARD.x + gap + x * (cs + gap), py = BOARD.y + gap + y * (cs + gap);
      c.fillStyle = 'rgba(0,0,0,.28)'; NKArcade.roundRect(c, px, py, cs, cs, 12); c.fill();
      c.fillStyle = 'rgba(255,255,255,.03)'; NKArcade.roundRect(c, px, py + cs * 0.55, cs, cs * 0.45, 12); c.fill();
    }
    if (grid) {
      const k = animT > 0 ? 1 - animT / 0.11 : 1;
      const e = 1 - Math.pow(1 - k, 3);
      for (const t of tiles) {
        const a = cellPos(t.px, t.py), b = cellPos(t.x, t.y);
        const x = a.x + (b.x - a.x) * e, y = a.y + (b.y - a.y) * e;
        const s = b.s * (0.3 + 0.7 * t.born) * (t.pop > 0 ? 1 + Math.sin((t.pop / 0.18) * Math.PI) * 0.12 : 1);
        const cx = x + b.s / 2, cy = y + b.s / 2;
        if (t.v >= 128) NKArcade.glow(c, cx, cy, b.s * 0.85, tileCol(t.v)[0], 0.25 + Math.min(0.3, Math.log2(t.v) * 0.02));
        c.drawImage(tileSprite(t.v, b.s), cx - s / 2, cy - s / 2, s, s);
        if (tool === 'swap' && swapFirst && swapFirst.x === t.x && swapFirst.y === t.y) { c.strokeStyle = '#fbbf24'; c.lineWidth = 4; NKArcade.roundRect(c, cx - s / 2, cy - s / 2, s, s, 12); c.stroke(); c.lineWidth = 1; }
      }
    }
    for (const b of BTN) {
      const enabled = grid && (b.id === 'undo' ? undos > 0 : b.id === 'hammer' ? hammer > 0 : swap > 0);
      const active = tool === b.id;
      const bg = c.createLinearGradient(0, b.y - 22, 0, b.y + 20);
      bg.addColorStop(0, active ? '#fde68a' : enabled ? '#78350f' : '#1e293b'); bg.addColorStop(1, active ? '#f59e0b' : enabled ? '#451a03' : '#0f172a');
      c.fillStyle = bg; NKArcade.roundRect(c, b.x, b.y - 22, b.w, 42, 12); c.fill();
      c.strokeStyle = enabled ? 'rgba(251,191,36,.5)' : 'rgba(255,255,255,.06)'; c.stroke();
      c.fillStyle = active ? '#1a1000' : enabled ? '#fde68a' : 'rgba(255,255,255,.3)';
      c.font = '800 14px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(grid ? b.label() : b.id, b.x + b.w / 2, b.y);
    }
    P.draw(c); F.draw(c);
    if (grid && alive && stuckNoPowers()) {
      c.fillStyle = 'rgba(5,8,13,.85)'; NKArcade.roundRect(c, BOARD.x + 30, BOARD.y + BOARD.s / 2 - 70, BOARD.s - 60, 140, 14); c.fill();
      c.fillStyle = '#fff'; c.font = '900 22px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('No moves left!', W / 2, BOARD.y + BOARD.s / 2 - 40);
      c.fillStyle = 'rgba(255,255,255,.65)'; c.font = '14px system-ui';
      c.fillText(`Use ${[undos && 'Undo', hammer && 'Hammer', swap && 'Swap'].filter(Boolean).join(' / ')} — or end the run (E)`, W / 2, BOARD.y + BOARD.s / 2 - 10);
      c.fillStyle = '#fb7185'; NKArcade.roundRect(c, ENDBTN.x, ENDBTN.y, ENDBTN.w, ENDBTN.h, 10); c.fill();
      c.fillStyle = '#fff'; c.font = '800 15px system-ui'; c.fillText('End run', W / 2, ENDBTN.y + 20);
    }
    if (comboText) { c.globalAlpha = Math.min(1, comboText.t * 2); NKArcade.glowText(c, comboText.txt, W / 2, BOARD.y - 14, 22, '#fb7185'); c.globalAlpha = 1; }
  }

  A.run(update, render);
})();
