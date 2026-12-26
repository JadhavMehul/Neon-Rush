import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Platform } from './sdk.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { HUD } from './hud.js';
import { Game } from './game.js';
import { buildBike, buildGarage, disposeObject, loadBikeModel } from './models.js';
import { applyLayout, initLayoutEditor, LAYOUT_DEFAULT } from './touchlayout.js';
import {
  BIKES, STAT_NAMES, MAX_STAT_UPGRADE, statUpgradeCost, SHOP_ITEMS, shopCost, Save, bikeById, AD_ENERGY, AD_COOLDOWN_MS,
} from './data.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString('en-US');
const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || location.search.includes('touch');
if (isTouch) document.body.classList.add('touch-device');

// ------------------------------------------------------------------ renderer
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.75, 0.55, 0.62);
composer.addPass(renderPass);
composer.addPass(bloom);
composer.addPass(new OutputPass());

let useBloom = true;
function applyQuality() {
  const q = Save.d.settings.quality;
  useBloom = q === 'high';
  const pr = q === 'high' ? Math.min(window.devicePixelRatio, isTouch ? 1.5 : 2) : 1;
  renderer.setPixelRatio(pr);
  composer.setPixelRatio(pr);
  resize();
}

// ------------------------------------------------------------------ lobby scene
const lobby = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(42, 1, 0.1, 200), bike: null, angle: 0, focusX: 0 };
lobby.scene.background = new THREE.Color(0x05061a);
lobby.scene.fog = new THREE.Fog(0x05061a, 14, 40);
lobby.scene.add(new THREE.HemisphereLight(0x8fb8ff, 0x201040, 1.1));
const keyL = new THREE.PointLight(0x19e6ff, 60, 30); keyL.position.set(-5, 5, 4); lobby.scene.add(keyL);
const rimL = new THREE.PointLight(0xff3df0, 60, 30); rimL.position.set(5, 4, -4); lobby.scene.add(rimL);
const topL = new THREE.DirectionalLight(0xffffff, 1.2); topL.position.set(0, 10, 5); lobby.scene.add(topL);
const garage = buildGarage();
lobby.scene.add(garage.group);

function showLobbyBike(def) {
  if (lobby.bike) { garage.turntable.parent.remove(lobby.bike); disposeObject(lobby.bike); }
  lobby.bike = buildBike(def, true);
  lobby.bike.position.y = 0.4;
  lobby.bike.scale.setScalar(1.25);
  garage.group.add(lobby.bike);
}

// ------------------------------------------------------------------ game
HUD.init();
const game = new Game(HUD);
if (location.search.includes('debug')) window.__dbg = { game, Save, Input };
// Optional GLB props (drop files in /public/models and uncomment), e.g.:
// game.track.loadGLBProp('pod', 'models/thruster_pod.glb');
// game.track.loadGLBProp('tower', 'models/city_tower.glb');

let mode = 'loading'; // loading | menu | race
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  bloom.resolution.set(w / 2, h / 2);
  for (const cam of [lobby.camera, game.camera]) { cam.aspect = w / h; cam.updateProjectionMatrix(); }
}
window.addEventListener('resize', resize);

let lastT = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  let scene, camera;
  if (mode === 'race') {
    game.update(dt);
    scene = game.scene; camera = game.camera;
    $('speedlines').style.opacity = (game.speedFx * 0.85).toFixed(2);
  } else {
    lobby.angle += dt * 0.35;
    if (lobby.bike) lobby.bike.rotation.y = lobby.angle;
    garage.turntable.rotation.y = lobby.angle;
    const wide = window.innerWidth > 760;
    const target = currentScreen === 'garage' && wide ? 2.4 : 0;
    lobby.focusX += (target - lobby.focusX) * Math.min(1, dt * 4);
    const t = now / 1000;
    const cam = lobby.camera;
    const portrait = window.innerHeight > window.innerWidth;
    // pan (not orbit) so the bike sits left of the garage panel on wide screens
    cam.position.set(Math.sin(t * 0.15) * 1.2 + lobby.focusX, 2.6 + (portrait ? 1.8 : 0), 7.5 + (portrait ? 4.5 : 0));
    cam.lookAt(lobby.focusX, 0.9 + (portrait ? -0.6 : 0), 0);
    scene = lobby.scene; camera = cam;
    $('speedlines').style.opacity = 0;
  }
  if (useBloom) {
    // bright daylight race needs a high threshold so only emissive lines/gates/pads bloom
    if (mode === 'race') { bloom.threshold = 1.0; bloom.strength = 0.5 + game.bloomKick * 0.9; bloom.radius = 0.45; }
    else { bloom.threshold = 0.62; bloom.strength = 0.75; bloom.radius = 0.55; }
    renderPass.scene = scene; renderPass.camera = camera;
    composer.render(dt);
  } else {
    renderer.render(scene, camera);
  }
}

