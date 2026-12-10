/* Helix Drop — spin the tower, drop the ball through the gaps, never touch red. Nikolympia Games.
 * Drag (or ← →) to rotate the helix. Fall through 3+ rings without bouncing to become a fireball
 * that smashes the next ring, red or not. Score: +1 per ring, more while the combo lasts. */
import NK3D from '../nk3d.js';
import * as THREE from 'three';

(function () {
  'use strict';
  const SEG = 12, SEG_A = Math.PI * 2 / SEG;
  const GAP = 3.4;                 // vertical distance between rings
  const R_OUT = 3.1, R_BALL = 2.05, BALL = 0.34;
  const GRAV = 32, BOUNCE = 11.5;
  const A = NKArcade.create({
    three: true,
    id: 'helix-drop',
    collection: 'helix_drop_leaderboard',
    title: 'Helix Drop',
    tagline: 'Spin the tower. Drop through the gaps. Never touch red.',
    width: 960, height: 600,
    accent: '#38bdf8', accent2: '#f43f5e',
    unit: (s) => Number(s).toLocaleString() + ' pts',
    xpFromScore: (s) => s / 3,
    controls: 'Drag left / right (or ← → / A D) to spin the tower',
    modes: [
      { id: 'classic', name: 'Classic', desc: 'Endless tower. Red grows as you go down.' },
      { id: 'hard', name: 'Inferno', desc: 'More red from the start, narrower gaps.' },
    ],
    howTo: [
      '<b>Drag</b> sideways (or hold ← →) to spin the tower under the bouncing ball.',
      'Line up a <b>gap</b> and the ball drops to the next ring. Every ring you pass scores.',
      '<b>Red</b> segments end the run — don\'t bounce on them.',
      'Drop through <b>3 rings in a row</b> without bouncing and the ball becomes a <b>fireball</b> that smashes the next ring, even red.',
      'The longer your drop streak, the more each ring is worth.',
    ],
    achievements: [
      { id: 'r25', name: 'Going Down', desc: 'Pass 25 rings.' },
      { id: 'r75', name: 'Deep Dive', desc: 'Pass 75 rings.' },
      { id: 'r150', name: 'Core Sample', desc: 'Pass 150 rings.' },
      { id: 'r300', name: 'Bottomless', desc: 'Pass 300 rings.' },
      { id: 'fire', name: 'Fireball', desc: 'Smash a ring as a fireball.' },
      { id: 'fire10', name: 'Wrecking Ball', desc: 'Smash 10 rings in one run.' },
      { id: 'combo6', name: 'Free Fall', desc: 'Drop through 6 rings without bouncing.' },
      { id: 'inferno50', name: 'Fireproof', desc: 'Pass 50 rings in Inferno mode.' },
    ],
  });

  const THEMES = [
    { ring: 0x14b8a6, pole: 0xdbe4ea, ball: 0xf43f5e, bgA: '#0b2f3d', bgB: '#4fb3cc' },
    { ring: 0xf59e0b, pole: 0xeee3d3, ball: 0x4f46e5, bgA: '#3a1c0b', bgB: '#f0a32a' },
    { ring: 0x8b5cf6, pole: 0xe4def5, ball: 0x06b6d4, bgA: '#1d0f3d', bgB: '#9a7cf0' },
    { ring: 0x22c55e, pole: 0xdcebe0, ball: 0xf97316, bgA: '#0a2a1a', bgB: '#58c98a' },
    { ring: 0xec4899, pole: 0xf0dde8, ball: 0x0ea5e9, bgA: '#3d0c27', bgB: '#f07ab4' },
  ];

  let V = null, root = null, helix = null, pole = null, ball = null, trail = [], geoSeg = null, geoSplat = null, matRed = null, matPole = null, matBall = null;
  let rings = [], nextRingY = 0, ringIndex = 0, rot = 0, rotVel = 0, by = 0, vy = 0, camY = 0;
  let score = 0, passed = 0, combo = 0, smashes = 0, dead = false, theme = THEMES[0], themeIdx = 0, fire = false;
  const flying = [];

  // ── background gradient ──
  const bgC = document.createElement('canvas'); bgC.width = 2; bgC.height = 256;
  const bgX = bgC.getContext('2d'); const bgTex = new THREE.CanvasTexture(bgC); bgTex.colorSpace = THREE.SRGBColorSpace;
  function paintBg(t) { const g = bgX.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, t.bgB); g.addColorStop(1, t.bgA); bgX.fillStyle = g; bgX.fillRect(0, 0, 2, 256); bgTex.needsUpdate = true; }

  // ── HUD pop ──
  const popEl = document.createElement('div'); popEl.className = 'hd-pop';
  const st = document.createElement('style');
  st.textContent = `.hd-pop{position:absolute;left:50%;top:18%;transform:translateX(-50%);z-index:6;pointer-events:none;font:900 32px system-ui,sans-serif;color:#fff;text-shadow:0 3px 14px rgba(0,0,0,.4);opacity:0;white-space:nowrap}.hd-pop.on{animation:hdPop .8s ease-out}@keyframes hdPop{0%{opacity:0;transform:translate(-50%,10px) scale(.8)}20%{opacity:1;transform:translate(-50%,0) scale(1.1)}100%{opacity:0;transform:translate(-50%,-20px)}}
  .hd-level{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);z-index:6;pointer-events:none;width:min(320px,70%);height:8px;border-radius:4px;background:rgba(255,255,255,.25);overflow:hidden}.hd-level i{display:block;height:100%;width:0;background:#fff;transition:width .2s}`;
  document.head.appendChild(st);
  A.stage.appendChild(popEl);
  const lvlEl = document.createElement('div'); lvlEl.className = 'hd-level'; lvlEl.innerHTML = '<i></i>'; A.stage.appendChild(lvlEl);
  function pop(t) { popEl.textContent = t; popEl.classList.remove('on'); void popEl.offsetWidth; popEl.classList.add('on'); }

  // ── rings ──
  function makeRing(i) {
    const hard = A.mode === 'hard';
    const d = Math.min(1, i / 160);
    const types = new Array(SEG).fill(1);
    const gapLen = Math.max(1, Math.round((hard ? 2.2 : 3) - d * 1.4 + Math.random() * 0.8));
    const gapAt = (Math.random() * SEG) | 0;
    for (let k = 0; k < gapLen; k++) types[(gapAt + k) % SEG] = 0;
    if (i > 2) {
      const reds = Math.min(6, Math.floor((hard ? 1.5 : 0) + d * 4 + Math.random() * (1 + d * 2)));
      for (let k = 0; k < reds; k++) { const s = (Math.random() * SEG) | 0; if (types[s] === 1) types[s] = 2; }
    }
    // a few rings fully open except some floor, to keep the rhythm varied
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: theme.ring, roughness: 0.6, metalness: 0, transparent: true, opacity: 1, envMapIntensity: 0.2 });
    const red = matRed.clone(); red.transparent = true;
    for (let k = 0; k < SEG; k++) {
      if (!types[k]) continue;
      const m = new THREE.Mesh(geoSeg, types[k] === 2 ? red : mat);
      m.rotation.y = k * SEG_A; m.castShadow = true; m.receiveShadow = true;
      g.add(m);
    }
    const y = nextRingY;
    g.position.y = y;
    helix.add(g);
    const ring = { i, y, g, types, mat, red, passed: false };
    rings.push(ring);
    nextRingY -= GAP;
    return ring;
  }
  function ensureRings() {
    while (nextRingY > by - GAP * 14) makeRing(ringIndex++);
    for (let k = rings.length - 1; k >= 0; k--) { const r = rings[k]; if (r.passed && r.y > camY + 14) { helix.remove(r.g); rings.splice(k, 1); } }
  }

  function reset() {
    if (!V) return;
    for (const r of rings) helix.remove(r.g);
    for (const f of flying) helix.remove(f.g);
    rings = []; flying.length = 0; nextRingY = 0; ringIndex = 0;
    themeIdx = (Math.random() * THEMES.length) | 0; setTheme(THEMES[themeIdx]);
    rot = 0; rotVel = 0; helix.rotation.y = 0;
    by = 2.2; vy = 0; camY = by; score = 0; passed = 0; combo = 0; smashes = 0; dead = false; fire = false;
    ball.visible = true; ball.scale.setScalar(1);
    ensureRings();
    lvlEl.querySelector('i').style.width = '0%';
  }
  function setTheme(t) {
    theme = t; paintBg(t);
    matPole.color.setHex(t.pole); matBall.color.setHex(t.ball); matBall.emissive.setHex(t.ball);
    for (const r of rings) r.mat.color.setHex(t.ring);
    if (V.scene.fog) V.scene.fog.color.set(t.bgA);
  }
  A.onStart = () => reset();
  A.liveScore = () => ({ score, text: `${passed} rings · quit` });

  // ── input: drag anywhere / arrows ──
  let drag = null;
  A.canvas.addEventListener('pointerdown', (e) => { if (A.state === 'playing') drag = { x: e.clientX, id: e.pointerId }; });
  addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id || A.state !== 'playing') return;
    const dx = e.clientX - drag.x; drag.x = e.clientX;
    rot += dx * (Math.PI * 1.6 / Math.max(320, A.canvas.clientWidth));
  });
  addEventListener('pointerup', () => { drag = null; }); addEventListener('pointercancel', () => { drag = null; });

  function segAt(r) {
    // the ball sits at world angle 0 (toward the camera); find the ring segment under it
    let a = (-(rot) % (Math.PI * 2) + Math.PI * 2 + SEG_A / 2) % (Math.PI * 2);
    return Math.floor(a / SEG_A) % SEG;
  }

  function passRing(r, smashed) {
    r.passed = true;
    passed++; combo++;
    score += Math.min(4, combo) * (smashed ? 2 : 1);
    if (passed === 25) A.unlock('r25'); if (passed === 75) A.unlock('r75'); if (passed === 150) A.unlock('r150'); if (passed === 300) A.unlock('r300');
    if (passed === 50 && A.mode === 'hard') A.unlock('inferno50');
    if (combo === 6) A.unlock('combo6');
    // burst the ring outward
    flying.push({ g: r.g, t: 0 });
    r.g = new THREE.Group();
    A.sfx(smashed ? 'explode' : combo >= 2 ? 'coin' : 'step');
    if (combo >= 3 && !fire) { fire = true; pop('🔥 FIREBALL'); }
    else if (combo >= 2 && !smashed) pop('+' + Math.min(4, combo));
    lvlEl.querySelector('i').style.width = ((passed % 25) / 25 * 100) + '%';
    if (passed % 25 === 0) { themeIdx = (themeIdx + 1) % THEMES.length; setTheme(THEMES[themeIdx]); pop(`LEVEL ${passed / 25 + 1}`); A.sfx('levelup'); }
  }

  function update(dt) {
    if (!V) return;
    // rotation from keys, with a little inertia for smoothness
    const k = A.keys;
    const want = ((k.ArrowLeft || k.a || k.q) ? 1 : 0) - ((k.ArrowRight || k.d) ? 1 : 0);
    rotVel += (want * 4.2 - rotVel) * Math.min(1, dt * 12);
    rot += rotVel * dt;
    // flying ring pieces
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i]; f.t += dt;
      f.g.scale.setScalar(1 + f.t * 2.2); f.g.position.y += dt * 4;
      for (const m of f.g.children) if (m.material) m.material.opacity = Math.max(0, 1 - f.t * 2.6);
      if (f.t > 0.4) { helix.remove(f.g); flying.splice(i, 1); }
    }
    if (dead) { ball.scale.y = Math.max(0.25, ball.scale.y - dt * 6); return; }
    // ball physics
    vy = Math.max(-22, vy - GRAV * dt);   // terminal velocity
    const ny = by + vy * dt;
    for (const r of rings) {
      if (r.passed) continue;
      const top = r.y + 0.2 + BALL;
      if (by >= top - 0.01 && ny < top) {
        const s = segAt(r), t = r.types[s];
        if (fire) {
          // fireball: smash through whatever is there
          smashes++; A.unlock('fire'); if (smashes === 10) A.unlock('fire10');
          A.shake(6); passRing(r, true);
          fire = false; combo = 0;
          vy = -4;
          by = top - 0.05;
          return;
        }
        if (t === 0) continue;                        // gap: fall through
        if (t === 2) { die(); by = top; return; }
        // bounce
        vy = BOUNCE; by = top; combo = 0;
        A.sfx('bounce');
        splat(r, s);
        return;
      }
      if (ny < r.y - 0.4 && !r.passed) passRing(r, false);
    }
    by = ny;
    ensureRings();
    A.hud(`<span class="nk-h"><span>Score</span><b>${score}</b></span><span class="nk-h"><span>Rings</span><b>${passed}</b></span><span class="nk-h"><span>Level</span><b>${Math.floor(passed / 25) + 1}</b></span>`);
  }
  function splat(r, s) {
    const m = new THREE.Mesh(geoSplat, new THREE.MeshBasicMaterial({ color: theme.ball, transparent: true, opacity: 0.85, depthWrite: false }));
    const a = -rot;     // local angle under the ball
    m.position.set(Math.sin(a) * R_BALL, 0.21, Math.cos(a) * R_BALL);
    m.rotation.x = -Math.PI / 2; m.scale.setScalar(0.7 + Math.random() * 0.5);
    r.g.add(m);
    if (r.g.children.length > SEG + 6) r.g.remove(r.g.children[SEG]);
  }
  function die() {
    dead = true;
    A.sfx('lose'); A.shake(8);
    setTimeout(() => {
      if (A.state !== 'playing') return;
      A.gameOver({
        score, title: 'Touched the red!',
        text: `${passed} rings · level ${Math.floor(passed / 25) + 1}${A.mode === 'hard' ? ' · Inferno' : ''}`,
        stats: [['Rings passed', passed], ['Level', Math.floor(passed / 25) + 1], ['Rings smashed', smashes], ['Mode', A.mode === 'hard' ? 'Inferno' : 'Classic']],
      });
    }, 900);
  }

  function render(ctx, dt) {
    if (!V || !V.ready) return;
    if (!rings.length) reset();
    if (A.state === 'menu') rot += dt * 0.4;
    helix.rotation.y = rot;
    // camera only moves down (like the ball's progress)
    camY += (Math.min(camY, by) - camY) * Math.min(1, dt * 6);
    const aspect = V.camera.aspect || 1.6, k = aspect < 1 ? Math.min(2.1, 1.05 / aspect) : 1.15;
    V.camera.position.set(0, camY + 5.5 * k, 10.5 * k);
    V.camera.lookAt(0, camY - 1.6, 0);
    ball.position.set(0, by, R_BALL);
    if (!dead) { const sq = vy > 0 && by < (rings.find((r) => !r.passed) || { y: -99 }).y + 1.2 ? 0.85 : 1; ball.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq)); }
    matBall.emissiveIntensity = fire ? 1.6 + Math.sin(performance.now() / 60) * 0.4 : 0.25;
    if (fire) matBall.emissive.setHex(0xff5a1f); else matBall.emissive.setHex(theme.ball);
    // trail
    trail.forEach((t, i) => { const f = (i + 1) / trail.length; t.position.set(0, by + (i + 1) * 0.22 * Math.min(1, -vy / 12), R_BALL); t.scale.setScalar(Math.max(0.01, 0.8 - f * 0.7)); t.material.opacity = vy < -6 ? 0.35 * (1 - f) : 0; t.material.color.copy(matBall.emissive); });
    pole.position.y = camY - 10;
    V.sun.position.set(5, camY + 12, 8); V.sun.target.position.set(0, camY - 4, 0); V.sun.target.updateMatrixWorld();
    V.render(dt);
  }

  NK3D.setup(A, {
    hdr: 'studio_small_03', bg: false, bgColor: 0x58c4dc, exposure: 0.8, envIntensity: 0.12,
    sun: 1.5, sunDir: [0.6, 1, 0.9], hemi: 0.35,
    camera: { fov: 42, fit: () => {} }, fog: [0x0f3b4c, 18, 46],
  }).then((v) => {
    V = v; root = new THREE.Group(); V.scene.add(root); V.scene.background = bgTex;
    helix = new THREE.Group(); root.add(helix);
    geoSeg = new THREE.CylinderGeometry(R_OUT, R_OUT, 0.4, 6, 1, false, -SEG_A / 2 + 0.012, SEG_A - 0.024);
    geoSplat = new THREE.CircleGeometry(0.32, 14);
    matRed = new THREE.MeshStandardMaterial({ color: 0xef233c, roughness: 0.6, envMapIntensity: 0.2, emissive: 0x7a0010, emissiveIntensity: 0.6 });
    matPole = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5, envMapIntensity: 0.35 });
    matBall = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.25, emissive: 0xfb7185, emissiveIntensity: 0.25 });
    pole = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 80, 24), matPole); pole.receiveShadow = true; root.add(pole);
    ball = new THREE.Mesh(new THREE.SphereGeometry(BALL, 24, 18), matBall); ball.castShadow = true; root.add(ball);
    for (let i = 0; i < 6; i++) { const t = new THREE.Mesh(new THREE.SphereGeometry(BALL, 12, 10), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); root.add(t); trail.push(t); }
    V.camera.far = 120; V.camera.updateProjectionMatrix();
    const S = V.sun.shadow.camera; S.left = S.bottom = -7; S.right = S.top = 7; S.near = 1; S.far = 40; S.updateProjectionMatrix();
    reset();
    window.__hd = { get by() { return by; }, get rings() { return rings; }, get rot() { return rot; }, set rot(v) { rot = v; }, segAt, step: (n) => { for (let i = 0; i < n && A.state === 'playing'; i++) update(1 / 60); } };
  }).catch((e) => console.error('3D init failed', e));

  A.run(update, render);
})();
