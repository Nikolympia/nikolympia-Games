// Strike maps. Every solid piece is an axis-aligned box (render + collision + raycasts + bot nav).
import * as THREE from 'three';
import { pbr } from './assets.js';
import { mat as procMat } from './textures.js';

export const MAP_LIST = [
  { id: 'dust', name: 'Dust Yard', desc: 'Sun-baked desert town. Palace, warehouse, market street.', sky: 'day', color: '#d9a35b' },
  { id: 'harbor', name: 'Harbor', desc: 'Night-time container port. Tight lanes, long sightlines.', sky: 'night', color: '#3b82f6' },
  { id: 'frost', name: 'Frostbite', desc: 'Snowbound outpost. Bunker, cabins, watchtowers.', sky: 'snow', color: '#cbd5e1' },
];

function kit(scene) {
  const boxes = [], group = new THREE.Group(), lights = [];
  scene.add(group);
  function addBox(x0, y0, z0, x1, y1, z1, material, opts = {}) {
    const minX = Math.min(x0, x1), maxX = Math.max(x0, x1), minY = Math.min(y0, y1), maxY = Math.max(y0, y1), minZ = Math.min(z0, z1), maxZ = Math.max(z0, z1);
    const w = maxX - minX, h = maxY - minY, d = maxZ - minZ;
    if (w <= 0.001 || h <= 0.001 || d <= 0.001) return null;
    if (opts.visible !== false) {
      const g = new THREE.BoxGeometry(w, h, d);
      const tile = (material.userData && material.userData.tile) || 1;
      const uv = g.attributes.uv;
      const dims = [[d, h, minZ, minY], [d, h, minZ, minY], [w, d, minX, minZ], [w, d, minX, minZ], [w, h, minX, minY], [w, h, minX, minY]];
      if (!opts.stretch) for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
        const k = f * 4 + i, [du, dv, ou, ov] = dims[f];
        uv.setXY(k, (uv.getX(k) * du + ou) / tile, (uv.getY(k) * dv + ov) / tile);
      }
      const m = new THREE.Mesh(g, material);
      m.position.set(minX + w / 2, minY + h / 2, minZ + d / 2);
      m.castShadow = opts.cast !== false; m.receiveShadow = true;
      group.add(m);
    }
    if (opts.solid !== false) boxes.push({ min: [minX, minY, minZ], max: [maxX, maxY, maxZ], mat: opts.surface || 'stone' });
  }
  function wallX(x0, x1, z, y0, h, t, material, openings = []) {
    const xs = [...new Set([x0, x1, ...openings.flatMap((o) => [o.a, o.b])])].filter((v) => v >= x0 && v <= x1).sort((a, b) => a - b);
    for (let i = 0; i < xs.length - 1; i++) {
      const a = xs[i], b = xs[i + 1], mid = (a + b) / 2;
      let y = y0;
      for (const o of openings.filter((o) => mid > o.a && mid < o.b).sort((p, q) => p.y0 - q.y0)) { addBox(a, y, z - t / 2, b, o.y0, z + t / 2, material); y = o.y1; }
      addBox(a, y, z - t / 2, b, y0 + h, z + t / 2, material);
    }
  }
  function wallZ(z0, z1, x, y0, h, t, material, openings = []) {
    const zs = [...new Set([z0, z1, ...openings.flatMap((o) => [o.a, o.b])])].filter((v) => v >= z0 && v <= z1).sort((a, b) => a - b);
    for (let i = 0; i < zs.length - 1; i++) {
      const a = zs[i], b = zs[i + 1], mid = (a + b) / 2;
      let y = y0;
      for (const o of openings.filter((o) => mid > o.a && mid < o.b).sort((p, q) => p.y0 - q.y0)) { addBox(x - t / 2, y, a, x + t / 2, o.y0, b, material); y = o.y1; }
      addBox(x - t / 2, y, a, x + t / 2, y0 + h, b, material);
    }
  }
  const door = (c, w = 1.8, h = 2.5, y0 = 0) => ({ a: c - w / 2, b: c + w / 2, y0, y1: y0 + h });
  const win = (c, y0, w = 1.4, h = 1.2) => ({ a: c - w / 2, b: c + w / 2, y0, y1: y0 + h });
  function slab(x0, z0, x1, z1, y, th, material, hole) {
    if (!hole) { addBox(x0, y - th, z0, x1, y, z1, material); return; }
    addBox(x0, y - th, z0, hole.x0, y, z1, material); addBox(hole.x1, y - th, z0, x1, y, z1, material);
    addBox(hole.x0, y - th, z0, hole.x1, y, hole.z0, material); addBox(hole.x0, y - th, hole.z1, hole.x1, y, z1, material);
  }
  function stairs(x0, z0, width, length, height, axis, dirSign, material) {
    const n = Math.ceil(height / 0.3), sh = height / n, sl = length / n;
    for (let i = 0; i < n; i++) {
      const top = (i + 1) * sh;
      if (axis === 'z') { const za = dirSign > 0 ? z0 + i * sl : z0 - (i + 1) * sl; addBox(x0, 0, za, x0 + width, top, za + sl, material); }
      else { const xa = dirSign > 0 ? x0 + i * sl : x0 - (i + 1) * sl; addBox(xa, 0, z0, xa + sl, top, z0 + width, material); }
    }
  }
  const crateMat = () => pbr('wood', { tile: 1.35 });
  function crate(x, z, s = 1.3, y = 0) {
    addBox(x - s / 2, y, z - s / 2, x + s / 2, y + s, z + s / 2, crateMat(), { stretch: true, surface: 'wood' });
    // metal corner trims
    const tm = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, metalness: 0.7, roughness: 0.5 });
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, s + 0.01, 0.08), tm);
      m.position.set(x + dx * (s / 2 - 0.03), y + s / 2, z + dz * (s / 2 - 0.03)); group.add(m);
    }
  }
  function barrel(x, z, color = 0x9a3b1f) {
    const g = new THREE.CylinderGeometry(0.42, 0.42, 1.2, 20);
    const m = new THREE.Mesh(g, pbr('rust', { color, metal: 0.5, rough: 0.8, tile: 1.2 }));
    m.position.set(x, 0.6, z); m.castShadow = m.receiveShadow = true; group.add(m);
    for (const y of [0.25, 0.95]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.03, 6, 20), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, metalness: 0.8, roughness: 0.4 })); r.rotation.x = Math.PI / 2; r.position.set(x, y, z); group.add(r); }
    boxes.push({ min: [x - 0.42, 0, z - 0.42], max: [x + 0.42, 1.2, z + 0.42], mat: 'metal' });
  }
  function sandbags(x0, z0, x1, z1, h = 1.1) { addBox(x0, 0, z0, x1, h, z1, procMat('sandbag'), { surface: 'sand' }); }
  function container(x, z, alongX, color, levels = 1, y0 = 0) {
    const L = 6.1, W = 2.45, H = 2.6;
    const m = pbr('corrugated', { color, metal: 0.45, rough: 0.75, tile: 2.6 });
    for (let i = 0; i < levels; i++) {
      const y = y0 + i * H;
      if (alongX) addBox(x - L / 2, y, z - W / 2, x + L / 2, y + H, z + W / 2, m, { surface: 'metal' });
      else addBox(x - W / 2, y, z - L / 2, x + W / 2, y + H, z + L / 2, m, { surface: 'metal' });
      // door end detail
      const dm = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.7), metalness: 0.5, roughness: 0.6 });
      const d = new THREE.Mesh(new THREE.BoxGeometry(alongX ? 0.06 : W - 0.1, H - 0.1, alongX ? W - 0.1 : 0.06), dm);
      d.position.set(alongX ? x + L / 2 + 0.03 : x, y + H / 2, alongX ? z : z + L / 2 + 0.03); group.add(d);
      for (const o of [-0.35, 0.35]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(alongX ? 0.05 : 0.05, H - 0.2, 0.05), new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.8 })); bar.position.set(alongX ? x + L / 2 + 0.07 : x + o, y + H / 2, alongX ? z + o : z + L / 2 + 0.07); group.add(bar); }
    }
  }
  function palm(x, z, hgt = 7) {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 1 });
    let px = x, pz = z, y = 0; const lean = Math.random() * Math.PI * 2;
    for (let i = 0; i < 7; i++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.2 - i * 0.012, 0.25 - i * 0.012, hgt / 7, 8), trunkMat);
      px += Math.cos(lean) * 0.05 * i; pz += Math.sin(lean) * 0.05 * i;
      seg.position.set(px, y + hgt / 14, pz); seg.castShadow = true; group.add(seg); y += hgt / 7;
    }
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4d7a2a, roughness: 0.85, side: THREE.DoubleSide });
    for (let i = 0; i < 10; i++) {
      const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.quadraticCurveTo(1.7, 0.5, 3.4, 0); shape.quadraticCurveTo(1.7, -0.5, 0, 0);
      const leaf = new THREE.Mesh(new THREE.ShapeGeometry(shape, 6), leafMat); leaf.rotation.x = -Math.PI / 2; leaf.castShadow = true;
      const tilt = new THREE.Group(); tilt.rotation.z = -0.3 - Math.random() * 0.2; tilt.add(leaf);
      const holder = new THREE.Group(); holder.position.set(px, y, pz); holder.rotation.y = i / 10 * Math.PI * 2; holder.add(tilt); group.add(holder);
    }
    boxes.push({ min: [x - 0.3, 0, z - 0.3], max: [x + 0.3, hgt, z + 0.3], mat: 'wood' });
  }
  function pine(x, z, h = 8, snowy = true) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, h * 0.35, 8), new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 1 }));
    trunk.position.set(x, h * 0.175, z); trunk.castShadow = true; group.add(trunk);
    const green = new THREE.MeshStandardMaterial({ color: 0x1f3d2b, roughness: 0.95 });
    const snowM = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.8 });
    for (let i = 0; i < 4; i++) {
      const r = h * (0.32 - i * 0.065), y = h * (0.28 + i * 0.17);
      const c = new THREE.Mesh(new THREE.ConeGeometry(r, h * 0.32, 10), green); c.position.set(x, y + h * 0.16, z); c.castShadow = true; group.add(c);
      if (snowy) { const sc = new THREE.Mesh(new THREE.ConeGeometry(r * 0.75, h * 0.14, 10), snowM); sc.position.set(x, y + h * 0.26, z); group.add(sc); }
    }
    boxes.push({ min: [x - 0.35, 0, z - 0.35], max: [x + 0.35, h, z + 0.35], mat: 'wood' });
  }
  function rock(x, z, s = 1.6, snowy = false) {
    const g = new THREE.DodecahedronGeometry(s, 1);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.85 + Math.sin(i * 12.9898) * 0.15; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.75, p.getZ(i) * k); }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, pbr('blockwall', { color: 0x9a9a9a, tile: 2 })); m.position.set(x, s * 0.45, z); m.rotation.y = x * 3; m.castShadow = m.receiveShadow = true; group.add(m);
    if (snowy) { const cap = new THREE.Mesh(new THREE.SphereGeometry(s * 0.8, 12, 6, 0, Math.PI * 2, 0, Math.PI / 3), pbr('snow', { tile: 3 })); cap.position.set(x, s * 0.75, z); group.add(cap); }
    boxes.push({ min: [x - s * 0.8, 0, z - s * 0.8], max: [x + s * 0.8, s * 1.05, z + s * 0.8], mat: 'stone' });
  }
  function lamp(x, z, h = 6, color = 0xffb46b, intensity = 30) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, h, 8), new THREE.MeshStandardMaterial({ color: 0x2b2f33, metalness: 0.7, roughness: 0.4 }));
    pole.position.set(x, h / 2, z); pole.castShadow = true; group.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.35), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: color, emissiveIntensity: 2.5 }));
    head.position.set(x, h, z); group.add(head);
    const L = new THREE.PointLight(color, intensity, 22, 1.6); L.position.set(x, h - 0.4, z); group.add(L); lights.push(L);
    boxes.push({ min: [x - 0.15, 0, z - 0.15], max: [x + 0.15, h, z + 0.15], mat: 'metal' });
  }
  function truck(x, z, alongX, color = 0xb91c1c) {
    const cab = new THREE.MeshStandardMaterial({ color, metalness: 0.5, roughness: 0.45 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.9, roughness: 0.1 });
    const s = alongX ? 1 : 0;
    const P = (ax, az) => (alongX ? [x + ax, z + az] : [x + az, z + ax]);
    const [cx, cz] = P(-4.2, 0);
    addBox(cx - (s ? 1.1 : 1.2), 0.6, cz - (s ? 1.2 : 1.1), cx + (s ? 1.1 : 1.2), 3.0, cz + (s ? 1.2 : 1.1), cab, { surface: 'metal' });
    const w = new THREE.Mesh(new THREE.BoxGeometry(s ? 0.05 : 2.2, 0.9, s ? 2.2 : 0.05), glass); w.position.set(alongX ? cx - 1.12 : cx, 2.3, alongX ? cz : cz - 1.12); group.add(w);
    container(...P(0.6, 0), alongX, 0x6b7280, 1, 1.0);
    addBox(...(alongX ? [x - 2.6, 0, z - 1.1, x + 3.6, 1.0, z + 1.1] : [x - 1.1, 0, z - 2.6, x + 1.1, 1.0, z + 3.6]), new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.6, roughness: 0.5 }), { surface: 'metal' });
    const tireM = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
    for (const ax of [-4.4, -1.5, 1.6, 3.0]) for (const az of [-1.15, 1.15]) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.35, 16), tireM); const [tx, tz] = P(ax, az);
      t.position.set(tx, 0.5, tz); t.rotation[alongX ? 'x' : 'z'] = Math.PI / 2; t.castShadow = true; group.add(t);
    }
  }
  return { boxes, group, lights, addBox, wallX, wallZ, door, win, slab, stairs, crate, barrel, sandbags, container, palm, pine, rock, lamp, truck };
}

