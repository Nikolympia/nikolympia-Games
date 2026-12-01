// "Dust Yard" — desert town map. Every solid piece is an axis-aligned box: the same list
// drives rendering, player collision, bullet raycasts and bot navigation.
import * as THREE from './lib/three.module.min.js';
import { mat } from './textures.js';

export function buildMap(scene) {
  const boxes = [];      // { min:[x,y,z], max:[x,y,z] }
  const group = new THREE.Group();
  scene.add(group);

  function addBox(x0, y0, z0, x1, y1, z1, material, opts = {}) {
    const minX = Math.min(x0, x1), maxX = Math.max(x0, x1), minY = Math.min(y0, y1), maxY = Math.max(y0, y1), minZ = Math.min(z0, z1), maxZ = Math.max(z0, z1);
    const w = maxX - minX, h = maxY - minY, d = maxZ - minZ;
    if (w <= 0.001 || h <= 0.001 || d <= 0.001) return null;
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
    if (opts.solid !== false) boxes.push({ min: [minX, minY, minZ], max: [maxX, maxY, maxZ], mat: opts.surface || 'stone' });
    return m;
  }

  /** Wall along X (from x0 to x1 at z, thickness t) with rectangular openings [{a,b,y0,y1}] in world x. */
  function wallX(x0, x1, z, y0, h, t, material, openings = []) {
    const cuts = [x0, x1];
    openings.forEach((o) => cuts.push(o.a, o.b));
    const xs = [...new Set(cuts)].filter((v) => v >= x0 && v <= x1).sort((a, b) => a - b);
    for (let i = 0; i < xs.length - 1; i++) {
      const a = xs[i], b = xs[i + 1], mid = (a + b) / 2;
      const holes = openings.filter((o) => mid > o.a && mid < o.b).sort((p, q) => p.y0 - q.y0);
      let y = y0;
      for (const o of holes) { addBox(a, y, z - t / 2, b, o.y0, z + t / 2, material); y = o.y1; }
      addBox(a, y, z - t / 2, b, y0 + h, z + t / 2, material);
    }
  }
  function wallZ(z0, z1, x, y0, h, t, material, openings = []) {
    const cuts = [z0, z1];
    openings.forEach((o) => cuts.push(o.a, o.b));
    const zs = [...new Set(cuts)].filter((v) => v >= z0 && v <= z1).sort((a, b) => a - b);
    for (let i = 0; i < zs.length - 1; i++) {
      const a = zs[i], b = zs[i + 1], mid = (a + b) / 2;
      const holes = openings.filter((o) => mid > o.a && mid < o.b).sort((p, q) => p.y0 - q.y0);
      let y = y0;
      for (const o of holes) { addBox(x - t / 2, y, a, x + t / 2, o.y0, b, material); y = o.y1; }
      addBox(x - t / 2, y, a, x + t / 2, y0 + h, b, material);
    }
  }
  const door = (c, w = 1.8, h = 2.5, y0 = 0) => ({ a: c - w / 2, b: c + w / 2, y0, y1: y0 + h });
  const win = (c, y0, w = 1.4, h = 1.2) => ({ a: c - w / 2, b: c + w / 2, y0, y1: y0 + h });
  /** Floor slab with a rectangular hole (for stairwells). */
  function slab(x0, z0, x1, z1, y, th, material, hole) {
    if (!hole) { addBox(x0, y - th, z0, x1, y, z1, material); return; }
    addBox(x0, y - th, z0, hole.x0, y, z1, material);
    addBox(hole.x1, y - th, z0, x1, y, z1, material);
    addBox(hole.x0, y - th, z0, hole.x1, y, hole.z0, material);
    addBox(hole.x0, y - th, hole.z1, hole.x1, y, z1, material);
  }
  /** Stairs rising along +dir axis. */
  function stairs(x0, z0, width, length, height, axis, dirSign, material) {
    const n = Math.ceil(height / 0.3), sh = height / n, sl = length / n;
    for (let i = 0; i < n; i++) {
      const top = (i + 1) * sh;
      if (axis === 'z') {
        const za = dirSign > 0 ? z0 + i * sl : z0 - (i + 1) * sl, zb = za + sl;
        addBox(x0, 0, za, x0 + width, top, zb, material);
      } else {
        const xa = dirSign > 0 ? x0 + i * sl : x0 - (i + 1) * sl, xb = xa + sl;
        addBox(xa, 0, z0, xb, top, z0 + width, material);
      }
    }
  }
  function crate(x, z, s = 1.3, y = 0, rot) {
    const m = addBox(x - s / 2, y, z - s / 2, x + s / 2, y + s, z + s / 2, mat('wood'), { stretch: true, surface: 'wood' });
    return m;
  }
  function barrel(x, z) {
    const g = new THREE.CylinderGeometry(0.42, 0.42, 1.2, 18);
    const m = new THREE.Mesh(g, mat('metal', { color: 0x9a4a2a, metalness: 0.4, roughness: 0.6 }));
    m.position.set(x, 0.6, z); m.castShadow = m.receiveShadow = true; group.add(m);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.03, 6, 20), new THREE.MeshStandardMaterial({ color: 0x333333, metalness: 0.8, roughness: 0.4 }));
    ring.rotation.x = Math.PI / 2; ring.position.set(x, 0.95, z); group.add(ring);
    const r2 = ring.clone(); r2.position.y = 0.25; group.add(r2);
    boxes.push({ min: [x - 0.42, 0, z - 0.42], max: [x + 0.42, 1.2, z + 0.42], mat: 'metal' });
  }
  function sandbags(x0, z0, x1, z1, h = 1.1) {
    addBox(x0, 0, z0, x1, h, z1, mat('sandbag'), { surface: 'sand' });
  }
  function palm(x, z, hgt = 7) {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 1 });
    let px = x, pz = z, y = 0;
    const lean = Math.random() * Math.PI * 2;
    for (let i = 0; i < 7; i++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.22 - i * 0.015, 0.26 - i * 0.015, hgt / 7, 8), trunkMat);
      px += Math.cos(lean) * 0.12 * i * 0.3; pz += Math.sin(lean) * 0.12 * i * 0.3;
      seg.position.set(px, y + hgt / 14, pz); seg.castShadow = true; group.add(seg); y += hgt / 7;
    }
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4d7a2a, roughness: 0.9, side: THREE.DoubleSide });
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2;
      const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.quadraticCurveTo(1.6, 0.5, 3.4, 0); shape.quadraticCurveTo(1.6, -0.5, 0, 0);
      const leaf = new THREE.Mesh(new THREE.ShapeGeometry(shape, 6), leafMat);
      leaf.position.set(px, y, pz); leaf.rotation.set(-Math.PI / 2 + 0.5, 0, 0);
      const holder = new THREE.Group(); holder.position.set(px, y, pz); holder.rotation.y = a;
      leaf.position.set(0, 0, 0); leaf.rotation.set(0.45, 0, 0); leaf.rotation.order = 'YXZ';
      const tilt = new THREE.Group(); tilt.rotation.z = -0.35; tilt.add(leaf); holder.add(tilt);
      leaf.rotation.x = -Math.PI / 2;
      leaf.castShadow = true; group.add(holder);
    }
    boxes.push({ min: [x - 0.3, 0, z - 0.3], max: [x + 0.3, hgt, z + 0.3], mat: 'wood' });
  }
  function awning(x0, z0, x1, z1, y, color, k) {
    const m = addBox(x0, y, z0, x1, y + 0.08, z1, mat('awning', { args: [color, k], side: THREE.DoubleSide }), { solid: false });
    // poles
    const pm = mat('wood');
    for (const [px, pz] of [[x0 + 0.1, z0 + 0.1], [x1 - 0.1, z0 + 0.1], [x0 + 0.1, z1 - 0.1], [x1 - 0.1, z1 - 0.1]]) addBox(px - 0.06, 0, pz - 0.06, px + 0.06, y, pz + 0.06, pm, { solid: false });
    return m;
  }

  const SAND = mat('sand', { bumpScale: 1.5 });
  const SANDSTONE = mat('sandstone');
  const PLASTER = mat('plaster', { args: [[214, 196, 164], 'a'] });
  const PLASTER2 = mat('plaster', { args: [[200, 170, 140], 'b'] });
  const PLASTER3 = mat('plaster', { args: [[176, 190, 196], 'c'] });
  const CONCRETE = mat('concrete');
  const METAL = mat('metal', { metalness: 0.35, roughness: 0.55 });
  const ROOF = mat('roof');
  const TILES = mat('tiles', { bumpScale: 1 });
  const BRICK = mat('darkBrick');

  // ── Ground & perimeter ──
  addBox(-50, -1, -40, 50, 0, 40, SAND, { cast: false, surface: 'sand' });
  const PH = 7;
  wallX(-48, 48, -38, 0, PH, 1.2, SANDSTONE);
  wallX(-48, 48, 38, 0, PH, 1.2, SANDSTONE);
  wallZ(-38, 38, -48, 0, PH, 1.2, SANDSTONE);
  wallZ(-38, 38, 48, 0, PH, 1.2, SANDSTONE);
  // perimeter crenellations
  for (let x = -47; x < 48; x += 3) { addBox(x, PH, -38.6, x + 1.5, PH + 0.6, -37.4, SANDSTONE, { solid: false }); addBox(x, PH, 37.4, x + 1.5, PH + 0.6, 38.6, SANDSTONE, { solid: false }); }

  // ── North-west: the Palace (two stories, stairwell, roof) ──
  {
    const x0 = -30, x1 = -6, z0 = 12, z1 = 30, H1 = 3.6, H2 = 3.4, T = 0.6;
    slab(x0, z0, x1, z1, 0.06, 0.06, TILES);
    // ground floor walls
    wallX(x0, x1, z0, 0, H1, T, PLASTER, [door(-24), door(-12), win(-18, 1.1)]);
    wallX(x0, x1, z1, 0, H1, T, PLASTER, [win(-24, 1.1), win(-12, 1.1), door(-18)]);
    wallZ(z0, z1, x0, 0, H1, T, PLASTER, [door(21), win(16, 1.1)]);
    wallZ(z0, z1, x1, 0, H1, T, PLASTER, [door(18), win(25, 1.1)]);
    // interior divider with arch door
    wallZ(z0, z1, -18, 0, H1, 0.4, PLASTER2, [door(16, 2.2, 2.7), door(26, 2.2, 2.7)]);
    // second floor
    const hole = { x0: -29.4, x1: -26.4, z0: 13, z1: 20 };
    slab(x0, z0, x1, z1, H1 + 0.3, 0.3, CONCRETE, hole);
    stairs(-29.4, 13, 3, 7, H1 + 0.3, 'z', 1, CONCRETE);
    wallX(x0, x1, z0, H1 + 0.3, H2, T, PLASTER, [win(-24, H1 + 1.2, 1.6), win(-18, H1 + 1.2, 1.6), win(-12, H1 + 1.2, 1.6)]);
    wallX(x0, x1, z1, H1 + 0.3, H2, T, PLASTER, [win(-24, H1 + 1.2), win(-12, H1 + 1.2)]);
    wallZ(z0, z1, x0, H1 + 0.3, H2, T, PLASTER, [win(24, H1 + 1.2)]);
    wallZ(z0, z1, x1, H1 + 0.3, H2, T, PLASTER, [win(16, H1 + 1.2, 1.6), win(25, H1 + 1.2, 1.6), door(21, 1.6, 2.4, H1 + 0.3)]);
    // balcony on east side
    addBox(x1, H1, 18, x1 + 3, H1 + 0.3, 24, CONCRETE);
    addBox(x1 + 2.8, H1 + 0.3, 18, x1 + 3, H1 + 1.3, 24, SANDSTONE);
    addBox(x1, H1 + 0.3, 17.8, x1 + 3, H1 + 1.3, 18, SANDSTONE); addBox(x1, H1 + 0.3, 24, x1 + 3, H1 + 1.3, 24.2, SANDSTONE);
    // roof + parapet
    const RY = H1 + 0.3 + H2;
    slab(x0 - 0.4, z0 - 0.4, x1 + 0.4, z1 + 0.4, RY + 0.3, 0.3, CONCRETE);
    wallX(x0 - 0.4, x1 + 0.4, z0 - 0.2, RY + 0.3, 0.9, 0.4, SANDSTONE); wallX(x0 - 0.4, x1 + 0.4, z1 + 0.2, RY + 0.3, 0.9, 0.4, SANDSTONE);
    wallZ(z0 - 0.4, z1 + 0.4, x0 - 0.2, RY + 0.3, 0.9, 0.4, SANDSTONE); wallZ(z0 - 0.4, z1 + 0.4, x1 + 0.2, RY + 0.3, 0.9, 0.4, SANDSTONE);
    // dome
    const dome = new THREE.Mesh(new THREE.SphereGeometry(3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat('plaster', { args: [[90, 140, 150], 'd'] }));
    dome.position.set(-12, RY + 0.3, 21); dome.castShadow = true; group.add(dome);
    addBox(-15, RY + 0.3, 18, -9, RY + 0.6, 24, SANDSTONE, { solid: false });
    boxes.push({ min: [-14.2, RY + 0.3, 19.2], max: [-9.8, RY + 2.6, 22.8], mat: 'stone' });
    crate(-27, 27); crate(-25.6, 27.2); crate(-26.3, 27.1, 1.2, 1.3);
    crate(-9, 14); crate(-21, 25, 1.1, H1 + 0.3);
    for (const [x, z] of [[-29, 14], [-7, 29]]) barrel(x + 0.3, z);
  }

  // ── North-east: Warehouse (metal, big doors, catwalk) ──
  {
    const x0 = 8, x1 = 36, z0 = 12, z1 = 32, H = 7, T = 0.5;
    slab(x0, z0, x1, z1, 0.05, 0.05, CONCRETE);
    wallX(x0, x1, z0, 0, H, T, METAL, [door(16, 5, 4.6), door(30, 2, 2.6), win(23, 4.2, 4, 1)]);
    wallX(x0, x1, z1, 0, H, T, METAL, [door(22, 2, 2.6), win(13, 4.2, 3, 1), win(31, 4.2, 3, 1)]);
    wallZ(z0, z1, x0, 0, H, T, METAL, [door(22, 2.2, 2.7)]);
    wallZ(z0, z1, x1, 0, H, T, METAL, [win(18, 4.2, 3, 1), win(27, 4.2, 3, 1)]);
    // pitched roof (visual) + flat collision cap
    const roofG = new THREE.BufferGeometry();
    const rx0 = x0 - 0.5, rx1 = x1 + 0.5, rz0 = z0 - 0.5, rz1 = z1 + 0.5, ry = H, peak = H + 2.4, zm = (z0 + z1) / 2;
    const v = new Float32Array([rx0, ry, rz0, rx1, ry, rz0, rx1, peak, zm, rx0, ry, rz0, rx1, peak, zm, rx0, peak, zm, rx0, peak, zm, rx1, peak, zm, rx1, ry, rz1, rx0, peak, zm, rx1, ry, rz1, rx0, ry, rz1]);
    roofG.setAttribute('position', new THREE.BufferAttribute(v, 3));
    const uvs = new Float32Array([0, 0, 7, 0, 7, 3, 0, 0, 7, 3, 0, 3, 0, 3, 7, 3, 7, 0, 0, 3, 7, 0, 0, 0]);
    roofG.setAttribute('uv', new THREE.BufferAttribute(uvs, 2)); roofG.computeVertexNormals();
    const roof = new THREE.Mesh(roofG, mat('metal', { color: 0x8a8f96, metalness: 0.5, roughness: 0.5, side: THREE.DoubleSide }));
    roof.castShadow = true; roof.receiveShadow = true; group.add(roof);
    boxes.push({ min: [rx0, H, rz0], max: [rx1, H + 0.3, rz1], mat: 'metal' });
    // gable ends
    for (const gx of [rx0, rx1]) {
      const sh = new THREE.Shape(); sh.moveTo(rz0, 0); sh.lineTo(rz1, 0); sh.lineTo(zm, 2.4); sh.closePath();
      const gm = new THREE.Mesh(new THREE.ShapeGeometry(sh), mat('metal', { color: 0x9aa0a6, side: THREE.DoubleSide }));
      gm.rotation.y = -Math.PI / 2; gm.position.set(gx, H, 0); group.add(gm);
    }
    // catwalk + stairs
    addBox(x0 + 0.3, 3.4, z1 - 3, x1 - 0.3, 3.7, z1 - 0.3, METAL);
    addBox(x0 + 0.3, 3.7, z1 - 3.05, x1 - 3.4, 4.6, z1 - 2.95, METAL, { solid: true });
    stairs(x1 - 3.3, z1 - 10, 3, 7, 3.7, 'z', 1, METAL);
    // container stacks inside
    const cont = (x, z, w, d, h, col) => addBox(x, 0, z, x + w, h, z + d, mat('metal', { color: col, metalness: 0.3, roughness: 0.6 }));
    cont(12, 16, 6, 2.6, 2.6, 0x3b6e8f);
    addBox(12, 2.6, 16, 18, 5.2, 18.6, mat('metal', { color: 0x8f3b3b, metalness: 0.3, roughness: 0.6 }));
    cont(26, 20, 2.6, 6, 2.6, 0x6b7f3b);
    crate(21, 24); crate(22.4, 24); crate(21.7, 24, 1.3, 1.3); crate(30, 15); crate(31.4, 15.4, 1.1);
    barrel(10, 30); barrel(11, 30.3); barrel(33.5, 14);
  }

  // ── South-west: two houses + rooftops ──
  {
    // House 1 (one story, flat roof reachable from crates)
    const x0 = -40, x1 = -26, z0 = -30, z1 = -16, H = 3.8;
    slab(x0, z0, x1, z1, 0.06, 0.06, TILES);
    wallX(x0, x1, z0, 0, H, 0.6, PLASTER2, [win(-36, 1.2), win(-30, 1.2)]);
    wallX(x0, x1, z1, 0, H, 0.6, PLASTER2, [door(-36), win(-30, 1.2)]);
    wallZ(z0, z1, x0, 0, H, 0.6, PLASTER2, [win(-23, 1.2)]);
    wallZ(z0, z1, x1, 0, H, 0.6, PLASTER2, [door(-20), win(-26, 1.2)]);
    slab(x0 - 0.3, z0 - 0.3, x1 + 0.3, z1 + 0.3, H + 0.3, 0.3, CONCRETE);
    wallX(x0 - 0.3, x1 + 0.3, z0 - 0.15, H + 0.3, 0.8, 0.3, SANDSTONE); wallZ(z0 - 0.3, z1 + 0.3, x0 - 0.15, H + 0.3, 0.8, 0.3, SANDSTONE);
    crate(-24.8, -26); crate(-24.8, -24.6); crate(-24.8, -25.3, 1.3, 1.3); crate(-23.5, -25.3, 1.2); crate(-23.3, -27.2, 1.1);
    crate(-25.3, -25.3, 1.2, 2.6);
    // House 2 (brick, two stories, outdoor stairs)
    const bx0 = 14, bx1 = 30, bz0 = -32, bz1 = -18, BH = 3.6;
    slab(bx0, bz0, bx1, bz1, 0.06, 0.06, TILES);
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
    // outdoor stairs to 2nd floor door (landing at x≈27)
    stairs(31, -14, 2.2, 7, BH + 0.3, 'x', -1, SANDSTONE);
    addBox(24.0, BH, -17.7, 31, BH + 0.3, -14, SANDSTONE);
    addBox(30.8, BH + 0.3, -17.7, 31, BH + 1.2, -14, SANDSTONE);
  }

  // ── South-centre: courtyard with well, low walls ──
  {
    wallX(-12, -3, -12, 0, 1.6, 0.6, SANDSTONE); wallX(3, 12, -12, 0, 1.6, 0.6, SANDSTONE);
    wallX(-12, 12, -32, 0, 1.6, 0.6, SANDSTONE);
    wallZ(-32, -12, -12, 0, 1.6, 0.6, SANDSTONE, [door(-22, 2.5, 1.6)]); wallZ(-32, -12, 12, 0, 1.6, 0.6, SANDSTONE, [door(-22, 2.5, 1.6)]);
    // well
    const well = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.7, 1.1, 24, 1, true), SANDSTONE);
    well.position.set(0, 0.55, -22); well.castShadow = well.receiveShadow = true; group.add(well);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.16, 8, 28), SANDSTONE); rim.rotation.x = Math.PI / 2; rim.position.set(0, 1.1, -22); group.add(rim);
    const water = new THREE.Mesh(new THREE.CircleGeometry(1.5, 24), new THREE.MeshStandardMaterial({ color: 0x1d4e5a, roughness: 0.1, metalness: 0.3 }));
    water.rotation.x = -Math.PI / 2; water.position.set(0, 0.6, -22); group.add(water);
    boxes.push({ min: [-1.7, 0, -23.7], max: [1.7, 1.2, -20.3], mat: 'stone' });
    for (const px of [-1.5, 1.5]) addBox(px - 0.12, 1.1, -22.12, px + 0.12, 3.1, -21.88, mat('wood'), { solid: false });
    addBox(-1.7, 3, -22.15, 1.7, 3.2, -21.85, mat('wood'), { solid: false });
    sandbags(-8, -18, -5, -17); sandbags(5, -28, 8, -27); crate(-9, -29); crate(9, -15); crate(9, -16.4, 1.1);
  }

  // ── Market street (middle) ──
  {
    const stall = (x, z, col, k, rot) => {
      awning(x - 2, z - 1.6, x + 2, z + 1.6, 2.7, col, k);
      addBox(x - 1.8, 0, z - 0.5, x + 1.8, 1.0, z + 0.5, mat('wood'), { surface: 'wood' });
      // goods
      const colors = [0xd97706, 0x65a30d, 0xdc2626, 0xfacc15];
      for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshStandardMaterial({ color: colors[i % 4], roughness: 0.6 })); b.position.set(x - 1.4 + i * 0.7, 1.12, z); b.castShadow = true; group.add(b); }
    };
    stall(-32, 2, [190, 40, 40], 'r'); stall(-20, -4, [30, 90, 170], 'b'); stall(26, 3, [40, 140, 70], 'g'); stall(36, -4, [200, 130, 30], 'o');
    // arch gateway across the street
    addBox(-2.8, 0, -8, -1.2, 6, -6.4, SANDSTONE); addBox(1.2, 0, -8, 2.8, 6, -6.4, SANDSTONE);
    addBox(-2.8, 6, -8, 2.8, 7.2, -6.4, SANDSTONE);
    addBox(-2.8, 0, 6.4, -1.2, 6, 8, SANDSTONE); addBox(1.2, 0, 6.4, 2.8, 6, 8, SANDSTONE);
    addBox(-2.8, 6, 6.4, 2.8, 7.2, 8, SANDSTONE);
    addBox(-2.8, 6, -6.4, -1.2, 6.6, 6.4, SANDSTONE); addBox(1.2, 6, -6.4, 2.8, 6.6, 6.4, SANDSTONE);
    // cover in the middle
    crate(-6, 0); crate(-6, 1.3); crate(-6, 0.65, 1.3, 1.3);
    crate(7, -1); crate(8.4, -1.2, 1.2);
    sandbags(-14, 4, -11, 5); sandbags(12, -5, 15, -4); sandbags(-40, -6, -37, -5); sandbags(38, 6, 41, 7);
    barrel(-3.5, 3); barrel(4, -3.5); barrel(18, 8); barrel(-16, -8);
    crate(-42, 8); crate(-42, 9.3); crate(42, -9); crate(42, -10.3); crate(42, -9.65, 1.3, 1.3);
    // low walls near spawns
    wallZ(-4, 4, -36, 0, 1.4, 0.6, SANDSTONE); wallZ(-4, 4, 36, 0, 1.4, 0.6, SANDSTONE);
  }
  palm(-44, 34); palm(44, 34); palm(-44, -34); palm(44, -34); palm(-2, 34); palm(4, -34); palm(-14, -10); palm(16, 9);

  // ── Spawns (FFA) ──
  const spawns = [
    [-42, 0], [42, 0], [-40, 30], [40, -30], [-3, 30], [3, -36], [-22, -10], [22, 10],
    [0, -22], [-36, -22], [30, 36], [-18, 34], [44, 20], [-44, -14], [20, -12], [-10, 10],
  ].map(([x, z]) => new THREE.Vector3(x, 0.1, z));

  return { boxes, group, spawns, bounds: { minX: -47, maxX: 47, minZ: -37, maxZ: 37 } };
}

