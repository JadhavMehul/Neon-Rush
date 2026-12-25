// Procedural low-poly models: hover-bikes, riders, traffic, pickups, gates.
import * as THREE from 'three';
import { Tex } from './textures.js';
import { HALF_W, OUTER } from './track.js';

const matCache = {};
function std(color, opts = {}) {
  const k = 'std' + color + JSON.stringify(opts);
  return matCache[k] || (matCache[k] = new THREE.MeshStandardMaterial({ color, metalness: 0.75, roughness: 0.3, ...opts }));
}
function basic(color, opts = {}) {
  const k = 'bas' + color + JSON.stringify(opts);
  return matCache[k] || (matCache[k] = new THREE.MeshBasicMaterial({ color, ...opts }));
}
function glowSprite(color, size, opacity = 0.8) {
  const m = new THREE.SpriteMaterial({ map: Tex.glow(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  const s = new THREE.Sprite(m); s.scale.set(size, size, 1);
  return s;
}
function glowPlane(color, w, l, opacity = 0.7) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshBasicMaterial({
    map: Tex.glow(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

// side profiles (z forward = +x in shape space, y up). Units in meters.
const PROFILES = [
  [[1.25, 0.55], [0.9, 0.82], [0.3, 0.95], [-0.3, 0.9], [-0.9, 1.0], [-1.15, 0.85], [-1.1, 0.5], [-0.4, 0.32], [0.6, 0.32]],
  [[1.35, 0.45], [0.7, 0.9], [0.1, 0.88], [-0.4, 0.85], [-1.0, 1.08], [-1.2, 1.02], [-1.0, 0.45], [0.2, 0.3]],
  [[1.2, 0.6], [1.0, 0.85], [0.4, 1.0], [-0.5, 0.95], [-1.15, 0.8], [-1.2, 0.45], [-0.2, 0.3], [0.8, 0.35]],
  [[1.45, 0.5], [1.1, 0.75], [0.2, 0.98], [-0.6, 0.92], [-1.25, 1.15], [-1.3, 0.9], [-1.15, 0.4], [0.0, 0.28], [0.9, 0.3]],
];

function profileGeo(points, width, bevel = 0.06) {
  const sh = new THREE.Shape();
  points.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: width, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 });
  g.translate(0, 0, -width / 2);
  g.rotateY(Math.PI / 2); // shape +x -> world -z (forward)
  return g;
}

export function buildRider(color) {
  const r = new THREE.Group();
  const suit = std(0x10131f, { roughness: 0.6, metalness: 0.4 });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.3), suit);
  torso.position.set(0, 1.28, 0.05); torso.rotation.x = -0.75; r.add(torso);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.31), basic(color));
  stripe.position.copy(torso.position); stripe.rotation.copy(torso.rotation); r.add(stripe);
  const shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.22), suit);
  shoulders.position.set(0, 1.47, -0.12); shoulders.rotation.x = -0.4; r.add(shoulders);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.12), std(color, { metalness: 0.6 }));
  pack.position.set(0, 1.36, 0.17); pack.rotation.x = -0.75; r.add(pack);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12), std(color, { metalness: 0.9, roughness: 0.15 }));
  helmet.position.set(0, 1.55, -0.28); r.add(helmet);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, 0.9, 0.9), basic(0x7ff4ff));
  visor.position.set(0, 1.54, -0.33); visor.rotation.x = -1.2; r.add(visor);
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.6), suit);
    arm.position.set(sx * 0.24, 1.25, -0.4); arm.rotation.x = -0.45; r.add(arm);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.62), suit);
    leg.position.set(sx * 0.24, 0.9, 0.05); leg.rotation.x = -0.35; r.add(leg);
  }
  return r;
}

