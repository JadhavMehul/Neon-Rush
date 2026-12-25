// Keyboard + mouse + touch input, combined into one state object.
export const Input = {
  keys: {},
  mouseX: 0,          // -1..1 across the screen
  pointerSteer: false, // true while the mouse/touch is the active steering source
  mouseDown: false,
  touch: { left: false, right: false, nitro: false, brake: false },
  laneQueue: 0,       // discrete lane changes requested by taps / key presses
  mouseEnabled: true,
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

    // touch-drag on the canvas steers (always on for touch screens)
    const onTouch = (e) => {
      const t = e.touches[0];
      if (!t) return;
      this.mouseX = this.mapX(t.clientX);
      this.pointerSteer = true;
      e.preventDefault();
    };
    canvas.addEventListener('touchstart', onTouch, { passive: false });
    canvas.addEventListener('touchmove', onTouch, { passive: false });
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