// ------------------------------------------------------------------ screens
let currentScreen = 'loading';
const MENU_SCREENS = ['lobby', 'garage', 'shop', 'settings'];
function showScreen(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  currentScreen = id;
  $('topbar').classList.toggle('hidden', !MENU_SCREENS.includes(id));
  if (id === 'lobby') refreshLobby();
  if (id === 'garage') refreshGarage();
  if (id === 'shop') refreshShop();
}
let backTarget = 'lobby';
document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => {
  click();
  showScreen(backTarget);
  backTarget = 'lobby';
  showLobbyBike(bikeById(Save.d.bike));
}));

function click() { Audio.unlock(); Audio.click(); }
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200);
}

function refreshTop() {
  $('energyTop').textContent = fmt(Save.d.energy);
  $('lvlNum').textContent = Save.level;
  $('lvlRing').style.strokeDashoffset = (97.4 * (1 - Save.levelProgress())).toFixed(1);
}
function refreshLobby() {
  refreshTop();
  $('bestDist').textContent = fmt(Save.d.best) + 'm';
  $('curBike').textContent = bikeById(Save.d.bike).name;
}

// ------------------------------------------------------------------ user / auth
let user = null;
async function refreshUser() {
  user = await Platform.getUser();
  if (user) {
    $('pname').textContent = user.username;
    $('psub').textContent = 'Progress synced';
    if (user.profilePictureUrl) { $('avatar').src = user.profilePictureUrl; $('avatar').classList.remove('hidden'); }
  } else {
    $('pname').textContent = 'Guest';
    $('psub').textContent = Platform.accountsAvailable ? 'Sign in to sync progress' : 'Progress saved locally';
    $('avatar').classList.add('hidden');
  }
}
$('profile').addEventListener('click', async () => {
  click();
  if (user || !Platform.accountsAvailable) return;
  await Platform.showAuthPrompt();
  await refreshUser();
});

// ------------------------------------------------------------------ lobby buttons
$('btnPlay').addEventListener('click', () => { click(); startRace(); });
$('btnGarage').addEventListener('click', () => { click(); gIndex = BIKES.findIndex((b) => b.id === Save.d.bike); showScreen('garage'); });
$('btnShop').addEventListener('click', () => { click(); showScreen('shop'); });
$('btnSettings').addEventListener('click', () => { click(); showScreen('settings'); });

// ------------------------------------------------------------------ garage
let gIndex = 0;
$('bikePrev').addEventListener('click', () => { click(); gIndex = (gIndex + BIKES.length - 1) % BIKES.length; refreshGarage(); });
$('bikeNext').addEventListener('click', () => { click(); gIndex = (gIndex + 1) % BIKES.length; refreshGarage(); });

