const GAMES_DB = {
  'void-survivors': {
    id: 'void-survivors',
    name: 'Void Survivors',
    url: 'game.html',
    img: 'covers/void-survivors.jpg',
    tags: ['Survival', 'Roguelike', 'Action'], cat: 'action',
    desc: 'Survive waves of enemies, grab weapons, evolve them, fight bosses every 10 levels. Global leaderboard included.',
    pitch: 'Survive waves, evolve weapons, fight bosses every 10 levels.',
    sessionHint: '~5–15 min runs · high intensity',
    vibe: 'intense',
    bullets: ['Roguelike gear that evolves mid-run', 'Boss every 10 floors', 'Post your score worldwide'],
    live: true,
  },
  'ascension-protocol': {
    id: 'ascension-protocol',
    name: 'Ascension Protocol',
    url: 'ascension.html',
    img: 'covers/ascension-protocol.jpg',
    tags: ['Incremental', 'Strategy', 'Idle'], cat: 'idle',
    desc: 'Long-form AI awakening clicker: six phases, five currencies, network map, space colonies, quantum bursts — built for days of progression.',
    pitch: 'Idle clicker with six phases, five currencies, and a real endgame.',
    sessionHint: 'Long sessions · chill grind',
    vibe: 'chill',
    bullets: ['Six progression phases', 'Network map & space colonies', 'Quantum bursts when you go deep'],
    live: true,
  },
  'up-or-lose': {
    id: 'up-or-lose',
    name: 'Up or Lose',
    url: 'up-or-lose.html',
    img: 'covers/up-or-lose.jpg',
    tags: ['Arcade', 'Platformer', 'Endless'], cat: 'arcade',
    desc: 'Auto-jump vertical climb: moving platforms, boosts, teleports, breakables — don’t fall. Global podium and local best.',
    pitch: 'Auto-jump climb — don’t fall. One more try every time.',
    sessionHint: '~1–3 min runs · quick dopamine',
    vibe: 'quick',
    bullets: ['One-thumb friendly', 'Boosts, teleports, breakables', 'Climb the global height board'],
    live: true,
  },
  'survival-danmaku': {
    id: 'survival-danmaku',
    name: 'Survival Danmaku',
    url: 'bullet-hell/index.html',
    img: 'covers/survival-danmaku.jpg',
    tags: ['Bullet hell', 'Arcade', 'Survival'], cat: 'action',
    desc: 'Pure dodge: no shooting. Patterns ramp forever — radial bursts, spirals, aimed shots, waves, and rings. Graze for bonus, Shift to focus.',
    pitch: 'Infinite bullet hell — survive on movement alone.',
    sessionHint: '30s–5m+ · one-hit death',
    vibe: 'intense',
    bullets: ['Shift = slow + hitbox ring', 'Local best time saved', 'Readable neon bullets on dark field'],
    live: true,
  },
  'nikolympia-strike': {
    id: 'nikolympia-strike', name: 'Nikolympia Strike', url: 'games/strike/', img: 'covers/nikolympia-strike.jpg',
    tags: ['Shooter', '3D', 'Multiplayer'], cat: 'action', multi: true,
    desc: '3D first-person shooter in your browser: Arsenal gun-game (12 weapons, golden-knife finish) and Deathmatch on a textured desert town map. Create a room and play with friends using a code, or practice vs bots.',
    pitch: '3D multiplayer shooter — play with friends via room code.',
    sessionHint: '~10 min matches · online with friends', vibe: 'intense', live: true, isNew: true,
  },
  'drift-city': {
    id: 'drift-city', name: 'Drift City', url: 'games/drift-city/', img: 'covers/drift-city.jpg',
    tags: ['Racing', 'Driving', '3D', 'Open world'], cat: 'action',
    desc: 'Open-world drifting in a real-textured 3D city: chain drifts up to ×6, launch off ramps, flash speed traps, outrun police in Hot Pursuit and unlock six cars. Sunset, midnight, police chase, time attack and free-roam modes.',
    pitch: 'Drift a real 3D city: chains, jumps, speed traps, six cars.',
    sessionHint: '3-min rushes · or free roam', vibe: 'deep', live: true, isNew: true,
  },
  'road-hopper': {
    id: 'road-hopper', name: 'Road Hopper', url: 'games/road-hopper/', img: 'covers/road-hopper.jpg',
    tags: ['Arcade', 'Casual', '3D', 'One tap'], cat: 'arcade',
    desc: 'Hop across busy roads, rivers and railways in a chunky 3D world: dodge cars and trucks, ride logs, wait for the train lights and grab coins. One tap to hop — perfect on a phone.',
    pitch: 'One tap to hop across roads, rivers and railways.',
    sessionHint: '~1–5 min runs · one more try', vibe: 'quick', live: true, isNew: true,
  },
  'sky-stacker': {
    id: 'sky-stacker', name: 'Sky Stacker', url: 'games/sky-stacker/', img: 'covers/sky-stacker.jpg',
    tags: ['Arcade', 'Casual', '3D', 'One tap'], cat: 'arcade',
    desc: 'Tap to drop sliding slabs and build a tower to the sky. Overhangs get sliced off, perfect drops chain into combos and grow your tower back. One tap, endless calm.',
    pitch: 'Tap to drop. Stack a tower to the sky.',
    sessionHint: '~1–4 min runs · one more try', vibe: 'quick', live: true, isNew: true,
  },
  'helix-drop': {
    id: 'helix-drop', name: 'Helix Drop', url: 'games/helix-drop/', img: 'covers/helix-drop.jpg',
    tags: ['Arcade', 'Casual', '3D', 'One finger'], cat: 'arcade',
    desc: 'Spin a twisting tower and drop a bouncing ball through the gaps. Avoid the red, fall through three rings in a row to become a fireball and smash your way down through colourful levels.',
    pitch: 'Spin the tower, drop through the gaps, never touch red.',
    sessionHint: '~1–5 min runs · one more try', vibe: 'quick', live: true, isNew: true,
  },
  'neon-slope': {
    id: 'neon-slope', name: 'Neon Slope', url: 'games/neon-slope/', img: 'covers/neon-slope.jpg',
    tags: ['Arcade', 'Running', '3D', 'Neon'], cat: 'arcade',
    desc: 'Roll a ball down an endless glowing slope that keeps getting faster. Steer between holes and red blocks, cross one-lane bridges and see how far you can roll.',
    pitch: 'Roll down an endless neon slope. Don\'t fall.',
    sessionHint: '~1–5 min runs · one more try', vibe: 'quick', live: true, isNew: true,
  },
  'hoop-flick': {
    id: 'hoop-flick', name: 'Hoop Flick', url: 'games/hoop-flick/', img: 'covers/hoop-flick.jpg',
    tags: ['Sports', 'Basketball', '3D', 'Casual'], cat: 'arcade',
    desc: 'Flick a basketball into the hoop in a 3D arena: swishes score extra, bank shots count, and three in a row sets you on fire. Play the 60-second Arcade or an endless three-miss Streak.',
    pitch: 'Flick, swish, repeat. 60-second basketball.',
    sessionHint: '60 s rounds · or endless streak', vibe: 'quick', live: true, isNew: true,
  },
  'neon-serpent': {
    id: 'neon-serpent', name: 'Neon Serpent', url: 'games/neon-serpent/', img: 'covers/neon-serpent.jpg',
    tags: ['Arcade', 'Classic', 'Action'], cat: 'arcade',
    desc: 'Snake, evolved: combo chains up to ×6, gold orbs, ghost / magnet / slow-mo power-ups, a dash that hops over hunters, and Classic, Portal and Maze modes.',
    pitch: 'Snake with combos, power-ups, hunters and a dash.',
    sessionHint: '~2–8 min runs · 3 modes', vibe: 'quick', live: true, isNew: true,
  },
  'stack-storm': {
    id: 'stack-storm', name: 'Stack Storm', url: 'games/stack-storm/', img: 'covers/stack-storm.jpg',
    tags: ['Puzzle', 'Arcade', 'Classic'], cat: 'puzzle',
    desc: 'Modern falling-block puzzler with hold, ghost piece, 7-bag, T-spins, combos and back-to-back bonuses. Marathon, 2-minute Blitz and rising-garbage Storm modes.',
    pitch: 'Falling blocks done right — T-spins, Blitz, Storm.',
    sessionHint: '2 min Blitz → endless Marathon', vibe: 'intense', live: true, isNew: true,
  },
  'shatter-break': {
    id: 'shatter-break', name: 'Shatter Break', url: 'games/shatter-break/', img: 'covers/shatter-break.jpg',
    tags: ['Arcade', 'Action', 'Classic'], cat: 'arcade',
    desc: 'Brick breaker with lasers, fireballs, multiball, catch paddle, TNT and gold bricks, chain multipliers — and a boss fight every 5 stages.',
    pitch: 'Breakout with lasers, multiball and boss fights.',
    sessionHint: '~5–15 min · stage by stage', vibe: 'intense', live: true, isNew: true,
  },
  'astro-rampage': {
    id: 'astro-rampage', name: 'Astro Rampage', url: 'games/astro-rampage/', img: 'covers/astro-rampage.jpg',
    tags: ['Shooter', 'Action', 'Roguelike'], cat: 'action',
    desc: 'Twin-stick space shooter: splitting asteroids, chasers, gunners, motherships every 5 waves, and a hangar to buy multishot, drones, shields and bombs between waves.',
    pitch: 'Twin-stick shooter with an upgrade hangar.',
    sessionHint: '~5–20 min · wave based', vibe: 'intense', live: true, isNew: true,
  },
  'pulse-runner': {
    id: 'pulse-runner', name: 'Pulse Runner', url: 'games/pulse-runner/', img: 'covers/pulse-runner.jpg',
    tags: ['Runner', 'Arcade', 'Endless'], cat: 'arcade',
    desc: 'Endless neon runner: double jump, slide, stomp drones, dodge saws across five biomes. Three missions per run and a coin shop full of skins.',
    pitch: 'Endless runner with missions and unlockable skins.',
    sessionHint: '~1–4 min runs · one more try', vibe: 'quick', live: true, isNew: true,
  },
  'fusion-2048': {
    id: 'fusion-2048', name: 'Fusion 2048', url: 'games/fusion-2048/', img: 'covers/fusion-2048.jpg',
    tags: ['Puzzle', 'Casual', 'Classic'], cat: 'puzzle',
    desc: 'The 2048 merge puzzle with smooth animations, multi-merge combos, undo, Hammer and Swap powers, a 5×5 Mega board and a timed Rush mode.',
    pitch: '2048 with combos, powers and a Rush mode.',
    sessionHint: 'Chill · play at your pace', vibe: 'chill', live: true, isNew: true,
  },
  'last-bastion': {
    id: 'last-bastion', name: 'Last Bastion', url: 'games/last-bastion/', img: 'covers/last-bastion.jpg',
    tags: ['Strategy', 'Tower defense', 'Endless'], cat: 'strategy',
    desc: 'Tower defense with six towers (Blaster, Cannon, Frost, Laser, Tesla, Railgun) and four tiers each, seven enemy types, bosses every 10 waves, three maps and 3× speed.',
    pitch: 'Tower defense: 6 towers, bosses, endless waves.',
    sessionHint: '~15–40 min · deep strategy', vibe: 'chill', live: true, isNew: true,
  },
  'crypt-delver': {
    id: 'crypt-delver', name: 'Crypt Delver', url: 'games/crypt-delver/', img: 'covers/crypt-delver.jpg',
    tags: ['Roguelike', 'Strategy', 'RPG'], cat: 'strategy',
    desc: 'Turn-based roguelike: procedural floors with fog of war, eleven monsters, weapons and armor, Blast and Blink scrolls, shrines, traps and a boss every 5 floors.',
    pitch: 'Turn-based dungeon crawl. Permadeath. Loot.',
    sessionHint: '~10–30 min · think every step', vibe: 'chill', live: true, isNew: true,
  },
};

