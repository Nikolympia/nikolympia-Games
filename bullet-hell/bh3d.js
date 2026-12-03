// Survival Danmaku — real-time 3D playfield (NK3D). script.js keeps all game logic and calls BH3D.frame() to draw.
import NK3D from '../games/nk3d.js';

const T = NK3D.THREE;
const FW = 880, FH = 620, U = 40;
const BH3D = { ready: false };
window.BH3D = BH3D;

function boot() {
  const wrap = document.querySelector('.canvas-wrap'), canvas = document.getElementById('game');
  if (!wrap || !canvas) return;
  canvas.style.position = 'relative'; canvas.style.zIndex = '1'; canvas.style.background = 'transparent';
  const host = {
    stage: wrap, canvas, W: FW, H: FH, state: 'playing', shakeAmt: 0,
    particles: { list: [] }, floaters: { list: [] },
    overlayBox: () => { const r = canvas.getBoundingClientRect(); return { ox: 0, oy: 0, scale: r.width / FW || 1, dpr: 1 }; },
  };
  NK3D.setup(host, {
    unit: U, space: true, hdr: 'moonless_golf', bg: 'none', bgIntensity: 0.9, exposure: 1.1, envIntensity: 0.6,
    sun: 3, sunDir: [-0.7, 1, -0.3], sunColor: 0xfff4e0, hemi: 0.15, hemiSky: 0x8899ff, hemiGround: 0x000000,
    camera: { tilt: 16, margin: 1.0, fov: 40 },
    bloom: { strength: 0.85, radius: 0.45, threshold: 0.75 },
    maxParticles: 3200,
    textures: ['earth', 'moon', 'bluemetal', 'carbon'],
  }).then((V) => build(V, host)).catch((e) => console.error('[Danmaku 3D] init failed', e));
}