function refreshGarage() {
  refreshTop();
  const b = BIKES[gIndex];
  const owned = Save.d.owned.includes(b.id);
  const selected = Save.d.bike === b.id;
  showLobbyBike(b);
  $('bikeIndex').textContent = `${gIndex + 1}/${BIKES.length}`;
  $('bikeName').textContent = b.name;
  const tag = $('bikeTag');
  tag.textContent = selected ? 'SELECTED' : owned ? 'OWNED' : 'LOCKED';
  tag.classList.toggle('locked', !owned);
  const ups = Save.bikeUps(b.id);
  $('statList').innerHTML = STAT_NAMES.map((name, i) => {
    const base = b.stats[i], up = ups[i];
    const segs = Array.from({ length: 14 }, (_, k) => `<i class="${k < base ? 'on' : k < base + up ? 'up' : ''}"></i>`).join('');
    let btn;
    if (!owned) btn = `<button class="up-btn" disabled>LOCKED</button>`;
    else if (up >= MAX_STAT_UPGRADE) btn = `<button class="up-btn" disabled>MAX</button>`;
    else {
      const cost = statUpgradeCost(b, up);
      btn = `<button class="up-btn" data-stat="${i}" ${Save.d.energy < cost ? 'disabled' : ''}><i class="eicon"></i>${fmt(cost)}</button>`;
    }
    return `<div class="stat"><span>${name}</span><div class="segs">${segs}</div>${btn}</div>`;
  }).join('');
  $('statList').querySelectorAll('[data-stat]').forEach((el) => el.addEventListener('click', () => {
    const i = +el.dataset.stat;
    const u = [...Save.bikeUps(b.id)];
    const cost = statUpgradeCost(b, u[i]);
    if (Save.d.energy < cost) { Audio.deny(); return; }
    Save.d.energy -= cost; u[i]++; Save.d.bikeUp[b.id] = u; Save.write();
    Audio.buy(); refreshGarage();
  }));
  const act = $('bikeAction');
  act.disabled = false;
  if (selected) { act.textContent = 'SELECTED'; act.disabled = true; }
  else if (owned) act.textContent = 'SELECT';
  else { act.innerHTML = `BUY · ${fmt(b.price)} ENERGY`; act.disabled = Save.d.energy < b.price; }
}
$('bikeAction').addEventListener('click', () => {
  const b = BIKES[gIndex];
  if (Save.d.owned.includes(b.id)) { Save.d.bike = b.id; Save.write(); click(); }
  else if (Save.d.energy >= b.price) {
    Save.d.energy -= b.price; Save.d.owned.push(b.id); Save.d.bike = b.id; Save.write();
    Audio.buy(); toast(`${b.name} unlocked!`); Platform.happytime();
  } else { Audio.deny(); return; }
  refreshGarage();
});

// ------------------------------------------------------------------ shop
function refreshShop() {
  refreshTop();
  $('shopList').innerHTML = SHOP_ITEMS.map((it) => {
    const lv = Save.shopLevel(it.id);
    const lvBars = Array.from({ length: it.max }, (_, k) => `<i class="${k < lv ? 'on' : ''}"></i>`).join('');
    const maxed = lv >= it.max;
    const cost = maxed ? 0 : shopCost(it, lv);
    return `<div class="card"><h4>${it.name}</h4><p>${it.desc}</p><div class="lv">${lvBars}</div>
      <div class="row2"><span class="val">${it.fmt(lv)}${maxed ? '' : ' → ' + it.fmt(lv + 1)}</span>
      ${maxed ? '<button class="up-btn" disabled>MAX</button>' : `<button class="up-btn" data-shop="${it.id}" ${Save.d.energy < cost ? 'disabled' : ''}><i class="eicon"></i>${fmt(cost)}</button>`}</div></div>`;
  }).join('');
  $('shopList').querySelectorAll('[data-shop]').forEach((el) => el.addEventListener('click', () => {
    const it = SHOP_ITEMS.find((s) => s.id === el.dataset.shop);
    const lv = Save.shopLevel(it.id), cost = shopCost(it, lv);
    if (Save.d.energy < cost) { Audio.deny(); return; }
    Save.d.energy -= cost; Save.d.shop[it.id] = lv + 1; Save.write();
    Audio.buy(); refreshShop();
  }));
  updateAdButton();
}
function updateAdButton() {
  const btn = $('btnFreeEnergy');
  const left = Save.d.adClaimedAt + AD_COOLDOWN_MS - Date.now();
  if (left > 0) {
    const s = Math.ceil(left / 1000);
    btn.disabled = true;
    btn.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  } else { btn.disabled = false; btn.textContent = '▶ WATCH'; }
}
setInterval(() => { if (currentScreen === 'shop') updateAdButton(); }, 1000);

const adCallbacks = { onStart: () => Audio.setMuted(true), onEnd: () => Audio.setMuted(false) };
let adBusy = false;
async function rewarded() {
  if (adBusy) return false;
  adBusy = true;
  const ok = await Platform.showAd('rewarded', adCallbacks);
  adBusy = false;
  Audio.setMuted(false);
  if (!ok) toast('Video not available right now — try again later');
  return ok;
}
async function midgame() {
  if (adBusy) return;
  adBusy = true;
  await Platform.showAd('midgame', adCallbacks);
  adBusy = false;
  Audio.setMuted(false);
}