/** Hero shows every live game — fixed order for scanability. */
const HERO_GAME_ORDER = ['void-survivors', 'up-or-lose', 'ascension-protocol', 'survival-danmaku'];

/** Same list + hash as games/nk-arcade.js so the hub and the game agree on today's 2× XP game. */
const NK_CATALOG = [
  'neon-serpent', 'stack-storm', 'shatter-break', 'astro-rampage',
  'pulse-runner', 'fusion-2048', 'last-bastion', 'crypt-delver',
];
function nkDailyFeatured() {
  const d = new Date().toISOString().slice(0, 10);
  let h = 0;
  for (let i = 0; i < d.length; i++) h = (h * 31 + d.charCodeAt(i)) >>> 0;
  const cat = d >= '2026-12-11' ? NK_CATALOG.concat(['drift-city', 'road-hopper']) : NK_CATALOG;   // newer games join the daily rotation from Dec 11
  return cat[h % cat.length];
}
/** Hero: today's featured game first, then the newest drops. */
function heroOrder() {
  const f = nkDailyFeatured();
  const fresh = ['neon-serpent', 'stack-storm', 'astro-rampage', 'last-bastion', 'shatter-break', 'pulse-runner', 'crypt-delver', 'fusion-2048'];
  return ['drift-city', 'road-hopper', 'helix-drop', 'nikolympia-strike', f, ...fresh.filter((x) => x !== f)].slice(0, 6);
}

/** Latest #1 per game for hub cards + hero teaser (updated after each LB fetch). */
let HUB_LB_TOP = {};
const hubLbPrevTopScores = {};
let homeLbFetchSeq = 0;
let homeLbAutoRefreshStarted = false;
let homeLbLastFetchAt = 0;

function formatLbScore(n) {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  const x = Math.floor(Number(n));
  if (x >= 1e9) return (x / 1e9).toFixed(2) + 'B';
  if (x >= 1e6) return (x / 1e6).toFixed(2) + 'M';
  if (x >= 1e3) return (x / 1e3).toFixed(1) + 'k';
  return String(x);
}

const HOME_LB_BOARDS = [
  {
    col: 'void_survivors_leaderboard',
    title: 'Void Survivors',
    href: 'game.html',
    gid: 'void-survivors',
    unit: (s) => formatLbScore(s) + ' pts',
  },
  {
    col: 'up_or_lose_leaderboard',
    title: 'Up or Lose',
    href: 'up-or-lose.html',
    gid: 'up-or-lose',
    unit: (s) => formatLbScore(s) + ' px',
  },
  {
    col: 'ascension_leaderboard',
    title: 'Ascension Protocol',
    href: 'ascension.html',
    gid: 'ascension-protocol',
    unit: (s) => 'Rating ' + formatLbScore(s),
  },
  {
    col: 'danmaku_survival_leaderboard',
    title: 'Survival Danmaku',
    href: 'bullet-hell/index.html',
    gid: 'survival-danmaku',
    unit: (s) => {
      const cs = Number(s) || 0;
      return (cs / 100).toFixed(2) + 's';
    },
  },
  {
    col: 'drift_city_leaderboard', title: 'Drift City', href: 'games/drift-city/', gid: 'drift-city',
    unit: (s) => formatLbScore(s) + ' pts',
  },
  {
    col: 'road_hopper_leaderboard', title: 'Road Hopper', href: 'games/road-hopper/', gid: 'road-hopper',
    unit: (s) => formatLbScore(s) + ' pts',
  },
  {
    col: 'sky_stacker_leaderboard', title: 'Sky Stacker', href: 'games/sky-stacker/', gid: 'sky-stacker',
    unit: (s) => formatLbScore(s) + ' slabs',
  },
  {
    col: 'helix_drop_leaderboard', title: 'Helix Drop', href: 'games/helix-drop/', gid: 'helix-drop',
    unit: (s) => formatLbScore(s) + ' pts',
  },
  {
    col: 'neon_slope_leaderboard', title: 'Neon Slope', href: 'games/neon-slope/', gid: 'neon-slope',
    unit: (s) => formatLbScore(s) + ' m',
  },
  {
    col: 'hoop_flick_leaderboard', title: 'Hoop Flick', href: 'games/hoop-flick/', gid: 'hoop-flick',
    unit: (s) => formatLbScore(s) + ' pts',
  },
  {
    col: 'strike_leaderboard', title: 'Nikolympia Strike', href: 'games/strike/', gid: 'nikolympia-strike',
    unit: (s) => formatLbScore(s) + ' pts',
  },
  {
    col: 'neon_serpent_leaderboard', title: 'Neon Serpent', href: 'games/neon-serpent/', gid: 'neon-serpent',
    unit: (s) => formatLbScore(s) + ' pts',
  },
  {
    col: 'stack_storm_leaderboard', title: 'Stack Storm', href: 'games/stack-storm/', gid: 'stack-storm',
    unit: (s) => formatLbScore(s) + ' pts',
  },
  {
    col: 'shatter_break_leaderboard', title: 'Shatter Break', href: 'games/shatter-break/', gid: 'shatter-break',
    unit: (s) => formatLbScore(s) + ' pts',
  },
  {
    col: 'astro_rampage_leaderboard', title: 'Astro Rampage', href: 'games/astro-rampage/', gid: 'astro-rampage',
    unit: (s) => formatLbScore(s) + ' pts',
  },
  {
    col: 'pulse_runner_leaderboard', title: 'Pulse Runner', href: 'games/pulse-runner/', gid: 'pulse-runner',
    unit: (s) => formatLbScore(s) + ' pts',
  },
  {
    col: 'fusion_2048_leaderboard', title: 'Fusion 2048', href: 'games/fusion-2048/', gid: 'fusion-2048',
    unit: (s) => formatLbScore(s) + ' pts',
  },
  {
    col: 'last_bastion_leaderboard', title: 'Last Bastion', href: 'games/last-bastion/', gid: 'last-bastion',
    unit: (s) => formatLbScore(s) + ' pts',
  },
  {
    col: 'crypt_delver_leaderboard', title: 'Crypt Delver', href: 'games/crypt-delver/', gid: 'crypt-delver',
    unit: (s) => formatLbScore(s) + ' pts',
  },
];

