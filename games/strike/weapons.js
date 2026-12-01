// Weapon stats + procedural 3D gun models (first-person viewmodel and third-person).
import * as THREE from './lib/three.module.min.js';

export const WEAPONS = {
  ar:      { name: 'Vandal AR',     model: 'rifle',   auto: true,  rpm: 600, dmg: 30, hs: 3,   mag: 30, reload: 2.3, spread: 0.0035, moveSpread: 0.035, recoil: 0.014, range: 120, speed: 5.6 },
  m4:      { name: 'M4 Carbine',    model: 'rifle2',  auto: true,  rpm: 700, dmg: 26, hs: 3.2, mag: 30, reload: 2.1, spread: 0.003,  moveSpread: 0.03,  recoil: 0.011, range: 120, speed: 5.8 },
  lmg:     { name: 'Hammer LMG',    model: 'lmg',     auto: true,  rpm: 760, dmg: 24, hs: 2.6, mag: 80, reload: 4.2, spread: 0.007,  moveSpread: 0.05,  recoil: 0.009, range: 110, speed: 4.9 },
  smg:     { name: 'Vector SMG',    model: 'smg',     auto: true,  rpm: 950, dmg: 19, hs: 2.4, mag: 28, reload: 1.8, spread: 0.009,  moveSpread: 0.018, recoil: 0.008, range: 60,  speed: 6.4 },
  burst:   { name: 'Famas Burst',   model: 'rifle2',  auto: false, burst: 3, rpm: 900, burstDelay: 0.32, dmg: 28, hs: 3, mag: 30, reload: 2.2, spread: 0.0025, moveSpread: 0.03, recoil: 0.01, range: 120, speed: 5.8 },
  shotgun: { name: 'Pump Shotgun',  model: 'shotgun', auto: false, rpm: 72,  dmg: 13, pellets: 10, hs: 1.6, mag: 7, reload: 2.8, spread: 0.065, moveSpread: 0.02, recoil: 0.05, range: 30, speed: 5.6 },
  dbarrel: { name: 'Double Barrel', model: 'shotgun', auto: false, rpm: 220, dmg: 12, pellets: 12, hs: 1.6, mag: 2, reload: 2.0, spread: 0.08, moveSpread: 0.02, recoil: 0.06, range: 25, speed: 6 },
  sniper:  { name: 'Longshot',      model: 'sniper',  auto: false, rpm: 44,  dmg: 115, hs: 2, mag: 5, reload: 3.2, spread: 0.0005, moveSpread: 0.09, recoil: 0.05, range: 300, scope: true, unscopedSpread: 0.07, speed: 5.0 },
  revolver:{ name: 'Revolver',      model: 'revolver',auto: false, rpm: 150, dmg: 58, hs: 2.5, mag: 6, reload: 2.6, spread: 0.004, moveSpread: 0.04, recoil: 0.04, range: 90, speed: 6.2 },
  deagle:  { name: 'Desert Eagle',  model: 'pistol2', auto: false, rpm: 220, dmg: 52, hs: 2.4, mag: 7, reload: 2.0, spread: 0.006, moveSpread: 0.05, recoil: 0.045, range: 90, speed: 6.2 },
  pistol:  { name: 'Sidearm',       model: 'pistol',  auto: false, rpm: 420, dmg: 24, hs: 3, mag: 15, reload: 1.6, spread: 0.005, moveSpread: 0.02, recoil: 0.018, range: 70, speed: 6.4 },
  knife:   { name: 'Golden Knife',  model: 'knife',   melee: true, rpm: 110, dmg: 55, hs: 1, mag: Infinity, reload: 0, spread: 0, moveSpread: 0, recoil: 0, range: 2.4, speed: 7.0 },
};

/** Arsenal (gun game) ladder: a kill with each weapon moves you up; knife kill wins. */
export const ARSENAL = ['ar', 'm4', 'lmg', 'smg', 'burst', 'shotgun', 'dbarrel', 'sniper', 'revolver', 'deagle', 'pistol', 'knife'];
/** Deathmatch loadout (number keys). */
export const DM_LOADOUT = ['ar', 'smg', 'shotgun', 'sniper', 'deagle', 'knife'];

