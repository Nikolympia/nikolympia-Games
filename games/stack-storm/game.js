/* Stack Storm — modern falling-block puzzler: hold, ghost, 7-bag, T-spins, combos, B2B, 3 modes. Real-time 3D (NK3D). */
import NK3D from '../nk3d.js';
(function () {
  'use strict';
  const BW = 10, BH = 20, CS = 30;
  const BX = 150, BY = 30;
  const A = NKArcade.create({
    three: true,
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
      if (das > 0.12) { arrT += dt; while (arrT > 0.028) { arrT -= 0.028; move(dasDir); } }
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

  // ─── Render (3D) ───
  // Logical (x, y) → world: the well stands upright, 1 cell = 1 m, origin at the bottom-centre of the well.
  const MX = (x) => (x - (BX + BW * CS / 2)) / CS, MY = (y) => (BY + BH * CS - y) / CS;
  let V = null, T = null, S3 = null;
  NK3D.setup(A, {
    unit: CS, hdr: 'empty_warehouse_01', bg: 'hdr', bgBlur: 0.45, bgIntensity: 0.45, exposure: 1.05, envIntensity: 1,
    sun: 2.2, sunDir: [0.35, 0.8, 1], hemi: 0.35,
    mapXY: (x, y, h, out) => out.set(MX(x), MY(y), h),
    unmapXY: (v) => ({ x: v.x * CS + BX + BW * CS / 2, y: BY + BH * CS - v.y * CS }),
    camera: { fov: 30, fit: (V3, cam) => V3.alignFront(cam) },
    bloom: { strength: 0.35, radius: 0.4, threshold: 0.92 },
    textures: ['concrete', 'blockwall', 'bluemetal', 'rust'],
  }).then(build).catch((e) => console.error('3D init failed', e));

  const HEX = {};
  function build(v) {
    V = v; T = V.THREE;
    const sc = V.scene;
    for (const k in COLORS) HEX[k] = new T.Color(COLORS[k]);
    // floor + back wall
    const floor = new T.Mesh(new T.PlaneGeometry(80, 40), V.mat('concrete', { size: 3, color: 0xb8c0cc, roughness: 0.6 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, -0.6, 6); floor.receiveShadow = true; sc.add(floor);
    const back = new T.Mesh(new T.PlaneGeometry(BW + 0.4, BH + 0.4), V.mat('bluemetal', { size: 2.5, color: 0x56657a, roughness: 0.7, metalness: 0.3 }));
    back.position.set(0, BH / 2, -0.55); back.receiveShadow = true; sc.add(back);
    // faint cell grid on the back wall
    const gc = document.createElement('canvas'); gc.width = gc.height = 64; const gg = gc.getContext('2d'); gg.strokeStyle = 'rgba(125,211,252,.35)'; gg.lineWidth = 2; gg.strokeRect(1, 1, 62, 62);
    const gt = new T.CanvasTexture(gc); gt.wrapS = gt.wrapT = T.RepeatWrapping; gt.repeat.set(BW, BH);
    const gridM = new T.Mesh(new T.PlaneGeometry(BW, BH), new T.MeshBasicMaterial({ map: gt, transparent: true, opacity: 0.45, depthWrite: false }));
    gridM.position.set(0, BH / 2, -0.53); sc.add(gridM);
    // frame: brushed steel pillars with neon strips, concrete plinth
    const steel = V.mat('rust', { size: 1.2, color: 0xb6bec9, metalness: 0.75, roughness: 0.45 });
    const neonMat = new T.MeshStandardMaterial({ color: 0x050505, emissive: 0x38bdf8, emissiveIntensity: 2.2 });
    for (const sx of [-1, 1]) {
      const pil = new T.Mesh(NK3D.roundedBox(0.5, BH + 1.2, 1.3, 0.08), steel); pil.position.set(sx * (BW / 2 + 0.25), BH / 2 - 0.1, 0); pil.castShadow = pil.receiveShadow = true; sc.add(pil);
      const st = new T.Mesh(new T.BoxGeometry(0.06, BH, 0.06), neonMat); st.position.set(sx * (BW / 2 + 0.03), BH / 2, 0.62); sc.add(st);
    }
    const top = new T.Mesh(NK3D.roundedBox(BW + 1.2, 0.5, 1.3, 0.08), steel); top.position.set(0, BH + 0.25, 0); top.castShadow = true; sc.add(top);
    const plinth = new T.Mesh(NK3D.roundedBox(BW + 3, 0.6, 3, 0.1), V.mat('blockwall', { size: 1.5, color: 0xc7ccd3 })); plinth.position.set(0, -0.3, 0.3); plinth.receiveShadow = plinth.castShadow = true; sc.add(plinth);
    const base = new T.Mesh(new T.BoxGeometry(BW, 0.04, 0.06), neonMat); base.position.set(0, 0.02, 0.62); sc.add(base);
    // side bays for HOLD / NEXT
    const bayMat = V.mat('bluemetal', { size: 2, color: 0x6b7a90, roughness: 0.65, metalness: 0.25 });
    const bays = {};
    for (const [k, x0, y0, w, h] of [['hold', 12, 30, 126, 120], ['next', BX + BW * CS + 12, 30, 126, 410], ['stats', 12, 160, 126, 340]]) {
      const m = new T.Mesh(NK3D.roundedBox(w / CS, h / CS, 0.4, 0.1), bayMat);
      m.position.set(MX(x0 + w / 2), MY(y0 + h / 2), -0.5); m.receiveShadow = true; sc.add(m);
      const edge = new T.Mesh(new T.BoxGeometry(w / CS - 0.3, 0.05, 0.05), neonMat); edge.position.set(MX(x0 + w / 2), MY(y0) - 0.15, -0.28); sc.add(edge);
      bays[k] = m;
    }
    // blocks: rounded glossy cubes, one instanced mesh with per-instance colour
    const geo = NK3D.roundedBox(0.94, 0.94, 0.94, 0.12, 3);
    const mat = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.32, metalness: 0.0, clearcoat: 0.7, clearcoatRoughness: 0.18, envMapIntensity: 0.55 });
    const blocks = new T.InstancedMesh(geo, mat, BW * BH + 8); blocks.castShadow = blocks.receiveShadow = true; blocks.count = 0;
    blocks.instanceColor = new T.InstancedBufferAttribute(new Float32Array((BW * BH + 8) * 3), 3); blocks.frustumCulled = false; sc.add(blocks);
    const ghostMat = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.1, transparent: true, opacity: 0.22, depthWrite: false, emissive: 0xffffff, emissiveIntensity: 0.15 });
    const ghost = new T.InstancedMesh(geo, ghostMat, 4); ghost.count = 0; ghost.frustumCulled = false; sc.add(ghost);
    const minis = new T.InstancedMesh(geo, mat, 6 * 4); minis.castShadow = true; minis.count = 0;
    minis.instanceColor = new T.InstancedBufferAttribute(new Float32Array(24 * 3), 3); minis.frustumCulled = false; sc.add(minis);
    const flash = new T.Mesh(new T.PlaneGeometry(BW, 1), new T.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false }));
    flash.position.z = 0.6; sc.add(flash);
    const flashes = [flash];
    const pieceLight = new T.PointLight(0xffffff, 0, 6, 2); sc.add(pieceLight);
    S3 = { blocks, ghost, minis, flashes, mat, ghostMat, pieceLight };
  }

  const M4 = () => S3.m || (S3.m = new T.Matrix4());
  function putBlock(mesh, i, x, y, col, s = 1) {
    const M = M4();
    M.makeScale(s, s, s); M.setPosition(x, y, 0);
    mesh.setMatrixAt(i, M); if (col && mesh.instanceColor) mesh.setColorAt(i, col);
  }

  function miniPiece(type, cxPx, cyPx, sPx, start, now) {
    const cells = SHAPES[type];
    const xs = cells.map((p) => p[0]), ys = cells.map((p) => p[1]);
    const mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
    const s = sPx / CS, rot = Math.sin(now * 0.8 + start) * 0.5;
    const R = S3.mR || (S3.mR = new T.Matrix4()), Sc = S3.mS || (S3.mS = new T.Matrix4());
    const c = Math.cos(rot), sn = Math.sin(rot);
    cells.forEach(([x, y], j) => {
      const lx = (x - mx) * s, ly = -(y - my) * s;
      R.makeRotationY(rot).multiply(Sc.makeScale(s, s, s));
      R.setPosition(MX(cxPx) + lx * c, MY(cyPx) + ly, -lx * sn + 0.2);
      S3.minis.setMatrixAt(start + j, R); S3.minis.setColorAt(start + j, HEX[type]);
    });
  }


  function render(c, dt) {
    if (!V || !S3) { c.fillStyle = '#9fb3c8'; c.font = '700 16px system-ui'; c.textAlign = 'center'; c.fillText('Loading 3D…', A.W / 2, A.H / 2); return; }
    const now = performance.now() / 1000;
    const B = S3.blocks;
    let n = 0;
    if (!board) {
      // attract: a slow cascade of pieces
      ['T', 'I', 'L', 'S', 'O', 'Z', 'J'].forEach((t, i) => {
        const yy = ((now * 2 + i * 3) % 24) - 2;
        SHAPES[t].forEach(([x, y]) => { putBlock(B, n, x - 4 + (i % 3) * 3 - 1.5 + 0.5, BH - yy - y, HEX[t]); n++; });
      });
      B.count = n; B.instanceMatrix.needsUpdate = true; B.instanceColor.needsUpdate = true;
      S3.ghost.count = 0; S3.minis.count = 0;
      V.syncParticles(0.6); V.render(dt);
      return;
    }
    for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) if (board[y][x]) { putBlock(B, n++, x - BW / 2 + 0.5, BH - y - 0.5, HEX[board[y][x]]); }
    let gn = 0;
    if (alive && cur) {
      const g = { ...cur };
      while (fits({ ...g, y: g.y + 1 })) g.y++;
      for (const [x, y] of cellsOf(g)) if (y >= 0) putBlock(S3.ghost, gn++, x - BW / 2 + 0.5, BH - y - 0.5, null, 0.9);
      S3.ghostMat.color.copy(HEX[cur.type]); S3.ghostMat.emissive.copy(HEX[cur.type]);
      // smooth fall: interpolate within the gravity step
      const k = NKArcade.clamp(dropT / gravity(), 0, 1) * (fits({ ...cur, y: cur.y + 1 }) ? 1 : 0);
      const pulse = lockT > 0 ? 0.97 + Math.sin(A.time * 30) * 0.03 : 1;
      let sx = 0, sy = 0;
      for (const [x, y] of cellsOf(cur)) if (y >= -1) { putBlock(B, n++, x - BW / 2 + 0.5, BH - y - 0.5 - k * 0.5, HEX[cur.type], pulse); sx += x; sy += y; }
      S3.pieceLight.color.copy(HEX[cur.type]); S3.pieceLight.intensity = 6;
      S3.pieceLight.position.set(sx / 4 - BW / 2 + 0.5, BH - sy / 4 - 0.5, 1.6);
    } else S3.pieceLight.intensity = 0;
    B.count = n; B.instanceMatrix.needsUpdate = true; B.instanceColor.needsUpdate = true;
    S3.ghost.count = gn; S3.ghost.instanceMatrix.needsUpdate = true;
    // hold + next previews
    let mi = 0;
    if (hold) { miniPiece(hold, 75, 100, 22, mi, now); mi += 4; }
    while (bag.length < 7) refillBag();
    for (let i = 0; i < 5; i++) { miniPiece(bag[i], BX + BW * CS + 75, 100 + i * 72, i === 0 ? 24 : 18, mi, now + i); mi += 4; }
    S3.minis.count = mi; S3.minis.instanceMatrix.needsUpdate = true; S3.minis.instanceColor.needsUpdate = true;
    // line-clear flashes
    const fl = S3.flashes;
    for (let i = 0; i < clearAnim.length; i++) {
      if (!fl[i]) { const f = fl[0].clone(); f.material = fl[0].material.clone(); V.scene.add(f); fl.push(f); }
      fl[i].position.y = BH - clearAnim[i].y - 0.5; fl[i].material.opacity = clearAnim[i].t * 3.5; fl[i].visible = true;
    }
    for (let i = clearAnim.length; i < fl.length; i++) fl[i].visible = false;

    V.syncParticles(0.6);
    V.render(dt);

    // overlay text
    c.textAlign = 'center'; c.font = '800 12px system-ui'; c.fillStyle = 'rgba(186,230,253,.85)';
    c.fillText('HOLD', 75, 50); c.fillText('NEXT', BX + BW * CS + 75, 50);
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    const st = [['SCORE', Math.round(score).toLocaleString()], ['LINES', lines], ['LEVEL', level], ['COMBO', Math.max(0, combo)], ['B2B', b2b ? 'ON' : '—']];
    st.forEach(([k, v], i) => {
      c.fillStyle = 'rgba(186,230,253,.7)'; c.font = '700 11px system-ui'; c.fillText(k, 24, 186 + i * 52);
      c.fillStyle = '#fde68a'; c.font = '900 21px system-ui'; c.fillText(String(v), 24, 209 + i * 52);
    });
    if (A.mode === 'blitz') { c.fillStyle = timeLeft < 10 ? '#f87171' : '#38bdf8'; c.font = '900 30px system-ui'; c.fillText(timeLeft.toFixed(1), 24, 480); }
    if (A.mode === 'storm') {
      c.fillStyle = 'rgba(186,230,253,.7)'; c.font = '700 11px system-ui'; c.fillText('STORM', 24, 456);
      const iv = Math.max(3, 9 - level * 0.5);
      c.fillStyle = '#1e293b'; c.fillRect(24, 464, 100, 8); c.fillStyle = '#f87171'; c.fillRect(24, 464, 100 * (garbageT / iv), 8);
    }
    V.drawFloaters(c, 1.2);
  }

  // score so far counts even if you quit mid-run (Hub, menu, restart, closing the tab)
  A.liveScore = () => ({ score: Math.round(score), text: `${lines} lines · Lv ${level} (quit)` });
  A.run(update, render);
})();