function escapeHtml(s) {
  const d = document.createElement('div');
  d.textContent = s == null ? '' : String(s);
  return d.innerHTML;
}

function readLocalVoidBestRunScore() {
  try {
    const raw = localStorage.getItem('void_survivors_save');
    if (!raw) return 0;
    const d = JSON.parse(raw);
    const lb = Array.isArray(d.leaderboard) ? d.leaderboard : [];
    let best = 0;
    for (const e of lb) {
      const kills = Math.floor(Number(e.kills) || 0);
      const t = Math.floor(Number(e.time) || 0);
      const sc = kills + t * 10;
      if (sc > best) best = sc;
    }
    return best;
  } catch {
    return 0;
  }
}

function readLocalUpOrLoseBest() {
  try {
    const o = JSON.parse(localStorage.getItem('up_or_lose_v1') || '{}');
    return Math.max(0, parseInt(o.best, 10) || 0);
  } catch {
    return 0;
  }
}

function readLocalAscensionLbBest() {
  try {
    const o = JSON.parse(localStorage.getItem('ascension_protocol_v1') || '{}');
    return Math.max(0, parseInt(o.lbBestScore, 10) || 0);
  } catch {
    return 0;
  }
}

function readLocalDanmakuBestCentis() {
  try {
    const t = parseFloat(localStorage.getItem('danmaku_survival_best_v1') || '0') || 0;
    return Math.min(1999999999, Math.max(0, Math.floor(t * 100)));
  } catch {
    return 0;
  }
}

function getPersonalBest(gid) {
  if (gid === 'void-survivors') return readLocalVoidBestRunScore();
  if (gid === 'up-or-lose') return readLocalUpOrLoseBest();
  if (gid === 'ascension-protocol') return readLocalAscensionLbBest();
  if (gid === 'survival-danmaku') return readLocalDanmakuBestCentis();
  try { return Math.max(0, Number(JSON.parse(localStorage.getItem('nk_best_' + gid) || '0')) || 0); } catch { return 0; }
}

function renderHomeLbPersonalLine(b) {
  const pb = getPersonalBest(b.gid);
  if (!b.top || b.top.score <= 0) {
    return '<p class="home-lb-you home-lb-you--open">Board’s open — first run could be #1.</p>';
  }
  if (pb <= 0) {
    return '<p class="home-lb-you">No local PB yet — <strong>one run</strong> to join the chase.</p>';
  }
  const u = b.unit;
  if (pb >= b.top.score) {
    return `<p class="home-lb-you home-lb-you--tight">Your PB: <strong>${u(pb)}</strong> · In range — <strong>submit a run</strong> and steal the crown.</p>`;
  }
  const need = b.top.score - pb;
  return `<p class="home-lb-you">Your PB: <strong>${u(pb)}</strong> · Need <strong>+${formatLbScore(need)}</strong> to tie #1</p>`;
}

function renderGameCompetitionHtml(gid) {
  const b = HOME_LB_BOARDS.find((x) => x.gid === gid);
  if (!b) return '';
  const top = HUB_LB_TOP[gid];
  const pb = getPersonalBest(gid);
  let html = '';
  if (top && top.score > 0) {
    const nm = escapeHtml(String(top.name || 'Player').slice(0, 20));
    html += `<p class="game-card-top1">#1 globally: <strong>${b.unit(top.score)}</strong> <span class="game-card-top1-name">${nm}</span></p>`;
  } else {
    html += `<p class="game-card-top1 game-card-top1--empty">#1 slot is <strong>empty</strong> — yours to take.</p>`;
  }
  if (top && top.score > 0) {
    if (pb <= 0) {
      html += `<p class="game-card-near">No PB yet — first run counts.</p>`;
    } else if (pb >= top.score) {
      html += `<p class="game-card-near game-card-near--hot">You’re in striking distance — one big run could do it.</p>`;
    } else {
      html += `<p class="game-card-near">Need <strong>+${formatLbScore(top.score - pb)}</strong> to tie #1</p>`;
    }
  }
  return html;
}

function updateHeroLiveTeaser(results) {
  const el = document.getElementById('hero-live-teaser');
  if (!el) return;
  const parts = results
    .filter((r) => r.top && r.top.score > 0)
    .map((r) => {
      const nm = escapeHtml(String(r.top.name || 'Player').slice(0, 14));
      return `<span class="hero-teaser-chip"><strong>${r.title}</strong> · ${r.unit(r.top.score)} · ${nm}</span>`;
    });
  if (!parts.length) {
    el.setAttribute('hidden', '');
    el.innerHTML = '';
    return;
  }
  el.removeAttribute('hidden');
  el.innerHTML = '<span class="hero-teaser-label">Live boards:</span> ' + parts.join('');
}

function refreshHomeLbUpdatedText() {
  const el = document.getElementById('home-lb-updated');
  if (!el || !homeLbLastFetchAt) return;
  const sec = Math.floor((Date.now() - homeLbLastFetchAt) / 1000);
  if (sec < 12) el.textContent = 'Updated just now';
  else if (sec < 60) el.textContent = `Updated ${sec}s ago`;
  else if (sec < 3600) el.textContent = `Updated ${Math.floor(sec / 60)}m ago`;
  else el.textContent = `Updated ${Math.floor(sec / 3600)}h ago`;
}

function startHomeLbAutoRefresh() {
  if (homeLbAutoRefreshStarted) return;
  homeLbAutoRefreshStarted = true;
  setInterval(() => {
    if (document.getElementById('home-lb-root') && window.__NK_FB_DB && typeof firebase !== 'undefined' && firebase.firestore) {
      fetchAndRenderHomeLb();
    }
  }, 60000);
  setInterval(refreshHomeLbUpdatedText, 8000);
}

function getPlayStreakCount() {
  try {
    const o = JSON.parse(localStorage.getItem('nk_play_streak') || '{}');
    const today = new Date().toISOString().slice(0, 10);
    if (o.day !== today) return 0;
    return Math.max(0, parseInt(o.count, 10) || 0);
  } catch {
    return 0;
  }
}

