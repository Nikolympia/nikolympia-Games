/* Drift City — arcade car physics, car models and traffic. */
import * as THREE from 'three';
import { GLTFLoader } from '../lib3d/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../lib3d/jsm/libs/meshopt_decoder.module.js';
import { groundHeight, nearBoxes, CITY, BLOCK, ROAD } from './world.js';

/** The six CC0 cars (Zuujis Cars, see CREDITS.txt). Stats from each car's car.json. Price in coins. */
export const CARS = [
  { id: 'skipjack', name: 'Skipjack', cls: 'D', accel: 145, top: 230, grip: 0.88, steer: 2.2, price: 0, drive: 'FWD', paint: '#2f7fe0', desc: 'Five doors, front drive and a knack for finding gaps.' },
  { id: 'quickstep', name: 'Quickstep', cls: 'C', accel: 168, top: 262, grip: 0.91, steer: 1.85, price: 2500, drive: 'RWD', paint: '#e2462c', desc: 'Two seats, rear drive and a tail that follows your lead.' },
  { id: 'broadside', name: 'Broadside', cls: 'B', accel: 218, top: 288, grip: 0.8, steer: 1.5, price: 6000, drive: 'RWD', paint: '#e8a81c', desc: 'Big V8 torque and a long bonnet — born to go sideways.' },
  { id: 'windshift', name: 'Windshift', cls: 'A', accel: 220, top: 318, grip: 1.12, steer: 2.0, price: 14000, drive: 'AWD', paint: '#22b04a', desc: 'Four driven wheels and a high wing keep it planted.' },
  { id: 'longnote', name: 'Longnote', cls: 'S', accel: 232, top: 348, grip: 1.06, steer: 1.95, price: 28000, drive: 'RWD', paint: '#b02bd6', desc: 'A long bonnet, a distant redline and twelve cylinders.' },
  { id: 'bluehour', name: 'Blue Hour', cls: 'S+', accel: 265, top: 390, grip: 1.22, steer: 1.8, price: 80000, drive: 'AWD', paint: '#12c8d6', desc: 'Mid-engine balance and speed that eats the horizon.' },
];
export const PAINTS = ['#e2462c', '#2f7fe0', '#e8a81c', '#22b04a', '#b02bd6', '#12c8d6', '#f4f4f4', '#1a1a1a', '#ff5fa2', '#9aa3ad'];

const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();
export function loadCar(id, onProgress) {
  if (!cache.has(id)) cache.set(id, new Promise((res, rej) => loader.load('./cars/' + id + '.glb', (g) => { const sp = CARS.find((c) => c.id === id); g.scene.userData.basePaint = sp ? sp.paint : null; res(g.scene); }, (e) => onProgress && e.total && onProgress(e.loaded / e.total), rej)));
  return cache.get(id);
}

// The car models are palette-compressed: every opaque part shares one material and picks its colour from a
// small palette texture through its UVs. Body paint is found by sampling that texel and matching it to the
// model's factory colour; lights are the parts with a red (tail) or white-blue (head) emissive colour.
const paletteCache = new WeakMap();
function paletteColor(mesh, mat) {
  const img = mat.map && mat.map.image, uv = mesh.geometry && mesh.geometry.attributes.uv;
  if (!img || !uv || !img.width) return null;
  let px = paletteCache.get(img);
  if (!px) {
    try { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); px = { d: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }; paletteCache.set(img, px); } catch (_) { return null; }
  }
  const u = uv.getX(0), v = uv.getY(0);
  const x = Math.min(px.w - 1, Math.max(0, Math.floor(u * px.w))), y = Math.min(px.h - 1, Math.max(0, Math.floor((mat.map.flipY ? 1 - v : v) * px.h)));
  const i = (y * px.w + x) * 4;
  return [px.d[i], px.d[i + 1], px.d[i + 2]];
}
function isPaint(mesh, mat, base) {
  if (!base || mat.transparent || (mat.emissive && mat.emissive.r + mat.emissive.g + mat.emissive.b > 0.05)) return false;
  const c = paletteColor(mesh, mat); if (!c) return false;
  const h = parseInt(String(base).slice(1), 16), br = (h >> 16) & 255, bg = (h >> 8) & 255, bb = h & 255;   // sRGB, like the palette pixels
  return Math.hypot(c[0] - br, c[1] - bg, c[2] - bb) < 70;
}

