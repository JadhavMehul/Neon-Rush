// Canvas-generated textures. Everything visual is procedural, so the build has no image files.
import * as THREE from 'three';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function tex(c, { repeat = false, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const cache = {};
const once = (k, f) => cache[k] || (cache[k] = f());

export const LANES = 5;

export const Tex = {
  road: () => once('road', () => {
    const [c, g] = canvas(512, 512);
    g.fillStyle = '#070b1d'; g.fillRect(0, 0, 512, 512);
    // panel seams
    g.strokeStyle = 'rgba(80,120,255,0.10)'; g.lineWidth = 2;
    for (let y = 0; y < 512; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
    for (let i = 0; i <= LANES * 2; i++) { const x = (i / (LANES * 2)) * 512; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
    // subtle center glow per lane
    for (let i = 0; i < LANES; i++) {
      const x0 = (i / LANES) * 512, x1 = ((i + 1) / LANES) * 512;
      const gr = g.createLinearGradient(x0, 0, x1, 0);
      gr.addColorStop(0, 'rgba(25,230,255,0.0)'); gr.addColorStop(0.5, 'rgba(25,120,255,0.07)'); gr.addColorStop(1, 'rgba(25,230,255,0.0)');
      g.fillStyle = gr; g.fillRect(x0, 0, x1 - x0, 512);
    }
    // dashed lane dividers
    g.shadowColor = '#19e6ff'; g.shadowBlur = 12; g.fillStyle = '#7ff4ff';
    for (let i = 1; i < LANES; i++) {
      const x = (i / LANES) * 512;
      for (let y = 0; y < 512; y += 128) g.fillRect(x - 3, y + 16, 6, 70);
    }
    // solid edge lines
    g.fillStyle = '#19e6ff';
    g.fillRect(4, 0, 8, 512); g.fillRect(500, 0, 8, 512);
    g.shadowBlur = 0;
    const t = tex(c, { repeat: true });
    return t;
  }),

  rail: () => once('rail', () => {
    const [c, g] = canvas(64, 256);
    const gr = g.createLinearGradient(0, 256, 0, 0);
    gr.addColorStop(0, 'rgba(255,90,20,0.0)');
    gr.addColorStop(0.6, 'rgba(255,110,20,0.35)');
    gr.addColorStop(0.88, 'rgba(255,170,40,0.9)');
    gr.addColorStop(0.92, 'rgba(255,240,190,1)');
    gr.addColorStop(1, 'rgba(255,150,30,0.6)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 256);
    // vertical posts
    g.fillStyle = 'rgba(255,200,120,0.7)'; g.fillRect(0, 0, 5, 256);
    return tex(c, { repeat: true });
  }),

  side: () => once('side', () => {
    const [c, g] = canvas(256, 128);
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#1b2440'); gr.addColorStop(1, '#05060e');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#19e6ff'; g.fillRect(0, 10, 256, 4);
    g.fillStyle = '#ff7a1a'; for (let x = 0; x < 256; x += 64) g.fillRect(x + 10, 40, 30, 6);
    return tex(c, { repeat: true });
  }),

  windows: () => once('windows', () => {
    const [c, g] = canvas(256, 512);
    g.fillStyle = '#04050c'; g.fillRect(0, 0, 256, 512);
    const cols = ['#19e6ff', '#ff3df0', '#ffc21a', '#9db8ff', '#ffffff'];
    for (let y = 4; y < 512; y += 12) {
      for (let x = 4; x < 256; x += 10) {
        if (Math.random() < 0.38) {
          g.fillStyle = cols[(Math.random() * cols.length) | 0];
          g.globalAlpha = 0.35 + Math.random() * 0.65;
          g.fillRect(x, y, 6, 7);
        }
      }
    }
    g.globalAlpha = 1;
    // neon band near top
    g.fillStyle = '#ff3df0'; g.fillRect(0, 2, 256, 3);
    return tex(c, { repeat: true });
  }),

  chevron: () => once('chevron', () => {
    const [c, g] = canvas(128, 256);
    g.fillStyle = 'rgba(255,120,0,0.25)'; g.fillRect(0, 0, 128, 256);
    g.strokeStyle = '#ffd21a'; g.lineWidth = 18; g.lineJoin = 'miter';
    g.shadowColor = '#ff7a1a'; g.shadowBlur = 16;
    for (let y = 30; y < 256; y += 85) {
      g.beginPath(); g.moveTo(16, y + 50); g.lineTo(64, y); g.lineTo(112, y + 50); g.stroke();
    }
    return tex(c, { repeat: true });
  }),

  glow: () => once('glow', () => {
    const [c, g] = canvas(128, 128);
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return tex(c);
  }),

  clouds: () => once('clouds', () => {
    const [c, g] = canvas(512, 512);
    g.clearRect(0, 0, 512, 512);
    for (let i = 0; i < 160; i++) {
      const x = Math.random() * 512, y = Math.random() * 512, r = 20 + Math.random() * 70;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      const a = 0.05 + Math.random() * 0.12;
      gr.addColorStop(0, `rgba(190,140,255,${a})`); gr.addColorStop(1, 'rgba(190,140,255,0)');
      g.fillStyle = gr;
      // draw wrapped so the texture tiles
      for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { g.save(); g.translate(ox, oy); g.fillRect(x - r, y - r, r * 2, r * 2); g.restore(); }
    }
    return tex(c, { repeat: true });
  }),

  // yellow/black hazard stripes (white/black so the material colour can tint it per zone)
  hazard: () => once('hazard', () => {
    const [c, g] = canvas(256, 64);
    g.fillStyle = '#111318'; g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#ffffff';
    for (let x = -64; x < 320; x += 64) { g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 32, 64); g.lineTo(x + 64, 0); g.lineTo(x + 32, 0); g.closePath(); g.fill(); }
    return tex(c, { repeat: true });
  }),

  // service-shoulder deck plating
  plating: () => once('plating', () => {
    const [c, g] = canvas(256, 256);
    g.fillStyle = '#5d6d8f'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(20,30,60,0.6)'; g.lineWidth = 4;
    for (let y = 0; y <= 256; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
    g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 256); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.15)';
    for (let y = 8; y < 256; y += 64) for (let x = 8; x < 256; x += 128) g.fillRect(x, y, 112, 4);
    return tex(c, { repeat: true });
  }),

  // bright glass facade for distant towers
  glass: () => once('glass', () => {
    const [c, g] = canvas(128, 512);
    const gr = g.createLinearGradient(0, 0, 128, 0);
    gr.addColorStop(0, '#dfefff'); gr.addColorStop(0.5, '#a9cff5'); gr.addColorStop(1, '#e9f5ff');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 512);
    g.fillStyle = 'rgba(40,90,170,0.35)';
    for (let y = 0; y < 512; y += 16) g.fillRect(0, y, 128, 5);
    g.fillStyle = 'rgba(255,255,255,0.9)';
    for (let x = 0; x < 128; x += 32) g.fillRect(x, 0, 3, 512);
    g.fillStyle = '#39d7ff'; for (let y = 40; y < 512; y += 120) g.fillRect(0, y, 128, 3);
    return tex(c, { repeat: true });
  }),

  // all billboard words in one atlas (rows), so billboards can be a single InstancedMesh
  billboardAtlas: () => once('bbatlas', () => {
    const rows = BILLBOARD_WORDS.length;
    const [c, g] = canvas(1024, 256 * rows);
    BILLBOARD_WORDS.forEach((w, i) => {
      const col = BILLBOARD_COLORS[i % BILLBOARD_COLORS.length];
      const y = i * 256;
      const gr = g.createLinearGradient(0, y, 0, y + 256);
      gr.addColorStop(0, 'rgba(10,30,80,0.92)'); gr.addColorStop(1, 'rgba(10,20,50,0.92)');
      g.fillStyle = gr; g.fillRect(0, y, 1024, 256);
      g.strokeStyle = col; g.lineWidth = 12; g.strokeRect(10, y + 10, 1004, 236);
      g.fillStyle = 'rgba(255,255,255,0.06)'; for (let yy = y; yy < y + 256; yy += 8) g.fillRect(0, yy, 1024, 2);
      g.font = '900 120px Orbitron, Arial Black, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = col; g.shadowBlur = 24; g.fillStyle = '#ffffff'; g.fillText(w, 512, y + 134);
      g.shadowBlur = 0;
    });
    const t = tex(c); t.userData = { rows };
    return t;
  }),

  label(text, color = '#19e6ff', w = 1024, h = 256, font = 150) {
    const [c, g] = canvas(w, h);
    g.fillStyle = 'rgba(5,8,25,0.75)'; g.fillRect(0, 0, w, h);
    g.strokeStyle = color; g.lineWidth = 14; g.strokeRect(10, 10, w - 20, h - 20);
    g.font = `900 ${font}px Orbitron, Arial Black, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = color; g.shadowBlur = 30; g.fillStyle = '#ffffff';
    g.fillText(text, w / 2, h / 2 + 6);
    return tex(c);
  },

  icon(text, color) {
    return once('icon' + text + color, () => {
      const [c, g] = canvas(128, 128);
      g.font = '900 72px Orbitron, Arial Black, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = color; g.shadowBlur = 18; g.fillStyle = '#fff';
      g.fillText(text, 64, 68);
      return tex(c);
    });
  },

  grid: () => once('grid', () => {
    const [c, g] = canvas(512, 512);
    g.fillStyle = '#060a1c'; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = 'rgba(25,230,255,0.55)'; g.lineWidth = 3;
    g.shadowColor = '#19e6ff'; g.shadowBlur = 8;
    for (let i = 0; i <= 512; i += 64) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke();
    }
    return tex(c, { repeat: true });
  }),
};

export const BILLBOARD_WORDS = ['HYPERDRIVE', 'NEON RUSH', 'VOLT CO.', 'SKYLINE 99', 'ZERO G', 'OVERCLOCK', 'PULSE', 'ARC CITY', 'TURBO.NET', 'NIGHTSHIFT'];
export const BILLBOARD_COLORS = ['#ff3df0', '#19e6ff', '#ffc21a', '#37ff8b', '#ff5a1f', '#9d5cff'];
