/**
 * NK3D — shared real-time 3D layer for the Nikolympia arcade games.
 *
 * The games keep their tested 2D logic (logical pixel coordinates on a W×H board).
 * NK3D draws that board as a lit 3D scene: photoreal PBR textures (Poly Haven / three.js, CC0),
 * HDR sky lighting, real glTF models (Khronos samples, three.js examples, Kenney — CC0/CC-BY),
 * soft shadows, 3D particles and optional bloom. Logical (x, y) maps to world (x/U, h, y/U).
 *
 *   const V = await NK3D.setup(A, { hdr: 'venice_sunset', unit: 25, camera: { tilt: 30 } });
 *   V.toWorld(x, y, h)   V.mat('concrete', { size: 4 })   V.model('avocado')   V.render(dt)
 */
import * as THREE from 'three';
import { GLTFLoader } from './lib3d/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from './lib3d/jsm/loaders/RGBELoader.js';
import * as SkeletonUtils from './lib3d/jsm/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from './lib3d/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from './lib3d/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from './lib3d/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './lib3d/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './lib3d/jsm/postprocessing/OutputPass.js';

const BASE = new URL('.', import.meta.url).href;          // …/games/
const AS = BASE + 'assets3d/';
const ST = BASE + 'strike/assets/tex/';

// key → { color, normal?, rough?, bump?, size (metres per repeat) }
const PBR = {};
const strike = { sand: 'coast_sand_01', sandstone: 'sandstone_blocks_08', plaster: 'painted_plaster_wall', plaster2: 'beige_wall_001', concrete: 'concrete_floor',
  blockwall: 'concrete_block_wall', planks: 'brown_planks_05', corrugated: 'corrugated_iron_02', rust: 'rusty_metal_02', roof: 'clay_roof_tiles', snow: 'snow_02',
  cobble: 'cobblestone_01', asphalt: 'asphalt_02', brick: 'brick_wall_001', bluemetal: 'blue_metal_plate', greenrust: 'green_metal_rust' };
for (const [k, f] of Object.entries(strike)) PBR[k] = { color: ST + f + '_color.jpg', normal: ST + f + '_normal.jpg', rough: ST + f + '_rough.jpg', size: 3 };
Object.assign(PBR, {
  parquet: { color: AS + 'tex/wood_floor_color.jpg', bump: AS + 'tex/wood_floor_bump.jpg', rough: AS + 'tex/wood_floor_rough.jpg', size: 2 },
  redbrick: { color: AS + 'tex/redbrick_color.jpg', bump: AS + 'tex/redbrick_bump.jpg', rough: AS + 'tex/redbrick_rough.jpg', size: 2 },
  grass: { color: AS + 'tex/grass_color.jpg', size: 6 },
  lava: { color: AS + 'tex/lava_color.jpg', size: 3 },
  carbon: { color: AS + 'tex/carbon_color.jpg', normal: AS + 'tex/carbon_normal.jpg', size: 0.6 },
  earth: { color: AS + 'tex/earth_color.jpg', normal: AS + 'tex/earth_normal.jpg', size: 1 },
  moon: { color: AS + 'tex/moon_color.jpg', size: 1 },
  waternormal: { normal: AS + 'tex/water_normal.jpg', size: 4 },
});
const MODELS = {
  soldier: AS + 'models/soldier.glb',
  xbot: AS + 'models/xbot.glb', robot: AS + 'models/robot.glb', horse: AS + 'models/horse.glb', fox: AS + 'models/fox.glb',
  parrot: AS + 'models/parrot.glb',
  avocado: AS + 'models/avocado.glb', lantern: AS + 'models/lantern.glb', skull: AS + 'models/skull.glb', coals: AS + 'models/potofcoals.glb',
  bottle: AS + 'models/waterbottle.glb',
  coin: AS + 'models/k_coin.glb', drone: AS + 'models/k_enemy-flying.glb', flag: AS + 'models/k_flag.glb',
};
// Models whose 'forward' is not +Z (so every game can assume +Z = facing direction)
const MODEL_YAW = { soldier: Math.PI };
export const HDRS = ['venice_sunset', 'quarry_01', 'blouberg_sunrise_2', 'moonless_golf', 'forest_slope', 'dikhololo_night', 'kiara_1_dawn',
  'studio_small_03', 'empty_warehouse_01', 'potsdamer_platz', 'st_fagans_interior'];

