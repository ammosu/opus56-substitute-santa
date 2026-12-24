// Keyboard, mouse, touch and gamepad folded into one steering state. The mouse steers by position, so pointer lock is never needed.
import { clamp, damp } from './util/math.js';

const curve = (v, dead = 0.07) => {
  const a = Math.abs(v);
  return a < dead ? 0 : Math.sign(v) * Math.pow((a - dead) / (1 - dead), 1.35);
};
export class Input {
  constructor(el, settings) {
    this.el = el;
    this.settings = settings;
    this.x = 0;
    this.y = 0;
    this.boost = false;
    this.slow = false;
    this.keys = new Set();
    this.mode = 'mouse';
    this.mx = 0;
    this.my = 0;
    this.drops = 0;
    this.on = {};
    this.enabled = false;
    this.stick = null;
    this.touchBoost = this.touchSlow = false;
    this.mouseBoost = false;
    this.padPrev = [];
    this.moved = 0;
    this.away = null; // seconds since the pointer left the frame
    this.touched = false;
    this.kx = this.ky = 0;
    const act = (n, e) => {
      this.on[n]?.(e);
    };
    addEventListener('keydown', (e) => {
      const k = e.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k) && this.enabled) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(k);
      if (!this.enabled) {
        if (k === 'Escape' || k === 'KeyP') act('pause');
        if (k === 'KeyM') act('mute');
        if (/^(Arrow|Tab|Enter|Space|Key[WASD]$)/.test(k)) this.mode = 'keys';
        if (
          (k === 'Enter' || k === 'Space') &&
          document.activeElement?.tagName !== 'BUTTON' &&
          document.activeElement?.tagName !== 'INPUT'
        )
          act('confirm');
        return;
      }
      if (/^(Arrow|Key[WASD]$)/.test(k)) this.mode = 'keys';
      if (k === 'Space') this.drops++;
      if (k === 'Escape' || k === 'KeyP') act('pause');
      if (k === 'KeyM') act('mute');
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => {
      this.keys.clear();
      this.mouseBoost = false;
      act('blur');
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return this.touchMove(e);
      const nx = this.scale(e.clientX, innerWidth),
        ny = this.scale(e.clientY, innerHeight, 0.46);
      this.moved += Math.abs(nx - this.mx) + Math.abs(ny - this.my);
      this.mx = nx;
      this.my = ny;
      this.away = null;
      if (this.moved > 0.12) this.mode = 'mouse';
    });
    el.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      if (e.pointerType === 'touch') return this.touchStart(e);
      if (e.button === 0) this.drops++;
      if (e.button === 2) this.mouseBoost = true;
    });
    addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch') this.touchEnd(e);
      else if (e.button === 2) this.mouseBoost = false;
    });
    addEventListener('pointercancel', (e) => {
      this.touchEnd(e);
      this.mouseBoost = false;
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    // Overshooting the edge of the frame keeps the turn for a moment; staying outside lets the sleigh straighten out.
    document.documentElement.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'touch') this.away = 0;
    });
    el.addEventListener(
      'touchstart',
      (e) => {
        if (this.enabled) e.preventDefault();
      },
      { passive: false },
    );
  }
  scale(v, size, at = 0.5) {
    return clamp((v - size * at) / Math.min(size * 0.42, 420), -1, 1);
  }
  /** Buttons drawn by the interface call these. */
  bindButton(node, down, up) {
    node.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        node.setPointerCapture(e.pointerId);
      } catch {
        /* capture is optional */
      }
      node.classList.add('held');
      down();
    });
    const end = (e) => {
      e.stopPropagation();
      node.classList.remove('held');
      up?.();
    };
    node.addEventListener('pointerup', end);
    node.addEventListener('pointercancel', end);
  }
  touchStart(e) {
    this.mode = 'touch';
    if (this.stick) {
      this.drops++;
      return;
    }
    this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    this.on.stick?.(this.stick);
  }
  touchMove(e) {
    const s = this.stick;
    if (!s || s.id !== e.pointerId) return;
    const R = 62;
    s.dx = (e.clientX - s.x) / R;
    s.dy = (e.clientY - s.y) / R;
    const l = Math.hypot(s.dx, s.dy);
    if (l > 1) {
      const over = (l - 1) * R;
      s.x += (s.dx / l) * over;
      s.y += (s.dy / l) * over;
      s.dx /= l;
      s.dy /= l;
    }
    this.on.stick?.(s);
  }
  touchEnd(e) {
    if (this.stick?.id === e.pointerId) {
      this.stick = null;
      this.on.stick?.(null);
    }
  }
  update(dt) {
    this.moved = Math.max(0, this.moved - dt * 0.25);
    if (this.away !== null && (this.away += dt) > 0.8) {
      this.mx = damp(this.mx, 0, 0.4, dt);
      this.my = damp(this.my, 0, 0.4, dt);
    }
    let x = 0,
      y = 0;
    const k = this.keys,
      has = (...c) => c.some((v) => k.has(v));
    const kx = (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0),
      ky = (has('KeyW', 'ArrowUp') ? 1 : 0) - (has('KeyS', 'ArrowDown') ? 1 : 0);
    this.kx = damp(this.kx, kx, kx ? 0.09 : 0.05, dt);
    this.ky = damp(this.ky, ky, ky ? 0.09 : 0.05, dt);
    this.boost = has('ShiftLeft', 'ShiftRight', 'KeyE') || this.touchBoost || this.mouseBoost;
    this.slow = has('KeyC', 'KeyX') || this.touchSlow;
    if (this.mode === 'keys') {
      x = this.kx;
      y = this.ky;
    } else if (this.mode === 'mouse') {
      x = curve(this.mx);
      y = curve(-this.my);
    } else if (this.stick) {
      x = curve(this.stick.dx, 0.1);
      y = curve(-this.stick.dy, 0.1);
    }
    let pad = null;
    try {
      pad = [...(navigator.getGamepads?.() || [])].find((p) => p?.connected);
    } catch {
      /* gamepads may be blocked in the frame */
    }
    if (pad) {
      const ax = curve(pad.axes[0] || 0, 0.14),
        ay = curve(-(pad.axes[1] || 0), 0.14),
        b = (i) => !!pad.buttons[i]?.pressed,
        edge = (i) => b(i) && !this.padPrev[i];
      if (ax || ay || pad.buttons.some((q) => q.pressed)) this.mode = 'pad';
      if (this.mode === 'pad') {
        x = ax;
        y = ay;
      }
      if (this.enabled && (edge(0) || edge(7))) this.drops++;
      if (b(5) || b(1)) this.boost = true;
      if (b(6) || b(4)) this.slow = true;
      if (edge(9)) this.on.pause?.();
      if (!this.enabled && edge(0)) this.on.confirm?.();
      this.padPrev = pad.buttons.map((q) => q.pressed);
      this.pad = pad;
    } else this.pad = null;
    if (this.settings.invert) y = -y;
    this.x = clamp(x, -1, 1);
    this.y = clamp(y, -1, 1);
  }
  takeDrops() {
    const n = this.drops;
    this.drops = 0;
    return n;
  }
  rumble(strong, ms) {
    try {
      this.pad?.vibrationActuator?.playEffect('dual-rumble', {
        duration: ms,
        strongMagnitude: strong,
        weakMagnitude: strong * 0.6,
      });
      if (this.mode === 'touch') navigator.vibrate?.(Math.min(40, ms));
    } catch {
      /* haptics are a bonus */
    }
  }
}