/** A drivable (or traffic) car instance: clones the model, finds wheels and the paint material. */
export function makeCarMesh(src, paint) {
  const root = src.clone(true);
  const base = src.userData.basePaint;
  const wheels = {}; let paintMat = null;
  const pm = new THREE.MeshPhysicalMaterial({ name: 'paint', color: new THREE.Color(paint), metalness: 0.6, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.5 });
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true; o.receiveShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      o.material = mats.map((m) => {
        const c = m.clone();
        const e = m.emissive || { r: 0, g: 0, b: 0 };
        if (isPaint(o, m, base)) { paintMat = pm; return pm; }
        if (e.r > 0.3 && e.g < 0.1 && e.b < 0.15) { c.emissive = new THREE.Color(0xff1a1a); c.emissiveIntensity = 0.5; c.userData.tail = true; return c; }
        if (e.b > 0.5 && e.b >= e.r) { c.emissive = new THREE.Color(0xfff3d6); c.emissiveIntensity = 0.4; c.userData.head = true; return c; }
        if (m.transparent) { c.envMapIntensity = 1.6; return c; }
        if (/paint/i.test(m.name)) {
          // glossy clear-coat car paint: metallic base + a mirror-like lacquer layer on top
          const pm = new THREE.MeshPhysicalMaterial({ name: m.name, color: new THREE.Color(paint), metalness: 0.6, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.5 });
          paintMat = pm; return pm;
        }
        if (/glass/i.test(m.name)) { c.envMapIntensity = 1.6; }
        if (/headlight/i.test(m.name)) { c.emissive = new THREE.Color(0xfff3d6); c.emissiveIntensity = 0.4; c.userData.head = true; }
        if (/taillight/i.test(m.name)) { c.emissive = new THREE.Color(0xff1a1a); c.emissiveIntensity = 0.5; c.userData.tail = true; }
        return c;
      });
      if (o.material.length === 1) o.material = o.material[0];
    }
    const n = o.name || '';
    if (/^wheel_(fl|fr|rl|rr)$/i.test(n)) wheels[n.slice(-2).toLowerCase()] = o;
  });
  // pivot each wheel around its own centre so it can spin and steer
  for (const k of Object.keys(wheels)) {
    const w = wheels[k]; const box = new THREE.Box3().setFromObject(w); const c = box.getCenter(new THREE.Vector3());
    const parent = w.parent, pivot = new THREE.Group();
    parent.worldToLocal(c); pivot.position.copy(c); parent.add(pivot);
    w.position.sub(c); pivot.add(w); wheels[k] = { pivot, mesh: w, r: Math.max(0.3, (box.max.y - box.min.y) / 2) };
  }
  const lights = [];
  root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.userData.head || m.userData.tail) lights.push(m); });
  return { root, wheels, paintMat, lights };
}

/** Player car physics. Units: metres, seconds, radians. Forward = +Z at yaw 0. */
export class Car {
  constructor(spec) {
    this.spec = spec;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = 0; this.yawRate = 0;
    this.vy = 0; this.air = 0; this.onGround = true; this.pitch = 0; this.roll = 0; this.steerA = 0;
    this.nitro = 0.5; this.boosting = false; this.slip = 0; this.speed = 0; this.crash = 0; this.wheelSpin = 0;
    this.radius = 1.9; this._near = [];
    const s = spec;
    this.maxV = s.top / 3.6;                 // km/h -> m/s
    this.acc = s.accel / 26;                 // ≈ 5.5–10 m/s²
    this.gripK = 6.5 * s.grip;
    this.steerMax = 0.52 * (s.steer / 2);
  }
  place(x, z, yaw) { this.pos.set(x, groundHeight(x, z), z); this.vel.set(0, 0, 0); this.yaw = yaw; this.yawRate = 0; this.vy = 0; this.air = 0; this.onGround = true; this.justPlaced = true; }

