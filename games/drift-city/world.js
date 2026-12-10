/* Drift City — the map. Everything is built procedurally from CC0 Poly Haven textures (see CREDITS.txt).
 *
 * Layout (metres, +x east, +z south):
 *   Downtown grid      |x|,|z| < 400   roads every 100 m, skyscrapers on 64 blocks
 *   Highway ring       square ring at ±700, 26 m wide, linked to downtown by 6 avenues
 *   North airfield     drift circuit: open track asphalt, cones and a stunt ramp
 *   South-east docks   container stacks and warehouses (tight alleys)
 *   East rally yard    gravel with dirt jumps
 *   West park          grass, trees and the big jump
 *   Mountains          outside the ring, the edge of the world
 */
import * as THREE from 'three';
import { mergeGeometries } from '../lib3d/jsm/utils/BufferGeometryUtils.js';

export const CITY = 400, BLOCK = 100, ROAD = 18, RING = 700, RING_W = 26, EDGE = 900;
const TEX = './tex/';

// ── ground height: flat inside the ring area, mountains outside, plus ramps ──
const ramps = [];   // { x, z, yaw, len, w, h }  wedge: rises along its forward axis
export function groundHeight(x, z) {
  const m = Math.max(Math.abs(x), Math.abs(z));
  let h = 0;
  if (m > RING + RING_W) {
    const t = Math.min(1, (m - RING - RING_W) / (EDGE - RING - RING_W));
    const n = Math.sin(x * 0.011) * Math.cos(z * 0.013) * 0.5 + Math.sin(x * 0.027 + z * 0.019) * 0.3 + 0.6;
    h = t * t * (90 + n * 70);
  }
  for (const r of ramps) {
    const dx = x - r.x, dz = z - r.z, c = Math.cos(r.yaw), s = Math.sin(r.yaw);
    const f = dx * s + dz * c, l = dx * c - dz * s;          // f along the ramp, l across
    if (Math.abs(l) < r.w / 2 && f > 0 && f < r.len) h = Math.max(h, (f / r.len) * r.h);
  }
  return h;
}

// ── collision boxes (2D, axis aligned) in a coarse grid ──
const CELL = 50;
const grid = new Map();
export const boxes = [];
function addBox(x0, z0, x1, z1, h, kind) {
  const b = { x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), h, kind };
  boxes.push(b);
  for (let gx = Math.floor(b.x0 / CELL); gx <= Math.floor(b.x1 / CELL); gx++)
    for (let gz = Math.floor(b.z0 / CELL); gz <= Math.floor(b.z1 / CELL); gz++) {
      const k = gx + ',' + gz; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b);
    }
  return b;
}
export function nearBoxes(x, z, out) {
  out.length = 0;
  const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const l = grid.get((gx + i) + ',' + (gz + j)); if (l) for (const b of l) if (!out.includes(b)) out.push(b);
  }
  return out;
}

// deterministic random so the city is the same for everyone (leaderboards, minimap, tokens)
let seed = 1337;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// ── materials ──
function pbr(loader, name, repeat, extra = {}) {
  const set = (t, srgb) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return new THREE.MeshStandardMaterial(Object.assign({
    map: set(loader.load(TEX + name + '_color.jpg'), true),
    normalMap: set(loader.load(TEX + name + '_normal.jpg')),
    roughnessMap: set(loader.load(TEX + name + '_rough.jpg')),
  }, extra));
}