function bumpPlayStreak() {
  const key = 'nk_play_streak';
  try {
    const today = new Date().toISOString().slice(0, 10);
    const raw = localStorage.getItem(key);
    let o = raw ? JSON.parse(raw) : {};
    if (o.day === today) return Math.max(1, parseInt(o.count, 10) || 1);
    const y = new Date();
    y.setUTCDate(y.getUTCDate() - 1);
    const ystr = y.toISOString().slice(0, 10);
    let count = 1;
    if (o.day === ystr) count = Math.min(99, (parseInt(o.count, 10) || 0) + 1);
    o = { day: today, count };
    localStorage.setItem(key, JSON.stringify(o));
    return count;
  } catch {
    return 1;
  }
}

/** Small WebP thumbnail for cards and lists (the full 960px JPG stays for the big spotlight). */
function nkThumb(img) { return /^covers\/[\w-]+\.jpg$/.test(img || '') ? img.replace(/^covers\/([\w-]+)\.jpg$/, 'covers/sm/$1.webp') : img; }

const SPOT_ORDER = () => { const f = nkDailyFeatured(); return ['drift-city', 'neon-slope', 'road-hopper', 'helix-drop', 'nikolympia-strike', f, 'sky-stacker', 'last-bastion', 'pulse-runner', 'astro-rampage', 'void-survivors', 'crypt-delver', 'fusion-2048'].filter((v, i, a) => a.indexOf(v) === i).slice(0, 6); };
let spotIdx = 0, spotTimer = null;
function renderSpotlight() {
  const stage = document.getElementById('spot-stage'), list = document.getElementById('spot-list');
  if (!stage || !list) return;
  const ids = SPOT_ORDER();
  const feat = nkDailyFeatured();
  const show = (i) => {
    spotIdx = (i + ids.length) % ids.length;
    const g = GAMES_DB[ids[spotIdx]];
    const badge = g.id === feat ? '⭐ Featured today · 2× XP' : g.multi ? '👥 Play online with friends' : '🎮 Real 3D';
    stage.innerHTML = `<a class="spot-card" href="${g.url}" onclick="trackPlay('${g.id}')" style="--img:url('${g.img}')">
        <img src="${g.img}" alt="${g.name} gameplay" class="spot-img" fetchpriority="high">
        <span class="spot-shade"></span>
        <span class="spot-badge">${badge}</span>
        <span class="spot-info">
          <strong class="spot-title">${g.name}</strong>
          <span class="spot-pitch">${g.pitch || ''}</span>
          <span class="spot-tags">${g.tags.map((t) => `<em>${t}</em>`).join('')}</span>
          <span class="spot-play">&#9654; Play now</span>
        </span>
      </a>
      <div class="spot-dots">${ids.map((_, k) => `<button type="button" class="${k === spotIdx ? 'on' : ''}" data-k="${k}" aria-label="Show game ${k + 1}"></button>`).join('')}</div>
      <button type="button" class="spot-nav spot-prev" aria-label="Previous">&#8249;</button><button type="button" class="spot-nav spot-next" aria-label="Next">&#8250;</button>`;
    stage.querySelectorAll('.spot-dots button').forEach((b) => b.addEventListener('click', () => { show(+b.dataset.k); restart(); }));
    stage.querySelector('.spot-prev').addEventListener('click', () => { show(spotIdx - 1); restart(); });
    stage.querySelector('.spot-next').addEventListener('click', () => { show(spotIdx + 1); restart(); });
    list.querySelectorAll('.spot-item').forEach((el) => el.classList.toggle('on', el.dataset.id === g.id));
  };
  const restart = () => { clearInterval(spotTimer); spotTimer = setInterval(() => { if (!document.hidden) show(spotIdx + 1); }, 6500); };
  list.innerHTML = ids.map((id) => { const g = GAMES_DB[id]; return `<a class="spot-item" data-id="${id}" href="${g.url}" onclick="trackPlay('${id}')"><img src="${nkThumb(g.img)}" alt="" loading="lazy"><span><b>${g.name}</b><small>${g.pitch || ''}</small></span></a>`; }).join('');
  list.querySelectorAll('.spot-item').forEach((el, k) => el.addEventListener('mouseenter', () => { show(k); restart(); }));
  show(spotIdx); restart();
}

function renderHeroGames() {
  const slot = document.getElementById('hero-games-slot');
  if (!slot) return;
  const streak = getPlayStreakCount();
  const streakHtml =
    streak >= 2
      ? `<p class="hero-streak-banner" aria-label="Play streak">🔥 <strong>${streak}-day</strong> play streak — don’t break it</p>`
      : '';
  const featured = nkDailyFeatured();
  const cards = heroOrder().map((id, i) => {
    const g = GAMES_DB[id];
    if (!g || !g.live) return '';
    const delay = (i * 0.06).toFixed(2);
    return `<article class="hero-mini-card hero-mini-card--${g.vibe} anim-card" style="animation-delay:${delay}s">
      <a href="${g.url}" class="hero-mini-media" onclick="trackPlay('${g.id}')">
        <span class="hero-mini-live" aria-hidden="true">${id === featured ? '2× XP TODAY' : g.isNew ? 'NEW' : 'LIVE'}</span>
        <img src="${nkThumb(g.img)}" alt="" width="400" height="225" loading="eager">
      </a>
      <div class="hero-mini-body">
        <h3 class="hero-mini-title">${g.name}</h3>
        <p class="hero-mini-pitch">${g.pitch}</p>
        <p class="hero-mini-meta">${g.sessionHint}</p>
        <a href="${g.url}" class="hero-mini-play" onclick="trackPlay('${g.id}')">▶ Run it</a>
      </div>
    </article>`;
  }).join('');
  slot.innerHTML =
    streakHtml +
    `<p class="hero-games-label">⭐ Featured today + new drops · tap a run</p><div class="hero-games-grid">${cards}</div>`;
}

// Hub game id -> score-server game id
function nkServerId(id) { return ({ 'ascension-protocol': 'ascension', 'survival-danmaku': 'danmaku_survival', 'nikolympia-strike': 'strike' })[id] || String(id).replace(/-/g, '_'); }
function nkHubId(gid) { return ({ ascension: 'ascension-protocol', danmaku_survival: 'survival-danmaku', strike: 'nikolympia-strike' })[gid] || String(gid).replace(/_/g, '-'); }

/** Play counts and thumbs-up % on every game card (from the score server). */
function paintCardStats() {
  if (!window.NKStats) return;
  NKStats.all().then((all) => {
    document.querySelectorAll('[data-stats]').forEach((el) => {
      const st = all[el.dataset.stats]; if (!st) return;
      const votes = st.up + st.down, parts = [];
      if (st.plays > 0) parts.push(`▶ ${NKStats.fmt(st.plays)} play${st.plays === 1 ? "" : "s"}`);
      if (votes >= 3) parts.push(`👍 ${Math.round((st.up / votes) * 100)}%`);
      el.textContent = parts.join(' · ');
    });
  });
}