export function buildBike(def, withRider = true) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(profileGeo(PROFILES[def.shape % PROFILES.length], 0.42), std(def.color, { emissive: def.color, emissiveIntensity: 0.12 }));
  g.add(body);
  // dark core/engine block
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.28, 1.1), std(0x0d1020, { metalness: 0.9, roughness: 0.35 }));
  core.position.set(0, 0.42, 0.05); g.add(core);
  // accent light strips
  for (const sx of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 1.6), basic(def.accent));
    strip.position.set(sx * 0.29, 0.62, 0); g.add(strip);
  }
  // windscreen
  const ws = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.25, 0.04), new THREE.MeshBasicMaterial({ color: 0x7ff4ff, transparent: true, opacity: 0.45 }));
  ws.position.set(0, 1.0, -0.85); ws.rotation.x = -0.6; g.add(ws);
  // hover rings (front & back)
  const ringGeo = new THREE.TorusGeometry(0.36, 0.05, 10, 28);
  const ringCol = new THREE.Color(def.color).multiplyScalar(0.7).getHex();
  const discGeo = new THREE.CircleGeometry(0.3, 20);
  for (const z of [-1.05, 1.0]) {
    const ring = new THREE.Mesh(ringGeo, basic(ringCol));
    ring.rotation.y = Math.PI / 2; ring.position.set(0, 0.4, z); g.add(ring);
    const disc = new THREE.Mesh(discGeo, basic(0x05070f, { side: THREE.DoubleSide }));
    disc.rotation.y = Math.PI / 2; disc.position.copy(ring.position); g.add(disc);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.18, 12), basic(def.accent));
    hub.rotation.z = Math.PI / 2; hub.position.copy(ring.position); g.add(hub);
  }
  // exhaust
  const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.25, 10), basic(def.accent));
  ex.rotation.x = Math.PI / 2; ex.position.set(0, 0.7, 1.25); g.add(ex);
  const exGlow = glowSprite(def.accent, 0.9, 0.9); exGlow.position.set(0, 0.7, 1.38); g.add(exGlow);
  // swept tail wings with light blades (gives the bike a readable silhouette from behind)
  const bodyMat = std(def.color, { emissive: def.color, emissiveIntensity: 0.12 });
  for (const sx of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.7), bodyMat);
    wing.position.set(sx * 0.42, 0.78, 0.85); wing.rotation.z = sx * 0.35; wing.rotation.y = sx * -0.25; g.add(wing);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.05), basic(0xff2244));
    blade.position.set(sx * 0.44, 0.79, 1.2); blade.rotation.z = sx * 0.35; g.add(blade);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.32, 0.5), basic(def.accent));
    fin.position.set(sx * 0.62, 0.92, 0.95); fin.rotation.z = sx * -0.3; g.add(fin);
  }
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.05), basic(0xff2244));
  tail.position.set(0, 0.98, 1.18); g.add(tail);
  // under-glow
  const ug = glowPlane(def.color, 2.0, 3.4, 0.55); ug.position.y = -0.18; g.add(ug);
  if (withRider) g.add(buildRider(def.accent));
  g.userData.exGlow = exGlow;
  g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  return g;
}

// ---------------- traffic ----------------
const CAR_COLORS = [0xff3b3b, 0xff7a1a, 0xffc21a, 0xff3df0, 0x9d5cff, 0x37ff8b, 0xe8f4ff, 0x19e6ff];
const SPORT_COLORS = [0xff2d8a, 0xff3b3b, 0xffc21a, 0x37ff8b, 0x9d5cff];
const VAN_COLORS = [0xe8f0ff, 0xd0dcf0, 0xffffff, 0x9fb4d8];
const CAR_PROFILE = [[2.3, 0.35], [2.2, 0.75], [1.0, 0.9], [0.4, 1.45], [-1.2, 1.45], [-2.0, 1.0], [-2.3, 0.95], [-2.3, 0.35]];

export const TRAFFIC_TYPES = {
  car: { len: 4.6, w: 2.0 },
  truck: { len: 9.5, w: 2.6 },
  bike: { len: 2.4, w: 0.9 },
  tanker: { len: 9.0, w: 2.6 },
  sports: { len: 4.6, w: 2.0 },
  van: { len: 4.8, w: 2.2 },
  drone: { len: 2.2, w: 2.2, hover: 1.15 },
};