// ─── Dust Yard ──────────────────────────────────────────────────────────────
function dust(K) {
  const { addBox, wallX, wallZ, door, win, slab, stairs, crate, barrel, sandbags, palm } = K;
  const SAND = pbr('sand'), SANDSTONE = pbr('sandstone'), PLASTER = pbr('plaster'), PLASTER2 = pbr('plaster2', { color: 0xf3e4cc });
  const CONCRETE = pbr('concrete'), METAL = pbr('corrugated', { metal: 0.45, rough: 0.7 }), ROOF = pbr('roof'), COBBLE = pbr('cobble'), BRICK = pbr('brick'), FLOOR = pbr('cobble', { color: 0xe8d8c0, tile: 2 });
  addBox(-50, -1, -40, 50, 0, 40, SAND, { cast: false, surface: 'sand' });
  slab(-46, -6.5, 46, 6.5, 0.04, 0.04, COBBLE);
  const PH = 7;
  wallX(-48, 48, -38, 0, PH, 1.2, SANDSTONE); wallX(-48, 48, 38, 0, PH, 1.2, SANDSTONE);
  wallZ(-38, 38, -48, 0, PH, 1.2, SANDSTONE); wallZ(-38, 38, 48, 0, PH, 1.2, SANDSTONE);
  for (let x = -47; x < 48; x += 3) { addBox(x, PH, -38.6, x + 1.5, PH + 0.6, -37.4, SANDSTONE, { solid: false }); addBox(x, PH, 37.4, x + 1.5, PH + 0.6, 38.6, SANDSTONE, { solid: false }); }
  { // Palace
    const x0 = -30, x1 = -6, z0 = 12, z1 = 30, H1 = 3.6, H2 = 3.4, T = 0.6;
    slab(x0, z0, x1, z1, 0.06, 0.06, FLOOR);
    wallX(x0, x1, z0, 0, H1, T, PLASTER, [door(-24), door(-12), win(-18, 1.1)]);
    wallX(x0, x1, z1, 0, H1, T, PLASTER, [win(-24, 1.1), win(-12, 1.1), door(-18)]);
    wallZ(z0, z1, x0, 0, H1, T, PLASTER, [door(21), win(16, 1.1)]);
    wallZ(z0, z1, x1, 0, H1, T, PLASTER, [door(18), win(25, 1.1)]);
    wallZ(z0, z1, -18, 0, H1, 0.4, PLASTER2, [door(16, 2.2, 2.7), door(26, 2.2, 2.7)]);
    const hole = { x0: -29.4, x1: -26.4, z0: 13, z1: 20 };
    slab(x0, z0, x1, z1, H1 + 0.3, 0.3, CONCRETE, hole);
    stairs(-29.4, 13, 3, 7, H1 + 0.3, 'z', 1, CONCRETE);
    wallX(x0, x1, z0, H1 + 0.3, H2, T, PLASTER, [win(-24, H1 + 1.2, 1.6), win(-18, H1 + 1.2, 1.6), win(-12, H1 + 1.2, 1.6)]);
    wallX(x0, x1, z1, H1 + 0.3, H2, T, PLASTER, [win(-24, H1 + 1.2), win(-12, H1 + 1.2)]);
    wallZ(z0, z1, x0, H1 + 0.3, H2, T, PLASTER, [win(24, H1 + 1.2)]);
    wallZ(z0, z1, x1, H1 + 0.3, H2, T, PLASTER, [win(16, H1 + 1.2, 1.6), win(25, H1 + 1.2, 1.6), door(21, 1.6, 2.4, H1 + 0.3)]);
    addBox(x1, H1, 18, x1 + 3, H1 + 0.3, 24, CONCRETE);
    addBox(x1 + 2.8, H1 + 0.3, 18, x1 + 3, H1 + 1.3, 24, SANDSTONE);
    addBox(x1, H1 + 0.3, 17.8, x1 + 3, H1 + 1.3, 18, SANDSTONE); addBox(x1, H1 + 0.3, 24, x1 + 3, H1 + 1.3, 24.2, SANDSTONE);
    const RY = H1 + 0.3 + H2;
    slab(x0 - 0.4, z0 - 0.4, x1 + 0.4, z1 + 0.4, RY + 0.3, 0.3, CONCRETE);
    wallX(x0 - 0.4, x1 + 0.4, z0 - 0.2, RY + 0.3, 0.9, 0.4, SANDSTONE); wallX(x0 - 0.4, x1 + 0.4, z1 + 0.2, RY + 0.3, 0.9, 0.4, SANDSTONE);
    wallZ(z0 - 0.4, z1 + 0.4, x0 - 0.2, RY + 0.3, 0.9, 0.4, SANDSTONE); wallZ(z0 - 0.4, z1 + 0.4, x1 + 0.2, RY + 0.3, 0.9, 0.4, SANDSTONE);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(3, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), pbr('plaster', { color: 0x7fb0b8, tile: 2 }));
    dome.position.set(-12, RY + 0.3, 21); dome.castShadow = true; K.group.add(dome);
    K.boxes.push({ min: [-14.2, RY + 0.3, 19.2], max: [-9.8, RY + 2.6, 22.8], mat: 'stone' });
    crate(-27, 27); crate(-25.6, 27.2); crate(-26.3, 27.1, 1.2, 1.3); crate(-9, 14); crate(-21, 25, 1.1, H1 + 0.3);
    barrel(-28.7, 14); barrel(-6.7, 29);
  }
  { // Warehouse
    const x0 = 8, x1 = 36, z0 = 12, z1 = 32, H = 7, T = 0.5;
    slab(x0, z0, x1, z1, 0.05, 0.05, CONCRETE);
    wallX(x0, x1, z0, 0, H, T, METAL, [door(16, 5, 4.6), door(30, 2, 2.6), win(23, 4.2, 4, 1)]);
    wallX(x0, x1, z1, 0, H, T, METAL, [door(22, 2, 2.6), win(13, 4.2, 3, 1), win(31, 4.2, 3, 1)]);
    wallZ(z0, z1, x0, 0, H, T, METAL, [door(22, 2.2, 2.7)]);
    wallZ(z0, z1, x1, 0, H, T, METAL, [win(18, 4.2, 3, 1), win(27, 4.2, 3, 1)]);
    slab(x0 - 0.5, z0 - 0.5, x1 + 0.5, z1 + 0.5, H + 0.3, 0.3, pbr('rust', { color: 0x9aa0a6, metal: 0.5, tile: 4 }));
    addBox(x0 + 0.3, 3.4, z1 - 3, x1 - 0.3, 3.7, z1 - 0.3, METAL);
    addBox(x0 + 0.3, 3.7, z1 - 3.05, x1 - 3.4, 4.6, z1 - 2.95, METAL);
    stairs(x1 - 3.3, z1 - 10, 3, 7, 3.7, 'z', 1, CONCRETE);
    K.container(15, 17.3, true, 0x2f5f7f); K.container(15, 17.3, true, 0x8f3b3b, 1, 2.6);
    K.container(27.3, 23, false, 0x6b7f3b);
    crate(21, 24); crate(22.4, 24); crate(21.7, 24, 1.3, 1.3); crate(30, 15); crate(31.4, 15.4, 1.1);
    barrel(10, 30); barrel(11, 30.3); barrel(33.5, 14);
  }
  { // Houses
    const x0 = -40, x1 = -26, z0 = -30, z1 = -16, H = 3.8;
    slab(x0, z0, x1, z1, 0.06, 0.06, FLOOR);
    wallX(x0, x1, z0, 0, H, 0.6, PLASTER2, [win(-36, 1.2), win(-30, 1.2)]);
    wallX(x0, x1, z1, 0, H, 0.6, PLASTER2, [door(-36), win(-30, 1.2)]);
    wallZ(z0, z1, x0, 0, H, 0.6, PLASTER2, [win(-23, 1.2)]);
    wallZ(z0, z1, x1, 0, H, 0.6, PLASTER2, [door(-20), win(-26, 1.2)]);
    slab(x0 - 0.3, z0 - 0.3, x1 + 0.3, z1 + 0.3, H + 0.3, 0.3, CONCRETE);
    wallX(x0 - 0.3, x1 + 0.3, z0 - 0.15, H + 0.3, 0.8, 0.3, SANDSTONE); wallZ(z0 - 0.3, z1 + 0.3, x0 - 0.15, H + 0.3, 0.8, 0.3, SANDSTONE);
    crate(-24.8, -26); crate(-24.8, -24.6); crate(-24.8, -25.3, 1.3, 1.3); crate(-23.5, -25.3, 1.2); crate(-23.3, -27.2, 1.1); crate(-25.3, -25.3, 1.2, 2.6);
    const bx0 = 14, bx1 = 30, bz0 = -32, bz1 = -18, BH = 3.6;
    slab(bx0, bz0, bx1, bz1, 0.06, 0.06, FLOOR);
    wallX(bx0, bx1, bz1, 0, BH, 0.6, BRICK, [door(18), win(24, 1.2), door(28)]);
    wallX(bx0, bx1, bz0, 0, BH, 0.6, BRICK, [win(18, 1.2), win(26, 1.2)]);
    wallZ(bz0, bz1, bx0, 0, BH, 0.6, BRICK, [door(-25)]);
    wallZ(bz0, bz1, bx1, 0, BH, 0.6, BRICK, [win(-25, 1.2)]);
    slab(bx0, bz0, bx1, bz1, BH + 0.3, 0.3, CONCRETE);
    wallX(bx0, bx1, bz1, BH + 0.3, 3.2, 0.6, BRICK, [win(17, BH + 1.2), win(22, BH + 1.2), door(27, 1.6, 2.4, BH + 0.3)]);
    wallX(bx0, bx1, bz0, BH + 0.3, 3.2, 0.6, BRICK, [win(22, BH + 1.2)]);
    wallZ(bz0, bz1, bx0, BH + 0.3, 3.2, 0.6, BRICK, [win(-25, BH + 1.2, 2)]);
    wallZ(bz0, bz1, bx1, BH + 0.3, 3.2, 0.6, BRICK, [win(-21, BH + 1.2), win(-28, BH + 1.2)]);
    slab(bx0 - 0.3, bz0 - 0.3, bx1 + 0.3, bz1 + 0.3, BH + 3.8, 0.3, ROOF);
    stairs(31, -14, 2.2, 7, BH + 0.3, 'x', -1, SANDSTONE);
    addBox(24.0, BH, -17.7, 31, BH + 0.3, -14, SANDSTONE);
    addBox(30.8, BH + 0.3, -17.7, 31, BH + 1.2, -14, SANDSTONE);
  }
  { // Courtyard + well
    wallX(-12, -3, -12, 0, 1.6, 0.6, SANDSTONE); wallX(3, 12, -12, 0, 1.6, 0.6, SANDSTONE); wallX(-12, 12, -32, 0, 1.6, 0.6, SANDSTONE);
    wallZ(-32, -12, -12, 0, 1.6, 0.6, SANDSTONE, [door(-22, 2.5, 1.6)]); wallZ(-32, -12, 12, 0, 1.6, 0.6, SANDSTONE, [door(-22, 2.5, 1.6)]);
    slab(-11.7, -31.7, 11.7, -12.3, 0.04, 0.04, COBBLE);
    const well = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.7, 1.1, 28, 1, true), pbr('sandstone', { tile: 1.5 })); well.position.set(0, 0.55, -22); well.castShadow = well.receiveShadow = true; K.group.add(well);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.16, 8, 28), SANDSTONE); rim.rotation.x = Math.PI / 2; rim.position.set(0, 1.1, -22); K.group.add(rim);
    const water = new THREE.Mesh(new THREE.CircleGeometry(1.5, 24), new THREE.MeshStandardMaterial({ color: 0x1d4e5a, roughness: 0.05, metalness: 0.4 })); water.rotation.x = -Math.PI / 2; water.position.set(0, 0.6, -22); K.group.add(water);
    K.boxes.push({ min: [-1.7, 0, -23.7], max: [1.7, 1.2, -20.3], mat: 'stone' });
    sandbags(-8, -18, -5, -17); sandbags(5, -28, 8, -27); crate(-9, -29); crate(9, -15); crate(9, -16.4, 1.1);
  }
  { // Market street
    const stall = (x, z, col) => {
      const aw = new THREE.MeshStandardMaterial({ color: col, roughness: 0.9, side: THREE.DoubleSide });
      addBox(x - 2, 2.7, z - 1.6, x + 2, 2.78, z + 1.6, aw, { solid: false });
      for (const [px, pz] of [[x - 1.9, z - 1.5], [x + 1.9, z - 1.5], [x - 1.9, z + 1.5], [x + 1.9, z + 1.5]]) addBox(px - 0.06, 0, pz - 0.06, px + 0.06, 2.7, pz + 0.06, pbr('wood'), { solid: false });
      addBox(x - 1.8, 0, z - 0.5, x + 1.8, 1.0, z + 0.5, pbr('wood', { tile: 1.5 }), { surface: 'wood' });
      const cols = [0xd97706, 0x65a30d, 0xdc2626, 0xfacc15];
      for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), new THREE.MeshStandardMaterial({ color: cols[i % 4], roughness: 0.55 })); b.position.set(x - 1.5 + i * 0.6, 1.12, z); b.castShadow = true; K.group.add(b); }
    };
    stall(-32, 2, 0xb91c1c); stall(-20, -4, 0x1d4ed8); stall(26, 3, 0x15803d); stall(36, -4, 0xc2410c);
    addBox(-2.8, 0, -8, -1.2, 6, -6.4, SANDSTONE); addBox(1.2, 0, -8, 2.8, 6, -6.4, SANDSTONE); addBox(-2.8, 6, -8, 2.8, 7.2, -6.4, SANDSTONE);
    addBox(-2.8, 0, 6.4, -1.2, 6, 8, SANDSTONE); addBox(1.2, 0, 6.4, 2.8, 6, 8, SANDSTONE); addBox(-2.8, 6, 6.4, 2.8, 7.2, 8, SANDSTONE);
    addBox(-2.8, 6, -6.4, -1.2, 6.6, 6.4, SANDSTONE); addBox(1.2, 6, -6.4, 2.8, 6.6, 6.4, SANDSTONE);
    crate(-6, 0); crate(-6, 1.3); crate(-6, 0.65, 1.3, 1.3); crate(7, -1); crate(8.4, -1.2, 1.2);
    sandbags(-14, 4, -11, 5); sandbags(12, -5, 15, -4); sandbags(-40, -6, -37, -5); sandbags(38, 6, 41, 7);
    barrel(-3.5, 3); barrel(4, -3.5); barrel(18, 8); barrel(-16, -8);
    crate(-42, 8); crate(-42, 9.3); crate(42, -9); crate(42, -10.3); crate(42, -9.65, 1.3, 1.3);
    wallZ(-4, 4, -36, 0, 1.4, 0.6, SANDSTONE); wallZ(-4, 4, 36, 0, 1.4, 0.6, SANDSTONE);
  }
  palm(-44, 34); palm(44, 34); palm(-44, -34); palm(44, -34); palm(-2, 34); palm(4, -34); palm(-14, -10); palm(16, 9);
  return {
    spawns: [[-42, 0], [42, 0], [-40, 30], [40, -30], [-3, 30], [3, -36], [-22, -10], [22, 10], [0, -22], [-36, -22], [30, 36], [-18, 34], [44, 20], [-44, -14], [20, -12], [-10, 10]],
    teams: { red: [[-44, -2], [-44, 3], [-42, -8], [-42, 9], [-40, 0], [-45, 14]], blue: [[44, 2], [44, -3], [42, 8], [42, -8], [40, 0], [45, -14]] },
    bounds: { minX: -47, maxX: 47, minZ: -37, maxZ: 37 },
    light: { sky: 'day', sun: [0xfff1dc, 3.0], sunPos: [-30, 55, -40], hemi: [0xcfe2ff, 0xb08f62, 0.5], fog: [0xd9c7a8, 80, 280], exposure: 1.0, env: 0.9 },
  };
}

