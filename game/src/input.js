// Keyboard and mouse, read as a twin-stick control: WASD / arrows to move, the mouse to aim,
// hold the left button (or Space) to fire, Shift / right button to dash. One-shot actions
// (confirm, pause, mute) are latched as bits and drained by the caller once per frame.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const MOVE_KEYS = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
};

/**
 * Create the input reader bound to a canvas. `setView(scale, offsetX, offsetY)` tells it how
 * the renderer maps field coordinates to CSS pixels, so the mouse aim lands in field space.
 */
export function createInput(canvas) {
  const held = { up: false, down: false, left: false, right: false };
  const mouse = { x: 0, y: 0, down: false, rightDown: false };
  let view = { scale: 1, ox: 0, oy: 0 };
  let actions = 0;
  let spaceHeld = false;
  let dashQueued = false;

  window.addEventListener('keydown', (event) => {
    const move = MOVE_KEYS[event.code];
    if (move) {
      held[move] = true;
      event.preventDefault();
      return;
    }
    if (event.code === 'Space') {
      if (!event.repeat) actions |= ACTION_CONFIRM;
      spaceHeld = true;
      event.preventDefault();
    } else if (event.code === 'Enter') {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyM') {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      if (!event.repeat) dashQueued = true;
    }
  });
  window.addEventListener('keyup', (event) => {
    const move = MOVE_KEYS[event.code];
    if (move) held[move] = false;
    if (event.code === 'Space') spaceHeld = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    mouse.x = event.clientX;
    mouse.y = event.clientY;
  });
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button === 0) {
      mouse.down = true;
      actions |= ACTION_CONFIRM;
    } else if (event.button === 2) {
      mouse.rightDown = true;
      dashQueued = true;
    }
  });
  window.addEventListener('pointerup', (event) => {
    if (event.button === 0) mouse.down = false;
    if (event.button === 2) mouse.rightDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = false;
    mouse.down = false;
    mouse.rightDown = false;
    spaceHeld = false;
    dashQueued = false;
  });

  return {
    setView(scale, ox, oy) {
      view = { scale, ox, oy };
    },
    /** The held movement keys as a normalised vector (zero when nothing is held). */
    moveVector() {
      const x = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      const y = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length };
    },
    /** The mouse position in field coordinates. */
    aim() {
      return { x: (mouse.x - view.ox) / view.scale, y: (mouse.y - view.oy) / view.scale };
    },
    firing() {
      return mouse.down || spaceHeld;
    },
    /** True once per dash press; the press is consumed by reading it. */
    takeDash() {
      const queued = dashQueued;
      dashQueued = false;
      return queued;
    },
    /** The latched one-shot actions; reading them clears the latch. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