// ─── Geometry queries ───────────────────────────────────────────────────────
/** Ray vs AABB list. Returns { t, normal, box } of nearest hit within maxT, or null. */
export function rayBoxes(boxes, ox, oy, oz, dx, dy, dz, maxT) {
  let best = null, bt = maxT;
  const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
  for (const b of boxes) {
    let t1 = (b.min[0] - ox) * ix, t2 = (b.max[0] - ox) * ix;
    let tmin = Math.min(t1, t2), tmax = Math.max(t1, t2), axis = 0;
    t1 = (b.min[1] - oy) * iy; t2 = (b.max[1] - oy) * iy;
    let lo = Math.min(t1, t2), hi = Math.max(t1, t2);
    if (lo > tmin) { tmin = lo; axis = 1; }
    if (hi < tmax) tmax = hi;
    t1 = (b.min[2] - oz) * iz; t2 = (b.max[2] - oz) * iz;
    lo = Math.min(t1, t2); hi = Math.max(t1, t2);
    if (lo > tmin) { tmin = lo; axis = 2; }
    if (hi < tmax) tmax = hi;
    if (tmax < 0 || tmin > tmax || tmin > bt || tmin < 0) continue;
    bt = tmin;
    const n = [0, 0, 0]; n[axis] = -Math.sign([dx, dy, dz][axis]) || 1;
    best = { t: tmin, normal: n, box: b };
  }
  return best;
}

