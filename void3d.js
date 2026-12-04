// Void Survivors — real-time 3D world (NK3D). The game logic in game.js is unchanged;
// game.js's render() calls VOID3D.frame(ctx) to draw the world in 3D and keeps its 2D HUD on top.
import NK3D from './games/nk3d.js';

const U = 40;                         // 40 game px = 1 m
const T = NK3D.THREE;
const ARENA = 4000;
const host = {
  W: ARENA, H: ARENA, state: 'menu', shakeAmt: 0,
  particles: { list: [] }, floaters: { list: [] },
  overlayBox: () => ({ ox: 0, oy: 0, scale: 1, dpr: window.devicePixelRatio || 1 }),
};
const VOID3D = { ready: false };
window.VOID3D = VOID3D;

function boot() {
  const stage = document.getElementById('game-container'), canvas = document.getElementById('game-canvas');
  if (!stage || !canvas) return;
  host.stage = stage; host.canvas = canvas;
  canvas.style.position = 'relative'; canvas.style.zIndex = '1'; canvas.style.background = 'transparent';
  NK3D.setup(host, {
    unit: U, hdr: 'dikhololo_night', bg: 'hdr', bgBlur: 0.2, bgIntensity: 0.6, exposure: 1.1, envIntensity: 0.7,
    sun: 1.8, sunDir: [-0.4, 1, 0.3], sunColor: 0xc7d2ff, hemi: 0.35, hemiSky: 0x8a7dff, hemiGround: 0x1a1026,
    camera: { tilt: 38, margin: 1.0, fov: 40 },
    fog: [0x0b0a1a, 26, 70],
    bloom: { strength: 0.7, radius: 0.5, threshold: 0.8 },
    textures: ['cobble', 'sand', 'planks', 'moon'],
    models: ['soldier', 'robot'],
  }).then(build).catch((e) => console.error('[Void 3D] init failed', e));
}

