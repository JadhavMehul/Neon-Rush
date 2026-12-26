// Procedural low-poly models: hover-bikes, riders, traffic, pickups, gates.
import * as THREE from 'three';
import { Tex } from './textures.js';
import { HALF_W, OUTER } from './track.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import bikeGlbUrl from '../assets/Tron Lught Cycle/Tron_Motorcycle.glb?url';

// ---------------- GLB bike model ----------------
// Loaded once at startup; buildBike() clones it (geometry shared, materials swapped per bike).
const BIKE_LENGTH = 3.0; // matches the procedural bike's footprint
let bikeTemplate = null;

export async function loadBikeModel() {
  if (bikeTemplate) return bikeTemplate;
  const gltf = await new GLTFLoader().loadAsync(bikeGlbUrl);
  const model = gltf.scene;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const s = BIKE_LENGTH / size.z;
  const center = box.getCenter(new THREE.Vector3());
  // centre on x/z, wheels on the ground (y = 0). Model's front already points to -z.
  model.scale.multiplyScalar(s);
  model.position.set(-center.x * s, -box.min.y * s, -center.z * s).add(model.position.clone().multiplyScalar(s));
  const t = new THREE.Group();
  t.add(model);
  t.traverse((o) => {
    if (o.isMesh) {
      o.geometry.userData.shared = true; // keep disposeObject from freeing the template's geometry
      o.userData.neon = o.material?.name === 'Blue Neon';
    }
  });
  t.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(t);
  t.userData.size = b.getSize(new THREE.Vector3());
  t.userData.rearZ = b.max.z;
  bikeTemplate = t;
  return t;
}

function buildGlbBike(def, withRider) {
  const g = new THREE.Group();
  const neonColor = def.color ?? 0x19e6ff;
  const accentColor = def.accent ?? 0x5ff5ff;
  const bodyMat = std(0x161a26, { metalness: 0.85, roughness: 0.28 });
  const neonMat = basic(neonColor);
  const model = bikeTemplate.clone(true);
  model.traverse((o) => { if (o.isMesh) o.material = o.userData.neon ? neonMat : bodyMat; });
  g.add(model);

  const { size, rearZ } = bikeTemplate.userData;
  const exGlow = glowSprite(accentColor, 0.9, 0.85);
  exGlow.position.set(0, size.y * 0.4, rearZ + 0.1);
  g.add(exGlow);

  const ug = glowPlane(neonColor, 2.2, 3.6, 0.45);
  ug.position.y = -0.08;
  g.add(ug);

  if (withRider) g.add(buildRider(accentColor));
  g.userData.exGlow = exGlow;
  g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  return g;
}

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