$('btnFreeEnergy').addEventListener('click', async () => {
  click();
  if (Save.d.adClaimedAt + AD_COOLDOWN_MS > Date.now()) return;
  if (await rewarded()) {
    Save.d.energy += AD_ENERGY; Save.d.adClaimedAt = Date.now(); Save.write();
    Audio.buy(); toast(`+${AD_ENERGY} energy!`); refreshShop();
  }
});

// ------------------------------------------------------------------ settings
const st = Save.d.settings;
function bindSettings() {
  const s = Save.d.settings;
  $('setMusic').value = s.music; $('setSfx').value = s.sfx; $('setMouse').checked = s.mouse; $('setQuality').value = s.quality;
  Audio.setMusic(s.music); Audio.setSfx(s.sfx); Input.mouseEnabled = s.mouse;
  $('setControls').value = s.controls;
  applyControls();
}
function applyControls() {
  const s = Save.d.settings;
  Input.touchMode = s.controls;
  document.body.classList.toggle('ctrl-swipe', isTouch && s.controls === 'swipe');
  if (isTouch) applyLayout(document.querySelector('#hud .touch'), { ...LAYOUT_DEFAULT, ...s.layout }, (k) => $(k));
}
window.addEventListener('resize', () => applyControls());
$('setControls').addEventListener('change', (e) => { Save.d.settings.controls = e.target.value; applyControls(); Save.write(); });
const layoutEditor = initLayoutEditor({
  root: $('ctrlLayout'),
  get: () => ({ ...LAYOUT_DEFAULT, ...Save.d.settings.layout }),
  save: (l) => { Save.d.settings.layout = l; Save.write(); applyControls(); },
  onDone: () => { document.body.classList.remove('editing-layout'); showScreen(layoutReturn); },
  swipeMode: () => Save.d.settings.controls === 'swipe',
});
let layoutReturn = 'settings';
function openLayoutEditor(from) {
  click();
  layoutReturn = from;
  document.body.classList.add('editing-layout'); // hide the live HUD buttons behind the editor
  showScreen('ctrlLayout');
  layoutEditor.open();
}
$('btnLayout').addEventListener('click', () => openLayoutEditor('settings'));
$('btnPauseLayout').addEventListener('click', () => openLayoutEditor('pause'));
$('setMusic').addEventListener('input', (e) => { Save.d.settings.music = +e.target.value; Audio.setMusic(+e.target.value); });
$('setSfx').addEventListener('input', (e) => { Save.d.settings.sfx = +e.target.value; Audio.setSfx(+e.target.value); });
$('setMouse').addEventListener('change', (e) => { Save.d.settings.mouse = e.target.checked; Input.mouseEnabled = e.target.checked; if (!e.target.checked) Input.pointerSteer = false; });
$('setQuality').addEventListener('change', (e) => { Save.d.settings.quality = e.target.value; applyQuality(); });
['setMusic', 'setSfx', 'setMouse', 'setQuality'].forEach((id) => $(id).addEventListener('change', () => Save.write()));
void st;

// ------------------------------------------------------------------ race flow
function startRace() {
  Audio.unlock();
  HUD.clearBig();
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  $('topbar').classList.add('hidden');
  currentScreen = 'race';
  mode = 'race';
  if (!Input.mouseEnabled) Input.pointerSteer = false;
  game.start(Save.d.bike);
}

function toLobby() {
  mode = 'menu';
  game.state = 'idle';
  Audio.engineStop();
  Audio.startMusic(0);
  HUD.hide();
  HUD.clearBig();
  showLobbyBike(bikeById(Save.d.bike));
  showScreen('lobby');
}

function setPause(p) {
  if (mode !== 'race' || !['race', 'countdown'].includes(game.state)) return;
  if (p === game.paused) return;
  game.setPaused(p);
  if (p) showScreen('pause'); else { document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active')); currentScreen = 'race'; }
}
Input.onPause = () => { if (currentScreen !== 'ctrlLayout') setPause(!game.paused); };
$('btnPause').addEventListener('click', () => { click(); setPause(true); });
$('btnResume').addEventListener('click', () => { click(); setPause(false); });
$('btnRestart').addEventListener('click', () => { click(); game.paused = false; Platform.gameplayStop(); startRace(); });
$('btnQuit').addEventListener('click', () => { click(); game.paused = false; Platform.gameplayStop(); toLobby(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) setPause(true); });

HUD.onGameOver = (reason, canRevive) => {
  HUD.clearBig();
  if (!canRevive) { finishRun(); return; }
  $('goTitle').textContent = reason === 'destroyed' ? 'DESTROYED' : 'TIME UP';
  $('goTitle').style.color = reason === 'destroyed' ? 'var(--red)' : 'var(--gold)';
  $('goSub').textContent = reason === 'destroyed' ? 'Your bike was wrecked.' : "You didn't reach the gate in time.";
  showScreen('gameover');
};
$('btnRevive').addEventListener('click', async () => {
  click();
  if (await rewarded()) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    currentScreen = 'race';
    HUD.clearBig();
    game.revive();
  }
});
$('btnSkip').addEventListener('click', () => { click(); finishRun(); });