const M = {};
function mats() {
  if (M.gun) return M;
  M.gun = new THREE.MeshStandardMaterial({ color: 0x4a5058, metalness: 0.7, roughness: 0.35 });
  M.dark = new THREE.MeshStandardMaterial({ color: 0x2b2f35, metalness: 0.55, roughness: 0.45 });
  M.poly = new THREE.MeshStandardMaterial({ color: 0x55594d, metalness: 0.1, roughness: 0.7 });
  M.tan = new THREE.MeshStandardMaterial({ color: 0x9c8462, metalness: 0.1, roughness: 0.75 });
  M.wood = new THREE.MeshStandardMaterial({ color: 0x7a4a26, metalness: 0.05, roughness: 0.6 });
  M.steel = new THREE.MeshStandardMaterial({ color: 0xb8bec6, metalness: 0.95, roughness: 0.22 });
  M.gold = new THREE.MeshStandardMaterial({ color: 0xf2c14e, metalness: 1, roughness: 0.25, emissive: 0x3a2800 });
  M.glass = new THREE.MeshStandardMaterial({ color: 0x2b6cb0, metalness: 0.9, roughness: 0.05, emissive: 0x0a1a33 });
  M.green = new THREE.MeshStandardMaterial({ color: 0x4a5a3a, metalness: 0.15, roughness: 0.7 });
  return M;
}
function box(g, w, h, d, m, x, y, z, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); mesh.castShadow = true; g.add(mesh); return mesh;
}
function cyl(g, r, len, m, x, y, z, seg = 12, rx = Math.PI / 2) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), m);
  mesh.position.set(x, y, z); mesh.rotation.x = rx; mesh.castShadow = true; g.add(mesh); return mesh;
}