// ─── Harbor (night) ─────────────────────────────────────────────────────────
function harbor(K) {
  const { addBox, wallX, wallZ, door, win, slab, stairs, crate, barrel, sandbags, container, lamp, truck } = K;
  const ASPH = pbr('asphalt'), CONC = pbr('concrete'), BLOCK = pbr('blockwall', { color: 0xbfc3c7 }), RUST = pbr('rust', { metal: 0.5 }), CORR = pbr('corrugated', { metal: 0.5, rough: 0.6, color: 0xa7adb3 });
  addBox(-50, -1, -40, 50, 0, 36, ASPH, { cast: false, surface: 'stone' });
  slab(-50, 28, 50, 36, 0.06, 0.06, CONC);
  // quay wall + water
  addBox(-50, -2.5, 35.4, 50, 0.06, 36, CONC, { solid: false });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(400, 160, 1, 1), new THREE.MeshStandardMaterial({ color: 0x0b1e2e, roughness: 0.08, metalness: 0.6 }));
  water.rotation.x = -Math.PI / 2; water.position.set(0, -1.6, 116); K.group.add(water);
  addBox(-50, 0, 35.6, 50, 3, 36.4, CONC, { visible: false });
  for (let x = -44; x <= 44; x += 8) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.7, 12), new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.6, roughness: 0.5 })); b.position.set(x, 0.4, 35); b.castShadow = true; K.group.add(b); K.boxes.push({ min: [x - 0.3, 0, 34.7], max: [x + 0.3, 0.75, 35.3], mat: 'metal' }); }
  // ship hull beyond quay (backdrop)
  const hull = new THREE.Mesh(new THREE.BoxGeometry(80, 10, 14), pbr('rust', { color: 0x7f1d1d, tile: 6 })); hull.position.set(-5, 2, 46); K.group.add(hull);
  for (let i = 0; i < 9; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(6, 2.6, 2.45), pbr('corrugated', { color: [0x1d4ed8, 0xb45309, 0x15803d, 0x9f1239][i % 4], tile: 2.6 })); c.position.set(-36 + i * 8.5, 8.3, 46 + (i % 2) * 3); K.group.add(c); }
  // perimeter fences
  wallX(-48, 48, -38, 0, 5, 0.4, CORR); wallZ(-38, 36, -48, 0, 5, 0.4, CORR); wallZ(-38, 36, 48, 0, 5, 0.4, CORR);
  // container yard
  const C = [0x1d4ed8, 0xb45309, 0x15803d, 0x9f1239, 0x6b7280, 0x0e7490, 0xa16207];
  let ci = 0; const col = () => C[(ci++) % C.length];
  const rows = [[-12, [[-17, 2], [-10, 1], [-3, 3], [10, 1], [17, 2]]], [-5, [[-14, 1], [-7, 2], [7, 2], [14, 1]]], [5, [[-17, 1], [-10, 2], [10, 3], [17, 1]]], [12, [[-14, 2], [-3, 1], [3, 2], [14, 2]]]];
  for (const [z, list] of rows) for (const [x, n] of list) container(x, z, true, col(), n);
  container(-24, 0, false, col(), 2); container(24, 0, false, col(), 1); container(0, 20, true, col(), 1); container(-8, 22, false, col(), 2); container(9, 23, false, col(), 1);
  // gantry crane over the yard
  const Y = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.5, roughness: 0.45 });
  for (const x of [-21, 21]) for (const z of [-17, 17]) addBox(x - 0.6, 0, z - 0.6, x + 0.6, 15, z + 0.6, Y, { surface: 'metal' });
  addBox(-21.6, 15, -17.6, 21.6, 16.4, -16.4, Y); addBox(-21.6, 15, 16.4, 21.6, 16.4, 17.6, Y);
  addBox(-21.6, 15, -17.6, -20.4, 16.4, 17.6, Y); addBox(20.4, 15, -17.6, 21.6, 16.4, 17.6, Y);
  addBox(-3, 13.6, -17, 3, 15, 17, Y, { solid: false });
  // west warehouse
  { const x0 = -45, x1 = -27, z0 = -33, z1 = -14, H = 8;
    slab(x0, z0, x1, z1, 0.05, 0.05, CONC);
    wallX(x0, x1, z1, 0, H, 0.5, RUST, [door(-36, 5, 4.6), win(-30, 4.5, 3, 1)]);
    wallX(x0, x1, z0, 0, H, 0.5, RUST, [door(-40, 2, 2.6)]);
    wallZ(z0, z1, x1, 0, H, 0.5, RUST, [door(-24, 2.2, 2.7), win(-18, 4.5, 3, 1), win(-29, 4.5, 3, 1)]);
    wallZ(z0, z1, x0, 0, H, 0.5, RUST);
    slab(x0 - 0.4, z0 - 0.4, x1 + 0.4, z1 + 0.4, H + 0.3, 0.3, CORR);
    addBox(x0 + 0.3, 3.6, z0 + 0.3, x0 + 3.3, 3.9, z1 - 0.3, CORR);
    addBox(x0 + 3.25, 3.9, z0 + 0.3, x0 + 3.35, 4.8, z1 - 8, CORR);
    stairs(x0 + 3.4, -14.6, 3, 7, 3.9, 'z', -1, CONC);
    crate(-38, -28); crate(-36.6, -28); crate(-37.3, -28, 1.3, 1.3); crate(-31, -20); crate(-31, -21.4, 1.2); crate(-40, -19);
    barrel(-30, -30); barrel(-29.1, -30.4); barrel(-29.6, -29.4);
    const L = new THREE.PointLight(0xfff4d6, 18, 20, 1.5); L.position.set(-36, 7, -24); K.group.add(L); K.lights.push(L);
  }
  // east office (2 floors)
  { const x0 = 24, x1 = 42, z0 = -33, z1 = -20, H1 = 3.5;
    slab(x0, z0, x1, z1, 0.05, 0.05, CONC);
    wallX(x0, x1, z1, 0, H1, 0.5, BLOCK, [door(28), win(33, 1.1, 2), win(38, 1.1, 2)]);
    wallX(x0, x1, z0, 0, H1, 0.5, BLOCK, [win(30, 1.1, 2)]);
    wallZ(z0, z1, x0, 0, H1, 0.5, BLOCK, [door(-26.5)]);
    wallZ(z0, z1, x1, 0, H1, 0.5, BLOCK, [win(-26.5, 1.1, 2)]);
    const hole = { x0: 38.4, x1: 41.4, z0: -32.4, z1: -25.4 };
    slab(x0, z0, x1, z1, H1 + 0.3, 0.3, CONC, hole);
    stairs(38.4, -32.4, 3, 7, H1 + 0.3, 'z', 1, CONC);
    wallX(x0, x1, z1, H1 + 0.3, 3, 0.5, BLOCK, [win(28, H1 + 1.1, 2), win(33, H1 + 1.1, 2)]);
    wallX(x0, x1, z0, H1 + 0.3, 3, 0.5, BLOCK, [win(30, H1 + 1.1, 2), win(36, H1 + 1.1, 2)]);
    wallZ(z0, z1, x0, H1 + 0.3, 3, 0.5, BLOCK, [win(-26.5, H1 + 1.1, 3)]);
    wallZ(z0, z1, x1, H1 + 0.3, 3, 0.5, BLOCK);
    slab(x0 - 0.3, z0 - 0.3, x1 + 0.3, z1 + 0.3, H1 + 3.6, 0.3, CONC);
    crate(30, -30); crate(26, -23); barrel(35, -23);
    const L = new THREE.PointLight(0xdbeafe, 10, 14, 1.5); L.position.set(33, 3, -27); K.group.add(L); K.lights.push(L);
  }
  // quay hut + trucks + cover
  addBox(18, 0, 28.6, 26, 3, 33, BLOCK); wallX(18, 26, 28.4, 0, 3, 0.3, BLOCK, [door(22)]);
  truck(-30, 22, true, 0xb91c1c); truck(32, 8, false, 0x1d4ed8); truck(-6, -27, true, 0x15803d);
  sandbags(-44, 4, -41, 5); sandbags(41, 14, 44, 15); crate(-20, 28); crate(-18.7, 28); crate(30, 25); crate(31.3, 25.2, 1.1);
  barrel(4, 28); barrel(4.9, 28.4); barrel(-44, -6); barrel(44, -8);
  for (const [x, z] of [[-30, 32], [0, 32], [30, 32], [-30, -8], [30, -14], [0, -34], [-12, 0], [12, 0]]) lamp(x, z, 7, 0xffb46b, 40);
  return {
    spawns: [[-42, 20], [42, 20], [-38, 0], [40, -6], [0, 30], [0, -30], [-20, -30], [18, -16], [-34, -24], [33, -27], [-12, 26], [14, 26], [-30, 8], [30, 14], [-44, -30], [44, -34]],
    teams: { red: [[-42, 24], [-40, 30], [-44, 16], [-36, 31], [-44, 8], [-34, 26]], blue: [[42, -8], [40, -2], [44, -14], [36, -10], [44, 4], [38, 10]] },
    bounds: { minX: -47, maxX: 47, minZ: -37, maxZ: 35 },
    light: { sky: 'night', sun: [0x9bb7ff, 0.9], sunPos: [30, 60, 40], hemi: [0x3b4a6b, 0x1a1a22, 0.35], fog: [0x0b1220, 45, 170], exposure: 1.25, env: 0.6 },
  };
}