let V, S;
function build(v) {
  V = v;
  const sc = V.scene;
  V.follow = true;
  V.gl = V.renderer.domElement;
  V.gl.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;z-index:0';
  // ground: cracked cobbles inside the arena, dark sand beyond
  const inner = V.mat('cobble', { color: 0xaaa3c2, roughness: 0.9 }); V.fitRepeat(inner, 100, 100, 2.2);
  const g1 = new T.Mesh(new T.PlaneGeometry(100, 100), inner); g1.rotation.x = -Math.PI / 2; g1.receiveShadow = true; sc.add(g1);
  const outer = V.mat('sand', { color: 0x3a3247, roughness: 1 }); V.fitRepeat(outer, 400, 400, 4);
  const g0 = new T.Mesh(new T.PlaneGeometry(400, 400), outer); g0.rotation.x = -Math.PI / 2; g0.position.y = -0.02; g0.receiveShadow = true; sc.add(g0);
  // arena border: low stone wall with a faint, soft teal trim (no harsh neon)
  const wallMat = V.mat('moon', { repeat: [20, 1], color: 0x6a6480, roughness: 0.95 });
  const wallTrim = new T.MeshStandardMaterial({ color: 0x1d3b38, emissive: 0x0f8a78, emissiveIntensity: 0.25, roughness: 0.7 });
  for (const [w, d, x, z] of [[100.6, 0.6, 0, -50], [100.6, 0.6, 0, 50], [0.6, 100.6, -50, 0], [0.6, 100.6, 50, 0]]) {
    const m = new T.Mesh(new T.BoxGeometry(w, 0.6, d), wallMat); m.position.set(x, 0.3, z); m.castShadow = true; m.receiveShadow = true; sc.add(m);
    const t = new T.Mesh(new T.BoxGeometry(w + 0.02, 0.05, d + 0.02), wallTrim); t.position.set(x, 0.62, z); sc.add(t);
  }
  // obsidian pillars scattered around for depth
  const rockMat = V.mat('moon', { repeat: [1, 1], color: 0x5b5470, roughness: 0.9 });
  const rnd = NKRand(77);
  for (let i = 0; i < 46; i++) {
    const m = new T.Mesh(new T.IcosahedronGeometry(0.7 + rnd() * 1.6, 1), rockMat);
    const a = rnd() * Math.PI * 2, r = 52 + rnd() * 30;
    m.position.set(Math.cos(a) * r, 0.3, Math.sin(a) * r); m.scale.y = 1 + rnd() * 2.5; m.rotation.set(rnd(), rnd() * 6, rnd()); m.castShadow = true; sc.add(m);
  }
  // player: real animated soldier + coloured light
  const hero = V.model('soldier', { height: 1.35 }); hero.play('Idle'); sc.add(hero.root);
  const heroLight = new T.PointLight(0x00ffcc, 6, 7, 2); sc.add(heroLight);
  const aura = new T.Mesh(new T.RingGeometry(0.96, 1, 96), new T.MeshBasicMaterial({ color: 0xff7a00, transparent: true, opacity: 0.4, blending: T.AdditiveBlending, depthWrite: false })); aura.rotation.x = -Math.PI / 2; sc.add(aura);
  // enemies: one instanced mesh per kind (glossy void creatures) + glowing eyes
  const mk = (geo, opt) => { const m = new T.InstancedMesh(geo, new T.MeshPhysicalMaterial(Object.assign({ color: 0xffffff, roughness: 0.25, metalness: 0.1, clearcoat: 0.8, clearcoatRoughness: 0.2 }, opt)), 400); m.castShadow = true; m.count = 0; m.frustumCulled = false; m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(1200).fill(1), 3); sc.add(m); return m; };
  const spiky = new T.IcosahedronGeometry(1, 0); { const p = spiky.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + (i % 3 === 0 ? 0.25 : 0); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } spiky.computeVertexNormals(); }
  const kinds = {
    crawler: mk(spiky, {}),
    runner: mk(new T.CapsuleGeometry(0.6, 0.9, 6, 14), {}),
    brute: mk(new T.IcosahedronGeometry(1, 2), { roughness: 0.85, clearcoat: 0, map: rockMat.map }),
    spitter: mk(new T.SphereGeometry(1, 24, 16), { transmission: 0.3, thickness: 0.5 }),
    swarm: mk(new T.TetrahedronGeometry(1.2, 0), { metalness: 0.6 }),
    exploder: mk(new T.SphereGeometry(1, 24, 16), { emissive: 0xff5a00, emissiveIntensity: 1.3 }),
    shielder: mk(new T.DodecahedronGeometry(1, 0), { metalness: 0.75, roughness: 0.2 }),
  };
  const eyes = new T.InstancedMesh(new T.SphereGeometry(1, 10, 8), new T.MeshBasicMaterial({ color: 0xfff7c2 }), 900); eyes.count = 0; eyes.frustumCulled = false; sc.add(eyes);
  const shields = new T.InstancedMesh(new T.SphereGeometry(1, 20, 14), new T.MeshBasicMaterial({ color: 0x6688ff, transparent: true, opacity: 0.22, blending: T.AdditiveBlending, depthWrite: false }), 200); shields.count = 0; shields.frustumCulled = false; sc.add(shields);
  const gems = new T.InstancedMesh(new T.OctahedronGeometry(1, 0), new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.2, metalness: 0.3 }), 1500); gems.count = 0; gems.frustumCulled = false;
  gems.instanceColor = new T.InstancedBufferAttribute(new Float32Array(4500).fill(1), 3); sc.add(gems);
  const shots = new T.InstancedMesh(new T.SphereGeometry(1, 12, 10), new T.MeshBasicMaterial({ color: 0xffffff }), 800); shots.count = 0; shots.frustumCulled = false;
  shots.instanceColor = new T.InstancedBufferAttribute(new Float32Array(2400).fill(1), 3); sc.add(shots);
  const zones = new T.InstancedMesh(new T.CircleGeometry(1, 40), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, blending: T.AdditiveBlending, depthWrite: false }), 80); zones.count = 0; zones.frustumCulled = false;
  zones.instanceColor = new T.InstancedBufferAttribute(new Float32Array(240).fill(1), 3); zones.rotation.x = -Math.PI / 2; sc.add(zones);
  const chestMat = V.mat('planks', { size: 0.4, color: 0xc89b6d }), trim = new T.MeshPhysicalMaterial({ color: 0xffc94a, metalness: 1, roughness: 0.25 });
  S = { sc, hero, heroLight, aura, kinds, eyes, shields, gems, shots, zones, chestMat, trim, chests: new Map(), bosses: new Map(), beams: new T.Group(), beamPool: [], M: new T.Matrix4(), Q: new T.Quaternion(), P: new T.Vector3(), Sc: new T.Vector3(), C: new T.Color(), up: new T.Vector3(0, 1, 0) };
  sc.add(S.beams);
  VOID3D.ready = true;
  requestAnimationFrame(attract);
}
function NKRand(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const G = (n) => { try { return eval(n); } catch (_) { return undefined; } };   // read game.js globals (let/const live in the shared global scope)

// menu screens: slow orbit over the arena
let lastT = 0, frameDrawn = 0;
function attract(t) {
  requestAnimationFrame(attract);
  const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016); lastT = t;
  if (performance.now() - frameDrawn < 200) return;      // the game is drawing frames itself
  Object.assign(V.frame, { x: ARENA / 2, y: ARENA / 2, w: 1400, h: 900 });
  V.cam.yaw += dt * 4;
  S.hero.root.position.set(0, 0, 0); S.hero.play('Idle');
  host.shakeAmt = 0;
  V.render(dt);
}

