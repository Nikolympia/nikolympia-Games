/* Drift City — open-world drifting in a real-textured 3D city. Nikolympia Games.
 * Modes: Drift Rush (3 min, sunset), Midnight Rush (3 min, night, ×1.25), Hot Pursuit (police chase), Time Attack, Free Roam.
 * Score: drift chains (speed × angle × multiplier), jumps, speed traps, near misses, tokens.
 * Coins (server-verified) buy cars in the garage. */
import NK3D from '../nk3d.js';
import * as THREE from 'three';
import { buildWorld, groundHeight, zoneName, CITY } from './world.js';
import { Sky } from '../lib3d/jsm/objects/Sky.js';
import { CARS, PAINTS, Car, loadCar, makeCarMesh, Traffic } from './car.js';
import { Police } from './chase.js';

(function () {
  'use strict';
  const RUSH_TIME = 180;
  const A = NKArcade.create({
    three: true,
    id: 'drift-city',
    collection: 'drift_city_leaderboard',
    title: 'Drift City',
    tagline: 'Slide a real 3D city: drift chains, huge jumps, speed traps and six cars to unlock.',
    width: 1280, height: 720,
    accent: '#22d3ee', accent2: '#f472b6',
    unit: (s) => Number(s).toLocaleString() + ' pts',
    xpFromScore: (s) => s / 600,
    noAutoPause: false,
    controls: 'W/↑ gas · S/↓ brake & reverse · A D / ← → steer · Space handbrake (drift) · Shift nitro · C camera · touch buttons on mobile',
    modes: [
      { id: 'rush', name: 'Drift Rush', desc: '3 minutes at sunset. Chain drifts for the board.' },
      { id: 'night', name: 'Midnight Rush', desc: '3 minutes at night. Neon city, ×1.25 score.' },
      { id: 'chase', name: 'Hot Pursuit', desc: 'The cops are coming. Drift, jump, survive — get boxed in and you\'re busted.' },
      { id: 'race', name: 'Time Attack', desc: 'Checkpoint race across the city vs your ghost.' },
      { id: 'free', name: 'Free Roam', desc: 'No timer. Explore, find all 32 tokens, earn coins.' },
    ],
    howTo: [
      'Hold <b>Space</b> (handbrake) while turning to kick the tail out, then steer the other way to hold the <b>drift</b>.',
      'Drift points grow with your <b>speed</b> and <b>angle</b>. Keep sliding to raise the multiplier up to <b>×6</b>.',
      'A chain is <b>banked</b> after a second of straight driving — crash into a wall and you lose it.',
      'Drifting fills your <b>nitro</b>: hold <b>Shift</b> for a burst of speed.',
      'Fly off <b>ramps</b> for stunt points, blast through <b>speed traps</b>, skim past traffic for <b>near misses</b> and grab the glowing <b>tokens</b>.',
      '<b>Hot Pursuit</b>: police chase you and more join every 25 seconds. Keep moving — if you are slow with a cop beside you, the <b>BUSTED</b> meter fills.',
      'Coins you earn are kept on our server: spend them in the <b>garage</b> on faster cars.',
    ],
    achievements: [
      { id: 'drift10k', name: 'Sideways', desc: 'Bank a 10,000-point drift chain.' },
      { id: 'drift50k', name: 'Drift Legend', desc: 'Bank a 50,000-point drift chain.' },
      { id: 'mult6', name: 'Max Angle', desc: 'Reach the ×6 multiplier.' },
      { id: 'air2', name: 'Airtime', desc: 'Stay in the air for 2 seconds.' },
      { id: 'trap250', name: 'Flash!', desc: 'Hit a speed trap at 250 km/h.' },
      { id: 'near10', name: 'Threading', desc: '10 near misses in one run.' },
      { id: 'tokens10', name: 'Collector', desc: 'Grab 10 tokens in one run.' },
      { id: 'tokensAll', name: 'Completionist', desc: 'Find all 32 tokens in Free Roam.' },
      { id: 's100k', name: '100K Run', desc: 'Score 100,000 in a Rush.' },
      { id: 's500k', name: 'City King', desc: 'Score 500,000 in a Rush.' },
      { id: 'garage', name: 'New Wheels', desc: 'Buy a car in the garage.' },
      { id: 'chase60', name: 'Getaway Driver', desc: 'Survive 60 seconds in Hot Pursuit.' },
      { id: 'heat5', name: 'Most Wanted', desc: 'Reach heat level 5 in Hot Pursuit.' },
    ],
  });

  // ── state ──
  let police = null;
  let V = null, world = null, car = null, carMesh = null, traffic = null, carModels = {}, minimap = null;
  let score, chain, chainMult, chainT, straightT, timeLeft, nearMisses, tokensRun, bestChain, maxAir, topTrap, drifting, nightMode, camMode = 0;
  let lastNear = new WeakMap(), coinsBanked = 0, coinTimer = 0;
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmp = new THREE.Vector3();
  const SAVE = 'nk_drift_save';
  const save = (() => { try { return Object.assign({ car: 'skipjack', paint: {}, tokens: [] }, JSON.parse(localStorage.getItem(SAVE) || '{}')); } catch (_) { return { car: 'skipjack', paint: {}, tokens: [] }; } })();
  const persist = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch (_) {} };
  let owned = ['skipjack'], coins = 0;

  // ── HUD (DOM, so it fits any screen) ──
  const hud = document.createElement('div');
  hud.className = 'dc-hud';
  hud.innerHTML = `
    <div class="dc-top"><div class="dc-score"><small>SCORE</small><b id="dc-score">0</b></div><div class="dc-time" id="dc-time"></div><div class="dc-zone" id="dc-zone"></div></div>
    <div class="dc-chase" id="dc-chase"><span id="dc-heat"></span><div class="dc-bust"><i id="dc-bust"></i><small>BUSTED</small></div></div>
    <div class="dc-race" id="dc-race"><b id="dc-cp"></b><span id="dc-split"></span><i class="dc-arrow" id="dc-arrow">➤</i></div>
    <div class="dc-chain" id="dc-chain"><b id="dc-chain-pts"></b><span id="dc-chain-mult"></span></div>
    <div class="dc-pops" id="dc-pops"></div>
    <canvas class="dc-map" id="dc-map" width="180" height="180"></canvas>
    <div class="dc-dash"><div class="dc-speed"><b id="dc-kmh">0</b><small>km/h</small></div><div class="dc-gear" id="dc-gear">1</div><div class="dc-n2o"><i id="dc-n2o"></i><small>NITRO</small></div></div>`;
  A.stage.appendChild(hud);
  const $ = (id) => document.getElementById(id);
  const el = { chase: $('dc-chase'), heat: $('dc-heat'), bust: $('dc-bust'), race: $('dc-race'), cp: $('dc-cp'), split: $('dc-split'), arrow: $('dc-arrow'), score: $('dc-score'), time: $('dc-time'), zone: $('dc-zone'), chain: $('dc-chain'), chainPts: $('dc-chain-pts'), chainMult: $('dc-chain-mult'), pops: $('dc-pops'), map: $('dc-map'), kmh: $('dc-kmh'), gear: $('dc-gear'), n2o: $('dc-n2o') };
  const mapCtx = el.map.getContext('2d');
  function pop(text, cls) {
    const d = document.createElement('div'); d.className = 'dc-pop ' + (cls || ''); d.textContent = text;
    el.pops.appendChild(d); setTimeout(() => d.remove(), 1700);
    while (el.pops.children.length > 4) el.pops.firstChild.remove();
  }
  hud.style.display = 'none';

  A.touchButtons([
    { side: 'left', buttons: [{ key: 'ArrowLeft', label: '◀' }, { key: 'ArrowRight', label: '▶' }] },
    { side: 'right', buttons: [{ key: 'Shift', label: 'N2O' }, { key: ' ', label: 'DRIFT' }, { key: 'ArrowDown', label: 'BRAKE' }, { key: 'ArrowUp', label: 'GAS', cls: 'wide' }] },
  ]);

  // ── 3D setup: sky + sun from NK3D, the rest is ours ──
  const realReady = A.mark3dReady; A.mark3dReady = () => {};
  let p3 = 0, pWorld = 0, pCars = 0;
  const progress = () => A.load3dProgress && A.load3dProgress(Math.min(0.99, p3 * 0.25 + pWorld * 0.45 + pCars * 0.3));
  const SKY = { rush: 'venice_sunset', night: 'moonless_golf', chase: 'moonless_golf', free: 'potsdamer_platz', race: 'potsdamer_platz' };
  // Time Attack route (checkpoint centres on the roads), par time in seconds
  const ROUTE = [[0, 100], [0, -300], [-200, -300], [-200, -713], [-713, -713], [-713, 0], [-400, 0], [0, 0], [200, 0], [200, 300], [0, 300]];
  const PAR = 120;
  let race = null, gates = [], ghost = null, ghostMesh = null;
  NK3D.setup(A, {
    hdr: 'venice_sunset', exposure: 0.95, sun: 2.4, sunDir: [-0.6, 0.55, 0.45], hemi: 0.35,
    camera: { fov: 62, fit: () => {} }, bloom: { strength: 0.55, radius: 0.5, threshold: 0.82 },
  }).then(async (v) => {
    V = v || A.V3; p3 = 1; progress();
    V.camera.far = 2600; V.camera.updateProjectionMatrix();
    world = buildWorld(V.scene, V.renderer, (k) => { pWorld = k; progress(); });
    const ids = CARS.map((c) => c.id), got = {};
    let done = 0;
    await Promise.all(ids.map((id) => loadCar(id).then((m) => { got[id] = m; done++; pCars = done / ids.length; progress(); })));
    carModels = got;
    police = new Police(V.scene, carModels.windshift, V.quality);
    traffic = new Traffic(V.scene, ['skipjack', 'quickstep', 'broadside', 'windshift'].map((id) => carModels[id]), V.quality === 'high' ? 18 : 10);
    sky = new Sky();
    // Sky.js gets far brighter than the city at high sun: give it its own gain so a midday sky stays blue, not white
    sky.material.uniforms.skyGain = { value: 1 };
    sky.material.fragmentShader = sky.material.fragmentShader.replace('uniform float mieDirectionalG;', 'uniform float mieDirectionalG;\n\t\tuniform float skyGain;').replace('gl_FragColor = vec4( retColor, 1.0 );', 'gl_FragColor = vec4( retColor * skyGain, 1.0 );');
    sky.scale.setScalar(2400); sky.renderOrder = -1; sky.material.depthTest = false; sky.frustumCulled = false; V.scene.add(sky);
    minimap = world.drawMinimap(360);
    clouds = makeClouds(V.scene);
    fx = makeFx(V.scene);
    const gGeo = new THREE.TorusGeometry(9, 0.45, 12, 48);
    gates = ROUTE.map(([x, z], i) => {
      const fin = i === ROUTE.length - 1;
      const m = new THREE.Mesh(gGeo, new THREE.MeshStandardMaterial({ color: 0x111111, emissive: fin ? 0xfde047 : 0x22d3ee, emissiveIntensity: 2.4, transparent: true, opacity: 0.9 }));
      const [px, pz] = i ? ROUTE[i - 1] : [0, 250];
      m.position.set(x, 7, z); m.rotation.y = Math.atan2(x - px, z - pz); m.visible = false; V.scene.add(m); return m;
    });
    ghostMesh = makeCarMesh(carModels.longnote, '#9fe8ff');
    ghostMesh.root.traverse((o) => { if (o.isMesh) for (const mt of [].concat(o.material)) { mt.transparent = true; mt.opacity = 0.32; mt.depthWrite = false; } o.castShadow = false; });
    ghostMesh.root.visible = false; V.scene.add(ghostMesh.root);
    spawnPlayer();
    V.sun.shadow.camera.left = V.sun.shadow.camera.bottom = -70; V.sun.shadow.camera.right = V.sun.shadow.camera.top = 70;
    V.sun.shadow.camera.near = 1; V.sun.shadow.camera.far = 400; V.sun.shadow.camera.updateProjectionMatrix();
    V.preloadSky('moonless_golf'); V.preloadSky('potsdamer_platz');
    setTime('rush');
    realReady();
    syncWallet();
    window.__dc = { world, V, get car() { return car; }, finish() { timeLeft = 0.01; } }; window.__dcPolice = police; window.__dc.step = (n) => { for (let i = 0; i < n && A.state === 'playing'; i++) update(1 / 60); };
  }).catch((e) => console.error('Drift City 3D init failed', e));

  const sunDir = new THREE.Vector3(-0.6, 0.55, 0.45).normalize();
  function setTime(mode) {
    if (!V) return;
    nightMode = mode === 'night' || mode === 'chase';
    const t = TOD[mode === 'chase' ? 'night' : mode] || TOD.rush;
    V.setSky(SKY[mode] || 'venice_sunset', { bg: false }).catch(() => {});   // HDR = reflections and soft light only
    if (sky) {
      const u = sky.material.uniforms;
      u.skyGain.value = t.gain || 1; u.turbidity.value = t.turb; u.rayleigh.value = t.ray; u.mieCoefficient.value = t.mie; u.mieDirectionalG.value = 0.8;
      const phi = THREE.MathUtils.degToRad(90 - t.elev), theta = THREE.MathUtils.degToRad(t.azim);
      u.sunPosition.value.setFromSphericalCoords(1, phi, theta);
      sunDir.copy(u.sunPosition.value); if (sunDir.y < 0.25) sunDir.y = nightMode ? 0.8 : 0.25; sunDir.normalize();
      V.scene.background = nightMode ? new THREE.Color(0x05070d) : null;
      sky.visible = !nightMode;
    }
    if (clouds) { clouds.visible = !nightMode; const tint = mode === 'rush' ? 0xffc6a0 : mode === 'race' ? 0xfff1e0 : 0xffffff; for (const m of clouds.mats) { m.color.set(tint); m.opacity = mode === 'rush' ? 0.75 : 0.9; } }
    V.scene.fog = new THREE.Fog(t.fog, t.fogNear || (nightMode ? 220 : 380), t.fogFar || (nightMode ? 1400 : 2200));
    V.sun.intensity = t.sunI; V.sun.color.set(t.sun);
    V.hemi.intensity = nightMode ? 0.16 : 0.35;
    V.renderer.toneMappingExposure = t.exp || (nightMode ? 1.05 : 0.75);
    world.setNight(nightMode);
    if (traffic) traffic.setLights(nightMode);
    if (carMesh) for (const m of carMesh.lights) m.emissiveIntensity = nightMode ? (m.userData.head ? 4 : 2.5) : (m.userData.head ? 0.4 : 0.6);
    if (carMesh && carMesh.glow) carMesh.glow.material.opacity = nightMode ? 0.85 : 0.25;
    if (V.bloom) V.bloom.strength = nightMode ? 0.45 : 0.4;
    if (headlight) headlight.intensity = nightMode ? 60 : 0;
  }

  let headlight = null, sky = null, fx = null, clouds = null;
  // soft cumulus clouds: canvas-painted sprites far above the city, tinted with the time of day
  function makeClouds(scene) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d');
    for (let i = 0; i < 26; i++) {
      const x = 40 + Math.random() * 176, y = 50 + Math.random() * 40 - Math.abs(x - 128) * 0.12, r = 18 + Math.random() * 26;
      const gr = g.createRadialGradient(x, y, 1, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const grp = new THREE.Group(); grp.mats = [];
    for (let i = 0; i < 26; i++) {
      const m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, opacity: 0.85 });
      const sp = new THREE.Sprite(m); const a = Math.random() * Math.PI * 2, d = 700 + Math.random() * 1300, w = 260 + Math.random() * 380;
      sp.position.set(Math.cos(a) * d, 230 + Math.random() * 260, Math.sin(a) * d); sp.scale.set(w, w * 0.45, 1); sp.renderOrder = -0.5;
      grp.add(sp); grp.mats.push(m);
    }
    scene.add(grp); return grp;
  }

  // ── effects: tyre smoke (sprites), skid marks (instanced quads), nitro flame ──
  function makeFx(scene) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(235,235,235,0.45)'); gr.addColorStop(1, 'rgba(220,220,220,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    const smoke = [];
    for (let i = 0; i < 70; i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, color: 0xdddddd }));
      m.visible = false; scene.add(m); smoke.push({ m, life: 0, vx: 0, vy: 0, vz: 0, s: 1 });
    }
    const SK = 900, skidGeo = new THREE.PlaneGeometry(0.32, 1); skidGeo.rotateX(-Math.PI / 2);
    const skid = new THREE.InstancedMesh(skidGeo, new THREE.MeshBasicMaterial({ color: 0x0b0b0b, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), SK);
    skid.count = 0; skid.frustumCulled = false; skid.renderOrder = 2; scene.add(skid);
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0x66aaff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    flame.scale.set(1.2, 1.2, 1); scene.add(flame);
    return { smoke, skid, SK, skidN: 0, flame, last: { l: null, r: null }, si: 0 };
  }
  const mtx = new THREE.Matrix4(), qq = new THREE.Quaternion(), vv = new THREE.Vector3(), ss = new THREE.Vector3(1, 1, 1);
  function updateFx(dt) {
    if (!fx || !car) return;
    const fxX = Math.sin(car.yaw), fxZ = Math.cos(car.yaw), rX = Math.cos(car.yaw), rZ = -Math.sin(car.yaw);
    const sliding = car.onGround && car.speed > 6 && car.slip > 0.22;
    const wheels = [[-0.85, -1.35], [0.85, -1.35]];
    wheels.forEach(([side, back], i) => {
      const x = car.pos.x + rX * side + fxX * back, z = car.pos.z + rZ * side + fxZ * back, y = car.pos.y + 0.03;
      const key = i ? 'r' : 'l', prev = fx.last[key];
      if (sliding && prev) {
        const dx = x - prev.x, dz = z - prev.z, len = Math.hypot(dx, dz);
        if (len > 0.35) {
          qq.setFromAxisAngle(vv.set(0, 1, 0), Math.atan2(dx, dz));
          mtx.compose(vv.set((x + prev.x) / 2, y, (z + prev.z) / 2), qq, ss.set(1, 1, len));
          fx.skid.setMatrixAt(fx.skidN % fx.SK, mtx); fx.skidN++; fx.skid.count = Math.min(fx.SK, fx.skidN);
          fx.skid.instanceMatrix.needsUpdate = true; fx.last[key] = { x, z };
        }
      } else fx.last[key] = sliding ? { x, z } : null;
      if (sliding && Math.random() < dt * 22 * Math.min(1, car.slip * 1.5)) {
        const p = fx.smoke[fx.si++ % fx.smoke.length];
        p.life = 1; p.m.visible = true; p.m.position.set(x, y + 0.3, z);
        p.vx = -car.vel.x * 0.15 + (Math.random() - 0.5); p.vz = -car.vel.z * 0.15 + (Math.random() - 0.5); p.vy = 0.6 + Math.random() * 0.6; p.s = 1 + Math.random();
      }
    });
    for (const p of fx.smoke) {
      if (p.life <= 0) continue;
      p.life -= dt * 0.95; if (p.life <= 0) { p.m.visible = false; continue; }
      p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
      const k = 1 - p.life; p.m.scale.setScalar(p.s * (0.9 + k * 2.6)); p.m.material.opacity = p.life * p.life * (nightMode ? 0.16 : 0.26);
    }
    fx.flame.material.opacity = car.boosting ? 0.75 + Math.random() * 0.25 : Math.max(0, fx.flame.material.opacity - dt * 4);
    fx.flame.position.set(car.pos.x - fxX * 2.35, car.pos.y + 0.45, car.pos.z - fxZ * 2.35);
    fx.flame.scale.setScalar(car.boosting ? 1 + Math.random() * 0.6 : 0.8);
  }
  // time of day: sun elevation / azimuth (degrees), sky haze and the fog colour that matches its horizon
  const TOD = {
    rush:  { elev: 5, azim: -125, turb: 10, ray: 3, mie: 0.007, fog: 0xd99a78, sun: 0xffb98a, sunI: 2.3, gain: 0.6 },
    night: { elev: -14, azim: 60, turb: 2, ray: 0.4, mie: 0.002, fog: 0x0a0f1c, sun: 0x8aa6ff, sunI: 0.22 },
    free:  { elev: 38, azim: -140, turb: 2.2, ray: 2.2, mie: 0.0025, fog: 0x9db6d3, sun: 0xfff3e2, sunI: 3.1, fogNear: 520, fogFar: 2600, exp: 0.7, gain: 0.38 },
    race:  { elev: 24, azim: 150, turb: 3.5, ray: 2.2, mie: 0.0035, fog: 0xb4bfcc, sun: 0xffe2bf, sunI: 2.9, fogNear: 480, fogFar: 2500, exp: 0.7, gain: 0.45 },
  };
  function spawnPlayer() {
    const spec = CARS.find((c) => c.id === save.car && owned.includes(c.id)) || CARS[0];
    if (carMesh) V.scene.remove(carMesh.root);
    carMesh = makeCarMesh(carModels[spec.id], save.paint[spec.id] || spec.paint);
    V.scene.add(carMesh.root);
    headlight = new THREE.SpotLight(0xfff1d8, 0, 90, 0.5, 0.45, 1.4);
    headlight.position.set(0, 0.8, 1.8); headlight.target.position.set(0, 0, 20);
    carMesh.root.add(headlight, headlight.target);
    // neon underglow in the paint colour (soft at day, bright at night)
    const ug = document.createElement('canvas'); ug.width = ug.height = 64; const ugc = ug.getContext('2d');
    const ugg = ugc.createRadialGradient(32, 32, 2, 32, 32, 31); ugg.addColorStop(0, 'rgba(255,255,255,1)'); ugg.addColorStop(1, 'rgba(255,255,255,0)'); ugc.fillStyle = ugg; ugc.fillRect(0, 0, 64, 64);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 6.4), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(ug), color: new THREE.Color(save.paint[spec.id] || spec.paint), transparent: true, opacity: nightMode ? 0.85 : 0.25, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.06; carMesh.root.add(glow); carMesh.glow = glow;
    car = new Car(spec);
    car.place(0, 250, Math.PI);
    camPos.set(0, 4, 262); camLook.copy(car.pos);
    car.sync(carMesh);
  }

  // ── wallet: coins + owned cars live on the server ──
  async function syncWallet() {
    if (!window.NKWallet) return;
    const d = await NKWallet.call('drift', 'wallet', {});
    if (d && d.ok) applyWallet(d);
  }
  function applyWallet(d) {
    if (!d || typeof d.coins !== 'number') return;
    coins = d.coins;
    owned = ['skipjack', ...(d.items || []).filter((x) => x.startsWith('car:')).map((x) => x.slice(4))];
    if (A.state === 'menu') renderGarage();
  }
  async function bankCoins(final) {
    const earned = Math.floor(score / 40);
    if (!window.NKWallet || !window.NKScores || earned <= coinsBanked) return;
    const token = await NKScores.ticket('drift_city'); if (!token) return;
    const d = await NKWallet.call('drift', 'earn', { token, coins: earned }, final ? { keepalive: true } : undefined);
    if (d && d.ok) { coinsBanked = earned; applyWallet(d); }
  }

  // ── garage (menu) ──
  function renderGarage() {
    if (!A.menuExtra) return;
    // on wide screens the garage lives in the right column, so Play stays on screen under the modes
    const right = document.querySelector('.nk-menu-right');
    if (right && !A.menuExtra.dataset.moved && window.innerWidth > 720) { A.menuExtra.dataset.moved = '1'; A.menuExtra.classList.add('dc-garage-col'); right.appendChild(A.menuExtra); }
    const sel = CARS.find((c) => c.id === save.car) || CARS[0];
    const bar = (v, max) => `<i style="display:inline-block;height:6px;width:${Math.round(v / max * 70)}px;background:#22d3ee;border-radius:3px;vertical-align:middle"></i>`;
    A.menuExtra.innerHTML = `<span class="nk-label">Garage · 🪙 ${coins.toLocaleString()} coins</span>
      <div class="nk-mode-row dc-garage">${CARS.map((c) => {
        const own = owned.includes(c.id), on = c.id === save.car && own;
        return `<button class="nk-mode ${on ? 'active' : ''}" data-car="${c.id}"><b>${c.name} <small style="opacity:.7">${c.cls}</small></b>
          <small>${bar(c.top, 390)} ${c.top} km/h · ${c.drive}</small><small>${own ? (on ? 'Driving' : 'Owned — drive') : '🪙 ' + c.price.toLocaleString()}</small></button>`;
      }).join('')}</div>
      <span class="nk-label">Paint · ${sel.name}</span>
      <div class="dc-paints">${PAINTS.map((p) => `<button class="dc-paint ${((save.paint[sel.id] || sel.paint) === p) ? 'on' : ''}" data-paint="${p}" style="background:${p}" aria-label="Paint ${p}"></button>`).join('')}</div>`;
    A.menuExtra.querySelectorAll('[data-car]').forEach((b) => b.addEventListener('click', async () => {
      const c = CARS.find((x) => x.id === b.dataset.car);
      if (owned.includes(c.id)) { save.car = c.id; persist(); A.sfx('click'); if (carModels[c.id]) spawnPlayer(); renderGarage(); return; }
      if (coins < c.price) { A.sfx('hurt'); A.toast(`Need ${(c.price - coins).toLocaleString()} more coins — drift more!`); return; }
      if (!window.NKWallet) { A.toast('The garage needs a connection.'); return; }
      const d = await NKWallet.call('drift', 'buy', { id: 'car:' + c.id });
      if (d && d.ok) { applyWallet(d); save.car = c.id; persist(); A.sfx('coin'); A.unlock('garage'); A.toast(`🏁 ${c.name} is yours!`); if (carModels[c.id]) spawnPlayer(); renderGarage(); }
      else { A.sfx('hurt'); A.toast(d && d.error === 'not enough coins' ? 'Not enough coins.' : 'Could not reach the server.'); if (d) applyWallet(d); }
    }));
    A.menuExtra.querySelectorAll('[data-paint]').forEach((b) => b.addEventListener('click', () => {
      save.paint[sel.id] = b.dataset.paint; persist(); if (carMesh && carMesh.paintMat) carMesh.paintMat.color.set(b.dataset.paint); if (carMesh && carMesh.glow) carMesh.glow.material.color.set(b.dataset.paint); A.sfx('click'); renderGarage();
    }));
  }
  A.onMenu = () => { hud.style.display = 'none'; renderGarage(); stopAudio(); };

  // ── run lifecycle ──
  A.onStart = function () {
    score = 0; chain = 0; chainMult = 1; chainT = 0; straightT = 0; timeLeft = RUSH_TIME; nearMisses = 0; tokensRun = 0; bestChain = 0; maxAir = 0; topTrap = 0; drifting = false;
    coinsBanked = 0; coinTimer = 0;
    if (!car) return;
    spawnPlayer();
    setTime(A.mode);
    for (const t of world.tokens) { t.got = (A.mode === 'free' && save.tokens.includes(world.tokens.indexOf(t))) || A.mode === 'race'; t.mesh.visible = !t.got; }
    for (const t of world.traps) t.cool = 0;
    if (fx) { fx.skidN = 0; fx.skid.count = 0; for (const p of fx.smoke) { p.life = 0; p.m.visible = false; } }
    hud.style.display = '';
    el.time.style.display = A.mode === 'free' ? 'none' : '';
    el.race.style.display = A.mode === 'race' ? '' : 'none';
    el.chase.style.display = A.mode === 'chase' ? '' : 'none';
    if (police) { if (A.mode === 'chase') police.reset(car); else police.stop(); }
    for (const g of gates) g.visible = false;
    race = null; if (ghostMesh) ghostMesh.root.visible = false;
    if (A.mode === 'race') {
      race = { cp: 0, t: 0, rec: [], recT: 0, splits: [] };
      try { ghost = JSON.parse(localStorage.getItem('nk_drift_ghost') || 'null'); } catch (_) { ghost = null; }
      if (ghost && ghostMesh) ghostMesh.root.visible = true;
      showGates();
    }
    startAudio();
    pop(A.mode === 'free' ? 'FREE ROAM — find the tokens' : A.mode === 'chase' ? '🚨 COPS INCOMING — keep moving!' : 'GO! Drift to score', 'big');
  };
  function showGates() { gates.forEach((g, i) => { g.visible = race && (i === race.cp || i === race.cp + 1); if (g.visible) g.material.opacity = i === race.cp ? 0.95 : 0.35; }); }
  const fmtT = (t) => Math.floor(t / 60) + ':' + (t % 60).toFixed(1).padStart(4, '0');
  function raceUpdate(dt) {
    race.t += dt;
    race.recT += dt;
    if (race.recT >= 0.1) { race.recT = 0; race.rec.push([+car.pos.x.toFixed(1), +car.pos.y.toFixed(1), +car.pos.z.toFixed(1), +car.yaw.toFixed(3)]); }
    // ghost: replay the best run at the same moment in time
    if (ghost && ghostMesh) {
      const f = race.t / 0.1, i = Math.floor(f), a = ghost.frames[i], b = ghost.frames[i + 1] || a;
      if (a) { const k = f - i; ghostMesh.root.position.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k); ghostMesh.root.rotation.set(0, a[3] + (b[3] - a[3]) * k, 0); }
    }
    const [gx, gz] = ROUTE[race.cp];
    if (Math.hypot(car.pos.x - gx, car.pos.z - gz) < 12) {
      race.splits.push(race.t);
      const gs = ghost && ghost.splits[race.cp];
      pop(gs ? `${race.cp === ROUTE.length - 1 ? 'FINISH' : 'CHECKPOINT'} ${race.t < gs ? '−' : '+'}${Math.abs(race.t - gs).toFixed(2)}s` : `CHECKPOINT ${race.cp + 1}`, gs && race.t < gs ? 'token' : 'near');
      A.sfx('power');
      race.cp++;
      if (race.cp >= ROUTE.length) { finishRace(); return true; }
      showGates();
    }
    // arrow toward the next gate, relative to where the car points
    const [nx, nz] = ROUTE[race.cp];
    const ang = Math.atan2(nx - car.pos.x, nz - car.pos.z) - car.yaw;
    el.arrow.style.transform = `rotate(${(-ang * 180 / Math.PI) - 90}deg)`;
    el.cp.textContent = `CP ${race.cp + 1}/${ROUTE.length} · ${fmtT(race.t)}`;
    el.split.textContent = ghost ? `Best ${fmtT(ghost.time)}` : `Par ${fmtT(PAR)}`;
    if (race.t > 600) { finishRace(true); return true; }
    return false;
  }
  function finishRace(dnf) {
    bankChain();
    const t = race.t, racePts = dnf ? 0 : Math.round(1500 * Math.max(0, PAR * 2 - t));   // 180,000 at par, more the faster you are
    score += racePts;
    if (!dnf && (!ghost || t < ghost.time)) {
      try { localStorage.setItem('nk_drift_ghost', JSON.stringify({ time: t, frames: race.rec, splits: race.splits })); } catch (_) {}
      pop('NEW BEST LAP — ghost saved', 'big');
    }
    for (const g of gates) g.visible = false;
    const s = Math.floor(score);
    bankCoins(true); stopAudio();
    A.gameOver({
      score: s, seconds: Math.round(t), text: dnf ? 'Time Attack · DNF' : `Time Attack ${fmtT(t)}`,
      stats: [['Time', dnf ? 'DNF' : fmtT(t)], ['Race points', racePts.toLocaleString()], ['Drift & stunts', Math.floor(s - racePts).toLocaleString()], ['Best chain', Math.floor(bestChain).toLocaleString()], ['Near misses', nearMisses], ['Coins earned', '🪙 ' + Math.floor(s / 40).toLocaleString()]],
    });
  }
  A.liveScore = () => (A.mode === 'free' || A.mode === 'race' ? { score: 0 } : { score: Math.floor(score + chain), text: A.mode === 'chase' ? `Hot Pursuit · heat ${police ? police.heat : 1} · quit` : `${A.mode === 'night' ? 'Midnight' : 'Rush'} · best chain ${Math.floor(bestChain).toLocaleString()}` });
  A.onMenu = () => { if (police) police.stop(); };
  A.onQuitSave = () => bankCoins(true);

  function endRun() {
    bankChain();
    const s = Math.floor(score);
    if (s >= 100000) A.unlock('s100k');
    if (s >= 500000) A.unlock('s500k');
    bankCoins(true);
    stopAudio();
    A.gameOver({
      score: s, seconds: RUSH_TIME, text: `${A.mode === 'night' ? 'Midnight' : 'Rush'} · ${car.spec.name}`,
      stats: [['Best chain', Math.floor(bestChain).toLocaleString()], ['Near misses', nearMisses], ['Tokens', tokensRun], ['Longest jump', maxAir.toFixed(1) + ' s'], ['Top speed trap', topTrap ? topTrap + ' km/h' : '—'], ['Coins earned', '🪙 ' + Math.floor(s / 40).toLocaleString()]],
    });
  }

  function busted() {
    const t = police.t, heat = police.heat;
    if (chain > 200) pop(`BUSTED — chain lost`, 'bad');
    chain = 0; chainMult = 1; chainT = 0;
    if (t >= 60) A.unlock('chase60');
    if (heat >= 5) A.unlock('heat5');
    const s = Math.floor(score);
    bankCoins(true); stopAudio();
    police.active = false;
    A.sfx('hurt'); A.shake(10);
    A.gameOver({
      score: s, seconds: Math.round(t), text: `Hot Pursuit · ${fmtT(t)} · heat ${heat}`,
      stats: [['Survived', fmtT(t)], ['Heat level', '★'.repeat(heat)], ['Best chain', Math.floor(bestChain).toLocaleString()], ['Near misses', nearMisses], ['Longest jump', maxAir.toFixed(1) + ' s'], ['Coins earned', '🪙 ' + Math.floor(s / 40).toLocaleString()]],
    });
  }

  function bankChain() {
    if (chain < 1) { chain = 0; chainMult = 1; chainT = 0; return; }
    const c = Math.floor(chain);
    score += c; bestChain = Math.max(bestChain, c);
    if (c >= 10000) A.unlock('drift10k');
    if (c >= 50000) A.unlock('drift50k');
    pop(`DRIFT +${c.toLocaleString()}`, c > 20000 ? 'big' : '');
    A.sfx('coin');
    chain = 0; chainMult = 1; chainT = 0;
  }

  // ── input ──
  function input() {
    const k = A.keys;
    return {
      throttle: k.w || k.ArrowUp || k.z ? 1 : 0,
      brake: k.s || k.ArrowDown ? 1 : 0,
      steer: ((k.a || k.ArrowLeft || k.q ? 1 : 0) - (k.d || k.ArrowRight ? 1 : 0)),
      handbrake: !!k[' '],
      nitro: !!(k.Shift || k.shift),
    };
  }
  A.onKey = (k) => { if (k === 'c') camMode = (camMode + 1) % 3; if (k === 'r' && car) { car.place(car.pos.x, car.pos.z, car.yaw); pop('RESET'); } };

  // ── update ──
  function update(dt) {
    if (!car || !world) return;
    const inp = input();
    // physics in small steps for stable high-speed collisions
    const steps = Math.ceil(dt / (1 / 120));
    for (let i = 0; i < steps; i++) car.update(dt / steps, inp);
    traffic.update(dt, car);
    if (A.mode === 'chase' && police) {
      if (police.update(dt, car)) { busted(); return; }
      score += dt * 60 * police.heat;                     // every second on the run pays, more at higher heat
      if (police.heat > (police.lastHeat || 1)) { pop(`🚨 HEAT ${police.heat} — more cops!`, 'bad'); A.sfx('power'); }
      police.lastHeat = police.heat;
    }
    const kmh = car.speed * 3.6;
    const mult = A.mode === 'night' ? 1.25 : 1;

    // drifting
    const isDrift = car.onGround && car.speed > 9 && car.slip > 0.2 && car.vf > 2;
    if (isDrift) {
      drifting = true; straightT = 0; chainT += dt;
      chainMult = Math.min(6, 1 + Math.floor(chainT / 2));
      if (chainMult === 6) A.unlock('mult6');
      const angle = Math.min(1, 0.3 + (car.slip - 0.2) / 0.55);
      chain += kmh * angle * 2.5 * chainMult * mult * dt;
      car.nitro = Math.min(1, car.nitro + dt * 0.12);
    } else if (chain > 0) {
      straightT += dt;
      if (straightT > 1.1) { bankChain(); drifting = false; }
    }
    // crashes lose the unbanked chain
    if (car.crash > 5) {
      A.shake(Math.min(14, car.crash * 1.2));
      if (chain > 200) pop(`CRASHED −${Math.floor(chain).toLocaleString()}`, 'bad');
      chain = 0; chainMult = 1; chainT = 0;
      if (car.crash > 9) A.sfx('hurt');
    }
    // jumps
    if (car.landed > 0 && car.air > 0.55) {
      const pts = Math.floor(car.air * Math.max(60, kmh) * 22 * mult);
      score += pts; maxAir = Math.max(maxAir, car.air);
      if (car.air >= 2) A.unlock('air2');
      pop(`AIR ${car.air.toFixed(1)}s +${pts.toLocaleString()}`, 'big');
      A.shake(6 + car.landed * 8);
    }
    // speed traps
    for (const t of world.traps) {
      t.cool -= dt;
      if (t.cool <= 0 && Math.hypot(car.pos.x - t.x, car.pos.z - t.z) < 18 && kmh > 110) {
        t.cool = 8; const s = Math.round(kmh); topTrap = Math.max(topTrap, s);
        const pts = Math.floor(s * 12 * mult); score += pts;
        if (s >= 250) A.unlock('trap250');
        pop(`📸 ${t.name} ${s} km/h +${pts.toLocaleString()}`, 'trap'); A.sfx('power');
      }
    }
    // near misses with traffic
    for (const c of traffic.cars) {
      const d = Math.hypot(c.x - car.pos.x, c.z - car.pos.z);
      if (d < 5.2 && d > 3.5 && kmh > 70 && !(lastNear.get(c) > A.time - 3)) {
        lastNear.set(c, A.time); nearMisses++;
        const pts = Math.floor((200 + kmh * 2) * mult); score += pts;
        if (nearMisses === 10) A.unlock('near10');
        pop(`NEAR MISS +${pts}`, 'near');
      }
    }
    // tokens
    for (let i = 0; i < world.tokens.length; i++) {
      const t = world.tokens[i]; if (t.got) continue;
      t.mesh.rotation.y += dt * 2;
      if (Math.hypot(t.x - car.pos.x, t.z - car.pos.z) < 4 && Math.abs(t.y - car.pos.y - 1) < 5) {
        t.got = true; t.mesh.visible = false; tokensRun++;
        score += 1000 * mult; A.sfx('coin'); pop('TOKEN +1,000', 'token');
        if (tokensRun === 10) A.unlock('tokens10');
        if (A.mode === 'free') {
          if (!save.tokens.includes(i)) { save.tokens.push(i); persist(); }
          if (save.tokens.length >= world.tokens.length) A.unlock('tokensAll');
          pop(`${save.tokens.length} / ${world.tokens.length} tokens found`, 'token');
        }
      }
    }
    // timer / coins
    if (race) { if (raceUpdate(dt)) return; }
    else if (A.mode !== 'free' && A.mode !== 'chase') {
      timeLeft -= dt;
      if (timeLeft <= 0) { timeLeft = 0; endRun(); return; }
    }
    coinTimer += dt;
    if (coinTimer > 20) { coinTimer = 0; bankCoins(false); }
    updateAudio(dt, inp);
    updateFx(dt);
    world.tick(A.time || performance.now() / 1000);
    // brake lights flare when braking
    for (const m of carMesh.lights) if (m.userData.tail) m.emissiveIntensity = inp.brake || inp.handbrake ? 5 : nightMode ? 2.5 : 0.6;
  }

  // ── render: camera, sun, HUD ──
  let hudT = 0;
  function render(ctx, dt) {
    if (!V || !V.ready || !car) return;
    if (A.state === 'menu') {
      // attract mode: slow orbit around the car
      const t = performance.now() / 1000 * 0.15;
      V.camera.position.set(car.pos.x + Math.sin(t) * 9, car.pos.y + 3, car.pos.z + Math.cos(t) * 9);
      V.camera.lookAt(car.pos.x, car.pos.y + 1, car.pos.z);
    } else {
      car.sync(carMesh);
      const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
      if (car.justPlaced) { car.justPlaced = false; camPos.set(car.pos.x - fx * 7, car.pos.y + 2.4, car.pos.z - fz * 7); camLook.set(car.pos.x + fx * 4, car.pos.y + 1, car.pos.z + fz * 4); }
      // the camera follows the heading but leans toward the slide, so drifts look dramatic
      const vx = car.speed > 3 ? car.vel.x / car.speed : fx, vz = car.speed > 3 ? car.vel.z / car.speed : fz;
      const bx = fx * 0.65 + vx * 0.35, bz = fz * 0.65 + vz * 0.35, bn = Math.hypot(bx, bz) || 1;
      const dist = camMode === 1 ? 4.6 : camMode === 2 ? 11 : 7 + car.speed * 0.035, hgt = camMode === 2 ? 4.2 : camMode === 1 ? 1.7 : 2.4;
      tmp.set(car.pos.x - bx / bn * dist, car.pos.y + hgt, car.pos.z - bz / bn * dist);
      tmp.y = Math.max(tmp.y, groundHeight(tmp.x, tmp.z) + 1.2);
      camPos.lerp(tmp, 1 - Math.pow(0.0008, dt));
      camLook.lerp(tmp.set(car.pos.x + fx * 4, car.pos.y + 1.1, car.pos.z + fz * 4), 1 - Math.pow(0.0001, dt));
      V.camera.position.copy(camPos); V.camera.lookAt(camLook);
      const fov = 60 + Math.min(18, car.speed * 0.17) + (car.boosting ? 8 : 0);
      V.camera.fov += (fov - V.camera.fov) * Math.min(1, dt * 3); V.camera.updateProjectionMatrix();
    }
    // sun + shadows follow the car
    if (window.__dcCam) { V.camera.position.copy(window.__dcCam.pos); V.camera.lookAt(window.__dcCam.look); }   // fixed shots (cover art)
    if (sky) sky.position.copy(V.camera.position);
    if (clouds) { clouds.position.x = V.camera.position.x * 0.85; clouds.position.z = V.camera.position.z * 0.85; }
    V.sun.target.position.copy(car.pos); V.sun.position.copy(car.pos).addScaledVector(sunDir, 200);
    V.sun.target.updateMatrixWorld();
    V.render(dt);
    hudT += dt;
    if (A.state === 'playing' && hudT > 0.05) { hudT = 0; drawHud(); }
  }

  function drawHud() {
    const kmh = Math.round(car.speed * 3.6);
    el.kmh.textContent = kmh;
    el.gear.textContent = car.vf < -0.5 ? 'R' : Math.max(1, Math.min(6, 1 + Math.floor(kmh / (car.spec.top / 6))));
    el.n2o.style.width = Math.round(car.nitro * 100) + '%';
    el.n2o.classList.toggle('on', car.boosting); hud.classList.toggle('boost', car.boosting); hud.classList.toggle('fast', kmh > 170);
    el.score.textContent = Math.floor(score).toLocaleString();
    if (A.mode === 'chase' && police) {
      el.time.textContent = fmtT(police.t).replace(/\.\d$/, ''); el.time.classList.remove('low');
      el.heat.textContent = '★'.repeat(police.heat) + '☆'.repeat(Math.max(0, police.max - police.heat));
      el.bust.style.width = Math.round(police.busted * 100) + '%';
      el.chase.classList.toggle('danger', police.busted > 0.05);
    } else if (A.mode === 'race') el.time.textContent = '';
    else if (A.mode !== 'free') { const t = Math.ceil(timeLeft); el.time.textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); el.time.classList.toggle('low', t <= 15); }
    el.zone.textContent = zoneName(car.pos.x, car.pos.z) + ' · ' + car.spec.name;
    if (chain > 0) { el.chain.style.opacity = 1; el.chainPts.textContent = Math.floor(chain).toLocaleString(); el.chainMult.textContent = '×' + chainMult + (straightT > 0 ? ' · banking…' : ''); }
    else el.chain.style.opacity = 0;
    // minimap (rotates with the car)
    const g = mapCtx, S = 180, R = 260, k = S / (R * 2);
    g.save(); g.clearRect(0, 0, S, S);
    g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); g.clip();
    g.translate(S / 2, S / 2); g.rotate(car.yaw + Math.PI);
    const ms = minimap.width / (900 * 2);
    g.drawImage(minimap, (-car.pos.x - 900) * ms * (k / ms), (-car.pos.z - 900) * ms * (k / ms), 1800 * k, 1800 * k);
    for (const t of world.tokens) if (!t.got) { g.fillStyle = '#5eead4'; g.beginPath(); g.arc((t.x - car.pos.x) * k, (t.z - car.pos.z) * k, 3, 0, 7); g.fill(); }
    for (const t of world.traps) { g.fillStyle = '#ff2d55'; g.fillRect((t.x - car.pos.x) * k - 2, (t.z - car.pos.z) * k - 2, 4, 4); }
    if (police && police.active) for (const cp of police.cops) { g.fillStyle = Math.sin(cp.phase) > 0 ? '#ff2030' : '#3b82f6'; g.beginPath(); g.arc((cp.car.pos.x - car.pos.x) * k, (cp.car.pos.z - car.pos.z) * k, 4.5, 0, 7); g.fill(); }
    g.restore();
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(S / 2, S / 2 - 7); g.lineTo(S / 2 - 5, S / 2 + 5); g.lineTo(S / 2 + 5, S / 2 + 5); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); g.stroke();
  }

  // ── engine + tyre audio (WebAudio, follows the site's mute setting) ──
  let ac = null, eng = null, engGain = null, filt = null, screechGain = null, nodes = [], siren = null, sirenGain = null;
  const muted = () => { try { return JSON.parse(localStorage.getItem('nk_muted') || 'false'); } catch (_) { return false; } };
  function startAudio() {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      stopAudio();
      eng = ac.createOscillator(); eng.type = 'sawtooth';
      const eng2 = ac.createOscillator(); eng2.type = 'square';
      filt = ac.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 900;
      engGain = ac.createGain(); engGain.gain.value = 0;
      eng.connect(filt); eng2.connect(filt); filt.connect(engGain); engGain.connect(ac.destination);
      eng2.frequency.value = 40;
      const buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const noise = ac.createBufferSource(); noise.buffer = buf; noise.loop = true;
      const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 1.4;
      screechGain = ac.createGain(); screechGain.gain.value = 0;
      noise.connect(bp); bp.connect(screechGain); screechGain.connect(ac.destination);
      const sir = ac.createOscillator(); sir.type = 'triangle'; sir.frequency.value = 700;
      sirenGain = ac.createGain(); sirenGain.gain.value = 0; sir.connect(sirenGain); sirenGain.connect(ac.destination); siren = sir;
      eng.start(); eng2.start(); noise.start(); sir.start();
      nodes = [eng, eng2, noise, sir]; eng._two = eng2;
    } catch (_) { ac = null; }
  }
  function stopAudio() { for (const n of nodes) { try { n.stop(); } catch (_) {} } nodes = []; eng = null; }
  function updateAudio(dt, inp) {
    if (!eng || !ac) return;
    const m = muted() ? 0 : 1;
    const kmh = car.speed * 3.6, gearSpan = car.spec.top / 6;
    const rpm = 0.25 + ((kmh % gearSpan) / gearSpan) * 0.75 * (kmh > 2 ? 1 : 0.2) + inp.throttle * 0.08;
    const f = 55 + rpm * 160 + (car.boosting ? 25 : 0);
    eng.frequency.setTargetAtTime(f, ac.currentTime, 0.05); eng._two.frequency.setTargetAtTime(f / 2, ac.currentTime, 0.05);
    filt.frequency.setTargetAtTime(500 + rpm * 1800 * (0.5 + inp.throttle * 0.5), ac.currentTime, 0.05);
    engGain.gain.setTargetAtTime(m * (0.05 + inp.throttle * 0.06), ac.currentTime, 0.05);
    const sc = car.onGround && car.speed > 6 ? Math.min(1, Math.max(0, (car.slip - 0.18) * 3)) : 0;
    screechGain.gain.setTargetAtTime(m * sc * 0.09, ac.currentTime, 0.04);
    if (siren && sirenGain) {
      const on = A.mode === 'chase' && police && police.active;
      const near = on ? Math.max(0, 1 - police.nearest / 160) : 0;
      siren.frequency.setTargetAtTime(Math.sin(A.time * 5) > 0 ? 960 : 640, ac.currentTime, 0.02);
      sirenGain.gain.setTargetAtTime(m * near * near * 0.05, ac.currentTime, 0.08);
    }
  }
  A.onPause = () => { if (engGain) engGain.gain.value = 0; if (screechGain) screechGain.gain.value = 0; if (sirenGain) sirenGain.gain.value = 0; };

  A.run(update, render);
})();
