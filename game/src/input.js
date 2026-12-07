// Keyboard and mouse, read as one input snapshot a frame. Movement comes from
// WASD or the arrow keys; Space passes, X shoots, Shift sprints, P pauses, R
// restarts, Enter/Space confirms. A mouse click on the pitch passes toward the
// clicked spot. Edge-triggered actions are consumed with takeActions() so one
// press is one pass, one shot, one whistle.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_PASS = 8;
export const ACTION_SHOOT = 16;

const KEY_ACTIONS = {
  Space: ACTION_PASS,
  Enter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  KeyR: ACTION_RESTART,
  KeyX: ACTION_SHOOT,
};

/** Build the input reader for `canvas` (mouse coordinates are scaled to the
 *  1280x720 logical pitch inside the canvas). */
export function createInput(canvas, onGesture) {
  const keys = new Set();
  let actions = 0;
  let mouse = { x: 640, y: 364 };
  let clickPoint = null;

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    if (KEY_ACTIONS[event.code] !== undefined) actions |= KEY_ACTIONS[event.code];
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
    onGesture();
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (event) => {
    mouse = toLogical(event);
  });
  canvas.addEventListener('pointerdown', (event) => {
    const point = toLogical(event);
    mouse = point;
    clickPoint = point;
    actions |= ACTION_CONFIRM;
    onGesture();
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  function held(...codes) {
    return codes.some((code) => keys.has(code));
  }

  return {
    /** The movement vector for this frame, normalised, from keys. */
    move() {
      const x = (held('KeyD', 'ArrowRight') ? 1 : 0) - (held('KeyA', 'ArrowLeft') ? 1 : 0);
      const y = (held('KeyS', 'ArrowDown') ? 1 : 0) - (held('KeyW', 'ArrowUp') ? 1 : 0);
      const length = Math.hypot(x, y);
      return length === 0 ? { x: 0, y: 0 } : { x: x / length, y: y / length };
    },
    /** True while the sprint key is held. */
    sprint() {
      return held('ShiftLeft', 'ShiftRight');
    },
    /** The mouse position in logical pitch coordinates. */
    aim() {
      return mouse;
    },
    /** The last clicked pitch point, once, or null. */
    takeClick() {
      const point = clickPoint;
      clickPoint = null;
      return point;
    },
    /** Edge-triggered actions since the last call, as a bitmask. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
