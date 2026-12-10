/* Hoop Flick — flick the ball into the hoop. Nikolympia Games.
 * Swipe up (or drag with the mouse) to shoot: the swipe's length sets the power, its angle the aim.
 * Arcade: 60 seconds, the hoop starts moving at 10 baskets. Streak: keep scoring — three misses and it's over.
 * Score: 2 per basket, 3 for a swish (no rim), +1 per basket while on fire (3 in a row). */
import NK3D from '../nk3d.js';
import * as THREE from 'three';

(function () {
  'use strict';
  const G = 9.8 * 1.15;
  const BR = 0.12;                     // ball radius (m)
  const RIM_R = 0.23, RIM_Y = 3.05;    // rim radius and height
  const START = new THREE.Vector3(0, 1.4, 0);
  const A = NKArcade.create({
    three: true,
    id: 'hoop-flick',
    collection: 'hoop_flick_leaderboard',
    title: 'Hoop Flick',
    tagline: 'Flick the ball, sink the shot. Swishes score extra.',
    width: 960, height: 600,
    accent: '#fb923c', accent2: '#facc15',
    unit: (s) => Number(s).toLocaleString() + ' pts',
    xpFromScore: (s) => s / 1.5,
    controls: 'Swipe up to shoot (drag with the mouse on a computer) — longer swipe = more power',
    modes: [
      { id: 'arcade', name: 'Arcade 60s', desc: 'Score as much as you can in 60 seconds.' },
      { id: 'streak', name: 'Streak', desc: 'No clock — three misses and you are out.' },
    ],
    howTo: [
      '<b>Swipe up</b> from the ball toward the hoop (or drag with the mouse). A longer, faster swipe throws harder; swipe left or right to aim.',
      'A basket is worth <b>2</b>. A <b>swish</b> (nothing but net) is worth <b>3</b>.',
      'Score three in a row and you are <b>on fire</b>: +1 on every basket until you miss.',
      'In Arcade the hoop starts sliding after 10 baskets. In Streak mode three misses end the run.',
    ],
    achievements: [
      { id: 'first', name: 'Nothing But Net', desc: 'Score a swish.' },
      { id: 'fire', name: 'On Fire', desc: 'Score 3 baskets in a row.' },
      { id: 'streak10', name: 'Hot Hand', desc: 'Score 10 baskets in a row.' },
      { id: 'a40', name: 'Buzzer Beater', desc: 'Score 40 points in Arcade.' },
      { id: 'a80', name: 'MVP', desc: 'Score 80 points in Arcade.' },
      { id: 's25', name: 'Iron Nerves', desc: 'Score 25 baskets in Streak mode.' },
      { id: 'bank', name: 'Off the Glass', desc: 'Bank a shot off the backboard.' },
    ],
  });

  let V = null, ball = null, hoop = null, rimMesh = null, net = null, board = null, shadow = null;
  let score = 0, made = 0, row = 0, misses = 0, timeLeft = 60, shot = null, hoopX = 0, hoopZ = -4.6, hoopT = 0, best = 0, onFire = false, over = false;
  const vel = new THREE.Vector3(), tmp = new THREE.Vector3();

  // ── pop text ──
  const popEl = document.createElement('div');
  const st = document.createElement('style');
  st.textContent = `.hf-pop{position:absolute;left:50%;top:20%;transform:translateX(-50%);z-index:6;pointer-events:none;font:900 34px system-ui,sans-serif;color:#fff;text-shadow:0 3px 14px rgba(0,0,0,.5);opacity:0;white-space:nowrap}.hf-pop.on{animation:hfPop .9s ease-out}@keyframes hfPop{0%{opacity:0;transform:translate(-50%,10px) scale(.8)}20%{opacity:1;transform:translate(-50%,0) scale(1.1)}100%{opacity:0;transform:translate(-50%,-24px)}}
  .hf-hint{position:absolute;left:50%;bottom:28%;transform:translateX(-50%);z-index:6;pointer-events:none;padding:10px 18px;border-radius:999px;background:rgba(0,0,0,.45);color:#fff;font:800 15px system-ui,sans-serif;animation:hfBob 1s ease-in-out infinite alternate}@keyframes hfBob{from{transform:translate(-50%,0)}to{transform:translate(-50%,-8px)}}`;
  document.head.appendChild(st);
  popEl.className = 'hf-pop'; A.stage.appendChild(popEl);
  const hint = document.createElement('div'); hint.className = 'hf-hint'; hint.textContent = '☝ Swipe up to shoot'; hint.style.display = 'none'; A.stage.appendChild(hint);
  function pop(t, col) { popEl.textContent = t; popEl.style.color = col || '#fff'; popEl.classList.remove('on'); void popEl.offsetWidth; popEl.classList.add('on'); }

  // ── shooting ──
  function resetBall() {
    shot = null;
    ball.position.copy(START); vel.set(0, 0, 0);
  }
  // fixed, fairly high launch angle (a real shooter's arc)
  const UP = 0.86, FWD = 0.45;
  function launch(s, vx) { vel.set(vx, s * UP, -s * FWD); shot = { t: 0, rim: false, board: false, scored: false, prevY: START.y }; A.sfx('jump'); hint.style.display = 'none'; }
  function shoot(dx, dy, dt) {
    if (shot || over || A.state !== 'playing') return;
    hint.style.display = 'none';
    // swipe in screen pixels → launch velocity; normalised by screen height so phones and desktops feel the same
    const h = A.canvas.clientHeight || 600;
    const len = Math.min(1.25, Math.max(0.12, -dy / h));
    const speed = 5.2 + len * 6.5 + Math.min(0.8, 0.12 / Math.max(0.06, dt));
    const side = THREE.MathUtils.clamp(dx / h, -0.6, 0.6);
    launch(speed, side * 4.5);
  }
  let drag = null;
  A.canvas.addEventListener('pointerdown', (e) => { if (A.state === 'playing') drag = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  addEventListener('pointerup', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, dt = (performance.now() - drag.t) / 1000;
    drag = null;
    if (dy < -20) shoot(dx, dy, dt);
  });
  // keyboard: Space = a medium straight shot aimed at the hoop (handy on desktop)
  A.onKey = (k) => {
    if ((k === ' ' || k === 'ArrowUp') && !shot && !over && A.state === 'playing') {
      // the speed that would land it, with a human-sized wobble so it isn't automatic
      const d = Math.abs(hoopZ) + 0.04, sp = Math.sqrt((G / 2) * d * d / (FWD * FWD * (UP / FWD * d - (RIM_Y - START.y)))) * (1 + (Math.random() - 0.5) * 0.05);
      launch(sp, hoopX / (d / (FWD * sp)) + (Math.random() - 0.5) * 0.2);
    }
  };

  function reset() {
    if (!V) return;
    score = 0; made = 0; row = 0; misses = 0; timeLeft = 60; best = 0; onFire = false; over = false; hoopX = 0; hoopT = 0;
    placeHoop(); resetBall();
    hint.style.display = '';
  }
  A.onStart = () => reset();
  A.onMenu = () => { hint.style.display = 'none'; };
  A.liveScore = () => ({ score, text: `${made} baskets · quit` });

  function placeHoop() { hoop.position.set(hoopX, 0, hoopZ); }

  function endShot() {
    if (!shot.scored) {
      row = 0; if (onFire) pop('Fire’s out', '#94a3b8'); onFire = false;
      if (A.mode === 'streak') { misses++; pop(`Miss ${misses}/3`, '#f87171'); if (misses >= 3) { finish(); return; } }
      else pop('Miss', '#94a3b8');
    }
    resetBall();
  }
  function finish() {
    if (over) return;
    over = true;
    A.sfx('lose');
    setTimeout(() => {
      if (A.state !== 'playing') return;
      if (A.mode === 'arcade') { if (score >= 40) A.unlock('a40'); if (score >= 80) A.unlock('a80'); }
      A.gameOver({
        score, title: A.mode === 'arcade' ? 'Time!' : 'Three misses',
        text: `${made} baskets · best run ${best}${A.mode === 'streak' ? ' · Streak' : ''}`,
        stats: [['Baskets', made], ['Best streak', best], ['Mode', A.mode === 'arcade' ? 'Arcade 60s' : 'Streak']],
      });
    }, 700);
  }

  // ── physics ──
  const rimPts = [];
  for (let i = 0; i < 24; i++) rimPts.push(new THREE.Vector3(Math.cos(i / 24 * Math.PI * 2) * RIM_R, RIM_Y, Math.sin(i / 24 * Math.PI * 2) * RIM_R));
  function step(dt) {
    const p = ball.position;
    vel.y -= G * dt;
    p.addScaledVector(vel, dt);
    const hx = hoop.position.x, hz = hoop.position.z;
    // backboard: plane behind the rim
    const bz = hz - RIM_R - 0.15;
    if (p.z - BR < bz && p.z > bz - 0.3 && Math.abs(p.x - hx) < 0.9 && p.y > RIM_Y - 0.25 && p.y < RIM_Y + 1.05 && vel.z < 0) {
      p.z = bz + BR; vel.z *= -0.55; vel.x *= 0.8; shot.board = true; A.sfx('hit');
    }
    // rim: bounce off the nearest point of the ring
    let near = null, nd = 1e9;
    for (const q of rimPts) { const d = tmp.set(q.x + hx, q.y, q.z + hz).distanceTo(p); if (d < nd) { nd = d; near = q; } }
    if (nd < BR + 0.02) {
      tmp.set(near.x + hx, near.y, near.z + hz); const n = p.clone().sub(tmp).normalize();
      const vn = vel.dot(n);
      if (vn < 0) { vel.addScaledVector(n, -1.6 * vn); vel.multiplyScalar(0.82); shot.rim = true; A.sfx('bounce'); }
      p.copy(tmp).addScaledVector(n, BR + 0.021);
    }
    // through the hoop: crossing the rim plane downward inside the ring
    if (!shot.scored && vel.y < 0 && p.y < RIM_Y && p.y > RIM_Y - 0.35 && Math.hypot(p.x - hx, p.z - hz) < RIM_R - BR * 0.4 && shot.prevY >= RIM_Y) basket();
    shot.prevY = p.y;
    // floor
    if (p.y < BR) { p.y = BR; vel.y *= -0.55; vel.x *= 0.8; vel.z *= 0.8; if (Math.abs(vel.y) > 1) A.sfx('step'); }
  }
  function basket() {
    shot.scored = true; made++; row++; best = Math.max(best, row);
    const swish = !shot.rim && !shot.board;
    let pts = swish ? 3 : 2;
    if (onFire) pts += 1;
    score += pts;
    if (swish) A.unlock('first');
    if (shot.board) A.unlock('bank');
    if (row === 3) { onFire = true; A.unlock('fire'); }
    if (row === 10) A.unlock('streak10');
    if (A.mode === 'streak' && made === 25) A.unlock('s25');
    pop(swish ? `SWISH +${pts}` : shot.board ? `BANK +${pts}` : `+${pts}`, onFire ? '#fb923c' : swish ? '#facc15' : '#fff');
    A.sfx(onFire ? 'levelup' : 'coin');
    net.userData.wave = 1;
  }

  function update(dt) {
    if (!V || over) return;
    if (A.mode === 'arcade') {
      timeLeft -= dt;
      if (timeLeft <= 0) { timeLeft = 0; finish(); }
      // after 10 baskets the hoop slides side to side, faster as you go
      if (made >= 10) { hoopT += dt * (0.6 + Math.min(1, (made - 10) / 20)); hoopX = Math.sin(hoopT) * 1.2; placeHoop(); }
    }
    if (shot) {
      shot.t += dt;
      const n = Math.ceil(dt / (1 / 240));
      for (let i = 0; i < n; i++) step(dt / n);
      const p = ball.position;
      if (shot.t > 2.6 || (shot.scored && p.y < 1.4) || (!shot.scored && vel.y < 0 && p.y < RIM_Y - 0.9 && shot.t > 0.5) || p.z < hoopZ - 3) endShot();
    }
    A.hud(`<span class="nk-h"><span>Score</span><b>${score}</b></span>${A.mode === 'arcade' ? `<span class="nk-h"><span>Time</span><b>${Math.ceil(timeLeft)}</b></span>` : `<span class="nk-h"><span>Misses</span><b>${misses}/3</b></span>`}<span class="nk-h"><span>Streak</span><b>${row}${onFire ? ' 🔥' : ''}</b></span>`);
  }

  function render(ctx, dt) {
    if (!V || !V.ready) return;
    const aspect = V.camera.aspect || 1.6, k = aspect < 1 ? Math.min(1.8, 0.95 / aspect) : 1;
    V.camera.position.set(0, 2.0 + (k - 1) * 0.5, 1.8 * k + 0.2);
    V.camera.lookAt(0, 2.5, hoopZ * 0.9);
    if (shot) ball.rotation.x -= dt * 10;
    ball.material.emissiveIntensity = onFire ? 0.6 + Math.sin(performance.now() / 80) * 0.25 : 0;
    shadow.position.set(ball.position.x, 0.01, ball.position.z); shadow.scale.setScalar(Math.max(0.3, 1.2 - ball.position.y * 0.2));
    if (net.userData.wave > 0) { net.userData.wave -= dt * 2; net.scale.y = 1 + Math.sin(net.userData.wave * 12) * 0.12 * net.userData.wave; }
    V.render(dt);
  }

  NK3D.setup(A, {
    hdr: 'empty_warehouse_01', bg: false, bgColor: 0x1a1d24, exposure: 0.95,
    sun: 1.8, sunDir: [0.3, 1, 0.6], hemi: 0.4, hemiSky: 0xfff1de, hemiGround: 0x553322,
    camera: { fov: 55, fit: () => {} }, textures: ['parquet'],
  }).then((v) => {
    V = v; const T = THREE;
    // court
    const floorMat = V.mat('parquet', { size: 1.6, roughness: 0.55, env: 0.6, color: 0xd9a066 });
    const floor = new T.Mesh(new T.PlaneGeometry(16, 20), floorMat); floor.rotation.x = -Math.PI / 2; floor.position.z = -4; floor.receiveShadow = true; V.scene.add(floor);
    V.fitRepeat && V.fitRepeat(floorMat, 16, 20, 1.6);
    const lineMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 });
    const key = new T.Mesh(new T.RingGeometry(1.75, 1.8, 48, 1, 0, Math.PI), lineMat); key.rotation.x = -Math.PI / 2; key.position.set(0, 0.012, -4.6); key.rotation.z = Math.PI; V.scene.add(key);
    const wall = new T.Mesh(new T.PlaneGeometry(16, 8), new T.MeshStandardMaterial({ color: 0x23324a, roughness: 0.9 })); wall.position.set(0, 4, -8); V.scene.add(wall);
    { const bc = document.createElement('canvas'); bc.width = 1024; bc.height = 160; const g2 = bc.getContext('2d');
      const gr = g2.createLinearGradient(0, 0, 1024, 0); gr.addColorStop(0, '#f97316'); gr.addColorStop(0.5, '#facc15'); gr.addColorStop(1, '#f97316');
      g2.fillStyle = '#0b1220'; g2.fillRect(0, 0, 1024, 160); g2.fillStyle = gr; g2.font = '900 96px system-ui, sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText('NIKOLYMPIA ARENA', 512, 84);
      const bt2 = new T.CanvasTexture(bc); bt2.colorSpace = T.SRGBColorSpace;
      const banner = new T.Mesh(new T.PlaneGeometry(9, 1.4), new T.MeshBasicMaterial({ map: bt2 })); banner.position.set(0, 6.3, -7.95); V.scene.add(banner);
      // arena lights along the top of the wall
      const lc = document.createElement('canvas'); lc.width = lc.height = 64; const lg = lc.getContext('2d'), rg = lg.createRadialGradient(32, 32, 1, 32, 32, 31); rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); lg.fillStyle = rg; lg.fillRect(0, 0, 64, 64);
      const lt = new T.CanvasTexture(lc);
      for (let i = -3; i <= 3; i++) { const sp = new T.Sprite(new T.SpriteMaterial({ map: lt, color: 0xfff1d6, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); sp.position.set(i * 2.3, 7.6, -7.8); sp.scale.setScalar(1.6); V.scene.add(sp); } }
    // hoop: pole, backboard, rim, net
    hoop = new T.Group();
    const pole = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, RIM_Y + 1, 12), new T.MeshStandardMaterial({ color: 0x2b2f36, metalness: 0.6, roughness: 0.4 })); pole.position.set(0, (RIM_Y + 1) / 2, -RIM_R - 0.65); pole.castShadow = true; hoop.add(pole);
    const arm = new T.Mesh(new T.BoxGeometry(0.1, 0.1, 0.5), pole.material); arm.position.set(0, RIM_Y + 0.3, -RIM_R - 0.4); hoop.add(arm);
    board = new T.Mesh(new T.BoxGeometry(1.8, 1.05, 0.05), new T.MeshPhysicalMaterial({ color: 0xe8f4ff, transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0, clearcoat: 1 }));
    board.position.set(0, RIM_Y + 0.42, -RIM_R - 0.15 - 0.025); hoop.add(board);
    const redM = new T.MeshBasicMaterial({ color: 0xef4444 });
    for (const [w, h, x, y] of [[0.6, 0.035, 0, RIM_Y + 0.47], [0.6, 0.035, 0, RIM_Y + 0.03], [0.035, 0.45, -0.3, RIM_Y + 0.25], [0.035, 0.45, 0.3, RIM_Y + 0.25]]) { const b = new T.Mesh(new T.BoxGeometry(w, h, 0.01), redM); b.position.set(x, y, -RIM_R - 0.12); hoop.add(b); }
    const frame = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1.8, 1.05, 0.05)), new T.LineBasicMaterial({ color: 0xef4444 })); frame.position.copy(board.position); hoop.add(frame);
    rimMesh = new T.Mesh(new T.TorusGeometry(RIM_R, 0.018, 10, 32), new T.MeshStandardMaterial({ color: 0xff5a1f, metalness: 0.5, roughness: 0.35 })); rimMesh.rotation.x = Math.PI / 2; rimMesh.position.y = RIM_Y; rimMesh.castShadow = true; hoop.add(rimMesh);
    net = new T.LineSegments(new T.WireframeGeometry(new T.CylinderGeometry(RIM_R, RIM_R * 0.6, 0.42, 12, 3, true)), new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }));
    net.position.y = RIM_Y - 0.21; net.userData.wave = 0; hoop.add(net);
    V.scene.add(hoop);
    // ball: orange with seams drawn on a canvas
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#e8701f'; g.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; g.fillRect(Math.random() * 256, Math.random() * 128, 1.5, 1.5); }
    g.strokeStyle = '#2a1408'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, 64); g.lineTo(256, 64); g.stroke();
    g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 128); g.moveTo(192, 0); g.lineTo(192, 128); g.stroke();
    g.beginPath(); g.ellipse(128, 64, 40, 64, 0, -Math.PI / 2, Math.PI / 2); g.stroke(); g.beginPath(); g.ellipse(0, 64, 40, 64, 0, -Math.PI / 2, Math.PI / 2); g.stroke(); g.beginPath(); g.ellipse(256, 64, 40, 64, 0, Math.PI / 2, Math.PI * 1.5); g.stroke();
    const bt = new T.CanvasTexture(c); bt.colorSpace = T.SRGBColorSpace;
    ball = new T.Mesh(new T.SphereGeometry(BR, 32, 20), new T.MeshStandardMaterial({ map: bt, roughness: 0.7, emissive: 0xff4500, emissiveIntensity: 0 }));
    ball.castShadow = true; V.scene.add(ball);
    shadow = new T.Mesh(new T.CircleGeometry(BR * 1.1, 20), new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; V.scene.add(shadow);
    const S = V.sun.shadow.camera; S.left = S.bottom = -6; S.right = S.top = 6; S.near = 1; S.far = 30; S.updateProjectionMatrix();
    V.sun.position.set(2, 10, 2); V.sun.target.position.set(0, 0, -3); V.sun.target.updateMatrixWorld();
    placeHoop(); resetBall();
    window.__hf = { shoot, launch, get ball() { return ball; }, get vel() { return vel; }, get shot() { return shot; }, step: (n) => { for (let i = 0; i < n && A.state === 'playing'; i++) update(1 / 60); } };
  }).catch((e) => console.error('3D init failed', e));

  A.run(update, render);
})();