function nkWeeklyUnit(gid, v) {
  const b = (typeof HOME_LB_BOARDS !== 'undefined' ? HOME_LB_BOARDS : []).find((x) => String(x.col).replace(/_leaderboard$/, '') === gid);
  return b && b.unit ? b.unit(Number(v) || 0) : (Number(v) || 0).toLocaleString() + ' pts';
}
/** Weekly challenge: one featured game, a board that resets every Monday (server-verified scores). */
function renderWeeklyChallenge() {
  const el = document.getElementById('weekly-challenge');
  if (!el || !window.NKStats) return;
  NKStats.weekly().then((d) => {
    if (!d || !d.ok) { el.innerHTML = '<p class="wk-dim">Weekly challenge is loading — check back in a moment.</p>'; return; }
    const g = (typeof GAMES_DB !== 'undefined' && GAMES_DB[nkHubId(d.game)]) || { name: d.game, url: '/', img: '' };
    const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const rows = (d.rows || []).slice(0, 5).map((r, i) => `<li><span class="wk-rank">${i + 1}</span><span class="wk-name">${esc(r.name)}</span><b>${nkWeeklyUnit(d.game, r.score)}</b></li>`).join('');
    const last = d.lastWeek ? `<p class="wk-last">Last week’s champion: <strong>${esc(d.lastWeek.name)}</strong> (${esc((GAMES_DB[nkHubId(d.lastWeek.game)] || {}).name || d.lastWeek.game)})</p>` : '';
    el.innerHTML = `<a class="wk-cover" href="${g.url}" onclick="trackPlay('${g.id}')"><img src="${nkThumb(g.img)}" alt="${esc(g.name)}" loading="lazy" width="480" height="270"></a>
      <div class="wk-body"><p class="wk-kicker">🏆 Weekly challenge</p><h3>${esc(g.name)}</h3>
      <p class="wk-time">Ends in <strong id="wk-left">…</strong> · the board resets every Monday</p>
      ${rows ? `<ol class="wk-board">${rows}</ol>` : '<p class="wk-dim">No scores yet this week — the first run takes #1.</p>'}
      ${last}<a class="btn-retention wk-play" href="${g.url}" onclick="trackPlay('${g.id}')">Play the challenge</a></div>`;
    const tick = () => { const ms = d.endsAt - Date.now(), t = document.getElementById('wk-left'); if (!t) return; if (ms <= 0) { t.textContent = 'now'; return; }
      const dd = Math.floor(ms / 86400000), hh = Math.floor(ms / 3600000) % 24, mm = Math.floor(ms / 60000) % 60; t.textContent = (dd ? dd + 'd ' : '') + hh + 'h ' + mm + 'm'; };
    tick(); clearInterval(window.__wkTimer); window.__wkTimer = setInterval(tick, 30000);
  });
}

function renderComingSoonRow() {
  const el = document.getElementById('coming-soon-inner');
  if (!el) return;
  el.innerHTML = `
    <div class="coming-card"><span class="coming-ico" aria-hidden="true">⚔️</span><div><strong>Head-to-head</strong><span>Race a friend’s ghost in real time</span></div></div>
    <div class="coming-card"><span class="coming-ico" aria-hidden="true">🎨</span><div><strong>Arcade cosmetics</strong><span>Unlock themes with your player level</span></div></div>`;
}