let lastRun = null;
function finishRun() {
  const r = game.results();
  lastRun = r;
  game.state = 'over';
  HUD.hide();
  HUD.clearBig();
  Save.d.energy += r.energy;
  Save.d.xp += Math.floor(r.distance / 8) + r.gates * 60;
  const newBest = r.distance > Save.d.best;
  if (newBest) { Save.d.best = r.distance; Platform.happytime(); }
  Save.write();
  $('resPlayer').textContent = `LV ${Save.level} · ${user ? user.username : 'Guest'} · ${bikeById(Save.d.bike).name}`;
  $('resGates').textContent = r.gates;
  $('resTime').textContent = r.playtime + 's';
  $('resDist').textContent = fmt(r.distance) + 'm';
  $('resNm').textContent = r.nearMiss;
  $('resEnergy').textContent = fmt(r.energy);
  $('resBest').classList.toggle('hidden', !newBest);
  const dbl = $('btnDouble');
  dbl.disabled = r.energy <= 0; dbl.textContent = '▶ ENERGY DOUBLER';
  Audio.startMusic(0);
  showScreen('results');
}
$('btnDouble').addEventListener('click', async () => {
  click();
  if (!lastRun || lastRun.doubled) return;
  if (await rewarded()) {
    lastRun.doubled = true;
    Save.d.energy += lastRun.energy; Save.write();
    $('resEnergy').textContent = fmt(lastRun.energy * 2);
    const b = $('btnDouble'); b.disabled = true; b.textContent = 'DOUBLED ✓';
    Audio.buy();
  }
});
$('btnAgain').addEventListener('click', async () => { click(); await midgame(); startRace(); });
$('btnBack').addEventListener('click', async () => { click(); await midgame(); toLobby(); });
$('btnResShop').addEventListener('click', () => {
  click(); mode = 'menu'; game.state = 'idle'; showLobbyBike(bikeById(Save.d.bike)); backTarget = 'lobby'; showScreen('shop');
});

// touch buttons
Input.init(canvas);
Input.bindTouchButton($('tLeft'), 'left');
Input.bindTouchButton($('tRight'), 'right');
Input.bindTouchButton($('tNitro'), 'nitro');
Input.bindTouchButton($('tBrake'), 'brake');

// first gesture unlocks audio
['pointerdown', 'keydown', 'touchstart'].forEach((ev) => window.addEventListener(ev, () => { Audio.unlock(); }, { once: true }));

// ------------------------------------------------------------------ boot
(async function boot() {
  const fill = $('loadfill');
  fill.style.width = '20%';
  await Platform.init();
  Platform.loadingStart();
  fill.style.width = '45%';
  Save.load();
  if (!Save.d.owned.includes(Save.d.bike)) Save.d.bike = 'volt';
  bindSettings();
  applyQuality();
  await document.fonts.ready.catch(() => {});
  await loadBikeModel().catch((e) => console.warn('Bike GLB failed to load, using procedural bike', e));
  fill.style.width = '70%';
  showLobbyBike(bikeById(Save.d.bike));
  // warm up shaders for both scenes so the first race starts without hitches
  renderer.compile(lobby.scene, lobby.camera);
  game.start(Save.d.bike); game.state = 'idle'; Audio.engineStop(); HUD.hide();
  renderer.compile(game.scene, game.camera);
  await refreshUser();
  Platform.onAuthChange(async () => { Save.load(); bindSettings(); await refreshUser(); refreshLobby(); });
  fill.style.width = '100%';
  Platform.loadingStop();
  mode = 'menu';
  requestAnimationFrame(loop);
  setTimeout(() => { showScreen('lobby'); Audio.startMusic(0); }, 250);
})();
