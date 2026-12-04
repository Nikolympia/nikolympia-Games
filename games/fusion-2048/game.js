/* Fusion 2048 — sliding merge puzzle with animations, undo, hammer/swap powers, combo bonus, 3 modes. Real-time 3D (NK3D). */
import NK3D from '../nk3d.js';
(function () {
  'use strict';
  const W = 560, H = 700;
  const A = NKArcade.create({
    three: true,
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
  A.onTap = function (x, y, ev) {
    const o = ev ? A.toOverlay(ev.clientX, ev.clientY) : { x, y };
    if (alive && stuckNoPowers() && o.x > ENDBTN.x && o.x < ENDBTN.x + ENDBTN.w && o.y > ENDBTN.y && o.y < ENDBTN.y + ENDBTN.h) { end(); return; }
    for (const b of BTN) if (o.x > b.x && o.x < b.x + b.w && o.y > b.y - 22 && o.y < b.y + 20) { if (b.id === 'undo') undo(); else useTool(b.id); return; }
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

  // ─── Render (3D tabletop) ───
  const U = 100;   // 100 logical px = 1 m → the 500 px board is a 5 m tray (scaled scene, looks like a big table game)
  let V = null, T = null, S3 = null;
  NK3D.setup(A, {
    unit: U, hdr: 'st_fagans_interior', bg: 'hdr', bgBlur: 0.55, bgIntensity: 0.75, exposure: 1.05, envIntensity: 1,
    sun: 2.4, sunDir: [-0.4, 1, 0.5], sunColor: 0xfff1dc, hemi: 0.3,
    camera: { tilt: 30, margin: 1.0, fov: 34 },
    textures: ['parquet', 'planks'],
  }).then(build).catch((e) => console.error('3D init failed', e));

  const numTex = {};
  function numberTexture(v) {
    if (numTex[v]) return numTex[v];
    const [bg, fg] = tileCol(v);
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, 256, 256);
    const digits = String(v).length;
    g.font = `900 ${Math.min(128, 400 / digits)}px system-ui,Segoe UI,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(0,0,0,.3)'; g.fillText(v, 131, 136);
    g.fillStyle = fg; g.fillText(v, 128, 130);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    return (numTex[v] = t);
  }
  const tileMats = {};
  function tileMaterial(v) {
    if (tileMats[v]) return tileMats[v];
    const [bg] = tileCol(v);
    const gold = v >= 2048;
    const side = new T.MeshPhysicalMaterial({ color: bg, roughness: gold ? 0.15 : 0.28, metalness: gold ? 0.9 : 0, clearcoat: 1, clearcoatRoughness: 0.1, emissive: v >= 128 ? bg : 0x000000, emissiveIntensity: v >= 128 ? 0.15 : 0 });
    const top = side.clone(); top.map = numberTexture(v); top.color = new T.Color(0xffffff); top.metalness = 0;
    return (tileMats[v] = [side, side, top, side, side, side]);
  }
  function build(v) {
    V = v; T = V.THREE;
    const sc = V.scene;
    V.setFrame(280, 400, 600, 720);
    const table = new T.Mesh(new T.PlaneGeometry(60, 60), V.mat('parquet', { size: 0.8, roughness: 0.55, bump: 0.02 }));
    table.rotation.x = -Math.PI / 2; table.position.y = -0.18; table.receiveShadow = true; sc.add(table);
    // walnut tray + recessed slots
    const tray = new T.Mesh(NK3D.roundedBox(BOARD.s / U + 0.2, 0.3, BOARD.s / U + 0.2, 0.12), V.mat('planks', { size: 1.4, color: 0x8a5a3c, roughness: 0.45 }));
    V.toWorld(BOARD.x + BOARD.s / 2, BOARD.y + BOARD.s / 2, -0.05, tray.position); tray.castShadow = tray.receiveShadow = true; sc.add(tray);
    const felt = new T.Mesh(new T.PlaneGeometry(BOARD.s / U - 0.08, BOARD.s / U - 0.08), new T.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.95 }));
    felt.rotation.x = -Math.PI / 2; V.toWorld(BOARD.x + BOARD.s / 2, BOARD.y + BOARD.s / 2, 0.101, felt.position); felt.receiveShadow = true; sc.add(felt);
    const slotGeo = NK3D.roundedBox(1, 0.02, 1, 0.08, 2);
    const slots = new T.InstancedMesh(slotGeo, new T.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 }), 25); slots.receiveShadow = true; slots.frustumCulled = false; sc.add(slots);
    // rounded tile geometry (unit size, scaled per tile)
    const tileGeo = NK3D.roundedBox(1, 1, 1, 0.12, 4);
    const highlight = new T.Mesh(new T.RingGeometry(0.55, 0.62, 48), new T.MeshBasicMaterial({ color: 0xfbbf24 })); highlight.rotation.x = -Math.PI / 2; highlight.visible = false; sc.add(highlight);
    const lamp = new T.PointLight(0xffe2b8, 6, 12, 2); lamp.position.set(-1.5, 3.2, -1); sc.add(lamp);
    S3 = { sc, slots, tileGeo, meshes: new Map(), highlight, slotN: 0 };
  }
  function layoutSlots() {
    const n = N || 4;
    if (S3.slotN === n) return;
    S3.slotN = n;
    const M = new T.Matrix4();
    let i = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const p = cellPos(x, y), w = p.s / U;
      M.makeScale(w, 1, w); M.setPosition(V.toWorld(p.x + p.s / 2, p.y + p.s / 2, 0.11));
      S3.slots.setMatrixAt(i++, M);
    }
    S3.slots.count = i; S3.slots.instanceMatrix.needsUpdate = true;
  }
  const uiRect = {};
  function render(c, dt) {
    dt = dt || 1 / 60;
    if (!V || !S3) { c.fillStyle = '#9fb3c8'; c.font = '700 16px system-ui'; c.textAlign = 'center'; c.fillText('Loading 3D…', W / 2, H / 2); return; }
    if (!N) { V.orbit(dt, 0.04); } else if (V.cam.yaw !== 0) V.setYaw(0);
    layoutSlots();
    // tiles
    const seen = new Set();
    if (grid) {
      const k = animT > 0 ? 1 - animT / 0.11 : 1;
      const e = 1 - Math.pow(1 - k, 3);
      for (const t of tiles) {
        let m = S3.meshes.get(t);
        if (!m) { m = new T.Mesh(S3.tileGeo, tileMaterial(t.v)); m.castShadow = m.receiveShadow = true; S3.sc.add(m); S3.meshes.set(t, m); m.userData.v = t.v; }
        if (m.userData.v !== t.v) { m.material = tileMaterial(t.v); m.userData.v = t.v; }
        seen.add(t);
        const a = cellPos(t.px, t.py), b = cellPos(t.x, t.y);
        const x = a.x + (b.x - a.x) * e, y = a.y + (b.y - a.y) * e;
        const sz = (b.s / U) * 0.94 * (0.3 + 0.7 * t.born) * (t.pop > 0 ? 1 + Math.sin((t.pop / 0.18) * Math.PI) * 0.12 : 1);
        const h = 0.18 + Math.log2(t.v) * 0.035;
        m.scale.set(sz, h, sz);
        V.toWorld(x + b.s / 2, y + b.s / 2, 0.12 + h / 2 + (t.pop > 0 ? Math.sin((t.pop / 0.18) * Math.PI) * 0.15 : 0), m.position);
      }
    } else {
      // attract: a showcase stack of tiles
      const vals = [2, 8, 32, 128, 512, 2048];
      vals.forEach((v, i) => {
        const key = 'demo' + i; let m = S3.meshes.get(key);
        if (!m) { m = new T.Mesh(S3.tileGeo, tileMaterial(v)); m.castShadow = true; S3.sc.add(m); S3.meshes.set(key, m); }
        seen.add(key);
        const p = cellPos(i % 4, (i / 4) | 0), h = 0.18 + Math.log2(v) * 0.035;
        m.scale.set(p.s / U * 0.94, h, p.s / U * 0.94);
        V.toWorld(p.x + p.s / 2, p.y + p.s / 2 + 80, 0.12 + h / 2 + Math.abs(Math.sin(performance.now() / 600 + i)) * 0.2, m.position);
      });
    }
    for (const [t, m] of S3.meshes) if (!seen.has(t)) { S3.sc.remove(m); S3.meshes.delete(t); }
    // swap selection ring
    S3.highlight.visible = !!(tool === 'swap' && swapFirst);
    if (S3.highlight.visible) { const p = cellPos(swapFirst.x, swapFirst.y); V.toWorld(p.x + p.s / 2, p.y + p.s / 2, 0.6, S3.highlight.position); const s = p.s / U * 0.85; S3.highlight.scale.set(s, s, s); }
    V.syncParticles(0.5);
    V.render(dt);

    // ── overlay UI anchored to the board's on-screen rectangle ──
    const tl = V.project(BOARD.x, BOARD.y, 0.2), tr = V.project(BOARD.x + BOARD.s, BOARD.y, 0.2), bl = V.project(BOARD.x, BOARD.y + BOARD.s, 0.2), br = V.project(BOARD.x + BOARD.s, BOARD.y + BOARD.s, 0.2);
    const top = Math.min(tl.y, tr.y), bottom = Math.max(bl.y, br.y), left = Math.min(bl.x, tl.x), right = Math.max(br.x, tr.x), cx = (left + right) / 2;
    const uw = Math.max(420, right - left);
    const ux = cx - uw / 2;
    NKArcade.glowText(c, 'FUSION', ux + 70, top - 62, 34, '#fbbf24');
    c.font = '900 34px system-ui'; c.fillStyle = '#fb7185'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('2048', ux + 146, top - 60);
    const box = (x, label, val) => {
      c.fillStyle = 'rgba(15,23,42,.82)'; NKArcade.roundRect(c, x, top - 92, 112, 54, 12); c.fill();
      c.strokeStyle = 'rgba(251,191,36,.25)'; c.stroke();
      c.fillStyle = 'rgba(255,255,255,.55)'; c.font = '700 11px system-ui'; c.textAlign = 'center'; c.fillText(label, x + 56, top - 77);
      c.fillStyle = '#fff'; c.font = '900 21px system-ui'; c.fillText(String(val), x + 56, top - 54);
    };
    box(ux + uw - 236, 'SCORE', grid ? score.toLocaleString() : 0);
    box(ux + uw - 116, 'BEST', A.getBest().toLocaleString());
    c.textAlign = 'left'; c.font = '13px system-ui'; c.fillStyle = 'rgba(255,255,255,.7)';
    c.fillText(N ? (A.mode === 'rush' ? `Rush — ${Math.ceil(timeLeft)}s left` : A.mode === 'mega' ? 'Mega 5×5' : 'Classic 4×4') : '', ux, top - 20);
    if (tool) { c.fillStyle = '#fbbf24'; c.textAlign = 'right'; c.fillText(tool === 'hammer' ? 'Click a tile to smash it' : swapFirst ? 'Click the second tile' : 'Click the first tile to swap', ux + uw, top - 20); }
    const bw = (uw - 24) / 3, by = bottom + 36;
    BTN.forEach((b, i) => { b.x = ux + i * (bw + 12); b.y = by; b.w = bw; });
    for (const b of BTN) {
      const enabled = grid && (b.id === 'undo' ? undos > 0 : b.id === 'hammer' ? hammer > 0 : swap > 0);
      const active = tool === b.id;
      const bg = c.createLinearGradient(0, b.y - 22, 0, b.y + 20);
      bg.addColorStop(0, active ? '#fde68a' : enabled ? '#78350f' : '#1e293b'); bg.addColorStop(1, active ? '#f59e0b' : enabled ? '#451a03' : '#0f172a');
      c.fillStyle = bg; NKArcade.roundRect(c, b.x, b.y - 22, b.w, 42, 12); c.fill();
      c.strokeStyle = enabled ? 'rgba(251,191,36,.5)' : 'rgba(255,255,255,.06)'; c.stroke();
      c.fillStyle = active ? '#1a1000' : enabled ? '#fde68a' : 'rgba(255,255,255,.35)';
      c.font = '800 14px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(grid ? b.label() : b.id, b.x + b.w / 2, b.y);
    }
    V.drawFloaters(c, 0.8);
    const midY = (top + bottom) / 2;
    ENDBTN.x = cx - 80; ENDBTN.y = midY + 22;
    if (grid && alive && stuckNoPowers()) {
      c.fillStyle = 'rgba(5,8,13,.88)'; NKArcade.roundRect(c, cx - 220, midY - 70, 440, 140, 14); c.fill();
      c.fillStyle = '#fff'; c.font = '900 22px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('No moves left!', cx, midY - 40);
      c.fillStyle = 'rgba(255,255,255,.7)'; c.font = '14px system-ui';
      c.fillText(`Use ${[undos && 'Undo', hammer && 'Hammer', swap && 'Swap'].filter(Boolean).join(' / ')} — or end the run (E)`, cx, midY - 10);
      c.fillStyle = '#fb7185'; NKArcade.roundRect(c, ENDBTN.x, ENDBTN.y, ENDBTN.w, ENDBTN.h, 10); c.fill();
      c.fillStyle = '#fff'; c.font = '800 15px system-ui'; c.fillText('End run', cx, ENDBTN.y + 20);
    }
    if (comboText) { c.globalAlpha = Math.min(1, comboText.t * 2); NKArcade.glowText(c, comboText.txt, cx, top - 4, 22, '#fb7185'); c.globalAlpha = 1; }
  }

  // score so far counts even if you quit mid-run (Hub, menu, restart, closing the tab)
  A.liveScore = () => ({ score, text: `Max ${grid ? Math.max(...tiles.map((t) => t.v), 0) : 0} · ${A.mode} (quit)` });
  A.run(update, render);
})();