function nkEsc(s) { return String(s == null ? '' : s).replace(/[&<>"'`]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[c])); }

async function fetchAndRenderHomeLb() {
  const root = document.getElementById('home-lb-root');
  if (!root) return;
  const seq = ++homeLbFetchSeq;
  if (typeof window === 'undefined' || !window.NKScores) {
    if (seq !== homeLbFetchSeq) return;
    root.innerHTML =
      '<p class="home-lb-off">Leaderboards load when you’re online with Firebase. Every game still runs instantly.</p>';
    HUB_LB_TOP = {};
    homeLbLastFetchAt = Date.now();
    const up = document.getElementById('home-lb-updated');
    if (up) up.textContent = 'Offline — boards refresh when connected';
    updateHeroLiveTeaser([]);
    renderAllGamesGrid();
    return;
  }

  const results = await Promise.all(
    HOME_LB_BOARDS.map(async (b) => {
      try {
        const rows = await NKScores.board(String(b.col).replace(/_leaderboard$/, ''), 1);
        if (!rows.length) return { ...b, top: null };
        const best = new Map();
        for (const r of rows) {
          const key = String(r.name || 'Player')
            .trim()
            .toLowerCase();
          const sc = Math.floor(Number(r.score) || 0);
          if (!best.has(key) || sc > best.get(key).score) best.set(key, { name: r.name || 'Player', score: sc });
        }
        const sorted = [...best.values()].sort((a, b) => b.score - a.score);
        return { ...b, top: sorted[0] || null };
      } catch (e) {
        console.warn('[Hub] LB fetch', b.col, e);
        return { ...b, top: null, err: true };
      }
    })
  );

  if (seq !== homeLbFetchSeq) return;

  HUB_LB_TOP = {};
  for (const b of results) {
    HUB_LB_TOP[b.gid] = b.top && b.top.score > 0 ? { name: String(b.top.name || 'Player'), score: b.top.score } : null;
  }

  homeLbLastFetchAt = Date.now();
  refreshHomeLbUpdatedText();
  updateHeroLiveTeaser(results);
  startHomeLbAutoRefresh();

  root.innerHTML = results
    .map((b, i) => {
      const youLine = renderHomeLbPersonalLine(b);
      if (b.top) {
        const name = escapeHtml(String(b.top.name || 'Player').slice(0, 24));
        return `<div class="home-lb-card anim-card" style="animation-delay:${i * 0.06}s">
          <h4 class="home-lb-game">${b.title}</h4>
          <p class="home-lb-rank-label">#1 worldwide</p>
          <p class="home-lb-champion-name">${name}</p>
          <p class="home-lb-score">${b.unit(b.top.score)}</p>
          ${youLine}
          <a href="${b.href}" class="home-lb-cta" onclick="trackPlay('${b.gid}')">Beat this →</a>
        </div>`;
      }
      return `<div class="home-lb-card home-lb-card--empty anim-card" style="animation-delay:${i * 0.06}s">
          <h4 class="home-lb-game">${b.title}</h4>
          <p class="home-lb-empty">No scores yet — <strong>you’re #1</strong> waiting to happen.</p>
          ${youLine}
          <a href="${b.href}" class="home-lb-cta" onclick="trackPlay('${b.gid}')">Play first →</a>
        </div>`;
    })
    .join('');

  const cards = root.querySelectorAll('.home-lb-card');
  results.forEach((b, i) => {
    const scoreEl = cards[i] && cards[i].querySelector('.home-lb-score');
    if (b.top && scoreEl) {
      const prev = hubLbPrevTopScores[b.gid];
      if (prev !== undefined && prev !== b.top.score) {
        scoreEl.classList.add('home-lb-score--pop');
        setTimeout(() => scoreEl.classList.remove('home-lb-score--pop'), 700);
      }
      hubLbPrevTopScores[b.gid] = b.top.score;
    } else {
      hubLbPrevTopScores[b.gid] = 0;
    }
  });

  renderAllGamesGrid();
}

function syncRetentionStrip() {
  const el = document.getElementById('retention-strip');
  if (!el) return;
  el.classList.toggle('retention-strip--hidden', !!currentUser);
}

const AVATARS = ['😎','🎮','👾','🔥','⚡','💀','🐉','🎯','🚀','🌟','🤖','🦊'];

let currentUser = null;
let userData = null;

// ─── AUTH STATE ───
auth.onAuthStateChanged(async user => {
  currentUser = user;
  if (user) {
    await loadUserData();
  } else {
    userData = null;
  }
  renderNavAccount();
  renderSections();
});

// ─── FIRESTORE USER DATA ───
async function loadUserData() {
  if (!currentUser) return;
  try {
    const doc = await db.collection('users').doc(currentUser.uid).get();
    if (doc.exists) {
      userData = doc.data();
    } else {
      userData = {
        username: currentUser.displayName || currentUser.email.split('@')[0],
        avatar: '😎',
        joined: Date.now(),
        totalPlays: 0,
        stats: {},
        liked: []
      };
      await db.collection('users').doc(currentUser.uid).set(userData);
    }
  } catch (e) {
    console.warn('Failed to load user data:', e);
    userData = { username: currentUser.displayName || 'Player', avatar: '😎', totalPlays: 0, stats: {}, liked: [] };
  }
}

async function saveUserData() {
  if (!currentUser || !userData) return;
  try {
    await db.collection('users').doc(currentUser.uid).update(userData);
  } catch (e) {
    console.warn('Failed to save user data:', e);
  }
}

// ─── LIKED ───
function getLiked() {
  if (userData && userData.liked) return userData.liked;
  try { return JSON.parse(localStorage.getItem('nk_liked')) || []; } catch { return []; }
}

async function toggleLike(gameId) {
  if (!currentUser) {
    openAuthModal();
    return false;
  }
  if (!userData.liked) userData.liked = [];
  const i = userData.liked.indexOf(gameId);
  if (i >= 0) userData.liked.splice(i, 1); else userData.liked.push(gameId);
  await saveUserData();
  return userData.liked.includes(gameId);
}

// ─── RECENT (local, per-device) ───
function getRecent() {
  try { return JSON.parse(localStorage.getItem('nk_recent')) || []; } catch { return []; }
}
function addRecent(gameId) {
  let recent = getRecent();
  recent = recent.filter(r => r.id !== gameId);
  recent.unshift({ id: gameId, time: Date.now() });
  if (recent.length > 10) recent = recent.slice(0, 10);
  localStorage.setItem('nk_recent', JSON.stringify(recent));
  bumpPlayStreak();
}

// ─── PLAY TRACKING ───
async function trackPlay(gameId) {
  addRecent(gameId);
  if (!currentUser || !userData) return;
  if (!userData.stats) userData.stats = {};
  if (!userData.stats[gameId]) userData.stats[gameId] = { plays: 0, first: Date.now() };
  userData.stats[gameId].plays++;
  userData.stats[gameId].last = Date.now();
  userData.totalPlays = (userData.totalPlays || 0) + 1;
  await saveUserData();
}

function timeAgo(ms) {
  const s = Math.floor((Date.now() - ms) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + 'm ago';
  if (s < 86400) return Math.floor(s / 3600) + 'h ago';
  return Math.floor(s / 86400) + 'd ago';
}

// ─── NAV ACCOUNT RENDER ───
function renderNavAccount() {
  const container = document.getElementById('nav-account-area');
  if (!container) return;

  if (!currentUser) {
    container.innerHTML = '<button class="nav-signin" onclick="openAuthModal()">Sign In</button>';
    syncRetentionStrip();
    return;
  }

  const name = nkEsc(userData?.username || currentUser.displayName || currentUser.email?.split('@')[0] || 'Player');
  const avatar = nkEsc(userData?.avatar || '😎');
  const photo = /^https:\/\//.test(currentUser.photoURL || '') ? nkEsc(currentUser.photoURL) : '';
  const avatarHtml = photo
    ? `<img src="${photo}" class="nav-avatar-img" referrerpolicy="no-referrer">`
    : `<div class="nav-avatar">${avatar}</div>`;

  container.innerHTML = `
    <div class="profile-wrap" id="profile-wrap">
      <div class="nav-account" onclick="document.getElementById('profile-wrap').classList.toggle('open')">
        ${avatarHtml}
        <span class="nav-username">${name}</span>
      </div>
      <div class="profile-dropdown">
        <div class="pd-header">
          ${photo ? `<img src="${photo}" class="pd-photo" referrerpolicy="no-referrer">` : `<div class="pd-avatar">${avatar}</div>`}
          <div class="pd-name">${name}</div>
          <div class="pd-stat">${nkEsc(currentUser.email || '')}</div>
          <div class="pd-stat">${Number(userData?.totalPlays) || 0} games played</div>
        </div>
        <button onclick="openEditProfile()">Edit Profile</button>
        <button class="pd-signout" onclick="signOut()">Sign Out</button>
      </div>
    </div>`;
  syncRetentionStrip();
}

// ─── AUTH MODAL ───
function openAuthModal(mode) {
  const overlay = document.getElementById('auth-modal');
  if (!overlay) return;
  overlay.classList.add('open');

  if (mode === 'edit') { openEditProfile(); return; }

  const modal = overlay.querySelector('.modal');
  modal.innerHTML = `
    <button class="modal-close" onclick="closeAuthModal()">&times;</button>
    <h2>Save your progress</h2>
    <p class="modal-lead">Free account — games stay free. No paywall.</p>
    <ul class="modal-benefits">
      <li>♥ Like games and sync across devices</li>
      <li>📊 Play counts &amp; history</li>
      <li>🏆 Use your name on leaderboards</li>
    </ul>

    <button class="google-btn" onclick="googleSignIn()">
      <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"/><path fill="#FF3D00" d="m6.306 14.691 6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"/><path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"/><path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"/></svg>
      Continue with Google
    </button>

    <div class="auth-divider"><span>or use email</span></div>

    <div id="auth-form">
      <input class="modal-input" id="auth-email" type="email" placeholder="Email address" autocomplete="email">
      <input class="modal-input" id="auth-pass" type="password" placeholder="Password (min 6 characters)" autocomplete="current-password">
      <div id="auth-error" class="auth-error"></div>
      <button class="modal-btn" id="auth-submit" onclick="emailSignIn()">Sign In</button>
      <button class="modal-secondary" id="auth-toggle" onclick="toggleAuthMode()">Don't have an account? <strong>Sign Up</strong></button>
    </div>`;

  overlay.dataset.mode = 'signin';
  const email = document.getElementById('auth-email');
  if (email) email.focus();

  document.getElementById('auth-pass')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') emailSignIn();
  });
}

function toggleAuthMode() {
  const overlay = document.getElementById('auth-modal');
  const isSignIn = overlay.dataset.mode === 'signin';
  overlay.dataset.mode = isSignIn ? 'signup' : 'signin';

  document.getElementById('auth-submit').textContent = isSignIn ? 'Create Account' : 'Sign In';
  document.getElementById('auth-submit').setAttribute('onclick', isSignIn ? 'emailSignUp()' : 'emailSignIn()');
  document.getElementById('auth-toggle').innerHTML = isSignIn
    ? 'Already have an account? <strong>Sign In</strong>'
    : 'Don\'t have an account? <strong>Sign Up</strong>';
  document.getElementById('auth-error').textContent = '';
}

function showAuthError(msg) {
  const el = document.getElementById('auth-error');
  if (el) el.textContent = msg;
}

async function googleSignIn() {
  if (typeof firebase === 'undefined' || !firebase.auth?.GoogleAuthProvider) {
    showAuthError('Sign-in needs Firebase scripts. Try disabling strict blocking for this site or another network.');
    return;
  }
  try {
    const provider = new firebase.auth.GoogleAuthProvider();
    await auth.signInWithPopup(provider);
    closeAuthModal();
  } catch (e) {
    console.error('Google sign-in error:', e.code, e.message);
    if (e.code !== 'auth/popup-closed-by-user') {
      showAuthError(friendlyError(e.code, e.message));
    }
  }
}

async function emailSignIn() {
  const email = document.getElementById('auth-email')?.value.trim();
  const pass = document.getElementById('auth-pass')?.value;
  if (!email || !pass) { showAuthError('Enter your email and password.'); return; }
  try {
    await auth.signInWithEmailAndPassword(email, pass);
    closeAuthModal();
  } catch (e) {
    console.error('Email sign-in error:', e.code, e.message);
    showAuthError(friendlyError(e.code, e.message));
  }
}

async function emailSignUp() {
  const email = document.getElementById('auth-email')?.value.trim();
  const pass = document.getElementById('auth-pass')?.value;
  if (!email) { showAuthError('Enter an email address.'); return; }
  if (!pass || pass.length < 6) { showAuthError('Password must be at least 6 characters.'); return; }
  try {
    await auth.createUserWithEmailAndPassword(email, pass);
    closeAuthModal();
  } catch (e) {
    console.error('Sign up error:', e.code, e.message);
    showAuthError(friendlyError(e.code, e.message));
  }
}

function friendlyError(code, message) {
  const map = {
    'auth/email-already-in-use': 'That email is already taken. Try signing in.',
    'auth/invalid-email': 'That doesn\'t look like a valid email.',
    'auth/weak-password': 'Password needs to be at least 6 characters.',
    'auth/user-not-found': 'No account with that email. Try signing up.',
    'auth/wrong-password': 'Wrong password. Try again.',
    'auth/invalid-credential': 'Wrong email or password. Try again.',
    'auth/too-many-requests': 'Too many attempts. Wait a bit and try again.',
    'auth/network-request-failed': 'Network error. Check your connection.',
    'auth/popup-blocked': 'Popup was blocked. Allow popups for this site.',
    'auth/unauthorized-domain': 'This address is not allowed. In Firebase: Authentication → Settings → Authorized domains — add localhost (or your site domain).',
    'auth/operation-not-allowed': 'Google or Email sign-in is not enabled. Firebase → Authentication → Sign-in method.',
    'auth/api-key-not-valid': 'Invalid API key. Open firebase-config.js and paste apiKey from Firebase → Project settings → Your web app.',
    'auth/invalid-api-key': 'Invalid API key. Paste apiKey from Firebase → Project settings.',
  };
  if (map[code]) return map[code];
  if (code && String(code).includes('api-key-not-valid')) {
    return 'Invalid API key. In firebase-config.js replace apiKey with the exact value from Firebase Project settings.';
  }
  if (code) return code.replace('auth/', '') + (message ? ': ' + message : '');
  return message || 'Something went wrong. Try again.';
}

async function signOut() {
  try {
    await auth.signOut();
  } catch (e) {
    console.warn('Sign out failed:', e);
  }
  const wrap = document.getElementById('profile-wrap');
  if (wrap) wrap.classList.remove('open');
}

function closeAuthModal() {
  const overlay = document.getElementById('auth-modal');
  if (overlay) overlay.classList.remove('open');
}

// ─── EDIT PROFILE ───
function openEditProfile() {
  const overlay = document.getElementById('auth-modal');
  if (!overlay) return;
  overlay.classList.add('open');

  const name = nkEsc(userData?.username || currentUser?.displayName || '');
  const currentAvatar = userData?.avatar || '😎';

  const modal = overlay.querySelector('.modal');
  modal.innerHTML = `
    <button class="modal-close" onclick="closeAuthModal()">&times;</button>
    <h2>Edit Profile</h2>
    <p>Change your display name and avatar.</p>
    <input class="modal-input" id="edit-name" type="text" placeholder="Display name" maxlength="16" value="${name}" autocomplete="off">
    <div class="modal-avatars" id="avatar-picker">
      ${AVATARS.map(a => `<div class="modal-avatar${a === currentAvatar ? ' selected' : ''}" data-avatar="${a}" onclick="pickAvatar(this)">${a}</div>`).join('')}
    </div>
    <button class="modal-btn" onclick="saveProfile()">Save</button>`;

  document.getElementById('edit-name')?.focus();
}

function pickAvatar(el) {
  document.querySelectorAll('.modal-avatar').forEach(a => a.classList.remove('selected'));
  el.classList.add('selected');
}

async function saveProfile() {
  const name = (document.getElementById('edit-name')?.value || '').replace(/[^A-Za-z0-9 _.\-]/g, '').trim().slice(0, 16);
  if (!name) return;
  const sel = document.querySelector('.modal-avatar.selected');
  const avatar = sel && AVATARS.includes(sel.dataset.avatar) ? sel.dataset.avatar : '😎';

  if (userData) {
    userData.username = name;
    userData.avatar = avatar;
    await saveUserData();
  }
  closeAuthModal();
  renderNavAccount();
}

// ─── CLOSE DROPDOWN ON OUTSIDE CLICK ───
document.addEventListener('click', e => {
  const wrap = document.getElementById('profile-wrap');
  if (wrap && !wrap.contains(e.target)) wrap.classList.remove('open');

  const overlay = document.getElementById('auth-modal');
  if (overlay?.classList.contains('open') && e.target === overlay) closeAuthModal();
});

// ─── GAME CARDS ───
const GAME_FILTERS = [
  { id: 'all', label: '🎮 All' },
  { id: 'quick', label: '⚡ Quick play' },
  { id: 'multi', label: '👥 Multiplayer' },
  { id: 'action', label: '⚔️ Action' },
  { id: 'arcade', label: '🕹️ Arcade' },
  { id: 'puzzle', label: '🧩 Puzzle' },
  { id: 'strategy', label: '♟️ Strategy' },
  { id: 'idle', label: '🌙 Idle' },
];
let gameFilter = 'all';
let gameSearch = '';
const GRID_ORDER = ['drift-city', 'neon-slope', 'hoop-flick', 'road-hopper', 'helix-drop', 'sky-stacker', 'nikolympia-strike', 'last-bastion', 'pulse-runner', 'astro-rampage', 'crypt-delver', 'shatter-break', 'stack-storm', 'void-survivors', 'neon-serpent', 'fusion-2048', 'survival-danmaku', 'up-or-lose', 'ascension-protocol'];
function filteredGames() {
  let list = Object.values(GAMES_DB).filter((g) => g.live).sort((a, b) => GRID_ORDER.indexOf(a.id) - GRID_ORDER.indexOf(b.id));
  if (gameFilter === 'new') list = list.filter((g) => g.isNew);
  else if (gameFilter === 'multi') list = list.filter((g) => g.multi);
  else if (gameFilter === 'quick') list = list.filter((g) => g.vibe === 'quick');
  else if (gameFilter !== 'all') list = list.filter((g) => g.cat === gameFilter);
  if (gameSearch) {
    const q = gameSearch.toLowerCase();
    list = list.filter((g) => (g.name + ' ' + g.tags.join(' ') + ' ' + g.desc).toLowerCase().includes(q));
  }
  return list;
}
function renderGameFilters() {
  const el = document.getElementById('games-chips');
  if (!el) return;
  const all = Object.values(GAMES_DB).filter((g) => g.live);
  el.innerHTML = GAME_FILTERS.map((f) => {
    const n = f.id === 'all' ? all.length : f.id === 'new' ? all.filter((g) => g.isNew).length : f.id === 'multi' ? all.filter((g) => g.multi).length : f.id === 'quick' ? all.filter((g) => g.vibe === 'quick').length : all.filter((g) => g.cat === f.id).length;
    if (!n) return '';
    return `<button type="button" class="games-chip${gameFilter === f.id ? ' active' : ''}" data-filter="${f.id}">${f.label} <span>${n}</span></button>`;
  }).join('');
  el.querySelectorAll('.games-chip').forEach((b) => b.addEventListener('click', () => { gameFilter = b.dataset.filter; renderAllGamesGrid(); }));
  const search = document.getElementById('games-search'), navSearch = document.getElementById('nav-search');
  const sync = (src) => { gameSearch = src.value.trim(); if (search && search !== src) search.value = src.value; if (navSearch && navSearch !== src) navSearch.value = src.value; renderAllGamesGrid(); };
  if (search && !search.dataset.bound) { search.dataset.bound = '1'; search.addEventListener('input', () => sync(search)); }
  if (navSearch && !navSearch.dataset.bound) {
    navSearch.dataset.bound = '1';
    navSearch.addEventListener('input', () => { sync(navSearch); const g = document.getElementById('games'); if (g && navSearch.value && g.getBoundingClientRect().top > 200) g.scrollIntoView({ behavior: 'smooth' }); });
    navSearch.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const first = filteredGames()[0]; if (first) { trackPlay(first.id); location.href = first.url; } } });
  }
}
function renderAllGamesGrid() {
  const allEl = document.getElementById('all-games-grid');
  if (!allEl) return;
  renderGameFilters();
  const list = filteredGames();
  allEl.innerHTML = list.length
    ? list.map((g, i) => renderGameCard(g, { cardIndex: i })).join('')
    : '<p class="games-empty">No games match that — try another filter.</p>';
  paintCardStats();
}

