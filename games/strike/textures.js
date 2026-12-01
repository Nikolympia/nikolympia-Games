// Procedural PBR-ish textures (color + bump) generated on canvas — no image downloads needed.
import * as THREE from './lib/three.module.min.js';

const SIZE = 512;
let seed = 1;
function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }

// tileable value-noise fbm (every octave wraps exactly at the texture edge)
function makeNoise(s) {
  seed = s;
  const G = 256, grid = new Float32Array(G * G);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();
  const sm = (t) => t * t * (3 - 2 * t);
  function n(x, y, p) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi);
    const x0 = ((xi % p) + p) % p, y0 = ((yi % p) + p) % p, x1 = (x0 + 1) % p, y1 = (y0 + 1) % p;
    const a = grid[y0 * G + x0], b = grid[y0 * G + x1], c = grid[y1 * G + x0], d = grid[y1 * G + x1];
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  }
  return function fbm(x, y, oct = 4, freq = 4) {
    let v = 0, amp = 0.5, norm = 0;
    for (let o = 0; o < oct; o++) {
      const p = Math.min(G, Math.max(1, Math.round(freq * 4)) * (1 << o));
      v += n(x / SIZE * p, y / SIZE * p, p) * amp; norm += amp; amp *= 0.5;
    }
    return v / norm;
  };
}

function canvas() { const c = document.createElement('canvas'); c.width = c.height = SIZE; return c; }

/** Paint per-pixel with fn(x,y) -> [r,g,b]. */
function paint(ctx, fn) {
  const img = ctx.getImageData(0, 0, SIZE, SIZE), d = img.data;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = (y * SIZE + x) * 4, [r, g, b] = fn(x, y, d[i], d[i + 1], d[i + 2]);
    d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

function toTex(c, repeat) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.repeat.set(repeat, repeat);
  return t;
}
function toBump(c) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function brickLayout(ctx, hctx, opts) {
  const { rows, cols, mortar, base, vary, mortarCol, s } = opts;
  const fbm = makeNoise(s);
  const bh = SIZE / rows, bw = SIZE / cols;
  ctx.fillStyle = mortarCol; ctx.fillRect(0, 0, SIZE, SIZE);
  hctx.fillStyle = '#202020'; hctx.fillRect(0, 0, SIZE, SIZE);
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * bw / 2;
    for (let c = -1; c <= cols; c++) {
      const x = c * bw + off, y = r * bh;
      const k = (rand() - 0.5) * vary;
      const [br, bg, bb] = base;
      ctx.fillStyle = `rgb(${br + k * 255 | 0},${bg + k * 230 | 0},${bb + k * 200 | 0})`;
      ctx.fillRect(x + mortar, y + mortar, bw - mortar * 2, bh - mortar * 2);
      const hv = 170 + rand() * 50 | 0;
      hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hctx.fillRect(x + mortar, y + mortar, bw - mortar * 2, bh - mortar * 2);
    }
  }
  // grain + weathering
  paint(ctx, (x, y, r, g, b) => {
    const n = fbm(x, y, 5, 6) - 0.5, grain = (rand() - 0.5) * 18;
    const dirt = Math.max(0, fbm(x + 999, y * 0.6, 3, 2) - 0.55) * 120;
    return [r + n * 50 + grain - dirt, g + n * 45 + grain - dirt * 1.05, b + n * 40 + grain - dirt * 1.1];
  });
  paint(hctx, (x, y, r) => { const v = r + (fbm(x, y, 4, 10) - 0.5) * 70; return [v, v, v]; });
}

const cache = {};
function make(key, fn) { if (!cache[key]) cache[key] = fn(); return cache[key]; }