// ─── Frostbite (snow) ───────────────────────────────────────────────────────
function frost(K) {
  const { addBox, wallX, wallZ, door, win, slab, stairs, crate, barrel, sandbags, pine, rock } = K;
  const SNOW = pbr('snow'), BLOCK = pbr('blockwall', { color: 0xc8ccd0 }), WOOD = pbr('wood', { color: 0xc9b7a0 }), CONC = pbr('concrete', { color: 0xdedede }), ROOF = pbr('corrugated', { color: 0x7f1d1d, metal: 0.3 });
  addBox(-50, -1, -40, 50, 0, 40, SNOW, { cast: false, surface: 'snow' });
  const PH = 4;
  for (const [a, b, c, isX] of [[-48, 48, -38, 1], [-48, 48, 38, 1], [-38, 38, -48, 0], [-38, 38, 48, 0]]) {
    if (isX) { wallX(a, b, c, 0, PH, 1.2, BLOCK); addBox(a, PH, c - 0.7, b, PH + 0.25, c + 0.7, SNOW, { solid: false }); }
    else { wallZ(a, b, c, 0, PH, 1.2, BLOCK); addBox(c - 0.7, PH, a, c + 0.7, PH + 0.25, b, SNOW, { solid: false }); }
  }
  // central bunker
  { const x0 = -9, x1 = 9, z0 = -7, z1 = 7, H = 3.4;
    slab(x0, z0, x1, z1, 0.05, 0.05, CONC);
    wallX(x0, x1, z0, 0, H, 0.8, BLOCK, [door(-4, 2), door(4, 2), win(0, 1.4, 2.5, 0.5)]);
    wallX(x0, x1, z1, 0, H, 0.8, BLOCK, [door(0, 2.2), win(-5, 1.4, 2, 0.5), win(5, 1.4, 2, 0.5)]);
    wallZ(z0, z1, x0, 0, H, 0.8, BLOCK, [door(0, 2)]); wallZ(z0, z1, x1, 0, H, 0.8, BLOCK, [door(0, 2)]);
    for (const [x, z] of [[-3, -2], [3, 2]]) addBox(x - 0.4, 0, z - 0.4, x + 0.4, H, z + 0.4, BLOCK);
    slab(x0 - 0.5, z0 - 0.5, x1 + 0.5, z1 + 0.5, H + 0.4, 0.4, CONC);
    addBox(x0 - 0.5, H + 0.4, z0 - 0.5, x1 + 0.5, H + 0.55, z1 + 0.5, SNOW, { solid: false });
    wallX(x0 - 0.5, x1 + 0.5, z0 - 0.3, H + 0.4, 0.9, 0.4, BLOCK); wallX(x0 - 0.5, x1 + 0.5, z1 + 0.3, H + 0.4, 0.9, 0.4, BLOCK, [door(0, 2, 1, H + 0.4)]);
    stairs(-1, 14.6, 2, 7, H + 0.4, 'z', -1, CONC);
    sandbags(-3, -4.5, 3, -3.7, 0.9); crate(6, 4); crate(-6, -4.5);
  }
  // cabins
  const cabin = (cx, cz, rot) => {
    const w = 8, d = 6, H = 3.2, x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
    slab(x0, z0, x1, z1, 0.15, 0.15, WOOD);
    wallX(x0, x1, z0, 0, H, 0.35, WOOD, rot ? [win(cx - 2, 1.1), win(cx + 2, 1.1)] : [door(cx), win(cx + 2.4, 1.1)]);
    wallX(x0, x1, z1, 0, H, 0.35, WOOD, rot ? [door(cx), win(cx - 2.4, 1.1)] : [win(cx - 2, 1.1), win(cx + 2, 1.1)]);
    wallZ(z0, z1, x0, 0, H, 0.35, WOOD, [win(cz, 1.1)]); wallZ(z0, z1, x1, 0, H, 0.35, WOOD, [door(cz)]);
    slab(x0 - 0.6, z0 - 0.6, x1 + 0.6, z1 + 0.6, H + 0.25, 0.25, ROOF);
    addBox(x0 - 0.6, H + 0.25, z0 - 0.6, x1 + 0.6, H + 0.45, z1 + 0.6, SNOW, { solid: false });
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.4, 0.7), BLOCK); chim.position.set(x1 - 1.2, H + 1, cz); chim.castShadow = true; K.group.add(chim);
    crate(cx - 2.6, cz + (rot ? -1.6 : 1.6), 1.0, 0.15);
    const L = new THREE.PointLight(0xffb070, 8, 10, 1.6); L.position.set(cx, 2.4, cz); K.group.add(L); K.lights.push(L);
  };
  cabin(-28, 20, 0); cabin(28, -20, 1); cabin(30, 22, 0); cabin(-30, -22, 1);
  // watchtowers
  const tower = (x, z) => {
    const W = new THREE.MeshStandardMaterial({ color: 0x5b4636, roughness: 0.9 });
    for (const [dx, dz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) addBox(x + dx - 0.15, 0, z + dz - 0.15, x + dx + 0.15, 5.2, z + dz + 0.15, W, { surface: 'wood' });
    addBox(x - 2, 4.6, z - 2, x + 2, 4.9, z + 2, WOOD);
    wallX(x - 2, x + 2, z - 1.9, 4.9, 1.1, 0.15, WOOD); wallZ(z - 2, z + 2, x - 1.9, 4.9, 1.1, 0.15, WOOD); wallZ(z - 2, z + 2, x + 1.9, 4.9, 1.1, 0.15, WOOD);
    addBox(x - 2.3, 7.2, z - 2.3, x + 2.3, 7.45, z + 2.3, ROOF, { solid: false });
    stairs(x - 1.2, z + 9.5, 2.4, 7.5, 4.9, 'z', -1, WOOD);
  };
  tower(-36, -4); tower(36, 4);
  // trench & cover
  sandbags(-20, 10, -12, 11); sandbags(12, -11, 20, -10); sandbags(-4, 22, 4, 23); sandbags(-4, -23, 4, -22);
  sandbags(-44, 26, -40, 27); sandbags(40, -27, 44, -26);
  crate(-16, -12); crate(-14.7, -12); crate(-15.4, -12, 1.3, 1.3); crate(16, 13); crate(17.3, 13.2, 1.1);
  for (const [x, z] of [[-8, 28], [8, -28], [20, 0], [-20, 0], [0, 32]]) { const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 4, 20), pbr('bluemetal', { color: 0x4b5563, metal: 0.6, tile: 2 })); tank.rotation.z = Math.PI / 2; tank.position.set(x, 1.3, z); tank.castShadow = tank.receiveShadow = true; K.group.add(tank); K.boxes.push({ min: [x - 2, 0, z - 1.3], max: [x + 2, 2.6, z + 1.3], mat: 'metal' }); }
  barrel(-6, 26, 0x1e3a8a); barrel(6, -26, 0x1e3a8a);
  for (const [x, z, h] of [[-42, 32, 9], [-36, 30, 7], [42, -32, 9], [36, -30, 8], [-42, -32, 8], [42, 32, 9], [-18, 30, 7], [18, -31, 7], [-44, 10, 8], [44, -12, 8], [-12, -30, 6], [12, 30, 6], [-24, 6, 7], [24, -6, 7], [0, -34, 8], [-44, -18, 7], [44, 18, 7]]) pine(x, z, h);
  for (const [x, z, s] of [[-14, 18, 1.6], [14, -18, 1.6], [-30, 4, 1.4], [30, -4, 1.4], [-6, -16, 1.2], [6, 16, 1.2], [22, 30, 1.8], [-22, -30, 1.8]]) rock(x, z, s, true);
  return {
    spawns: [[0, 30], [0, -30], [-40, 0], [40, 0], [-20, 30], [20, -30], [-34, 14], [34, -14], [-12, -18], [12, 18], [-35, -25], [35, 25], [-24, -12], [24, 12], [-44, 22], [44, -22]],
    teams: { red: [[-6, 33], [0, 34], [6, 33], [-12, 34], [12, 34], [-18, 33]], blue: [[-6, -33], [0, -34], [6, -33], [-12, -34], [12, -34], [18, -33]] },
    bounds: { minX: -47, maxX: 47, minZ: -37, maxZ: 37 },
    light: { sky: 'snow', sun: [0xf8fafc, 1.6], sunPos: [-25, 60, 35], hemi: [0xe2e8f0, 0x94a3b8, 0.7], fog: [0xdfe6ec, 35, 190], exposure: 1.0, env: 1.0 },
    snow: true,
  };
}

