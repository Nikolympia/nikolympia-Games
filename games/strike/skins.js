// Outfits, weapon skins, coins and the player's Strike profile (saved locally).
import * as THREE from 'three';

export const OUTFITS = [
  { id: 'standard', name: 'Desert Ranger', price: 0, body: 0xffffff, visor: 0xffffff },
  { id: 'urban', name: 'Urban Ops', price: 300, body: 0x9aa3ad, visor: 0x7dd3fc, visorMetal: 0.8 },
  { id: 'woodland', name: 'Woodland', price: 300, body: 0x8fa36a, visor: 0xd9f99d, visorMetal: 0.6 },
  { id: 'arctic', name: 'Arctic', price: 500, body: 0xf1f5f9, visor: 0x93c5fd, visorMetal: 0.9 },
  { id: 'midnight', name: 'Midnight', price: 600, body: 0x464f7a, visor: 0x22d3ee, visorGlow: 0x0891b2 },
  { id: 'crimson', name: 'Crimson', price: 800, body: 0xc0504d, visor: 0x111111, visorMetal: 1 },
  { id: 'shadow', name: 'Shadow', price: 1200, body: 0x333333, visor: 0xef4444, visorGlow: 0xb91c1c },
  { id: 'gold', name: 'Gold Elite', price: 2000, body: 0xffd57a, visor: 0xfbbf24, visorMetal: 1, visorGlow: 0x7c5800 },
  { id: 'neon', name: 'Neon Phantom', price: 3000, body: 0x7c3aed, visor: 0xf0abfc, visorGlow: 0xd946ef, glow: 0x1e0a3c },
];

export const WEAPON_SKINS = [
  { id: 'factory', name: 'Factory', price: 0 },
  { id: 'woodland', name: 'Woodland Camo', price: 250 },
  { id: 'desert', name: 'Desert Camo', price: 250 },
  { id: 'arctic', name: 'Arctic Camo', price: 400 },
  { id: 'tiger', name: 'Tiger Stripe', price: 600 },
  { id: 'carbon', name: 'Carbon Fiber', price: 700 },
  { id: 'crimson', name: 'Crimson Web', price: 900 },
  { id: 'ocean', name: 'Deep Ocean', price: 900 },
  { id: 'dragon', name: 'Dragon Scale', price: 1500 },
  { id: 'neon', name: 'Neon Circuit', price: 2000 },
  { id: 'gold', name: 'Solid Gold', price: 3500 },
];

