// Up or Lose — real-time 3D climb (NK3D). up-or-lose.js keeps all logic; its draw() calls UOL3D.frame(state).
import NK3D from './games/nk3d.js';

const T = NK3D.THREE;
const CW = 480, CH = 720, U = 40;
const UOL3D = { ready: false };
window.UOL3D = UOL3D;
let camY = 0;

function boot() {
  const outer = document.querySelector('.uol-canvas-outer'), canvas = document.getElementById('uol-canvas');
  if (!outer || !canvas) return;
  canvas.style.position = 'relative'; canvas.style.zIndex = '1'; canvas.style.background = 'transparent';
  const host = {
    stage: outer, canvas, W: CW, H: CH, state: 'playing', shakeAmt: 0,
    particles: { list: [] }, floaters: { list: [] },
    overlayBox: () => { const r = canvas.getBoundingClientRect(); return { ox: 0, oy: 0, scale: r.width / CW || 1, dpr: 1 }; },
  };
  NK3D.setup(host, {
    unit: U, hdr: 'kiara_1_dawn', bg: 'hdr', bgIntensity: 0.95, exposure: 1.05,
    sun: 2.6, sunDir: [0.5, 0.9, 0.9], sunColor: 0xffe3c4, hemi: 0.4,
    mapXY: (x, y, h, out) => out.set((x - CW / 2) / U, -y / U, h),
    unmapXY: (v) => ({ x: v.x * U + CW / 2, y: -v.y * U }),
    camera: { fov: 34, fit: (V3, cam) => {
      const d = (CH / U / 2) / Math.tan(cam.fov * Math.PI / 360);
      const cy = -(camY + CH / 2) / U;
      cam.position.set(0, cy, d); cam.lookAt(0, cy, 0); cam.updateProjectionMatrix();
    } },
    bloom: { strength: 0.4, radius: 0.4, threshold: 0.9 },
    textures: ['planks', 'bluemetal', 'sandstone', 'greenrust', 'sandstone'],
    models: ['robot'],
  }).then(build).catch((e) => console.error('[Up or Lose 3D] init failed', e));
}

let V, S;
function build(v) {
  V = v;
  V.follow = true;
  V.renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;z-index:0';
  const sc = V.scene;
  const mats = {
    normal: V.mat('planks', { size: 1, color: 0xe6c9a3 }),
    move: V.mat('bluemetal', { size: 1, color: 0xc4dcff, metalness: 0.5, roughness: 0.35 }),
    break: V.mat('sandstone', { size: 0.8, color: 0xffc08a, transparent: true }),
    boost: V.mat('greenrust', { size: 0.8, color: 0xb6ffd1, metalness: 0.4 }),
    tele: new T.MeshPhysicalMaterial({ color: 0xcc88ff, roughness: 0.05, transmission: 0.6, thickness: 0.6, ior: 1.45, emissive: 0x6d28d9, emissiveIntensity: 0.6 }),
  };
  // side pillars give depth while climbing
  const pillarMat = V.mat('sandstone', { color: 0xd8c3a5 }); V.worldUV(pillarMat, 2.2);
  const pillars = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), pillarMat, 4); pillars.castShadow = pillars.receiveShadow = true; pillars.frustumCulled = false; sc.add(pillars);
  // poison: glowing toxic liquid with moving ripples
  const wn = V.texture('tex/water_normal.jpg', false); wn.wrapS = wn.wrapT = T.RepeatWrapping; wn.repeat.set(3, 2);
  const poisonMat = new T.MeshPhysicalMaterial({ color: 0x3ad16f, emissive: 0x0f7a35, emissiveIntensity: 0.9, roughness: 0.15, metalness: 0, normalMap: wn, normalScale: new T.Vector2(0.6, 0.6), transparent: true, opacity: 0.86, clearcoat: 1 });
  const poison = new T.Mesh(new T.BoxGeometry(CW / U + 6, 40, 5), poisonMat); sc.add(poison);
  const surf = new T.Mesh(new T.PlaneGeometry(CW / U + 6, 5), new T.MeshBasicMaterial({ color: 0xb4ffc8, transparent: true, opacity: 0.6, blending: T.AdditiveBlending, depthWrite: false })); surf.rotation.x = -Math.PI / 2; sc.add(surf);
  const poisonLight = new T.PointLight(0x4ade80, 6, 8, 2); sc.add(poisonLight);
  // climber: animated robot
  const bot = V.model('robot', { height: 1.05 }); bot.play('Idle'); bot.root.rotation.y = 0; sc.add(bot.root);
  const tex = {
    rocket: new T.MeshStandardMaterial({ color: 0xff5533, metalness: 0.4, roughness: 0.35, emissive: 0x661100, emissiveIntensity: 0.5 }),
    lift: new T.MeshStandardMaterial({ color: 0x66ccff, emissive: 0x1d6fa5, emissiveIntensity: 0.8 }),
    float: new T.MeshPhysicalMaterial({ color: 0xffe066, roughness: 0.15, clearcoat: 1, emissive: 0x6b5200, emissiveIntensity: 0.4 }),
    repel: new T.MeshStandardMaterial({ color: 0xa78bfa, emissive: 0x6d28d9, emissiveIntensity: 1.2 }),
  };
  S = { sc, mats, pillars, poison, surf, poisonLight, wn, bot, tex, plats: new Map(), pus: new Map(), sky: 'kiara_1_dawn', M: new T.Matrix4() };
  UOL3D.ready = true;
}

