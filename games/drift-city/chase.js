/* Drift City — Hot Pursuit: police cars that hunt the player with the same physics as the player's car.
 * Heat rises over time (more and faster cops). Stay slow next to a cop and the BUSTED meter fills. */
import * as THREE from 'three';
import { Car, makeCarMesh, CARS } from './car.js';

const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

// spawn points: every downtown intersection plus the highway ring
const SPAWNS = [];
for (let ix = -4; ix <= 4; ix++) for (let iz = -4; iz <= 4; iz++) SPAWNS.push([ix * 100, iz * 100]);
for (let k = -7; k <= 7; k++) { SPAWNS.push([k * 100, -713], [k * 100, 713], [-713, k * 100], [713, k * 100]); }

export class Police {
  constructor(scene, model, quality) {
    this.scene = scene; this.model = model;
    this.max = quality === 'high' ? 6 : 4;
    this.cops = []; this.t = 0; this.heat = 1; this.busted = 0; this.nearest = 1e9; this.active = false;
    // shared light-bar parts
    this.geoBar = new THREE.BoxGeometry(0.62, 0.17, 0.3);
    this.matRed = new THREE.MeshBasicMaterial({ color: 0xff2030, toneMapped: false });
    this.matBlue = new THREE.MeshBasicMaterial({ color: 0x2a6bff, toneMapped: false });
    this.matOff = new THREE.MeshBasicMaterial({ color: 0x222831 });
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 1, 32, 32, 31);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    this.glowTex = new THREE.CanvasTexture(c);
  }

  makeCop() {
    const mesh = makeCarMesh(this.model, '#eef1f5');
    const box = new THREE.Box3().setFromObject(mesh.root);
    const roof = box.max.y - mesh.root.position.y;
    // black doors stripe = a simple dark band along the body
    const bar = new THREE.Group(); bar.position.set(0, roof + 0.05, -0.15);
    const red = new THREE.Mesh(this.geoBar, this.matRed); red.position.x = -0.33;
    const blue = new THREE.Mesh(this.geoBar, this.matBlue); blue.position.x = 0.33;
    const gR = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xff2030, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const gB = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0x2a6bff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    gR.position.set(-0.3, 0.1, 0); gB.position.set(0.3, 0.1, 0); gR.scale.setScalar(3.6); gB.scale.setScalar(3.6);
    bar.add(red, blue, gR, gB);
    mesh.root.add(bar);
    this.scene.add(mesh.root);
    return { mesh, red, blue, gR, gB, car: null, stuck: 0, rev: 0, phase: Math.random() * 6 };
  }

  specFor(player) {
    const base = CARS.find((c) => c.id === 'windshift');
    const p = player.spec;
    // always a match for the player's car, a little quicker as heat rises
    return Object.assign({}, base, { id: 'police', top: Math.max(220, p.top * 0.9 + this.heat * 7), accel: Math.max(200, p.accel * 0.95 + this.heat * 6), grip: 1.18, steer: 2.1, drive: 'AWD' });
  }

  spawn(cop, player) {
    const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
    let best = null, bestS = -1e9;
    for (const [x, z] of SPAWNS) {
      const dx = x - player.pos.x, dz = z - player.pos.z, d = Math.hypot(dx, dz);
      if (d < 110 || d > 320) continue;
      const behind = -(dx * fx + dz * fz) / d;   // 1 = straight behind the player
      const s = behind * 60 - Math.abs(d - 170) * 0.4 + Math.random() * 30;
      if (s > bestS) { bestS = s; best = [x, z]; }
    }
    if (!best) best = SPAWNS[(Math.random() * SPAWNS.length) | 0];
    cop.car = new Car(this.specFor(player));
    cop.car.radius = 1.8;
    cop.car.place(best[0], best[1], Math.atan2(player.pos.x - best[0], player.pos.z - best[1]));
    cop.stuck = 0; cop.rev = 0;
    cop.mesh.root.visible = true;
  }

  reset(player) {
    for (const c of this.cops) this.scene.remove(c.mesh.root);
    this.cops = []; this.t = 0; this.heat = 1; this.busted = 0; this.nearest = 1e9; this.active = true;
    this.add(player);
  }

  add(player) { const c = this.makeCop(); this.spawn(c, player); this.cops.push(c); }

  stop() { this.active = false; for (const c of this.cops) this.scene.remove(c.mesh.root); this.cops = []; this.busted = 0; this.nearest = 1e9; }

  ai(cop, player, dt) {
    const c = cop.car, d = Math.hypot(player.pos.x - c.pos.x, player.pos.z - c.pos.z);
    const lead = Math.min(1.1, d / 45);
    const tx = player.pos.x + player.vel.x * lead, tz = player.pos.z + player.vel.z * lead;
    const diff = wrap(Math.atan2(tx - c.pos.x, tz - c.pos.z) - c.yaw);
    if (cop.rev > 0) { cop.rev -= dt; return { throttle: 0, brake: 1, steer: -Math.sign(diff), handbrake: false, nitro: false }; }
    if (c.speed < 2.5) cop.stuck += dt; else cop.stuck = Math.max(0, cop.stuck - dt * 2);
    if (cop.stuck > 1.1) { cop.stuck = 0; cop.rev = 0.9; }
    const sharp = Math.abs(diff);
    return {
      throttle: sharp > 2.2 && c.speed > 14 ? 0.3 : 1,
      brake: sharp > 1.6 && c.speed > 30 ? 0.6 : 0,
      steer: THREE.MathUtils.clamp(diff * 2.4, -1, 1),
      handbrake: sharp > 1.15 && c.speed > 16,
      nitro: d > 70 && sharp < 0.35,
    };
  }

  /** returns true when the player is busted */
  update(dt, player) {
    if (!this.active) return false;
    this.t += dt;
    this.heat = Math.min(this.max, 1 + Math.floor(this.t / 25));
    while (this.cops.length < this.heat) this.add(player);
    let near = 0; this.nearest = 1e9;
    for (const cop of this.cops) {
      const inp = this.ai(cop, player, dt);
      cop.car.nitro = 1;
      const steps = Math.ceil(dt / (1 / 60));
      for (let i = 0; i < steps; i++) cop.car.update(dt / steps, inp);
      const c = cop.car;
      // ramming the player
      let dx = c.pos.x - player.pos.x, dz = c.pos.z - player.pos.z, d = Math.hypot(dx, dz);
      if (d < 3.6 && Math.abs(c.pos.y - player.pos.y) < 2) {
        const nx = dx / (d || 1), nz = dz / (d || 1), push = (3.6 - d) / 2;
        c.pos.x += nx * push; c.pos.z += nz * push; player.pos.x -= nx * push; player.pos.z -= nz * push;
        const rv = (player.vel.x - c.vel.x) * nx + (player.vel.z - c.vel.z) * nz;
        if (rv > 0) {
          player.vel.x -= rv * nx * 0.6; player.vel.z -= rv * nz * 0.6; c.vel.x += rv * nx * 0.6; c.vel.z += rv * nz * 0.6;
          player.crash = Math.max(player.crash, rv * 0.8);
        }
      }
      if (d < 9) near++;
      this.nearest = Math.min(this.nearest, d);
      // lost the player: come back in from somewhere behind them
      if (d > 430) this.spawn(cop, player);
      // light bar
      cop.phase += dt * 7;
      const on = Math.sin(cop.phase) > 0;
      cop.red.material = on ? this.matRed : this.matOff; cop.blue.material = on ? this.matOff : this.matBlue;
      cop.gR.material.opacity = on ? 0.95 : 0.08; cop.gB.material.opacity = on ? 0.08 : 0.95;
      c.sync(cop.mesh);
    }
    // cops don't stack inside each other
    for (let i = 0; i < this.cops.length; i++) for (let j = i + 1; j < this.cops.length; j++) {
      const a = this.cops[i].car, b = this.cops[j].car, dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z, d = Math.hypot(dx, dz);
      if (d < 3.4 && d > 0.01) { const p = (3.4 - d) / 2; a.pos.x += dx / d * p; a.pos.z += dz / d * p; b.pos.x -= dx / d * p; b.pos.z -= dz / d * p; }
    }
    // BUSTED meter: boxed in and slow
    const slow = player.speed < 8;
    if (near && slow) this.busted += dt * (0.32 + 0.14 * near);
    else this.busted -= dt * (player.speed > 20 ? 0.5 : 0.25);
    this.busted = Math.max(0, Math.min(1, this.busted));
    return this.busted >= 1;
  }
}