/** Facade texture: an 8×8 window grid. Colour, roughness and night-glow maps drawn on canvases. */
function facade(style) {
  const N = 8, P = 64, S = N * P;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
  const col = mk(), rough = mk(), glow = mk();
  const g = col.getContext('2d'), r = rough.getContext('2d'), e = glow.getContext('2d');
  const frame = style.frame, glass = style.glass;
  g.fillStyle = frame; g.fillRect(0, 0, S, S);
  r.fillStyle = '#d8d8d8'; r.fillRect(0, 0, S, S);
  e.fillStyle = '#000'; e.fillRect(0, 0, S, S);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = i * P, y = j * P, m = style.margin;
    const gr = g.createLinearGradient(x, y, x, y + P);
    gr.addColorStop(0, glass[0]); gr.addColorStop(1, glass[1]);
    g.fillStyle = gr; g.fillRect(x + m, y + m * 0.8, P - m * 2, P - m * 1.6);
    if (style.mullion) { g.fillStyle = frame; g.fillRect(x + P / 2 - 1.5, y + m, 3, P - m * 2); }
    r.fillStyle = '#262626'; r.fillRect(x + m, y + m * 0.8, P - m * 2, P - m * 1.6);
    if (rnd() < style.lit) {
      const warm = rnd() < 0.75;
      e.fillStyle = warm ? `rgba(255,${190 + (rnd() * 40) | 0},${110 + (rnd() * 60) | 0},${0.55 + rnd() * 0.45})` : `rgba(170,210,255,${0.5 + rnd() * 0.4})`;
      e.fillRect(x + m + 2, y + m, P - m * 2 - 4, P - m * 1.8);
    }
  }
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return new THREE.MeshStandardMaterial({ map: tex(col, true), roughnessMap: tex(rough), emissiveMap: tex(glow, true), emissive: 0xffffff, emissiveIntensity: 0, metalness: style.metal, roughness: 1, envMapIntensity: 1.1 });
}
const FACADES = [
  { frame: '#c9c5bd', glass: ['#2b4258', '#121c27'], margin: 9, lit: 0.42, metal: 0.25, mullion: true },
  { frame: '#3d4047', glass: ['#5b7f99', '#1d2d3b'], margin: 5, lit: 0.36, metal: 0.55, mullion: false },
  { frame: '#a3714f', glass: ['#334047', '#141a1e'], margin: 12, lit: 0.5, metal: 0.1, mullion: true },
  { frame: '#e6e2da', glass: ['#7aa3b8', '#2c4656'], margin: 4, lit: 0.3, metal: 0.65, mullion: false },
];

/** Box geometry whose side UVs count windows (1 repeat = 8 windows of 4 m × 3.6 m). */
function towerGeo(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv, WIN = 4 * 8, FLR = 3.6 * 8;
  // faces: +x, -x, +y, -y, +z, -z (4 vertices each)
  const scale = [[d / WIN, h / FLR], [d / WIN, h / FLR], [w / 20, d / 20], [w / 20, d / 20], [w / WIN, h / FLR], [w / WIN, h / FLR]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, uv.getX(i) * scale[f][0], uv.getY(i) * scale[f][1]); }
  // split into walls (faces +x,-x,+z,-z) and roof (+y,-y) so each list merges into one mesh with one material
  const idx = Array.from(g.index.array);
  const walls = g.clone(); walls.setIndex(idx.slice(0, 12).concat(idx.slice(24, 36)));
  const roof = g.clone(); roof.setIndex(idx.slice(12, 24));
  return { walls, roof };
}

function planeXZ(w, d, repeatX, repeatZ) {
  const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * repeatX, uv.getY(i) * repeatZ);
  return g;
}