function enemyKind(e) {
  if (S.kinds[e.type]) return e.type;
  return e.size > 18 ? 'brute' : e.size < 8 ? 'swarm' : 'crawler';
}
function beam(x1, y1, x2, y2, h, col, w) {
  const m = S.beamPool.pop() || new T.Mesh(new T.CylinderGeometry(1, 1, 1, 6, 1, true), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
  m.material.color.set(col);
  const a = V.toWorld(x1, y1, h), b = V.toWorld(x2, y2, h), len = a.distanceTo(b) || 0.01;
  m.position.copy(a).add(b).multiplyScalar(0.5); m.scale.set(w, len, w);
  m.quaternion.setFromUnitVectors(S.up, b.sub(a).normalize());
  S.beams.add(m);
}

VOID3D.frame = function (ctx) {
  if (!VOID3D.ready) return;
  frameDrawn = performance.now();
  const dt = 1 / 60;
  const player = G('player'), camera = G('camera'), W = G('W'), H = G('H'), gtime = G('gtime') || 0;
  if (!player || !camera) return;
  if (V.cam.yaw !== 0) V.cam.yaw = 0;
  Object.assign(V.frame, { x: camera.x - (camera.sx || 0), y: camera.y - (camera.sy || 0), w: W * 0.72, h: H * 0.72 });
  host.shakeAmt = Math.hypot(camera.sx || 0, camera.sy || 0) * 0.6;
  const { M, Q, P, Sc, C } = S;
  // hero
  const hp = V.toWorld(player.x, player.y, 0);
  const moved = S.hero.root.position.distanceTo(hp) > 0.01;
  S.hero.root.position.copy(hp);
  S.hero.root.rotation.y = -player.facing + Math.PI / 2;
  S.hero.play(moved ? 'Run' : 'Idle', 0.15);
  S.hero.root.visible = !(player.invuln > 0 && Math.sin(gtime * 30) < -0.2);
  S.heroLight.color.set(player.charColor || '#00ffcc'); S.heroLight.position.set(hp.x, 1.6, hp.z);
  const flame = player.weapons && player.weapons.flame && typeof wStat === 'function' ? G('wStat')('flame') : null;
  S.aura.visible = !!flame;
  if (flame) { S.aura.position.set(hp.x, 0.05, hp.z); const r = flame.rad / U; S.aura.scale.set(r, r, r); S.aura.material.opacity = 0.3 + Math.sin(gtime * 6) * 0.1; }
  // enemies
  const enemies = G('enemies') || [];
  const counts = {}; for (const k in S.kinds) counts[k] = 0;
  let ne = 0, ns = 0;
  const bossSeen = new Set();
  for (const e of enemies) {
    if (e.isBoss) {
      let b = S.bosses.get(e);
      if (!b) { b = V.model('robot', { height: e.size / U * 3, cloneMat: true }); b.root.traverse((c) => { if (c.isMesh && c.material.color) c.material.color.lerp(new T.Color(e.col), 0.6); }); b.play('Walking'); S.sc.add(b.root); S.bosses.set(e, b); }
      bossSeen.add(e);
      V.toWorld(e.x, e.y, 0, b.root.position);
      b.root.rotation.y = Math.atan2(player.x - e.x, player.y - e.y);
      continue;
    }
    const k = enemyKind(e), m = S.kinds[k], i = counts[k]++;
    if (i >= 400) continue;
    const r = e.size / U * 1.35, bob = Math.sin(gtime * 6 + e.x * 0.05) * 0.06;
    const ang = Math.atan2(player.x - e.x, player.y - e.y);
    Q.setFromAxisAngle(S.up, ang + gtime * (k === 'swarm' ? 6 : 0));
    const sq = k === 'runner' ? 1.2 : 1;
    M.compose(P.set(e.x / U - 50, r * 0.95 + bob, e.y / U - 50), Q, Sc.set(r, r * sq, r));
    m.setMatrixAt(i, M);
    if (e.hitFlash > 0) C.setRGB(3, 3, 3); else C.set(e.col);
    m.setColorAt(i, C);
    // eyes facing the player
    if (ne < 898) {
      const fx = Math.sin(ang), fz = Math.cos(ang), sx = Math.cos(ang), sz = -Math.sin(ang), er = Math.max(0.05, r * 0.2);
      for (const sgn of [1, -1]) { M.makeScale(er, er, er); M.setPosition(e.x / U - 50 + fx * r * 0.85 + sx * r * 0.35 * sgn, r * 1.15 + bob, e.y / U - 50 + fz * r * 0.85 + sz * r * 0.35 * sgn); S.eyes.setMatrixAt(ne++, M); }
    }
    if (e.shieldHp > 0 && ns < 200) { const sr = r + 5 / U; M.makeScale(sr, sr, sr); M.setPosition(e.x / U - 50, r * 0.95, e.y / U - 50); S.shields.setMatrixAt(ns++, M); }
  }
  for (const k in S.kinds) { const m = S.kinds[k]; m.count = Math.min(400, counts[k]); m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  S.eyes.count = ne; S.eyes.instanceMatrix.needsUpdate = true;
  S.shields.count = ns; S.shields.instanceMatrix.needsUpdate = true;
  for (const [e, b] of S.bosses) if (!bossSeen.has(e)) { S.sc.remove(b.root); b.dispose(); S.bosses.delete(e); }
  // gems
  const gems = G('gems') || []; let ng = 0;
  for (const g of gems) { if (ng >= 1500) break; const r = Math.max(0.08, g.size / U * 1.3); Q.setFromAxisAngle(S.up, gtime * 3 + g.x); M.compose(P.set(g.x / U - 50, 0.25 + Math.sin(gtime * 4 + g.y) * 0.05, g.y / U - 50), Q, Sc.set(r, r * 1.4, r)); S.gems.setMatrixAt(ng, M); C.set(g.col || '#44ff44'); S.gems.setColorAt(ng++, C); }
  S.gems.count = ng; S.gems.instanceMatrix.needsUpdate = true; S.gems.instanceColor.needsUpdate = true;
  // projectiles + orbitals
  const ex = [];
  const projectiles = G('projectiles') || []; let np = 0;
  const addShot = (x, y, size, col) => { if (np >= 800) return; const r = Math.max(0.06, size / U); M.makeScale(r, r, r); M.setPosition(x / U - 50, 0.7, y / U - 50); S.shots.setMatrixAt(np, M); C.set(col); S.shots.setColorAt(np++, C); ex.push({ x: x / U - 50, y: 0.7, z: y / U - 50, color: col, size: r * 5, a: 0.8 }); };
  for (const p of projectiles) addShot(p.x, p.y, p.size, p.col);
  if (player.weapons && player.weapons.orbital) {
    const os = G('wStat')('orbital'), EVO = G('EVOLUTIONS'), WPN = G('WEAPONS'), orbAngle = G('orbAngle') || 0;
    if (os) { const oc = player.evolved.orbital ? EVO.orbital.color : WPN.orbital.color; for (let i = 0; i < os.count; i++) { const a = orbAngle + (Math.PI * 2 / os.count) * i; addShot(player.x + Math.cos(a) * os.rad, player.y + Math.sin(a) * os.rad, os.sz, oc); } }
  }
  S.shots.count = np; S.shots.instanceMatrix.needsUpdate = true; S.shots.instanceColor.needsUpdate = true;
  // ground zones
  const zones = G('groundZones') || []; let nz = 0;
  for (const z of zones) { if (nz >= 80) break; const r = z.rad / U; M.makeScale(r, r, r); M.setPosition(z.x / U - 50, -(z.y / U - 50), 0.04); S.zones.setMatrixAt(nz, M); C.set(z.col); C.multiplyScalar(Math.max(0.25, z.life / z.maxLife)); S.zones.setColorAt(nz++, C); }
  S.zones.count = nz; S.zones.instanceMatrix.needsUpdate = true; S.zones.instanceColor.needsUpdate = true;
  // chests
  const chests = G('chests') || []; const cs = new Set();
  for (const c of chests) {
    let g = S.chests.get(c);
    if (!g) { g = new T.Group(); const box = new T.Mesh(NK3D.roundedBox(0.8, 0.5, 0.55, 0.05), S.chestMat); box.position.y = 0.25; box.castShadow = true; g.add(box); const band = new T.Mesh(new T.BoxGeometry(0.84, 0.08, 0.6), S.trim); band.position.y = 0.4; g.add(band); const l = new T.PointLight(0xffc94a, 2, 3, 2); l.position.y = 0.8; g.add(l); S.sc.add(g); S.chests.set(c, g); }
    cs.add(c); V.toWorld(c.x, c.y, 0, g.position); g.rotation.y = gtime;
  }
  for (const [c, g] of S.chests) if (!cs.has(c)) { S.sc.remove(g); S.chests.delete(c); }
  // lightning
  while (S.beams.children.length) S.beamPool.push(S.beams.children.pop());
  for (const arc of G('lightningArcs') || []) { const al = arc.life / arc.maxLife; for (let i = 1; i < arc.pts.length; i++) { const a = arc.pts[i - 1], b = arc.pts[i]; const mx = (a.x + b.x) / 2 + (Math.random() - 0.5) * 16, my = (a.y + b.y) / 2 + (Math.random() - 0.5) * 16; beam(a.x, a.y, mx, my, 0.8, arc.col, 0.04 * al); beam(mx, my, b.x, b.y, 0.8, arc.col, 0.04 * al); } }
  // particles from the game
  for (const p of G('particles') || []) { const al = p.life / p.maxLife; ex.push({ x: p.x / U - 50, y: 0.5, z: p.y / U - 50, color: p.col, size: Math.max(0.05, p.size / U) * 2.5, a: al }); }
  V.extraParticles = ex;
  V.syncParticles(0);
  V.render(dt);
  // overlay: damage numbers + boss bars at their 3D positions
  for (const d of G('dmgNums') || []) {
    const al = d.life / d.maxLife, p = V.project(d.x, d.y, 1.2 + (1 - al));
    ctx.globalAlpha = al; ctx.font = `bold ${14 + (1 - al) * 6}px system-ui`; ctx.fillStyle = d.col; ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(d.val, p.x, p.y); ctx.fillText(d.val, p.x, p.y);
  }
  ctx.globalAlpha = 1;
  for (const e of enemies) if (e.isBoss) {
    const p = V.project(e.x, e.y, e.size / U * 3 + 0.4), bw = 80;
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(p.x - bw / 2, p.y, bw, 6);
    ctx.fillStyle = e.col; ctx.fillRect(p.x - bw / 2, p.y, bw * Math.max(0, Math.min(1, e.hp / e.maxHp)), 6);
    ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(e.bossName || 'BOSS', p.x, p.y - 4);
  }
};

if (document.readyState === 'complete') boot(); else window.addEventListener('load', boot);