const BUILDERS = { dust, harbor, frost };
export function buildMap(scene, id) {
  const K = kit(scene);
  const info = (BUILDERS[id] || dust)(K);
  const v = (a) => new THREE.Vector3(a[0], 0.1, a[1]);
  return { id, boxes: K.boxes, group: K.group, lights: K.lights, spawns: info.spawns.map(v), teamSpawns: { red: info.teams.red.map(v), blue: info.teams.blue.map(v) }, bounds: info.bounds, light: info.light, snow: !!info.snow };
}

export function rayBoxes(boxes, ox, oy, oz, dx, dy, dz, maxT) {
  let best = null, bt = maxT;
  const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
  for (const b of boxes) {
    let t1 = (b.min[0] - ox) * ix, t2 = (b.max[0] - ox) * ix;
    let tmin = Math.min(t1, t2), tmax = Math.max(t1, t2), axis = 0;
    t1 = (b.min[1] - oy) * iy; t2 = (b.max[1] - oy) * iy;
    let lo = Math.min(t1, t2), hi = Math.max(t1, t2);
    if (lo > tmin) { tmin = lo; axis = 1; } if (hi < tmax) tmax = hi;
    t1 = (b.min[2] - oz) * iz; t2 = (b.max[2] - oz) * iz;
    lo = Math.min(t1, t2); hi = Math.max(t1, t2);
    if (lo > tmin) { tmin = lo; axis = 2; } if (hi < tmax) tmax = hi;
    if (tmax < 0 || tmin > tmax || tmin > bt || tmin < 0) continue;
    bt = tmin;
    const n = [0, 0, 0]; n[axis] = -Math.sign([dx, dy, dz][axis]) || 1;
    best = { t: tmin, normal: n, box: b };
  }
  return best;
}

export function buildNav(boxes, bounds) {
  const step = 2, pts = [], idx = new Map();
  const blocked = (x, z) => boxes.some((b) => b.min[1] < 1.6 && b.max[1] > 0.35 && x > b.min[0] - 0.5 && x < b.max[0] + 0.5 && z > b.min[2] - 0.5 && z < b.max[2] + 0.5);
  for (let x = bounds.minX + 1; x <= bounds.maxX - 1; x += step) for (let z = bounds.minZ + 1; z <= bounds.maxZ - 1; z += step) {
    if (blocked(x, z)) continue;
    idx.set(x + ',' + z, pts.length); pts.push({ x, z, n: [], i: pts.length });
  }
  const low = boxes.filter((b) => b.max[1] > 0.4 && b.min[1] < 1.2);
  for (const p of pts) for (const [dx, dz] of [[step, 0], [0, step], [step, step], [step, -step]]) {
    const j = idx.get((p.x + dx) + ',' + (p.z + dz)); if (j == null) continue;
    const len = Math.hypot(dx, dz);
    if (rayBoxes(low, p.x, 0.8, p.z, dx / len, 0.0001, dz / len, len)) continue;
    p.n.push(j); pts[j].n.push(p.i);
  }
  return pts;
}