export function buildTraffic(type) {
  const g = new THREE.Group();
  const col = CAR_COLORS[(Math.random() * CAR_COLORS.length) | 0];
  if (type === 'car') {
    g.add(new THREE.Mesh(profileGeo(CAR_PROFILE, 1.8, 0.1), std(col, { emissive: col, emissiveIntensity: 0.08 })));
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.42, 1.4), std(0x0a1830, { metalness: 1, roughness: 0.05, emissive: 0x0a2a55 }));
    glass.position.set(0, 1.2, 0.2); g.add(glass);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.05), basic(0xff2244));
    tl.position.set(0, 0.85, 2.43); g.add(tl);
    for (const sx of [-1, 1]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 4.0), basic(0x19e6ff));
      s.position.set(sx * 1.0, 0.55, 0); g.add(s);
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.25, 12), basic(0x7ff4ff));
      pod.rotation.z = Math.PI / 2; pod.position.set(sx * 0.8, 0.25, 2.0); g.add(pod);
      const pod2 = pod.clone(); pod2.position.z = -1.6; g.add(pod2);
    }
    const ug = glowPlane(0x19b8ff, 3, 6, 0.5); ug.position.y = -0.1; g.add(ug);
  } else if (type === 'truck') {
    const cab = new THREE.Mesh(profileGeo([[1.4, 0.4], [1.4, 1.4], [0.6, 2.2], [-1.2, 2.2], [-1.2, 0.4]], 2.4, 0.1), std(col));
    cab.position.z = -3.6; g.add(cab);
    const box = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 6.6), std(0x1a2038, { metalness: 0.6, roughness: 0.5 }));
    box.position.set(0, 1.75, 1.3); g.add(box);
    for (const y of [1.0, 1.9, 2.8]) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.08, 6.64), basic(col));
      st.position.set(0, y, 1.3); g.add(st);
    }
    const back = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), new THREE.MeshBasicMaterial({ map: Tex.label('▲ ▲ ▲', '#ff5a1f', 256, 256, 60) }));
    back.position.set(0, 1.75, 4.62); g.add(back);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 0.05), basic(0xff2244));
    tl.position.set(0, 0.5, 4.64); g.add(tl);
    const ug = glowPlane(0xff7a1a, 3.6, 11, 0.45); ug.position.y = -0.1; g.add(ug);
  } else if (type === 'tanker') {
    const cab = new THREE.Mesh(profileGeo([[1.4, 0.4], [1.4, 1.5], [0.5, 2.2], [-1.0, 2.2], [-1.0, 0.4]], 2.4, 0.1), std(0xffffff, { metalness: 0.5 }));
    cab.position.z = -3.4; g.add(cab);
    const hz = Tex.hazard().clone(); hz.needsUpdate = true; hz.repeat.set(6, 1);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 6.2, 20).rotateX(Math.PI / 2), std(0xdfe6f2, { metalness: 0.85, roughness: 0.2 }));
    tank.position.set(0, 1.75, 1.2); g.add(tank);
    for (const z of [-1.0, 1.2, 3.4]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.29, 1.29, 0.45, 20).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ map: hz, color: 0xffc400 }));
      band.position.set(0, 1.75, z); g.add(band);
    }
    const cap = new THREE.Mesh(new THREE.CircleGeometry(1.25, 20), new THREE.MeshBasicMaterial({ map: Tex.label('⚠', '#ff7a1a', 256, 256, 150) }));
    cap.position.set(0, 1.75, 4.31); g.add(cap);
    for (const sx of [-1, 1]) {
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), basic(0xff7a1a));
      beacon.position.set(sx * 0.9, 3.1, 1.2); g.add(beacon);
    }
    const tl = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.05), basic(0xff2244));
    tl.position.set(0, 0.5, 4.3); g.add(tl);
    const ug = glowPlane(0xffa040, 3.6, 10, 0.45); ug.position.y = -0.1; g.add(ug);
  } else if (type === 'drone') {
    // hovering spinner obstacle
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), std(0x2a3148, { metalness: 0.9, roughness: 0.25 }));
    body.scale.set(1.2, 0.7, 1.2); g.add(body);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), basic(0xff2a4a));
    eye.position.set(0, -0.05, 0.75); g.add(eye);
    const spinner = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 0.14), std(0x8796b8));
      arm.position.set(Math.cos(a) * 0.7, 0, Math.sin(a) * 0.7); arm.rotation.y = -a; spinner.add(arm);
      const rotor = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.05, 6, 20), basic(0xff7a1a));
      rotor.rotation.x = Math.PI / 2; rotor.position.set(Math.cos(a) * 1.15, 0.05, Math.sin(a) * 1.15); spinner.add(rotor);
    }
    g.add(spinner);
    g.userData.spinner = spinner;
    const warn = glowSprite(0xff3a3a, 2.4, 0.7); g.add(warn);
    const ug = glowPlane(0xff5a3a, 2.6, 2.6, 0.5); ug.position.y = -1.1; g.add(ug);
  } else if (type === 'sports') {
    // low wedge sports car with a rear wing
    const sc = SPORT_COLORS[(Math.random() * SPORT_COLORS.length) | 0];
    const paint = std(sc, { emissive: sc, emissiveIntensity: 0.12, metalness: 0.85, roughness: 0.18 });
    g.add(new THREE.Mesh(profileGeo([[2.3, 0.3], [2.2, 0.55], [0.8, 0.72], [0.05, 1.05], [-1.05, 1.08], [-1.9, 0.82], [-2.3, 0.78], [-2.3, 0.3]], 1.85, 0.1), paint));
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.3, 1.2), std(0x0a1830, { metalness: 1, roughness: 0.05, emissive: 0x0a2a55 }));
    glass.position.set(0, 0.95, -0.4); glass.rotation.x = 0.12; g.add(glass);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.07, 0.5), std(0x111522));
    wing.position.set(0, 1.25, 2.0); g.add(wing);
    for (const sx of [-0.6, 0.6]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.18), std(0x111522)); st.position.set(sx, 1.0, 2.0); g.add(st); }
    const tl = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.07, 0.05), basic(0xff2244));
    tl.position.set(0, 0.68, 2.43); g.add(tl);
    for (const sx of [-1, 1]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 4.0), basic(0xff3df0));
      s.position.set(sx * 0.96, 0.4, 0); g.add(s);
    }
    const ug = glowPlane(0xff3df0, 3, 6, 0.5); ug.position.y = -0.1; g.add(ug);
  } else if (type === 'van') {
    // tall boxy pod-van
    const vc = VAN_COLORS[(Math.random() * VAN_COLORS.length) | 0];
    g.add(new THREE.Mesh(profileGeo([[2.35, 0.35], [2.35, 1.1], [1.7, 2.05], [-2.2, 2.2], [-2.4, 2.0], [-2.4, 0.35]], 2.0, 0.14), std(vc, { metalness: 0.5, roughness: 0.3 })));
    const ws = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.75, 0.05), std(0x0a1830, { metalness: 1, roughness: 0.05, emissive: 0x0a2a55 }));
    ws.position.set(0, 1.55, -2.05); ws.rotation.x = -0.75; g.add(ws);
    for (const sx of [-1, 1]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 2.6), std(0x0a1830, { metalness: 1, roughness: 0.05, emissive: 0x0a2a55 }));
      win.position.set(sx * 1.08, 1.55, 0.2); g.add(win);
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 4.4), basic(0x19e6ff));
      s.position.set(sx * 1.09, 0.7, 0); g.add(s);
    }
    // rear: window, tail-light bars, bumper and a cyan light strip
    const rw = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.6, 0.06), std(0x0a1830, { metalness: 1, roughness: 0.05, emissive: 0x0a2a55 }));
    rw.position.set(0, 1.62, 2.58); g.add(rw);
    for (const sx of [-1, 1]) {
      const tlv = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.7, 0.06), basic(0xff2244));
      tlv.position.set(sx * 0.82, 1.05, 2.58); g.add(tlv);
    }
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.06, 0.06), basic(0x19e6ff));
    strip.position.set(0, 1.22, 2.58); g.add(strip);
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.28, 0.25), std(0x1a2038, { metalness: 0.6 }));
    bumper.position.set(0, 0.45, 2.6); g.add(bumper);
    const ug = glowPlane(0x19b8ff, 3.2, 6.4, 0.5); ug.position.y = -0.1; g.add(ug);
  } else {
    const def = { color: col, accent: CAR_COLORS[(Math.random() * CAR_COLORS.length) | 0], shape: (Math.random() * 4) | 0 };
    g.add(buildBike(def, true));
  }
  addIndicators(g, type);
  return g;
}

