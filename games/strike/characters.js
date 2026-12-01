// Realistic animated soldiers (Mixamo rig) with procedural rifle-aim pose, outfits and team colours.
import * as THREE from 'three';
import * as SkeletonUtils from './lib/addons/SkeletonUtils.js';

let SRC = null, CLIPS = null, HEIGHT_SCALE = 1;
export function setSoldierSource(gltf) {
  SRC = gltf.scene; CLIPS = gltf.animations;
  SRC.updateMatrixWorld(true);
  let top = null; SRC.traverse((o) => { if (o.isBone && /HeadTop_End/.test(o.name)) top = o; });
  const y = top ? new THREE.Vector3().setFromMatrixPosition(top.matrixWorld).y : 1.8;
  HEIGHT_SCALE = 1.82 / Math.max(0.01, y);
}

// Aim pose: extra local rotations (radians, XYZ) applied to upper-body bones every frame.
export const AIM_POSE = {
  'mixamorigRightArm': [0.35, -0.2, 1.05],
  'mixamorigRightForeArm': [0.0, 0.0, 0.0],
  'mixamorigRightHand': [0.0, 0.0, 0.0],
  'mixamorigLeftArm': [0.35, 0.2, -1.05],
  'mixamorigLeftForeArm': [0.0, 0.0, 0.0],
};
export const GUN_MOUNT = { pos: [0.0, 0.0, 0.0], rot: [0, 0, 0], scale: 1.0 };

const tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpQ2 = new THREE.Quaternion(), tmpQ3 = new THREE.Quaternion();
const rootQ = new THREE.Quaternion(), pitchQ = new THREE.Quaternion(), AX = new THREE.Vector3(1, 0, 0);
const tmpV = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
// Arm directions in the soldier's own frame (x = his right, y = up, -z = forward)
export const ARM = { rUpper: [0.25, -0.75, -0.45], rFore: [-0.3, 0.15, -1], lUpper: [-0.2, -0.6, -0.7], lFore: [0.45, 0.2, -1] };
function aimBone(bone, child, want) {
  if (!bone || !child) return;
  bone.getWorldPosition(v1); child.getWorldPosition(v2);
  const cur = v2.sub(v1).normalize();
  tmpQ.setFromUnitVectors(cur, want);
  bone.getWorldQuaternion(tmpQ2);
  bone.parent.getWorldQuaternion(tmpQ3);
  bone.quaternion.copy(tmpQ3.invert().multiply(tmpQ.multiply(tmpQ2)));
  bone.updateMatrixWorld(true);
}

/** outfit = { body: hex tint, visor: hex, visorMetal: 0..1, helmet: 'none'|'cap'|'beret'|'helmet', pattern? } */
export function makeSoldier(outfit = {}) {
  const root = new THREE.Group();
  const model = SkeletonUtils.clone(SRC);
  model.scale.setScalar(HEIGHT_SCALE);
  root.add(model);
  const bones = {};
  let bodyMat = null, visorMat = null;
  model.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (o.isMesh) {
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      o.material = o.material.clone();
      if (/visor/i.test(o.material.name)) visorMat = o.material; else bodyMat = o.material;
    }
  });
  const mixer = new THREE.AnimationMixer(model);
  const clip = (n) => CLIPS.find((c) => c.name === n);
  const actions = { idle: mixer.clipAction(clip('Idle')), walk: mixer.clipAction(clip('Walk')), run: mixer.clipAction(clip('Run')) };
  for (const a of Object.values(actions)) { a.play(); a.setEffectiveWeight(0); }
  actions.idle.setEffectiveWeight(1);
  const gunHolder = new THREE.Group();
  const hand = bones['mixamorigRightHand'];
  if (hand) {
    hand.add(gunHolder);
    model.updateMatrixWorld(true);
    const ws = new THREE.Vector3(); hand.getWorldScale(ws);
    gunHolder.scale.setScalar(1 / (ws.x || 1));
  }
  const s = { root, model, bones, mixer, actions, bodyMat, visorMat, gunHolder, gun: null, gunKey: null, w: { idle: 1, walk: 0, run: 0 }, deadT: 0, accessory: null };
  applyOutfit(s, outfit);
  return s;
}

export function applyOutfit(s, o = {}) {
  if (s.bodyMat) { s.bodyMat.color.set(o.body != null ? o.body : 0xffffff); s.bodyMat.emissive && s.bodyMat.emissive.set(o.glow || 0x000000); }
  if (s.visorMat) {
    s.visorMat.color.set(o.visor != null ? o.visor : 0xffffff);
    s.visorMat.metalness = o.visorMetal != null ? o.visorMetal : s.visorMat.metalness;
    s.visorMat.roughness = o.visorMetal ? 0.15 : s.visorMat.roughness;
    if (o.visorGlow) { s.visorMat.emissive.set(o.visorGlow); s.visorMat.emissiveIntensity = 1.5; } else s.visorMat.emissive.set(0x000000);
  }
}

/** Blend locomotion, then layer the aim pose + pitch on top. */
export function updateSoldier(s, dt, speed, pitch, crouch, alive) {
  const target = speed < 0.4 ? 'idle' : speed < 4.2 ? 'walk' : 'run';
  for (const k of ['idle', 'walk', 'run']) {
    s.w[k] += ((k === target ? 1 : 0) - s.w[k]) * Math.min(1, dt * 10);
    s.actions[k].setEffectiveWeight(s.w[k]);
  }
  s.actions.walk.timeScale = Math.max(0.6, speed / 2.2);
  s.actions.run.timeScale = Math.max(0.7, speed / 5.5);
  s.mixer.update(dt);
  if (!alive) return;
  const B = s.bones;
  // spine lean with pitch (subtle)
  for (const n of ['mixamorigSpine1', 'mixamorigSpine2']) { const b = B[n]; if (b) { tmpQ.setFromEuler(tmpE.set(-pitch * 0.18, 0, 0)); b.quaternion.multiply(tmpQ); } }
  s.model.updateMatrixWorld(true);
  s.root.getWorldQuaternion(rootQ);
  pitchQ.setFromAxisAngle(AX, pitch);
  const dir = (x, y, z) => tmpV.set(x, y, z).normalize().applyQuaternion(pitchQ).applyQuaternion(rootQ);
  aimBone(B.mixamorigRightArm, B.mixamorigRightForeArm, dir(...ARM.rUpper));
  aimBone(B.mixamorigRightForeArm, B.mixamorigRightHand, dir(...ARM.rFore));
  aimBone(B.mixamorigLeftArm, B.mixamorigLeftForeArm, dir(...ARM.lUpper));
  aimBone(B.mixamorigLeftForeArm, B.mixamorigLeftHand, dir(...ARM.lFore));
  // gun points exactly along the aim
  const hand = B.mixamorigRightHand;
  if (hand) {
    hand.getWorldQuaternion(tmpQ2);
    s.gunHolder.quaternion.copy(tmpQ2.invert().multiply(rootQ.clone().multiply(pitchQ)));
  }
  // crouch: bend knees/hips
  if (crouch > 0.01) {
    const q = (n, x) => { const b = B[n]; if (b) { tmpQ.setFromEuler(tmpE.set(x * crouch, 0, 0)); b.quaternion.multiply(tmpQ); } };
    q('mixamorigLeftUpLeg', -1.0); q('mixamorigRightUpLeg', -1.0); q('mixamorigLeftLeg', 1.6); q('mixamorigRightLeg', 1.6);
    q('mixamorigSpine', 0.35);
  }
}

export function disposeSoldier(s) {
  s.root.traverse((o) => { if (o.isMesh) o.material.dispose(); });
}
