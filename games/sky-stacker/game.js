/* Sky Stacker — one-tap tower stacking in 3D. Nikolympia Games.
 * A slab slides in; tap to drop it. Whatever hangs over the edge is sliced off and falls.
 * Land it (almost) exactly for a PERFECT — chain perfects and the slab grows back. */
import NK3D from '../nk3d.js';
import * as THREE from 'three';

(function () {
  'use strict';
  const H = 0.6;                     // slab height
  const START = 3.2;                 // starting slab size
  const PERFECT = 0.09;              // how close counts as perfect
  const A = NKArcade.create({
    three: true,
    id: 'sky-stacker',
    collection: 'sky_stacker_leaderboard',
    title: 'Sky Stacker',
    tagline: 'Tap to drop. Stack as high as the sky. Perfect drops grow your tower back.',
    width: 960, height: 600,
    accent: '#a78bfa', accent2: '#f472b6',
    unit: (s) => Number(s).toLocaleString() + (Number(s) === 1 ? ' slab' : ' slabs'),
    xpFromScore: (s) => s * 1.2,
    tapOnDown: true,
    controls: 'Tap, click or press Space to drop the slab',
    modes: [
      { id: 'classic', name: 'Classic', desc: 'Calm start, faster as you climb.' },
      { id: 'fast', name: 'Turbo', desc: 'Fast from the first slab. For steady hands.' },
    ],
    howTo: [
      'A slab slides across the top of the tower. <b>Tap</b> (or press <b>Space</b>) to drop it.',
      'Any part that hangs over the edge is <b>sliced off</b> — your tower gets narrower.',
      'Drop it almost exactly on top for a <b>PERFECT</b>. Three perfects in a row and the slab grows back a little.',
      'Miss the tower completely and the run is over. Every slab is one point.',
    ],
    achievements: [
      { id: 'b10', name: 'Foundation', desc: 'Stack 10 slabs.' },
      { id: 'b25', name: 'High Rise', desc: 'Stack 25 slabs.' },
      { id: 'b50', name: 'Skyscraper', desc: 'Stack 50 slabs.' },
      { id: 'b100', name: 'Cloud Piercer', desc: 'Stack 100 slabs.' },
      { id: 'p5', name: 'Steady Hands', desc: '5 perfect drops in a row.' },
      { id: 'p10', name: 'Laser Focus', desc: '10 perfect drops in a row.' },
      { id: 'grow', name: 'Regrowth', desc: 'Grow the slab back with a perfect streak.' },
      { id: 't30', name: 'Turbo 30', desc: 'Stack 30 slabs in Turbo mode.' },
    ],
  });

  let V = null, root = null, geo = null;
  const popEl = document.createElement('div'); popEl.className = 'ss-pop';
  const pst = document.createElement('style');
  pst.textContent = `.ss-pop{position:absolute;left:50%;top:22%;transform:translateX(-50%);z-index:6;pointer-events:none;font:900 34px system-ui,sans-serif;color:#fff;text-shadow:0 3px 14px rgba(80,40,160,.55);opacity:0}.ss-pop.on{animation:ssPop .9s ease-out}@keyframes ssPop{0%{opacity:0;transform:translate(-50%,10px) scale(.8)}20%{opacity:1;transform:translate(-50%,0) scale(1.08)}100%{opacity:0;transform:translate(-50%,-24px) scale(1)}}`;
  document.head.appendChild(pst); A.stage.appendChild(popEl);
  // rising chime for perfect streaks (follows the site's mute switch)
  let ac = null;
  function chime(n) {
    try { if (JSON.parse(localStorage.getItem('nk_muted') || 'false')) return; } catch (_) {}
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const t = ac.currentTime, f = 523.25 * Math.pow(2, Math.min(n, 16) / 12);
      for (const [mul, vol] of [[1, 0.16], [2, 0.05]]) {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f * mul;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.55);
      }
    } catch (_) {}
  }
  function pop(t) { popEl.textContent = t; popEl.classList.remove('on'); void popEl.offsetWidth; popEl.classList.add('on'); }
  let stack = [], falling = [], cur = null, score = 0, combo = 0, bestCombo = 0, perfects = 0, dead = false, camY = 0, hue0 = 0;
  const bgTop = new THREE.Color(), bgBot = new THREE.Color();
  const bgCanvas = document.createElement('canvas'); bgCanvas.width = 2; bgCanvas.height = 256;
  const bgCtx = bgCanvas.getContext('2d'); const bgTex = new THREE.CanvasTexture(bgCanvas); bgTex.colorSpace = THREE.SRGBColorSpace;
  let lastBgH = -1;

  const colorAt = (i) => new THREE.Color().setHSL(((hue0 + i * 7.5) % 360) / 360, 0.72, 0.52);
  function slabMesh(w, d, i) {
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: colorAt(i), roughness: 0.55, metalness: 0.05, envMapIntensity: 0.25 }));
    m.scale.set(w, H, d); m.castShadow = true; m.receiveShadow = true;
    return m;
  }

  // ── run lifecycle ──
  function reset() {
    if (!V) return;
    for (const s of stack) root.remove(s.m);
    for (const f of falling) root.remove(f.m);
    if (cur) root.remove(cur.m);
    for (const r of rings) root.remove(r.l); rings.length = 0;
    stack = []; falling = []; cur = null; score = 0; combo = 0; bestCombo = 0; perfects = 0; dead = false; camY = 0;
    hue0 = Math.random() * 360;
    // base pillar
    const base = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: colorAt(-6).multiplyScalar(0.7), roughness: 0.6 }));
    base.scale.set(START, 8, START); base.position.y = -4 + H / 2; base.receiveShadow = true; base.castShadow = true;
    root.add(base);
    stack.push({ x: 0, z: 0, w: START, d: START, y: 0, m: base, base: true });
    spawn();
  }
  function speedNow() {
    const n = stack.length;
    return A.mode === 'fast' ? 5.2 + Math.min(4, n * 0.06) : 2.4 + Math.min(4.6, n * 0.07);
  }
  function spawn() {
    const top = stack[stack.length - 1], i = stack.length;
    const axis = i % 2 ? 'x' : 'z';
    const y = top.y + H;
    const m = slabMesh(top.w, top.d, i);
    root.add(m);
    cur = { axis, x: top.x, z: top.z, w: top.w, d: top.d, y, m, t: Math.random() < 0.5 ? -Math.PI / 2 : Math.PI / 2, range: 4.6 };   // always starts at the far edge
    placeCur();
  }
  function placeCur() {
    const off = Math.sin(cur.t) * cur.range;
    const top = stack[stack.length - 1];
    if (cur.axis === 'x') { cur.x = top.x + off; cur.z = top.z; } else { cur.z = top.z + off; cur.x = top.x; }
    cur.m.position.set(cur.x, cur.y, cur.z);
  }
  A.onStart = () => { reset(); };
  A.liveScore = () => ({ score, text: `${score} slabs · quit` });

  // ── drop ──
  function drop() {
    if (A.state !== 'playing' || dead || !cur) return;
    const top = stack[stack.length - 1];
    const ax = cur.axis, size = ax === 'x' ? 'w' : 'd';
    let delta = cur[ax] - top[ax];
    const over = Math.abs(delta);
    if (over >= top[size]) { miss(); return; }
    if (over <= PERFECT) {
      // perfect: snap on top
      delta = 0; cur[ax] = top[ax]; combo++; perfects++; bestCombo = Math.max(bestCombo, combo);
      chime(combo - 1);
      ring(cur.x, cur.y, cur.z, cur.w, cur.d);
      if (combo >= 3) {
        // grow back a little along this axis (never past the starting size)
        const g = Math.min(START - cur[size], 0.22);
        if (g > 0.01) { cur[size] += g; A.unlock('grow'); }
      }
      if (combo === 5) A.unlock('p5'); if (combo === 10) A.unlock('p10');
      pop(combo >= 2 ? `PERFECT ×${combo}` : 'PERFECT');
    } else {
      combo = 0;
      const keep = top[size] - over;
      const sign = Math.sign(delta);
      // the slice that falls
      const cutSize = over;
      const cut = { x: cur.x, z: cur.z, w: cur.w, d: cur.d };
      cut[size] = cutSize;
      cut[ax] = top[ax] + sign * (top[size] / 2 + cutSize / 2);
      const fm = slabMesh(cut.w, cut.d, stack.length);
      fm.position.set(cut.x, cur.y, cut.z); root.add(fm);
      falling.push({ m: fm, vy: 0, vr: (Math.random() - 0.5) * 3, ax, sign, vx: sign * 1.2 });
      // what stays
      cur[size] = keep;
      cur[ax] = top[ax] + delta / 2;
      A.sfx('brick');
    }
    cur.m.scale.set(cur.w, H, cur.d);
    cur.m.position.set(cur.x, cur.y, cur.z);
    stack.push({ x: cur.x, z: cur.z, w: cur.w, d: cur.d, y: cur.y, m: cur.m });
    score = stack.length - 1;
    if (score === 10) A.unlock('b10'); if (score === 25) A.unlock('b25'); if (score === 50) A.unlock('b50'); if (score === 100) A.unlock('b100');
    if (score === 30 && A.mode === 'fast') A.unlock('t30');
    cur = null;
    spawn();
  }
  function miss() {
    dead = true;
    const fm = cur.m;
    falling.push({ m: fm, vy: 0, vr: (Math.random() - 0.5) * 4, ax: cur.axis, sign: Math.sign(cur[cur.axis] - stack[stack.length - 1][cur.axis]) || 1, vx: 0 });
    cur = null;
    A.sfx('lose'); A.shake(6);
    setTimeout(() => {
      if (A.state !== 'playing') return;
      A.gameOver({
        score, title: score >= 50 ? 'What a tower!' : 'Tower topped out',
        text: `${score} slabs · best streak ${bestCombo}${A.mode === 'fast' ? ' · Turbo' : ''}`,
        stats: [['Slabs', score], ['Perfect drops', perfects], ['Best perfect streak', bestCombo], ['Mode', A.mode === 'fast' ? 'Turbo' : 'Classic']],
      });
    }, 1100);
  }
  A.onKey = (k) => { if (k === ' ' || k === 'Enter' || k === 'ArrowDown' || k === 's') drop(); };
  A.onTap = () => drop();

  // perfect ring effect
  const rings = [];
  function ring(x, y, z, w, d) {
    const g = new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.1, 0.02, d + 0.1));
    const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1 }));
    l.position.set(x, y - H / 2 + 0.02, z); root.add(l); rings.push({ l, t: 0 });
  }

  // ── update ──
  function update(dt) {
    if (!V) return;
    if (cur && !dead) { cur.t += dt * speedNow() / cur.range; placeCur(); }
    for (let i = falling.length - 1; i >= 0; i--) {
      const f = falling[i];
      f.vy -= 22 * dt; f.m.position.y += f.vy * dt;
      if (f.ax === 'x') { f.m.position.x += f.vx * dt; f.m.rotation.z -= f.vr * dt * f.sign; } else { f.m.position.z += f.vx * dt; f.m.rotation.x += f.vr * dt * f.sign; }
      if (f.m.position.y < camY - 30) { root.remove(f.m); falling.splice(i, 1); }
    }
    A.hud(`<span class="nk-h"><span>Slabs</span><b>${score}</b></span><span class="nk-h"><span>Perfect</span><b>${combo ? '×' + combo : '—'}</b></span>`);
  }

  // ── render ──
  function render(ctx, dt) {
    if (!V || !V.ready) return;
    if (!stack.length) reset();
    const top = stack[stack.length - 1];
    camY += ((top.y + (dead ? 0 : 1)) - camY) * Math.min(1, dt * 3);
    const aspect = V.camera.aspect || 1.6;
    const k = aspect < 1 ? Math.min(2.4, 1.02 / aspect) : 0.82;   // tall phone screens need the camera further back
    // when the run ends, pull back to show the whole tower
    const zoom = dead ? Math.max(1, (top.y + 6) / 9) : 1;
    V.camera.position.set(9 * k * zoom, camY + 7.5 * k * zoom, 9 * k * zoom);
    V.camera.lookAt(0, camY - (dead ? top.y * 0.45 : 0.5), 0);
    if (A.state === 'menu') { const t = performance.now() / 5000; V.camera.position.set(Math.cos(t) * 12.7 * k, camY + 7.5 * k, Math.sin(t) * 12.7 * k); V.camera.lookAt(0, camY - 0.5, 0); }
    // sky colour drifts with height
    const h = ((hue0 + 200 + top.y * 2.2) % 360) / 360;
    if (Math.abs(h - lastBgH) > 0.002) {
      lastBgH = h;
      bgTop.setHSL(h, 0.5, 0.42); bgBot.setHSL((h + 0.07) % 1, 0.6, 0.8);
      const g = bgCtx.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#' + bgTop.getHexString()); g.addColorStop(1, '#' + bgBot.getHexString());
      bgCtx.fillStyle = g; bgCtx.fillRect(0, 0, 2, 256); bgTex.needsUpdate = true;
      if (V.scene.fog) V.scene.fog.color.copy(bgBot);
    }
    V.sun.position.set(6, camY + 14, 4); V.sun.target.position.set(0, camY - 2, 0); V.sun.target.updateMatrixWorld();
    for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.t += dt; r.l.scale.setScalar(1 + r.t * 1.5); r.l.material.opacity = Math.max(0, 1 - r.t * 2); if (r.t > 0.5) { root.remove(r.l); rings.splice(i, 1); } }
    V.render(dt);
  }

  NK3D.setup(A, {
    hdr: 'studio_small_03', bg: false, bgColor: 0xbfd8ff, exposure: 0.78, envIntensity: 0.35,
    sun: 1.7, sunDir: [0.6, 1, 0.4], hemi: 0.28, hemiSky: 0xffffff, hemiGround: 0x8899aa,
    camera: { fov: 38, fit: () => {} }, fog: [0xbfd8ff, 30, 70],
  }).then((v) => {
    V = v; root = new THREE.Group(); V.scene.add(root); V.scene.background = bgTex;
    geo = new V.RoundedBoxGeometry(1, 1, 1, 2, 0.04);
    V.camera.far = 200; V.camera.updateProjectionMatrix();
    const S = V.sun.shadow.camera; S.left = S.bottom = -8; S.right = S.top = 8; S.near = 1; S.far = 40; S.updateProjectionMatrix();
    reset();
    window.__ss = { get cur() { return cur; }, get stack() { return stack; }, drop, step: (n) => { for (let i = 0; i < n && A.state === 'playing'; i++) update(1 / 60); } };
  }).catch((e) => console.error('3D init failed', e));

  A.run(update, render);
})();