let V, S;
function build(v, host) {
  V = v;
  V.renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;z-index:0;border-radius:12px';
  const sc = V.scene;
  // the playfield floats in orbit above Earth
  const earth = new T.Mesh(new T.SphereGeometry(60, 96, 64), V.mat('earth', { repeat: [1, 1], roughness: 0.8, color: 0x9aa4b4 }));
  earth.position.set(14, -84, 46); earth.rotation.z = 0.4; sc.add(earth);
  const clouds = new T.Mesh(new T.SphereGeometry(60.5, 96, 64), new T.MeshStandardMaterial({ map: V.texture('tex/earth_clouds.png'), transparent: true, opacity: 0.8, depthWrite: false }));
  clouds.position.copy(earth.position); sc.add(clouds);
  const atmo = new T.Mesh(new T.SphereGeometry(62.5, 64, 48), new T.ShaderMaterial({
    transparent: true, side: T.BackSide, blending: T.AdditiveBlending, depthWrite: false,
    vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vP=mv.xyz; gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'varying vec3 vN; varying vec3 vP; void main(){ float f=pow(1.0-abs(dot(normalize(-vP),vN)),3.0); gl_FragColor=vec4(0.35,0.6,1.0,1.0)*f*1.5; }',
  }));
  atmo.position.copy(earth.position); sc.add(atmo);
  const moon = new T.Mesh(new T.SphereGeometry(4, 48, 32), V.mat('moon', { repeat: [1, 1] })); moon.position.set(-26, -10, -28); sc.add(moon);
  // faint arena frame so the play area reads clearly
  const frameMat = new T.MeshBasicMaterial({ color: 0x55ccff, transparent: true, opacity: 0.25, blending: T.AdditiveBlending });
  for (const [w, d, x, z] of [[FW / U, 0.03, 0, -FH / U / 2], [FW / U, 0.03, 0, FH / U / 2], [0.03, FH / U, -FW / U / 2, 0], [0.03, FH / U, FW / U / 2, 0]]) { const m = new T.Mesh(new T.BoxGeometry(w, 0.01, d), frameMat); m.position.set(x, -0.2, z); sc.add(m); }
  // bullets: instanced glowing cores (colour per bullet) + additive halos via the particle system
  const bullets = new T.InstancedMesh(new T.SphereGeometry(1, 14, 10), new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 2400);
  bullets.count = 0; bullets.frustumCulled = false; bullets.instanceColor = new T.InstancedBufferAttribute(new Float32Array(7200).fill(1), 3); sc.add(bullets);
  // player starfighter
  const hull = V.mat('bluemetal', { size: 0.6, color: 0xffffff, metalness: 0.4, roughness: 0.35, env: 1.3 });
  const wingM = V.mat('carbon', { size: 0.2, color: 0x9aa3b2, metalness: 0.5, roughness: 0.3 });
  const glass = new T.MeshPhysicalMaterial({ color: 0x7dd3fc, roughness: 0.03, transmission: 0.5, thickness: 0.2, clearcoat: 1, emissive: 0x0369a1, emissiveIntensity: 0.3 });
  const ship = new T.Group(), body = new T.Group(); ship.add(body);
  const fus = new T.Mesh(new T.CapsuleGeometry(0.11, 0.5, 8, 16), hull); fus.rotation.x = Math.PI / 2; fus.scale.set(1, 1, 0.8); body.add(fus);
  const nose = new T.Mesh(new T.ConeGeometry(0.11, 0.26, 16), hull); nose.rotation.x = -Math.PI / 2; nose.position.z = -0.42; body.add(nose);
  const can = new T.Mesh(new T.SphereGeometry(0.09, 16, 12), glass); can.scale.set(0.9, 0.7, 1.8); can.position.set(0, 0.07, -0.14); body.add(can);
  const ws = new T.Shape(); ws.moveTo(0, -0.12); ws.lineTo(0.5, 0.22); ws.lineTo(0.5, 0.32); ws.lineTo(0, 0.2); ws.closePath();
  for (const sgn of [1, -1]) { const w = new T.Mesh(new T.ExtrudeGeometry(ws, { depth: 0.025, bevelEnabled: false }), wingM); w.rotation.x = Math.PI / 2; w.scale.x = sgn; body.add(w); }
  const flame = new T.Mesh(new T.ConeGeometry(0.06, 0.4, 12), new T.MeshBasicMaterial({ color: 0x9be7ff, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false })); flame.rotation.x = -Math.PI / 2; flame.position.z = 0.5; body.add(flame);
  const core = new T.Mesh(new T.SphereGeometry(0.06, 12, 10), new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); core.position.y = 0.12; ship.add(core);
  const ring = new T.Mesh(new T.RingGeometry(0.14, 0.17, 40), new T.MeshBasicMaterial({ color: 0x78dcff, transparent: true, opacity: 0.8, side: T.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.13; ship.add(ring);
  const engine = new T.PointLight(0x7dd3fc, 3, 4, 2); engine.position.set(0, 0.3, 0.6); ship.add(engine);
  body.scale.setScalar(1.15);
  sc.add(ship);
  S = { earth, clouds, moon, bullets, ship, body, flame, core, ring, M: new T.Matrix4(), C: new T.Color(), last: null };
  BH3D.ready = true;
}

BH3D.frame = function (st) {
  if (!BH3D.ready) return;
  const dt = 1 / 60;
  S.earth.rotation.y += dt * 0.01; S.clouds.rotation.y += dt * 0.014; S.moon.rotation.y += dt * 0.02;
  const { M, C } = S;
  const bl = st.bullets || [];
  let n = 0;
  const ex = [];
  for (const b of bl) {
    if (n >= 2400) break;
    const r = Math.max(0.07, b.r / U * 1.25);
    const x = b.x / U - FW / U / 2, z = b.y / U - FH / U / 2;
    M.makeScale(r, r, r); M.setPosition(x, 0, z);
    S.bullets.setMatrixAt(n, M); C.set(b.color); S.bullets.setColorAt(n, C); n++;
    if (ex.length < 3000) ex.push({ x, y: 0, z, color: b.color, size: r * 10, a: 0.85 });
  }
  BH3D.lastN = n; S.bullets.count = n; S.bullets.instanceMatrix.needsUpdate = true; if (S.bullets.instanceColor) S.bullets.instanceColor.needsUpdate = true;
  V.extraParticles = ex;
  // ship banks into its movement
  const p = st.player;
  const wp = V.toWorld(p.x, p.y, 0.05);
  if (S.last) { const vx = wp.x - S.last.x; S.body.rotation.z += ((-vx * 18) - S.body.rotation.z) * 0.2; }
  S.last = wp.clone();
  S.ship.position.copy(wp);
  S.ship.visible = st.phase !== 'dead';
  S.flame.scale.set(1, 0.8 + Math.random() * 0.5, 1);
  S.ring.visible = st.focus; S.core.scale.setScalar(st.focus ? 1.3 : 0.9);
  V.syncParticles(0);
  V.render(dt);
};

if (document.readyState === 'complete') boot(); else window.addEventListener('load', boot);
