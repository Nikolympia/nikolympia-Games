// Ascension Protocol — the clickable core rendered as a real-time 3D object (NK3D) that evolves with your phase:
// energy core (1–3) → living planet (4–5) → star (6–7) → black hole with accretion disk (8–9).
import NK3D from './games/nk3d.js';

const T = NK3D.THREE;
function boot() {
  const btn = document.getElementById('btn-collect'), app = document.getElementById('asc-app');
  if (!btn) return;
  const anchor = document.createElement('span'); anchor.style.display = 'none'; btn.prepend(anchor);
  const host = { stage: btn, canvas: anchor, W: 100, H: 100, state: 'menu', shakeAmt: 0, particles: { list: [] }, floaters: { list: [] }, overlayBox: () => ({ ox: 0, oy: 0, scale: 1, dpr: 1 }) };
  NK3D.setup(host, {
    unit: 50, alpha: true, hdr: 'studio_small_03', bg: 'none', exposure: 1.1, envIntensity: 1,
    sun: 2.2, sunDir: [-0.6, 0.8, 0.9], hemi: 0.2, shadows: false,
    camera: { fov: 32, fit: (V, cam) => { cam.position.set(0, 0.25, 5.2); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); } },
    textures: ['earth', 'lava', 'bluemetal'],
  }).then((V) => build(V, btn, app)).catch((e) => console.error('[Ascension 3D] init failed', e));
}