function makePlat(p) {
  const g = new T.Group();
  const m = new T.Mesh(NK3D.roundedBox(p.w / U, Math.max(0.2, p.h / U), 1.6, 0.06), p.type === 'break' ? S.mats.break.clone() : (S.mats[p.type] || S.mats.normal));
  m.castShadow = m.receiveShadow = true; m.position.set(p.w / U / 2, -Math.max(0.2, p.h / U) / 2, 0); g.add(m); g.slab = m;
  if (p.type === 'boost') { for (const k of [-0.25, 0.25]) { const sp = new T.Mesh(new T.CylinderGeometry(0.12, 0.12, 0.08, 16), new T.MeshStandardMaterial({ color: 0x0a2a14, emissive: 0x22ff88, emissiveIntensity: 2 })); sp.position.set(p.w / U / 2 + k * p.w / U, 0.04, 0); g.add(sp); } }
  if (p.type === 'tele') { const l = new T.PointLight(0xc084fc, 2, 3, 2); l.position.set(p.w / U / 2, 0.4, 0.6); g.add(l); }
  return g;
}
function makePu(pu) {
  const g = new T.Group(), k = pu.kind;
  if (k === 'rocket') { const b = new T.Mesh(new T.CapsuleGeometry(0.12, 0.35, 6, 14), S.tex.rocket); g.add(b); const n = new T.Mesh(new T.ConeGeometry(0.12, 0.2, 14), S.tex.rocket); n.position.y = 0.32; g.add(n); for (let i = 0; i < 3; i++) { const f = new T.Mesh(new T.BoxGeometry(0.02, 0.16, 0.12), S.tex.rocket); f.position.set(Math.cos(i * 2.1) * 0.12, -0.2, Math.sin(i * 2.1) * 0.12); f.rotation.y = -i * 2.1; g.add(f); } }
  else if (k === 'lift') { const a = new T.Mesh(new T.ConeGeometry(0.22, 0.3, 4), S.tex.lift); a.position.y = 0.1; g.add(a); const s = new T.Mesh(new T.BoxGeometry(0.12, 0.25, 0.12), S.tex.lift); s.position.y = -0.15; g.add(s); }
  else if (k === 'float') { const b = new T.Mesh(new T.SphereGeometry(0.22, 24, 16), S.tex.float); b.scale.y = 1.15; g.add(b); const st = new T.Mesh(new T.CylinderGeometry(0.005, 0.005, 0.35, 4), new T.MeshBasicMaterial({ color: 0xffffff })); st.position.y = -0.4; g.add(st); }
  else { const r = new T.Mesh(new T.TorusGeometry(0.2, 0.05, 10, 32), S.tex.repel); g.add(r); const c = new T.Mesh(new T.SphereGeometry(0.08, 12, 10), S.tex.repel); g.add(c); g.spin2 = r; }
  g.traverse((c) => { if (c.isMesh) c.castShadow = true; });
  return g;
}

