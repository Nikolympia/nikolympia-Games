// Asset loading: real PBR textures (Poly Haven, CC0), HDR skies, Mixamo soldier.
import * as THREE from 'three';
import { GLTFLoader } from './lib/addons/GLTFLoader.js';
import { RGBELoader } from './lib/addons/RGBELoader.js';

// key → [file prefix, metres per texture repeat]
export const PBR = {
  sand: ['coast_sand_01', 5], sandstone: ['sandstone_blocks_08', 3], plaster: ['painted_plaster_wall', 3], plaster2: ['beige_wall_001', 3],
  concrete: ['concrete_floor', 4], blockwall: ['concrete_block_wall', 2.5], wood: ['brown_planks_05', 2.5], corrugated: ['corrugated_iron_02', 3],
  rust: ['rusty_metal_02', 3], roof: ['clay_roof_tiles', 3], snow: ['snow_02', 4], cobble: ['cobblestone_01', 3],
  asphalt: ['asphalt_02', 5], brick: ['brick_wall_001', 3], bluemetal: ['blue_metal_plate', 2.5], greenrust: ['green_metal_rust', 2.5],
};
export const SKIES = { day: 'day', night: 'night', snow: 'snow' };

const TEX = {};
export const store = { soldier: null, env: {}, bg: {} };
let renderer = null, pmrem = null;

export function initAssets(r) { renderer = r; pmrem = new THREE.PMREMGenerator(r); }

/** Loads everything; onProgress(0..1, label). */
export function loadAll(skyKeys, onProgress) {
  return new Promise((resolve, reject) => {
    const mgr = new THREE.LoadingManager();
    mgr.onProgress = (url, done, total) => onProgress && onProgress(done / total, url.split('/').pop());
    mgr.onLoad = () => resolve();
    mgr.onError = (url) => console.warn('asset failed', url);
    const tl = new THREE.TextureLoader(mgr);
    for (const [key, [file]] of Object.entries(PBR)) {
      const c = tl.load(`assets/tex/${file}_color.jpg`); c.colorSpace = THREE.SRGBColorSpace;
      const n = tl.load(`assets/tex/${file}_normal.jpg`);
      const r = tl.load(`assets/tex/${file}_rough.jpg`);
      for (const t of [c, n, r]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); }
      TEX[key] = { c, n, r };
    }
    for (const k of skyKeys) {
      const bg = tl.load(`assets/sky/${k}_bg.jpg`); bg.colorSpace = THREE.SRGBColorSpace; bg.mapping = THREE.EquirectangularReflectionMapping;
      store.bg[k] = bg;
      new RGBELoader(mgr).load(`assets/sky/${k}_env.hdr`, (hdr) => { hdr.mapping = THREE.EquirectangularReflectionMapping; store.env[k] = pmrem.fromEquirectangular(hdr).texture; hdr.dispose(); });
    }
    new GLTFLoader(mgr).load('assets/models/soldier.glb', (g) => { store.soldier = g; }, undefined, reject);
  });
}

const matCache = {};
/** Real-texture material. opts: { color, rough, metal, normalScale, side } */
export function pbr(key, opts = {}) {
  const id = key + JSON.stringify(opts);
  if (matCache[id]) return matCache[id];
  const t = TEX[key];
  const m = new THREE.MeshStandardMaterial({
    map: t.c, normalMap: t.n, roughnessMap: t.r,
    roughness: opts.rough != null ? opts.rough : 1, metalness: opts.metal || 0,
    color: opts.color != null ? opts.color : 0xffffff, side: opts.side || THREE.FrontSide,
    normalScale: new THREE.Vector2(opts.normalScale || 1, opts.normalScale || 1),
  });
  m.userData.tile = opts.tile || PBR[key][1];
  matCache[id] = m;
  return m;
}
export function texSet(key) { return TEX[key]; }
