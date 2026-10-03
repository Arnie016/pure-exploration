// Keyboard + touch/mouse swipe input, normalised into a queue of actions:
// 'left' | 'right' | 'up' | 'down' | 'ability' | 'pause' | 'confirm'.
export class Input {
  constructor(target) {
    this.queue = [];
    this.enabled = true;
    const keyMap = {
      ArrowLeft: 'left', KeyA: 'left',
      ArrowRight: 'right', KeyD: 'right',
      ArrowUp: 'up', KeyW: 'up', Space: 'up',
      ArrowDown: 'down', KeyS: 'down',
      KeyE: 'ability',
      KeyF: 'web', KeyQ: 'web', KeyR: 'net', KeyG: 'smoke', KeyV: 'burst',
      Escape: 'pause', KeyP: 'pause',
      Enter: 'confirm',
    };
    // Aim: where the pointer is decides the swing side and height.
    this.aim = { x: 0, y: 0.4, active: false };
    this.holding = false;
    window.addEventListener('pointermove', (e) => e.pointerType === 'mouse' && this.setAim(e.clientX, e.clientY));
    const editing = (e) => e.target?.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target?.tagName) || e.target?.closest?.('[role="dialog"]');
    window.addEventListener('keydown', (e) => {
      if (editing(e)) return;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        if (!e.repeat) this.hold(true);
        return;
      }
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.hold(false);
    });
    window.addEventListener('keydown', (e) => {
      if (editing(e)) return;
      if (['Space', 'Enter'].includes(e.code) && ['BUTTON', 'A'].includes(e.target?.tagName)) return;
      const a = keyMap[e.code];
      if (!a) return;
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.repeat) return;
      this.push(a);
    });

    // Pointer scheme
    //   mouse:  move = aim · click = web shot · hold = grapple the aimed spot · release = fling
    //   touch:  left 40% = swipe lanes / tap hop / swipe down dive
    //           right 60% = tap web shot · hold = grapple (drag to re-aim) · lift = fling
    // One lane finger and one web finger may act independently. A second
    // finger on the same side cannot steal a hold or release its owner.
    const gestures = new Map();
    let holdOwner = null;
    const HOLD_MS = 150;
    target.addEventListener('contextmenu', e => e.preventDefault());
    target.addEventListener('pointerdown', e => {
      if (!this.enabled || gestures.has(e.pointerId)) return;
      const touch = e.pointerType !== 'mouse';
      const webSide = !touch || e.clientX > window.innerWidth * 0.4;
      if ([...gestures.values()].some(g => !touch || !g.touch || g.webSide === webSide)) return;
      const g = { sx:e.clientX, sy:e.clientY, st:performance.now(), fired:false, timer:0, webSide, touch };
      gestures.set(e.pointerId, g);
      try { target.setPointerCapture?.(e.pointerId); } catch { /* interrupted pointer */ }
      if (e.button === 2) { g.fired = true; this.push('up'); return; }
      if (webSide) {
        this.setAim(e.clientX, e.clientY);
        g.timer = setTimeout(() => {
          if (gestures.get(e.pointerId) === g && !g.fired) {
            g.fired = true;
            holdOwner = e.pointerId;
            this.hold(true);
          }
        }, HOLD_MS);
      }
    });
    target.addEventListener('pointermove', e => {
      const g = gestures.get(e.pointerId);
      if (!g) return;
      if (g.webSide) this.setAim(e.clientX, e.clientY);
      if (g.fired || (g.webSide && !g.touch)) return;
      const dx = e.clientX - g.sx, dy = e.clientY - g.sy;
      const threshold = Math.max(28, Math.min(window.innerWidth, window.innerHeight) * 0.05);
      if (Math.hypot(dx, dy) > threshold && performance.now() - g.st < HOLD_MS + 60) {
        g.fired = true; clearTimeout(g.timer);
        this.push(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
      }
    });
    const releaseHold = () => {
      holdOwner = null;
      const wasHolding = this.holding;
      this.holding = false;
      if (wasHolding) this.push('holdEnd');
    };
    const end = (e, cancel) => {
      const g = gestures.get(e.pointerId);
      if (!g) return;
      gestures.delete(e.pointerId); clearTimeout(g.timer);
      const tap = !cancel && !g.fired && performance.now() - g.st < 350;
      if (holdOwner === e.pointerId) releaseHold();
      if (cancel && g.webSide) this.aim.active = false;
      if (tap) this.push(g.webSide ? 'web' : 'up');
    };
    target.addEventListener('pointerup', e => end(e, false));
    target.addEventListener('pointercancel', e => end(e, true));
    target.addEventListener('lostpointercapture', e => end(e, true));
    window.addEventListener('pointerup', e => end(e, false));
    window.addEventListener('pointercancel', e => end(e, true));
    const resetGestures = () => {
      for (const g of gestures.values()) clearTimeout(g.timer);
      gestures.clear(); releaseHold(); this.aim.active = false;
    };
    window.addEventListener('blur', resetGestures);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) resetGestures();
    });
  }

  setAim(cx, cy) {
    this.aim.x = (cx / window.innerWidth) * 2 - 1;
    this.aim.y = cy / window.innerHeight;
    this.aim.active = true;
  }

  hold(on) {
    if (!this.enabled || this.holding === on) return;
    this.holding = on;
    this.push(on ? 'holdStart' : 'holdEnd');
  }

  push(a) {
    if (!this.enabled) return;
    this.queue.push(a);
    if (this.queue.length > 4) this.queue.shift();
    this.onAction?.(a);
  }

  drain() {
    const q = this.queue;
    this.queue = [];
    return q;
  }
}
