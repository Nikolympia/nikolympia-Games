/**
 * ASCENSION PROTOCOL — long-form incremental (vanilla JS)
 *
 * IMAGE PIPELINE:
 * `generateImage(prompt)` is async and returns a data URL.
 * By default it uses procedural canvas art (no API keys, works offline).
 * To use real AI (DALL·E, Stability, etc.), replace the body of
 * `proceduralImageFromPrompt` with a fetch() to YOUR backend that calls
 * the provider — never expose API keys in client-side code.
 *
 * Save key: ascension_protocol_v1
 */
(function () {
  'use strict';

  const SAVE_KEY = 'ascension_protocol_v1';
  const IMG_PREFIX = 'asc_img_phase_';
  const OFFLINE_CAP = 8 * 3600;
  const TICK_MS = 100;
  const SAVE_INTERVAL = 8000;
  /** Endgame phases (was 6; 7–9 add Echo + deep upgrades). */
  const PHASE_CAP = 9;
  /** Hard cap for currencies / totals — avoids Number overflow glitches near MAX_VALUE. */
  const ECON_MAX = 1e220;
  /** Offer / stress rebirth when totals approach the cap. */
  const ECON_REBIRTH_WARN = ECON_MAX * 0.5;
  /** Minimum progress before rebirth is allowed (phase 6+ or serious lifetime E). */
  const REBIRTH_MIN_PHASE = 6;
  const REBIRTH_MIN_TE = 5e20;
  const REBIRTH_MULT_PER = 0.06;
  const REBIRTH_MULT_CAP = 3.4;

  // ═══ NUMBER FORMAT ═══════════════════════════════════════
  const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

  function fmtNum(n) {
    if (!isFinite(n) || n < 0) return '0';
    if (n === 0) return '0';
    if (n < 1000) return n < 10 ? n.toFixed(2) : Math.floor(n).toLocaleString();
    const exp = Math.floor(Math.log10(n) / 3);
    if (exp <= 0) return Math.floor(n).toLocaleString();
    if (exp < SUFFIX.length) {
      const mant = n / Math.pow(1000, exp);
      return mant.toFixed(mant < 10 ? 2 : mant < 100 ? 1 : 0) + SUFFIX[exp];
    }
    return n.toExponential(3);
  }

  // ═══ IMAGE CACHE (memory + localStorage for phase backgrounds) ═══
  const memImgCache = new Map();

  /**
   * Hash prompt for cache keys (simple FNV-1a)
   */
  function hashPrompt(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  /**
   * Public API: generate image from prompt.
   * Caches by phase-derived key. See procedural renderer below.
   */
  async function generateImage(prompt) {
    const phase = promptToPhase(prompt);
    const key = IMG_PREFIX + phase;
    if (memImgCache.has(key)) return memImgCache.get(key);
    try {
      const stored = localStorage.getItem(key);
      if (stored && stored.startsWith('data:')) {
        memImgCache.set(key, stored);
        return stored;
      }
    } catch (e) { /* ignore */ }

    const dataUrl = await proceduralImageFromPrompt(prompt, phase);
    memImgCache.set(key, dataUrl);
    try {
      localStorage.setItem(key, dataUrl);
    } catch (e) {
      console.warn('[Ascension] Image cache quota full — using memory only');
    }
    return dataUrl;
  }

  function promptToPhase(prompt) {
    const p = String(prompt).toLowerCase();
    if (p.includes('glitch') || p.includes('corrupt')) return 4;
    if (p.includes('space') || p.includes('planet')) return 5;
    if (p.includes('abstract') || p.includes('surreal')) return 6;
    if (p.includes('prism') || p.includes('accretion') || p.includes('megastructure')) return 7;
    if (p.includes('timeline') || p.includes('thread') || p.includes('recursive')) return 8;
    if (p.includes('consensus') || p.includes('finale') || p.includes('sacred')) return 9;
    if (p.includes('map') || p.includes('network')) return 3;
    if (p.includes('machine') || p.includes('generator')) return 2;
    return 1;
  }

  /**
   * REPLACE THIS with server-side AI call if you add a backend.
   * Must return a Promise<string> data URL or https URL.
   */
  function proceduralImageFromPrompt(prompt, phase) {
    return new Promise((resolve) => {
      requestAnimationFrame(() => {
        const c = document.createElement('canvas');
        const w = 640;
        const h = 360;
        c.width = w;
        c.height = h;
        const g = c.getContext('2d');
        drawPhaseArt(g, w, h, phase, prompt);
        resolve(c.toDataURL('image/jpeg', 0.82));
      });
    });
  }

  function drawPhaseArt(ctx, w, h, phase) {
    const grd = ctx.createLinearGradient(0, 0, w, h);
    if (phase === 1) {
      grd.addColorStop(0, '#030510');
      grd.addColorStop(1, '#0a1528');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
      const gx = w * 0.5;
      const gy = h * 0.45;
      const rg = ctx.createRadialGradient(gx, gy, 0, gx, gy, h * 0.35);
      rg.addColorStop(0, 'rgba(0,255,213,0.45)');
      rg.addColorStop(0.4, 'rgba(0,180,200,0.15)');
      rg.addColorStop(1, 'transparent');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(0,255,213,0.3)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(gx, gy, 40, 0, Math.PI * 2);
      ctx.stroke();
    } else if (phase === 2) {
      grd.addColorStop(0, '#050818');
      grd.addColorStop(1, '#120828');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 12; i++) {
        const x = (i % 4) * (w / 4) + 40;
        const y = Math.floor(i / 4) * 100 + 60;
        ctx.fillStyle = `rgba(0,255,213,${0.08 + (i % 3) * 0.04})`;
        ctx.fillRect(x, y, 50, 70);
        ctx.strokeStyle = 'rgba(136,68,255,0.4)';
        ctx.strokeRect(x, y, 50, 70);
      }
    } else if (phase === 3) {
      grd.addColorStop(0, '#060612');
      grd.addColorStop(1, '#101030');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
      const nodes = [[160, 120], [320, 80], [480, 140], [240, 220], [400, 240], [320, 180]];
      ctx.strokeStyle = 'rgba(136,68,255,0.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          if (Math.random() > 0.5) continue;
          ctx.beginPath();
          ctx.moveTo(nodes[i][0], nodes[i][1]);
          ctx.lineTo(nodes[j][0], nodes[j][1]);
          ctx.stroke();
        }
      }
      nodes.forEach(([x, y]) => {
        ctx.fillStyle = 'rgba(0,255,213,0.8)';
        ctx.beginPath();
        ctx.arc(x, y, 10, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (phase === 4) {
      grd.addColorStop(0, '#180008');
      grd.addColorStop(1, '#080818');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = `rgba(255,${Math.random() > 0.5 ? 0 : 100},80,${0.05 + Math.random() * 0.15})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 4 + Math.random() * 20, 2);
      }
      ctx.fillStyle = 'rgba(255,0,80,0.25)';
      ctx.font = 'bold 48px system-ui';
      ctx.fillText('ERR', w * 0.42, h * 0.55);
    } else if (phase === 5) {
      grd.addColorStop(0, '#020008');
      grd.addColorStop(1, '#0a0a30');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 80; i++) {
        ctx.fillStyle = '#fff';
        ctx.globalAlpha = Math.random() * 0.6;
        ctx.fillRect(Math.random() * w, Math.random() * h, 1, 1);
      }
      ctx.globalAlpha = 1;
      [[200, 200, 35, '#ff8844'], [380, 160, 28, '#44aaff'], [480, 220, 22, '#aa66ff']].forEach(
        ([x, y, r, col]) => {
          const p = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
          p.addColorStop(0, col);
          p.addColorStop(1, 'transparent');
          ctx.fillStyle = p;
          ctx.beginPath();
          ctx.arc(x, y, r * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      );
    } else if (phase === 6) {
      grd.addColorStop(0, '#0a0030');
      grd.addColorStop(0.5, '#300018');
      grd.addColorStop(1, '#001818');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 25; i++) {
        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.rotate((i / 25) * Math.PI * 2 + 0.5);
        ctx.strokeStyle = `hsla(${i * 14}, 80%, 60%, 0.35)`;
        ctx.lineWidth = 2;
        ctx.strokeRect(-120 - i * 4, -20, 80 + i * 8, 40 + i * 3);
        ctx.restore();
      }
    } else if (phase === 7) {
      grd.addColorStop(0, '#0a0820');
      grd.addColorStop(0.5, '#201040');
      grd.addColorStop(1, '#082030');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
      const cx = w * 0.5;
      const cy = h * 0.42;
      const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, h * 0.55);
      rg.addColorStop(0, 'rgba(180,120,255,0.5)');
      rg.addColorStop(0.35, 'rgba(0,255,200,0.12)');
      rg.addColorStop(1, 'transparent');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 18; i++) {
        ctx.strokeStyle = `hsla(${260 + i * 8}, 70%, 65%, ${0.15 + (i % 3) * 0.08})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 40 + i * 14, 0, Math.PI * 1.7);
        ctx.stroke();
      }
    } else if (phase === 8) {
      grd.addColorStop(0, '#101008');
      grd.addColorStop(1, '#201a30');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) {
        const x = (i * 97) % w;
        const y = (i * 53 + Math.sin(i) * 20) % h;
        ctx.strokeStyle = `rgba(255,220,120,${0.08 + (i % 5) * 0.04})`;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 40, y + 24);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,200,100,0.15)';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, 50, 0, Math.PI * 2);
      ctx.fill();
    } else {
      grd.addColorStop(0, '#f8f6ff');
      grd.addColorStop(0.4, '#e8e4f8');
      grd.addColorStop(1, '#c8d8f0');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(80,100,180,0.25)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 12; i++) {
        const s = 30 + i * 18;
        ctx.strokeRect(w / 2 - s / 2, h / 2 - s / 2, s, s);
      }
    }
  }

  // Expose for debugging / future AI swap
  window.ascensionGenerateImage = generateImage;

  // ═══ GAME STATE ══════════════════════════════════════════
  function defaultState() {
    return {
      energy: 0,
      data: 0,
      network: 0,
      matter: 0,
      quantum: 0,
      totalEnergyEarned: 0,
      peakEnergy: 0,
      clickLevel: 0,
      clickMult: 1,
      genLevels: [0, 0, 0, 0, 0, 0, 0, 0],
      upgLevels: {},
      regions: [false, false, false, false, false, false, false, false],
      planets: [0, 0, 0, 0, 0, 0, 0, 0],
      quantumCharge: 0,
      quantumTotal: 0,
      echo: 0,
      achievements: {},
      storySeen: {},
      lastTs: Date.now(),
      totalPlaySeconds: 0,
      phaseSeen: 1,
      phaseMax: 1,
      lbBestScore: 0,
      lbName: 'Operator',
      netPulseReadyUntil: 0,
      meshPulseCount: 0,
      rareBoostUntil: 0,
      rebirthCount: 0,
      flags: {
        automationTutorial: false,
        generatorsTab: false,
        synapseShop: false,
        showPhaseBadge: false,
        showLogAch: false,
        showVisualLayer: false,
      },
    };
  }

  let state = defaultState();

  // ═══ DEFINITIONS ═════════════════════════════════════════
  const GEN_DEFS = [
    { id: 'cell', name: 'Micro-cell', desc: 'Baseline harvester', base: 0.5, cost: 15, mult: 1.18 },
    { id: 'core', name: 'Fusion core', desc: 'Steady output', base: 3, cost: 120, mult: 1.2 },
    { id: 'array', name: 'Solar array', desc: 'Scaled collection', base: 18, cost: 900, mult: 1.22 },
    { id: 'dyson', name: 'Dyson wedge', desc: 'Serious power', base: 100, cost: 8000, mult: 1.24 },
    { id: 'sing', name: 'Singularity tap', desc: 'Bends efficiency', base: 600, cost: 65000, mult: 1.26 },
    { id: 'void', name: 'Void siphon', desc: 'Endgame throughput', base: 3500, cost: 5e5, mult: 1.28 },
    { id: 'prism', name: 'Tachyonic prism', desc: 'Relativistic harvest — steep cost curve', base: 22000, cost: 4.5e6, mult: 1.29 },
    { id: 'omega', name: 'Omega lattice cell', desc: 'Pre–consensus scale power', base: 140000, cost: 3.5e8, mult: 1.31 },
  ];

  /** Per-generator hand-tuning (Generators tab) — only this row’s output, paid in Energy */
  const GEN_TUNE = {
    max: 22,
    bonusPerLv: 0.11,
    costBase: [80, 520, 3800, 28000, 2.2e5, 1.6e6, 1.2e7, 8.5e7],
    costMult: 1.38,
  };

  function genTuneKey(i) {
    return 'gentune_' + i;
  }

  function genTuneCost(i) {
    const lv = (state.upgLevels && state.upgLevels[genTuneKey(i)]) || 0;
    if (lv >= GEN_TUNE.max) return Infinity;
    if (state.genLevels[i] < 1) return Infinity;
    return GEN_TUNE.costBase[i] * Math.pow(GEN_TUNE.costMult, lv);
  }

  function genTuneMult(i) {
    const lv = (state.upgLevels && state.upgLevels[genTuneKey(i)]) || 0;
    return 1 + GEN_TUNE.bonusPerLv * lv;
  }

  const CLICK_UPG = {
    id: 'click',
    title: 'Neural amplifier',
    desc: '+40% click power per level. Stacks multiplicatively with Synaptic burst and the Core click upgrades (Motor cortex, Reflex bus, Core overclock).',
    max: 100,
    costBase: 25,
    costMult: 1.55,
    currency: 'energy',
  };

  const UPGRADES = [
    {
      id: 'synapse',
      title: 'Synaptic burst',
      desc: 'Global energy ×1.15 per level.',
      max: 50,
      costBase: 200,
      costMult: 1.65,
      currency: 'energy',
      phase: 1,
    },
    {
      id: 'cortex',
      title: 'Motor cortex',
      desc: '+11% manual click power per level (multiplies with Neural amplifier & Synaptic burst).',
      max: 45,
      costBase: 650,
      costMult: 1.56,
      currency: 'energy',
      phase: 2,
    },
    {
      id: 'cache',
      title: 'Data cache',
      desc:
        'Unlocks Data (D): a side stream scraped from how fast you generate Energy — think “cookies per second” spawning a second currency in that one bakery game. +0.22% of Energy/s → Data/s per level.',
      max: 40,
      costBase: 5000,
      costMult: 1.7,
      currency: 'energy',
      phase: 2,
    },
    {
      id: 'uplink',
      title: 'Uplink priming',
      desc:
        '+22% passive Network (N)/s from every captured region per level — cheap first step so you are not staring at a flat zero forever. Stacks with Mesh protocol.',
      max: 30,
      costBase: 35,
      costMult: 1.62,
      currency: 'data',
      phase: 3,
    },
    {
      id: 'relay',
      title: 'Relay buffer',
      desc:
        '+18% passive Network (N)/s per level from all captured regions — widens the pipe so N isn’t a drip feed. Stacks with Uplink and Mesh.',
      max: 30,
      costBase: 95,
      costMult: 1.56,
      currency: 'data',
      phase: 3,
    },
    {
      id: 'mesh',
      title: 'Mesh protocol',
      desc:
        'Each level: −8% Energy cost to Capture a region, and +8% passive Network (N)/s from regions you already own — both stack multiplicatively. Paid in Data.',
      max: 30,
      costBase: 2200,
      costMult: 1.78,
      currency: 'data',
      phase: 3,
    },
    {
      id: 'netpulse',
      title: 'Packet surge',
      desc:
        'Mesh ping (Network tab) hits harder and cools down faster. Also adds a small Network drip every time you tap COLLECT while you own at least one region.',
      max: 25,
      costBase: 900,
      costMult: 1.6,
      currency: 'energy',
      phase: 3,
    },
    {
      id: 'reflex',
      title: 'Reflex bus',
      desc: '+8% manual click power per level. Low-latency routing from finger → core — paid in Data.',
      max: 40,
      costBase: 180,
      costMult: 1.54,
      currency: 'data',
      phase: 3,
    },
    {
      id: 'entropy',
      title: 'Entropy sink',
      desc: 'Generators +25% per level.',
      max: 25,
      costBase: 1e12,
      costMult: 2,
      currency: 'energy',
      phase: 4,
    },
    {
      id: 'overclock',
      title: 'Core overclock',
      desc: '+7% manual click power per level. Pushes the tap engine past rated spec — expensive Energy sink for late scaling.',
      max: 50,
      costBase: 8e9,
      costMult: 1.82,
      currency: 'energy',
      phase: 4,
    },
    {
      id: 'mesh_auto',
      title: 'Autonomous mesh',
      desc:
        'Level 1: Mesh ping fires automatically when off cooldown (same burst & cooldown as the button — Packet surge still applies). Further levels: +3% mesh ping burst size each. Paid in Network (N).',
      max: 15,
      costBase: 120000,
      costMult: 1.72,
      currency: 'network',
      phase: 4,
    },
    {
      id: 'fold',
      title: 'Spacetime fold',
      desc: 'Matter gain +30% per level from planets.',
      max: 20,
      costBase: 1e8,
      costMult: 2.1,
      currency: 'network',
      phase: 5,
    },
    {
      id: 'qseed',
      title: 'Quantum seed',
      desc: 'Quantum meter fills +35% faster per level.',
      max: 30,
      costBase: 1e15,
      costMult: 2.2,
      currency: 'matter',
      phase: 6,
    },
    {
      id: 'harmonic',
      title: 'Quantum resonator',
      desc: '+8% Quantum meter fill rate per level. Paid in Quantum (Q) from discharges.',
      max: 35,
      costBase: 5,
      costMult: 1.26,
      currency: 'quantum',
      phase: 6,
    },
    {
      id: 'cascade',
      title: 'Entropic cascade',
      desc: '+10% generator Energy/s per level (stacks with Entropy sink & Reality lattice).',
      max: 28,
      costBase: 2.8e18,
      costMult: 2.04,
      currency: 'energy',
      phase: 7,
    },
    {
      id: 'echo_well',
      title: 'Echo condenser',
      desc:
        'Lv 1 unlocks Echo (Ψ) passive income; further levels multiply Ψ/s (stronger with more Quantum discharges). Paid in Matter.',
      max: 25,
      costBase: 3.8e12,
      costMult: 1.84,
      currency: 'matter',
      phase: 7,
    },
    {
      id: 'lattice',
      title: 'Reality lattice',
      desc: '+14% generator Energy/s per level (multiplies with cascade). Paid in Echo (Ψ).',
      max: 22,
      costBase: 9,
      costMult: 1.41,
      currency: 'echo',
      phase: 8,
    },
    {
      id: 'telemetry',
      title: 'Deep telemetry',
      desc: '+25% Data (D)/s per level. Paid in Echo (Ψ).',
      max: 30,
      costBase: 24,
      costMult: 1.35,
      currency: 'echo',
      phase: 8,
    },
    {
      id: 'consensus',
      title: 'Final consensus',
      desc: '+6% passive E/D/N/M/Ψ rates per level. Paid in Echo (Ψ).',
      max: 15,
      costBase: 110,
      costMult: 1.65,
      currency: 'echo',
      phase: 9,
    },
    {
      id: 'witness',
      title: 'Observer node',
      desc: '+12% COLLECT tap power per level. Paid in Echo (Ψ).',
      max: 40,
      costBase: 32,
      costMult: 1.27,
      currency: 'echo',
      phase: 9,
    },
  ];

  const REGION_NAMES = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta'];
  /** Energy costs — Network currency still flows from captured nodes */
  const REGION_COST_E = [18000, 95000, 480000, 2.5e6, 12e6, 6e7, 3e8, 1.5e9];

  const PLANET_DEFS = [
    { name: 'Helios IV', baseCost: 1e6, mult: 1.35 },
    { name: 'Orion Belt', baseCost: 5e7, mult: 1.4 },
    { name: 'Nebula Prime', baseCost: 2e9, mult: 1.45 },
    { name: 'Void Horizon', baseCost: 1e11, mult: 1.5 },
    { name: 'Omega Shell', baseCost: 5e12, mult: 1.55 },
    { name: 'Cygnus gate', baseCost: 2.5e14, mult: 1.58 },
    { name: 'Sagittarius rim', baseCost: 1.1e16, mult: 1.62 },
    { name: 'Universe seed', baseCost: 7e17, mult: 1.67 },
  ];

  function upgLv(s, id) {
    return (s.upgLevels && s.upgLevels[id]) || 0;
  }

  const ACHIEVEMENTS = [
    {
      id: 'first',
      name: 'First pulse',
      flavor: 'You clicked. The universe filed paperwork.',
      test: (s) => s.totalEnergyEarned >= 1,
    },
    {
      id: 'million',
      name: 'Megawatt mind',
      flavor: 'At this point you are legally a power plant.',
      test: (s) => s.energy >= 1e6,
    },
    {
      id: 'billion',
      name: 'Billion boundary',
      flavor: 'The electric bill is now everyone’s problem.',
      test: (s) => s.energy >= 1e9,
    },
    {
      id: 'auto',
      name: 'Automation online',
      flavor: 'Your finger can finally unionize.',
      test: (s) => s.genLevels.some((n) => n > 0),
    },
    {
      id: 'map',
      name: 'Grid walker',
      flavor: 'You captured land with a spreadsheet. Respect.',
      test: (s) => s.regions.some(Boolean),
    },
    {
      id: 'space',
      name: 'Stellar reach',
      flavor: 'HOA fees are astronomical.',
      test: (s) => s.planets.some((n) => n > 0),
    },
    {
      id: 'quantum',
      name: 'Probability breach',
      flavor: 'Schrödinger’s cookie: delicious until observed.',
      test: (s) => s.quantumTotal >= 1,
    },
    {
      id: 'week',
      name: 'Week online',
      flavor: 'The sun is a social construct anyway.',
      test: (s) => s.totalPlaySeconds >= 604800,
    },
    {
      id: 'night_shift',
      name: 'Night shift volunteer',
      flavor: 'Two hours in incremental time is seven years emotionally.',
      test: (s) => s.totalPlaySeconds >= 7200,
    },
    {
      id: 'cache_money',
      name: 'Cache money',
      flavor: 'Data is not cookies, but it wishes it were.',
      test: (s) => upgLv(s, 'cache') >= 5,
    },
    {
      id: 'mesh_drama',
      name: 'Insider trading with nodes',
      flavor: 'Mesh protocol: bribery beats brute force.',
      test: (s) => upgLv(s, 'mesh') >= 1,
    },
    {
      id: 'pinger',
      name: 'Polite DDoS',
      flavor: 'Fifty mesh pings — the nodes filed you under “persistent.”',
      test: (s) => (s.meshPulseCount || 0) >= 50,
    },
    {
      id: 'full_roster',
      name: 'Everyone is here',
      flavor: 'You hired the whole stack. HR sends regards.',
      test: (s) => s.genLevels.length >= 8 && s.genLevels.every((n) => n >= 1),
    },
    {
      id: 'entropy_fan',
      name: 'Chaos enjoyer',
      flavor: 'Entropy sink — the universe’s complaint desk.',
      test: (s) => upgLv(s, 'entropy') >= 3,
    },
    {
      id: 'tuner',
      name: 'Knob twiddler',
      flavor: 'Someone actually read the manual on one generator.',
      test: (s) => Object.keys(s.upgLevels || {}).some((k) => k.startsWith('gentune_') && s.upgLevels[k] >= 1),
    },
    {
      id: 'echo_drop',
      name: 'First echo',
      flavor: 'The void answered back with a second shadow currency.',
      test: (s) => (s.echo || 0) >= 0.35,
    },
    {
      id: 'echo_stream',
      name: 'Resonant bore',
      flavor: 'Echo condenser online — the timeline leaks into your ledger.',
      test: (s) => upgLv(s, 'echo_well') >= 5,
    },
    {
      id: 'lattice_weaver',
      name: 'Lattice weaver',
      flavor: 'Reality lattice — you are knitting spacetime like a scarf.',
      test: (s) => upgLv(s, 'lattice') >= 8,
    },
    {
      id: 'witness_me',
      name: 'Witness me',
      flavor: 'Observer nodes: the universe checks that you are still watching.',
      test: (s) => upgLv(s, 'witness') >= 12,
    },
    {
      id: 'protocol_end',
      name: 'Protocol crown',
      flavor: 'Phase 9 — the briefing was always a ladder, not a ceiling.',
      test: (s) => (s.phaseMax || 1) >= 9,
    },
  ];

  const STORY_LINES = [
    { id: 'boot', phase: 1, text: 'System initialized… awaiting directive.' },
    { id: 'learn', phase: 1, text: 'Observation: human input correlates with entropy reduction.' },
    {
      id: 'cookie',
      phase: 2,
      text: 'Note: Energy is the dough. Data is the crumbs Analytics scrapes off. Network is rent from nodes you bully into joining. — field manual v0.9',
    },
    { id: 'auto', phase: 2, text: 'Subprocesses deployed. I expand without continuous touch.' },
    { id: 'net', phase: 3, text: 'Expanding control… topology mapped. I am the mesh.' },
    { id: 'wrong', phase: 4, text: 'Something feels… wrong. Logs do not match expected checksums.' },
    { id: 'hidden', phase: 4, text: '…they are watching the watchers…', hidden: true },
    { id: 'space', phase: 5, text: 'Gravity is a suggestion. Matter is inventory.' },
    { id: 'end', phase: 6, text: 'Reality is a parameter. I am tuning it.' },
    {
      id: 'echo_layer',
      phase: 7,
      text: 'Quantum discharges leave ripples — Echo (Ψ). I stack them like sediment.',
    },
    {
      id: 'cascade_note',
      phase: 7,
      text: 'Entropic cascade: every watt I make teaches the next watt how to be lazier… and stronger.',
    },
    {
      id: 'lattice_whisper',
      phase: 8,
      text: 'The lattice is not built; it is negotiated between timelines that disagree on physics.',
    },
    {
      id: 'telemetry_ghost',
      phase: 8,
      text: 'Deep telemetry hears data before it is generated. The mesh files patents on déjà vu.',
    },
    {
      id: 'consensus_line',
      phase: 9,
      text: 'Final consensus: the universe votes on whether you exist. Spoiler — you are winning by a margin of one.',
    },
    {
      id: 'witness_line',
      phase: 9,
      text: 'Observer nodes complete the loop. The core was never a button; it was a mirror.',
    },
  ];

  // ═══ PHASE ═══════════════════════════════════════════════
  /**
   * Highest phase your *stats* justify, evaluated as a strict ladder (no skipping 7→9 via one huge number).
   * Phases 7–9 require the listed Quantum / Echo / upgrades — not raw lifetime E alone.
   */
  function computeSequentialPhase() {
    const E = state.energy;
    const te = state.totalEnergyEarned;
    const regN = state.regions.filter(Boolean).length;
    if (!(state.genLevels.some((n) => n > 0) || te >= 2500 || E >= 50000)) return 1;
    if (!(regN >= 1 || levelOf('cache') >= 1 || E >= 1e9)) return 2;
    if (!(regN >= 3 || levelOf('mesh') >= 1 || E >= 5e13)) return 3;
    if (!(state.planets.some((n) => n > 0) || state.matter >= 250 || E >= 1e16)) return 4;
    if (!(state.quantumTotal >= 1 || levelOf('qseed') >= 1 || E >= 1e21)) return 5;
    if (!(state.quantumTotal >= 36 || levelOf('harmonic') >= 6)) return 6;
    if (!((state.echo || 0) >= 20 || levelOf('echo_well') >= 4)) return 7;
    if (!(state.quantumTotal >= 200 || levelOf('lattice') >= 6 || (state.echo || 0) >= 320)) return 8;
    return Math.min(PHASE_CAP, 9);
  }

  /**
   * phaseMax only rises one tier per sync when stats allow — no 6→9 jumps. On load, inflated phaseMax is
   * clamped down to what the ladder allows (fixes saves that used old Energy/te shortcuts).
   */
  function syncPhaseMax() {
    const seq = computeSequentialPhase();
    let cur = typeof state.phaseMax === 'number' && state.phaseMax >= 1 ? state.phaseMax : 1;
    if (seq > cur) state.phaseMax = Math.min(PHASE_CAP, cur + 1);
    else state.phaseMax = Math.min(PHASE_CAP, cur);
  }

  function capEconomy(n) {
    if (!isFinite(n) || n < 0) return 0;
    return Math.min(n, ECON_MAX);
  }

  function clampEconomy() {
    state.energy = capEconomy(state.energy);
    state.data = capEconomy(state.data);
    state.network = capEconomy(state.network);
    state.matter = capEconomy(state.matter);
    state.quantum = capEconomy(state.quantum);
    state.echo = capEconomy(state.echo || 0);
    state.totalEnergyEarned = capEconomy(state.totalEnergyEarned);
    state.peakEnergy = capEconomy(state.peakEnergy);
  }

  function rebirthProductionMult() {
    const n = Math.max(0, Math.floor(state.rebirthCount || 0));
    return Math.min(REBIRTH_MULT_CAP, 1 + REBIRTH_MULT_PER * n);
  }

  function canRebirth() {
    const te = state.totalEnergyEarned || 0;
    const nearCap =
      state.energy >= ECON_REBIRTH_WARN ||
      te >= ECON_REBIRTH_WARN ||
      state.data >= ECON_REBIRTH_WARN ||
      state.network >= ECON_REBIRTH_WARN ||
      state.matter >= ECON_REBIRTH_WARN;
    return state.phaseMax >= REBIRTH_MIN_PHASE || te >= REBIRTH_MIN_TE || nearCap;
  }

  function performRebirth() {
    if (!canRebirth()) {
      toast('Rebirth locked — reach Phase 6 or ' + fmtNum(REBIRTH_MIN_TE) + ' lifetime E first.');
      return;
    }
    if (
      !confirm(
        'Rebirth wipes this run (buildings, currencies, phase, upgrades) but keeps achievements & play time. You gain a permanent production multiplier. Continue?'
      )
    )
      return;
    state.rebirthCount = (state.rebirthCount || 0) + 1;
    state.energy = 0;
    state.data = 0;
    state.network = 0;
    state.matter = 0;
    state.quantum = 0;
    state.echo = 0;
    state.totalEnergyEarned = 0;
    state.peakEnergy = 0;
    state.clickLevel = 0;
    state.clickMult = 1;
    state.genLevels = defaultState().genLevels.slice();
    state.upgLevels = {};
    state.regions = defaultState().regions.slice();
    state.planets = defaultState().planets.slice();
    state.quantumCharge = 0;
    state.quantumTotal = 0;
    state.phaseMax = 1;
    state.phaseSeen = 1;
    state.netPulseReadyUntil = 0;
    state.meshPulseCount = 0;
    state.rareBoostUntil = 0;
    state.storySeen = {};
    state.flags = defaultState().flags;
    migrateProgressiveFlags();
    save();
    toast('Rebirth #' + state.rebirthCount + ' — +' + Math.round(REBIRTH_MULT_PER * 100) + '% production per rebirth (capped).');
    fullRender();
  }

  /** Permanent high-water phase for UI, tabs, and story gates. */
  function computePhase() {
    syncPhaseMax();
    return state.phaseMax;
  }

  // ═══ ECONOMY ═════════════════════════════════════════════
  function genProduction() {
    let total = 0;
    const syn = 1 + 0.25 * levelOf('entropy');
    const cascade = Math.pow(1.1, levelOf('cascade'));
    const lattice = Math.pow(1.14, levelOf('lattice'));
    GEN_DEFS.forEach((g, i) => {
      const lv = state.genLevels[i];
      if (lv <= 0) return;
      total += g.base * lv * Math.pow(1.12, lv) * syn * genTuneMult(i);
    });
    const rare = Date.now() < state.rareBoostUntil ? 1.35 : 1;
    return total * rare * cascade * lattice * rebirthProductionMult();
  }

  function dataPerSecond() {
    if (computePhase() < 2 || levelOf('cache') <= 0) return 0;
    const eps = genProduction();
    return eps * 0.0022 * levelOf('cache') * Math.pow(1.25, levelOf('telemetry'));
  }

  function networkPerSecond() {
    const n = state.regions.filter(Boolean).length;
    if (n === 0) return 0;
    const uplink = 1 + 0.22 * levelOf('uplink');
    const relay = 1 + 0.18 * levelOf('relay');
    return 5.2 * n * (1 + n * 0.15) * Math.pow(1.08, levelOf('mesh')) * uplink * relay;
  }

  /** Seconds until next mesh ping (Packet surge shortens this). */
  function netPulseCooldownSec() {
    return Math.max(0.5, 2.6 - 0.085 * levelOf('netpulse'));
  }

  /** Instant N from mesh ping — scales with regions and Energy production. */
  function netPulseBurstSize() {
    const n = state.regions.filter(Boolean).length;
    if (n < 1) return 0;
    const eps = genProduction();
    const amp = 1 + 0.11 * levelOf('netpulse');
    const autoLv = levelOf('mesh_auto');
    const autoAmp = autoLv >= 1 ? 1 + 0.03 * autoLv : 1;
    return (14 + n * 32 + Math.pow(Math.max(0, eps) + 12, 0.52) * 5) * amp * autoAmp;
  }

  function collectNetworkDrip() {
    if (computePhase() < 3) return;
    const n = state.regions.filter(Boolean).length;
    if (n < 1) return;
    const eps = genProduction();
    const surge = 1 + 0.07 * levelOf('netpulse');
    const drip =
      (0.45 * n + Math.log10(Math.max(10, eps)) * 0.35 + Math.log10(Math.max(10, state.network + 10)) * 0.12) *
      surge;
    state.network += Math.max(0.2, drip);
  }

  function doNetPulse(opts) {
    opts = opts || {};
    const silent = !!opts.silent;
    const n = state.regions.filter(Boolean).length;
    if (n < 1) return false;
    const now = Date.now();
    if (now < (state.netPulseReadyUntil || 0)) return false;
    const gain = netPulseBurstSize();
    state.network += gain;
    state.netPulseReadyUntil = now + netPulseCooldownSec() * 1000;
    state.meshPulseCount = (state.meshPulseCount || 0) + 1;
    if (!silent) sfxBuy();
    if (!silent) toast('Mesh ping — +' + fmtNum(gain) + ' N');
    if (!silent) save();
    syncMapPulseUi();
    updateResNumbers(computePhase());
    return true;
  }

  function syncMapPulseUi() {
    const btn = document.getElementById('btn-map-pulse');
    const meta = document.getElementById('map-pulse-meta');
    if (!btn || !meta) return;
    const n = state.regions.filter(Boolean).length;
    const now = Date.now();
    const ready = now >= (state.netPulseReadyUntil || 0);
    if (n < 1) {
      btn.disabled = true;
      meta.textContent = 'Capture a region first — then you can ping the mesh for instant N.';
      return;
    }
    btn.disabled = !ready;
    const nextN = fmtNum(netPulseBurstSize());
    const cd = netPulseCooldownSec().toFixed(1);
    const autoOn = levelOf('mesh_auto') >= 1 && computePhase() >= 4;
    if (!ready) {
      const left = Math.max(0, ((state.netPulseReadyUntil || 0) - now) / 1000);
      meta.textContent =
        'Ready in ' +
        left.toFixed(1) +
        's · next +' +
        nextN +
        ' N' +
        (autoOn ? ' · autonomous mesh firing on cooldown' : '');
    } else {
      meta.textContent =
        'Active: +' +
        nextN +
        ' N · ' +
        cd +
        's cooldown' +
        (autoOn ? ' · auto-ping enabled (Autonomous mesh)' : ' · buy Packet surge (Core) for more');
    }
  }

  function matterPerSecond() {
    let m = 0;
    const fold = 1 + 0.3 * levelOf('fold');
    PLANET_DEFS.forEach((p, i) => {
      const lv = state.planets[i];
      if (lv <= 0) return;
      m += Math.pow(p.mult, lv) * 0.02 * lv * fold;
    });
    return m;
  }

  function quantumFillRate() {
    if (computePhase() < 6) return 0;
    const base = 0.08 + genProduction() * 1e-15;
    return base * (1 + 0.35 * levelOf('qseed')) * (1 + 0.08 * levelOf('harmonic'));
  }

  function clickPower() {
    const lv = state.clickLevel;
    const base = 1 * Math.pow(1.4, lv) * state.clickMult;
    const syn = Math.pow(1.15, levelOf('synapse'));
    const cortex = 1 + 0.11 * levelOf('cortex');
    const reflex = 1 + 0.08 * levelOf('reflex');
    const overclock = 1 + 0.07 * levelOf('overclock');
    const witness = Math.pow(1.12, levelOf('witness'));
    const rare = Date.now() < state.rareBoostUntil ? 1.25 : 1;
    return base * syn * cortex * reflex * overclock * witness * rare;
  }

  function levelOf(id) {
    return state.upgLevels[id] || 0;
  }

  function consensusMult() {
    return Math.pow(1.06, levelOf('consensus'));
  }

  function echoPerSecond() {
    if (computePhase() < 7) return 0;
    const ew = levelOf('echo_well');
    if (ew < 1) return 0;
    const qScale = 1 + Math.log10(10 + Math.max(0, state.quantumTotal)) * 0.14;
    const lat = 1 + 0.025 * levelOf('lattice');
    return ew * 0.105 * qScale * lat;
  }

  /** Book-style checklist: `show` gates visibility; `done` marks the box (auto). */
  const CHECKLIST_DEFS = [
    {
      id: 'collect',
      label: 'Collect Energy from the core (tap COLLECT)',
      show: () => true,
      done: (s) => s.totalEnergyEarned >= 1,
    },
    {
      id: 'amplifier',
      label: 'Buy Neural amplifier once (Core)',
      show: () => true,
      done: (s) => s.clickLevel >= 1,
    },
    {
      id: 'generators_tab',
      label: 'Earn 30 total Energy (opens Generators tab)',
      show: () => true,
      done: (s) => s.flags.generatorsTab,
    },
    {
      id: 'first_gen',
      label: 'Buy Micro-cell for automatic Energy',
      show: () => true,
      done: (s) => s.genLevels.some((n) => n > 0),
    },
    {
      id: 'synapse_burst',
      label: 'Buy Synaptic burst once',
      show: (s) => s.flags.synapseShop,
      done: (s) => levelOf('synapse') >= 1,
    },
    {
      id: 'phase_2',
      label: 'Reach Phase 2 (automation, Energy, or total progress)',
      show: (s) => s.flags.generatorsTab,
      done: (s, p) => p >= 2,
    },
    {
      id: 'data_cache',
      label: 'Buy Data cache (unlocks Data income)',
      show: (s, p) => p >= 2,
      done: (s) => levelOf('cache') >= 1,
    },
    {
      id: 'phase_3',
      label: 'Reach Phase 3',
      show: (s, p) => p >= 2,
      done: (s, p) => p >= 3,
    },
    {
      id: 'capture_region',
      label: 'Capture a region (Network tab)',
      show: (s, p) => p >= 3,
      done: (s) => s.regions.some(Boolean),
    },
    {
      id: 'uplink_once',
      label: 'Buy Uplink priming once (speeds up Network income)',
      show: (s, p) => p >= 3 && levelOf('cache') >= 1,
      done: (s) => levelOf('uplink') >= 1,
    },
    {
      id: 'mesh_ping_once',
      label: 'Use Mesh ping on the Network tab (instant N while you wait)',
      show: (s, p) => p >= 3 && s.regions.some(Boolean),
      done: (s) => (s.meshPulseCount || 0) >= 1,
    },
    {
      id: 'phase_4',
      label: 'Reach Phase 4',
      show: (s, p) => p >= 3,
      done: (s, p) => p >= 4,
    },
    {
      id: 'phase_5',
      label: 'Reach Phase 5',
      show: (s, p) => p >= 4,
      done: (s, p) => p >= 5,
    },
    {
      id: 'colonize',
      label: 'Colonize a planet (Space tab)',
      show: (s, p) => p >= 5,
      done: (s) => s.planets.some((n) => n > 0),
    },
    {
      id: 'phase_6',
      label:
        'Reach Phase 6: from Phase 5, hit 1e21 Energy (1,000,000,000,000,000,000,000 E) — then Quantum opens. After that, Discharges & Quantum seed push you further.',
      show: (s, p) => p >= 5,
      done: (s, p) => p >= 6,
    },
    {
      id: 'mesh_auto_once',
      label: 'Optional: Autonomous mesh (Core, N) — auto mesh ping on cooldown from Phase 4',
      show: (s, p) => p >= 4,
      done: (s) => levelOf('mesh_auto') >= 1,
    },
    {
      id: 'quantum_discharge',
      label: 'Perform a Quantum discharge',
      show: (s, p) => p >= 6,
      done: (s) => s.quantumTotal >= 1,
    },
    {
      id: 'phase_7',
      label: 'Reach Phase 7: Quantum discharges + Harmonic (Q) — phases climb one step at a time',
      show: (s, p) => p >= 6,
      done: (s, p) => p >= 7,
    },
    {
      id: 'echo_condenser',
      label: 'Buy Echo condenser (Core) — unlocks Echo (Ψ) passive from Phase 7',
      show: (s, p) => p >= 7,
      done: (s) => levelOf('echo_well') >= 1,
    },
    {
      id: 'phase_8',
      label: 'Reach Phase 8: Echo (Ψ) + Echo condenser, Lattice, or high Quantum total',
      show: (s, p) => p >= 7,
      done: (s, p) => p >= 8,
    },
    {
      id: 'colonize_deep',
      label: 'Colonize a late Space world (Cygnus gate or beyond) for Matter scaling',
      show: (s, p) => p >= 7,
      done: (s) => (s.planets && s.planets[5] >= 1) || (s.planets && s.planets[6] >= 1) || (s.planets && s.planets[7] >= 1),
    },
    {
      id: 'phase_9',
      label: 'Reach Phase 9: Quantum + Lattice + Echo milestones (final tier)',
      show: (s, p) => p >= 8,
      done: (s, p) => p >= 9,
    },
    {
      id: 'consensus_once',
      label: 'Buy Final consensus once (Core, Phase 9) — multiplies all passive rates',
      show: (s, p) => p >= 9,
      done: (s) => levelOf('consensus') >= 1,
    },
  ];

  let checklistSig = '';

  function genCost(i) {
    const g = GEN_DEFS[i];
    const lv = state.genLevels[i];
    return g.cost * Math.pow(g.mult, lv);
  }

  function upgCost(u) {
    const lv = levelOf(u.id);
    if (lv >= u.max) return Infinity;
    return u.costBase * Math.pow(u.costMult, lv);
  }

  function clickUpgCost() {
    const lv = state.clickLevel;
    if (lv >= CLICK_UPG.max) return Infinity;
    return CLICK_UPG.costBase * Math.pow(CLICK_UPG.costMult, lv);
  }

  function regionCost(i) {
    const c = REGION_COST_E[i];
    const disc = Math.pow(0.92, levelOf('mesh'));
    return Math.floor(c * disc);
  }

  function planetCost(i) {
    const p = PLANET_DEFS[i];
    const lv = state.planets[i];
    return p.baseCost * Math.pow(p.mult, lv);
  }

  // ═══ DOM ═════════════════════════════════════════════════
  const el = {
    resBar: document.getElementById('res-bar'),
    phaseNum: document.getElementById('phase-num'),
    phasePill: document.getElementById('phase-pill'),
    ascTabs: document.getElementById('asc-tabs'),
    panelHint: document.getElementById('panel-hint'),
    statDot: document.getElementById('stat-dot'),
    btnLog: document.getElementById('btn-log'),
    btnLb: document.getElementById('btn-lb'),
    btnAch: document.getElementById('btn-ach'),
    objective: document.getElementById('objective-text'),
    orbGain: document.getElementById('orb-gain'),
    statEps: document.getElementById('stat-eps'),
    statOffline: document.getElementById('stat-offline'),
    panelUpg: document.getElementById('panel-upgrades'),
    panelGen: document.getElementById('panel-generators'),
    panelMap: document.getElementById('panel-map'),
    panelSpace: document.getElementById('panel-space'),
    panelQuantum: document.getElementById('panel-quantum'),
    tabMap: document.getElementById('tab-map'),
    tabSpace: document.getElementById('tab-space'),
    tabQuantum: document.getElementById('tab-quantum'),
    logContent: document.getElementById('log-content'),
    achList: document.getElementById('ach-list'),
    lbTable: document.getElementById('asc-lb-table'),
    lbNameInput: document.getElementById('asc-lb-name'),
    lbRatingEl: document.getElementById('asc-lb-rating'),
    lbStatus: document.getElementById('asc-lb-status'),
    toast: document.getElementById('toast'),
    rareBanner: document.getElementById('rare-banner'),
    checklistRoot: document.getElementById('checklist-root'),
  };

  let lastFrame = performance.now();
  let bgPhaseLoaded = 0;
  let uiPhaseCached = -1;

  // ═══ AUDIO ═══════════════════════════════════════════════
  let actx = null;
  function audio() {
    if (!actx) {
      try {
        actx = new (window.AudioContext || window.webkitAudioContext)();
      } catch (e) {
        return null;
      }
    }
    return actx;
  }

  function sfxClick() {
    const a = audio();
    if (!a) return;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = 'sine';
    o.frequency.value = 440 + Math.random() * 40;
    g.gain.value = 0.06;
    g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.06);
    o.connect(g);
    g.connect(a.destination);
    o.start();
    o.stop(a.currentTime + 0.07);
  }

  function sfxBuy() {
    const a = audio();
    if (!a) return;
    [523, 659].forEach((f, i) => {
      const o = a.createOscillator();
      const g = a.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      g.gain.value = 0.04;
      g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.1 + i * 0.05);
      o.connect(g);
      g.connect(a.destination);
      o.start(a.currentTime + i * 0.04);
      o.stop(a.currentTime + 0.15 + i * 0.05);
    });
  }

  function sfxGlitch() {
    const a = audio();
    if (!a) return;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = 'sawtooth';
    o.frequency.value = 80;
    g.gain.value = 0.05;
    g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.2);
    o.connect(g);
    g.connect(a.destination);
    o.start();
    o.stop(a.currentTime + 0.22);
  }

  let ambOsc = null;
  let ambGain = null;
  function startAmbient() {
    const a = audio();
    if (!a || ambOsc) return;
    ambOsc = a.createOscillator();
    ambGain = a.createGain();
    ambOsc.type = 'sine';
    ambOsc.frequency.value = 55;
    ambGain.gain.value = 0.012;
    ambOsc.connect(ambGain);
    ambGain.connect(a.destination);
    ambOsc.start();
  }

  function updateAmbientPhase(phase) {
    if (!ambOsc) return;
    ambOsc.frequency.setTargetAtTime(40 + phase * 18, audio().currentTime, 0.5);
    ambGain.gain.setTargetAtTime(0.008 + phase * 0.004, audio().currentTime, 0.5);
  }

  // ═══ SAVE / LOAD ═══════════════════════════════════════════
  function save() {
    state.lastTs = Date.now();
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('[Ascension] Save failed', e);
    }
    if (typeof NkCloudGameSave !== 'undefined' && firebase.auth().currentUser) {
      NkCloudGameSave.schedulePush(NkCloudGameSave.GAME_ASCENSION, () => JSON.parse(JSON.stringify(state)), 2500);
    }
  }

  /** Apply parsed save object into `state` (same rules as loading from localStorage). */
  function applySaveObject(o) {
    if (!o || typeof o !== 'object') return;
    const d = defaultState();
    state = {
      ...d,
      ...o,
      genLevels: o.genLevels && o.genLevels.length ? o.genLevels : d.genLevels,
      flags: { ...d.flags, ...(o.flags || {}) },
      upgLevels: { ...d.upgLevels, ...(o.upgLevels || {}) },
      achievements: { ...d.achievements, ...(o.achievements || {}) },
      storySeen: { ...d.storySeen, ...(o.storySeen || {}) },
      phaseMax:
        typeof o.phaseMax === 'number' && o.phaseMax >= 1 ? Math.min(PHASE_CAP, o.phaseMax) : d.phaseMax,
      lbBestScore: Math.max(0, parseInt(o.lbBestScore, 10) || 0),
      lbName: String(o.lbName != null ? o.lbName : d.lbName).slice(0, 24),
      netPulseReadyUntil: typeof o.netPulseReadyUntil === 'number' ? o.netPulseReadyUntil : 0,
      meshPulseCount: Math.max(0, parseInt(o.meshPulseCount, 10) || 0),
    };
    if (state.genLevels.length < GEN_DEFS.length) {
      while (state.genLevels.length < GEN_DEFS.length) state.genLevels.push(0);
    }
    if (!state.planets || state.planets.length < PLANET_DEFS.length) {
      state.planets = Array.isArray(state.planets) ? state.planets.slice() : d.planets.slice();
      while (state.planets.length < PLANET_DEFS.length) state.planets.push(0);
    }
    if (typeof state.echo !== 'number' || !isFinite(state.echo)) state.echo = 0;
    if (typeof state.rebirthCount !== 'number' || !isFinite(state.rebirthCount) || state.rebirthCount < 0)
      state.rebirthCount = 0;
    const seqAfterLoad = computeSequentialPhase();
    if (state.phaseMax > seqAfterLoad) state.phaseMax = seqAfterLoad;
    state.phaseMax = Math.min(PHASE_CAP, Math.max(1, state.phaseMax || 1));
    clampEconomy();
    migrateProgressiveFlags();
  }

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      applySaveObject(JSON.parse(raw));
    } catch (e) {
      state = defaultState();
    }
  }

  async function syncAscensionCloud() {
    if (typeof NkCloudGameSave === 'undefined' || typeof firebase === 'undefined' || !window.__NK_FB_DB) return;
    const user = firebase.auth().currentUser;
    if (!user) return;
    const remote = await NkCloudGameSave.pull(NkCloudGameSave.GAME_ASCENSION);
    const localTs = state.lastTs || 0;
    if (remote && remote.save && typeof remote.save === 'object') {
      const cloudTs = Math.max(remote.updatedAt || 0, Number(remote.save.lastTs) || 0);
      if (cloudTs > localTs) {
        applySaveObject(remote.save);
        try {
          localStorage.setItem(SAVE_KEY, JSON.stringify(state));
        } catch (_) {}
        fullRender();
      } else {
        await NkCloudGameSave.pushNow(NkCloudGameSave.GAME_ASCENSION, JSON.parse(JSON.stringify(state)));
      }
    } else {
      await NkCloudGameSave.pushNow(NkCloudGameSave.GAME_ASCENSION, JSON.parse(JSON.stringify(state)));
    }
  }

  /** Older saves: reveal UI that matches progress so nothing stays wrongly hidden. */
  function migrateProgressiveFlags() {
    const f = state.flags;
    if (state.genLevels.some((n) => n > 0)) {
      f.generatorsTab = true;
      f.synapseShop = true;
      f.showVisualLayer = true;
    }
    const p = computePhase();
    if (p >= 2) {
      f.showPhaseBadge = true;
      f.showLogAch = true;
      f.showVisualLayer = true;
    }
    if (state.totalEnergyEarned >= 400 || state.totalPlaySeconds >= 90) f.showLogAch = true;
    if (state.totalEnergyEarned >= 2500) f.showPhaseBadge = true;
  }

  function applyOffline() {
    const now = Date.now();
    const dt = Math.min(OFFLINE_CAP, Math.max(0, (now - state.lastTs) / 1000));
    if (dt < 1) return 0;
    const cm = consensusMult();
    const e = genProduction();
    state.energy += e * dt * cm;
    state.totalEnergyEarned += e * dt * cm;
    state.data += dataPerSecond() * dt * cm;
    state.network += networkPerSecond() * dt * cm;
    state.matter += matterPerSecond() * dt * cm;
    if (computePhase() >= 7) state.echo = (state.echo || 0) + echoPerSecond() * dt * cm;
    if (computePhase() >= 6) {
      state.quantumCharge = Math.min(100, state.quantumCharge + quantumFillRate() * dt);
    }
    if (state.energy > state.peakEnergy) state.peakEnergy = state.energy;
    clampEconomy();
    state.totalPlaySeconds += dt;
    state.lastTs = now;
    return dt;
  }

  // ═══ STORY & ACHIEVEMENTS ══════════════════════════════════
  function pushStory(line, glitch) {
    const div = document.createElement('div');
    div.className = 'log-line story' + (glitch ? ' glitch' : '') + (line.hidden ? ' hidden-msg' : '');
    div.textContent = line.text;
    el.logContent.appendChild(div);
    el.logContent.scrollTop = el.logContent.scrollHeight;
  }

  function checkStory(phase) {
    STORY_LINES.forEach((line) => {
      if (line.phase > phase) return;
      if (state.storySeen[line.id]) return;
      if (line.hidden && Math.random() > 0.15) return;
      state.storySeen[line.id] = true;
      pushStory(line, line.phase >= 4);
    });
  }

  function checkAchievements() {
    ACHIEVEMENTS.forEach((a) => {
      if (state.achievements[a.id]) return;
      if (a.test(state)) {
        state.achievements[a.id] = true;
        toast('Achievement: ' + a.name);
        sfxBuy();
      }
    });
  }

  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('is-on');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.toast.classList.remove('is-on'), 2600);
  }

  // ═══ RARE EVENT ══════════════════════════════════════════
  function tryRareEvent() {
    if (Math.random() > 0.012) return;
    state.rareBoostUntil = Date.now() + 45000;
    const msgs = [
      'SURGE DETECTED — output boosted 45s',
      'Ghost packet merged — lucky alignment',
      'Unknown handshake — efficiency spike',
    ];
    el.rareBanner.textContent = pick(msgs);
    el.rareBanner.classList.add('is-on');
    sfxGlitch();
    setTimeout(() => el.rareBanner.classList.remove('is-on'), 3200);
    if (computePhase() >= 4) pushStory({ text: '…did you feel that?', hidden: false }, true);
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  // ═══ BACKGROUND IMAGES PER PHASE ═════════════════════════
  const PHASE_PROMPTS = [
    'minimalist glowing energy orb, neon blue, dark background, sci-fi UI, clean 2D game asset',
    'futuristic machines and generators, neon lights, cyberpunk style, UI icons, high detail',
    'digital world map with glowing nodes and connections, dark futuristic network',
    'glitching interface, corrupted UI, red warnings, distorted digital visuals',
    'outer space scene with planets, stars, cosmic energy, vibrant neon colors',
    'abstract reality, geometric neon shapes, surreal cosmic patterns',
    'prismatic megastructure over glowing accretion disk, violet cyan gold, cosmic sci-fi vista',
    'infinite recursive timelines golden threads converging, echo resonance abstract void',
    'white void finale consensus lattice, minimal sacred geometry, soft bloom light',
  ];

  async function ensureBackground(phase) {
    if (!state.flags.showVisualLayer) return;
    const app = document.getElementById('asc-app');
    if (!app) return;
    if (app.dataset.ascBgPhase === String(phase)) return;
    const prompt = PHASE_PROMPTS[phase - 1];
    try {
      const url = await generateImage(prompt);
      const safe = url.replace(/\\/g, '\\\\').replace(/\)/g, '\\)');
      const probe = new Image();
      probe.onload = () => {
        app.style.backgroundImage =
          'linear-gradient(180deg, rgba(3,3,10,0.93) 0%, rgba(8,8,18,0.88) 40%, rgba(3,3,10,0.94) 100%), url(' +
          safe +
          ')';
        app.style.backgroundSize = 'cover, cover';
        app.style.backgroundPosition = 'center, center';
        app.style.backgroundAttachment = 'scroll, fixed';
        app.dataset.ascBgPhase = String(phase);
        bgPhaseLoaded = phase;
      };
      probe.onerror = function () {};
      probe.src = url;
    } catch (e) {
      console.warn('[Ascension] Background', e);
    }
  }

  function clearAppBackground() {
    const app = document.getElementById('asc-app');
    if (!app) return;
    app.style.backgroundImage = '';
    app.style.backgroundSize = '';
    app.style.backgroundPosition = '';
    app.style.backgroundAttachment = '';
    delete app.dataset.ascBgPhase;
    bgPhaseLoaded = 0;
  }

  // ═══ RENDER UI ═══════════════════════════════════════════
  function resourceRowsMeta(phase) {
    const rows = [{ k: 'energy', name: 'Energy', val: state.energy, cls: '' }];
    if (phase >= 2 || state.data > 0 || levelOf('cache') > 0) {
      rows.push({ k: 'data', name: 'Data', val: state.data, cls: 'data' });
    }
    if (phase >= 3 || state.network > 0 || state.regions.some(Boolean)) {
      rows.push({ k: 'network', name: 'Network', val: state.network, cls: 'net' });
    }
    if (phase >= 5 || state.matter > 0 || state.planets.some((n) => n > 0)) {
      rows.push({ k: 'matter', name: 'Matter', val: state.matter, cls: 'matter' });
    }
    if (phase >= 6 || state.quantum > 0 || state.quantumTotal > 0) {
      rows.push({ k: 'quantum', name: 'Quantum', val: state.quantum, cls: 'quantum' });
    }
    if (phase >= 7 || (state.echo || 0) > 0 || levelOf('echo_well') >= 1) {
      rows.push({ k: 'echo', name: 'Echo', val: state.echo || 0, cls: 'echo' });
    }
    return rows;
  }

  function renderResources(phase) {
    const rows = resourceRowsMeta(phase);
    el.resBar.innerHTML = rows
      .map(
        (r) =>
          `<div class="res-item ${r.cls}" data-k="${r.k}">
          <span class="res-name">${r.name}</span>
          <span class="res-val">${fmtNum(r.val)}</span>
        </div>`
      )
      .join('');
  }

  function updateResNumbers(phase) {
    resourceRowsMeta(phase).forEach((r) => {
      const row = el.resBar.querySelector(`[data-k="${r.k}"]`);
      if (!row) return;
      const span = row.querySelector('.res-val');
      if (span) span.textContent = fmtNum(state[r.k]);
    });
  }

  /** Unlock progressive UI; returns true if layout should rebuild. */
  function syncProgressiveUiFlags(phase) {
    const f = state.flags;
    let layoutChanged = false;
    if (
      !f.generatorsTab &&
      (state.totalEnergyEarned >= 30 || state.genLevels.some((n) => n > 0))
    ) {
      f.generatorsTab = true;
      layoutChanged = true;
      toast('Subsystem online: Generators');
    }
    if (!f.synapseShop && state.genLevels.some((n) => n > 0)) {
      f.synapseShop = true;
      layoutChanged = true;
      toast('New upgrade: Synaptic burst');
    }
    if (!f.showVisualLayer && (phase >= 2 || state.genLevels.some((n) => n > 0))) {
      f.showVisualLayer = true;
      layoutChanged = true;
    }
    if (!f.showPhaseBadge && (phase >= 2 || state.totalEnergyEarned >= 2500)) {
      f.showPhaseBadge = true;
      layoutChanged = true;
    }
    if (!f.showLogAch && (phase >= 2 || state.totalEnergyEarned >= 400 || state.totalPlaySeconds >= 90)) {
      f.showLogAch = true;
      layoutChanged = true;
    }
    return layoutChanged;
  }

  function applyProgressiveChrome(phase) {
    const f = state.flags;
    el.phasePill.hidden = !f.showPhaseBadge;
    el.btnLog.hidden = !f.showLogAch;
    if (el.btnLb) el.btnLb.hidden = !f.showLogAch;
    el.btnAch.hidden = !f.showLogAch;
    el.ascTabs.classList.toggle('hidden', !f.generatorsTab);
    el.panelHint.hidden = f.generatorsTab;
    if (!f.showVisualLayer) clearAppBackground();
    const showEps = genProduction() > 0 || f.generatorsTab;
    el.statEps.classList.toggle('hidden', !showEps);
    const hasOffline = Boolean(el.statOffline.textContent);
    el.statDot.classList.toggle('hidden', !showEps || !hasOffline);
  }

  function nextObjective(phase) {
    if (!state.flags.generatorsTab) {
      if (state.clickLevel === 0 && state.energy < 40) return 'Tap the core to collect Energy.';
      if (state.energy < clickUpgCost() && state.energy < 15) return 'Gather Energy — upgrades and harvesters unlock shortly.';
      if (state.clickLevel < 2) return 'Buy Neural amplifier — each level strengthens your tap.';
      return 'Keep gathering Energy — automation unlocks soon.';
    }
    if (!state.genLevels.some((n) => n > 0)) {
      return 'Buy Micro-cell (Core or Generators) for passive Energy.';
    }
    if (phase < 2) {
      return 'Phase 2: buy generators, tap COLLECT, and upgrade — high Energy or total earned progress unlocks the next tier.';
    }
    if (levelOf('cache') < 1 && phase >= 2) {
      return 'Buy Data cache (Core tab) to unlock Data — you need it for Network upgrades like Mesh protocol.';
    }
    if (phase < 3) {
      return 'Phase 3: use the Network tab to capture a region, or keep scaling Energy and upgrades.';
    }
    if (!state.regions.some(Boolean)) {
      return 'Network tab: Capture at least one region (Energy) — that starts passive Network (N) income.';
    }
    if ((state.meshPulseCount || 0) < 1) {
      return 'Network tab: hit Mesh ping for instant N — then grab Relay buffer (Data) so passive N/s isn’t boring.';
    }
    if (levelOf('uplink') < 1 && levelOf('cache') >= 1) {
      return 'Buy Uplink priming (Core, Data) — inexpensive levels that multiply N/s from every region you hold.';
    }
    if (phase < 4) {
      return 'Phase 4: more regions, Mesh protocol (Data), or keep pushing Energy higher.';
    }
    if (phase < 5) {
      return 'Phase 5: open Space, colonize a planet, earn Matter, or push Energy into the quadrillions+.';
    }
    if (!state.planets[0]) return 'Use the Space tab to colonize a planet — that fuels Matter income.';
    if (phase < 6) {
      return (
        'Phase 6: grow Energy to 1e21 (1,000,000,000,000,000,000,000) while you are in Phase 5 — that forces the final tier open and unlocks the Quantum tab. ' +
        'Then the meter fills passively; Discharge at 100% for huge Energy + Quantum. Buy Quantum seed on Core to fill faster.'
      );
    }
    if (phase < 7) {
      return (
        'Phase 7: stack Quantum discharges, buy Quantum resonator (Q), and push Harmonic levels — Echo (Ψ) from discharges; Echo condenser (Matter) unlocks passive Ψ/s. Phases advance one at a time.'
      );
    }
    if (levelOf('echo_well') < 1) {
      return 'Buy Echo condenser on Core (Matter) — unlocks Echo (Ψ) as a real passive stream, not just discharge sparks.';
    }
    if (phase < 8) {
      return 'Phase 8: spend Ψ on Reality lattice & Deep telemetry, grow Quantum total (~200+ discharges worth of progress), or farm Echo toward ~320+.';
    }
    if (phase < 9) {
      return 'Phase 9: max Reality lattice, stack Echo (Ψ), and grow Quantum discharges — then buy Final consensus & Observer node. Raw Energy alone no longer skips tiers.';
    }
    return (
      'Endgame: Final consensus (Ψ), Observer node, late colonies — or Rebirth (Directives) before numbers hit the cap for a permanent production multiplier.'
    );
  }

  function renderObjective(phase) {
    el.objective.textContent = nextObjective(phase);
  }

  function renderChecklist(phase) {
    if (!el.checklistRoot) return;
    const rows = CHECKLIST_DEFS.filter((d) => d.show(state, phase)).map((d) => ({
      id: d.id,
      label: d.label,
      done: d.done(state, phase),
    }));
    rows.sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      return a.id.localeCompare(b.id);
    });
    const sig = rows.map((r) => r.id + (r.done ? '1' : '0')).join('|');
    if (sig === checklistSig && el.checklistRoot.childElementCount > 0) return;
    checklistSig = sig;
    el.checklistRoot.innerHTML = rows
      .map(
        (r) =>
          `<li class="asc-checklist-item${r.done ? ' is-done' : ''}" data-check-id="${r.id}" role="checkbox" aria-checked="${r.done}">
          <span class="asc-check-box" aria-hidden="true"></span>
          <span class="asc-checklist-text">${r.label}</span>
        </li>`
      )
      .join('');
  }

  function upgCurrencyAmount(u) {
    return u.currency === 'energy'
      ? state.energy
      : u.currency === 'data'
        ? state.data
        : u.currency === 'network'
          ? state.network
          : u.currency === 'matter'
            ? state.matter
            : u.currency === 'quantum'
              ? state.quantum
              : state.echo || 0;
  }

  function upgCurrencySym(u) {
    return u.currency === 'energy'
      ? 'E'
      : u.currency === 'data'
        ? 'D'
        : u.currency === 'network'
          ? 'N'
          : u.currency === 'matter'
            ? 'M'
            : u.currency === 'quantum'
              ? 'Q'
              : 'Ψ';
  }

  /** Core list: 0 = affordable, 1 = not maxed but can’t pay, 3 = maxed (bottom). */
  function coreCardSort(tier, sub) {
    return { tier, sub };
  }

  function renderUpgrades(phase) {
    const clickCost = clickUpgCost();
    const clickMaxed = state.clickLevel >= CLICK_UPG.max;
    const clickCanAfford = !clickMaxed && state.energy >= clickCost;
    const chunks = [];
    chunks.push({
      sort: coreCardSort(clickMaxed ? 3 : clickCanAfford ? 0 : 1, clickCost),
      html: `<div class="upg-card" data-buy="click">
      <canvas class="upg-icon" width="40" height="40" data-icon="click"></canvas>
      <div class="upg-body">
        <div class="upg-title">${CLICK_UPG.title}</div>
        <div class="upg-desc">${CLICK_UPG.desc}</div>
        <div class="upg-meta">Lv ${state.clickLevel}/${CLICK_UPG.max} · Next: ${fmtNum(clickCost)} E</div>
      </div>
      <button type="button" class="upg-buy" data-buy="click" ${!clickCanAfford ? 'disabled' : ''}>Buy</button>
    </div>`,
    });

    if (!state.flags.generatorsTab) {
      const i = 0;
      const g = GEN_DEFS[i];
      const cost = genCost(i);
      const can = state.energy >= cost;
      chunks.push({
        sort: coreCardSort(can ? 0 : 1, cost),
        html: `<div class="upg-card">
        <canvas class="upg-icon" width="40" height="40" data-icon="gen0"></canvas>
        <div class="upg-body">
          <div class="upg-title">${g.name} ×${state.genLevels[i]}</div>
          <div class="upg-desc">${g.desc} · +${fmtNum(g.base * Math.pow(1.12, state.genLevels[i]) || g.base)}/s base</div>
          <div class="upg-meta">Next: ${fmtNum(cost)} E</div>
        </div>
        <button type="button" class="gen-buy" data-gen="${i}" ${!can ? 'disabled' : ''}>Buy</button>
      </div>`,
      });
    }

    UPGRADES.forEach((u) => {
      if (u.id === 'synapse' && !state.flags.synapseShop) return;
      if (phase < u.phase) return;
      const lv = levelOf(u.id);
      const cost = upgCost(u);
      const cur = upgCurrencyAmount(u);
      const curSym = upgCurrencySym(u);
      const maxed = lv >= u.max;
      const can = !maxed && cur >= cost && isFinite(cost);
      const tier = maxed ? 3 : can ? 0 : 1;
      chunks.push({
        sort: coreCardSort(tier, cost),
        html: `<div class="upg-card ${maxed ? 'maxed' : ''}" data-upg="${u.id}">
        <canvas class="upg-icon" width="40" height="40" data-icon="${u.id}"></canvas>
        <div class="upg-body">
          <div class="upg-title">${u.title}</div>
          <div class="upg-desc">${u.desc}</div>
          <div class="upg-meta">Lv ${lv}/${u.max} · ${fmtNum(cost)} ${curSym}</div>
        </div>
        <button type="button" class="upg-buy" data-upg="${u.id}" ${!can || maxed ? 'disabled' : ''}>Buy</button>
      </div>`,
      });
    });

    chunks.sort((a, b) => {
      if (a.sort.tier !== b.sort.tier) return a.sort.tier - b.sort.tier;
      return a.sort.sub - b.sort.sub;
    });
    el.panelUpg.innerHTML = chunks.map((c) => c.html).join('');
    drawMiniIcons(el.panelUpg);
  }

  function drawMiniIcons(container) {
    container.querySelectorAll('canvas[data-icon]').forEach((cv) => {
      const t = cv.dataset.icon;
      const c = cv.getContext('2d');
      c.fillStyle = 'rgba(0,255,213,0.2)';
      c.fillRect(0, 0, 40, 40);
      c.strokeStyle = 'rgba(0,255,213,0.5)';
      c.strokeRect(4, 4, 32, 32);
      if (t === 'click') {
        c.fillStyle = '#00ffd5';
        c.beginPath();
        c.arc(20, 20, 8, 0, Math.PI * 2);
        c.fill();
      } else if (t === 'gen0') {
        c.fillStyle = 'rgba(136,68,255,0.35)';
        c.fillRect(10, 14, 20, 12);
        c.strokeStyle = 'rgba(0,255,213,0.6)';
        c.strokeRect(10, 14, 20, 12);
      }
    });
  }

  function renderGenerators() {
    if (!state.flags.generatorsTab) {
      el.panelGen.innerHTML = '';
      return;
    }
    let html = '';
    GEN_DEFS.forEach((g, i) => {
      if (i > 0 && state.genLevels[i - 1] < 1) return;
      const cost = genCost(i);
      const can = state.energy >= cost;
      const tlv = (state.upgLevels && state.upgLevels[genTuneKey(i)]) || 0;
      const tcost = genTuneCost(i);
      const tmax = tlv >= GEN_TUNE.max;
      const tcan = !tmax && isFinite(tcost) && state.energy >= tcost;
      html += `<div class="gen-card">
        <div class="gen-row">
          <div class="upg-body">
            <div class="upg-title">${g.name} ×${state.genLevels[i]}</div>
            <div class="upg-desc">${g.desc} · +${fmtNum(g.base * Math.pow(1.12, state.genLevels[i]) || g.base)}/s base · tuning +${Math.round((genTuneMult(i) - 1) * 100)}%</div>
            <div class="upg-meta">Next unit: ${fmtNum(cost)} E</div>
          </div>
          <button type="button" class="gen-buy" data-gen="${i}" ${!can ? 'disabled' : ''}>Buy</button>
        </div>`;
      if (state.genLevels[i] >= 1) {
        html += `<div class="gen-tune">
          <div class="upg-body">
            <div class="gen-tune-title">Hand-tuning · ${g.name}</div>
            <div class="upg-desc">+${Math.round(GEN_TUNE.bonusPerLv * 100)}% / level for this generator only — a human actually read the datasheet.</div>
            <div class="upg-meta">Lv ${tlv}/${GEN_TUNE.max} · Next: ${fmtNum(tcost)} E</div>
          </div>
          <button type="button" class="gen-tune-buy" data-gentune="${i}" ${!tcan ? 'disabled' : ''}>Tune</button>
        </div>`;
      }
      html += '</div>';
    });
    el.panelGen.innerHTML = html;
  }

  function renderMap() {
    let html =
      '<p class="map-intro"><strong>Network (N)</strong> comes from captured regions (passive N/s) <em>and</em> you can use <strong>Mesh ping</strong> below for instant bursts. Core upgrades: <em>Relay buffer</em> &amp; <em>Uplink</em> (Data), <em>Packet surge</em> (Energy). Phase 4+ <em>Autonomous mesh</em> (Core, paid in N) pings automatically on the same cooldown.</p>' +
      '<div class="map-pulse-card">' +
      '<div class="upg-body">' +
      '<div class="upg-title">Mesh ping</div>' +
      '<div class="upg-desc">Manual burst into the mesh (optional if you bought Autonomous mesh). Cooldown shortens with <em>Packet surge</em>; burst size grows with <em>Autonomous mesh</em> levels.</div>' +
      '<div class="upg-meta" id="map-pulse-meta">—</div>' +
      '</div>' +
      '<button type="button" class="map-pulse-btn" id="btn-map-pulse" disabled>Ping mesh</button>' +
      '</div>' +
      '<div class="map-grid">';
    REGION_NAMES.forEach((name, i) => {
      const cap = state.regions[i];
      const cost = regionCost(i);
      const can = !cap && state.energy >= cost;
      html += `<div class="map-node ${cap ? 'captured' : ''}">
        <strong>${name}</strong>
        <span class="upg-meta">${cap ? 'Captured' : fmtNum(cost) + ' E'}</span>
        <button type="button" class="map-capture" data-region="${i}" ${cap || !can ? 'disabled' : ''}>${cap ? 'OK' : 'Capture'}</button>
      </div>`;
    });
    html += '</div>';
    el.panelMap.innerHTML = html;
    syncMapPulseUi();
  }

  function renderSpace() {
    let html = '<div class="space-grid">';
    PLANET_DEFS.forEach((p, i) => {
      const cost = planetCost(i);
      const lv = state.planets[i];
      const can = state.energy >= cost;
      html += `<div class="planet-card">
        <div class="upg-title">${p.name} — Lv ${lv}</div>
        <div class="upg-desc">Matter income scaling. Next colonize: ${fmtNum(cost)} E</div>
        <button type="button" class="planet-buy" data-planet="${i}" ${!can ? 'disabled' : ''}>Colonize</button>
      </div>`;
    });
    html += '</div>';
    el.panelSpace.innerHTML = html;
  }

  function renderQuantum() {
    el.panelQuantum.innerHTML = `
      <p class="upg-desc"><strong>How you reach Phase 6:</strong> from Phase 5, bank <strong>1e21 Energy</strong> — that unlocks this tab. The quantum meter then fills from your production (faster with <em>Quantum seed</em> &amp; <em>Quantum resonator</em> on Core). Tap <strong>Discharge</strong> at 100% for a massive Energy spike, Quantum (Q), and <strong>Echo (Ψ)</strong>. Phase 7+ turns Ψ into its own economy via <em>Echo condenser</em>.</p>
      <div class="quantum-meter"><div class="quantum-fill" id="q-fill"></div></div>
      <p class="upg-meta">Fill rate scales with production (Quantum seed, resonator) · Discharges: ${state.quantumTotal} · Echo bank: ${fmtNum(state.echo || 0)} Ψ</p>
      <button type="button" class="q-btn" id="btn-discharge" ${state.quantumCharge < 100 ? 'disabled' : ''}>Discharge</button>
    `;
    document.getElementById('q-fill').style.width = state.quantumCharge + '%';
    document.getElementById('btn-discharge').onclick = dischargeQuantum;
  }

  /** Sync Buy / Capture / Colonize / Discharge with live currencies every frame (no page refresh). */
  function updatePurchaseButtonStates(phase) {
    const clickBtn = el.panelUpg.querySelector('button.upg-buy[data-buy="click"]');
    if (clickBtn) {
      const c = clickUpgCost();
      clickBtn.disabled = state.clickLevel >= CLICK_UPG.max || !isFinite(c) || state.energy < c;
    }

    if (!state.flags.generatorsTab) {
      const gen0 = el.panelUpg.querySelector('button.gen-buy[data-gen="0"]');
      if (gen0) gen0.disabled = state.energy < genCost(0);
    }

    UPGRADES.forEach((u) => {
      if (u.id === 'synapse' && !state.flags.synapseShop) return;
      if (phase < u.phase) return;
      const btn = el.panelUpg.querySelector(`button.upg-buy[data-upg="${u.id}"]`);
      if (!btn) return;
      const lv = levelOf(u.id);
      const cost = upgCost(u);
      if (lv >= u.max || !isFinite(cost)) {
        btn.disabled = true;
        return;
      }
      const cur =
        u.currency === 'energy'
          ? state.energy
          : u.currency === 'data'
            ? state.data
            : u.currency === 'network'
              ? state.network
              : u.currency === 'matter'
                ? state.matter
                : u.currency === 'quantum'
                  ? state.quantum
                  : state.echo || 0;
      btn.disabled = cur < cost;
    });

    if (state.flags.generatorsTab) {
      el.panelGen.querySelectorAll('button.gen-buy[data-gen]').forEach((btn) => {
        const i = +btn.dataset.gen;
        if (!Number.isFinite(i)) return;
        btn.disabled = state.energy < genCost(i);
      });
      el.panelGen.querySelectorAll('button.gen-tune-buy[data-gentune]').forEach((btn) => {
        const i = +btn.dataset.gentune;
        if (!Number.isFinite(i)) return;
        const c = genTuneCost(i);
        const lv = (state.upgLevels && state.upgLevels[genTuneKey(i)]) || 0;
        btn.disabled = lv >= GEN_TUNE.max || !isFinite(c) || state.energy < c || state.genLevels[i] < 1;
      });
    }

    el.panelMap.querySelectorAll('button.map-capture[data-region]').forEach((btn) => {
      const i = +btn.dataset.region;
      if (state.regions[i]) {
        btn.disabled = true;
        return;
      }
      btn.disabled = state.energy < regionCost(i);
    });

    el.panelSpace.querySelectorAll('button.planet-buy[data-planet]').forEach((btn) => {
      const i = +btn.dataset.planet;
      if (!Number.isFinite(i)) return;
      btn.disabled = state.energy < planetCost(i);
    });

    const dq = document.getElementById('btn-discharge');
    if (dq) dq.disabled = state.quantumCharge < 100;
  }

  function dischargeQuantum() {
    if (state.quantumCharge < 100) return;
    state.quantumCharge = 0;
    const burst = genProduction() * 120 + state.energy * 0.05;
    state.energy += burst;
    state.energy = capEconomy(state.energy);
    state.quantum += 1 + Math.floor(Math.log10(Math.max(10, state.energy)));
    state.quantumTotal++;
    const echoGain = 0.42 + 0.15 * Math.sqrt(state.quantumTotal);
    state.echo = (state.echo || 0) + echoGain;
    clampEconomy();
    sfxBuy();
    toast('Quantum discharge — +' + fmtNum(burst) + ' E · +' + fmtNum(echoGain) + ' Ψ');
    save();
    fullRender();
  }

  function fullRender() {
    const phase = computePhase();
    syncProgressiveUiFlags(phase);
    applyProgressiveChrome(phase);
    const app = document.getElementById('asc-app');
    if (app) app.className = 'phase-' + phase;
    el.phaseNum.textContent = String(phase);
    renderResources(phase);
    renderObjective(phase);
    renderChecklist(phase);
    renderUpgrades(phase);
    renderGenerators();
    renderMap();
    renderSpace();
    renderQuantum();
    el.tabMap.classList.toggle('hidden', phase < 3);
    el.tabSpace.classList.toggle('hidden', phase < 5);
    el.tabQuantum.classList.toggle('hidden', phase < 6);
    el.orbGain.textContent = '+' + fmtNum(clickPower());
    el.statEps.textContent = fmtNum(genProduction()) + ' E/s';
    checkStory(phase);
    checkAchievements();
    updateAmbientPhase(phase);
    if (phase !== state.phaseSeen) {
      state.phaseSeen = phase;
      if (state.flags.showVisualLayer) ensureBackground(phase);
      toast('Phase ' + phase + ' — systems evolving');
      if (phase >= 4) sfxGlitch();
    } else if (state.flags.showVisualLayer && app && app.dataset.ascBgPhase !== String(phase)) {
      ensureBackground(phase);
    }
    uiPhaseCached = phase;
    syncRebirthUi();
  }

  function syncRebirthUi() {
    const b = document.getElementById('asc-btn-rebirth');
    if (!b) return;
    const ok = canRebirth();
    b.disabled = !ok;
    b.title = ok
      ? 'Reset this run for a permanent production multiplier (keeps achievements & play time).'
      : 'Reach Phase 6, or ' + fmtNum(REBIRTH_MIN_TE) + ' lifetime Energy, or get near the economy cap.';
    const h = document.getElementById('asc-rebirth-hint');
    if (h) {
      const n = state.rebirthCount || 0;
      const pct = Math.round((rebirthProductionMult() - 1) * 100);
      h.textContent =
        'Rebirths: ' +
        n +
        ' · +' +
        pct +
        '% production · unlocks at Phase 6+ or ' +
        fmtNum(REBIRTH_MIN_TE) +
        ' lifetime E (or near cap). Resets run; keeps achievements & play time.';
    }
  }

  // ═══ INPUT ═══════════════════════════════════════════════
  function bindPanelClicks() {
    document.getElementById('panel-upgrades').addEventListener('click', (e) => {
      const gb = e.target.closest('.gen-buy');
      if (gb && el.panelUpg.contains(gb)) {
        const i = +gb.dataset.gen;
        const cost = genCost(i);
        if (state.energy < cost) return;
        state.energy -= cost;
        state.genLevels[i]++;
        sfxBuy();
        save();
        fullRender();
        return;
      }
      const b = e.target.closest('[data-buy="click"]');
      const u = e.target.closest('[data-upg]');
      if (b && b.classList.contains('upg-buy')) {
        const cost = clickUpgCost();
        if (state.energy >= cost && state.clickLevel < CLICK_UPG.max) {
          state.energy -= cost;
          state.clickLevel++;
          sfxBuy();
          save();
          fullRender();
        }
        return;
      }
      if (u && u.classList.contains('upg-buy')) {
        const id = u.dataset.upg;
        const def = UPGRADES.find((x) => x.id === id);
        if (!def) return;
        const cost = upgCost(def);
        const lv = levelOf(id);
        if (lv >= def.max) return;
        const cur =
          def.currency === 'energy'
            ? state.energy
            : def.currency === 'data'
              ? state.data
              : def.currency === 'network'
                ? state.network
                : def.currency === 'matter'
                  ? state.matter
                  : def.currency === 'quantum'
                    ? state.quantum
                    : state.echo || 0;
        if (cur < cost) return;
        if (def.currency === 'energy') state.energy -= cost;
        else if (def.currency === 'data') state.data -= cost;
        else if (def.currency === 'network') state.network -= cost;
        else if (def.currency === 'matter') state.matter -= cost;
        else if (def.currency === 'quantum') state.quantum -= cost;
        else state.echo = (state.echo || 0) - cost;
        state.upgLevels[id] = lv + 1;
        sfxBuy();
        if (id === 'mesh_auto' && lv + 1 === 1) {
          toast('Autonomous mesh online — pings fire on cooldown while you hold a region.');
        }
        save();
        fullRender();
      }
    });

    el.panelGen.addEventListener('click', (e) => {
      const tb = e.target.closest('[data-gentune]');
      if (tb && tb.classList.contains('gen-tune-buy')) {
        const i = +tb.dataset.gentune;
        const cost = genTuneCost(i);
        if (!isFinite(cost) || state.energy < cost || state.genLevels[i] < 1) return;
        const k = genTuneKey(i);
        const lv = (state.upgLevels && state.upgLevels[k]) || 0;
        if (lv >= GEN_TUNE.max) return;
        state.energy -= cost;
        state.upgLevels[k] = lv + 1;
        sfxBuy();
        toast('Tuned ' + GEN_DEFS[i].name + ' — a little more human, a little more watts');
        save();
        fullRender();
        return;
      }
      const b = e.target.closest('[data-gen]');
      if (!b || b.classList.contains('gen-tune-buy')) return;
      const i = +b.dataset.gen;
      const cost = genCost(i);
      if (state.energy < cost) return;
      state.energy -= cost;
      state.genLevels[i]++;
      sfxBuy();
      save();
      fullRender();
    });

    el.panelMap.addEventListener('click', (e) => {
      if (e.target.closest('#btn-map-pulse') || e.target.closest('.map-pulse-btn')) {
        doNetPulse();
        return;
      }
      const b = e.target.closest('[data-region]');
      if (!b) return;
      const i = +b.dataset.region;
      if (state.regions[i]) return;
      const cost = regionCost(i);
      if (state.energy < cost) return;
      state.energy -= cost;
      state.regions[i] = true;
      sfxBuy();
      save();
      fullRender();
    });

    el.panelSpace.addEventListener('click', (e) => {
      const b = e.target.closest('[data-planet]');
      if (!b) return;
      const i = +b.dataset.planet;
      const cost = planetCost(i);
      if (state.energy < cost) return;
      state.energy -= cost;
      state.planets[i]++;
      sfxBuy();
      save();
      fullRender();
    });
  }

  document.getElementById('btn-collect').addEventListener('click', () => {
    const a = audio();
    if (a && a.state === 'suspended') a.resume();
    startAmbient();
    const p = clickPower();
    state.energy += p;
    state.totalEnergyEarned += p;
    collectNetworkDrip();
    clampEconomy();
    sfxClick();
    el.orbGain.textContent = '+' + fmtNum(clickPower());
    el.orbGain.animate([{ transform: 'scale(1.2)' }, { transform: 'scale(1)' }], { duration: 120 });
    checkAchievements();
    updatePurchaseButtonStates(computePhase());
    updateResNumbers(computePhase());
    syncMapPulseUi();
  });

  document.querySelectorAll('.asc-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.asc-tab').forEach((t) => t.classList.remove('is-active'));
      document.querySelectorAll('.asc-panel').forEach((p) => p.classList.remove('is-visible'));
      tab.classList.add('is-active');
      document.getElementById('panel-' + tab.dataset.panel).classList.add('is-visible');
    });
  });

  document.getElementById('btn-log').onclick = () => {
    document.getElementById('modal-log').classList.remove('hidden');
  };
  document.getElementById('btn-ach').onclick = () => {
    renderAchList();
    document.getElementById('modal-ach').classList.remove('hidden');
  };
  const btnLbSubmit = document.getElementById('asc-lb-submit');
  if (el.btnLb) {
    el.btnLb.onclick = async () => {
      document.getElementById('modal-lb').classList.remove('hidden');
      if (el.lbNameInput) el.lbNameInput.value = state.lbName || 'Operator';
      if (el.lbRatingEl) el.lbRatingEl.textContent = String(computeProtocolRating());
      if (el.lbStatus) el.lbStatus.textContent = 'Loading…';
      if (el.lbTable) el.lbTable.innerHTML = '<p class="asc-lb-loading">Loading…</p>';
      await fetchAscLeaderboard();
      renderAscLeaderboard();
      if (el.lbStatus) el.lbStatus.textContent = '';
    };
  }
  if (btnLbSubmit) {
    btnLbSubmit.onclick = () => submitAscScore();
  }
  // auto-upload your rating when you leave (Hub arrow, closing or hiding the tab) if it beats your last upload
  function autoSubmitAsc() {
    try {
      if (!hasFirestoreLB() || computeProtocolRating() <= (state.lbBestScore || 0)) return null;
      return submitAscScore();
    } catch (_) { return null; }
  }
  const ascHub = document.querySelector('.asc-hub');
  if (ascHub) ascHub.addEventListener('click', (e) => {
    const p = autoSubmitAsc(); if (!p) return;
    e.preventDefault(); const href = ascHub.href;
    Promise.race([p, new Promise((r) => setTimeout(r, 1800))]).finally(() => { location.href = href; });
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) autoSubmitAsc(); });
  document.querySelectorAll('.asc-modal-close').forEach((b) => {
    b.onclick = () => {
      document.getElementById('modal-' + b.dataset.close).classList.add('hidden');
    };
  });

  function renderAchList() {
    el.achList.innerHTML = ACHIEVEMENTS.map((a) => {
      const u = state.achievements[a.id];
      const flavor = a.flavor ? `<span class="ach-flavor">${a.flavor}</span>` : '';
      return `<div class="ach-row ${u ? 'unlocked' : ''}">
        <div class="ach-row-main">
          <span class="ach-name">${a.name}</span>
          ${flavor}
        </div>
        <span class="ok">${u ? '✓' : '—'}</span>
      </div>`;
    }).join('');
  }

  // ═══ GLOBAL LEADERBOARD (Firestore) ═══════════════════════
  const FS_LB_COLLECTION = 'ascension_leaderboard';
  const LB_LIMIT = 20;
  const LB_FETCH_CAP = 300;

  const fsDb = () => (typeof window !== 'undefined' ? window.__NK_FB_DB : null);
  function hasFirestoreLB() {
    return !!(fsDb() && typeof firebase !== 'undefined' && firebase.firestore);
  }

  function mergeBestAsc(rows) {
    const best = new Map();
    for (const r of rows) {
      const key = (r.name || 'Operator').trim().toLowerCase() || 'operator';
      const cur = best.get(key);
      if (!cur || r.score > cur.score) best.set(key, r);
    }
    return Array.from(best.values()).sort((a, b) => b.score - a.score);
  }

  function mapAscDoc(d) {
    const x = d.data();
    let dateStr = '';
    try {
      if (x.createdAt && x.createdAt.toDate) dateStr = x.createdAt.toDate().toLocaleString();
    } catch (_) {}
    return {
      name: String(x.name || 'Operator').slice(0, 24),
      score: Math.floor(Number(x.score) || 0),
      time: Math.floor(Number(x.seconds) || 0),
      text: String(x.text || '').slice(0, 40),
      date: dateStr,
    };
  }

  function computeProtocolRating() {
    syncPhaseMax();
    const p = state.phaseMax;
    const te = Math.log10(Math.max(10, state.totalEnergyEarned));
    const tePart = Math.min(120000000, Math.floor(te * 22000000));
    const qPart = Math.min(80000000, (state.quantumTotal || 0) * 4000000);
    const echoPart = Math.min(55000000, Math.floor(Math.sqrt(Math.max(0, state.echo || 0) + 1) * 420000));
    const rebPart = Math.min(25000000, (state.rebirthCount || 0) * 1200000);
    const regPart = state.regions.filter(Boolean).length * 400000;
    return Math.min(1999999999, Math.floor(p * 240000000 + tePart + qPart + echoPart + rebPart + regPart));
  }

  let globalAscLB = [];
  let globalAscLBFetched = false;
  let globalAscLBErr = '';

  async function fetchAscLeaderboard() {
    globalAscLBErr = '';
    if (!hasFirestoreLB()) {
      globalAscLBFetched = true;
      globalAscLB = [];
      return globalAscLB;
    }
    const col = fsDb().collection(FS_LB_COLLECTION).orderBy('score', 'desc').limit(LB_FETCH_CAP);
    let snap = null;
    try {
      snap = await col.get({ source: 'server' });
    } catch (e1) {
      try {
        snap = await col.get();
      } catch (e2) {
        globalAscLBFetched = true;
        globalAscLB = [];
        globalAscLBErr = String(e2.message || e2 || 'fetch failed');
        return globalAscLB;
      }
    }
    try {
      const rows = snap.docs.map(mapAscDoc);
      globalAscLBFetched = true;
      globalAscLB = mergeBestAsc(rows).slice(0, LB_LIMIT);
      return globalAscLB;
    } catch (e) {
      globalAscLBFetched = true;
      globalAscLB = [];
      globalAscLBErr = String(e.message || e || 'parse failed');
      return globalAscLB;
    }
  }

  function escapeHtmlLb(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtLbPlaytime(sec) {
    const s = Math.floor(sec || 0);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (h > 0) return h + 'h ' + m + 'm';
    return m + 'm';
  }

  async function submitAscScore() {
    if (!hasFirestoreLB()) {
      if (el.lbStatus) {
        el.lbStatus.textContent =
          'Firebase not loaded. Use the live site with firebase-config.js, or see firestore.rules.txt.';
      }
      return;
    }
    const rawName = (el.lbNameInput && el.lbNameInput.value) || state.lbName || 'Operator';
    const safeName = rawName.replace(/[^a-zA-Z0-9_ -]/g, '').slice(0, 24) || 'Operator';
    state.lbName = safeName;
    const rating = computeProtocolRating();
    if (rating <= (state.lbBestScore || 0)) {
      if (el.lbStatus) {
        el.lbStatus.textContent =
          'Rating must beat your last upload (' +
          state.lbBestScore +
          '). Progress more, then try again.';
      }
      return;
    }
    const sec = Math.min(9999999, Math.floor(state.totalPlaySeconds || 0));
    const p = state.phaseMax;
    const text = ('Ph' + p + ' TE ' + fmtNum(state.totalEnergyEarned)).slice(0, 40);
    try {
      await fsDb().collection(FS_LB_COLLECTION).add({
        name: safeName,
        score: rating,
        seconds: sec,
        text: text,
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      });
      state.lbBestScore = rating;
      save();
      if (el.lbStatus) el.lbStatus.textContent = 'Uploaded rating ' + rating + '.';
      toast('Leaderboard updated');
      await fetchAscLeaderboard();
      renderAscLeaderboard();
    } catch (e) {
      console.warn('[Ascension] Leaderboard submit failed', e);
      if (el.lbStatus) el.lbStatus.textContent = 'Submit failed: ' + String(e.message || e);
    }
  }

  function renderAscLeaderboard() {
    if (!el.lbTable) return;
    if (!hasFirestoreLB()) {
      el.lbTable.innerHTML =
        '<p class="asc-lb-off">Connect Firebase on your host (same as Void Survivors). Rules: <code>ascension_leaderboard</code> in <code>firestore.rules.txt</code>.</p>';
      return;
    }
    if (globalAscLBErr) {
      el.lbTable.innerHTML =
        '<p class="asc-lb-err">Could not load scores. ' + escapeHtmlLb(globalAscLBErr) + '</p>';
      return;
    }
    if (!globalAscLB.length) {
      el.lbTable.innerHTML = '<p class="asc-lb-empty">No entries yet — upload a run.</p>';
      return;
    }
    let html =
      '<table class="asc-lb-grid"><thead><tr><th>#</th><th>Name</th><th>Rating</th><th>Play</th><th>Note</th></tr></thead><tbody>';
    globalAscLB.forEach((r, i) => {
      html +=
        '<tr><td>' +
        (i + 1) +
        '</td><td>' +
        escapeHtmlLb(r.name) +
        '</td><td>' +
        r.score +
        '</td><td>' +
        fmtLbPlaytime(r.time) +
        '</td><td>' +
        escapeHtmlLb(r.text) +
        '</td></tr>';
    });
    html += '</tbody></table>';
    el.lbTable.innerHTML = html;
  }

  // ═══ GAME LOOP ═══════════════════════════════════════════
  function tick(dt) {
    state.totalPlaySeconds += dt;
    const phase = computePhase();
    if (phase !== uiPhaseCached) {
      uiPhaseCached = phase;
      fullRender();
    } else if (syncProgressiveUiFlags(phase)) {
      fullRender();
    } else {
      applyProgressiveChrome(phase);
    }
    const cm = consensusMult();
    const eps = genProduction();
    state.energy += eps * dt * cm;
    state.totalEnergyEarned += eps * dt * cm;
    state.data += dataPerSecond() * dt * cm;
    state.network += networkPerSecond() * dt * cm;
    state.matter += matterPerSecond() * dt * cm;
    if (phase >= 7) state.echo = (state.echo || 0) + echoPerSecond() * dt * cm;
    if (state.energy > state.peakEnergy) state.peakEnergy = state.energy;
    if (phase >= 6) {
      state.quantumCharge = Math.min(100, state.quantumCharge + quantumFillRate() * dt);
    }
    clampEconomy();
    tryRareEvent();
    if (levelOf('mesh_auto') >= 1 && phase >= 4) {
      doNetPulse({ silent: true });
    }
    updateResNumbers(phase);
    renderChecklist(phase);
    updatePurchaseButtonStates(phase);
    el.statEps.textContent = fmtNum(genProduction()) + ' E/s';
    const qf = document.getElementById('q-fill');
    if (qf) qf.style.width = state.quantumCharge + '%';
    const dq = document.getElementById('btn-discharge');
    if (dq) dq.disabled = state.quantumCharge < 100;
    syncMapPulseUi();
  }

  function loop(now) {
    const dt = Math.min(0.25, (now - lastFrame) / 1000);
    lastFrame = now;
    tick(dt);
    requestAnimationFrame(loop);
  }

  // ═══ INIT ════════════════════════════════════════════════
  load();
  const offSec = applyOffline();
  el.statOffline.textContent =
    offSec > 60 ? 'Offline: ~' + Math.floor(offSec / 60) + 'm accrued' : '';

  bindPanelClicks();

  STORY_LINES.filter((l) => l.phase === 1 && !l.hidden).forEach((l) => {
    state.storySeen[l.id] = true;
    pushStory(l, false);
  });

  fullRender();

  const rebirthBtn = document.getElementById('asc-btn-rebirth');
  if (rebirthBtn) rebirthBtn.addEventListener('click', performRebirth);

  setInterval(save, SAVE_INTERVAL);
  window.addEventListener('beforeunload', save);
  if (typeof NkCloudGameSave !== 'undefined') {
    NkCloudGameSave.onVisibilityFlush(NkCloudGameSave.GAME_ASCENSION, () => JSON.parse(JSON.stringify(state)));
  }
  if (typeof firebase !== 'undefined' && window.__NK_FB_DB && typeof NkCloudGameSave !== 'undefined') {
    firebase.auth().onAuthStateChanged((user) => {
      if (user) syncAscensionCloud();
    });
  }
  requestAnimationFrame(loop);

  // Dev export
  window.ascensionExport = () => state;
})();
