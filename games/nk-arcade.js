/**
 * Nikolympia Arcade engine — shared shell for every game in /games/.
 *
 * Gives each game: responsive canvas, menu / pause / game-over screens,
 * global Firestore leaderboard (<id>_leaderboard), local best, achievements,
 * site-wide XP + player level, synth sound effects, particles, loop helper.
 *
 * Usage (in a game's game.js):
 *   const A = NKArcade.create({ id, collection, title, tagline, width, height, ... });
 *   A.run(update, render); A.onStart = () => {...}; A.gameOver({ score, seconds, text, stats });
 */
(function (global) {
  'use strict';

  // ─── Catalog (shared with hub for daily featured game) ───────────────────
  const CATALOG = [
    'neon-serpent', 'stack-storm', 'shatter-break', 'astro-rampage',
    'pulse-runner', 'fusion-2048', 'last-bastion', 'crypt-delver',
  ];
  // Every game on the site, for the "Play next" suggestions at game over.
  const SITE_GAMES = {
    'drift-city': ['Drift City', '/games/drift-city/', 'action'], 'road-hopper': ['Road Hopper', '/games/road-hopper/', 'arcade'], 'sky-stacker': ['Sky Stacker', '/games/sky-stacker/', 'arcade'], 'helix-drop': ['Helix Drop', '/games/helix-drop/', 'arcade'], 'neon-slope': ['Neon Slope', '/games/neon-slope/', 'arcade'], 'hoop-flick': ['Hoop Flick', '/games/hoop-flick/', 'arcade'], 'neon-serpent': ['Neon Serpent', '/games/neon-serpent/', 'arcade'], 'stack-storm': ['Stack Storm', '/games/stack-storm/', 'puzzle'],
    'shatter-break': ['Shatter Break', '/games/shatter-break/', 'arcade'], 'astro-rampage': ['Astro Rampage', '/games/astro-rampage/', 'action'],
    'pulse-runner': ['Pulse Runner', '/games/pulse-runner/', 'arcade'], 'fusion-2048': ['Fusion 2048', '/games/fusion-2048/', 'puzzle'],
    'last-bastion': ['Last Bastion', '/games/last-bastion/', 'strategy'], 'crypt-delver': ['Crypt Delver', '/games/crypt-delver/', 'strategy'],
    'void-survivors': ['Void Survivors', '/game.html', 'action'], 'up-or-lose': ['Up or Lose', '/up-or-lose.html', 'arcade'],
    'survival-danmaku': ['Survival Danmaku', '/bullet-hell/', 'action'], 'nikolympia-strike': ['Nikolympia Strike', '/games/strike/', 'action'],
    'ascension-protocol': ['Ascension Protocol', '/ascension.html', 'strategy'],
  };
  function todayKey() { return new Date().toISOString().slice(0, 10); }
  function dailyFeatured() {
    const d = todayKey();
    let h = 0;
    for (let i = 0; i < d.length; i++) h = (h * 31 + d.charCodeAt(i)) >>> 0;
    const cat = d >= '2026-12-11' ? CATALOG.concat(['drift-city', 'road-hopper']) : CATALOG;   // newer games join the daily rotation from Dec 11
    return cat[h % cat.length];
  }

  // ─── Storage helpers ─────────────────────────────────────────────────────
  function lsGet(k, def) {
    try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (_) { return def; }
  }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} }

  function getProfile() {
    const p = lsGet('nk_profile', null) || {};
    p.xp = Math.max(0, Number(p.xp) || 0);
    p.plays = Math.max(0, Number(p.plays) || 0);
    p.seconds = Math.max(0, Number(p.seconds) || 0);
    p.games = p.games && typeof p.games === 'object' ? p.games : {};
    return p;
  }
  function levelFromXp(xp) { return Math.floor(Math.sqrt(xp / 60)) + 1; }
  function xpForLevel(lv) { return (lv - 1) * (lv - 1) * 60; }

  function getPlayerName() {
    let n = lsGet('nk_player_name', '');
    if (!n) {
      try {
        n = localStorage.getItem('uol_name') || localStorage.getItem('danmaku_player_name') || '';
      } catch (_) {}
    }
    return sanitizeName(n);
  }
  function sanitizeName(n) {
    return String(n || '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 16);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ─── Sound (tiny WebAudio synth, no assets) ──────────────────────────────
  let actx = null;
  let muted = !!lsGet('nk_muted', false);
  function audio() {
    if (!actx) {
      const C = global.AudioContext || global.webkitAudioContext;
      if (!C) return null;
      try { actx = new C(); } catch (_) { return null; }
    }
    if (actx.state === 'suspended') actx.resume().catch(() => {});
    return actx;
  }
  function tone(freq, dur, type, vol, slideTo, delay) {
    const a = audio();
    if (!a || muted) return;
    const t0 = a.currentTime + (delay || 0);
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.08, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(a.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(dur, vol, delay) {
    const a = audio();
    if (!a || muted) return;
    const t0 = a.currentTime + (delay || 0);
    const len = Math.floor(a.sampleRate * dur);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = a.createBufferSource();
    const g = a.createGain();
    const f = a.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 1400;
    s.buffer = buf;
    g.gain.value = vol || 0.15;
    s.connect(f); f.connect(g); g.connect(a.destination);
    s.start(t0);
  }
  const SFX = {
    click: () => tone(660, 0.05, 'square', 0.05),
    select: () => { tone(520, 0.06, 'square', 0.05); tone(780, 0.08, 'square', 0.05, null, 0.05); },
    coin: () => { tone(988, 0.06, 'square', 0.06); tone(1319, 0.12, 'square', 0.06, null, 0.06); },
    eat: () => tone(440, 0.08, 'triangle', 0.09, 880),
    jump: () => tone(300, 0.14, 'square', 0.06, 640),
    shoot: () => tone(880, 0.07, 'sawtooth', 0.04, 220),
    laser: () => tone(1400, 0.1, 'sawtooth', 0.04, 300),
    hit: () => { tone(180, 0.1, 'square', 0.08, 90); noise(0.08, 0.08); },
    bounce: () => tone(520, 0.04, 'triangle', 0.08),
    brick: () => tone(700 + Math.random() * 300, 0.05, 'square', 0.05),
    explode: () => { noise(0.35, 0.22); tone(120, 0.3, 'sawtooth', 0.06, 40); },
    power: () => { tone(440, 0.08, 'triangle', 0.08); tone(660, 0.08, 'triangle', 0.08, null, 0.07); tone(880, 0.14, 'triangle', 0.08, null, 0.14); },
    line: () => { tone(523, 0.08, 'square', 0.06); tone(659, 0.08, 'square', 0.06, null, 0.06); tone(784, 0.14, 'square', 0.06, null, 0.12); },
    merge: () => tone(330, 0.09, 'triangle', 0.08, 660),
    step: () => tone(200, 0.03, 'triangle', 0.04),
    hurt: () => { tone(240, 0.18, 'sawtooth', 0.08, 80); },
    lose: () => { tone(440, 0.18, 'square', 0.07, 330); tone(330, 0.18, 'square', 0.07, 220, 0.18); tone(220, 0.4, 'square', 0.07, 110, 0.36); },
    win: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.14, 'square', 0.06, null, i * 0.1)); },
    levelup: () => { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12, 'triangle', 0.08, null, i * 0.07)); },
    ach: () => { tone(784, 0.1, 'triangle', 0.08); tone(1175, 0.22, 'triangle', 0.08, null, 0.09); },
  };

  // ─── Art helpers (cached sprites — far cheaper than ctx.shadowBlur) ─────
  const glowCache = new Map();
  function glowSprite(color, size) {
    size = size || 64;
    const key = color + '|' + size;
    let c = glowCache.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gr.addColorStop(0, color);
    gr.addColorStop(0.25, color);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 1;
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
    glowCache.set(key, c);
    return c;
  }
  /** Soft additive light at (x,y) with radius r. */
  function glow(ctx, x, y, r, color, alpha) {
    const prevA = ctx.globalAlpha, prevC = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (alpha == null ? 0.6 : alpha) * prevA;
    ctx.drawImage(glowSprite(color, 128), x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = prevA; ctx.globalCompositeOperation = prevC;
  }
  const spriteCache = new Map();
  /** Generic offscreen sprite cache: draw(ctx, w, h) once, reuse forever. */
  function sprite(key, w, h, draw, res) {
    res = res || 2;
    let c = spriteCache.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = Math.ceil(w * res); c.height = Math.ceil(h * res);
    const g = c.getContext('2d');
    g.scale(res, res);
    draw(g, w, h);
    c.w = w; c.h = h;
    spriteCache.set(key, c);
    return c;
  }
  /** Pixel-art sprite from rows of characters + palette {char: color}. */
  function pixelSprite(key, rows, pal, px) {
    px = px || 2;
    return sprite('px:' + key + px, rows[0].length * px, rows.length * px, (g) => {
      rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const col = pal[r[x]]; if (col) { g.fillStyle = col; g.fillRect(x * px, y * px, px, px); } } });
    }, 1);
  }
  /** Seeded value noise texture (for stone, grass, metal). */
  function noiseTexture(key, w, h, base, vary, seed, scaleN) {
    return sprite('nz:' + key, w, h, (g) => {
      const r = rng(seed || 7);
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      const n = Math.floor(w * h / (scaleN || 6));
      for (let i = 0; i < n; i++) {
        const v = (r() - 0.5) * vary;
        g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
        const s = 1 + r() * 2.5;
        g.fillRect(r() * w, r() * h, s, s);
      }
    }, 1);
  }
  function vignette(ctx, W, H, strength) {
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${strength == null ? 0.55 : strength})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  function shade(hex, amt) {
    let c = hex.replace('#', '');
    if (c.length === 3) c = c.split('').map((x) => x + x).join('');
    const n = parseInt(c, 16);
    let r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255;
    const f = (v) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
    return `rgb(${f(r)},${f(gg)},${f(b)})`;
  }

  // ─── Particles / floaters / shake helpers ────────────────────────────────
  class Particles {
    constructor(max) { this.list = []; this.max = max || 600; }
    emit(x, y, o) {
      o = o || {};
      const n = o.n || 12;
      for (let i = 0; i < n; i++) {
        if (this.list.length >= this.max) this.list.shift();
        const a = o.angle != null ? o.angle + (Math.random() - 0.5) * (o.spread || Math.PI * 2) : Math.random() * Math.PI * 2;
        const sp = (o.speed || 120) * (0.35 + Math.random() * 0.75);
        const life = (o.life || 0.6) * (0.6 + Math.random() * 0.6);
        this.list.push({
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, max: life,
          size: (o.size || 3) * (0.6 + Math.random() * 0.8),
          color: Array.isArray(o.color) ? o.color[(Math.random() * o.color.length) | 0] : (o.color || '#fff'),
          g: o.gravity || 0, drag: o.drag == null ? 0.9 : o.drag, glow: !!o.glow,
        });
      }
    }
    update(dt) {
      const L = this.list;
      for (let i = L.length - 1; i >= 0; i--) {
        const p = L[i];
        p.life -= dt;
        if (p.life <= 0) { L.splice(i, 1); continue; }
        p.vy += p.g * dt;
        const k = Math.pow(p.drag, dt * 10);
        p.vx *= k; p.vy *= k;
        p.x += p.vx * dt; p.y += p.vy * dt;
      }
    }
    draw(ctx) {
      const prev = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = 'lighter';
      for (const p of this.list) {
        const a = Math.max(0, p.life / p.max);
        const s = p.size * (0.4 + a * 0.6);
        ctx.globalAlpha = a * 0.55;
        ctx.drawImage(glowSprite(p.color), p.x - s * 2, p.y - s * 2, s * 4, s * 4);
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = prev;
    }
    clear() { this.list.length = 0; }
  }

  class Floaters {
    constructor() { this.list = []; }
    add(x, y, text, color, size) { this.list.push({ x, y, text, color: color || '#fff', size: size || 16, life: 1 }); }
    update(dt) {
      for (let i = this.list.length - 1; i >= 0; i--) {
        const f = this.list[i];
        f.life -= dt; f.y -= 40 * dt;
        if (f.life <= 0) this.list.splice(i, 1);
      }
    }
    draw(ctx) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const f of this.list) {
        ctx.globalAlpha = Math.min(1, f.life * 2);
        ctx.font = `800 ${f.size}px system-ui,Segoe UI,sans-serif`;
        ctx.fillStyle = 'rgba(0,0,0,.55)';
        ctx.fillText(f.text, f.x + 1.5, f.y + 1.5);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.globalAlpha = 1;
    }
    clear() { this.list.length = 0; }
  }

  function rng(seed) {
    let s = seed >>> 0 || 1;
    return function () {
      s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }


  // ─── Main factory ────────────────────────────────────────────────────────
  function create(cfg) {
    const id = cfg.id;
    const W = cfg.width || 800;
    const H = cfg.height || 600;
    const unit = cfg.unit || ((s) => Number(s).toLocaleString() + ' pts');
    const achDefs = cfg.achievements || [];
    const bestKey = 'nk_best_' + id;
    const subKey = 'nk_sub_' + id;

    const A = {
      id, W, H, cfg,
      state: 'menu',
      mode: cfg.modes && cfg.modes.length ? (lsGet('nk_mode_' + id, cfg.modes[0].id)) : null,
      keys: Object.create(null),
      pressed: Object.create(null),
      time: 0,
      shakeAmt: 0,
      particles: new Particles(cfg.maxParticles || 700),
      floaters: new Floaters(),
      rng,
      sfx: (n) => { if (SFX[n]) { try { SFX[n](); } catch (_) {} } },
      onStart: null, onPause: null, onResume: null, onMenu: null,
      lbRows: [],
    };
    if (A.mode && !cfg.modes.find((m) => m.id === A.mode)) A.mode = cfg.modes[0].id;

    // ── DOM ──
    const root = document.getElementById('nk-root') || document.body.appendChild(document.createElement('div'));
    root.id = 'nk-root';
    root.style.setProperty('--nk-accent', cfg.accent || '#2ec4b6');
    root.style.setProperty('--nk-accent2', cfg.accent2 || '#f4a261');
    const featured = dailyFeatured() === id;
    root.innerHTML = `
      <header class="nk-top">
        <a class="nk-back" href="${cfg.hubHref || '../../index.html'}" title="Back to the hub">&#8592; <span>Hub</span></a>
        <div class="nk-top-title">${esc(cfg.title)}${featured ? ' <span class="nk-featured" title="Daily featured game: 2× XP">2× XP today</span>' : ''}</div>
        <div class="nk-top-hud" id="nk-hud"></div>
        <div class="nk-top-actions">
          <span class="nk-lv" id="nk-lv" title="Your Nikolympia level"></span>
          <button class="nk-icon-btn" id="nk-fs" title="Fullscreen (F11)" aria-label="Fullscreen">&#x26F6;</button>
          <button class="nk-icon-btn" id="nk-mute" title="Sound (M)"></button>
          <button class="nk-icon-btn" id="nk-pause-btn" title="Pause (P / Esc)">&#10074;&#10074;</button>
        </div>
      </header>
      <main class="nk-stage" id="nk-stage">
        <canvas id="nk-canvas" aria-label="${esc(cfg.title)}"></canvas>
        <div class="nk-touch" id="nk-touch"></div>
        <section class="nk-overlay nk-menu" id="nk-menu">
          <div class="nk-card nk-card-wide">
            <div class="nk-menu-head">
              <div>
                <h1 class="nk-title">${esc(cfg.title)}</h1>
                <p class="nk-tagline">${esc(cfg.tagline || '')}</p>
              </div>
              <div class="nk-best-box"><span>Your best</span><strong id="nk-menu-best">—</strong><em id="nk-menu-plays"></em></div>
            </div>
            <div class="nk-menu-grid">
              <div class="nk-menu-left">
                <label class="nk-label" for="nk-name">Leaderboard name</label>
                <input class="nk-input" id="nk-name" maxlength="16" placeholder="Player" autocomplete="nickname">
                <div class="nk-modes" id="nk-modes"></div>
                <div id="nk-menu-extra"></div>
                <button class="nk-btn nk-btn-main" id="nk-play">&#9654; Play</button>
                <p class="nk-controls">${cfg.controls || ''}</p>
                <div class="nk-profile" id="nk-profile"></div>
              </div>
              <div class="nk-menu-right">
                <div class="nk-tabs" role="tablist">
                  <button class="nk-tab active" data-tab="lb">&#127942; Leaderboard</button>
                  <button class="nk-tab" data-tab="how">How to play</button>
                  <button class="nk-tab" data-tab="ach">Achievements <span id="nk-ach-count"></span></button>
                </div>
                <div class="nk-tab-body" data-body="lb"><div id="nk-lb" class="nk-lb">Loading…</div></div>
                <div class="nk-tab-body nk-hidden" data-body="how"><ul class="nk-how">${(cfg.howTo || []).map((h) => `<li>${h}</li>`).join('')}</ul></div>
                <div class="nk-tab-body nk-hidden" data-body="ach"><div id="nk-ach" class="nk-ach"></div></div>
              </div>
            </div>
          </div>
        </section>
        <section class="nk-overlay nk-hidden" id="nk-pause">
          <div class="nk-card">
            <h2 class="nk-h2">Paused</h2>
            <div id="nk-pause-extra"></div>
            <button class="nk-btn nk-btn-main" id="nk-resume">Resume</button>
            <button class="nk-btn" id="nk-restart">Restart</button>
            <button class="nk-btn nk-btn-ghost" id="nk-quit">Main menu</button>
            <p class="nk-hint">P / Esc to resume</p>
          </div>
        </section>
        <section class="nk-overlay nk-hidden" id="nk-over">
          <div class="nk-card">
            <h2 class="nk-h2" id="nk-over-title">Game over</h2>
            <p class="nk-newbest nk-hidden" id="nk-newbest">&#11088; NEW PERSONAL BEST &#11088;</p>
            <p class="nk-final" id="nk-final">0</p>
            <div class="nk-stats" id="nk-stats"></div>
            <div class="nk-xp" id="nk-xp"></div>
            <p class="nk-submit" id="nk-submit"></p>
            <div class="nk-rate" id="nk-rate"><span>Enjoying it?</span>
              <button class="nk-rate-btn" data-v="1" aria-label="I like this game">&#128077; <b id="nk-up">·</b></button>
              <button class="nk-rate-btn" data-v="-1" aria-label="I don't like this game">&#128078;</button>
              <button class="nk-rate-btn nk-share" id="nk-share" aria-label="Share your score">&#128279; Share</button>
            </div>
            <div class="nk-over-btns">
              <button class="nk-btn nk-btn-main" id="nk-again">Play again</button>
              <button class="nk-btn nk-btn-ghost" id="nk-menu-btn">Menu</button>
            </div>
            <p class="nk-hint">Enter / R — again · Esc — menu</p>
            <div class="nk-next" id="nk-next"></div>
          </div>
        </section>
        <div class="nk-toasts" id="nk-toasts"></div>
      </main>`;

    const $ = (s) => root.querySelector(s);
    const canvas = $('#nk-canvas');
    const three = !!cfg.three;
    if (three) root.classList.add('nk-three');
    const ctx = three ? canvas.getContext('2d') : (canvas.getContext('2d', { alpha: false, desynchronized: true }) || canvas.getContext('2d'));
    const stage = $('#nk-stage');
    A.canvas = canvas; A.ctx = ctx; A.stage = stage; A.touchLayer = $('#nk-touch');
    A.menuExtra = $('#nk-menu-extra'); A.pauseExtra = $('#nk-pause-extra');
    let scale = 1, dpr = 1, ox = 0, oy = 0;
    A.three = three;

    function fit() {
      const r = stage.getBoundingClientRect();
      const s = Math.min(r.width / W, r.height / H);
      scale = s > 0 ? s : 1;
      dpr = Math.min(global.devicePixelRatio || 1, 2);
      if (three) {
        // 3D mode: the overlay covers the whole stage; logical W×H is centred ("contain") inside it.
        ox = Math.floor((r.width - W * scale) / 2); oy = Math.floor((r.height - H * scale) / 2);
        canvas.style.width = Math.floor(r.width) + 'px';
        canvas.style.height = Math.floor(r.height) + 'px';
        canvas.width = Math.floor(r.width * dpr);
        canvas.height = Math.floor(r.height * dpr);
      } else {
        canvas.style.width = Math.floor(W * scale) + 'px';
        canvas.style.height = Math.floor(H * scale) + 'px';
        canvas.width = Math.floor(W * scale * dpr);
        canvas.height = Math.floor(H * scale * dpr);
      }
      ctx.imageSmoothingEnabled = !cfg.pixelated;
      if (A.onResize) A.onResize();
    }
    global.addEventListener('resize', fit);
    if (global.ResizeObserver) new ResizeObserver(fit).observe(stage);
    fit();

    /** Screen → overlay logical coords (the W×H box). In 3D games A.pick() maps onto the board instead. */
    A.toOverlay = function (cx, cy) {
      const r = canvas.getBoundingClientRect();
      if (three) return { x: (cx - r.left - ox) / scale, y: (cy - r.top - oy) / scale };
      return { x: (cx - r.left) / r.width * W, y: (cy - r.top) / r.height * H };
    };
    A.toLogical = function (cx, cy) {
      if (A.pick) { const p = A.pick(cx, cy); if (p) return p; }
      return A.toOverlay(cx, cy);
    };
    A.overlayBox = () => ({ ox, oy, scale, dpr });

    // ── HUD ──
    const hudEl = $('#nk-hud');
    let hudLast = '', hudT = 0;
    A.hud = function (html, force) {
      const now = performance.now();
      if (html === hudLast || (!force && now - hudT < 90)) return;
      hudEl.innerHTML = html; hudLast = html; hudT = now;
    };

    // ── Toasts ──
    A.toast = function (msg, cls) {
      const t = document.createElement('div');
      t.className = 'nk-toast ' + (cls || '');
      t.innerHTML = msg;
      $('#nk-toasts').appendChild(t);
      setTimeout(() => t.classList.add('out'), 2600);
      setTimeout(() => t.remove(), 3100);
    };

    // ── Profile / XP ──
    global.addEventListener('nk-xp', () => { try { renderLevelChip(); } catch (_) {} });
    function renderLevelChip() {
      const p = getProfile();
      const lv = levelFromXp(p.xp);
      $('#nk-lv').textContent = 'Lv ' + lv;
    }
    function renderProfileBox() {
      const p = getProfile();
      const lv = levelFromXp(p.xp);
      const lo = xpForLevel(lv), hi = xpForLevel(lv + 1);
      const pct = Math.max(0, Math.min(100, ((p.xp - lo) / (hi - lo)) * 100));
      const g = p.games[id] || {};
      $('#nk-profile').innerHTML = `
        <div class="nk-prof-row"><strong>Level ${lv}</strong><span>${Math.floor(p.xp).toLocaleString()} XP</span></div>
        <div class="nk-bar"><i style="width:${pct.toFixed(1)}%"></i></div>
        <div class="nk-prof-row nk-dim"><span>${(g.plays || 0)} runs here</span><span>${p.plays} runs site-wide</span></div>
        ${featured ? '<p class="nk-feat-note">&#11088; Daily featured game: <b>2× XP</b> today!</p>' : ''}`;
    }
    function addXp(amount) {
      const p = getProfile();
      const before = levelFromXp(p.xp);
      p.xp += amount;
      lsSet('nk_profile', p);
      const after = levelFromXp(p.xp);
      renderLevelChip();
      if (after > before) {
        A.sfx('levelup');
        A.toast(`&#9650; Level up! You're now <b>Level ${after}</b>`, 'nk-toast-lv');
      }
      return { before, after, xp: p.xp };
    }
    A.addXp = addXp;

    // ── Achievements ──
    function achState() { const all = lsGet('nk_ach', {}) || {}; return all[id] || {}; }
    function renderAch() {
      const st = achState();
      const got = achDefs.filter((a) => st[a.id]).length;
      $('#nk-ach-count').textContent = achDefs.length ? `${got}/${achDefs.length}` : '';
      $('#nk-ach').innerHTML = achDefs.length
        ? achDefs.map((a) => `<div class="nk-ach-item ${st[a.id] ? 'got' : ''}"><span class="nk-ach-ico">${st[a.id] ? '&#127942;' : '&#128274;'}</span><div><b>${esc(a.name)}</b><small>${esc(a.desc)}</small></div></div>`).join('')
        : '<p class="nk-dim">No achievements for this game.</p>';
    }
    A.unlock = function (achId) {
      const def = achDefs.find((a) => a.id === achId);
      if (!def) return false;
      const all = lsGet('nk_ach', {}) || {};
      all[id] = all[id] || {};
      if (all[id][achId]) return false;
      all[id][achId] = Date.now();
      lsSet('nk_ach', all);
      A.sfx('ach');
      A.toast(`&#127942; <b>${esc(def.name)}</b><br><small>${esc(def.desc)}</small> <em>+50 XP</em>`, 'nk-toast-ach');
      addXp(50);
      renderAch();
      return true;
    };
    A.hasAch = (achId) => !!achState()[achId];

    // ── Best ──
    A.getBest = () => Math.max(0, Number(lsGet(bestKey, 0)) || 0);
    function renderBest() {
      const b = A.getBest();
      $('#nk-menu-best').textContent = b > 0 ? unit(b) : '—';
      const g = getProfile().games[id] || {};
      $('#nk-menu-plays').textContent = g.plays ? `${g.plays} run${g.plays === 1 ? '' : 's'}` : 'No runs yet';
    }

    // ── Modes ──
    function renderModes() {
      const el = $('#nk-modes');
      if (!cfg.modes || !cfg.modes.length) { el.innerHTML = ''; return; }
      el.innerHTML = '<span class="nk-label">Mode</span><div class="nk-mode-row">' + cfg.modes.map((m) =>
        `<button class="nk-mode ${m.id === A.mode ? 'active' : ''}" data-mode="${m.id}" title="${esc(m.desc || '')}"><b>${esc(m.name)}</b><small>${esc(m.desc || '')}</small></button>`).join('') + '</div>';
      el.querySelectorAll('.nk-mode').forEach((b) => b.addEventListener('click', () => {
        A.mode = b.dataset.mode; lsSet('nk_mode_' + id, A.mode); A.sfx('click'); renderModes();
        if (cfg.onModeChange) cfg.onModeChange(A.mode);
      }));
    }

    // ── Leaderboard (served and verified by the Nikolympia score server, /api) ──
    const GID = String(cfg.collection || id).replace(/_leaderboard$/, '');
    const NKS = () => global.NKScores;
    async function fetchLb() {
      const el = $('#nk-lb');
      if (!NKS()) { el.innerHTML = '<p class="nk-dim">Global leaderboard is offline. Your best still saves on this device.</p>'; return []; }
      try {
        const rows = (await NKS().board(GID, 25)).map((r) => ({ name: String(r.name || 'Player'), score: Math.floor(Number(r.score) || 0), text: String(r.text || '').slice(0, 40), seconds: r.seconds | 0 }));
        A.lbRows = rows;
        renderLb();
        return rows;
      } catch (e) {
        console.warn('[NKArcade] leaderboard fetch failed', e);
        el.innerHTML = `<p class="nk-dim">Couldn't load the leaderboard. Check your connection or ad-blocker.</p>`;
        return [];
      }
    }
    function renderLb() {
      const el = $('#nk-lb');
      const me = (getPlayerName() || '').toLowerCase();
      if (!A.lbRows.length) { el.innerHTML = '<p class="nk-lb-empty">No scores yet — the #1 spot is yours to take.</p>'; return; }
      el.innerHTML = '<ol class="nk-lb-list">' + A.lbRows.map((r, i) => {
        const medal = i === 0 ? '&#129351;' : i === 1 ? '&#129352;' : i === 2 ? '&#129353;' : (i + 1);
        return `<li class="${me && r.name.toLowerCase() === me ? 'me' : ''} ${i < 3 ? 'top' : ''}"><span class="nk-rk">${medal}</span><span class="nk-nm">${esc(r.name)}${r.text ? `<small>${esc(r.text)}</small>` : ''}</span><span class="nk-sc">${esc(unit(r.score))}</span></li>`;
      }).join('') + '</ol>';
    }
    async function submitScore(score, seconds, text) {
      const el = $('#nk-submit');
      const name = getPlayerName() || 'Player';
      score = Math.max(0, Math.min(1999999999, Math.floor(score)));
      if (score <= 0) { el.textContent = ''; return; }
      if (!NKS()) { el.innerHTML = '<span class="nk-dim">Offline — global board unavailable. Best saved locally.</span>'; return; }
      el.textContent = 'Posting to the global leaderboard…';
      const r = await NKS().submit(GID, { score, seconds, text, name });
      if (r.ok) {
        lsSet(subKey, r.best);
        await fetchLb();
        if (r.improved) {
          el.innerHTML = `&#127942; Posted as <b>${esc(r.name)}</b> — you're <b>#${r.rank}</b> worldwide!`;
          if (r.rank === 1) A.toast('&#128081; You are #1 in the world!', 'nk-toast-lv');
        } else el.innerHTML = `<span class="nk-dim">Your board score: ${esc(unit(r.best))} (#${r.rank}). Beat it to climb.</span>`;
      } else if (r.error === 'already counted') {
        el.innerHTML = '<span class="nk-dim">This run is already on the board.</span>';
      } else if (r.error === 'rejected' || r.error === 'invalid ticket' || r.error === 'ticket expired') {
        el.innerHTML = '<span class="nk-dim">This score could not be verified by the server, so it was not posted.</span>';
      } else {
        el.innerHTML = '<span class="nk-dim">Couldn’t post the score (offline or blocked). Best saved locally.</span>';
      }
    }
    function estimateRank(score) {
      const rows = A.lbRows;
      if (!rows.length) return;
      const pos = rows.filter((r) => r.score > score).length + 1;
      if (pos <= 25) $('#nk-submit').innerHTML += ` <span class="nk-dim">This run would rank #${pos}.</span>`;
    }

    // ── Screens ──
    const screens = { menu: $('#nk-menu'), pause: $('#nk-pause'), over: $('#nk-over') };
    function show(which) {
      Object.entries(screens).forEach(([k, el]) => el.classList.toggle('nk-hidden', k !== which));
      root.classList.toggle('nk-playing', !which);
    }

    A.showMenu = function () {
      if (A.state === 'playing' || A.state === 'paused') A.quitSave('menu');
      A.state = 'menu';
      renderBest(); renderProfileBox(); renderAch(); renderModes();
      $('#nk-name').value = getPlayerName();
      show('menu');
      fetchLb();
      if (A.onMenu) A.onMenu();
    };

    let runStart = 0;
    // 3D games: Play stays locked until the 3D world has loaded (no dying behind a loading screen).
    A.ready3d = !three;
    A.load3dProgress = function (k) {
      if (A.ready3d) return;
      const b = $('#nk-play'); if (!b) return;
      b.disabled = true; b.classList.add('nk-loading');
      b.innerHTML = `Loading 3D… ${Math.round(k * 100)}%`;
      b.style.setProperty('--nk-load', Math.round(k * 100) + '%');
    };
    A.mark3dReady = function () {
      A.ready3d = true;
      const b = $('#nk-play'); if (!b) return;
      b.disabled = false; b.classList.remove('nk-loading'); b.innerHTML = '&#9654; Play';
      if (A.pendingStart) { A.pendingStart = false; A.start(); }
    };
    if (three) setTimeout(() => A.load3dProgress(0), 0);
    A.start = function () {
      if (!A.ready3d) { A.pendingStart = true; return; }
      if (A.state === 'playing' || A.state === 'paused') A.quitSave('restart');
      quitSavedAt = -1;
      if (global.NKAds && A.state === 'over') global.NKAds.between('replay_' + GID);
      if (global.NKScores) global.NKScores.startRun(GID);
      const nm = sanitizeName($('#nk-name').value);
      if (nm) lsSet('nk_player_name', nm);
      audio();
      A.sfx('select');
      A.particles.clear(); A.floaters.clear();
      A.shakeAmt = 0; A.time = 0;
      A.keys = Object.create(null); A.pressed = Object.create(null);
      runStart = performance.now();
      A.state = 'playing';
      show(null);
      if (A.onStart) A.onStart(A.mode);
      lastT = performance.now();
    };
    A.pause = function () {
      if (A.state !== 'playing') return;
      A.state = 'paused'; show('pause');
      if (A.onPause) A.onPause();
    };
    A.resume = function () {
      if (A.state !== 'paused') return;
      A.state = 'playing'; show(null); lastT = performance.now();
      if (A.onResume) A.onResume();
    };

    /**
     * Save a run that ends without a game over (Hub link, Main menu, Restart, closing/hiding the tab).
     * Games provide A.liveScore = () => ({ score, text }) for their current run.
     * Returns a promise that settles once the leaderboard write finished (or quickly fails).
     */
    let quitSavedAt = -1;
    A.quitSave = function (why) {
      if (!(A.state === 'playing' || A.state === 'paused') || typeof A.liveScore !== 'function') return Promise.resolve(false);
      let o; try { o = A.liveScore() || {}; } catch (_) { return Promise.resolve(false); }
      const score = Math.max(0, Math.floor(o.score || 0));
      if (score <= 0 || score === quitSavedAt) return Promise.resolve(false);
      quitSavedAt = score;
      if (typeof A.onQuitSave === 'function') { try { A.onQuitSave(why); } catch (_) {} }
      const seconds = (performance.now() - runStart) / 1000;
      if (score > A.getBest()) lsSet(bestKey, score);
      const p = getProfile(), g = p.games[id] || { plays: 0, best: 0, seconds: 0 };
      g.best = Math.max(g.best || 0, score); g.last = Date.now(); p.games[id] = g; lsSet('nk_profile', p);
      if (!NKS()) return Promise.resolve(false);
      const write = NKS().submit(GID, { score, seconds, name: getPlayerName() || 'Player', text: String(o.text || ('Quit · ' + (why || 'left'))).slice(0, 40) }, { keepalive: why === 'left' || why === 'hub' })
        .then((r) => { if (r.ok && r.improved) { lsSet(subKey, r.best); A.toast(`&#127942; Score ${esc(unit(score))} saved to the leaderboard`); } return !!r.ok; })
        .catch(() => false);
      return Promise.race([write, new Promise((r) => setTimeout(() => r(false), 1800))]);
    };

    /** End the run. o = { score, seconds?, text?, stats?: [[label, value]], title? } */
    A.gameOver = function (o) {
      if (A.state === 'over') return;
      A.state = 'over';
      const score = Math.max(0, Math.floor(o.score || 0));
      const seconds = o.seconds != null ? o.seconds : (performance.now() - runStart) / 1000;
      const prevBest = A.getBest();
      const isBest = score > prevBest;
      if (isBest) lsSet(bestKey, score);

      const p = getProfile();
      p.plays += 1; p.seconds += Math.floor(seconds);
      const g = p.games[id] || { plays: 0, best: 0, seconds: 0 };
      g.plays += 1; g.best = Math.max(g.best || 0, score); g.seconds = (g.seconds || 0) + Math.floor(seconds);
      g.last = Date.now();
      p.games[id] = g;
      lsSet('nk_profile', p);

      let xp = 10 + Math.min(120, Math.floor(seconds / 4)) + (cfg.xpFromScore ? Math.min(200, Math.floor(cfg.xpFromScore(score))) : 0);
      if (isBest && prevBest > 0) xp += 30;
      if (featured) xp *= 2;
      const lvInfo = addXp(xp);
      // the server decides the real XP (checked against the real time played); the bar updates when it answers
      if (global.NKProfile) global.NKProfile.earn(GID, { xp, seconds: Math.floor(seconds), score });

      $('#nk-over-title').textContent = o.title || 'Game over';
      $('#nk-final').textContent = unit(score);
      $('#nk-newbest').classList.toggle('nk-hidden', !(isBest && score > 0));
      $('#nk-stats').innerHTML = (o.stats || []).concat([['Best', unit(Math.max(prevBest, score))]]).map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
      const lv = lvInfo.after, lo = xpForLevel(lv), hi = xpForLevel(lv + 1);
      const pct = Math.max(0, Math.min(100, ((lvInfo.xp - lo) / (hi - lo)) * 100));
      $('#nk-xp').innerHTML = `<div class="nk-prof-row"><span>+${xp} XP${featured ? ' (2× featured)' : ''}</span><strong>Level ${lv}</strong></div><div class="nk-bar"><i style="width:${pct.toFixed(1)}%"></i></div>`;
      $('#nk-submit').textContent = '';
      if (isBest && score > 0) A.sfx('win'); else A.sfx('lose');
      setTimeout(() => { show('over'); $('#nk-again').focus({ preventScroll: true }); }, o.delay != null ? o.delay : 650);
      submitScore(score, seconds, o.text);
      lastShare = `I scored ${unit(score)} in ${cfg.title} — can you beat me?`;
      paintVote(); renderNext();
      if (g.plays >= 10) A.unlock('veteran');
    };

    // ── Input ──
    const PREVENT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Space']);
    global.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
        if (e.key === 'Enter' && A.state === 'menu') { e.preventDefault(); A.start(); }
        return;
      }
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (A.state === 'playing' && (PREVENT.has(e.key) || PREVENT.has(e.code))) e.preventDefault();
      if (!A.keys[k]) A.pressed[k] = true;
      A.keys[k] = true;
      if (k === 'm') toggleMute();
      if (A.state === 'playing' && (k === 'p' || k === 'Escape')) { A.pause(); return; }
      if (A.state === 'paused' && (k === 'p' || k === 'Escape')) { A.resume(); return; }
      if (A.state === 'over') {
        if (k === 'Enter' || k === 'r') { e.preventDefault(); A.start(); }
        else if (k === 'Escape') A.showMenu();
      } else if (A.state === 'menu' && (k === 'Enter' || k === ' ')) {
        e.preventDefault(); A.start();
      }
      if (A.onKey && A.state === 'playing') A.onKey(k, e);
    });
    global.addEventListener('keyup', (e) => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      A.keys[k] = false;
    });
    global.addEventListener('blur', () => { A.keys = Object.create(null); if (A.state === 'playing' && !cfg.noAutoPause) A.pause(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && A.state === 'playing' && !cfg.noAutoPause) A.pause(); });
    A.consume = function (k) { const v = !!A.pressed[k]; A.pressed[k] = false; return v; };
    A.down = function (...ks) { return ks.some((k) => A.keys[k]); };

    // Touch / mouse gestures — fire immediately (no waiting for finger lift)
    A.onSwipe = null; A.onTap = null; A.tapOnDown = !!cfg.tapOnDown;
    let sw = null;
    canvas.addEventListener('pointerdown', (e) => {
      sw = { x: e.clientX, y: e.clientY, done: false };
      if (A.state === 'playing' && A.tapOnDown && A.onTap) {
        const p = A.toLogical(e.clientX, e.clientY);
        A.onTap(p.x, p.y, e);
        sw.done = !A.onSwipe;
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!sw || sw.done || A.state !== 'playing' || !A.onSwipe) return;
      const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
      if (Math.hypot(dx, dy) > 22) {
        sw.done = true;
        A.onSwipe(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
      }
    });
    canvas.addEventListener('pointerup', (e) => {
      if (!sw || sw.done || A.state !== 'playing') { sw = null; return; }
      if (!A.tapOnDown && A.onTap) {
        const p = A.toLogical(e.clientX, e.clientY);
        A.onTap(p.x, p.y, e);
      }
      sw = null;
    });
    canvas.addEventListener('pointercancel', () => { sw = null; });

    // ── Cached layers (prerendered backgrounds at screen resolution) ──
    const layers = {};
    A.layer = function (key, draw, w, h) {
      w = w || W; h = h || H;
      const k = Math.max(1, scale * dpr);
      let L = layers[key];
      if (!L || L.k !== k) {
        const c = document.createElement('canvas');
        c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
        const g = c.getContext('2d');
        g.scale(k, k);
        draw(g, w, h);
        L = layers[key] = { c, k };
      }
      return L.c;
    };
    A.dropLayer = function (key) { delete layers[key]; };

    // ── Buttons ──
    // ── Fullscreen, rating, share, play next ──
    const SITE_ID = SITE_GAMES[id] ? id : String(id || '').replace(/_/g, '-');
    function toggleFs() {
      try {
        if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
        else { const el = document.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen).call(el); }
      } catch (_) {}
    }
    const fsBtn = $('#nk-fs');
    if (fsBtn) { if (!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen)) fsBtn.style.display = 'none'; fsBtn.addEventListener('click', toggleFs); }
    const voteKey = 'nk_vote_' + GID;
    function paintVote() {
      const mine = Number(lsGet(voteKey, 0)) || 0;
      root.querySelectorAll('.nk-rate-btn[data-v]').forEach((b) => b.classList.toggle('nk-on', Number(b.dataset.v) === mine));
      if (global.NKStats) global.NKStats.all().then((all) => { const st = all[GID]; if (st && $('#nk-up')) $('#nk-up').textContent = global.NKStats.fmt(st.up); });
    }
    root.querySelectorAll('.nk-rate-btn[data-v]').forEach((b) => b.addEventListener('click', async () => {
      const cur = Number(lsGet(voteKey, 0)) || 0, v = Number(b.dataset.v) === cur ? 0 : Number(b.dataset.v);
      lsSet(voteKey, v); paintVote();
      if (global.NKStats) { const d = await global.NKStats.vote(GID, v); if (d && d.ok && $('#nk-up')) $('#nk-up').textContent = global.NKStats.fmt(d.up); }
      if (v === 1) A.toast('&#128077; Thanks! Your vote helps other players find this game.');
    }));
    let lastShare = '';
    $('#nk-share').addEventListener('click', async () => {
      const url = location.origin + location.pathname;
      const data = { title: cfg.title, text: lastShare || ('Play ' + cfg.title + ' free on Nikolympia Games'), url };
      try {
        if (navigator.share) { await navigator.share(data); return; }
        await navigator.clipboard.writeText(data.text + ' ' + url);
        A.toast('&#128279; Link copied — send it to a friend!');
      } catch (_) {}
    });
    function renderNext() {
      const el = $('#nk-next'); if (!el) return;
      const mine = SITE_GAMES[SITE_ID], ids = Object.keys(SITE_GAMES).filter((k) => k !== SITE_ID);
      const same = ids.filter((k) => mine && SITE_GAMES[k][2] === mine[2]), other = ids.filter((k) => !same.includes(k));
      const day = new Date().getDate(), pick = [...same, ...other.slice(day % Math.max(1, other.length)), ...other].filter((v, i, a) => a.indexOf(v) === i).slice(0, 3);
      el.innerHTML = '<p class="nk-next-h">Play next</p><div class="nk-next-row">' + pick.map((k) =>
        `<a class="nk-next-card" href="${SITE_GAMES[k][1]}"><img src="/covers/${k}.jpg" alt="" loading="lazy"><span>${esc(SITE_GAMES[k][0])}</span></a>`).join('') + '</div>';
    }

    function toggleMute() {
      muted = !muted; lsSet('nk_muted', muted);
      $('#nk-mute').innerHTML = muted ? '&#128263;' : '&#128266;';
      if (A.onMute) A.onMute(muted);
    }
    A.isMuted = () => muted;
    $('#nk-mute').innerHTML = muted ? '&#128263;' : '&#128266;';
    // leaving mid-run still posts the score
    root.querySelector('.nk-back').addEventListener('click', (e) => {
      if (!(A.state === 'playing' || A.state === 'paused')) return;
      e.preventDefault();
      const href = e.currentTarget.href;
      A.quitSave('hub').finally(() => { location.href = href; });
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) A.quitSave('left'); });
    global.addEventListener('pagehide', () => A.quitSave('left'));
    $('#nk-mute').addEventListener('click', toggleMute);
    $('#nk-pause-btn').addEventListener('click', () => { if (A.state === 'playing') A.pause(); else if (A.state === 'paused') A.resume(); });
    $('#nk-play').addEventListener('click', () => A.start());
    $('#nk-resume').addEventListener('click', () => A.resume());
    $('#nk-restart').addEventListener('click', () => A.start());
    $('#nk-quit').addEventListener('click', () => A.showMenu());
    $('#nk-again').addEventListener('click', () => A.start());
    $('#nk-menu-btn').addEventListener('click', () => A.showMenu());
    root.querySelectorAll('.nk-tab').forEach((t) => t.addEventListener('click', () => {
      root.querySelectorAll('.nk-tab').forEach((x) => x.classList.toggle('active', x === t));
      root.querySelectorAll('.nk-tab-body').forEach((b) => b.classList.toggle('nk-hidden', b.dataset.body !== t.dataset.tab));
    }));
    $('#nk-name').addEventListener('change', (e) => { const n = sanitizeName(e.target.value); lsSet('nk_player_name', n); renderLb(); });

    // ── Shake ──
    const coarse = global.matchMedia && matchMedia('(pointer:coarse)').matches;
    A.shake = function (amt) {
      A.shakeAmt = Math.max(A.shakeAmt, amt);
      // phones: a short buzz on big hits (skipped when the site is muted)
      if (coarse && amt >= 6 && navigator.vibrate && !lsGet('nk_muted', false)) { try { navigator.vibrate(Math.min(70, Math.round(amt * 4))); } catch (_) {} }
    };

    // ── Loop ──
    let lastT = performance.now();
    let updateFn = null, renderFn = null;
    A.run = function (update, render) {
      updateFn = update; renderFn = render;
      requestAnimationFrame(frame);
    };
    function frame(t) {
      let dt = (t - lastT) / 1000;
      lastT = t;
      if (dt > 0.05) dt = 0.05;
      if (dt < 0) dt = 0;
      if (A.state === 'playing' && updateFn) {
        A.time += dt;
        try { updateFn(dt); } catch (e) { console.error(e); }
        A.particles.update(dt);
        A.floaters.update(dt);
        A.pressed = Object.create(null);
      } else if (A.state === 'over') {
        A.particles.update(dt); A.floaters.update(dt);
      }
      A.shakeAmt *= Math.pow(0.002, dt);
      if (A.shakeAmt < 0.3) A.shakeAmt = 0;
      const k = scale * dpr;
      if (three) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.setTransform(k, 0, 0, k, ox * dpr, oy * dpr);
      } else {
        ctx.setTransform(k, 0, 0, k, 0, 0);
        if (A.shakeAmt > 0) ctx.translate((Math.random() - 0.5) * A.shakeAmt, (Math.random() - 0.5) * A.shakeAmt);
      }
      if (renderFn) { try { renderFn(ctx, dt); } catch (e) { console.error(e); } }
      requestAnimationFrame(frame);
    }

    // ── Touch D-pad builder ──
    /** buttons: [{ key, label, cls }] — sets A.keys[key] while held */
    A.touchButtons = function (groups) {
      const layer = A.touchLayer;
      layer.innerHTML = groups.map((g) => `<div class="nk-tpad ${g.side || 'left'}">${g.buttons.map((b) =>
        `<button class="nk-tbtn ${b.cls || ''}${String(b.label).length > 3 ? ' txt' : ''}" data-key="${b.key}">${b.label}</button>`).join('')}</div>`).join('');
      layer.querySelectorAll('.nk-tbtn').forEach((b) => {
        const k = b.dataset.key;
        const on = (e) => { e.preventDefault(); if (!A.keys[k]) A.pressed[k] = true; A.keys[k] = true; b.classList.add('on'); if (A.onKey && A.state === 'playing') A.onKey(k, e); };
        const off = (e) => { e.preventDefault(); A.keys[k] = false; b.classList.remove('on'); };
        b.addEventListener('pointerdown', on);
        b.addEventListener('pointerup', off);
        b.addEventListener('pointercancel', off);
        b.addEventListener('pointerleave', off);
      });
    };

    renderLevelChip();
    setTimeout(() => A.showMenu(), 0);
    global.__nkArcade = A;
    global.NKA_last = A;
    return A;
  }

  // ─── Shared drawing helpers ──────────────────────────────────────────────
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function glowText(ctx, text, x, y, size, color, align) {
    ctx.font = `900 ${size}px system-ui,Segoe UI,sans-serif`;
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width;
    const prevA = ctx.globalAlpha, prevC = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = prevA * 0.35;
    const ox = align === 'left' ? w / 2 : align === 'right' ? -w / 2 : 0;
    ctx.drawImage(glowSprite(color, 128), x + ox - w * 0.7, y - size * 1.2, w * 1.4, size * 2.4);
    ctx.globalCompositeOperation = prevC; ctx.globalAlpha = prevA;
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillText(text, x + 2, y + 3);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  global.NKArcade = {
    create, Particles, Floaters, rng, roundRect, glowText, glow, glowSprite, sprite, pixelSprite, noiseTexture, vignette, shade,
    getProfile, levelFromXp, xpForLevel, dailyFeatured, CATALOG,
    clamp: (v, a, b) => (v < a ? a : v > b ? b : v),
    lerp: (a, b, t) => a + (b - a) * t,
    dist: (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by),
  };
})(window);