  /** inp: { throttle 0..1, brake 0..1, steer -1..1, handbrake bool, nitro bool } */
  update(dt, inp) {
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    let vf = this.vel.x * fx + this.vel.z * fz, vl = this.vel.x * rx + this.vel.z * rz;
    const sp = Math.hypot(vf, vl);
    this.boosting = inp.nitro && this.nitro > 0.02 && inp.throttle > 0;
    const maxV = this.maxV * (this.boosting ? 1.22 : 1);
    if (this.onGround) {
      // engine / brake / reverse
      if (inp.throttle > 0) {
        const a = this.acc * (this.boosting ? 1.65 : 1) * Math.max(0, 1 - Math.pow(Math.max(0, vf) / maxV, 4)) + (vf < maxV ? 0.06 * vf * vf * 0.00011 * 9 : 0);
        vf += a * inp.throttle * dt;
      }
      if (inp.brake > 0) { if (vf > 0.5) vf -= 16 * inp.brake * dt; else vf = Math.max(-14, vf - 7 * inp.brake * dt); }
      // rolling + air drag
      vf -= Math.sign(vf) * Math.min(Math.abs(vf), (0.3 + 0.00011 * vf * vf) * dt);
      if (inp.handbrake) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 4.5 * dt);
      // steering: less lock at speed
      const lock = this.steerMax / (1 + Math.abs(vf) * 0.035);
      this.steerA += (inp.steer * lock - this.steerA) * Math.min(1, dt * 10);
      const targetYaw = (vf / 2.7) * Math.tan(this.steerA);
      // lateral grip: handbrake / power-oversteer lowers it, so the tail slides
      const slipAng = Math.atan2(Math.abs(vl), Math.abs(vf) + 0.5);
      let grip = this.gripK;
      const rwd = this.spec.drive !== 'FWD';
      if (inp.handbrake) grip *= 0.16;
      else if (rwd && inp.throttle > 0.5 && slipAng > 0.12 && sp > 10) grip *= this.spec.drive === 'AWD' ? 0.55 : 0.34;
      vl -= vl * Math.min(1, grip * dt);
      // yaw follows steering; in a slide the car keeps rotating (counter-steer to hold it)
      const resp = inp.handbrake ? 7 : slipAng > 0.15 ? 3.2 : 6;
      const extra = inp.handbrake ? inp.steer * Math.min(1, sp / 12) * 1.2 : 0;
      this.yawRate += ((targetYaw + extra) - this.yawRate) * Math.min(1, dt * resp);
      this.slip = slipAng;
    } else {
      this.yawRate *= 1 - Math.min(1, dt * 0.8);
    }
    if (this.boosting) this.nitro = Math.max(0, this.nitro - dt * 0.28);
    // velocity stays in the world frame: the body rotates under it, which is what creates slip angle
    this.vel.x = fx * vf + rx * vl; this.vel.z = fz * vf + rz * vl;
    this.yaw += this.yawRate * dt;
    const nfx = Math.sin(this.yaw), nfz = Math.cos(this.yaw), nrx = Math.cos(this.yaw), nrz = -Math.sin(this.yaw);
    this.speed = Math.hypot(this.vel.x, this.vel.z);

    // move + vertical: ground follow, ramps launch you
    const ox = this.pos.x, oz = this.pos.z;
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    const h = groundHeight(this.pos.x, this.pos.z);
    if (this.onGround) {
      const hPrev = groundHeight(ox, oz);
      const climb = (h - hPrev) / Math.max(dt, 1e-4);
      if (h < hPrev - 0.05 && climb < -2) { this.onGround = false; this.vy = Math.max(this.vy, this.lastClimb || 0); this.air = 0; }
      else { this.pos.y = h; this.vy = 0; this.lastClimb = climb > 0 ? climb : 0; }
    }
    this.landed = 0;
    if (!this.onGround) {
      this.vy -= 22 * dt; this.pos.y += this.vy * dt; this.air += dt;
      if (this.pos.y <= h) { this.landed = Math.min(1, -this.vy / 14); this.pos.y = h; this.vy = 0; this.onGround = true; }
    }

    // collisions with buildings, containers, rails, trees
    this.crash = 0;
    for (const b of nearBoxes(this.pos.x, this.pos.z, this._near)) {
      if (this.pos.y > b.h - 0.1) continue;               // above a curb or a low container stack
      if (b.kind === 'curb') continue;                     // curbs are only 18 cm: drive over them
      const cx = Math.max(b.x0, Math.min(this.pos.x, b.x1)), cz = Math.max(b.z0, Math.min(this.pos.z, b.z1));
      let dx = this.pos.x - cx, dz = this.pos.z - cz; const d = Math.hypot(dx, dz);
      if (d >= this.radius) continue;
      if (d < 1e-4) { dx = this.pos.x - (b.x0 + b.x1) / 2; dz = this.pos.z - (b.z0 + b.z1) / 2; const n = Math.hypot(dx, dz) || 1; dx /= n; dz /= n; } else { dx /= d; dz /= d; }
      const push = this.radius - (d < 1e-4 ? 0 : d);
      this.pos.x += dx * push; this.pos.z += dz * push;
      const vn = this.vel.x * dx + this.vel.z * dz;
      if (vn < 0) {
        this.vel.x -= vn * dx * 1.35; this.vel.z -= vn * dz * 1.35;
        this.vel.multiplyScalar(0.82);
        this.crash = Math.max(this.crash, -vn);
        this.yawRate *= 0.5;
      }
    }
    // world edge
    const lim = 880;
    if (Math.abs(this.pos.x) > lim) { this.pos.x = Math.sign(this.pos.x) * lim; this.vel.x *= -0.3; this.crash = Math.max(this.crash, 6); }
    if (Math.abs(this.pos.z) > lim) { this.pos.z = Math.sign(this.pos.z) * lim; this.vel.z *= -0.3; this.crash = Math.max(this.crash, 6); }

