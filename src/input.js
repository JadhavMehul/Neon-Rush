// Keyboard + mouse + touch input, combined into one state object.
export const Input = {
  keys: {},
  mouseX: 0,          // -1..1 across the screen
  pointerSteer: false, // true while the mouse/touch is the active steering source
  mouseDown: false,
  touch: { left: false, right: false, nitro: false, brake: false },
  laneQueue: 0,       // discrete lane changes requested by taps / key presses
  mouseEnabled: true,
  touchMode: 'swipe', // 'swipe' (one swipe = one lane) or 'buttons' (on-screen buttons only)
  _swipe: null,
  onPause: null,
  _lastMouse: { x: 0, y: 0 },

  init(canvas) {
    const block = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
    window.addEventListener('keydown', (e) => {
      if (block.includes(e.code)) e.preventDefault();
      if (!this.keys[e.code] && (e.code === 'Escape' || e.code === 'KeyP') && this.onPause) this.onPause();
      this.keys[e.code] = true;
      if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        this.pointerSteer = false;
        if (!e.repeat) this.laneQueue += (e.code === 'KeyA' || e.code === 'ArrowLeft') ? -1 : 1;
      }
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => { this.keys = {}; this.mouseDown = false; });

    window.addEventListener('mousemove', (e) => {
      const dx = e.clientX - this._lastMouse.x;
      this._lastMouse.x = e.clientX;
      this.mouseX = this.mapX(e.clientX);
      if (this.mouseEnabled && Math.abs(dx) > 2) this.pointerSteer = true;
    });
    canvas.addEventListener('mousedown', (e) => { if (e.button === 0) this.mouseDown = true; });
    window.addEventListener('mouseup', () => { this.mouseDown = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // swipe mode: each horizontal swipe on the canvas moves exactly one lane.
    // Tracks a single finger by id so a thumb held on NITRO/BRAKE doesn't interfere.
    const find = (list, id) => { for (const t of list) if (t.identifier === id) return t; return null; };
    canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (this.touchMode !== 'swipe' || this._swipe) return;
      const t = e.changedTouches[0];
      this._swipe = { id: t.identifier, x: t.clientX, y: t.clientY, fired: false };
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      const s = this._swipe;
      if (!s || s.fired) return;
      const t = find(e.changedTouches, s.id);
      if (!t) return;
      const dx = t.clientX - s.x, dy = t.clientY - s.y;
      const min = Math.max(24, Math.min(window.innerWidth, window.innerHeight) * 0.05);
      if (Math.abs(dx) >= min && Math.abs(dx) > Math.abs(dy) * 1.2) {
        s.fired = true; // one lane per swipe; lift the finger to swipe again
        this.pointerSteer = false;
        this.laneQueue = Math.sign(dx);
      }
    }, { passive: false });
    const end = (e) => { if (this._swipe && find(e.changedTouches, this._swipe.id)) this._swipe = null; };
    canvas.addEventListener('touchend', end);
    canvas.addEventListener('touchcancel', end);
  },

  mapX(clientX) {
    const n = (clientX / window.innerWidth) * 2 - 1;
    return Math.max(-1, Math.min(1, n * 1.3));
  },

  bindTouchButton(el, key) {
    const on = (e) => {
      e.preventDefault();
      if (!this.touch[key] && (key === 'left' || key === 'right')) { this.pointerSteer = false; this.laneQueue += key === 'left' ? -1 : 1; }
      this.touch[key] = true;
    };
    const off = (e) => { e.preventDefault(); this.touch[key] = false; };
    el.addEventListener('touchstart', on, { passive: false });
    el.addEventListener('touchend', off, { passive: false });
    el.addEventListener('touchcancel', off, { passive: false });
    el.addEventListener('mousedown', on);
    el.addEventListener('mouseup', off);
    el.addEventListener('mouseleave', off);
  },

  get left() { return !!(this.keys.KeyA || this.keys.ArrowLeft || this.touch.left); },
  get right() { return !!(this.keys.KeyD || this.keys.ArrowRight || this.touch.right); },
  get nitro() { return !!(this.keys.KeyW || this.keys.ArrowUp || this.keys.Space || this.touch.nitro || (this.mouseEnabled && this.mouseDown)); },
  get brake() { return !!(this.keys.KeyS || this.keys.ArrowDown || this.touch.brake); },
};