const texCache = new Map();
const gltfCache = new Map();
let maxAniso = 4;

function quality() {
  try { const q = localStorage.getItem('nk3d_quality'); if (q) return q; } catch (_) {}
  const mobile = matchMedia('(pointer:coarse)').matches && !matchMedia('(pointer:fine)').matches;
  return mobile ? 'medium' : 'high';
}

/** Create the 3D view for an NKArcade game. Resolves once textures/models/sky are loaded. */
export async function setup(A, o = {}) {
  const Q = quality();
  const stage = A.stage;
  const gl = document.createElement('canvas');
  gl.id = 'nk-gl';
  stage.insertBefore(gl, A.canvas);
  const renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: Q !== 'low', powerPreference: 'high-performance', alpha: !!o.alpha });
  if (o.alpha) renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = o.exposure || 1;
  renderer.shadowMap.enabled = o.shadows !== false && Q !== 'low';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  let pr = Math.min(window.devicePixelRatio || 1, Q === 'high' ? 1.75 : Q === 'medium' ? 1.25 : 1);
  renderer.setPixelRatio(pr);

  const U = o.unit || 32;                                   // logical px per world unit (metre)
  const BW = A.W / U, BH = A.H / U;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera((o.camera && o.camera.fov) || 40, 1, 0.1, 2000);
  const cam = Object.assign({ tilt: 30, margin: 1.06, yaw: 0, lift: 0 }, o.camera || {});

  // ── loading pill ──
  const pill = document.createElement('div');
  pill.className = 'nk-load3d';
  pill.innerHTML = '<span>Loading 3D</span><i><b></b></i>';
  stage.appendChild(pill);
  const mgr = new THREE.LoadingManager();
  const report = (k) => { pill.querySelector('b').style.width = Math.round(k * 100) + '%'; if (A.load3dProgress) A.load3dProgress(Math.min(0.99, k)); };
  mgr.onProgress = (_u, done, total) => { pill.querySelector('b').style.width = Math.round(done / total * 100) + '%'; };

  const V = {
    THREE, A, scene, camera, renderer, U, BW, BH, quality: Q, SkeletonUtils, RoundedBoxGeometry,
    frame: { x: A.W / 2, y: A.H / 2, w: A.W, h: A.H },        // logical rect the camera keeps in view
    mixers: new Set(), clock: 0, ready: false,
  };

  // ── world mapping ──
  // default: board on the ground plane. Games with an upright board pass o.mapXY / o.unmapXY.
  V.toWorld = o.mapXY ? (x, y, h = 0, out) => o.mapXY(x, y, h, out || new THREE.Vector3()) : (x, y, h = 0, out) => (out || new THREE.Vector3()).set(x / U - BW / 2, h, y / U - BH / 2);
  V.fromWorld = o.unmapXY || ((v) => ({ x: (v.x + BW / 2) * U, y: (v.z + BH / 2) * U }));
  V.len = (px) => px / U;

  // ── lights ──
  const hemi = new THREE.HemisphereLight(o.hemiSky || 0xffffff, o.hemiGround || 0x445566, o.hemi != null ? o.hemi : 0.35);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(o.sunColor || 0xffffff, o.sun != null ? o.sun : 2.2);
  const sd = new THREE.Vector3(...(o.sunDir || [-0.5, 1, 0.35])).normalize();
  sun.castShadow = renderer.shadowMap.enabled && o.sun !== 0;
  if (o.sun === 0) sun.visible = false;
  const sm = Q === 'high' ? 2048 : 1024;
  sun.shadow.mapSize.set(sm, sm);
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  V.sun = sun; V.hemi = hemi;
  function fitShadow() {
    const r = Math.max(V.frame.w, V.frame.h) / U * 0.62 + 2;
    const c = V.toWorld(V.frame.x, V.frame.y);
    sun.target.position.copy(c);
    sun.position.copy(c).addScaledVector(sd, r * 3);
    const S = sun.shadow.camera;
    S.left = -r; S.right = r; S.top = r; S.bottom = -r; S.near = 0.5; S.far = r * 7;
    S.updateProjectionMatrix();
  }

  // ── textures ──
  const texLoader = new THREE.TextureLoader(mgr);
  function loadTex(url, srgb) {
    const k = url + (srgb ? '|s' : '');
    if (texCache.has(k)) return texCache.get(k);
    const t = texLoader.load(url, () => { for (const c of t.userData.clones) c.needsUpdate = true; t.userData.clones.length = 0; });
    t.userData.clones = [];
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(k, t);
    return t;
  }
  V.texture = (url, srgb = true) => loadTex(url.startsWith('http') || url.startsWith('/') || url.startsWith('.') ? url : AS + url, srgb);
  /** PBR material from the library. opt.size = metres per repeat, or opt.repeat = [x, y]. */
  V.mat = function (key, opt = {}) {
    const d = PBR[key];
    if (!d) throw new Error('NK3D: no texture ' + key);
    const mk = (url, srgb) => {
      const base = loadTex(url, srgb);
      if (base.image) return base.clone();
      // not loaded yet: clone without flagging an upload, then flag it when the image arrives
      const c = new THREE.Texture(); c.source = base.source; c.wrapS = c.wrapT = THREE.RepeatWrapping; c.anisotropy = maxAniso; c.colorSpace = base.colorSpace;
      base.userData.clones.push(c); return c;
    };
    const m = new THREE.MeshStandardMaterial({ color: opt.color != null ? opt.color : 0xffffff, roughness: opt.roughness != null ? opt.roughness : 1, metalness: opt.metalness || 0, envMapIntensity: opt.env != null ? opt.env : 1 });
    if (d.color) m.map = mk(d.color, true);
    if (d.normal && Q !== 'low') { m.normalMap = mk(d.normal, false); m.normalScale = new THREE.Vector2(opt.normal || 1, opt.normal || 1); }
    if (d.bump && Q !== 'low') { m.bumpMap = mk(d.bump, false); m.bumpScale = opt.bump || 0.02; }
    if (d.rough) m.roughnessMap = mk(d.rough, false);
    if (opt.emissive) { m.emissive = new THREE.Color(opt.emissive); m.emissiveIntensity = opt.emissiveIntensity || 1; if (opt.emissiveMap) m.emissiveMap = m.map; }
    const rep = opt.repeat || [1 / (opt.size || d.size), 1 / (opt.size || d.size)];
    for (const t of [m.map, m.normalMap, m.bumpMap, m.roughnessMap]) if (t) t.repeat.set(rep[0], rep[1]);
    if (opt.transparent) { m.transparent = true; m.opacity = opt.opacity != null ? opt.opacity : 1; }
    return m;
  };
  /** Make a material use world-space UVs (top faces: x/z, side faces: x/y) so instanced/stretched boxes tile correctly.
   *  u.offset (THREE.Vector2) shifts the pattern, e.g. for a scrolling track. */
  V.worldUV = function (m, size = 3) {
    const u = { offset: { value: new THREE.Vector2() }, wscale: { value: 1 / size } };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = 'uniform vec2 offset; uniform float wscale;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
        vec4 wpW = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          wpW = instanceMatrix * wpW;
        #endif
        wpW = modelMatrix * wpW;
        vec3 wnW = normalize(mat3(modelMatrix) * normal);
        vec2 wuv = abs(wnW.y) > 0.5 ? wpW.xz : (abs(wnW.x) > 0.5 ? wpW.zy : wpW.xy);
        wuv = (wuv + offset) * wscale;
        #ifdef USE_MAP
          vMapUv = wuv;
        #endif
        #ifdef USE_NORMALMAP
          vNormalMapUv = wuv;
        #endif
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv = wuv;
        #endif
        #ifdef USE_BUMPMAP
          vBumpMapUv = wuv;
        #endif`);
    };
    m.customProgramCacheKey = () => 'worlduv';
    m.userData.wuv = u;
    return u;
  };
  /** Set texture repeat so a mesh of (w × h) metres shows the material at its natural scale. */
  V.fitRepeat = function (m, w, h, size) {
    const s = size || 3;
    for (const t of [m.map, m.normalMap, m.bumpMap, m.roughnessMap]) if (t) t.repeat.set(w / s, h / s);
    return m;
  };

  // ── models ──
  const gltfLoader = new GLTFLoader(mgr);
  function loadModel(name) {
    const url = MODELS[name] || name;
    if (gltfCache.has(url)) return gltfCache.get(url);
    const p = new Promise((res, rej) => gltfLoader.load(url, res, undefined, rej));
    gltfCache.set(url, p);
    return p;
  }
  const loaded = {};
  /** Returns a fresh copy of a preloaded model: { root, clips, mixer?, play(name) }. opt.size = target max dimension (m). */
  V.model = function (name, opt = {}) {
    const g = loaded[name];
    if (!g) throw new Error('NK3D: model not loaded ' + name);
    const skinned = !!g.__skinned;
    const root = skinned ? SkeletonUtils.clone(g.scene) : g.scene.clone(true);
    root.traverse((c) => { if (c.isMesh) { c.castShadow = opt.shadow !== false; c.receiveShadow = !!opt.receive; if (opt.cloneMat) c.material = c.material.clone(); } });
    const wrap = new THREE.Group();
    wrap.add(root);
    if (opt.size || opt.height) {
      // measure the source once (precise, in world space) and cache it on the glTF
      if (!g.__box) { g.scene.updateMatrixWorld(true); g.__box = new THREE.Box3().setFromObject(g.scene, true); }
      const sz = g.__box.getSize(new THREE.Vector3()), c = g.__box.getCenter(new THREE.Vector3());
      const s = opt.height ? opt.height / sz.y : opt.size / Math.max(sz.x, sz.y, sz.z);
      root.scale.multiplyScalar(s);
      root.position.set(-c.x * s, -(opt.center ? c.y : g.__box.min.y) * s, -c.z * s);
    }
    if (MODEL_YAW[name]) { root.rotation.y += MODEL_YAW[name]; root.position.x *= -1; root.position.z *= -1; }
    const out = { root: wrap, model: root, clips: g.animations || [], mixer: null, actions: {}, current: null };
    if (out.clips.length) {
      out.mixer = new THREE.AnimationMixer(root);
      for (const c of out.clips) out.actions[c.name] = out.mixer.clipAction(c);
      V.mixers.add(out.mixer);
      out.play = (nm, fade = 0.2, once = false) => {
        const a = out.actions[nm] || Object.values(out.actions).find((x) => x.getClip().name.toLowerCase().includes(String(nm).toLowerCase()));
        if (!a || out.current === a) return a;
        a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once; a.enabled = true; a.setEffectiveWeight(1);
        if (out.current) a.crossFadeFrom(out.current, fade, false);
        a.play(); out.current = a;
        return a;
      };
      out.dispose = () => V.mixers.delete(out.mixer);
    } else { out.play = () => null; out.dispose = () => {}; }
    return out;
  };

  // ── sky / environment ──
  const pmrem = new THREE.PMREMGenerator(renderer);
  async function loadSky() {
    if (o.space) {
      const cube = new THREE.CubeTextureLoader(mgr).setPath(AS + 'sky/').load(['milky_px.jpg', 'milky_nx.jpg', 'milky_py.jpg', 'milky_ny.jpg', 'milky_pz.jpg', 'milky_nz.jpg']);
      cube.colorSpace = THREE.SRGBColorSpace;
      scene.background = cube;
      scene.backgroundIntensity = o.bgIntensity || 0.8;
    }
    if (!o.hdr) return;
    const hdr = await new Promise((res, rej) => new RGBELoader(mgr).load(AS + 'hdr/' + o.hdr + '_env.hdr', res, undefined, rej));
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = pmrem.fromEquirectangular(hdr).texture;
    hdr.dispose();
    if (o.bg === 'hdr' || (o.bg == null && !o.space && o.bgColor == null)) {
      const bg = await new Promise((res, rej) => texLoader.load(AS + 'hdr/' + o.hdr + '_bg.jpg', res, undefined, rej));
      bg.mapping = THREE.EquirectangularReflectionMapping; bg.colorSpace = THREE.SRGBColorSpace;
      scene.background = bg;
      scene.backgroundBlurriness = o.bgBlur || 0;
      scene.backgroundIntensity = o.bgIntensity != null ? o.bgIntensity : 1;
    }
  }
  // swap sky at runtime (biomes). Cached per name; space = Milky Way cube.
  const skyCache = {};
  let spaceCube = null;
  V.setSky = async function (name, opt = {}) {
    if (name === 'space') {
      if (!spaceCube) { spaceCube = new THREE.CubeTextureLoader().setPath(AS + 'sky/').load(['milky_px.jpg', 'milky_nx.jpg', 'milky_py.jpg', 'milky_ny.jpg', 'milky_pz.jpg', 'milky_nz.jpg']); spaceCube.colorSpace = THREE.SRGBColorSpace; }
      scene.background = spaceCube; scene.backgroundBlurriness = 0; scene.backgroundIntensity = opt.bgIntensity || 0.8;
      return;
    }
    let sk = skyCache[name];
    if (!sk) {
      sk = skyCache[name] = (async () => {
        const hdr = await new Promise((res, rej) => new RGBELoader().load(AS + 'hdr/' + name + '_env.hdr', res, undefined, rej));
        hdr.mapping = THREE.EquirectangularReflectionMapping;
        const env = pmrem.fromEquirectangular(hdr).texture; hdr.dispose();
        const bg = await new Promise((res, rej) => new THREE.TextureLoader().load(AS + 'hdr/' + name + '_bg.jpg', res, undefined, rej));
        bg.mapping = THREE.EquirectangularReflectionMapping; bg.colorSpace = THREE.SRGBColorSpace;
        return { env, bg };
      })();
    }
    const r = await sk;
    scene.environment = r.env;
    if (opt.bg !== false) { scene.background = r.bg; scene.backgroundBlurriness = opt.bgBlur || 0; scene.backgroundIntensity = opt.bgIntensity != null ? opt.bgIntensity : 1; }
  };
  V.preloadSky = (name) => { if (name !== 'space') V.setSky.__pre = (skyCache[name] ? null : V.setSky(name, { bg: false }).catch(() => {})); };
  if (o.bgColor != null) scene.background = new THREE.Color(o.bgColor);
  if (o.fog) scene.fog = new THREE.Fog(o.fog[0], o.fog[1], o.fog[2]);
  if (o.envIntensity != null) scene.environmentIntensity = o.envIntensity;

  const pv = new THREE.Vector3();
  // ── 3D particles (mirrors NKArcade particles that live in logical px) ──
  const PMAX = o.maxParticles || 1600;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(PMAX * 3), pCol = new Float32Array(PMAX * 3), pSize = new Float32Array(PMAX), pA = new Float32Array(PMAX);
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
  pGeo.setAttribute('size', new THREE.BufferAttribute(pSize, 1).setUsage(THREE.DynamicDrawUsage));
  pGeo.setAttribute('alpha', new THREE.BufferAttribute(pA, 1).setUsage(THREE.DynamicDrawUsage));
  const pMat = new THREE.ShaderMaterial({
    uniforms: { scale: { value: 400 } },
    vertexShader: 'uniform float scale; attribute float size; attribute float alpha; varying vec3 vC; varying float vA; void main(){ vC=color; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*scale/-mv.z; gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'varying vec3 vC; varying float vA; void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d)*2.0; float a=smoothstep(1.0,0.0,r); a=a*a; gl_FragColor=vec4(vC*(1.0+ (1.0-r)*1.5), a*vA); }',
    vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(pGeo, pMat);
  points.frustumCulled = false; points.renderOrder = 10;
  scene.add(points);
  const colCache = new Map();
  const tmpC = new THREE.Color();
  function colOf(c) { let v = colCache.get(c); if (!v) { let cc = c; if (typeof cc === 'string' && /^#([0-9a-f]{4}|[0-9a-f]{8})$/i.test(cc)) cc = cc.length === 5 ? cc.slice(0, 4) : cc.slice(0, 7); tmpC.set(cc); v = [tmpC.r, tmpC.g, tmpC.b]; colCache.set(c, v); } return v; }
  V.extraParticles = [];   // [{x,y,z (world), color, size (world), a}]
  /** Copies A.particles into the 3D point cloud at height h (world units). */
  V.syncParticles = function (h = 0.4, sizeK = 1) {
    const L = A.particles.list;
    let n = 0;
    for (let i = 0; i < L.length && n < PMAX; i++, n++) {
      const p = L[i], a = Math.max(0, p.life / p.max);
      if (o.mapXY) { V.toWorld(p.x, p.y, h + (p.z || 0) / U, pv); pPos[n * 3] = pv.x; pPos[n * 3 + 1] = pv.y; pPos[n * 3 + 2] = pv.z; }
      else { pPos[n * 3] = p.x / U - BW / 2; pPos[n * 3 + 1] = h + (p.z || 0) / U; pPos[n * 3 + 2] = p.y / U - BH / 2; }
      const c = colOf(p.color); pCol[n * 3] = c[0]; pCol[n * 3 + 1] = c[1]; pCol[n * 3 + 2] = c[2];
      pSize[n] = (p.size / U) * (0.5 + a * 0.8) * 2.6 * sizeK; pA[n] = a;
    }
    for (const p of V.extraParticles) {
      if (n >= PMAX) break;
      pPos[n * 3] = p.x; pPos[n * 3 + 1] = p.y; pPos[n * 3 + 2] = p.z;
      const c = colOf(p.color); pCol[n * 3] = c[0]; pCol[n * 3 + 1] = c[1]; pCol[n * 3 + 2] = c[2];
      pSize[n] = p.size; pA[n] = p.a; n++;
    }
    pGeo.setDrawRange(0, n);
    for (const k of ['position', 'color', 'size', 'alpha']) pGeo.attributes[k].needsUpdate = true;
  };

  // ── projection helpers for the 2D overlay ──
  /** World point → overlay logical coords (what the game's 2D ctx uses). */
  V.projectWorld = function (v) {
    pv.copy(v).project(camera);
    const r = gl.getBoundingClientRect(), b = A.overlayBox();
    const sx = (pv.x * 0.5 + 0.5) * r.width, sy = (-pv.y * 0.5 + 0.5) * r.height;
    return { x: (sx - b.ox) / b.scale, y: (sy - b.oy) / b.scale, behind: pv.z > 1 };
  };
  V.project = (x, y, h = 0) => V.projectWorld(V.toWorld(x, y, h, pv));
  /** Draw NKArcade floaters (score popups) at their 3D positions. */
  V.drawFloaters = function (ctx, h = 1) {
    const F = A.floaters.list;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const f of F) {
      const p = V.project(f.x, f.y, h + (1 - f.life) * 0.6);
      ctx.globalAlpha = Math.min(1, f.life * 2);
      ctx.font = `900 ${f.size}px system-ui,Segoe UI,sans-serif`;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(f.text, p.x, p.y);
      ctx.fillStyle = f.color; ctx.fillText(f.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  };
  // pointer → board (logical) via the ground plane
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  V.pickPlaneY = 0;
  A.pick = function (cx, cy) {
    if (!V.ready) return null;
    const r = gl.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    plane.constant = -V.pickPlaneY;
    if (!ray.ray.intersectPlane(V.pickPlane || plane, hit)) return null;
    return V.fromWorld(hit);
  };

  // ── camera fit: keep V.frame (logical rect) inside the view at the chosen tilt ──
  const tgt = new THREE.Vector3(), corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  V.camTarget = tgt;
  V.camDist = 20;
  function placeCam(d) {
    const t = THREE.MathUtils.degToRad(cam.tilt), y = THREE.MathUtils.degToRad(cam.yaw);
    camera.position.set(tgt.x + Math.sin(t) * Math.sin(y) * d, tgt.y + Math.cos(t) * d, tgt.z + Math.sin(t) * Math.cos(y) * d);
    camera.lookAt(tgt);
    camera.updateMatrixWorld();
  }
  V.fitCamera = function () {
    if (cam.fit) { cam.fit(V, camera); camera.updateMatrixWorld(); return; }
    const f = V.frame;
    V.toWorld(f.x, f.y, cam.lift || 0, tgt);
    const hw = f.w / 2 / U, hh = f.h / 2 / U;
    corners[0].set(tgt.x - hw, 0, tgt.z - hh); corners[1].set(tgt.x + hw, 0, tgt.z - hh);
    corners[2].set(tgt.x - hw, 0, tgt.z + hh); corners[3].set(tgt.x + hw, 0, tgt.z + hh);
    let lo = 1, hi = 600;
    for (let i = 0; i < 22; i++) {
      const d = (lo + hi) / 2;
      placeCam(d);
      camera.updateProjectionMatrix();
      let m = 0;
      for (const c of corners) { pv.copy(c).project(camera); m = Math.max(m, Math.abs(pv.x), Math.abs(pv.y)); if (pv.z > 1) m = 9; }
      if (m * cam.margin > 1) lo = d; else hi = d;
    }
    V.camDist = hi;
    placeCam(hi);
  };

  // ── bloom (optional) ──
  let composer = null, bloom = null;
  if (o.bloom && Q === 'high') {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), o.bloom.strength || 0.6, o.bloom.radius || 0.5, o.bloom.threshold != null ? o.bloom.threshold : 0.85);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }
  V.bloom = bloom;

  // ── resize ──
  function resize() {
    const r = stage.getBoundingClientRect();
    const w = Math.max(1, Math.floor(r.width)), h = Math.max(1, Math.floor(r.height));
    renderer.setSize(w, h, false);
    if (composer) composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    pMat.uniforms.scale.value = h * pr / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    V.fitCamera(); fitShadow();
  }
  const prevResize = A.onResize;
  A.onResize = () => { if (prevResize) prevResize(); resize(); };
  if (window.ResizeObserver) new ResizeObserver(resize).observe(stage);
  window.addEventListener('resize', resize);

  // ── adaptive resolution: drop pixel ratio if the frame rate sags ──
  let fpsT = 0, fpsN = 0, lowStreak = 0;
  function adapt(dt) {
    if (window.__nk3dNoAdapt) return;
    fpsT += dt; fpsN++;
    if (fpsT < 2) return;
    const fps = fpsN / fpsT; fpsT = 0; fpsN = 0;
    if (fps < 45 && pr > 0.75) { if (++lowStreak >= 1) { pr = Math.max(0.75, pr - 0.25); renderer.setPixelRatio(pr); resize(); lowStreak = 0; } }
    else lowStreak = 0;
    V.fps = fps;
  }

  /** Call once per frame from the game's render(). Handles shake, animation mixers, particles and drawing. */
  const shakeV = new THREE.Vector3();
  V.render = function (dt = 1 / 60) {
    if (!V.ready) return;
    V.clock += dt;
    for (const m of V.mixers) m.update(dt);
    if (V.follow) { V.fitCamera(); fitShadow(); }
    if (A.shakeAmt > 0) {
      shakeV.set((Math.random() - 0.5), (Math.random() - 0.5) * 0.6, (Math.random() - 0.5)).multiplyScalar(A.shakeAmt / U * 0.6);
      camera.position.add(shakeV);
    }
    if (V.onFrame) V.onFrame(dt);
    if (composer) composer.render(); else renderer.render(scene, camera);
    if (A.shakeAmt > 0) camera.position.sub(shakeV);
    if (A.state === 'playing') adapt(dt);
  };
  /** Orbit the camera slowly (menu attract mode). */
  V.orbit = function (dt, speed = 0.06) { if (cam.fit) return; cam.yaw += dt * speed * 57.3; placeCam(V.camDist); };
  V.setYaw = (deg) => { cam.yaw = deg; V.fitCamera(); };
  V.cam = cam;
  /** Frontal camera: logical plane maps 1:1 onto the overlay box (for upright boards). */
  V.alignFront = function (camera, opt = {}) {
    const r = gl.getBoundingClientRect(), b = A.overlayBox();
    if (!r.height || !b.scale) return;
    const visH = (A.H / U) * (r.height / (b.scale * A.H));
    const d = (visH / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    // centre of the stage in logical coords
    const cx = (r.width / 2 - b.ox) / b.scale, cy = (r.height / 2 - b.oy) / b.scale;
    const c = V.toWorld(cx, cy, 0);
    camera.position.set(c.x + (opt.dx || 0), c.y + (opt.dy || 0), c.z + d);
    camera.lookAt(c.x, c.y, c.z);
    camera.updateProjectionMatrix();
  };
  V.setFrame = function (x, y, w, h) { Object.assign(V.frame, { x, y, w, h }); V.fitCamera(); fitShadow(); };

  // ── preload ──
  const wantModels = o.models || [];
  const jobs = [loadSky()];
  for (const n of wantModels) jobs.push(loadModel(n).then((g) => {
    let sk = false; g.scene.traverse((c) => { if (c.isSkinnedMesh) sk = true; });
    g.__skinned = sk; loaded[n] = g;
  }).catch((e) => console.warn('[NK3D] model failed', n, e)));
  for (const k of o.textures || []) { const d = PBR[k]; if (d) for (const f of ['color', 'normal', 'rough', 'bump']) if (d[f]) loadTex(d[f], f === 'color'); }
  // Only the sky and models block start-up; textures stream in while you play.
  let doneJobs = 0;
  jobs.forEach((j) => j.then(() => { doneJobs++; report(doneJobs / jobs.length * 0.95); }, () => {}));
  try { await Promise.all(jobs); } catch (e) { console.warn('[NK3D] load issue', e); }
  pill.classList.add('done'); setTimeout(() => pill.remove(), 600);
  V.ready = true;
  A.V3 = V;
  resize();
  if (A.mark3dReady) setTimeout(() => A.mark3dReady(), 0);
  return V;
}

// ── small geometry helpers shared by games ──
export function roundedBox(w, h, d, r = 0.08, seg = 3) { return new RoundedBoxGeometry(w, h, d, seg, r); }

/** Canvas texture with text (tile numbers, signs). */
export function textTexture(text, o = {}) {
  const s = o.size || 256;
  const c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d');
  if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, s, s); }
  g.font = `${o.weight || 900} ${o.font || Math.round(s * 0.5)}px ${o.family || 'system-ui,Segoe UI,sans-serif'}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (o.shadow) { g.fillStyle = o.shadow; g.fillText(text, s / 2 + s * 0.015, s / 2 + s * 0.03); }
  g.fillStyle = o.color || '#fff'; g.fillText(text, s / 2, s / 2 + s * 0.02);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export { THREE };
const NK3D = { setup, roundedBox, textTexture, THREE, HDRS };
window.NK3D = NK3D;
export default NK3D;
