// In-race HUD. Only touches the DOM when a value actually changes.
import { POWERUPS } from './data.js';

const $ = (id) => document.getElementById(id);
const hex = (n) => '#' + n.toString(16).padStart(6, '0');

export const HUD = {
  onGameOver: null,
  last: {},
  popCount: 0,

  init() {
    this.el = {
      hud: $('hud'), timer: $('timer'), warn: $('warn'), dist: $('dist'), zoneFill: $('zoneFill'), zoneNum: $('zoneNum'),
      energy: $('hudEnergy'), mph: $('mph'), nm: $('nmCount'), nitroFill: $('nitroFill'), hpFill: $('hpFill'), hpPct: $('hpPct'),
      effects: $('effects'), popups: $('popups'), big: $('bigtext'), zoneMsg: $('zoneMsg'), flash: $('flash'), vignette: $('vignette'),
      tLeft: $('tLeft'), tRight: $('tRight'), tBrake: $('tBrake'), tNitro: $('tNitro'),
      nitroBar: document.querySelector('.bar.nitro'), nitroState: $('nitroState'), hpBar: document.querySelector('.bar.hp'),
    };
  },
  show() { this.el.hud.classList.remove('hidden'); this.last = {}; },
  hide() { this.el.hud.classList.add('hidden'); this.el.vignette.classList.remove('danger'); },

  set(key, val, fn) {
    if (this.last[key] === val) return;
    this.last[key] = val;
    fn(val);
  },

  frame(d) {
    const e = this.el;
    this.set('time', d.time.toFixed(2), (v) => (e.timer.textContent = v));
    this.set('low', d.time < 7, (v) => { e.timer.classList.toggle('low', v); e.warn.classList.toggle('hidden', !v); });
    this.set('dist', d.dist, (v) => (e.dist.textContent = v + 'm'));
    this.set('zp', Math.round(d.zoneProgress * 200), (v) => (e.zoneFill.style.width = v / 2 + '%'));
    this.set('zone', d.zone, (v) => (e.zoneNum.textContent = v));
    this.set('en', d.energy, (v) => (e.energy.textContent = v));
    this.set('mph', d.mph, (v) => (e.mph.textContent = v));
    this.set('nm', d.nearMiss, (v) => (e.nm.textContent = v));
    this.set('nitro', Math.round(d.nitro * 100), (v) => (e.nitroFill.style.width = v + '%'));
    this.set('nOn', d.nitroOn, (v) => { e.nitroBar.classList.toggle('on', v); e.tNitro.classList.toggle('active', v); });
    this.set('nReady', d.nitroReady, (v) => { e.tNitro.classList.toggle('ready', v); e.nitroBar.classList.toggle('ready', v); });
    this.set('nState', d.nitroOn ? 'BOOST' : d.nitroReady ? 'READY' : 'CHARGING', (v) => { e.nitroState.textContent = v; e.nitroState.dataset.s = v; });
    const hp = Math.max(0, Math.round(d.hp * 100));
    this.set('hp', hp, (v) => {
      e.hpFill.style.width = v + '%'; e.hpPct.textContent = v + '%';
      e.hpBar.classList.toggle('mid', v <= 60 && v > 30); e.hpBar.classList.toggle('low', v <= 30);
    });
    this.set('danger', d.time < 7 || d.hp < 0.3, (v) => e.vignette.classList.toggle('danger', v));
    this.set('tl', d.left, (v) => e.tLeft.classList.toggle('active', v));
    this.set('tr', d.right, (v) => e.tRight.classList.toggle('active', v));
    this.set('tb', d.brake, (v) => e.tBrake.classList.toggle('active', v));
    const fx = [];
    if (d.shield) fx.push(['SHIELD', POWERUPS.shield.color]);
    if (d.grip > 0) fx.push([`GRIP ${Math.ceil(d.grip)}s`, POWERUPS.grip.color]);
    if (d.overdrive > 0) fx.push([`OVERDRIVE ${Math.ceil(d.overdrive)}s`, POWERUPS.overdrive.color]);
    if (d.magnet > 0) fx.push([`MAGNET ${Math.ceil(d.magnet)}s`, POWERUPS.magnet.color]);
    this.set('fx', fx.map((f) => f[0]).join('|'), () => {
      e.effects.innerHTML = fx.map(([t, c]) => `<span style="color:${hex(c)}">${t}</span>`).join('');
    });
  },

  popup(text, color = '#fff') {
    const p = document.createElement('div');
    p.className = 'popup';
    p.textContent = text;
    p.style.color = color;
    p.style.top = (this.popCount % 3) * 38 + 'px';
    this.popCount++;
    this.el.popups.appendChild(p);
    setTimeout(() => { p.remove(); this.popCount = Math.max(0, this.popCount - 1); }, 1100);
  },

  flash(color) {
    const f = this.el.flash;
    f.style.transition = 'none'; f.style.background = color; f.style.opacity = 1;
    requestAnimationFrame(() => { f.style.transition = 'opacity .5s'; f.style.opacity = 0; });
  },

  bigText(text, color, _dur, hold = false) {
    const b = this.el.big;
    b.textContent = text; b.style.color = color; b.style.textShadow = `0 0 20px ${color}, 0 0 60px ${color}`;
    b.classList.remove('show', 'hold'); void b.offsetWidth;
    b.classList.add(hold || text === 'DESTROYED' || text === 'TIME UP' ? 'hold' : 'show');
  },
  clearBig() { this.el.big.classList.remove('show', 'hold'); },

  zonePassed(zone, secs) {
    const z = this.el.zoneMsg;
    z.innerHTML = `<b>ZONE ${String(zone).padStart(2, '0')}</b><small>CHECKPOINT · TIMER ${secs.toFixed(1)}s</small>`;
    z.classList.remove('show'); void z.offsetWidth; z.classList.add('show');
    this.el.timer.classList.remove('bump'); void this.el.timer.offsetWidth; this.el.timer.classList.add('bump');
    this.flash('rgba(25,230,255,0.35)');
  },

  gameOver(reason, canRevive) { this.onGameOver && this.onGameOver(reason, canRevive); },
};
