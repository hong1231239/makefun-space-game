// Keyboard and pointer input. Held keys give a thrust vector; one-shot presses
// (start or restart, pause, mute) are queued as bit flags and taken once by the loop,
// so a press between two frames is never lost and never counted twice. A pointer
// click sets an autopilot destination in world coordinates; any thrust key cancels it.

import { VIEW } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const KEYS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas, toWorld) {
  const held = { up: false, down: false, left: false, right: false };
  let actions = 0;
  let clickTarget = null;

  window.addEventListener('keydown', (event) => {
    if (event.code in KEYS) {
      held[KEYS[event.code]] = true;
      clickTarget = null;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else {
      return;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (event.code in KEYS) held[KEYS[event.code]] = false;
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    held.up = false;
    held.down = false;
    held.left = false;
    held.right = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = VIEW.width / rect.width;
    const scaleY = VIEW.height / rect.height;
    const vx = (event.clientX - rect.left) * scaleX;
    const vy = (event.clientY - rect.top) * scaleY;
    clickTarget = toWorld(vx, vy);
    actions |= ACTION_CONFIRM;
  });

  function thrust() {
    const tx = (held.right ? 1 : 0) - (held.left ? 1 : 0);
    const ty = (held.down ? 1 : 0) - (held.up ? 1 : 0);
    if (tx === 0 && ty === 0) return { tx: 0, ty: 0 };
    const len = Math.sqrt(tx * tx + ty * ty);
    return { tx: tx / len, ty: ty / len };
  }

  return {
    /** Thrust vector from the held keys, normalised, or {0, 0}. */
    thrust,
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The latest click destination in world coordinates, or null. */
    takeClick() {
      const target = clickTarget;
      clickTarget = null;
      return target;
    },
    /** Whether any thrust key is held right now. */
    get steering() {
      return held.up || held.down || held.left || held.right;
    },
  };
}