// Amber turn indicators (front + rear corners). userData.ind[-1] = left, [1] = right.
const IND_POS = {
  car: [0.92, 2.44, -2.45, 0.82], sports: [0.98, 2.44, -2.45, 0.62], van: [0.82, 2.74, -2.6, 0.62],
  truck: [1.3, 4.66, -5.0, 0.62], tanker: [1.22, 4.34, -4.82, 0.62], bike: [0.3, 1.25, -1.15, 0.88],
};
const IND_MAT = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 1.4, 0.1) });
const IND_GEO = new THREE.BoxGeometry(0.42, 0.24, 0.12);
function addIndicators(g, type) {
  const p = IND_POS[type];
  if (!p) return;
  const [hx, zb, zf, y] = p;
  g.userData.ind = { '-1': [], '1': [] };
  for (const side of [-1, 1]) {
    for (const z of [zb, zf]) {
      const lamp = new THREE.Mesh(IND_GEO, IND_MAT);
      lamp.position.set(side * hx, y, z);
      const glow = glowSprite(0xffa020, 2.6, 1.0);
      lamp.add(glow);
      lamp.visible = false;
      g.add(lamp);
      g.userData.ind[side].push(lamp);
    }
  }
}

// ---------------- pickups ----------------
export const RING_GEO = new THREE.TorusGeometry(0.75, 0.1, 8, 28);
export const RING_INNER_GEO = new THREE.TorusGeometry(0.45, 0.06, 6, 20);
export const RING_MAT = new THREE.MeshBasicMaterial({ color: 0x29b8ff });
export const RING_INNER_MAT = new THREE.MeshBasicMaterial({ color: 0xbff8ff });