export const TEX = {
  sandstone: () => make('sandstone', () => {
    const c = canvas(), h = canvas();
    seed = 11; brickLayout(c.getContext('2d'), h.getContext('2d'), { rows: 8, cols: 4, mortar: 3, base: [196, 160, 112], vary: 0.18, mortarCol: '#8c7556', s: 11 });
    return { map: toTex(c), bump: toBump(h), tile: 2.4 };
  }),
  darkBrick: () => make('darkBrick', () => {
    const c = canvas(), h = canvas();
    seed = 21; brickLayout(c.getContext('2d'), h.getContext('2d'), { rows: 16, cols: 6, mortar: 2, base: [150, 82, 60], vary: 0.2, mortarCol: '#5a4a3e', s: 21 });
    return { map: toTex(c), bump: toBump(h), tile: 2.5 };
  }),
  plaster: (tint = [214, 196, 164], k = 'a') => make('plaster' + k, () => {
    const c = canvas(), h = canvas(); const fbm = makeNoise(31 + k.charCodeAt(0));
    const ctx = c.getContext('2d'), hx = h.getContext('2d');
    paint(ctx, (x, y) => {
      const n = fbm(x, y, 5, 3) - 0.5, spot = Math.max(0, fbm(x * 0.5 + 300, y * 0.5, 3, 2) - 0.6) * 150, g = (rand() - 0.5) * 10;
      const streak = Math.max(0, fbm(x * 3, y * 0.15 + 50, 2, 2) - 0.62) * 140;
      return [tint[0] + n * 40 + g - spot - streak * 0.6, tint[1] + n * 38 + g - spot - streak * 0.7, tint[2] + n * 34 + g - spot * 1.1 - streak * 0.8];
    });
    // a few chipped patches showing bricks
    seed = 77;
    for (let i = 0; i < 2; i++) {
      const px = 60 + rand() * (SIZE - 120), py = 60 + rand() * (SIZE - 120), w = 50 + rand() * 50, hh = 30 + rand() * 20;
      ctx.save(); ctx.beginPath();
      for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2, rr = 0.7 + rand() * 0.45; ctx.lineTo(px + Math.cos(a) * w / 2 * rr, py + Math.sin(a) * hh / 2 * rr); }
      ctx.closePath(); ctx.clip();
      ctx.fillStyle = 'rgba(160,112,80,.45)'; ctx.fillRect(px - w, py - hh, w * 2, hh * 2);
      ctx.strokeStyle = 'rgba(90,66,48,.35)'; ctx.lineWidth = 2;
      for (let r = -3; r <= 3; r++) { ctx.beginPath(); ctx.moveTo(px - w, py + r * 9); ctx.lineTo(px + w, py + r * 9); ctx.stroke(); }
      ctx.restore();
    }
    paint(hx, (x, y) => { const v = 140 + (fbm(x, y, 5, 8) - 0.5) * 90; return [v, v, v]; });
    return { map: toTex(c), bump: toBump(h), tile: 3 };
  }),
  concrete: () => make('concrete', () => {
    const c = canvas(), h = canvas(); const fbm = makeNoise(41);
    const ctx = c.getContext('2d');
    paint(ctx, (x, y) => {
      const n = fbm(x, y, 6, 4) - 0.5, g = (rand() - 0.5) * 22, st = Math.max(0, fbm(x + 500, y, 3, 2) - 0.6) * 90;
      const v = 132 + n * 55 + g - st; return [v + 4, v + 2, v - 2];
    });
    ctx.strokeStyle = 'rgba(40,40,40,.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, SIZE / 2); ctx.lineTo(SIZE, SIZE / 2); ctx.moveTo(SIZE / 2, 0); ctx.lineTo(SIZE / 2, SIZE); ctx.stroke();
    ctx.strokeStyle = 'rgba(30,30,30,.4)'; ctx.lineWidth = 1.2; seed = 5;
    for (let i = 0; i < 6; i++) { let x = rand() * SIZE, y = rand() * SIZE; ctx.beginPath(); ctx.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (rand() - 0.5) * 40; y += (rand() - 0.3) * 30; ctx.lineTo(x, y); } ctx.stroke(); }
    paint(h.getContext('2d'), (x, y) => { const v = 128 + (fbm(x, y, 5, 14) - 0.5) * 120; return [v, v, v]; });
    return { map: toTex(c), bump: toBump(h), tile: 4 };
  }),
  sand: () => make('sand', () => {
    const c = canvas(), h = canvas(); const fbm = makeNoise(51);
    const ctx = c.getContext('2d');
    paint(ctx, (x, y) => {
      const n = fbm(x, y, 6, 3) - 0.5, ripple = Math.sin(x / SIZE * Math.PI * 10 + fbm(x, y, 2, 2) * 12) * 6, g = (rand() - 0.5) * 26;
      return [205 + n * 50 + ripple + g, 174 + n * 46 + ripple + g, 128 + n * 40 + ripple * 0.8 + g];
    });
    seed = 9;
    for (let i = 0; i < 260; i++) { const x = rand() * SIZE, y = rand() * SIZE, r = 1 + rand() * 3; const v = 90 + rand() * 80 | 0; ctx.fillStyle = `rgb(${v + 20},${v + 5},${v - 15})`; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.7, rand() * 3, 0, 7); ctx.fill(); }
    paint(h.getContext('2d'), (x, y) => { const v = 128 + Math.sin(x / SIZE * Math.PI * 10 + fbm(x, y, 2, 2) * 12) * 40 + (fbm(x, y, 4, 12) - 0.5) * 60; return [v, v, v]; });
    return { map: toTex(c), bump: toBump(h), tile: 6 };
  }),
  wood: () => make('wood', () => {
    const c = canvas(), h = canvas(); const fbm = makeNoise(61);
    const ctx = c.getContext('2d'), hx = h.getContext('2d');
    paint(ctx, (x, y) => {
      const plank = Math.floor(y / 64), n = fbm(x * 0.15, y * 3 + plank * 50, 4, 6) - 0.5, ring = Math.sin(x * 0.05 + n * 18) * 0.5 + 0.5;
      const base = [150 + plank % 3 * 8, 104 + plank % 2 * 6, 62];
      return [base[0] + n * 60 + ring * 18, base[1] + n * 46 + ring * 12, base[2] + n * 30 + ring * 8];
    });
    hx.fillStyle = '#999'; hx.fillRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = 'rgba(40,25,12,.85)'; hx.fillStyle = '#222';
    for (let i = 0; i <= 8; i++) { ctx.fillRect(0, i * 64 - 2, SIZE, 4); hx.fillRect(0, i * 64 - 2, SIZE, 4); }
    // crate frame + brace
    const fr = 40;
    const frame = (g, col) => {
      g.fillStyle = col; g.fillRect(0, 0, SIZE, fr); g.fillRect(0, SIZE - fr, SIZE, fr); g.fillRect(0, 0, fr, SIZE); g.fillRect(SIZE - fr, 0, fr, SIZE);
      g.save(); g.translate(SIZE / 2, SIZE / 2); g.rotate(Math.PI / 4); g.fillRect(-SIZE * 0.66, -fr / 2, SIZE * 1.32, fr); g.restore();
    };
    frame(ctx, 'rgba(120,80,45,.92)'); frame(hx, '#e0e0e0');
    ctx.fillStyle = '#3b3b3b'; seed = 3;
    for (const [x, y] of [[20, 20], [SIZE - 20, 20], [20, SIZE - 20], [SIZE - 20, SIZE - 20]]) { ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill(); }
    paint(ctx, (x, y, r, g, b) => { const n = (fbm(x, y, 3, 20) - 0.5) * 30; return [r + n, g + n, b + n]; });
    return { map: toTex(c), bump: toBump(h), tile: 1 };
  }),
  metal: () => make('metal', () => {
    const c = canvas(), h = canvas(); const fbm = makeNoise(71);
    paint(c.getContext('2d'), (x, y) => {
      const corr = Math.sin(x / SIZE * Math.PI * 24) * 0.5 + 0.5, n = fbm(x, y, 5, 4) - 0.5;
      const rust = Math.min(0.7, Math.max(0, fbm(x + 77, y + 13, 4, 2) - 0.6) * 2.2);
      const streak = Math.max(0, fbm(x * 2, y * 0.25 + 9, 2, 2) - 0.6) * 0.8;
      const v = 128 + corr * 48 + n * 36, r = Math.min(0.8, rust + streak * 0.4);
      return [v * (1 - r) + 128 * r, v * (1 - r) + 92 * r, v * (1 - r) + 62 * r + 6];
    });
    paint(h.getContext('2d'), (x) => { const v = 60 + (Math.sin(x / SIZE * Math.PI * 24) * 0.5 + 0.5) * 160; return [v, v, v]; });
    return { map: toTex(c), bump: toBump(h), tile: 3 };
  }),
  roof: () => make('roof', () => {
    const c = canvas(), h = canvas(); const fbm = makeNoise(81);
    const ctx = c.getContext('2d'), hx = h.getContext('2d');
    for (let r = 0; r < 12; r++) for (let k = -1; k < 9; k++) {
      const x = k * 64 + (r % 2) * 32, y = r * 44;
      const v = (rand() - 0.5) * 30;
      const gr = ctx.createLinearGradient(0, y, 0, y + 48); gr.addColorStop(0, `rgb(${190 + v},${90 + v * 0.5},${60})`); gr.addColorStop(1, `rgb(${120 + v},${50 + v * 0.4},${35})`);
      ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(x + 32, y + 24, 31, 26, 0, 0, Math.PI); ctx.fill(); ctx.fillRect(x + 1, y, 62, 24);
      const hg = hx.createLinearGradient(0, y, 0, y + 48); hg.addColorStop(0, '#fff'); hg.addColorStop(1, '#333');
      hx.fillStyle = hg; hx.fillRect(x + 1, y, 62, 46);
    }
    paint(ctx, (x, y, r, g, b) => { const n = (fbm(x, y, 4, 6) - 0.5) * 40; return [r + n, g + n * 0.8, b + n * 0.6]; });
    return { map: toTex(c), bump: toBump(h), tile: 2.5 };
  }),
  tiles: () => make('tiles', () => {
    const c = canvas(), h = canvas(); const fbm = makeNoise(91);
    const ctx = c.getContext('2d'), hx = h.getContext('2d');
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const alt = (x + y) % 2, v = (rand() - 0.5) * 16;
      ctx.fillStyle = alt ? `rgb(${172 + v},${150 + v},${118 + v})` : `rgb(${120 + v},${84 + v},${60 + v})`;
      ctx.fillRect(x * 64 + 2, y * 64 + 2, 60, 60);
      hx.fillStyle = '#ccc'; hx.fillRect(x * 64 + 2, y * 64 + 2, 60, 60);
    }
    paint(ctx, (x, y, r, g, b) => { if (r < 40 && g < 40) return [70, 62, 52]; const n = (fbm(x, y, 5, 8) - 0.5) * 34; return [r + n, g + n, b + n]; });
    return { map: toTex(c), bump: toBump(h), tile: 3 };
  }),
  awning: (col = [190, 40, 40], k = 'r') => make('awn' + k, () => {
    const c = canvas(); const fbm = makeNoise(101);
    paint(c.getContext('2d'), (x, y) => {
      const stripe = Math.floor(x / 64) % 2, n = (fbm(x, y, 4, 8) - 0.5) * 30;
      return stripe ? [col[0] + n, col[1] + n, col[2] + n] : [235 + n, 226 + n, 206 + n];
    });
    return { map: toTex(c), bump: null, tile: 2 };
  }),
  sandbag: () => make('sandbag', () => {
    const c = canvas(), h = canvas(); const fbm = makeNoise(111);
    const ctx = c.getContext('2d'), hx = h.getContext('2d');
    ctx.fillStyle = '#5c5040'; ctx.fillRect(0, 0, SIZE, SIZE); hx.fillStyle = '#000'; hx.fillRect(0, 0, SIZE, SIZE);
    for (let r = 0; r < 4; r++) for (let k = -1; k < 3; k++) {
      const x = k * 256 + (r % 2) * 128, y = r * 128;
      ctx.fillStyle = '#a89676'; ctx.beginPath(); ctx.ellipse(x + 128, y + 64, 124, 60, 0, 0, 7); ctx.fill();
      const g = hx.createRadialGradient(x + 128, y + 54, 10, x + 128, y + 64, 124); g.addColorStop(0, '#fff'); g.addColorStop(1, '#222');
      hx.fillStyle = g; hx.beginPath(); hx.ellipse(x + 128, y + 64, 124, 60, 0, 0, 7); hx.fill();
    }
    paint(ctx, (x, y, r, g, b) => { const n = (fbm(x, y, 5, 16) - 0.5) * 40 + ((x + y) % 6 < 2 ? -8 : 0); return [r + n, g + n, b + n]; });
    return { map: toTex(c), bump: toBump(h), tile: 1.5 };
  }),
  door: () => make('door', () => {
    const c = canvas(); const ctx = c.getContext('2d'); const fbm = makeNoise(121);
    paint(ctx, (x, y) => { const n = fbm(x * 0.2, y * 2, 4, 6) - 0.5; return [92 + n * 50, 58 + n * 36, 34 + n * 20]; });
    ctx.strokeStyle = 'rgba(20,12,6,.7)'; ctx.lineWidth = 8;
    for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(i * SIZE / 5, 0); ctx.lineTo(i * SIZE / 5, SIZE); ctx.stroke(); }
    ctx.fillStyle = '#2b2b2b'; ctx.fillRect(0, 80, SIZE, 24); ctx.fillRect(0, SIZE - 110, SIZE, 24);
    return { map: toTex(c), bump: null, tile: 1 };
  }),
};

const matCache = {};
/** MeshStandardMaterial for a texture key. */
export function mat(key, opts = {}) {
  const id = key + JSON.stringify(opts);
  if (matCache[id]) return matCache[id];
  const t = typeof TEX[key] === 'function' ? (opts.args ? TEX[key](...opts.args) : TEX[key]()) : null;
  const m = new THREE.MeshStandardMaterial({
    map: t ? t.map : null,
    bumpMap: t && t.bump ? t.bump : null,
    bumpScale: opts.bumpScale != null ? opts.bumpScale : 2.2,
    roughness: opts.roughness != null ? opts.roughness : 0.92,
    metalness: opts.metalness || 0,
    color: opts.color != null ? opts.color : 0xffffff,
    side: opts.side || THREE.FrontSide,
  });
  m.userData.tile = t ? t.tile : 1;
  matCache[id] = m;
  return m;
}