/** Builds a gun pointing down -Z. Returns { group, muzzle(Object3D), mag(Mesh|null) }. */
export function buildGun(model) {
  const m = mats();
  const g = new THREE.Group();
  const muzzle = new THREE.Object3D();
  let mag = null;
  if (model === 'rifle' || model === 'rifle2') {
    const alt = model === 'rifle2';
    box(g, 0.07, 0.1, 0.44, alt ? m.poly : m.gun, 0, 0, -0.05);
    box(g, 0.075, 0.075, 0.3, alt ? m.tan : m.wood, 0, -0.005, -0.38);          // handguard
    cyl(g, 0.014, 0.32, m.dark, 0, 0.01, -0.66);                                  // barrel
    box(g, 0.03, 0.035, 0.06, m.dark, 0, 0.01, -0.82);                            // muzzle brake
    box(g, 0.06, 0.09, 0.26, alt ? m.poly : m.wood, 0, -0.03, 0.27, 0.12);        // stock
    box(g, 0.045, 0.12, 0.06, m.dark, 0, -0.1, 0.1, -0.35);                       // grip
    mag = box(g, 0.045, 0.17, 0.08, m.dark, 0, -0.13, -0.12, alt ? 0.1 : 0.32);   // mag
    box(g, 0.02, 0.04, 0.02, m.dark, 0, 0.07, -0.47);                             // front sight
    if (alt) { box(g, 0.05, 0.05, 0.12, m.dark, 0, 0.08, -0.04); box(g, 0.035, 0.035, 0.01, m.glass, 0, 0.085, -0.1); }
    else box(g, 0.02, 0.025, 0.05, m.dark, 0, 0.065, 0.0);
    muzzle.position.set(0, 0.01, -0.86);
  } else if (model === 'lmg') {
    box(g, 0.1, 0.13, 0.5, m.green, 0, 0, -0.05);
    cyl(g, 0.02, 0.5, m.dark, 0, 0.01, -0.55);
    box(g, 0.08, 0.08, 0.24, m.dark, 0, 0.01, -0.36);
    box(g, 0.07, 0.1, 0.28, m.green, 0, -0.02, 0.3);
    box(g, 0.045, 0.12, 0.06, m.dark, 0, -0.11, 0.12, -0.35);
    mag = box(g, 0.14, 0.12, 0.13, m.green, 0.03, -0.11, -0.12);
    box(g, 0.012, 0.18, 0.012, m.steel, 0.03, -0.09, -0.62, 0.4); box(g, 0.012, 0.18, 0.012, m.steel, -0.03, -0.09, -0.62, 0.4);
    box(g, 0.05, 0.05, 0.1, m.dark, 0, 0.09, -0.05);
    muzzle.position.set(0, 0.01, -0.82);
  } else if (model === 'smg') {
    box(g, 0.07, 0.12, 0.3, m.poly, 0, 0, -0.04);
    cyl(g, 0.016, 0.14, m.dark, 0, 0.015, -0.26);
    box(g, 0.05, 0.08, 0.05, m.dark, 0, -0.02, -0.21);
    box(g, 0.045, 0.12, 0.06, m.dark, 0, -0.1, 0.06, -0.25);
    mag = box(g, 0.04, 0.2, 0.06, m.dark, 0, -0.14, -0.1);
    box(g, 0.025, 0.03, 0.26, m.steel, 0, 0.0, 0.22);
    box(g, 0.04, 0.05, 0.08, m.dark, 0, 0.085, -0.02);
    muzzle.position.set(0, 0.015, -0.34);
  } else if (model === 'shotgun') {
    cyl(g, 0.022, 0.62, m.dark, 0, 0.03, -0.38);
    cyl(g, 0.018, 0.5, m.dark, 0, -0.015, -0.33);
    box(g, 0.075, 0.1, 0.24, m.gun, 0, 0.01, 0.0);
    mag = box(g, 0.07, 0.065, 0.16, m.wood, 0, -0.015, -0.32);  // pump
    box(g, 0.065, 0.11, 0.32, m.wood, 0, -0.04, 0.27, 0.14);
    box(g, 0.02, 0.02, 0.02, m.steel, 0, 0.06, -0.66);
    muzzle.position.set(0, 0.03, -0.7);
  } else if (model === 'sniper') {
    cyl(g, 0.017, 0.62, m.dark, 0, 0.02, -0.55);
    box(g, 0.075, 0.1, 0.42, m.green, 0, -0.01, -0.06);
    box(g, 0.07, 0.12, 0.34, m.green, 0, -0.04, 0.3, 0.08);
    box(g, 0.045, 0.11, 0.06, m.dark, 0, -0.1, 0.12, -0.3);
    mag = box(g, 0.045, 0.08, 0.08, m.dark, 0, -0.09, -0.05);
    cyl(g, 0.032, 0.3, m.dark, 0, 0.1, -0.06, 16);
    cyl(g, 0.034, 0.02, m.glass, 0, 0.1, -0.215, 16); cyl(g, 0.034, 0.02, m.glass, 0, 0.1, 0.095, 16);
    box(g, 0.015, 0.05, 0.015, m.dark, 0, 0.06, -0.12); box(g, 0.015, 0.05, 0.015, m.dark, 0, 0.06, 0.0);
    cyl(g, 0.01, 0.06, m.steel, 0.05, 0.03, 0.06, 8, 0).rotation.z = Math.PI / 2;
    muzzle.position.set(0, 0.02, -0.87);
  } else if (model === 'pistol' || model === 'pistol2') {
    const big = model === 'pistol2';
    box(g, 0.042, 0.055, big ? 0.26 : 0.2, big ? m.steel : m.dark, 0, 0.03, -0.06);
    box(g, 0.04, 0.03, big ? 0.22 : 0.17, m.gun, 0, -0.005, -0.05);
    box(g, 0.04, 0.12, 0.06, m.dark, 0, -0.07, 0.02, -0.25);
    mag = box(g, 0.03, 0.04, 0.045, m.dark, 0, -0.135, 0.04, -0.25);
    box(g, 0.012, 0.015, 0.012, m.dark, 0, 0.065, -0.17);
    muzzle.position.set(0, 0.03, big ? -0.2 : -0.17);
  } else if (model === 'revolver') {
    cyl(g, 0.016, 0.2, m.steel, 0, 0.035, -0.15);
    cyl(g, 0.035, 0.06, m.steel, 0, 0.02, -0.02, 10);
    box(g, 0.035, 0.05, 0.1, m.steel, 0, 0.03, 0.04);
    box(g, 0.04, 0.12, 0.055, m.wood, 0, -0.06, 0.08, -0.3);
    mag = box(g, 0.01, 0.01, 0.01, m.steel, 0, 0, 0);
    muzzle.position.set(0, 0.035, -0.26);
  } else if (model === 'knife') {
    const blade = box(g, 0.012, 0.05, 0.26, m.gold, 0, 0, -0.16);
    box(g, 0.008, 0.02, 0.06, m.gold, 0, 0.03, -0.27, 0.6);
    box(g, 0.06, 0.018, 0.02, m.dark, 0, 0, -0.02);
    box(g, 0.032, 0.04, 0.12, m.dark, 0, -0.003, 0.05);
    mag = blade;
    muzzle.position.set(0, 0, -0.3);
  }
  g.add(muzzle);
  return { group: g, muzzle, mag };
}

/** Arms (sleeves + gloves) attached to the viewmodel. */
export function buildArms(color = 0x2e4057) {
  const g = new THREE.Group();
  const sleeve = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  const glove = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.7 });
  const r = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.42), sleeve); r.position.set(0.05, -0.13, 0.26); r.rotation.x = 0.35; g.add(r);
  const rh = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.1), glove); rh.position.set(0.0, -0.1, 0.08); g.add(rh);
  const l = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.46), sleeve); l.position.set(-0.13, -0.12, -0.05); l.rotation.set(0.25, -0.55, 0); g.add(l);
  const lh = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.1), glove); lh.position.set(-0.03, -0.06, -0.3); g.add(lh);
  return g;
}
