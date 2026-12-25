// Zone / area themes. Passing a gate blends every themed colour to the next biome.
// Shared uniforms + materials read from Theme.c, so existing chunks recolour live.
import * as THREE from 'three';

export const ZONE_THEMES = [
  { name: 'CIRRUS DOCK', lane: 0x2f8bff, edge: 0x6fe9ff, base: 0x0c1757, railA: 0x3ff0ff, railB: 0xffae1f, trim: 0xffc400,
    skyTop: 0x2f7fe0, skyHor: 0xd6f1ff, fog: 0xc6e6ff, accent: 0x39d7ff, rings: 1 },
  { name: 'TEAL REACH', lane: 0x14e0c8, edge: 0x8ffff0, base: 0x0a2350, railA: 0x2fffe0, railB: 0xffc43a, trim: 0xffd000,
    skyTop: 0x2a92c8, skyHor: 0xd8fff7, fog: 0xc8f2ec, accent: 0x2fffd2, rings: 2 },
  { name: 'VIOLET SPAN', lane: 0x7b6dff, edge: 0xc8b8ff, base: 0x14135a, railA: 0xb48cff, railB: 0xffa52f, trim: 0xffbe1a,
    skyTop: 0x5476de, skyHor: 0xe6e6ff, fog: 0xd4d8ff, accent: 0xb98cff, rings: 2 },
  { name: 'GOLD HARBOR', lane: 0x3fa9ff, edge: 0xffe6a0, base: 0x0f1a52, railA: 0x56dcff, railB: 0xffd24a, trim: 0xffd84a,
    skyTop: 0x3a7fd0, skyHor: 0xfff0d6, fog: 0xf0e6d8, accent: 0xffcf4a, rings: 3 },
];

const KEYS = ['lane', 'edge', 'base', 'railA', 'railB', 'trim', 'skyTop', 'skyHor', 'fog', 'accent'];

export function themeForZone(zone) {
  const t = ZONE_THEMES[(zone - 1) % ZONE_THEMES.length];
  // after the first loop, overhead structures keep getting denser
  return { ...t, rings: Math.min(4, t.rings + Math.floor((zone - 1) / ZONE_THEMES.length)) };
}

export const Theme = {
  c: Object.fromEntries(KEYS.map((k) => [k, new THREE.Color()])),
  from: null, to: null, t: 1, current: ZONE_THEMES[0],

  reset() {
    this.current = themeForZone(1);
    KEYS.forEach((k) => this.c[k].setHex(this.current[k]));
    this.t = 1;
  },
  setZone(zone) {
    this.from = Object.fromEntries(KEYS.map((k) => [k, this.c[k].clone()]));
    this.current = themeForZone(zone);
    this.to = Object.fromEntries(KEYS.map((k) => [k, new THREE.Color(this.current[k])]));
    this.t = 0;
  },
  update(dt) {
    if (this.t >= 1) return;
    this.t = Math.min(1, this.t + dt / 2.5);
    const k = this.t * this.t * (3 - 2 * this.t);
    KEYS.forEach((key) => this.c[key].lerpColors(this.from[key], this.to[key], k));
  },
};
Theme.reset();