// ─── ARCADE PROFILE (XP / level / achievements, written by games/nk-arcade.js) ───
const ACH_TOTALS = { 'drift-city': 13, 'road-hopper': 9, 'sky-stacker': 8, 'helix-drop': 8, 'neon-slope': 7, 'hoop-flick': 7, 'neon-serpent': 11, 'stack-storm': 11, 'shatter-break': 10, 'astro-rampage': 10, 'pulse-runner': 10, 'fusion-2048': 10, 'last-bastion': 10, 'crypt-delver': 10 };
const LEVEL_TITLES = [[1, 'Rookie'], [5, 'Challenger'], [10, 'Contender'], [15, 'Elite'], [25, 'Champion'], [40, 'Legend'], [60, 'Mythic']];
function nkLevel(xp) { return Math.floor(Math.sqrt(xp / 60)) + 1; }
function nkXpFor(lv) { return (lv - 1) * (lv - 1) * 60; }
window.addEventListener('nk-xp', () => { try { renderProfileCard(); } catch (_) {} });
function renderProfileCard() {
  const el = document.getElementById('nk-profile-card');
  if (!el) return;
  let p = {}, ach = {};
  try { p = JSON.parse(localStorage.getItem('nk_profile') || '{}') || {}; } catch {}
  try { ach = JSON.parse(localStorage.getItem('nk_ach') || '{}') || {}; } catch {}
  const xp = Number(p.xp) || 0;
  const lv = nkLevel(xp);
  const lo = nkXpFor(lv), hi = nkXpFor(lv + 1);
  const pct = Math.max(0, Math.min(100, ((xp - lo) / (hi - lo)) * 100));
  const title = LEVEL_TITLES.filter(([l]) => lv >= l).pop()[1];
  const achGot = Object.values(ach).reduce((n, g) => n + Object.keys(g || {}).length, 0);
  const achTotal = Object.values(ACH_TOTALS).reduce((a, b) => a + b, 0);
  const games = p.games || {};
  const played = Object.keys(games).filter((k) => GAMES_DB[k]);
  const fav = played.sort((a, b) => (games[b].plays || 0) - (games[a].plays || 0))[0];
  const mins = Math.floor((Number(p.seconds) || 0) / 60);
  const f = GAMES_DB[nkDailyFeatured()];
  const name = (() => { try { return JSON.parse(localStorage.getItem('nk_player_name') || '""'); } catch { return ''; } })();
  el.innerHTML = `
    <div class="pc-main">
      <div class="pc-badge" aria-hidden="true"><span>${lv}</span><small>LVL</small></div>
      <div class="pc-body">
        <p class="pc-name">${escapeHtml(name || 'Guest player')} <span class="pc-title">${title}</span></p>
        <div class="pc-bar"><i style="width:${pct.toFixed(1)}%"></i></div>
        <p class="pc-sub">${Math.floor(xp).toLocaleString()} XP · ${Math.max(0, hi - Math.floor(xp)).toLocaleString()} XP to level ${lv + 1}</p>
      </div>
    </div>
    <div class="pc-stats">
      <div><b>${(p.plays || 0).toLocaleString()}</b><span>Runs</span></div>
      <div><b>${mins >= 60 ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm' : mins + 'm'}</b><span>Played</span></div>
      <div><b>${achGot}/${achTotal}</b><span>Achievements</span></div>
      <div><b>${fav ? escapeHtml(GAMES_DB[fav].name) : '—'}</b><span>Most played</span></div>
    </div>
    ${f ? `<a class="pc-featured" href="${f.url}" onclick="trackPlay('${f.id}')"><span>⭐ Today's featured game</span><strong>${f.name}</strong><em>2× XP all day</em></a>` : ''}`;
}