/** Build the whole world into `scene`. Returns handles the game needs (tokens, traps, night switch, minimap). */
export function buildWorld(scene, renderer, onProgress) {
  const mgr = new THREE.LoadingManager();
  if (onProgress) mgr.onProgress = (_u, a, b) => onProgress(a / b);
  const loader = new THREE.TextureLoader(mgr);
  const M = {
    road: pbr(loader, 'road', 1, { roughness: 1 }),
    track: pbr(loader, 'track', 1, { color: new THREE.Color(1.55, 1.5, 1.45) }),
    gravel: pbr(loader, 'gravel', 1),
    walk: pbr(loader, 'sidewalk', 1),
    wall: pbr(loader, 'wall', 1),
    grass: pbr(loader, 'grass', 1, { color: 0x8fb067 }),
    cliff: pbr(loader, 'cliff', 1, { color: 0x9c9a94 }),
    container: pbr(loader, 'container', 1, { metalness: 0.35 }),
    iron: pbr(loader, 'iron', 1, { metalness: 0.5 }),
  };
  // texture repeats are set per mesh via UV scale; base repeat 1 = one texture per UV unit
  const root = new THREE.Group(); scene.add(root);
  const add = (geo, mat, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.castShadow = shadow; root.add(m); return m; };

  // ── terrain (grass inside, rock on the mountains) ──
  {
    const N = 180, S = EDGE * 2 + 200;
    const g = new THREE.PlaneGeometry(S, S, N, N); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { p.setY(i, groundHeight(p.getX(i), p.getZ(i)) - 0.05); uv.setXY(i, uv.getX(i) * S / 14, uv.getY(i) * S / 14); }
    g.computeVertexNormals();
    const grass = add(g, M.grass, false); grass.castShadow = false;
    // cliff skin on the mountains, slightly above, faded in by height through vertex alpha
    const g2 = g.clone(); const p2 = g2.attributes.position, uv2 = g2.attributes.uv, cols = [];
    for (let i = 0; i < p2.count; i++) { const h = p2.getY(i) + 0.05; p2.setY(i, h + 0.08); uv2.setXY(i, uv2.getX(i) * 0.5, uv2.getY(i) * 0.5); const a = THREE.MathUtils.clamp((h - 8) / 30, 0, 1); cols.push(1, 1, 1, a); }
    g2.setAttribute('color', new THREE.Float32BufferAttribute(cols, 4));
    const cm = M.cliff.clone(); cm.vertexColors = true; cm.transparent = true; cm.depthWrite = false;
    const cl = add(g2, cm, false); cl.renderOrder = 1;
  }

  // ── downtown: asphalt base, raised sidewalk blocks, towers ──
  const roadRepeat = 8; // metres per asphalt texture
  add(planeXZ(CITY * 2 + ROAD, CITY * 2 + ROAD, (CITY * 2 + ROAD) / roadRepeat, (CITY * 2 + ROAD) / roadRepeat), M.road, false).position.y = 0.01;
  const walkGeos = [], towerGeos = [[], [], [], []], roofGeos = [], lineGeos = [], lampPos = [];
  const NEON = [0x22d3ee, 0xf472b6, 0xfbbf24, 0xa78bfa, 0x4ade80], neonGeos = NEON.map(() => []);
  const half = (BLOCK - ROAD) / 2;
  for (let bx = -CITY + BLOCK / 2; bx < CITY; bx += BLOCK) for (let bz = -CITY + BLOCK / 2; bz < CITY; bz += BLOCK) {
    const plaza = Math.abs(bx) < 60 && Math.abs(bz) < 60;   // central plaza: open, great for donuts
    const wg = new THREE.BoxGeometry(BLOCK - ROAD, 0.18, BLOCK - ROAD);
    const uv = wg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (BLOCK - ROAD) / 5, uv.getY(i) * (BLOCK - ROAD) / 5);
    wg.translate(bx, 0.09, bz); walkGeos.push(wg);
    addBox(bx - half, bz - half, bx + half, bz + half, 0.18, 'curb');
    if (plaza) continue;
    // 1 to 4 towers per block, taller toward the centre
    const centre = 1 - Math.min(1, Math.hypot(bx, bz) / 520);
    const split = rnd() < 0.55 ? 2 : 1;
    const cw = (BLOCK - ROAD - 8) / split;
    for (let i = 0; i < split; i++) for (let j = 0; j < split; j++) {
      const w = cw - 4 - rnd() * 6, d = cw - 4 - rnd() * 6;
      const h = 14 + rnd() * 30 + centre * centre * (90 + rnd() * 110);
      const x = bx - half + 4 + cw * (i + 0.5), z = bz - half + 4 + cw * (j + 0.5);
      const tg = towerGeo(w, h, d); tg.walls.translate(x, h / 2, z); tg.roof.translate(x, h / 2, z);
      if (rnd() < 0.45) {   // neon: a vertical strip on a corner + a crown ring
        const ci = (rnd() * NEON.length) | 0, cx = x + (rnd() < 0.5 ? -1 : 1) * (w / 2 + 0.05), cz = z + (rnd() < 0.5 ? -1 : 1) * (d / 2 + 0.05);
        const v = new THREE.BoxGeometry(0.35, h * 0.7, 0.35); v.translate(cx, h * 0.55, cz); neonGeos[ci].push(v);
        for (const [rw, rd] of [[w + 0.3, 0.3], [0.3, d + 0.3]]) for (const sgn of [-1, 1]) {
          const r = new THREE.BoxGeometry(rw, 0.45, rd); r.translate(x + (rd === 0.3 && rw !== 0.3 ? 0 : sgn * (w / 2 + 0.1)), h - 1.2, z + (rw !== 0.3 ? sgn * (d / 2 + 0.1) : 0)); neonGeos[ci].push(r);
        }
      }
      towerGeos[(rnd() * 4) | 0].push(tg.walls); roofGeos.push(tg.roof);
      addBox(x - w / 2, z - d / 2, x + w / 2, z + d / 2, h, 'building');
    }
    // street lamps on the block corners
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) lampPos.push([bx + sx * (half - 1.5), bz + sz * (half - 1.5)]);
  }
  add(mergeGeometries(walkGeos), M.walk);
  const facadeMats = FACADES.map(facade);
  const roofMat = M.wall;
  towerGeos.forEach((list, i) => { if (list.length) add(mergeGeometries(list), facadeMats[i]); });
  add(mergeGeometries(roofGeos), roofMat);
  const neonMats = NEON.map((c) => new THREE.MeshStandardMaterial({ color: 0x111111, emissive: c, emissiveIntensity: 0.35, roughness: 0.4 }));
  neonGeos.forEach((l, i) => { if (l.length) add(mergeGeometries(l), neonMats[i], false); });

  // lane markings: dashed white lane lines + double yellow centre lines on every downtown road
  const dash = new THREE.PlaneGeometry(0.22, 3); dash.rotateX(-Math.PI / 2);
  const yellow = new THREE.PlaneGeometry(0.16, BLOCK - ROAD); yellow.rotateX(-Math.PI / 2);
  const dashes = [], yellows = [];
  for (let r = -CITY; r <= CITY; r += BLOCK) {
    for (let t = -CITY + ROAD / 2; t < CITY; t += BLOCK) {
      for (const off of [-0.25, 0.25]) {
        let y = yellow.clone(); y.translate(r + off, 0.03, t + (BLOCK - ROAD) / 2); yellows.push(y);
        y = yellow.clone(); y.rotateY(Math.PI / 2); y.translate(t + (BLOCK - ROAD) / 2, 0.03, r + off); yellows.push(y);
      }
      for (let k = 2; k < BLOCK - ROAD - 2; k += 7) for (const lane of [-4.5, 4.5]) {
        let d = dash.clone(); d.translate(r + lane, 0.03, t + k + 1.5); dashes.push(d);
        d = dash.clone(); d.rotateY(Math.PI / 2); d.translate(t + k + 1.5, 0.03, r + lane); dashes.push(d);
      }
    }
  }
  const white = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 });
  const yel = new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 });
  add(mergeGeometries(dashes), white, false); add(mergeGeometries(yellows), yel, false);

  // ── avenues out to the ring + the ring itself ──
  const stripGeos = [], railGeos = [];
  const strip = (x0, z0, x1, z1) => { const w = x1 - x0, d = z1 - z0; const g = planeXZ(w, d, w / roadRepeat, d / roadRepeat); g.translate(x0 + w / 2, 0.015, z0 + d / 2); stripGeos.push(g); };
  for (const a of [-200, 0, 200]) {
    strip(a - ROAD / 2, CITY + ROAD / 2, a + ROAD / 2, RING); strip(a - ROAD / 2, -RING, a + ROAD / 2, -CITY - ROAD / 2);
    strip(CITY + ROAD / 2, a - ROAD / 2, RING, a + ROAD / 2); strip(-RING, a - ROAD / 2, -CITY - ROAD / 2, a + ROAD / 2);
  }
  const R0 = RING, R1 = RING + RING_W;
  strip(-R1, -R1, R1, -R0); strip(-R1, R0, R1, R1); strip(-R1, -R0, -R0, R0); strip(R0, -R0, R1, R0);
  add(mergeGeometries(stripGeos), M.road, false);
  // guard rails on the outside of the ring (the mountains start there)
  const rail = (x0, z0, x1, z1) => { const len = Math.hypot(x1 - x0, z1 - z0); const g = new THREE.BoxGeometry(len, 0.9, 0.35); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / 4, uv.getY(i)); g.rotateY(-Math.atan2(z1 - z0, x1 - x0)); g.translate((x0 + x1) / 2, 0.45, (z0 + z1) / 2); railGeos.push(g); addBox(Math.min(x0, x1) - 0.2, Math.min(z0, z1) - 0.2, Math.max(x0, x1) + 0.2, Math.max(z0, z1) + 0.2, 0.9, 'rail'); };
  rail(-R1, -R1, R1, -R1); rail(-R1, R1, R1, R1); rail(-R1, -R1, -R1, R1); rail(R1, -R1, R1, R1);
  add(mergeGeometries(railGeos), M.iron);

  // ── north airfield / drift circuit ──
  const AF = { x0: -640, z0: -660, x1: -40, z1: -440 };
  { const w = AF.x1 - AF.x0, d = AF.z1 - AF.z0; const g = planeXZ(w, d, w / 10, d / 10); g.translate(AF.x0 + w / 2, 0.02, AF.z0 + d / 2); add(g, M.track, false); }
  // cones in figure-eight gates
  const coneGeo = new THREE.ConeGeometry(0.35, 0.8, 10); coneGeo.translate(0, 0.4, 0);
  const cones = new THREE.InstancedMesh(coneGeo, new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.5 }), 120);
  const dm = new THREE.Matrix4(); let ci = 0;
  for (const [cx, cz] of [[-460, -550], [-220, -550]]) for (let a = 0; a < 48; a++) { const t = a / 48 * Math.PI * 2; dm.makeTranslation(cx + Math.cos(t) * 55, 0, cz + Math.sin(t) * 55); cones.setMatrixAt(ci++, dm); }
  cones.count = ci; cones.castShadow = true; root.add(cones);
  ramps.push({ x: -340, z: -470, yaw: Math.PI, len: 22, w: 9, h: 5 });

  // ── south-east docks: container alleys + warehouses ──
  const DK = { x0: 60, z0: 440, x1: 660, z1: 680 };
  { const w = DK.x1 - DK.x0, d = DK.z1 - DK.z0; const g = planeXZ(w, d, w / 5, d / 5); g.translate(DK.x0 + w / 2, 0.02, DK.z0 + d / 2); add(g, M.walk, false); }
  const contGeos = [[], [], [], []];
  for (let x = DK.x0 + 30; x < DK.x1 - 30; x += 28) for (let z = DK.z0 + 20; z < DK.z1 - 120; z += 16) {
    if (rnd() < 0.18) continue;
    const stack = 1 + ((rnd() * 3) | 0), cw = 12.2, ch = 2.6, cd = 2.45;
    for (let s = 0; s < stack; s++) {
      const g = new THREE.BoxGeometry(cw, ch, cd); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i));
      g.translate(x, ch / 2 + s * ch, z); contGeos[(rnd() * 4) | 0].push(g);
    }
    addBox(x - 6.1, z - 1.25, x + 6.1, z + 1.25, stack * 2.6, 'container');
  }
  const tints = [0xb8432f, 0x2f6fb8, 0x2f9a5a, 0xd09a2a];
  contGeos.forEach((l, i) => { if (l.length) { const m = M.container.clone(); m.color = new THREE.Color(tints[i]); add(mergeGeometries(l), m); } });
  for (const [wx, wz] of [[160, 640], [330, 640], [500, 640]]) {
    const g = new THREE.BoxGeometry(120, 18, 46); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 12, uv.getY(i) * 2);
    g.translate(wx, 9, wz); add(g, M.iron); addBox(wx - 60, wz - 23, wx + 60, wz + 23, 18, 'building');
  }

  // ── east rally yard: gravel + dirt jumps ──
  const RY = { x0: 440, z0: -420, x1: 680, z1: 380 };
  { const w = RY.x1 - RY.x0, d = RY.z1 - RY.z0; const g = planeXZ(w, d, w / 6, d / 6); g.translate(RY.x0 + w / 2, 0.025, RY.z0 + d / 2); add(g, M.gravel, false); }
  ramps.push({ x: 560, z: -250, yaw: 0, len: 18, w: 10, h: 3.5 }, { x: 560, z: 0, yaw: 0, len: 18, w: 10, h: 4 }, { x: 560, z: 250, yaw: Math.PI, len: 18, w: 10, h: 4.5 });

  // ── west park: the big jump over the lake road ──
  ramps.push({ x: -560, z: 120, yaw: Math.PI, len: 34, w: 12, h: 9 });

  // ramp meshes (wedges) from the ramp list
  const rampGeos = [];
  for (const r of ramps) {
    const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(r.len, 0); shape.lineTo(r.len, r.h); shape.lineTo(0, 0);
    const g = new THREE.ExtrudeGeometry(shape, { depth: r.w, bevelEnabled: false });
    g.translate(0, 0, -r.w / 2); g.rotateY(-Math.PI / 2);   // local x (length) -> +z
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 6, uv.getY(i) / 6);
    g.rotateY(r.yaw); g.translate(r.x, 0, r.z); rampGeos.push(g);
  }
  add(mergeGeometries(rampGeos.map((g) => g.index ? g.toNonIndexed() : g)), M.wall);

  // ── trees: instanced, in the park, around the ring and on the hills ──
  const trunk = new THREE.CylinderGeometry(0.25, 0.4, 4, 6); trunk.translate(0, 2, 0);
  const crown = new THREE.IcosahedronGeometry(2.6, 1); crown.translate(0, 5.6, 0);
  const crown2 = new THREE.IcosahedronGeometry(1.9, 1); crown2.translate(0.9, 7.2, 0.4);
  const leaves = mergeGeometries([crown, crown2]);
  const TN = 700, trunks = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 0.9 }), TN);
  const crowns = new THREE.InstancedMesh(leaves, new THREE.MeshStandardMaterial({ color: 0x3f6b2a, roughness: 0.85, flatShading: true }), TN);
  let tn = 0; const q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3(), cc = new THREE.Color();
  const free = (x, z) => {
    const m = Math.max(Math.abs(x), Math.abs(z));
    if (m < CITY + 20) return false;                                    // downtown
    if (m > RING - 14 && m < RING + RING_W + 6) return false;           // ring road
    for (const a of [-200, 0, 200]) if (Math.abs(x - a) < 16 || Math.abs(z - a) < 16) return false; // avenues
    const inR = (r) => x > r.x0 - 8 && x < r.x1 + 8 && z > r.z0 - 8 && z < r.z1 + 8;
    if (inR(AF) || inR(DK) || inR(RY)) return false;
    return m < EDGE - 20;
  };
  while (tn < TN) {
    const x = (rnd() * 2 - 1) * (EDGE - 30), z = (rnd() * 2 - 1) * (EDGE - 30);
    if (!free(x, z)) continue;
    const s = 0.8 + rnd() * 0.7, y = groundHeight(x, z);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28); sc.set(s, s, s); pos.set(x, y, z);
    dm.compose(pos, q, sc); trunks.setMatrixAt(tn, dm); crowns.setMatrixAt(tn, dm);
    crowns.setColorAt(tn, cc.setHSL(0.24 + rnd() * 0.08, 0.45, 0.22 + rnd() * 0.12));
    if (Math.max(Math.abs(x), Math.abs(z)) < RING) addBox(x - 0.5, z - 0.5, x + 0.5, z + 0.5, 6, 'tree');
    tn++;
  }
  trunks.castShadow = crowns.castShadow = true; root.add(trunks, crowns);

  // ── street lamps (glow at night) ──
  const pole = new THREE.CylinderGeometry(0.12, 0.16, 8, 6); pole.translate(0, 4, 0);
  const head = new THREE.BoxGeometry(1.6, 0.25, 0.5); head.translate(0.7, 8, 0);
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.6, metalness: 0.6 });
  const glowMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffc27a, emissiveIntensity: 0 });
  const poles = new THREE.InstancedMesh(pole, lampMat, lampPos.length), heads = new THREE.InstancedMesh(head, glowMat, lampPos.length);
  lampPos.forEach(([x, z], i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-x, -z) + Math.PI / 2); dm.compose(pos.set(x, 0.18, z), q, sc.set(1, 1, 1)); poles.setMatrixAt(i, dm); heads.setMatrixAt(i, dm); });
  poles.castShadow = true; root.add(poles, heads);

  // ── collectible tokens (glowing rings) ──
  const tokens = [];
  const tokenGeo = new THREE.TorusGeometry(1.4, 0.28, 10, 28);
  const tokenMat = new THREE.MeshStandardMaterial({ color: 0x5eead4, emissive: 0x2dd4bf, emissiveIntensity: 2.2, metalness: 0.3, roughness: 0.3 });
  const tokenSpots = [];
  for (let i = 0; i < 9; i++) tokenSpots.push([-CITY + BLOCK * (1 + (i % 8)), -CITY + BLOCK * (1 + ((i * 3) % 8))]); // downtown intersections
  tokenSpots.push([0, 0], [-340, -500], [-460, -550], [-220, -605], [300, 560], [450, 520], [210, 470], [560, -250], [560, 15], [560, 265], [-560, 150], [-600, -60], [-520, 300],
    [0, -RING - 13], [RING + 13, 0], [0, RING + 13], [-RING - 13, 0], [RING + 13, RING + 13], [-RING - 13, -RING - 13], [-200, 560], [200, -560], [-560, 200], [560, -560]);
  for (const [x, z] of tokenSpots) {
    const m = new THREE.Mesh(tokenGeo, tokenMat); const y = groundHeight(x, z) + 2.4;
    m.position.set(x, y + (ramps.some((r) => Math.hypot(r.x - x, r.z - z) < 40) ? 6 : 0), z);
    root.add(m); tokens.push({ mesh: m, x, z, y: m.position.y, got: false });
  }

  // ── speed traps (on the ring and the avenues) ──
  const traps = [[0, -RING - 13, 'North straight'], [RING + 13, 300, 'East straight'], [-300, RING + 13, 'South straight'], [-RING - 13, -300, 'West straight'], [0, 560, 'South avenue'], [560, 0, 'East avenue']]
    .map(([x, z, name]) => ({ x, z, name, cool: 0 }));
  const trapMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xff2d55, emissiveIntensity: 1.6 });
  for (const t of traps) { const g = new THREE.Mesh(new THREE.BoxGeometry(0.6, 6, 0.6), trapMat); g.position.set(t.x + 14, 3, t.z + 14); root.add(g); }

  // ── crosswalks + traffic lights at every downtown intersection ──
  const zebra = [], tlPos = [];
  for (let ix = -CITY + BLOCK; ix < CITY; ix += BLOCK) for (let iz = -CITY + BLOCK; iz < CITY; iz += BLOCK) {
    for (const [ox, oz, rot] of [[0, -ROAD / 2 - 2, 0], [0, ROAD / 2 + 2, 0], [-ROAD / 2 - 2, 0, 1], [ROAD / 2 + 2, 0, 1]]) {
      for (let k = -7; k <= 7; k += 1.6) {
        const g = new THREE.PlaneGeometry(rot ? 3 : 0.7, rot ? 0.7 : 3); g.rotateX(-Math.PI / 2);
        g.translate(ix + ox + (rot ? 0 : k), 0.035, iz + oz + (rot ? k : 0)); zebra.push(g);
      }
    }
    tlPos.push([ix - ROAD / 2 - 1.2, iz - ROAD / 2 - 1.2, 0], [ix + ROAD / 2 + 1.2, iz + ROAD / 2 + 1.2, 1]);
  }
  add(mergeGeometries(zebra), white, false);
  const tlPole = new THREE.CylinderGeometry(0.1, 0.12, 5.5, 6); tlPole.translate(0, 2.75, 0);
  const tlBox = new THREE.BoxGeometry(0.45, 1.3, 0.45); tlBox.translate(0, 5.2, 0);
  const tlPoles = new THREE.InstancedMesh(mergeGeometries([tlPole, tlBox]), lampMat, tlPos.length);
  const bulb = new THREE.SphereGeometry(0.17, 8, 6);
  const tlRed = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2a2a, emissiveIntensity: 2.5 });
  const tlGreen = new THREE.MeshStandardMaterial({ color: 0x002200, emissive: 0x2aff6a, emissiveIntensity: 2.5 });
  const bulbsA = new THREE.InstancedMesh(bulb, tlRed, tlPos.length), bulbsB = new THREE.InstancedMesh(bulb, tlGreen, tlPos.length);
  tlPos.forEach(([x, z, axis], i) => {
    dm.makeTranslation(x, 0, z); tlPoles.setMatrixAt(i, dm);
    dm.makeTranslation(x + 0.24, axis ? 5.6 : 4.8, z); bulbsA.setMatrixAt(i, dm);   // red on top / green below swap by axis
    dm.makeTranslation(x + 0.24, axis ? 4.8 : 5.6, z); bulbsB.setMatrixAt(i, dm);
  });
  tlPoles.castShadow = true; root.add(tlPoles, bulbsA, bulbsB);
  function tick(t) { const phase = Math.floor(t / 9) % 2; bulbsA.material = phase ? tlGreen : tlRed; bulbsB.material = phase ? tlRed : tlGreen; }

  // ── billboards: our own games, glowing at night ──
  const ads = ['neon-serpent', 'nikolympia-strike', 'void-survivors', 'stack-storm', 'astro-rampage', 'pulse-runner', 'last-bastion', 'crypt-delver', 'fusion-2048', 'shatter-break', 'up-or-lose', 'survival-danmaku'];
  const boardMats = [];
  const boardSpots = [[0, -RING + 18, 0], [RING - 18, 0, 1], [0, RING - 18, 0], [-RING + 18, 0, 1], [-300, -RING + 18, 0], [300, RING - 18, 0], [RING - 18, -300, 1], [-RING + 18, 300, 1],
    [200, -560, 1], [-200, 560, 1], [560, 200, 0], [-560, -200, 0]];
  const postGeo = new THREE.BoxGeometry(0.6, 12, 0.6); postGeo.translate(0, 6, 0);
  boardSpots.forEach(([x, z, rot], i) => {
    const tex = loader.load('/covers/' + ads[i % ads.length] + '.jpg'); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.5 });
    boardMats.push(mat);
    const board = new THREE.Mesh(new THREE.BoxGeometry(16, 9, 0.4), [lampMat, lampMat, lampMat, lampMat, mat, mat]);
    board.position.set(x, 15, z); board.rotation.y = rot ? Math.PI / 2 : 0; board.castShadow = true;
    const post = new THREE.Mesh(postGeo, lampMat); post.position.set(x, 0, z); post.castShadow = true;
    root.add(board, post); addBox(x - 0.6, z - 0.6, x + 0.6, z + 0.6, 12, 'post');
  });

  // ── night switch ──
  const starGeo = new THREE.BufferGeometry(), sp = [];
  for (let i = 0; i < 1600; i++) { const t = rnd() * Math.PI * 2, u = rnd() * 0.9 + 0.08; const r = 1900; sp.push(Math.cos(t) * Math.sqrt(1 - u * u) * r, u * r, Math.sin(t) * Math.sqrt(1 - u * u) * r); }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 }));
  stars.visible = false; stars.frustumCulled = false; scene.add(stars);
  function setNight(on) {
    stars.visible = on;
    for (const m of boardMats) m.emissiveIntensity = on ? 0.9 : 0.15;
    for (const m of neonMats) m.emissiveIntensity = on ? 3.2 : 0.35;
    M.road.roughness = on ? 0.72 : 1; M.road.envMapIntensity = on ? 0.35 : 1;   // a damp sheen at night without washing the street out
    M.walk.envMapIntensity = on ? 0.4 : 1;
    for (const m of facadeMats) m.emissiveIntensity = on ? 1.35 : 0;
    glowMat.emissiveIntensity = on ? 1.4 : 0;
    white.emissive = new THREE.Color(on ? 0x161616 : 0);
  }

  // ── minimap (drawn once) ──
  function drawMinimap(size) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d'), s = size / (EDGE * 2), P = (v) => (v + EDGE) * s;
    g.fillStyle = 'rgba(20,32,22,0.92)'; g.fillRect(0, 0, size, size);
    g.fillStyle = 'rgba(60,64,70,1)';
    g.fillRect(P(-CITY - ROAD / 2), P(-CITY - ROAD / 2), (CITY * 2 + ROAD) * s, (CITY * 2 + ROAD) * s);
    g.fillStyle = 'rgba(30,36,44,1)';
    for (let bx = -CITY + BLOCK / 2; bx < CITY; bx += BLOCK) for (let bz = -CITY + BLOCK / 2; bz < CITY; bz += BLOCK) g.fillRect(P(bx - half), P(bz - half), (half * 2) * s, (half * 2) * s);
    g.fillStyle = 'rgba(70,74,80,1)';
    for (const a of [-200, 0, 200]) { g.fillRect(P(a - ROAD / 2), P(-RING), ROAD * s, (RING * 2) * s); g.fillRect(P(-RING), P(a - ROAD / 2), (RING * 2) * s, ROAD * s); }
    g.strokeStyle = 'rgba(80,86,92,1)'; g.lineWidth = RING_W * s; g.strokeRect(P(-RING - RING_W / 2), P(-RING - RING_W / 2), (RING * 2 + RING_W) * s, (RING * 2 + RING_W) * s);
    const zone = (r, col) => { g.fillStyle = col; g.fillRect(P(r.x0), P(r.z0), (r.x1 - r.x0) * s, (r.z1 - r.z0) * s); };
    zone(AF, 'rgba(90,90,96,1)'); zone(DK, 'rgba(110,100,90,1)'); zone(RY, 'rgba(120,100,70,1)');
    return c;
  }

  // nothing in the world moves: compute matrices once instead of every frame (smoother on every device)
  root.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false; });
  for (const t of tokens) t.mesh.matrixAutoUpdate = true;
  return { root, materials: M, tokens, traps, setNight, drawMinimap, zones: { AF, DK, RY }, stars, tick };
}

export function zoneName(x, z) {
  const m = Math.max(Math.abs(x), Math.abs(z));
  if (m < CITY + 10) return 'Downtown';
  if (m > RING - 4 && m < RING + RING_W + 4) return 'Highway Ring';
  if (x < -40 && z < -430) return 'Airfield Circuit';
  if (x > 50 && z > 430) return 'The Docks';
  if (x > 430 && z > -430 && z < 390) return 'Rally Yard';
  if (x < -430) return 'West Park';
  if (m > RING) return 'Mountains';
  return 'Outskirts';
}