export function buildRing() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(RING_GEO, RING_MAT));
  g.add(new THREE.Mesh(RING_INNER_GEO, RING_INNER_MAT));
  return g;
}

export function buildOrb(pu) {
  const g = new THREE.Group();
  const color = pu.color;
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 1), basic(color, { wireframe: true, transparent: true, opacity: 0.9 }));
  g.add(shell);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), basic(color, { transparent: true, opacity: 0.35 }));
  g.add(core);
  const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: Tex.icon(pu.icon, '#' + color.toString(16).padStart(6, '0')), depthWrite: false, transparent: true }));
  icon.scale.set(1.1, 1.1, 1); g.add(icon);
  const glow = glowSprite(color, 3.2, 0.6); g.add(glow);
  g.userData.shell = shell;
  return g;
}

let padMat = null;
export function buildPad() {
  if (!padMat) padMat = new THREE.MeshBasicMaterial({ map: Tex.chevron(), color: 0xffd9a0, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 7), padMat);
  m.rotation.x = -Math.PI / 2; m.position.y = 0.04;
  const g = new THREE.Group(); g.add(m);
  return g;
}
export function padMaterial() { return padMat; }

// Checkpoint ring gate. theme = zone theme (name + colours). userData.pulse(k) animates it.
export function buildGate(zone, theme) {
  const g = new THREE.Group();
  const R = OUTER + 3;
  const laneHex = '#' + theme.lane.toString(16).padStart(6, '0');
  const frame = new THREE.Mesh(new THREE.TorusGeometry(R, 1.3, 12, 72), std(0xf2f6ff, { metalness: 0.55, roughness: 0.2, emissive: 0x2a3550, emissiveIntensity: 0.4 }));
  g.add(frame);
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(theme.lane).multiplyScalar(2.2) });
  const glow = new THREE.Mesh(new THREE.TorusGeometry(R - 1.25, 0.32, 8, 72), glowMat);
  g.add(glow);
  // segment lights around the ring
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 0.6), glowMat);
    seg.position.set(Math.cos(a) * (R + 1.05), Math.sin(a) * (R + 1.05), 0); seg.rotation.z = a; g.add(seg);
  }
  const mkLabel = (text, w, h, font) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: Tex.label(text, laneHex, 1024, 256, font), transparent: true, side: THREE.DoubleSide }));
  const label = mkLabel(`ZONE ${String(zone).padStart(2, '0')}`, 12, 3, 150);
  label.position.set(0, R + 3.6, 0); g.add(label);
  const area = mkLabel(theme.name, 10, 2.5, 110);
  area.position.set(0, R + 1.0 - 0.2, 0.9); area.scale.setScalar(0.7); g.add(area);
  // shimmering energy membrane (only the part above the deck is visible)
  const curtain = new THREE.Mesh(new THREE.CircleGeometry(R - 1.4, 48), new THREE.MeshBasicMaterial({
    color: theme.lane, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  }));
  g.add(curtain);
  g.userData.curtain = curtain;
  const base = new THREE.Color(theme.lane).multiplyScalar(2.2);
  g.userData.pulse = (k) => {   // k: 0..1 pulse strength
    g.scale.setScalar(1 + k * 0.12);
    glowMat.color.copy(base).multiplyScalar(1 + k * 2.5);
    curtain.material.opacity = 0.1 + k * 0.5;
  };
  return g;
}

