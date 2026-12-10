/**
 * Per-game limits: the highest score that is physically reachable after `t` real seconds
 * since the run ticket was issued (score <= base + a*t + b*t^2), plus the longest a ticket may live.
 *
 * Bounds come from each game's scoring code with large headroom, and were checked against every
 * genuine score already on the boards (the best real runs sit far below these lines).
 * `legacy` = the old Firestore collection, read once for the import.
 */
export const GAMES = {
  void_survivors:   { legacy: 'void_survivors_leaderboard',   base: 300,  a: 25,  b: 0,    maxAge: 4 * 3600 }, // kills + 10/s survived (real best ~13/s)
  up_or_lose:       { legacy: 'up_or_lose_leaderboard',       base: 1500, a: 400, b: 0,    maxAge: 2 * 3600 }, // height px (real best ~260/s)
  danmaku_survival: { legacy: 'danmaku_survival_leaderboard', base: 300,  a: 101, b: 0,    maxAge: 2 * 3600 }, // centiseconds survived: exactly 100/s
  ascension:        { legacy: 'ascension_leaderboard',        base: 1999999999, a: 0, b: 0, maxAge: 24 * 3600 }, // idle rating, see ascensionPhaseOk
  neon_serpent:     { legacy: 'neon_serpent_leaderboard',     base: 2000, a: 200, b: 3,    maxAge: 4 * 3600 },
  stack_storm:      { legacy: 'stack_storm_leaderboard',      base: 3000, a: 600, b: 3,    maxAge: 4 * 3600 },
  shatter_break:    { legacy: 'shatter_break_leaderboard',    base: 5000, a: 300, b: 2,    maxAge: 4 * 3600 },
  astro_rampage:    { legacy: 'astro_rampage_leaderboard',    base: 3000, a: 300, b: 2,    maxAge: 4 * 3600 },
  pulse_runner:     { legacy: 'pulse_runner_leaderboard',     base: 5000, a: 400, b: 0.5,  maxAge: 4 * 3600 }, // distance (max 180/s with 2x) + coins + missions
  fusion_2048:      { legacy: 'fusion_2048_leaderboard',      base: 2000, a: 150, b: 0.5,  maxAge: 6 * 3600 },
  last_bastion:     { legacy: 'last_bastion_leaderboard',     base: 3000, a: 300, b: 0.5,  maxAge: 6 * 3600 },
  crypt_delver:     { legacy: 'crypt_delver_leaderboard',     base: 3000, a: 300, b: 0.2,  maxAge: 6 * 3600 },
  drift_city:       { legacy: 'drift_city_leaderboard',       base: 20000, a: 12000, b: 0, maxAge: 2 * 3600 }, // drift ≤ ~7,300/s (390 km/h × 2.5 × ×6 × 1.25) + Time Attack points (1,500 × (240 − t)) + traps, jumps
  road_hopper:      { legacy: 'road_hopper_leaderboard',      base: 30,   a: 14,  b: 0,    maxAge: 2 * 3600 }, // rows (≤ ~8 hops/s) + 5 per coin
  sky_stacker:      { legacy: 'sky_stacker_leaderboard',      base: 5,    a: 2,   b: 0,    maxAge: 2 * 3600 }, // one slab per drop; each slab slides in from the far edge (≥ ~0.8 s)
  helix_drop:       { legacy: 'helix_drop_leaderboard',       base: 20,   a: 40,  b: 0,    maxAge: 2 * 3600 }, // ≤ ~6.5 rings/s at terminal speed × up to 4 per ring (8 when smashing)
  neon_slope:       { legacy: 'neon_slope_leaderboard',       base: 20,   a: 26,  b: 0,    maxAge: 2 * 3600 }, // metres = half the world speed (≤ 24 m/s)
  hoop_flick:       { legacy: 'hoop_flick_leaderboard',       base: 6,    a: 4,   b: 0,    maxAge: 2 * 3600 }, // ≤ 4 pts per shot, each shot ≥ ~1.4 s in the air
  strike:           { legacy: 'strike_leaderboard',           base: 1500, a: 100, b: 0,    maxAge: 1 * 3600 }, // kills*100 + hs*30 + 1000 win
};

export function maxScore(game, t) {
  const r = GAMES[game];
  if (!r) return 0;
  t = Math.max(0, t);
  return Math.min(1999999999, Math.floor(r.base + r.a * t + r.b * t * t));
}

/**
 * Ascension is an idle game whose progress lives in the player's own save, so the server limits how fast
 * a name's rating can climb: at most one protocol phase per 3 minutes of real time since the name first appeared.
 * Rating ≈ phase × 240M + up to ~281M from the other parts.
 */
const PHASE = 240_000_000, EXTRA = 281_000_000, PHASE_SECONDS = 180;
export function ascensionPhaseOk(score, prevScore, firstSeen, ticketStart, now) {
  const phaseLow = Math.max(0, Math.floor((score - EXTRA) / PHASE));
  const prevPhase = Math.floor((prevScore || 0) / PHASE);
  const since = (now - Math.min(firstSeen || ticketStart, ticketStart)) / 1000;
  return phaseLow <= Math.max(prevPhase, 1) + Math.floor(since / PHASE_SECONDS);
}
