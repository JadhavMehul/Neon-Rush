// Mobile touch-button layout: positions/size/opacity of the on-screen buttons, plus the drag-to-arrange editor.
const KEYS = ['tLeft', 'tRight', 'tBrake', 'tNitro'];
const BASE = 76; // px, default button diameter
export const LAYOUT_DEFAULT = { size: 1, opacity: 1, pos: null }; // pos: { key: { x, y } } as 0..1 viewport fractions (button centre)

function defaultPos(key, W, H, d) {
  const gap = 12, edge = 16, y = H - 110 - d / 2;
  const near = edge + d / 2, far = edge + d * 1.5 + gap;
  return {
    tLeft: { x: near, y }, tRight: { x: far, y },
    tBrake: { x: W - far, y }, tNitro: { x: W - near, y },
  }[key];
}

// Pixel centre of a button for the current viewport.
function centre(layout, key, W, H, d) {
  const p = layout.pos && layout.pos[key];
  const c = p ? { x: p.x * W, y: p.y * H } : defaultPos(key, W, H, d);
  return { x: Math.min(W - d / 2, Math.max(d / 2, c.x)), y: Math.min(H - d / 2, Math.max(d / 2, c.y)) };
}

// Place the buttons inside `root` (elements found by id or data-k) according to `layout`.
export function applyLayout(root, layout, find) {
  const W = window.innerWidth, H = window.innerHeight, d = Math.round(BASE * layout.size);
  root.style.setProperty('--tsize', d + 'px');
  root.style.opacity = layout.opacity;
  for (const k of KEYS) {
    const el = find(k);
    if (!el) continue;
    const c = centre(layout, k, W, H, d);
    el.style.left = (c.x - d / 2) + 'px';
    el.style.top = (c.y - d / 2) + 'px';
  }
}

// Drag-to-arrange editor. `get()` returns the saved layout, `save(layout)` stores it, `onDone()` closes the editor.
export function initLayoutEditor({ root, get, save, onDone, swipeMode }) {
  let layout = null;
  const area = root.querySelector('.le-area');
  const find = (k) => area.querySelector(`[data-k="${k}"]`);
  const size = root.querySelector('#leSize'), opacity = root.querySelector('#leOpacity');
  const render = () => applyLayout(area, layout, find);

  for (const k of KEYS) {
    const el = find(k);
    let off = null;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      const r = el.getBoundingClientRect();
      off = { x: e.clientX - (r.left + r.width / 2), y: e.clientY - (r.top + r.height / 2) };
      el.classList.add('active');
    });
    el.addEventListener('pointermove', (e) => {
      if (!off) return;
      const W = window.innerWidth, H = window.innerHeight;
      if (!layout.pos) layout.pos = Object.fromEntries(KEYS.map((key) => {
        const c = centre(layout, key, W, H, BASE * layout.size);
        return [key, { x: c.x / W, y: c.y / H }];
      }));
      layout.pos[k] = { x: (e.clientX - off.x) / W, y: (e.clientY - off.y) / H };
      render();
    });
    const up = () => { off = null; el.classList.remove('active'); };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }
  size.addEventListener('input', () => { layout.size = +size.value; render(); });
  opacity.addEventListener('input', () => { layout.opacity = +opacity.value; render(); });
  root.querySelector('#leReset').addEventListener('click', () => {
    layout = { ...LAYOUT_DEFAULT };
    size.value = layout.size; opacity.value = layout.opacity;
    render();
  });
  root.querySelector('#leDone').addEventListener('click', () => { save(layout); onDone(); });
  window.addEventListener('resize', () => { if (layout && root.classList.contains('active')) render(); });

  return {
    open() {
      const l = get();
      layout = { ...LAYOUT_DEFAULT, ...l, pos: l.pos ? JSON.parse(JSON.stringify(l.pos)) : null };
      size.value = layout.size; opacity.value = layout.opacity;
      root.classList.toggle('swipe-mode', swipeMode());
      render();
    },
  };
}