// ─── Profile ───
const KEY = 'nk_strike_profile';
export function profile() {
  let p = {};
  try { p = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
  p.coins = p.coins != null ? p.coins : 250;
  p.outfits = p.outfits || ['standard']; p.skins = p.skins || ['factory'];
  p.outfit = p.outfit || 'standard'; p.skin = p.skin || 'factory';
  p.stats = Object.assign({ kills: 0, deaths: 0, wins: 0, matches: 0, hs: 0, shots: 0, hits: 0, bestStreak: 0 }, p.stats || {});
  return p;
}
export function saveProfile(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {} }
export function buy(kind, id) {
  const p = profile(); const list = kind === 'outfit' ? OUTFITS : WEAPON_SKINS; const item = list.find((x) => x.id === id);
  const owned = kind === 'outfit' ? p.outfits : p.skins;
  if (!item) return { ok: false, msg: 'Unknown item' };
  if (owned.includes(id)) { if (kind === 'outfit') p.outfit = id; else p.skin = id; saveProfile(p); return { ok: true, equipped: true }; }
  if (p.coins < item.price) return { ok: false, msg: `Need ${item.price - p.coins} more coins` };
  p.coins -= item.price; owned.push(id); if (kind === 'outfit') p.outfit = id; else p.skin = id;
  saveProfile(p); return { ok: true, bought: true };
}
// Coins and owned items live on the score server; the local profile is a display copy.
export function applyWallet(d) {
  if (!d || typeof d.coins !== 'number') return false;
  const p = profile(); p.coins = d.coins;
  const items = Array.isArray(d.items) ? d.items : [];
  p.outfits = ['standard', ...items.filter((x) => x.startsWith('o:')).map((x) => x.slice(2))].filter((v, i, a) => a.indexOf(v) === i);
  p.skins = ['factory', ...items.filter((x) => x.startsWith('s:')).map((x) => x.slice(2))].filter((v, i, a) => a.indexOf(v) === i);
  if (!p.outfits.includes(p.outfit)) p.outfit = 'standard';
  if (!p.skins.includes(p.skin)) p.skin = 'factory';
  saveProfile(p); return true;
}
export async function syncWallet() {
  if (!window.NKWallet) return null;
  const extra = {};
  if (!localStorage.getItem('nk_strike_legacy_sent')) { const p = profile(); extra.legacy = { coins: p.coins, data: [...p.outfits.map((x) => 'o:' + x), ...p.skins.map((x) => 's:' + x)] }; }
  const d = await window.NKWallet.call('strike', 'wallet', extra);
  if (d && d.ok) { localStorage.setItem('nk_strike_legacy_sent', '1'); applyWallet(d); }
  return d;
}
/** Equip an owned item locally, or buy it on the server. */
export async function buyOnServer(kind, id) {
  const p = profile(); const list = kind === 'outfit' ? OUTFITS : WEAPON_SKINS; const item = list.find((x) => x.id === id);
  if (!item) return { ok: false, msg: 'Unknown item' };
  const owned = kind === 'outfit' ? p.outfits : p.skins;
  if (owned.includes(id)) { if (kind === 'outfit') p.outfit = id; else p.skin = id; saveProfile(p); return { ok: true, equipped: true }; }
  if (p.coins < item.price) return { ok: false, msg: `Need ${item.price - p.coins} more coins` };
  if (!window.NKWallet) return { ok: false, msg: 'The shop needs a connection.' };
  const d = await window.NKWallet.call('strike', 'buy', { id: (kind === 'outfit' ? 'o:' : 's:') + id });
  applyWallet(d);
  if (!d || !d.ok) return { ok: false, msg: d && d.error === 'not enough coins' ? 'Not enough coins' : 'Could not reach the server' };
  const p2 = profile(); if (kind === 'outfit') p2.outfit = id; else p2.skin = id; saveProfile(p2);
  return { ok: true, bought: true };
}
export function outfitById(id) { return OUTFITS.find((o) => o.id === id) || OUTFITS[0]; }

// ─── Weapon skin textures (generated once each) ───
const texCache = {};
function rand(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
function camo(g, S, cols, r, blobs = 70, size = 26) {
  g.fillStyle = cols[0]; g.fillRect(0, 0, S, S);
  for (let layer = 1; layer < cols.length; layer++) {
    g.fillStyle = cols[layer];
    for (let i = 0; i < blobs; i++) {
      const x = r() * S, y = r() * S, w = size * (0.5 + r()), h = size * (0.4 + r() * 0.8);
      for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
        g.beginPath();
        for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2, rr = 0.6 + r() * 0.5; g.lineTo(x + ox + Math.cos(a) * w * rr, y + oy + Math.sin(a) * h * rr); }
        g.closePath(); g.fill();
      }
    }
  }
}
export function skinTexture(id) {
  if (id === 'factory' || !id) return null;
  if (texCache[id]) return texCache[id];
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); const r = rand(id.length * 977 + 13);
  if (id === 'woodland') camo(g, S, ['#4b5d34', '#2f3b22', '#7a6a43', '#1c2414'], r);
  else if (id === 'desert') camo(g, S, ['#c9a874', '#a6824f', '#e3cfa1', '#7d6440'], r);
  else if (id === 'arctic') camo(g, S, ['#e8edf2', '#b8c4cf', '#8796a5', '#f8fafc'], r, 60, 22);
  else if (id === 'tiger') {
    g.fillStyle = '#e07a1f'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#111';
    for (let i = 0; i < 22; i++) { const y = r() * S, th = 4 + r() * 9; g.beginPath(); g.moveTo(-10, y); for (let x = 0; x <= S + 10; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + i) * 10 + (r() - 0.5) * 6); for (let x = S + 10; x >= -10; x -= 16) g.lineTo(x, y + th + Math.sin(x * 0.05 + i) * 10 * 0.8); g.closePath(); g.fill(); }
  } else if (id === 'carbon') {
    for (let y = 0; y < S; y += 8) for (let x = 0; x < S; x += 8) { const a = ((x + y) / 8) % 2; const gr = g.createLinearGradient(x, y, x + 8, y + 8); gr.addColorStop(0, a ? '#2a2d31' : '#15171a'); gr.addColorStop(1, a ? '#15171a' : '#2a2d31'); g.fillStyle = gr; g.fillRect(x, y, 8, 8); }
  } else if (id === 'crimson') {
    g.fillStyle = '#7f1d1d'; g.fillRect(0, 0, S, S);
    g.strokeStyle = '#111'; g.lineWidth = 2;
    for (let k = 0; k < 4; k++) { const cx = r() * S, cy = r() * S; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 140, cy + Math.sin(a) * 140); g.stroke(); } for (let rr = 15; rr < 140; rr += 18) { g.beginPath(); for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI * 2; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.stroke(); } }
  } else if (id === 'ocean') {
    const gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, '#0c4a6e'); gr.addColorStop(1, '#0369a1'); g.fillStyle = gr; g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(186,230,253,.55)'; g.lineWidth = 3;
    for (let y = -10; y < S + 20; y += 18) { g.beginPath(); for (let x = 0; x <= S; x += 4) g.lineTo(x, y + Math.sin(x / S * Math.PI * 4 + y) * 6); g.stroke(); }
  } else if (id === 'dragon') {
    const gr = g.createLinearGradient(0, 0, S, S); gr.addColorStop(0, '#7f1d1d'); gr.addColorStop(0.5, '#ea580c'); gr.addColorStop(1, '#facc15'); g.fillStyle = gr; g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(40,10,0,.6)'; g.lineWidth = 2;
    for (let y = 0; y < S + 16; y += 16) for (let x = (y / 16 % 2) * 12; x < S + 24; x += 24) { g.beginPath(); g.arc(x, y, 12, 0, Math.PI); g.stroke(); }
  } else if (id === 'neon') {
    g.fillStyle = '#0b0b16'; g.fillRect(0, 0, S, S);
    const cols = ['#22d3ee', '#e879f9', '#a3e635'];
    g.lineWidth = 2;
    for (let i = 0; i < 26; i++) { g.strokeStyle = cols[i % 3]; let x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { if (r() < 0.5) x += (r() < 0.5 ? -1 : 1) * 30; else y += (r() < 0.5 ? -1 : 1) * 30; g.lineTo(x, y); } g.stroke(); g.fillStyle = cols[i % 3]; g.fillRect(x - 3, y - 3, 6, 6); }
  } else if (id === 'gold') {
    const gr = g.createLinearGradient(0, 0, S, S); gr.addColorStop(0, '#fde68a'); gr.addColorStop(0.5, '#d4a017'); gr.addColorStop(1, '#fef3c7'); g.fillStyle = gr; g.fillRect(0, 0, S, S);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  texCache[id] = t; return t;
}
const skinMats = {};
export function skinMaterial(id) {
  if (!id || id === 'factory') return null;
  if (skinMats[id]) return skinMats[id];
  const m = new THREE.MeshStandardMaterial({ map: skinTexture(id), roughness: id === 'gold' ? 0.22 : id === 'carbon' ? 0.35 : 0.55, metalness: id === 'gold' ? 1 : id === 'carbon' ? 0.4 : 0.2 });
  if (id === 'neon') { m.emissiveMap = skinTexture(id); m.emissive = new THREE.Color(0xffffff); m.emissiveIntensity = 0.9; }
  return (skinMats[id] = m);
}
