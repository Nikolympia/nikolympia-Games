/* Neon Slope — roll a ball down an endless neon slope. Steer, stay on the tiles, dodge red blocks. Nikolympia Games.
 * Score = metres travelled. The slope keeps getting faster. */
import NK3D from '../nk3d.js';
import * as THREE from 'three';

(function () {
  'use strict';
  const L = 2;            // row length (metres along the slope)
  const N = 5;            // lanes
  const LW = 1.6;         // lane width
  const HALF = N * LW / 2;
  const R = 0.34;         // ball radius
  const SLOPE = -0.2;     // tilt of the world (radians)
  const VIEW = 75;        // rows kept ahead
  const A = NKArcade.create({
    three: true,
    id: 'neon-slope',
    collection: 'neon_slope_leaderboard',
    title: 'Neon Slope',
    tagline: 'Roll down an endless neon slope. Steer, stay on the tiles, dodge the red.',
    width: 960, height: 600,
    accent: '#39ff88', accent2: '#22d3ee',
    unit: (s) => Number(s).toLocaleString() + ' m',
    xpFromScore: (s) => s / 20,
    controls: '← → / A D to steer · on phones hold the left or right side of the screen',
    modes: [
      { id: 'classic', name: 'Classic', desc: 'Starts gentle, speeds up as you roll.' },
      { id: 'hyper', name: 'Hyper', desc: 'Starts fast and stays mean.' },
    ],
    howTo: [
      'The ball rolls by itself and keeps <b>speeding up</b>. Steer with <b>← →</b> (or hold the left / right side of the screen).',
      'Stay on the glowing tiles — roll off an edge or into a hole and you fall.',
      '<b>Red blocks</b> end the run. Weave around them.',
      'Every metre counts. The colours change every 1,000 m.',
    ],
    achievements: [
      { id: 'm250', name: 'Rolling', desc: 'Roll 250 m.' },
      { id: 'm1000', name: 'Kilometre', desc: 'Roll 1,000 m.' },
      { id: 'm2500', name: 'Downhill Racer', desc: 'Roll 2,500 m.' },
      { id: 'm5000', name: 'Neon Legend', desc: 'Roll 5,000 m.' },
      { id: 'v40', name: 'Light Speed', desc: 'Reach 40 m/s.' },
      { id: 'hyper1000', name: 'Hyperdrive', desc: 'Roll 1,000 m in Hyper mode.' },
      { id: 'bridge', name: 'Tightrope', desc: 'Cross a one-lane bridge.' },
    ],
  });

  const THEMES = [0x39ff88, 0x22d3ee, 0xff4fd8, 0xffb020, 0x8b7bff];
  let sunSprite = null;
  let V = null, world = null, tilesIM = null, obsIM = null, ball = null, tileMat = null, glowMat = null, trail = [];
  const rows = new Map();
  let genRow = 0, safe = 2, sinceTurn = 0, bridge = 0, prevSafe = 2, trans = 0;
  let x = 0, z = 0, y = 0, vy = 0, vx = 0, v = 0, dist = 0, dead = null, theme = 0, started = false, onBridge = 0;
  const tmpM = new THREE.Matrix4(), tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(1, 1, 1);

  // ── track generation (a safe lane always runs through) ──
  function makeRow(r) {
    const d = Math.min(1, r / 1400) * (A.mode === 'hyper' ? 1 : 0.9) + (A.mode === 'hyper' ? 0.25 : 0);
    sinceTurn++;
    if (r > 12 && sinceTurn > 7 && Math.random() < 0.3) { prevSafe = safe; safe = Math.max(0, Math.min(N - 1, safe + (Math.random() < 0.5 ? -1 : 1))); sinceTurn = 0; trans = safe !== prevSafe ? 6 : 0; for (let q = 1; q <= 4; q++) { const pr = rows.get(r - q); if (pr) { pr.tiles[safe] = true; pr.obs[safe] = false; } } }
    if (r > 40 && bridge <= 0 && Math.random() < 0.012 + d * 0.012) bridge = 10 + ((Math.random() * 10) | 0);
    const tiles = new Array(N).fill(true), obs = new Array(N).fill(false);
    if (r > 8) {
      if (bridge > 0) { bridge--; for (let k = 0; k < N; k++) tiles[k] = k === safe; }
      else {
        for (let k = 0; k < N; k++) {
          if (k === safe) continue;
          if (Math.random() < 0.08 + d * 0.42) tiles[k] = false;
          else if (Math.random() < 0.04 + d * 0.14) obs[k] = true;
        }
      }
    }
    if (trans > 0) { trans--; tiles[prevSafe] = true; obs[prevSafe] = false; }   // both lanes stay open while the safe path shifts
    tiles[safe] = true; obs[safe] = false;
    const row = { r, tiles, obs, bridge: bridge > 0, safe };
    rows.set(r, row);
    return row;
  }
  function ensureRows() {
    const cur = Math.floor(-z / L);
    while (genRow < cur + VIEW) makeRow(genRow++);
    for (const k of rows.keys()) if (k < cur - 6) rows.delete(k);
  }
  function rebuildInstances() {
    let ti = 0, oi = 0;
    for (const row of rows.values()) {
      for (let k = 0; k < N; k++) {
        const cx = -HALF + LW * (k + 0.5), cz = -row.r * L - L / 2;
        if (row.tiles[k]) { tmpV.set(cx, -0.15, cz); tmpS.set(1, 1, 1); tmpM.compose(tmpV, tmpQ, tmpS); tilesIM.setMatrixAt(ti++, tmpM); }
        if (row.obs[k]) { tmpV.set(cx, 0.45, cz); tmpS.set(1, 1, 1); tmpM.compose(tmpV, tmpQ, tmpS); obsIM.setMatrixAt(oi++, tmpM); }
      }
    }
    tilesIM.count = ti; obsIM.count = oi;
    tilesIM.instanceMatrix.needsUpdate = true; obsIM.instanceMatrix.needsUpdate = true;
  }

  function reset() {
    if (!V) return;
    rows.clear(); genRow = 0; safe = 2; sinceTurn = 0; bridge = 0; prevSafe = 2; trans = 0;
    x = 0; z = 0; y = 0; vy = 0; vx = 0; dead = null; dist = 0; theme = 0; started = false; onBridge = 0;
    v = A.mode === 'hyper' ? 22 : 13;
    setTheme(0);
    ensureRows(); rebuildInstances();
    ball.visible = true;
  }
  function setTheme(i) { theme = i; const c = THEMES[i % THEMES.length]; tileMat.emissive.setHex(c); glowMat.color.setHex(c); for (const t of trail) t.material.color.setHex(c); if (V.scene.fog) V.scene.fog.color.setHex(0x12052a); }
  A.onStart = () => { reset(); started = true; music.start(); hint.style.display = ''; hint.style.opacity = 1; setTimeout(() => { hint.style.opacity = 0; }, 2600); setTimeout(() => { hint.style.display = 'none'; }, 3100); };
  A.liveScore = () => ({ score: Math.floor(dist), text: `${Math.floor(dist)} m · quit` });

  // ── synthwave loop: bass + arpeggio, scheduled ahead with WebAudio (follows the site's mute switch) ──
  const music = (() => {
    let ac = null, gain = null, timer = null, next = 0, step = 0;
    const muted = () => { try { return JSON.parse(localStorage.getItem('nk_muted') || 'false'); } catch (_) { return false; } };
    const PROG = [[45, 57, 60, 64], [41, 53, 57, 60], [43, 55, 59, 62], [40, 52, 55, 59]];   // Am F G Em (MIDI)
    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    function note(freq, t, len, type, vol) {
      const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(gain); o.start(t); o.stop(t + len + 0.02);
    }
    function tick() {
      const spb = 60 / 118 / 4;   // sixteenth notes at 118 bpm
      while (next < ac.currentTime + 0.25) {
        const chord = PROG[Math.floor(step / 16) % PROG.length], i = step % 16;
        if (i % 4 === 0) note(hz(chord[0] - 12), next, spb * 3.5, 'sawtooth', 0.09);
        note(hz(chord[1 + (i % 3)] + (i % 8 >= 4 ? 12 : 0)), next, spb * 0.9, 'square', 0.025);
        next += spb; step++;
      }
    }
    return {
      start() {
        if (muted()) return;
        try {
          if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); gain = ac.createGain(); const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2200; gain.connect(f); f.connect(ac.destination); }
          if (ac.state === 'suspended') ac.resume();
          gain.gain.value = 0.9; next = ac.currentTime + 0.05; step = 0;
          clearInterval(timer); timer = setInterval(tick, 80);
        } catch (_) {}
      },
      stop() { clearInterval(timer); timer = null; if (gain) gain.gain.setTargetAtTime(0, ac.currentTime, 0.1); },
    };
  })();
  A.onPause = () => music.stop();
  A.onResume = () => music.start();
  A.onMenu = () => music.stop();

  // first-run hint
  const hint = document.createElement('div');
  hint.textContent = matchMedia('(pointer:coarse)').matches ? '◀ hold left · hold right ▶' : '◀ ← → ▶ to steer';
  hint.style.cssText = 'position:absolute;left:50%;top:20%;transform:translateX(-50%);z-index:6;pointer-events:none;padding:10px 18px;border-radius:999px;background:rgba(0,0,0,.5);color:#fff;font:800 16px system-ui,sans-serif;display:none;transition:opacity .4s';
  A.stage.appendChild(hint);
  // ── input: keys, or hold a side of the screen ──
  let touchDir = 0;
  const touches = new Map();
  A.canvas.addEventListener('pointerdown', (e) => { touches.set(e.pointerId, e.clientX); upd(); });
  addEventListener('pointermove', (e) => { if (touches.has(e.pointerId)) { touches.set(e.pointerId, e.clientX); upd(); } });
  const end = (e) => { touches.delete(e.pointerId); upd(); };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
  function upd() { const r = A.canvas.getBoundingClientRect(); let d = 0; for (const cx of touches.values()) d += cx < r.left + r.width / 2 ? -1 : 1; touchDir = Math.sign(d); }

  function die(how) {
    if (dead) return;
    dead = { how, t: 0 }; music.stop();
    if (how === 'crash') { A.sfx('explode'); A.shake(10); } else { A.sfx('lose'); }
    setTimeout(() => {
      if (A.state !== 'playing') return;
      const s = Math.floor(dist);
      A.gameOver({
        score: s, title: how === 'crash' ? 'Smashed into red!' : 'Rolled off the edge',
        text: `${s} m · top ${Math.round(v)} m/s${A.mode === 'hyper' ? ' · Hyper' : ''}`,
        stats: [['Distance', s + ' m'], ['Top speed', Math.round(v) + ' m/s'], ['Mode', A.mode === 'hyper' ? 'Hyper' : 'Classic']],
      });
    }, 1000);
  }

  function update(dt) {
    if (!V || !started) return;
    if (dead) {
      dead.t += dt;
      if (dead.how === 'fall') { vy -= 30 * dt; y += vy * dt; z -= v * 0.6 * dt; }
      return;
    }
    const k = A.keys;
    const dir = (((k.ArrowRight || k.d) ? 1 : 0) - ((k.ArrowLeft || k.a || k.q) ? 1 : 0)) || touchDir;
    const latMax = 7 + v * 0.12;
    vx += (dir * latMax - vx) * Math.min(1, dt * 9);
    v = Math.min(A.mode === 'hyper' ? 48 : 44, v + dt * (A.mode === 'hyper' ? 0.5 : 0.38));
    if (v >= 40) A.unlock('v40');
    x += vx * dt; z -= v * dt; dist += v * dt / 2;   // score metres = half the world units (the slope is drawn at 2:1)
    // ground
    const r = Math.floor(-z / L), row = rows.get(r);
    const lane = Math.floor((x + HALF) / LW);
    const onTile = row && lane >= 0 && lane < N && row.tiles[lane];
    if (onTile && y <= 0.001) { y = 0; vy = 0; }
    else { vy -= 30 * dt; y += vy * dt; if (y < -0.6) { die('fall'); return; } }
    if (row && lane >= 0 && lane < N && row.obs[lane] && y < 0.9) {
      const cx = -HALF + LW * (lane + 0.5), cz = -r * L - L / 2;
      if (Math.abs(x - cx) < LW * 0.4 + R * 0.8 && Math.abs(z - cz) < 0.45 + R * 0.8) { die('crash'); return; }
    }
    if (row && row.bridge) onBridge += dt; else { if (onBridge > 1.2) A.unlock('bridge'); onBridge = 0; }
    const m = Math.floor(dist);
    if (m >= 250) A.unlock('m250'); if (m >= 1000) A.unlock('m1000'); if (m >= 2500) A.unlock('m2500'); if (m >= 5000) A.unlock('m5000');
    if (m >= 1000 && A.mode === 'hyper') A.unlock('hyper1000');
    const th = Math.floor(m / 1000);
    if (th !== theme) { setTheme(th); A.sfx('levelup'); }
    ensureRows();
    A.hud(`<span class="nk-h"><span>Distance</span><b>${m} m</b></span><span class="nk-h"><span>Speed</span><b>${Math.round(v)}</b></span>`);
  }

  // ── render ──
  const camLocal = new THREE.Vector3(), lookLocal = new THREE.Vector3();
  let lastRow = -1;
  function render(ctx, dt) {
    if (!V || !V.ready) return;
    if (!rows.size) reset();
    if (A.state === 'menu') { z -= 10 * dt; ensureRows(); }
    const r = Math.floor(-z / L);
    if (r !== lastRow) { lastRow = r; rebuildInstances(); }
    ball.position.set(x, R + y, z);
    ball.rotation.x -= v * dt / R * (A.state === 'playing' ? 1 : 0.5);
    ball.rotation.z -= vx * dt / R * 0.5;
    trail.forEach((t, i) => { t.position.set(x - vx * 0.01 * (i + 1), R + y, z + (i + 1) * 0.22); t.scale.setScalar(1 - i * 0.1); t.material.opacity = (dead ? 0 : 0.16) * (1 - i / trail.length); });
    // camera behind and above the ball, in the tilted frame
    const aspect = V.camera.aspect || 1.6, kk = aspect < 1 ? Math.min(1.9, 0.8 / aspect) : 1;
    camLocal.set(x * 0.55, 3.2 * kk, z + 6.2 * kk);
    lookLocal.set(x * 0.75, 0.2, z - 7);
    world.localToWorld(V.camera.position.copy(camLocal));
    world.localToWorld(lookLocal);
    V.camera.lookAt(lookLocal);
    if (sunSprite) { tmpV.set(x * 0.3, -18, z - 170); world.localToWorld(tmpV); sunSprite.position.copy(tmpV); }
    V.camera.fov = 62 + Math.min(16, v * 0.25); V.camera.updateProjectionMatrix();
    tmpV.set(x, 0, z); world.localToWorld(tmpV);
    V.sun.position.copy(tmpV).add(new THREE.Vector3(4, 14, 6)); V.sun.target.position.copy(tmpV); V.sun.target.updateMatrixWorld();
    glowMat.opacity = 0.55 + Math.sin(performance.now() / 300) * 0.1;
    V.render(dt);
  }

  NK3D.setup(A, {
    hdr: 'moonless_golf', bg: false, bgColor: 0x02040a, exposure: 1.0,
    sun: 0.6, sunDir: [0.3, 1, 0.4], hemi: 0.15,
    camera: { fov: 62, fit: () => {} }, fog: [0x12052a, 40, 150],
    bloom: { strength: 0.55, radius: 0.35, threshold: 0.55 },
  }).then((vv) => {
    V = vv;
    world = new THREE.Group(); world.rotation.x = SLOPE; V.scene.add(world);
    // synthwave sky: dark gradient and a striped sunset sun far down the slope
    { const bc = document.createElement('canvas'); bc.width = 2; bc.height = 256; const bg = bc.getContext('2d'), gr = bg.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, '#020208'); gr.addColorStop(0.55, '#12052a'); gr.addColorStop(1, '#3a0d4a'); bg.fillStyle = gr; bg.fillRect(0, 0, 2, 256);
      const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace; V.scene.background = bt; }
    { const sc = document.createElement('canvas'); sc.width = sc.height = 256; const g2 = sc.getContext('2d'), sg = g2.createLinearGradient(0, 20, 0, 236);
      sg.addColorStop(0, '#ffe066'); sg.addColorStop(0.5, '#ff6aa2'); sg.addColorStop(1, '#a03cff'); g2.fillStyle = sg; g2.beginPath(); g2.arc(128, 128, 108, 0, Math.PI * 2); g2.fill();
      g2.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 7; i++) { const yy = 140 + i * 14; g2.fillRect(0, yy, 256, 3 + i * 1.2); }
      const stex = new THREE.CanvasTexture(sc); stex.colorSpace = THREE.SRGBColorSpace;
      sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: stex, fog: false, depthWrite: false, transparent: true })); sunSprite.scale.set(70, 70, 1); sunSprite.renderOrder = -1; V.scene.add(sunSprite); }
    // tile texture: dark glass with a glowing border
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(3, 3, 122, 122);
    g.globalAlpha = 0.18; g.lineWidth = 2; g.beginPath(); g.moveTo(64, 8); g.lineTo(64, 120); g.moveTo(8, 64); g.lineTo(120, 64); g.stroke();
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    tileMat = new THREE.MeshStandardMaterial({ color: 0x070a10, roughness: 0.4, metalness: 0.35, emissive: THEMES[0], emissiveMap: tex, emissiveIntensity: 1.1, envMapIntensity: 0.2 });
    const tileGeo = new THREE.BoxGeometry(LW - 0.06, 0.3, L - 0.06);
    tilesIM = new THREE.InstancedMesh(tileGeo, tileMat, VIEW * N + 60); tilesIM.receiveShadow = true; tilesIM.frustumCulled = false; world.add(tilesIM);
    const obsMat = new THREE.MeshStandardMaterial({ color: 0x2a0508, emissive: 0xff2244, emissiveIntensity: 1.0, roughness: 0.4 });
    obsIM = new THREE.InstancedMesh(new V.RoundedBoxGeometry(LW * 0.8, 0.9, 0.9, 2, 0.08), obsMat, VIEW * N); obsIM.castShadow = true; obsIM.frustumCulled = false; world.add(obsIM);
    ball = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 20), new THREE.MeshStandardMaterial({ color: 0x9aa4b4, metalness: 0.9, roughness: 0.15 }));
    ball.castShadow = true; world.add(ball);
    // glowing ring around the ball
    glowMat = new THREE.MeshBasicMaterial({ color: THEMES[0], transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(R * 1.25, 0.04, 8, 32), glowMat); halo.rotation.x = Math.PI / 2; ball.add(halo);
    for (let i = 0; i < 8; i++) { const t = new THREE.Mesh(new THREE.SphereGeometry(R * (1 - i * 0.09), 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); world.add(t); trail.push(t); }
    trail.forEach((t) => { t.material = glowMat.clone(); });
    V.camera.far = 220; V.camera.updateProjectionMatrix();
    const S = V.sun.shadow.camera; S.left = S.bottom = -8; S.right = S.top = 8; S.near = 1; S.far = 50; S.updateProjectionMatrix();
    reset();
    window.__ns = { get x() { return x; }, set x(q) { x = q; }, get z() { return z; }, get dist() { return dist; }, rows, get safe() { return safe; }, step: (n) => { for (let i = 0; i < n && A.state === 'playing'; i++) update(1 / 60); } };
  }).catch((e) => console.error('3D init failed', e));

  A.run(update, render);
})();