UOL3D.frame = function (st) {
  if (!UOL3D.ready) return;
  const dt = 1 / 60, now = performance.now() / 1000;
  camY = st.camY;
  // sky: dawn → space as you climb
  const wantSky = st.heightPx > 6000 ? 'space' : 'kiara_1_dawn';
  if (wantSky !== S.sky) { S.sky = wantSky; V.setSky(wantSky, { bgIntensity: 0.95 }).catch(() => {}); }
  // platforms
  const seen = new Set();
  for (const p of st.platforms) {
    if (p.broken) continue;
    let g = S.plats.get(p);
    if (!g) { g = makePlat(p); S.sc.add(g); S.plats.set(p, g); }
    seen.add(p);
    V.toWorld(p.x, p.y, 0, g.position);
    if (p.type === 'break') { g.slab.material.opacity = p.landed ? 0.45 + (p.breakT / 0.32) * 0.45 : 1; g.position.x += p.landed ? (Math.random() - 0.5) * 0.04 : 0; }
  }
  for (const [p, g] of S.plats) if (!seen.has(p)) { S.sc.remove(g); S.plats.delete(p); }
  // pickups
  const ps = new Set();
  for (const pu of st.powerups) {
    let g = S.pus.get(pu);
    if (!g) { g = makePu(pu); S.sc.add(g); S.pus.set(pu, g); }
    ps.add(pu);
    V.toWorld(pu.x + pu.w / 2, pu.y + pu.h / 2, 0.2, g.position);
    g.rotation.y = now * 2 + (pu.phase || 0); g.scale.setScalar(1 + Math.sin(now * 4.2 + (pu.phase || 0)) * 0.07);
  }
  for (const [pu, g] of S.pus) if (!ps.has(pu)) { S.sc.remove(g); S.pus.delete(pu); }
  // climber
  const pl = st.player;
  V.toWorld(pl.x + st.PW / 2, pl.y + st.PH, 0, S.bot.root.position);
  S.bot.play(pl.vy < -60 ? 'Jump' : Math.abs(pl.vx) > 40 ? 'Running' : 'Idle', 0.12);
  const want = pl.vx > 30 ? Math.PI / 2 : pl.vx < -30 ? -Math.PI / 2 : 0;
  S.bot.root.rotation.y += (want - S.bot.root.rotation.y) * 0.2;
  // poison
  const py = -st.poisonTopY / U;
  S.poison.position.set(0, py - 20, 0); S.surf.position.set(0, py + 0.01, 0); S.poisonLight.position.set(0, py + 0.8, 1.5);
  S.wn.offset.set(now * 0.05, now * 0.08);
  // pillars that follow the camera with world-space texture
  const M = S.M, cy = -(camY + CH / 2) / U;
  let i = 0;
  for (const sx of [-1, 1]) for (const z of [-1.5, 1.8]) { M.makeScale(0.9, 26, 0.9); M.setPosition(sx * (CW / U / 2 + 0.6 + (z > 0 ? 0.4 : 0)), cy, z); S.pillars.setMatrixAt(i++, M); }
  S.pillars.instanceMatrix.needsUpdate = true;
  // the game's own particles
  V.extraParticles = st.particles.map((q) => { const w = V.toWorld(q.x, q.y, 0.3); return { x: w.x, y: w.y, z: w.z, color: q.col, size: 0.25, a: Math.max(0, q.life * 3) }; });
  V.syncParticles(0);
  V.render(dt);
};

if (document.readyState === 'complete') boot(); else window.addEventListener('load', boot);