export function buildBike(def, withRider = false) {
  if (bikeTemplate) return buildGlbBike(def, withRider);
  const g = new THREE.Group();
  const bodyColor = def.color ?? 0xd47a44;
  const accentColor = def.accent ?? 0x5ff5ff;
  const trimColor = 0x7da4b8;
  const chassisColor = 0xc8d6e2;

  const hullMat = std(bodyColor, { metalness: 0.45, roughness: 0.35, emissive: bodyColor, emissiveIntensity: 0.08 });
  const trimMat = std(trimColor, { metalness: 0.55, roughness: 0.32 });
  const strutMat = std(chassisColor, { metalness: 0.5, roughness: 0.35 });
  const darkMat = std(0x1b2030, { metalness: 0.7, roughness: 0.45 });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x4b1228,
    emissive: 0x240614,
    emissiveIntensity: 0.35,
    metalness: 0.25,
    roughness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.92,
  });

  // 1. Main armored chassis & nose cowling
  const nose = new THREE.Mesh(
    profileGeo(
      [
        [1.42, 0.54],
        [1.22, 0.84],
        [0.45, 0.96],
        [-0.35, 1.05],
        [-1.38, 0.92],
        [-1.48, 0.74],
        [-0.55, 0.56],
        [0.65, 0.48],
      ],
      0.72,
      0.05
    ),
    hullMat
  );
  g.add(nose);

  // Front lip trim
  const noseLip = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.07, 0.65), trimMat);
  noseLip.position.set(0, 0.56, -1.12);
  noseLip.rotation.x = 0.22;
  g.add(noseLip);

  // 2. Enclosed burgundy canopy
  const canopyShape = new THREE.Shape();
  canopyShape.moveTo(1.05, 0.84);
  canopyShape.quadraticCurveTo(0.85, 1.48, 0.18, 1.54);
  canopyShape.lineTo(-0.55, 1.46);
  canopyShape.lineTo(-0.72, 0.96);
  canopyShape.closePath();

  const canopyGeo = new THREE.ExtrudeGeometry(canopyShape, {
    depth: 0.66,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  canopyGeo.translate(0, 0, -0.33);
  canopyGeo.rotateY(Math.PI / 2);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  g.add(canopy);

  // 3. Rear tail fin + glowing cyan ribs
  const tailGeo = profileGeo(
    [
      [-0.55, 0.96],
      [-1.52, 0.95],
      [-1.45, 0.76],
      [-0.62, 0.66],
    ],
    0.54,
    0.03
  );
  g.add(new THREE.Mesh(tailGeo, hullMat));

  for (let i = 0; i < 5; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.12), basic(accentColor));
    rib.position.set(0, 0.87 - i * 0.02, 0.72 + i * 0.17);
    rib.rotation.x = -0.14;
    g.add(rib);
  }

  // 4. Side intake vents & pivot joints
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.88, 16), trimMat);
    pivot.rotation.z = Math.PI / 2;
    pivot.position.set(sx * 0.15, 0.56, 0.35);
    g.add(pivot);

    const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.92, 12), darkMat);
    hubCap.rotation.z = Math.PI / 2;
    hubCap.position.copy(pivot.position);
    g.add(hubCap);

    // Side louvered thruster pods
    const podGroup = new THREE.Group();
    podGroup.position.set(sx * 0.62, 0.24, 0.42);
    podGroup.rotation.y = sx * -0.12;

    const podBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.4, 0.95), hullMat);
    podGroup.add(podBody);

    const nozzle = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.22), trimMat);
    nozzle.position.set(0, -0.02, -0.46);
    podGroup.add(nozzle);

    const bore = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.24), darkMat);
    bore.position.set(0, -0.02, -0.47);
    podGroup.add(bore);

    for (let r = 0; r < 5; r++) {
      const louver = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.43, 0.06), darkMat);
      louver.position.set(0, 0.02, -0.25 + r * 0.16);
      podGroup.add(louver);
    }
    g.add(podGroup);
  }

  // 5. Front fender & twin-arm fork
  const fender = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.62, 0.68, 20, 1, true, -Math.PI * 0.42, Math.PI * 0.84),
    trimMat
  );
  fender.rotation.z = Math.PI / 2;
  fender.rotation.y = Math.PI / 2;
  fender.position.set(0, 0.44, -1.26);
  g.add(fender);

  for (const sx of [-1, 1]) {
    for (const yOff of [0, -0.2]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 1.18), strutMat);
      arm.position.set(sx * 0.42, 0.56 + yOff, -0.86);
      arm.rotation.x = yOff === 0 ? 0.32 : 0.44;
      arm.rotation.y = sx * -0.08;
      g.add(arm);
    }
  }

  // 6. Rear fender arch & swingarm
  const rearFender = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.56, 0.56, 18, 1, true, Math.PI * 0.1, Math.PI * 0.72),
    hullMat
  );
  rearFender.rotation.z = Math.PI / 2;
  rearFender.rotation.y = Math.PI / 2;
  rearFender.position.set(0, 0.42, 1.24);
  g.add(rearFender);

  for (const sx of [-1, 1]) {
    const swing = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.14, 0.92), strutMat);
    swing.position.set(sx * 0.38, 0.44, 0.86);
    swing.rotation.x = -0.14;
    g.add(swing);
  }

  // 7. Hubbed wheels with cyan inner glow rings
  const tireMat = std(0x232834, { metalness: 0.25, roughness: 0.78 });
  const rimMat = basic(accentColor);
  const wheelConfigs = [
    { z: -1.28, y: 0.44, r: 0.5, w: 0.48 },
    { z: 1.24, y: 0.42, r: 0.46, w: 0.44 },
  ];

  for (const wc of wheelConfigs) {
    const wg = new THREE.Group();
    wg.position.set(0, wc.y, wc.z);

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(wc.r, wc.r, wc.w, 24), tireMat);
    tire.rotation.z = Math.PI / 2;
    wg.add(tire);

    for (const sx of [-1, 1]) {
      const innerRim = new THREE.Mesh(new THREE.TorusGeometry(wc.r * 0.74, 0.035, 8, 28), rimMat);
      innerRim.rotation.y = Math.PI / 2;
      innerRim.position.x = sx * (wc.w * 0.46);
      wg.add(innerRim);

      const outerLip = new THREE.Mesh(new THREE.TorusGeometry(wc.r * 0.88, 0.04, 8, 28), strutMat);
      outerLip.rotation.y = Math.PI / 2;
      outerLip.position.x = sx * (wc.w * 0.51);
      wg.add(outerLip);

      for (let s = 0; s < 3; s++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.08, wc.r * 0.72, 0.13), strutMat);
        const angle = (s * Math.PI * 2) / 3 + 0.35;
        spoke.position.set(sx * (wc.w * 0.44), Math.cos(angle) * wc.r * 0.36, Math.sin(angle) * wc.r * 0.36);
        spoke.rotation.x = -angle;
        wg.add(spoke);
      }
    }

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, wc.w + 0.08, 14), strutMat);
    hub.rotation.z = Math.PI / 2;
    wg.add(hub);

    g.add(wg);
  }

  // 8. Exhaust glow + optional rider + under-glow
  const exGlow = glowSprite(accentColor, 0.9, 0.85);
  exGlow.position.set(0, 0.32, 1.55);
  g.add(exGlow);

  const ug = glowPlane(accentColor, 2.2, 3.6, 0.45);
  ug.position.y = -0.08;
  g.add(ug);

  if (withRider) g.add(buildRider(accentColor));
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
      if (c.geometry && !c.geometry.userData.shared && c.geometry !== RING_GEO && c.geometry !== RING_INNER_GEO && c.geometry !== IND_GEO) c.geometry.dispose();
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
