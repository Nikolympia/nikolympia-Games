/* Stack Storm — modern falling-block puzzler: hold, ghost, 7-bag, T-spins, combos, B2B, 3 modes. */
(function () {
  'use strict';
  const BW = 10, BH = 20, CS = 30;
  const BX = 150, BY = 30;
  const A = NKArcade.create({
    id: 'stack-storm',
    collection: 'stack_storm_leaderboard',
    title: 'Stack Storm',
    tagline: 'Fast, modern block stacking. Hold, ghost, T-spins, combos — and a storm that rises.',
    width: 620, height: 660,
    accent: '#38bdf8', accent2: '#fbbf24',
    unit: (s) => Number(s).toLocaleString() + ' pts',
    xpFromScore: (s) => s / 400,
    controls: '← → move · ↓ soft drop · Space hard drop · ↑/X rotate · Z rotate back · C/Shift hold',
    modes: [
      { id: 'marathon', name: 'Marathon', desc: 'Endless. Speed up every 10 lines.' },
      { id: 'blitz', name: 'Blitz', desc: '2 minutes. Max score.' },
      { id: 'storm', name: 'Storm', desc: 'Garbage rises from below. ×1.5 score.' },
    ],
    howTo: [
      'Clear lines by filling rows. 1/2/3/4 lines = <b>100/300/500/800</b> × level.',
      '<b>Combo</b>: clear on consecutive pieces for +50 × combo × level.',
      '<b>T-Spin</b>: rotate a T into a tight slot to clear — huge points. <b>Back-to-back</b> Tetrises/T-spins = ×1.5.',
      '<b>Perfect clear</b> (empty board) = +3000 × level.',
      '<b>Hold</b> (C / Shift) saves a piece for later. The faint <b>ghost</b> shows where it lands.',
      '<b>Storm</b> mode: a garbage row pushes up every few seconds. Clear fast!',
    ],
    achievements: [
      { id: 'line1', name: 'First Line', desc: 'Clear a line.' },
      { id: 'tetris', name: 'Quad!', desc: 'Clear 4 lines at once.' },
      { id: 'tspin', name: 'Spin Doctor', desc: 'Clear lines with a T-spin.' },
      { id: 'combo5', name: 'Chain Reaction', desc: 'Reach a 5-combo.' },
      { id: 'b2b', name: 'Back to Back', desc: 'Score a back-to-back clear.' },
      { id: 'pc', name: 'Spotless', desc: 'Perfect clear the board.' },
      { id: 'lv10', name: 'Speed Demon', desc: 'Reach level 10.' },
      { id: 'l100', name: 'Centurion', desc: 'Clear 100 lines in one run.' },
      { id: 'blitz50k', name: 'Blitz Master', desc: 'Score 50,000 in Blitz.' },
      { id: 'storm40', name: 'Storm Chaser', desc: 'Clear 40 lines in Storm.' },
      { id: 'veteran', name: 'Veteran', desc: 'Play 10 runs.' },
    ],
  });
  const { particles: P, floaters: F } = A;

  const SHAPES = {
    I: [[0, 1], [1, 1], [2, 1], [3, 1]],
    O: [[1, 0], [2, 0], [1, 1], [2, 1]],
    T: [[1, 0], [0, 1], [1, 1], [2, 1]],
    S: [[1, 0], [2, 0], [0, 1], [1, 1]],
    Z: [[0, 0], [1, 0], [1, 1], [2, 1]],
    J: [[0, 0], [0, 1], [1, 1], [2, 1]],
    L: [[2, 0], [0, 1], [1, 1], [2, 1]],
  };
  const COLORS = { I: '#22d3ee', O: '#facc15', T: '#c084fc', S: '#4ade80', Z: '#f87171', J: '#60a5fa', L: '#fb923c', G: '#475569' };
  const KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1], [-2, 0], [2, 0], [0, 1]];

  let board, cur, bag, nextQ, hold, holdUsed, score, lines, level, combo, b2b, dropT, lockT, lockMoves,
    das, dasDir, arrT, timeLeft, garbageT, alive, lastRotate, clearAnim, tspins, quads, pieces, maxCombo;

  function rotateCells(cells, type, times) {
    let c = cells.map((p) => p.slice());
    const size = type === 'I' || type === 'O' ? 4 : 3;
    for (let t = 0; t < times; t++) c = c.map(([x, y]) => [size - 1 - y, x]);
    if (type === 'O') return SHAPES.O.map((p) => p.slice());
    return c;
  }
  function cellsOf(p) { return rotateCells(SHAPES[p.type], p.type, p.rot).map(([x, y]) => [x + p.x, y + p.y]); }
  function fits(p) {
    return cellsOf(p).every(([x, y]) => x >= 0 && x < BW && y < BH && (y < 0 || !board[y][x]));
  }
  function refillBag() {
    const b = Object.keys(SHAPES);
    for (let i = b.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [b[i], b[j]] = [b[j], b[i]]; }
    bag.push(...b);
  }
  function nextPiece() {
    while (bag.length < 7) refillBag();
    return bag.shift();
  }
  function spawn(type) {
    cur = { type: type || nextPiece(), rot: 0, x: 3, y: -1 };
    lockT = 0; lockMoves = 0; lastRotate = false; dropT = 0;
    if (!fits(cur)) { cur.y = -2; if (!fits(cur)) { gameOver(); } }
  }

  function gravity() {
    const lv = Math.min(level, 20);
    return Math.max(0.02, Math.pow(0.8 - (lv - 1) * 0.007, lv - 1));
  }

  A.onStart = function (mode) {
    board = Array.from({ length: BH }, () => Array(BW).fill(null));
    bag = []; hold = null; holdUsed = false;
    score = 0; lines = 0; level = 1; combo = -1; b2b = false; tspins = 0; quads = 0; pieces = 0; maxCombo = 0;
    das = 0; dasDir = 0; arrT = 0; alive = true; clearAnim = [];
    timeLeft = mode === 'blitz' ? 120 : Infinity;
    garbageT = 0;
    spawn();
  };

  function move(dx) {
    if (!alive) return false;
    const n = { ...cur, x: cur.x + dx };
    if (fits(n)) { cur = n; lastRotate = false; onMoved(); A.sfx('step'); return true; }
    return false;
  }
  function rotate(dir) {
    if (!alive) return;
    const r = (cur.rot + (dir > 0 ? 1 : 3)) % 4;
    for (const [kx, ky] of KICKS) {
      const n = { ...cur, rot: r, x: cur.x + kx, y: cur.y + ky };
      if (fits(n)) { cur = n; lastRotate = true; onMoved(); A.sfx('click'); return; }
    }
  }
  function onMoved() {
    if (!fits({ ...cur, y: cur.y + 1 }) && lockMoves < 15) { lockT = 0; lockMoves++; }
  }
  function hardDrop() {
    if (!alive) return;
    let d = 0;
    while (fits({ ...cur, y: cur.y + 1 })) { cur.y++; d++; }
    if (d > 0) lastRotate = false;
    score += d * 2;
    const cells = cellsOf(cur);
    cells.forEach(([x, y]) => P.emit(BX + x * CS + CS / 2, BY + y * CS + CS, { n: 3, color: COLORS[cur.type], speed: 80, angle: -Math.PI / 2, spread: 1, life: 0.4 }));
    A.shake(3);
    lock();
  }
  function doHold() {
    if (!alive || holdUsed) return;
    const t = cur.type;
    if (hold) spawn(hold); else spawn();
    hold = t; holdUsed = true;
    A.sfx('select');
  }

  function isTSpin() {
    if (cur.type !== 'T' || !lastRotate) return false;
    const cx = cur.x + 1, cy = cur.y + 1;
    let n = 0;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([dx, dy]) => {
      const x = cx + dx, y = cy + dy;
      if (x < 0 || x >= BW || y >= BH || (y >= 0 && board[y][x])) n++;
    });
    return n >= 3;
  }

  function lock() {
    const tspin = isTSpin();
    let above = false;
    for (const [x, y] of cellsOf(cur)) {
      if (y < 0) { above = true; continue; }
      board[y][x] = cur.type;
    }
    pieces++;
    A.sfx('bounce');
    if (above) { gameOver(); return; }
    // clear lines
    const full = [];
    for (let y = 0; y < BH; y++) if (board[y].every((c) => c)) full.push(y);
    const n = full.length;
    const mult = A.mode === 'storm' ? 1.5 : 1;
    if (n > 0) {
      full.forEach((y) => {
        for (let x = 0; x < BW; x++) P.emit(BX + x * CS + CS / 2, BY + y * CS + CS / 2, { n: 4, color: [COLORS[board[y][x]] || '#fff', '#fff'], speed: 220, life: 0.7, gravity: 300 });
        clearAnim.push({ y, t: 0.25 });
      });
      for (const y of full) { board.splice(y, 1); board.unshift(Array(BW).fill(null)); }
      combo++;
      maxCombo = Math.max(maxCombo, combo);
      let base = tspin ? [0, 800, 1200, 1600][n] : [0, 100, 300, 500, 800][n];
      const difficult = tspin || n === 4;
      let label = tspin ? `T-SPIN ${['', 'SINGLE', 'DOUBLE', 'TRIPLE'][n]}` : ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'QUAD!'][n];
      if (difficult && b2b) { base *= 1.5; label = 'B2B ' + label; A.unlock('b2b'); }
      b2b = difficult;
      let gain = base * level;
      if (combo > 0) { gain += 50 * combo * level; label += `  ${combo}× COMBO`; }
      const pc = board.every((r) => r.every((c) => !c));
      if (pc) { gain += 3000 * level; label = 'PERFECT CLEAR! ' + label; A.unlock('pc'); A.shake(12); }
      gain = Math.round(gain * mult);
      score += gain;
      lines += n;
      if (tspin) { tspins++; A.unlock('tspin'); }
      if (n === 4) { quads++; A.unlock('tetris'); }
      if (combo >= 5) A.unlock('combo5');
      A.unlock('line1');
      F.add(BX + BW * CS / 2, BY + full[0] * CS, label, tspin ? '#c084fc' : n === 4 ? '#22d3ee' : '#fbbf24', n >= 4 || tspin ? 24 : 18);
      F.add(BX + BW * CS / 2, BY + full[0] * CS + 26, '+' + gain.toLocaleString(), '#fff', 16);
      A.sfx(n >= 4 || tspin ? 'win' : 'line');
      A.shake(n * 2 + (tspin ? 4 : 0));
      const nl = Math.floor(lines / 10) + 1;
      if (nl > level) { level = nl; A.sfx('levelup'); F.add(BX + BW * CS / 2, BY + 300, 'LEVEL ' + level, '#38bdf8', 34); }
      if (level >= 10) A.unlock('lv10');
      if (lines >= 100) A.unlock('l100');
      if (A.mode === 'storm' && lines >= 40) A.unlock('storm40');
    } else {
      combo = -1;
      if (tspin) { score += 400 * level; F.add(BX + BW * CS / 2, BY + 200, 'T-SPIN', '#c084fc', 20); }
    }
    holdUsed = false;
    spawn();
  }

  function addGarbage() {
    const hole = (Math.random() * BW) | 0;
    if (board[0].some((c) => c)) { gameOver(); return; }
    board.shift();
    board.push(Array.from({ length: BW }, (_, x) => (x === hole ? null : 'G')));
    if (cur && !fits(cur)) { cur.y--; if (!fits(cur)) gameOver(); }
    A.sfx('hit'); A.shake(4);
  }

  function gameOver(timeUp) {
    if (!alive) return;
    alive = false;
    if (A.mode === 'blitz' && score >= 50000) A.unlock('blitz50k');
    if (!timeUp) {
      for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) if (board[y][x]) P.emit(BX + x * CS + 15, BY + y * CS + 15, { n: 1, color: '#64748b', speed: 200, gravity: 500, life: 1.2 });
      A.sfx('explode');
    }
    A.gameOver({
      score: Math.round(score),
      title: timeUp ? 'Time!' : 'Topped out',
      text: `${lines} lines · Lv ${level} · ${A.mode}`,
      stats: [['Lines', lines], ['Level', level], ['Quads', quads], ['T-spins', tspins], ['Max combo', Math.max(0, maxCombo)], ['Pieces', pieces]],
    });
  }

  A.onKey = function (k) {
    if (!alive) return;
    if (k === 'ArrowLeft' || k === 'a') { move(-1); dasDir = -1; das = 0; arrT = 0; }
    else if (k === 'ArrowRight' || k === 'd') { move(1); dasDir = 1; das = 0; arrT = 0; }
    else if (k === 'ArrowUp' || k === 'x' || k === 'w' || k === 'rot') rotate(1);
    else if (k === 'z' || k === 'Control') rotate(-1);
    else if (k === ' ' || k === 'drop') hardDrop();
    else if (k === 'c' || k === 'Shift' || k === 'hold') doHold();
  };
  A.onSwipe = function (d) { if (d === 'down') hardDrop(); else if (d === 'up') doHold(); else move(d === 'left' ? -1 : 1); };
  A.onTap = function () { rotate(1); };
  A.touchButtons([
    { side: 'left', buttons: [{ key: 'ArrowLeft', label: '◀' }, { key: 'ArrowRight', label: '▶' }, { key: 'ArrowDown', label: '▼' }] },
    { side: 'right', buttons: [{ key: 'hold', label: 'H' }, { key: 'rot', label: '⟳' }, { key: 'drop', label: '⤓' }] },
  ]);

  function update(dt) {
    if (!alive) return;
    // DAS
    const left = A.down('ArrowLeft', 'a'), right = A.down('ArrowRight', 'd');
    const want = left && !right ? -1 : right && !left ? 1 : 0;
    if (want !== dasDir) { dasDir = want; das = 0; }
    if (dasDir) {
      das += dt;
      if (das > 0.15) { arrT += dt; while (arrT > 0.035) { arrT -= 0.035; move(dasDir); } }
    }
    // gravity
    const soft = A.down('ArrowDown', 's');
    dropT += dt;
    const g = soft ? Math.min(0.03, gravity()) : gravity();
    while (dropT >= g) {
      dropT -= g;
      if (fits({ ...cur, y: cur.y + 1 })) { cur.y++; lastRotate = false; if (soft) score += 1; }
      else break;
    }
    if (!fits({ ...cur, y: cur.y + 1 })) {
      lockT += dt;
      if (lockT > 0.5) lock();
    }
    if (A.mode === 'blitz') { timeLeft -= dt; if (timeLeft <= 0) { timeLeft = 0; gameOver(true); } }
    if (A.mode === 'storm') {
      garbageT += dt;
      const iv = Math.max(3, 9 - level * 0.5);
      if (garbageT > iv) { garbageT = 0; addGarbage(); }
    }
    for (let i = clearAnim.length - 1; i >= 0; i--) { clearAnim[i].t -= dt; if (clearAnim[i].t <= 0) clearAnim.splice(i, 1); }
    A.hud(`<span class="nk-h"><span>Score</span><b>${Math.round(score).toLocaleString()}</b></span><span class="nk-h"><span>Lines</span><b>${lines}</b></span><span class="nk-h"><span>Lv</span><b>${level}</b></span>${A.mode === 'blitz' ? `<span class="nk-h"><span>Time</span><b>${timeLeft.toFixed(1)}</b></span>` : ''}`);
  }

  function drawCell(c, x, y, type, alpha, size) {
    size = size || CS;
    const col = COLORS[type];
    c.globalAlpha = alpha == null ? 1 : alpha;
    c.fillStyle = col;
    c.fillRect(x + 1, y + 1, size - 2, size - 2);
    c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(x + 1, y + 1, size - 2, 4);
    c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x + 1, y + size - 5, size - 2, 4);
    c.globalAlpha = 1;
  }
  function drawMini(c, type, cx, cy, s) {
    const cells = SHAPES[type];
    const xs = cells.map((p) => p[0]), ys = cells.map((p) => p[1]);
    const w = (Math.max(...xs) - Math.min(...xs) + 1) * s, h = (Math.max(...ys) - Math.min(...ys) + 1) * s;
    cells.forEach(([x, y]) => drawCell(c, cx - w / 2 + (x - Math.min(...xs)) * s, cy - h / 2 + (y - Math.min(...ys)) * s, type, 1, s));
  }

  function render(c) {
    c.fillStyle = '#05080d'; c.fillRect(0, 0, A.W, A.H);
    // board bg
    c.fillStyle = '#0a1018'; c.fillRect(BX, BY, BW * CS, BH * CS);
    c.strokeStyle = 'rgba(56,189,248,.06)';
    c.beginPath();
    for (let x = 0; x <= BW; x++) { c.moveTo(BX + x * CS + 0.5, BY); c.lineTo(BX + x * CS + 0.5, BY + BH * CS); }
    for (let y = 0; y <= BH; y++) { c.moveTo(BX, BY + y * CS + 0.5); c.lineTo(BX + BW * CS, BY + y * CS + 0.5); }
    c.stroke();
    c.strokeStyle = 'rgba(56,189,248,.5)'; c.lineWidth = 2; c.strokeRect(BX - 1, BY - 1, BW * CS + 2, BH * CS + 2); c.lineWidth = 1;
    // panels
    c.font = '800 13px system-ui'; c.fillStyle = 'rgba(255,255,255,.55)'; c.textAlign = 'center';
    c.fillText('HOLD', 75, 44);
    c.fillText('NEXT', BX + BW * CS + 75, 44);
    c.fillStyle = 'rgba(255,255,255,.04)';
    c.fillRect(15, 54, 120, 90);
    c.fillRect(BX + BW * CS + 15, 54, 120, 380);

    if (!board) {
      ['T', 'I', 'L', 'S', 'O', 'Z', 'J'].forEach((t, i) => drawMini(c, t, BX + 160, BY + 60 + i * 80 + Math.sin(performance.now() / 500 + i) * 10, 26));
      return;
    }
    for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) if (board[y][x]) drawCell(c, BX + x * CS, BY + y * CS, board[y][x]);
    for (const a of clearAnim) { c.fillStyle = `rgba(255,255,255,${a.t * 3})`; c.fillRect(BX, BY + a.y * CS, BW * CS, CS); }
    if (alive && cur) {
      // ghost
      const g = { ...cur };
      while (fits({ ...g, y: g.y + 1 })) g.y++;
      for (const [x, y] of cellsOf(g)) if (y >= 0) { c.strokeStyle = COLORS[cur.type]; c.globalAlpha = 0.45; c.strokeRect(BX + x * CS + 2.5, BY + y * CS + 2.5, CS - 5, CS - 5); c.globalAlpha = 1; }
      for (const [x, y] of cellsOf(cur)) if (y >= 0) drawCell(c, BX + x * CS, BY + y * CS, cur.type, lockT > 0 ? 0.75 + Math.sin(A.time * 30) * 0.25 : 1);
    }
    if (hold) { c.globalAlpha = holdUsed ? 0.35 : 1; drawMini(c, hold, 75, 99, 22); c.globalAlpha = 1; }
    for (let i = 0; i < 5; i++) {
      while (bag.length < 7) refillBag();
      drawMini(c, bag[i], BX + BW * CS + 75, 95 + i * 72, i === 0 ? 24 : 18);
    }
    // stats panel left
    c.textAlign = 'left'; c.font = '700 12px system-ui';
    const st = [['SCORE', Math.round(score).toLocaleString()], ['LINES', lines], ['LEVEL', level], ['COMBO', Math.max(0, combo)], ['B2B', b2b ? 'ON' : '—']];
    st.forEach(([k, v], i) => {
      c.fillStyle = 'rgba(255,255,255,.45)'; c.fillText(k, 18, 186 + i * 50);
      c.fillStyle = '#fbbf24'; c.font = '900 20px system-ui'; c.fillText(String(v), 18, 208 + i * 50); c.font = '700 12px system-ui';
    });
    if (A.mode === 'blitz') {
      c.fillStyle = timeLeft < 10 ? '#f87171' : '#38bdf8'; c.font = '900 28px system-ui'; c.fillText(timeLeft.toFixed(1), 18, 470);
    }
    if (A.mode === 'storm') {
      c.fillStyle = 'rgba(255,255,255,.45)'; c.fillText('STORM', 18, 450);
      const iv = Math.max(3, 9 - level * 0.5);
      c.fillStyle = '#334155'; c.fillRect(18, 458, 110, 8); c.fillStyle = '#f87171'; c.fillRect(18, 458, 110 * (garbageT / iv), 8);
    }
    P.draw(c); F.draw(c);
  }

  A.run(update, render);
})();