    // body attitude from the ground under the wheels (visual only)
    if (this.onGround) {
      const L = 1.4, W = 0.9;
      const hf = groundHeight(this.pos.x + nfx * L, this.pos.z + nfz * L), hb = groundHeight(this.pos.x - nfx * L, this.pos.z - nfz * L);
      const hr = groundHeight(this.pos.x + nrx * W, this.pos.z + nrz * W), hl = groundHeight(this.pos.x - nrx * W, this.pos.z - nrz * W);
      const tp = Math.atan2(hf - hb, L * 2) , tr = Math.atan2(hr - hl, W * 2);
      this.pitch += (tp - vf * 0 - this.pitch) * Math.min(1, dt * 12);
      this.roll += (tr + THREE.MathUtils.clamp(vl * 0.012, -0.08, 0.08) - this.roll) * Math.min(1, dt * 10);
    } else {
      this.pitch += (THREE.MathUtils.clamp(-this.vy * 0.03, -0.4, 0.4) - this.pitch) * Math.min(1, dt * 2);
    }
    this.wheelSpin += vf * dt / 0.34;
    this.vf = vf; this.vl = vl;
  }

  /** Copy the physics state onto the model. */
  sync(mesh) {
    mesh.root.position.copy(this.pos);
    mesh.root.rotation.set(0, 0, 0); mesh.root.rotateY(this.yaw); mesh.root.rotateX(-this.pitch); mesh.root.rotateZ(this.roll);
    for (const [k, w] of Object.entries(mesh.wheels)) {
      w.pivot.rotation.set(0, k[0] === 'f' ? this.steerA * 0.9 : 0, 0);
      w.mesh.rotation.x = this.wheelSpin;
    }
  }
}

// ── traffic: cars cruising the downtown lanes, turning at random intersections ──
export class Traffic {
  constructor(scene, models, n = 26) {
    this.cars = [];
    const lanes = [];
    for (let r = -CITY; r <= CITY; r += BLOCK) lanes.push(r);
    for (let i = 0; i < n; i++) {
      const src = models[i % models.length];
      const m = makeCarMesh(src, ['#cfd4da', '#22272e', '#8a1c1c', '#1c3f8a', '#e8e3d3', '#4a5a3a'][i % 6]);
      m.root.scale.setScalar(0.98); scene.add(m.root);
      const alongX = i % 2 === 0, line = lanes[(i * 7) % lanes.length], dir = i % 4 < 2 ? 1 : -1;
      const t = -CITY + ((i * 137) % (CITY * 2));
      this.cars.push({ m, alongX, line, dir, t, v: 10 + (i % 5) * 1.6, x: 0, z: 0, yaw: 0, spin: 0, bump: 0 });
    }
  }
  update(dt, player) {
    for (const c of this.cars) {
      if (c.bump > 0) { c.bump -= dt; c.x += c.bx * dt; c.z += c.bz * dt; c.bx *= 0.94; c.bz *= 0.94; }
      else {
        const prev = c.t; c.t += c.v * c.dir * dt;
        // at an intersection maybe turn (stays on the grid)
        const cross = Math.round(c.t / BLOCK) * BLOCK;
        if ((prev - cross) * (c.t - cross) <= 0 && Math.abs(cross) <= CITY && Math.random() < 0.3) {
          const lane = c.line; c.line = cross; c.t = lane; c.alongX = !c.alongX; c.dir = Math.random() < 0.5 ? 1 : -1;
        }
        if (c.t > CITY + 4) { c.t = CITY; c.dir = -1; }
        if (c.t < -CITY - 4) { c.t = -CITY; c.dir = 1; }
        // right-hand traffic: offset to the right of travel direction
        const off = 6.75 * c.dir;
        if (c.alongX) { c.x = c.t; c.z = c.line + off; c.yaw = c.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
        else { c.z = c.t; c.x = c.line - off; c.yaw = c.dir > 0 ? 0 : Math.PI; }
      }
      // bump with the player
      const dx = c.x - player.pos.x, dz = c.z - player.pos.z, d = Math.hypot(dx, dz);
      if (d < 3.4 && player.pos.y < 2) {
        const nx = dx / (d || 1), nz = dz / (d || 1), push = 3.4 - d;
        player.pos.x -= nx * push * 0.6; player.pos.z -= nz * push * 0.6;
        const vn = player.vel.x * nx + player.vel.z * nz;
        if (vn > 0) { player.vel.x -= vn * nx * 1.2; player.vel.z -= vn * nz * 1.2; player.crash = Math.max(player.crash, vn); c.bump = 1.2; c.bx = nx * vn * 0.8; c.bz = nz * vn * 0.8; }
      }
      c.spin += c.v * dt / 0.34;
      c.m.root.position.set(c.x, 0, c.z); c.m.root.rotation.set(0, c.yaw, 0);
      for (const w of Object.values(c.m.wheels)) w.mesh.rotation.x = c.spin;
    }
  }
  setLights(on) { for (const c of this.cars) for (const m of c.m.lights) m.emissiveIntensity = on ? (m.userData.head ? 3 : 2) : (m.userData.head ? 0.4 : 0.5); }
}
