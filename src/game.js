// The race: player physics, traffic, pickups, gates, timer, camera and effects.
import * as THREE from 'three';
import { Track, makeFrame, HALF_W, LANE_W } from './track.js';
import {
  buildBike, buildTraffic, TRAFFIC_TYPES, buildOrb, buildPad, padMaterial, buildGate, disposeObject,
} from './models.js';
import { Theme, themeForZone } from './theme.js';
import { Particles } from './particles.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { POWERUPS, BASE_TIME, Save, effectiveStats, bikeById } from './data.js';
import { Platform } from './sdk.js';
import { LANES } from './textures.js';
import { Tex } from './textures.js';

const laneX = (i) => -HALF_W + LANE_W * (i + 0.5);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = THREE.MathUtils.clamp;
// HUD speed scale measured from the reference video: ~150 MPH shown at ~50 m/s of distance gained
const MS_TO_MPH = 3.0;

export class Game {
  constructor(hud) {
    this.hud = hud;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1800);
    // bright sci-fi daylight: haze, sky/ground bounce and a strong sun
    this.scene.fog = new THREE.FogExp2(Theme.c.fog.getHex(), 0.0018);
    this.scene.add(new THREE.HemisphereLight(0xd8efff, 0x3a4c7a, 1.5));
    const sun = new THREE.DirectionalLight(0xfff4e0, 2.4);
    sun.position.set(30, 60, 20);
    this.scene.add(sun, sun.target);
    this.sunLight = sun;