function build(V, btn, app) {
  const gl = V.renderer.domElement;
  gl.style.cssText = 'position:absolute;inset:-14%;width:128%;height:128%;display:block;pointer-events:none;border-radius:50%;z-index:1';
  btn.classList.add('has-3d');
  const sc = V.scene;
  const root = new T.Group(); sc.add(root);
  // phase 1–3: energy core in a glass shell with machined rings
  const core = new T.Group(); root.add(core);
  const inner = new T.Mesh(new T.IcosahedronGeometry(0.55, 4), new T.MeshStandardMaterial({ color: 0x00352d, emissive: 0x00ffd5, emissiveIntensity: 1.1, roughness: 0.3 })); core.add(inner);
  const shell = new T.Mesh(new T.SphereGeometry(0.95, 48, 32), new T.MeshPhysicalMaterial({ color: 0x9fe8ff, roughness: 0.05, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.18, envMapIntensity: 1.6, depthWrite: false })); core.add(shell);
  const ringMat = V.mat('bluemetal', { size: 0.4, color: 0xd6e2f0, metalness: 0.85, roughness: 0.25 });
  const rings = [0, 1, 2].map((i) => { const r = new T.Mesh(new T.TorusGeometry(1.15 + i * 0.12, 0.025, 12, 96), ringMat); r.rotation.set(Math.PI / 2 + i * 0.5, i * 0.7, 0); core.add(r); return r; });
  // phase 4–5: living planet
  const planet = new T.Group(); root.add(planet);
  const earth = new T.Mesh(new T.SphereGeometry(0.95, 64, 48), V.mat('earth', { repeat: [1, 1], roughness: 0.7 })); planet.add(earth);
  const clouds = new T.Mesh(new T.SphereGeometry(0.965, 64, 48), new T.MeshStandardMaterial({ map: V.texture('tex/earth_clouds.png'), transparent: true, opacity: 0.85, depthWrite: false })); planet.add(clouds);
  const atmo = new T.Mesh(new T.SphereGeometry(1.03, 48, 32), new T.ShaderMaterial({ transparent: true, side: T.BackSide, blending: T.AdditiveBlending, depthWrite: false,
    vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vP=mv.xyz; gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'varying vec3 vN; varying vec3 vP; void main(){ float f=pow(1.0-abs(dot(normalize(-vP),vN)),2.5); gl_FragColor=vec4(0.3,0.75,1.0,1.0)*f*1.6; }' }));
  planet.add(atmo);
  const halo = new T.Mesh(new T.RingGeometry(1.25, 1.6, 96), new T.MeshBasicMaterial({ color: 0x8be9ff, transparent: true, opacity: 0.35, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false })); halo.rotation.x = Math.PI / 2.3; planet.add(halo);
  // phase 6–7: a star with a real lava surface
  const star = new T.Group(); root.add(star);
  const lava = V.mat('lava', { size: 1, color: 0xff9a40, emissive: 0xff6a10, emissiveIntensity: 2.2, emissiveMap: true }); lava.map.repeat.set(2, 1); lava.emissiveMap.repeat.set(2, 1);
  const sun = new T.Mesh(new T.SphereGeometry(0.9, 64, 48), lava); star.add(sun);
  const corona = new T.Mesh(new T.SphereGeometry(1.15, 48, 32), new T.ShaderMaterial({ transparent: true, side: T.BackSide, blending: T.AdditiveBlending, depthWrite: false,
    vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vP=mv.xyz; gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'varying vec3 vN; varying vec3 vP; void main(){ float f=pow(1.0-abs(dot(normalize(-vP),vN)),1.8); gl_FragColor=vec4(1.0,0.55,0.15,1.0)*f*2.0; }' }));
  star.add(corona);
  // phase 8–9: black hole + accretion disk
  const hole = new T.Group(); root.add(hole);
  const horizon = new T.Mesh(new T.SphereGeometry(0.55, 48, 32), new T.MeshBasicMaterial({ color: 0x000000 })); hole.add(horizon);
  const diskTex = V.mat('lava', { size: 1, emissive: 0xffffff, emissiveIntensity: 3, emissiveMap: true });
  const disk = new T.Mesh(new T.RingGeometry(0.7, 1.55, 128, 4), new T.MeshStandardMaterial({ map: diskTex.map, emissiveMap: diskTex.map, emissive: 0xffb36b, emissiveIntensity: 2.6, side: T.DoubleSide, transparent: true, opacity: 0.95 }));
  disk.rotation.x = Math.PI / 2.4; hole.add(disk);
  const lens = new T.Mesh(new T.TorusGeometry(0.62, 0.03, 12, 96), new T.MeshBasicMaterial({ color: 0xffd9a8 })); hole.add(lens);
  // orbiting sparks
  const sparkGeo = new T.BufferGeometry(); const N = 160, pos = new Float32Array(N * 3), seeds = [];
  for (let i = 0; i < N; i++) seeds.push([Math.random() * Math.PI * 2, 1.2 + Math.random() * 0.6, (Math.random() - 0.5) * 0.8, 0.3 + Math.random()]);
  sparkGeo.setAttribute('position', new T.BufferAttribute(pos, 3));
  const sparks = new T.Points(sparkGeo, new T.PointsMaterial({ color: 0x9ffcff, size: 0.035, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false }));
  root.add(sparks);
  const accent = { 1: 0x00ffd5, 2: 0x22d3ee, 3: 0x8b5cf6, 4: 0x60a5fa, 5: 0x34d399, 6: 0xfbbf24, 7: 0xfb923c, 8: 0xf472b6, 9: 0xe879f9 };
  let pulse = 0;
  btn.addEventListener('pointerdown', () => { pulse = 1; });
  const phaseOf = () => { const m = /phase-(\d)/.exec(app ? app.className : ''); return m ? +m[1] : 1; };
  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (document.hidden || !btn.offsetParent) return;
    const ph = phaseOf(), t = now / 1000;
    core.visible = ph <= 3; planet.visible = ph === 4 || ph === 5; star.visible = ph === 6 || ph === 7; hole.visible = ph >= 8;
    const ac = accent[ph] || 0x00ffd5;
    inner.material.emissive.setHex(ac); sparks.material.color.setHex(ac);
    rings.forEach((r, i) => { r.rotation.z += dt * (0.4 + i * 0.25) * (i % 2 ? -1 : 1); r.visible = ph >= 1 + i; });
    inner.scale.setScalar(1 + Math.sin(t * 3) * 0.04 + pulse * 0.25);
    earth.rotation.y += dt * 0.25; clouds.rotation.y += dt * 0.3;
    sun.rotation.y += dt * 0.08; lava.map.offset.x += dt * 0.01; lava.emissiveMap.offset.x = lava.map.offset.x;
    disk.rotation.z += dt * 0.6;
    for (let i = 0; i < N; i++) { const s = seeds[i]; const a = s[0] + t * s[3]; pos[i * 3] = Math.cos(a) * s[1]; pos[i * 3 + 1] = s[2] + Math.sin(a * 2) * 0.05; pos[i * 3 + 2] = Math.sin(a) * s[1]; }
    sparkGeo.attributes.position.needsUpdate = true;
    root.rotation.y += dt * 0.15;
    root.scale.setScalar(1 - pulse * 0.06);
    pulse = Math.max(0, pulse - dt * 4);
    V.render(dt);
  }
  requestAnimationFrame(loop);
}

if (document.readyState === 'complete') boot(); else window.addEventListener('load', boot);