export function disposeObject(o) {
  o.traverse((c) => {
    if (c.isMesh || c.isSprite) {
      if (c.geometry && c.geometry !== RING_GEO && c.geometry !== RING_INNER_GEO && c.geometry !== IND_GEO) c.geometry.dispose();
    }
  });
}

// ---------------- garage (lobby) scene ----------------
export function buildGarage() {
  const g = new THREE.Group();
  const floorTex = Tex.grid().clone(); floorTex.needsUpdate = true; floorTex.repeat.set(10, 10);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshStandardMaterial({
    map: floorTex, emissiveMap: floorTex, emissive: 0xffffff, emissiveIntensity: 0.35, metalness: 0.9, roughness: 0.25,
  }));
  floor.rotation.x = -Math.PI / 2; g.add(floor);
  // turntable
  const tt = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.25, 48), std(0x141a33, { metalness: 0.9, roughness: 0.2 }));
  tt.position.y = 0.12; g.add(tt);
  const ttRing = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.06, 8, 64), basic(0x19e6ff));
  ttRing.rotation.x = Math.PI / 2; ttRing.position.y = 0.26; g.add(ttRing);
  const ttRing2 = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.03, 8, 64), basic(0xff3df0));
  ttRing2.rotation.x = Math.PI / 2; ttRing2.position.y = 0.26; g.add(ttRing2);
  // back wall with neon strips
  const wallMat = std(0x0a0e22, { metalness: 0.6, roughness: 0.6 });
  for (let i = 0; i < 9; i++) {
    const a = Math.PI + (i - 4) * 0.28;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(5.2, 14, 0.4), wallMat);
    panel.position.set(Math.sin(a) * 16, 7, Math.cos(a) * 16); panel.lookAt(0, 7, 0); g.add(panel);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.15, 12, 0.1), basic(i % 2 ? 0x19e6ff : 0xff3df0));
    strip.position.copy(panel.position).multiplyScalar(0.98); strip.lookAt(0, 7, 0); g.add(strip);
  }
  // ceiling light bar
  const bar = new THREE.Mesh(new THREE.TorusGeometry(9, 0.12, 8, 64), basic(0x7ff4ff));
  bar.rotation.x = Math.PI / 2; bar.position.y = 9; g.add(bar);
  // traffic cones
  for (const [x, z] of [[-4.5, -1.5], [-5.2, 0.8], [4.6, -1.2], [5.4, 1.4]]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 16), std(0xff6a00, { emissive: 0xff4400, emissiveIntensity: 0.5 }));
    cone.position.set(x, 0.4, z); g.add(cone);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.1, 16), basic(0xffffff));
    band.position.set(x, 0.5, z); g.add(band);
  }
  return { group: g, turntable: tt };
}
