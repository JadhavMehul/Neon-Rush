// Static game data: bikes, power-ups, shop upgrades and the persistent save.
import { Platform } from './sdk.js';

// Base stats are 1..10. Each stat can be upgraded 5 times (+1 per level, shown as bar segments).
export const BIKES = [
  { id: 'volt',   name: 'Volt Runner',  price: 0,     color: 0x19e6ff, accent: 0xff7a1a, stats: [3, 3, 3, 3], shape: 0 },
  { id: 'dart',   name: 'Neon Dart',    price: 800,   color: 0xff3df0, accent: 0x19e6ff, stats: [4, 4, 3, 3], shape: 1 },
  { id: 'pulse',  name: 'Pulse GT',     price: 2500,  color: 0x37ff8b, accent: 0xffffff, stats: [4, 5, 4, 4], shape: 2 },
  { id: 'fang',   name: 'Ion Fang',     price: 5000,  color: 0xffc21a, accent: 0x1a1aff, stats: [5, 5, 5, 4], shape: 1 },
  { id: 'lancer', name: 'Arc Lancer',   price: 9000,  color: 0xff3b3b, accent: 0xffd21a, stats: [6, 5, 5, 6], shape: 3 },
  { id: 'quasar', name: 'Quasar X',     price: 15000, color: 0x9d5cff, accent: 0x19e6ff, stats: [6, 7, 6, 5], shape: 2 },
  { id: 'wraith', name: 'Nova Wraith',  price: 22000, color: 0xe8f4ff, accent: 0xff2d6f, stats: [7, 7, 6, 6], shape: 3 },
  { id: 'helix',  name: 'Helix Prime',  price: 32000, color: 0x00ffc8, accent: 0xff00aa, stats: [8, 7, 7, 7], shape: 0 },
  { id: 'photon', name: 'Photon Zero',  price: 45000, color: 0xfff35c, accent: 0xff3df0, stats: [8, 8, 8, 8], shape: 1 },
  { id: 'omega',  name: 'Omega Drift',  price: 60000, color: 0xff5a1f, accent: 0x7dfcff, stats: [9, 9, 9, 9], shape: 3 },
];

export const STAT_NAMES = ['POWER', 'HANDLING', 'BRAKING', 'STRUCTURE'];
export const MAX_STAT_UPGRADE = 5;
export function statUpgradeCost(bike, level) {
  // level = current upgrade level (0..4); cost of buying the next one
  return Math.round((150 + bike.price * 0.08) * Math.pow(1.7, level) / 10) * 10;
}

// Power-up orbs found on the track. Duration upgrades live in the shop.
export const POWERUPS = {
  time:    { label: 'EXTRA TIME',  color: 0x37ff8b, icon: '+T' },
  grip:    { label: 'HYPER GRIP',  color: 0xffd21a, icon: '⇆' },
  repair:  { label: 'REPAIR',      color: 0xff3b6b, icon: '✚' },
  refill:  { label: 'NITRO FILL',  color: 0x19b8ff, icon: 'N' },
  overdrive: { label: 'OVERDRIVE', color: 0xb05cff, icon: '∞' },
  magnet:  { label: 'MAGNET',      color: 0x19ffe6, icon: 'U' },
  shield:  { label: 'SHIELD',      color: 0xffffff, icon: '◈' },
};

export const SHOP_ITEMS = [
  { id: 'gateBonus', name: 'Gate Bonus Time', desc: 'Extra seconds added when you pass a gate', max: 5, base: 300, fmt: (l) => `+${(l * 0.6).toFixed(1)}s` },
  { id: 'time',      name: 'Extra Time Orb',  desc: 'Seconds granted by EXTRA TIME',           max: 5, base: 250, fmt: (l) => `+${5 + l}s` },
  { id: 'grip',      name: 'Hyper Grip',      desc: 'Duration of super steering',              max: 5, base: 200, fmt: (l) => `${6 + l * 2}s` },
  { id: 'overdrive', name: 'Overdrive',       desc: 'Duration of infinite nitro',              max: 5, base: 350, fmt: (l) => `${4 + l}s` },
  { id: 'magnet',    name: 'Energy Magnet',   desc: 'Duration of the energy magnet',           max: 5, base: 250, fmt: (l) => `${8 + l * 2}s` },
  { id: 'repair',    name: 'Repair Kit',      desc: 'Structure restored by REPAIR',            max: 5, base: 200, fmt: (l) => `${40 + l * 12}%` },
  { id: 'nitroCap',  name: 'Nitro Tank',      desc: 'How fast the nitro bar charges',          max: 5, base: 300, fmt: (l) => `x${(1 + l * 0.2).toFixed(1)}` },
];
export function shopCost(item, level) { return Math.round(item.base * Math.pow(1.8, level) / 10) * 10; }

export const BASE_TIME = 32;   // matches the reference video's countdown
export const AD_ENERGY = 500;
export const AD_COOLDOWN_MS = 3 * 60 * 1000;

const SAVE_KEY = 'neonrush_save_v1';

function defaults() {
  return {
    energy: 0,
    xp: 0,
    best: 0,
    bike: 'volt',
    owned: ['volt'],
    bikeUp: {},          // id -> [p,h,b,s]
    shop: {},            // id -> level
    adClaimedAt: 0,
    settings: { music: 0.6, sfx: 0.8, mouse: true, quality: 'high', controls: 'swipe', layout: { size: 1, opacity: 1, pos: null } },
  };
}

export const Save = {
  d: defaults(),
  load() {
    try {
      const raw = Platform.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const def = defaults();
        this.d = { ...def, ...parsed, settings: { ...def.settings, ...(parsed.settings || {}) } };
      }
    } catch (e) { this.d = defaults(); }
  },
  write() { Platform.setItem(SAVE_KEY, JSON.stringify(this.d)); },
  bikeUps(id) { return this.d.bikeUp[id] || [0, 0, 0, 0]; },
  shopLevel(id) { return this.d.shop[id] || 0; },
  get level() { return Math.floor(Math.sqrt(this.d.xp / 400)) + 1; },
  levelProgress() {
    const l = this.level;
    const a = (l - 1) * (l - 1) * 400, b = l * l * 400;
    return (this.d.xp - a) / (b - a);
  },
};

export function bikeById(id) { return BIKES.find((b) => b.id === id) || BIKES[0]; }

// Effective stats (1..14) for the current bike including upgrades
export function effectiveStats(id) {
  const b = bikeById(id);
  const u = Save.bikeUps(id);
  return b.stats.map((s, i) => s + u[i]);
}