function renderGameCard(game, opts = {}) {
  const liked = getLiked();
  const isLiked = liked.includes(game.id);

  if (opts.compact) {
    return `<a href="${game.url}" class="game-row-card" onclick="trackPlay('${game.id}')">
      <img src="${nkThumb(game.img)}" alt="${game.name}" loading="lazy">
      <div class="row-info">
        <h4>${game.name}</h4>
        <span>${opts.sub || ''}</span>
      </div>
    </a>`;
  }

  const vibe = game.vibe || 'default';
  const delayAttr = opts.cardIndex != null ? ` style="animation-delay:${Math.min(opts.cardIndex, 12) * 0.04}s"` : '';
  const comp = renderGameCompetitionHtml(game.id);
  const fresh = game.id === 'road-hopper' || game.id === 'drift-city' || game.id === 'sky-stacker' || game.id === 'helix-drop' || game.id === 'neon-slope' || game.id === 'hoop-flick';
  const pill = game.id === nkDailyFeatured() ? '⭐ 2× XP today' : game.multi ? '👥 Online' : fresh ? '✨ New' : '3D';
  return `<article class="game-card game-card--${vibe} anim-card"${delayAttr}>
    <a href="${game.url}" class="game-card-media" onclick="trackPlay('${game.id}')" aria-label="Play ${game.name}">
      <span class="game-card-live-pill${game.multi || fresh ? ' is-new' : ''}" aria-hidden="true">${pill}</span>
      <img src="${nkThumb(game.img)}" alt="${game.name} — gameplay" class="game-card-img" loading="lazy" width="480" height="270">
      <span class="game-card-play" aria-hidden="true">&#9654;</span>
    </a>
    <div class="game-card-body">
      <div class="game-card-head">
        <h3><a href="${game.url}" onclick="trackPlay('${game.id}')">${game.name}</a></h3>
        <button class="game-like-btn${isLiked ? ' liked' : ''}" onclick="handleLike('${game.id}',this)" title="${isLiked ? 'Unlike' : 'Like'}">&#9829;</button>
      </div>
      <p class="game-card-pitch">${game.pitch || ''}</p>
      <div class="game-card-tags">${game.tags.map((t) => `<span class="game-tag${t === 'Action' ? ' action' : ''}">${t}</span>`).join('')}<span class="game-tag game-tag--time">${(game.sessionHint || '').split('·')[0].trim()}</span></div>
      <p class="game-card-stats" data-stats="${nkServerId(game.id)}"></p>
      ${comp}
    </div>
  </article>`;
}

async function handleLike(gameId, btn) {
  const nowLiked = await toggleLike(gameId);
  if (nowLiked === false && !currentUser) return;
  btn.classList.toggle('liked', nowLiked);
  btn.title = nowLiked ? 'Unlike' : 'Like';
  renderSections();
}

// ─── RENDER SECTIONS ───
function renderSections() {
  renderSpotlight();
  renderHeroGames();
  renderProfileCard();
  renderComingSoonRow();
  renderWeeklyChallenge();
  paintCardStats();
  syncRetentionStrip();
  fetchAndRenderHomeLb();

  const liked = getLiked();
  const recent = getRecent();

  const recentEl = document.getElementById('recent-section');
  if (recentEl) {
    if (recent.length > 0) {
      recentEl.style.display = '';
      const row = recentEl.querySelector('.game-row');
      if (row) {
        row.innerHTML = recent
          .filter(r => GAMES_DB[r.id])
          .map(r => renderGameCard(GAMES_DB[r.id], { compact: true, sub: timeAgo(r.time) }))
          .join('');
      }
    } else {
      recentEl.style.display = 'none';
    }
  }

  const likedEl = document.getElementById('liked-section');
  if (likedEl) {
    if (currentUser && liked.length > 0) {
      likedEl.style.display = '';
      const row = likedEl.querySelector('.game-row');
      if (row) {
        row.innerHTML = liked
          .filter(id => GAMES_DB[id])
          .map(id => renderGameCard(GAMES_DB[id], { compact: true, sub: '&#9829; Liked' }))
          .join('');
      }
    } else {
      likedEl.style.display = 'none';
    }
  }

  renderAllGamesGrid();
}

// Contact page (FormSubmit): guarantee POST — some caches/CDNs serve stale markup without method.
(function ensureContactFormUsesPost() {
  const form = document.querySelector('form.contact-form[action*="formsubmit.co"]');
  if (!form) return;
  form.method = 'post';
  form.setAttribute('method', 'POST');
})();

// First paint: nav + hub (don’t wait for auth round-trip).
if (document.getElementById('nav-account-area')) {
  renderNavAccount();
}
if (document.getElementById('hero-games-slot') || document.getElementById('all-games-grid')) {
  renderSections();
}


// ─── Install as an app (shown only when the browser offers it) ───
(function () {
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); deferred = e;
    if (document.getElementById('nk-install')) return;
    const area = document.getElementById('nav-account-area'); if (!area) return;
    const b = document.createElement('button');
    b.id = 'nk-install'; b.type = 'button'; b.className = 'nav-install-btn'; b.textContent = '📲 Install app';
    b.addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); try { await deferred.userChoice; } catch (_) {} deferred = null; b.remove(); });
    area.prepend(b);
  });
  window.addEventListener('appinstalled', () => { const b = document.getElementById('nk-install'); if (b) b.remove(); });
})();