/** Build a ground-level navigation grid for bots. */
export function buildNav(boxes, bounds) {
  const step = 2, pts = [], idx = new Map();
  const blocked = (x, z) => boxes.some((b) => b.min[1] < 1.6 && b.max[1] > 0.35 && x > b.min[0] - 0.5 && x < b.max[0] + 0.5 && z > b.min[2] - 0.5 && z < b.max[2] + 0.5);
  for (let x = bounds.minX + 1; x <= bounds.maxX - 1; x += step) for (let z = bounds.minZ + 1; z <= bounds.maxZ - 1; z += step) {
    if (blocked(x, z)) continue;
    idx.set(x + ',' + z, pts.length); pts.push({ x, z, n: [] });
  }
  const low = boxes.filter((b) => b.max[1] > 0.4 && b.min[1] < 1.2);
  pts.forEach((p, i) => { p.i = i; });
  for (const p of pts) for (const [dx, dz] of [[step, 0], [0, step], [step, step], [step, -step]]) {
    const j = idx.get((p.x + dx) + ',' + (p.z + dz));
    if (j == null) continue;
    const q = pts[j];
    const len = Math.hypot(dx, dz);
    if (rayBoxes(low, p.x, 0.8, p.z, dx / len, 0.0001, dz / len, len)) continue;
    p.n.push(j); q.n.push(p.i);
  }
  return pts;
}