    this.buildSky();
    this.track = new Track(this.scene);
    this.particles = new Particles(this.scene);
    this.fr = makeFrame(); this.fr2 = makeFrame();
    this.v1 = new THREE.Vector3(); this.v2 = new THREE.Vector3(); this.v3 = new THREE.Vector3();
    this.camUp = new THREE.Vector3(0, 1, 0);
    this.pools = { car: [], truck: [], bike: [], tanker: [], drone: [], sports: [], van: [] };
    this.buildOrbs();
    this.bloomKick = 0;
    this.state = 'idle';
    this.paused = false;
  }

  buildSky() {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTime: { value: 0 }, uTop: { value: Theme.c.skyTop }, uHor: { value: Theme.c.skyHor }, uFog: { value: Theme.c.fog } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `
        varying vec3 vDir; uniform float uTime; uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uFog;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){
          float y = vDir.y;
          vec3 c = mix(uHor, uTop, smoothstep(0.0, 0.55, y));
          c = mix(uFog, c, smoothstep(-0.12, 0.05, y));              // haze band at the horizon
          // high wispy clouds
          vec2 uv = vDir.xz / max(0.15, y + 0.2) * 1.6;
          float cl = n(uv * 1.3 + uTime * 0.01) * 0.6 + n(uv * 3.1) * 0.4;
          c = mix(c, vec3(1.0), smoothstep(0.55, 0.85, cl) * smoothstep(0.03, 0.25, y) * 0.55);
          // sun + glow
          vec3 sd = normalize(vec3(0.3, 0.6, -0.75));
          float d = max(dot(vDir, sd), 0.0);
          c += vec3(1.0, 0.97, 0.9) * (pow(d, 600.0) * 2.0 + pow(d, 12.0) * 0.25);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    sky.renderOrder = -10;
    this.sky = sky;
    this.scene.add(sky);

    // soft cloud deck far below the highway
    const cloudTex = Tex.clouds();
    this.cloudTex = cloudTex;
    cloudTex.repeat.set(6, 6);
    this.clouds = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshBasicMaterial({
      map: cloudTex, transparent: true, depthWrite: false, opacity: 1, color: 0xffffff,
    }));
    this.clouds.rotation.x = -Math.PI / 2;
    this.scene.add(this.clouds);
  }

  // Energy orbs: one InstancedMesh for cores + one for halos, rebuilt each frame from this.rings.
  buildOrbs() {
    const MAX = 240;
    const core = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.5, 2.2) });
    const halo = new THREE.MeshBasicMaterial({ color: 0x5fd8ff, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false });
    this.orbCore = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.42, 2), core, MAX);
    this.orbHalo = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.75, 1), halo, MAX);
    for (const im of [this.orbCore, this.orbHalo]) { im.frustumCulled = false; im.count = 0; this.scene.add(im); }
    this.orbMax = MAX;
    this._orbObj = new THREE.Object3D();
  }

  // ---------------------------------------------------------------- run lifecycle
  start(bikeId) {
    this.cleanup();
    Theme.reset();
    this.track.reset();
    this.particles.clear();
    const def = bikeById(bikeId);
    const [P, H, B, S] = effectiveStats(bikeId);
    this.stats = {
      top: 40 + P * 3.2,      // starter (P=3) cruises at ~49.6 m/s ≈ 149 MPH, like the video
      accel: 14 + P * 1.2,
      latMax: 17 + H * 1.4,   // lateral m/s: ~0.2 s per lane change
      resp: 14 + H * 0.8,
      brake: 14 + B * 3,
      maxHp: 60 + S * 12,
      armor: 1 - S * 0.025,
    };
    const shop = (id) => Save.shopLevel(id);
    this.up = {
      gateBonus: shop('gateBonus') * 0.6,
      time: 5 + shop('time'),
      grip: 6 + shop('grip') * 2,
      overdrive: 4 + shop('overdrive'),
      magnet: 8 + shop('magnet') * 2,
      repair: 0.4 + shop('repair') * 0.12,
      nitroCharge: 1.7 * (1 + shop('nitroCap') * 0.2),  // % per second while riding (~60 s to full)
    };
    if (this.bike) { this.scene.remove(this.bike); disposeObject(this.bike); }
    this.bike = buildBike(def, true);
    this.bikeDef = def;
    this.scene.add(this.bike);

    this.p = {
      s: 4, x: laneX(2), lane: 2, xVel: 0, speed: 0, hp: this.stats.maxHp, nitro: 0, nitroOn: false,
      boost: 0, invuln: 0, shield: false, grip: 0, overdrive: 0, magnet: 0, wobble: 0,
    };
    this.time = BASE_TIME;
    this.zone = 1;
    this.zoneStart = 0;
    this.nextGateS = this.gateGap(1);
    this.gateBuilt = false;
    this.spawnS = 140;
    this.traffic = []; this.rings = []; this.pads = []; this.orbs = []; this.gates = [];
    this.nearMiss = 0; this.ringsGot = 0; this.ringCombo = 0; this.lastRingT = 0;
    this.playtime = 0; this.gatesPassed = 0; this.revived = false;
    this.shake = 0; this.fovPunch = 0; this.warnSec = 99;
    this.countdown = 3.2; this.lastCount = 4;
    this.bestBefore = Save.d.best;
    this.beatBest = false;
    this.paused = false;
    this.state = 'countdown';
    Input.laneQueue = 0;
    this.bike.visible = true;
    this.track.update(0);
    this.snapCamera();
    Audio.engineStart();
    Audio.startMusic(1);
    this.hud.show();
  }

  // first gate ~1490 m (measured from the video's zone bar), each later zone a bit longer
  gateGap(zone) { return 1490 + 110 * (zone - 1); }

  cleanup() {
    const rm = (arr, poolKey) => (arr || []).forEach((e) => { this.scene.remove(e.mesh); if (poolKey) this.release(poolKey(e), e.mesh); else disposeObject(e.mesh); });
    rm(this.traffic, (e) => e.type);
    rm(this.pads); rm(this.orbs); rm(this.gates);
    this.traffic = []; this.rings = []; this.pads = []; this.orbs = []; this.gates = [];
  }

  acquire(type) {
    const pool = this.pools[type];
    let m = pool.pop();
    if (!m) m = buildTraffic(type);
    m.visible = true; m.rotation.set(0, 0, 0);
    if (m.userData.ind) for (const side of ['-1', '1']) m.userData.ind[side].forEach((l) => (l.visible = false));
    this.scene.add(m);
    return m;
  }
  release(type, m) { this.scene.remove(m); this.pools[type].push(m); }

  setPaused(p) {
    if (this.state === 'idle' || this.state === 'over') return;
    this.paused = p;
    if (p) { Audio.engineStop(); Platform.gameplayStop(); } else { Audio.engineStart(); Platform.gameplayStart(); }
  }

  revive() {
    this.revived = true;
    this.p.hp = this.stats.maxHp;
    this.time = Math.max(0, this.time) + 10;
    this.p.invuln = 2.5; this.p.speed = 35; this.p.xVel = 0;
    this.traffic = this.traffic.filter((t) => {
      if (t.s > this.p.s - 30 && t.s < this.p.s + 160) { this.release(t.type, t.mesh); return false; }
      return true;
    });
    this.bike.visible = true;
    this.bike.rotation.set(0, 0, 0);
    this.state = 'race';
    this.hud.show();
    Audio.engineStart();
    Platform.gameplayStart();
    this.hud.popup('REVIVED +10s', '#37ff8b');
  }

  results() {
    const distance = Math.floor(this.p.s);
    const energy = this.ringsGot + Math.floor(distance / 50) + this.gatesPassed * 25 + this.nearMiss * 2;
    return { distance, energy, gates: this.gatesPassed, playtime: Math.round(this.playtime), nearMiss: this.nearMiss, zone: this.zone, best: this.beatBest };
  }

  end(reason) {
    this.state = 'ending';
    this.endTimer = 1.6;
    this.endReason = reason;
    Platform.gameplayStop();
    Audio.engineStop();
    if (reason === 'destroyed') {
      Audio.crash();
      this.track.point(this.p.s, this.p.x, 0.8, this.v1, this.fr);
      this.particles.burst(this.v1, 160, 0x7ff4ff, 22, 1.2);
      this.particles.burst(this.v1, 80, 0xffffff, 12, 0.8);
      this.particles.burst(this.v1, 60, this.bikeDef.color, 16, 1.4);
      this.hud.flash('rgba(120,220,255,0.8)');
      this.shake = 1.4;
      this.hud.bigText('DESTROYED', '#ff3b6b');
    } else {
      Audio.warn();
      this.hud.bigText('TIME UP', '#ffc21a');
    }
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    this.sky.material.uniforms.uTime.value += dt;
    padMaterial() && (padMaterial().map.offset.y -= dt * 2.5);
    Theme.update(dt);
    this.track.tick(dt);
    this.scene.fog.color.copy(Theme.c.fog);
    this.bloomKick *= Math.exp(-dt * 3);
    for (const g of this.gates || []) if (g.pulseT !== undefined) { g.pulseT += dt; g.mesh.userData.pulse(Math.max(0, 1 - g.pulseT / 0.7)); }
    if (this.paused || this.state === 'idle' || this.state === 'over') return;
    const p = this.p;

    if (this.state === 'countdown') {
      this.countdown -= dt;
      const n = Math.ceil(this.countdown - 0.2);
      if (n !== this.lastCount && n >= 0) {
        this.lastCount = n;
        if (n > 0) { this.hud.bigText(String(n), '#19e6ff', 0.7); Audio.count(); } else { this.hud.bigText('GO!', '#37ff8b', 0.8); Audio.go(); }
      }
      // rolling start at cruise speed (in the video the timer starts at 32.00 with the bike already at speed)
      if (this.countdown <= 0.2) { this.state = 'race'; this.p.speed = this.stats.top; Platform.gameplayStart(); }
      this.updateBikeMesh(dt);
      this.updateCamera(dt);
      this.hud.frame(this.hudData());
      return;
    }

    if (this.state === 'ending') {
      this.endTimer -= dt;
      p.speed = Math.max(0, p.speed - 60 * dt);
      p.s += p.speed * dt;
      if (this.endReason === 'destroyed') {
        this.bike.visible = this.endTimer > 1.45 ? true : false;
        if (Math.random() < 0.5) {
          this.track.point(p.s, p.x + rand(-1, 1), rand(0.2, 1.5), this.v1, this.fr);
          this.v2.set(rand(-6, 6), rand(2, 10), rand(-6, 6));
          this.particles.emit(this.v1, this.v2, Math.random() < 0.5 ? 0x19e6ff : 0xffffff, 0.5, 2);
        }
      }
      if (this.endReason !== 'destroyed') this.updateBikeMesh(dt);
      this.updateWorld(dt);
      this.updateCamera(dt);
      this.particles.update(dt);
      if (this.endTimer <= 0) {
        this.state = 'over';
        this.hud.gameOver(this.endReason, !this.revived);
      }
      return;
    }

    // ---- race ----
    this.playtime += dt;
    this.time -= dt;
    if (this.time < 7 && this.time > 0) {
      const sec = Math.ceil(this.time);
      if (sec !== this.warnSec) { this.warnSec = sec; Audio.warn(); }
    }
    if (this.time <= 0) { this.time = 0; this.end('timeup'); return; }

    // timers
    p.invuln = Math.max(0, p.invuln - dt);
    p.boost = Math.max(0, p.boost - dt);
    p.grip = Math.max(0, p.grip - dt);
    p.overdrive = Math.max(0, p.overdrive - dt);
    p.magnet = Math.max(0, p.magnet - dt);
    this.fovPunch *= Math.exp(-dt * 4);
    this.shake *= Math.exp(-dt * 6);

    // nitro: starts empty and charges while riding (faster with near misses / orbs).
    // It can only be fired when the bar is FULL, and then burns the whole bar (~4 s).
    if (!p.nitroOn) {
      const wasReady = p.nitro >= 100;
      p.nitro = Math.min(100, p.nitro + this.up.nitroCharge * dt);
      if (!wasReady && p.nitro >= 100) { this.hud.popup('NITRO READY', '#7fd8ff'); Audio.powerup(); }
    }
    if (!p.nitroOn && Input.nitro && (p.nitro >= 100 || p.overdrive > 0)) { p.nitroOn = true; Audio.nitro(); }
    if (p.nitroOn) {
      if (p.overdrive > 0) p.nitro = 100;
      else {
        p.nitro -= 25 * dt;
        if (p.nitro <= 0) { p.nitro = 0; p.nitroOn = false; }
      }
      this.shake = Math.max(this.shake, 0.12);
    }

    // speed
    const st = this.stats;
    let target = st.top;
    const braking = Input.brake;
    if (braking) target = 18;
    if (p.nitroOn) target = st.top * 1.33;
    if (p.boost > 0) target = Math.max(target, st.top * 1.42);
    if (p.speed < target) p.speed = Math.min(target, p.speed + (p.nitroOn || p.boost > 0 ? 45 : st.accel) * dt);
    else p.speed = Math.max(target, p.speed - (braking ? st.brake : 16) * dt);
    p.s += p.speed * dt;

    // lane steering: each tap moves exactly one lane; mouse / touch-drag picks the lane under the pointer
    if (Input.pointerSteer) {
      Input.laneQueue = 0;
      const px = Input.mouseX * (HALF_W - 0.6);
      p.lane = clamp(Math.round((px + HALF_W) / LANE_W - 0.5), 0, LANES - 1);
    } else if (Input.laneQueue !== 0) {
      p.lane = clamp(p.lane + Math.sign(Input.laneQueue), 0, LANES - 1);
      Input.laneQueue -= Math.sign(Input.laneQueue);
    }
    const grip = p.grip > 0 ? 1.55 : 1;
    const latMax = st.latMax * grip;
    const desired = clamp((laneX(p.lane) - p.x) * 16, -latMax, latMax);
    p.xVel += (desired - p.xVel) * Math.min(1, st.resp * grip * dt);
    this.track.frame(p.s, this.fr);
    p.x += p.xVel * dt;
    const lim = HALF_W - 0.7;
    if (Math.abs(p.x) > lim) {
      const sgn = Math.sign(p.x);
      p.x = sgn * lim;
      if (p.xVel * sgn > 0) p.xVel = -p.xVel * 0.3;
      p.speed *= 1 - 0.6 * dt;
      this.track.point(p.s, p.x + sgn * 0.4, 0.5, this.v1, this.fr);
      this.v2.copy(this.fr.up).multiplyScalar(4).addScaledVector(this.fr.fwd, -8);
      this.particles.emit(this.v1, this.v2, 0xffa040, 0.4, 2);
    }

    this.spawn();
    this.updateWorld(dt);
    this.collide(dt);
    this.updateBikeMesh(dt);
    this.updateCamera(dt);
    this.particles.update(dt);
    this.track.update(p.s);
    Audio.engineUpdate(clamp(p.speed / (st.top * 1.4), 0, 1), p.nitroOn);

    if (!this.beatBest && this.bestBefore > 200 && p.s > this.bestBefore) {
      this.beatBest = true;
      this.hud.popup('NEW BEST DISTANCE!', '#ffc21a');
      Platform.happytime();
    }
    this.hud.frame(this.hudData());
  }

  hudData() {
    const p = this.p;
    const zoneLen = this.nextGateS - this.zoneStart;
    return {
      time: this.time, zone: this.zone, zoneProgress: clamp((p.s - this.zoneStart) / zoneLen, 0, 1),
      dist: Math.floor(p.s), mph: Math.round(p.speed * MS_TO_MPH), nearMiss: this.nearMiss,
      nitro: p.nitro / 100, nitroOn: p.nitroOn, nitroReady: !p.nitroOn && (p.nitro >= 100 || p.overdrive > 0), hp: p.hp / this.stats.maxHp, energy: this.ringsGot,
      shield: p.shield, grip: p.grip, overdrive: p.overdrive, magnet: p.magnet,
      left: p.xVel < -2, right: p.xVel > 2, brake: Input.brake,
    };
  }

  // ---------------------------------------------------------------- spawning
  spawn() {
    const p = this.p;
    // gate
    if (!this.gateBuilt && this.nextGateS < p.s + 800) {
      const mesh = buildGate(this.zone + 1, themeForZone(this.zone + 1));
      this.scene.add(mesh);
      this.track.place(mesh, this.nextGateS, 0, 0, this.fr);
      this.gates.push({ s: this.nextGateS, mesh, passed: false });
      this.gateBuilt = true;
    }
    const z = this.zone;
    while (this.spawnS < p.s + 520) {
      const s = this.spawnS;
      if (Math.abs(s - this.nextGateS) < 45) { this.spawnS += 50; continue; }
      const r = Math.random();
      const trafficChance = Math.min(0.62, 0.42 + z * 0.025);
      if (r < trafficChance) {
        let n = 1;
        if (Math.random() < 0.3 + z * 0.06) n++;
        if (z > 3 && Math.random() < 0.15 + z * 0.03) n++;
        n = Math.min(n, LANES - 2);
        const lanes = [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5).slice(0, n);
        for (const l of lanes) {
          const tr = Math.random();
          let type = tr < 0.13 ? 'truck' : tr < 0.22 ? 'tanker' : tr < 0.36 ? 'bike' : tr < 0.5 ? 'sports' : tr < 0.62 ? 'van' : 'car';
          // traffic speeds scaled to the video's slower cruise (~50 m/s)
          const speed = type === 'truck' || type === 'tanker' ? rand(19, 25) : type === 'bike' ? rand(26, 34)
            : type === 'sports' ? rand(28, 35) : type === 'van' ? rand(21, 26) : rand(22, 31);
          const mesh = this.acquire(type);
          this.traffic.push({ type, s: s + rand(0, 18), x: laneX(l), tx: laneX(l), lane: l, speed, mesh, ...TRAFFIC_TYPES[type], prevDs: 999, hit: false, laneT: rand(2, 6), signalT: 0, signalDir: 0, pendingLane: -1, spin: 0, flyY: 0, flyV: 0 });
        }
        this.spawnS += Math.max(30, rand(48, 82) - z * 3);
      } else if (r < trafficChance + 0.2) {
        // energy orbs: a straight line in a single lane
        const count = 8 + ((Math.random() * 6) | 0);
        const lane = (Math.random() * LANES) | 0;
        for (let k = 0; k < count; k++) this.rings.push({ s: s + k * 5.5, x: laneX(lane), h: 1.15, got: false });
        this.spawnS += count * 5.5 + 20;
      } else if (r < trafficChance + 0.28) {
        const mesh = buildPad(); this.scene.add(mesh);
        this.pads.push({ s, x: laneX((Math.random() * LANES) | 0), mesh });
        this.spawnS += 40;
      } else if (r < trafficChance + 0.34) {
        const keys = Object.keys(POWERUPS);
        // weight towards time when low
        let key = keys[(Math.random() * keys.length) | 0];
        if (this.time < 12 && Math.random() < 0.4) key = 'time';
        const mesh = buildOrb(POWERUPS[key]); this.scene.add(mesh);
        this.orbs.push({ s, x: laneX((Math.random() * LANES) | 0), key, mesh });
        this.spawnS += 40;
      } else {
        this.spawnS += 30;
      }
    }
  }

  // ---------------------------------------------------------------- world update
  updateWorld(dt) {
    const p = this.p;
    const t = performance.now() / 1000;
    // traffic
    for (let i = this.traffic.length - 1; i >= 0; i--) {
      const c = this.traffic[i];
      // follow slower vehicle ahead in same lane
      for (const o of this.traffic) {
        if (o === c) continue;
        const d = o.s - c.s;
        if (d > 0 && d < (o.len + c.len) / 2 + 8 && Math.abs(o.x - c.x) < 2.2 && c.speed > o.speed) c.speed = o.speed;
      }
      // lane changes in later zones: blink the indicator 3 times over 3 s, then move over
      if (this.zone >= 2 && !c.hit && c.type !== 'drone') {
        if (c.signalT > 0) {
          c.signalT -= dt;
          if (c.signalT <= 0) {
            c.signalT = 0;
            const blocked = this.traffic.some((o) => o !== c && o.lane === c.pendingLane && Math.abs(o.s - c.s) < 14);
            if (!blocked) { c.lane = c.pendingLane; c.tx = laneX(c.lane); }
            c.pendingLane = -1;
          }
        } else {
          c.laneT -= dt;
          if (c.laneT <= 0) {
            c.laneT = rand(3, 7) / Math.min(3, this.zone * 0.5);
            const nl = clamp(c.lane + (Math.random() < 0.5 ? -1 : 1), 0, LANES - 1);
            const blocked = this.traffic.some((o) => o !== c && o.lane === nl && Math.abs(o.s - c.s) < 14);
            if (nl !== c.lane && !blocked) { c.pendingLane = nl; c.signalDir = Math.sign(nl - c.lane); c.signalT = 3.0; }
          }
        }
      }
      const ind = c.mesh.userData.ind;
      if (ind) {
        // 3 blinks in 3 s: on for the first half of each second
        const on = c.signalT > 0 && ((3 - c.signalT) % 1) < 0.5;
        for (const side of [-1, 1]) for (const l of ind[side]) l.visible = on && side === c.signalDir;
      }
      // bots: quick eased lane change (~0.35 s per lane)
      c.x += clamp((c.tx - c.x) * Math.min(1, dt * 9), -11 * dt, 11 * dt);
      c.s += c.speed * dt;
      let h = (c.hover || 0.35) + Math.sin(t * (c.hover ? 3 : 2) + i) * (c.hover ? 0.25 : 0.06);
      if (c.mesh.userData.spinner) c.mesh.userData.spinner.rotation.y += dt * 9;
      if (c.flyV || c.flyY > 0) { c.flyV -= 30 * dt; c.flyY = Math.max(0, c.flyY + c.flyV * dt); h += c.flyY; c.spin += dt * 6; }
      this.track.place(c.mesh, c.s, c.x, h, this.fr);
      const lean = clamp((c.tx - c.x) * 0.12, -0.25, 0.25);
      c.mesh.rotateZ(-lean + Math.sin(c.spin) * (c.spin ? 0.6 : 0));
      if (c.spin) c.mesh.rotateY(c.spin * 0.6);
      if (c.s < p.s - 40 || c.s > p.s + 900) { this.release(c.type, c.mesh); this.traffic.splice(i, 1); }
    }
    // energy orbs (instanced)
    const o3 = this._orbObj;
    let n = 0;
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      if (r.got || r.s < p.s - 1.5) { this.rings.splice(i, 1); continue; }
      if (p.magnet > 0 && r.s - p.s < 40 && r.s > p.s - 2) {
        r.x += (p.x - r.x) * Math.min(1, dt * 9);
        r.s -= Math.min(r.s - p.s, 25 * dt);
      }
      if (n >= this.orbMax || r.s > p.s + 400) continue;
      this.track.place(o3, r.s, r.x, r.h + Math.sin(t * 3 + r.s * 0.1) * 0.12, this.fr);
      o3.scale.setScalar(1 + Math.sin(t * 6 + r.s) * 0.08);
      o3.updateMatrix();
      this.orbCore.setMatrixAt(n, o3.matrix);
      this.orbHalo.setMatrixAt(n, o3.matrix);
      n++;
    }
    this.orbCore.count = this.orbHalo.count = n;
    this.orbCore.instanceMatrix.needsUpdate = this.orbHalo.instanceMatrix.needsUpdate = true;
    for (let i = this.pads.length - 1; i >= 0; i--) {
      const d = this.pads[i];
      this.track.place(d.mesh, d.s, d.x, 0.02, this.fr);
      if (d.s < p.s - 10) { this.scene.remove(d.mesh); disposeObject(d.mesh); this.pads.splice(i, 1); }
    }
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      this.track.place(o.mesh, o.s, o.x, 1.5 + Math.sin(t * 2.5) * 0.25, this.fr);
      o.mesh.userData.shell.rotation.y = t * 1.5; o.mesh.userData.shell.rotation.x = t * 0.7;
      if (o.s < p.s - 2) { this.scene.remove(o.mesh); disposeObject(o.mesh); this.orbs.splice(i, 1); }
    }
    for (let i = this.gates.length - 1; i >= 0; i--) {
      const g = this.gates[i];
      if (g.pulseT === undefined) g.mesh.userData.curtain.material.opacity = 0.1 + Math.sin(t * 6) * 0.05;
      if (!g.passed && p.s >= g.s && this.state === 'race') this.passGate(g);
      if (g.s < p.s - 60) { this.scene.remove(g.mesh); disposeObject(g.mesh); this.gates.splice(i, 1); }
    }
  }

  passGate(g) {
    g.passed = true;
    this.gatesPassed++;
    this.zone++;
    this.zoneStart = g.s;
    this.nextGateS = g.s + this.gateGap(this.zone);
    this.gateBuilt = false;
    g.pulseT = 0;                 // ring pulse on pass-through
    this.bloomKick = 1;           // brief bloom flare (read by main.js)
    Theme.setZone(this.zone);     // blend to the next area's colours
    this.time = Math.max(this.time, BASE_TIME + this.up.gateBonus);
    this.warnSec = 99;
    Audio.gate();
    Platform.happytime();
    this.hud.zonePassed(this.zone, BASE_TIME + this.up.gateBonus);
    this.fovPunch = 8;
    this.track.frame(g.s + 6, this.fr);
    for (let k = 0; k < 140; k++) {
      this.v1.copy(this.fr.pos).addScaledVector(this.fr.right, rand(-HALF_W, HALF_W)).addScaledVector(this.fr.up, rand(0, 10));
      this.v2.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(6).addScaledVector(this.fr.fwd, rand(10, 40));
      this.particles.emit(this.v1, this.v2, Math.random() < 0.7 ? 0x19e6ff : 0xffffff, rand(0.6, 1.4), 1.2);
    }
  }

  collide(dt) {
    const p = this.p;
    for (const c of this.traffic) {
      const ds = c.s - p.s, dx = c.x - p.x;
      const overlapS = Math.abs(ds) < c.len / 2 + 1.1;
      const overlapX = Math.abs(dx) < c.w / 2 + 0.42;
      if (overlapS && overlapX && !c.hit && p.invuln <= 0 && c.flyY <= 0) {
        this.hitTraffic(c, dx);
        if (this.state !== 'race') return;
      }
      // near miss: vehicle just passed us closely without contact
      if (c.prevDs > 0 && ds <= 0 && !c.hit && Math.abs(dx) < c.w / 2 + 2.2 && !overlapX) {
        this.nearMiss++;
        if (!p.nitroOn) p.nitro = Math.min(100, p.nitro + 15);
        this.fovPunch = Math.max(this.fovPunch, 4);
        Audio.nearMiss();
        this.hud.popup('NEAR MISS', '#ff3df0');
      }
      c.prevDs = ds;
    }
    for (const r of this.rings) {
      if (r.got) continue;
      if (Math.abs(r.s - p.s) < 1.7 && Math.abs(r.x - p.x) < 1.5 && r.h < 2.4) {
        r.got = true;
        this.ringsGot++;
        const now = performance.now();
        this.ringCombo = now - this.lastRingT < 700 ? this.ringCombo + 1 : 0;
        this.lastRingT = now;
        Audio.ring(this.ringCombo);
        if (!p.nitroOn) p.nitro = Math.min(100, p.nitro + 1.5);
        this.track.point(p.s + 1, r.x, 1.2, this.v1, this.fr);
        this.particles.burst(this.v1, 10, 0x29b8ff, 5, 0.4);
      }
    }
    for (const d of this.pads) {
      if (!d.used && Math.abs(d.s - p.s) < 3.5 && Math.abs(d.x - p.x) < 1.9) {
        d.used = true; p.boost = 1.6; this.fovPunch = 7; this.shake = 0.4;
        Audio.boostPad(); this.hud.popup('TURBO', '#ffc21a');
      }
    }
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      if (Math.abs(o.s - p.s) < 2.2 && Math.abs(o.x - p.x) < 1.9) {
        this.applyPowerup(o.key);
        this.track.point(o.s, o.x, 1.5, this.v1, this.fr);
        this.particles.burst(this.v1, 50, POWERUPS[o.key].color, 9, 0.7);
        this.scene.remove(o.mesh); disposeObject(o.mesh); this.orbs.splice(i, 1);
      }
    }
  }

  hitTraffic(c, dx) {
    const p = this.p;
    const rel = Math.max(5, p.speed - c.speed);
    const head = Math.abs(dx) < c.w * 0.32;
    this.track.point(p.s + 1, p.x + dx * 0.5, 0.8, this.v1, this.fr);
    if (p.shield) {
      p.shield = false; p.invuln = 0.6;
      c.hit = true; c.flyV = 14; c.tx = c.x + Math.sign(dx || 1) * 6; c.speed += 10;
      Audio.shieldHit();
      this.particles.burst(this.v1, 70, 0xffffff, 14, 0.7);
      this.hud.popup('SHIELD SAVED YOU', '#ffffff');
      this.shake = 0.6;
      p.speed *= 0.85;
      return;
    }
    const dmg = (head ? 50 : 20) * clamp(rel / 30, 0.5, 1.3) * this.stats.armor;
    p.hp -= dmg;
    c.hit = true;
    p.invuln = 0.9;
    p.speed = Math.min(p.speed, c.speed * 0.75);
    p.xVel = -Math.sign(dx || (Math.random() - 0.5)) * 13;
    p.lane = clamp(p.lane - Math.sign(dx || (Math.random() - 0.5)), 0, LANES - 1);
    c.tx = clamp(c.x + Math.sign(dx || 1) * 2.5, -HALF_W + 1, HALF_W - 1);
    c.speed += 6;
    this.shake = head ? 1 : 0.6;
    this.particles.burst(this.v1, 40, 0xffa040, 12, 0.5);
    this.particles.burst(this.v1, 25, 0x7ff4ff, 10, 0.5);
    this.hud.flash('rgba(255,60,90,0.45)');
    if (p.hp <= 0) { p.hp = 0; this.end('destroyed'); return; }
    Audio.hit();
    this.hud.popup(head ? 'HEAVY IMPACT' : 'SCRAPE', '#ff3b6b');
  }

  applyPowerup(key) {
    const p = this.p, u = this.up;
    Audio.powerup();
    Platform.happytime();
    const lbl = POWERUPS[key].label;
    const color = '#' + POWERUPS[key].color.toString(16).padStart(6, '0');
    switch (key) {
      case 'time': this.time += u.time; this.hud.popup(`${lbl} +${u.time}s`, color); this.warnSec = 99; return;
      case 'grip': p.grip = u.grip; break;
      case 'repair': p.hp = Math.min(this.stats.maxHp, p.hp + this.stats.maxHp * u.repair); break;
      case 'refill': p.nitro = 100; p.boost = Math.max(p.boost, 0.8); break;
      case 'overdrive': p.overdrive = u.overdrive; p.nitro = 100; break;
      case 'magnet': p.magnet = u.magnet; break;
      case 'shield': p.shield = true; break;
    }
    this.hud.popup(lbl, color);
  }

  // ---------------------------------------------------------------- visuals
  updateBikeMesh(dt) {
    const p = this.p, b = this.bike;
    const t = performance.now() / 1000;
    const hover = 0.3 + Math.sin(t * 5) * 0.05;
    this.track.place(b, p.s, p.x, hover, this.fr);
    const lean = -p.xVel / (this.stats.latMax * 1.3) * 0.5;
    b.rotateY(-p.xVel * 0.012);
    b.rotateZ(lean);
    b.rotateX(p.nitroOn ? 0.05 : 0);
    // invulnerability blink
    b.visible = this.state === 'ending' ? b.visible : !(p.invuln > 0 && Math.floor(t * 14) % 2 === 0);
    // exhaust trail
    const ex = b.userData.exGlow;
    const boosting = p.nitroOn || p.boost > 0;
    ex.scale.setScalar(boosting ? 1.8 + Math.random() * 0.6 : 0.9);
    if (this.state === 'race') {
      const n = boosting ? 4 : 1;
      for (let k = 0; k < n; k++) {
        this.track.point(p.s + 1.3, p.x + rand(-0.1, 0.1), hover + 0.7 + rand(-0.1, 0.1), this.v1, this.fr);
        this.v2.copy(this.fr.fwd).multiplyScalar(boosting ? rand(-8, -2) : -1).addScaledVector(this.fr.up, rand(-0.5, 0.5));
        this.v2.addScaledVector(this.fr.fwd, p.speed * 0.9);
        const col = boosting ? (Math.random() < 0.5 ? 0x9d5cff : 0x19b8ff) : this.bikeDef.accent;
        this.particles.emit(this.v1, this.v2, col, boosting ? 0.45 : 0.18, 4);
      }
      // shield bubble sparkle
      if (p.shield && Math.random() < 0.4) {
        this.track.point(p.s + rand(-1.5, 1.5), p.x + rand(-1.2, 1.2), hover + rand(0, 1.8), this.v1, this.fr);
        this.v2.copy(this.fr.fwd).multiplyScalar(p.speed);
        this.particles.emit(this.v1, this.v2, 0xffffff, 0.25, 0);
      }
    }
  }

  snapCamera() {
    this.updateCamera(1, true);
  }

  updateCamera(dt, snap = false) {
    const p = this.p, cam = this.camera;
    const sn = clamp(p.speed / 100, 0, 1.4);
    const fr = this.fr2;
    // smooth in track space (lateral + distance), never in world space, so it can't lag at speed
    const k = snap ? 1 : 1 - Math.exp(-dt * 7);
    // tight chase cam: just behind and above the rider, bike fills the lower part of the screen
    const back = 3.7 + sn * 0.5;
    if (snap || this.camX === undefined) { this.camX = p.x * 0.9; this.camBack = back; }
    this.camX += (p.x * 0.9 - this.camX) * k;
    this.camBack += (back - this.camBack) * Math.min(1, dt * 3);
    this.track.point(p.s - this.camBack, this.camX, 2.55 + sn * 0.1, this.v1, fr);
    cam.position.copy(this.v1);
    this.camUp.lerp(fr.up, snap ? 1 : 1 - Math.exp(-dt * 4)).normalize();
    cam.up.copy(this.camUp);
    this.track.point(p.s + 18, this.camX * 0.9, -0.5, this.v2, fr);
    if (this.shake > 0.01) {
      cam.position.x += (Math.random() - 0.5) * this.shake * 0.5;
      cam.position.y += (Math.random() - 0.5) * this.shake * 0.5;
    }
    cam.lookAt(this.v2);
    const boosting = p.nitroOn || p.boost > 0;
    const baseFov = cam.aspect < 1 ? 70 : 56;   // portrait phones need a taller view
    const targetFov = baseFov + sn * 6 + (boosting ? 9 : 0) + this.fovPunch;
    cam.fov += (targetFov - cam.fov) * (snap ? 1 : Math.min(1, dt * 4));
    cam.updateProjectionMatrix();

    // keep sky, clouds and sun-light centred on the camera
    this.sky.position.copy(cam.position);
    this.clouds.position.set(cam.position.x, cam.position.y - 110, cam.position.z);
    this.cloudTex.offset.set(cam.position.x / 4000 * 6, -cam.position.z / 4000 * 6);
    this.sunLight.position.copy(cam.position).add(this.v3.set(30, 60, 20));
    this.sunLight.target.position.copy(cam.position);
  }

  // speed 0..1 for screen effects
  get speedFx() {
    if (!this.p || this.state !== 'race') return 0;
    const boosting = this.p.nitroOn || this.p.boost > 0;
    return boosting ? 1 : clamp((this.p.speed - 45) / 45, 0, 0.5);
  }
}
