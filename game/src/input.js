// Pointer and keyboard input in logical view space: the canvas is scaled to the window, so the
// renderer tells this module its scale and offset, and every position is converted back into the
// fixed 1280x720 view the game lays out in. Clicks and key presses are queued and taken once, so
// an event between two frames is never lost and never counted twice.

/** The keys the game listens to, by their lower-case name. */
const KEY_NAMES = {
  Enter: 'enter',
  Space: 'enter',
  Escape: 'escape',
  Backspace: 'escape',
  KeyT: 't',
  KeyM: 'm',
  KeyH: 'h',
  KeyR: 'r',
  KeyC: 'c',
  Digit1: '1',
  Digit2: '2',
  Digit3: '3',
  Digit4: '4',
  Digit5: '5',
  ArrowUp: 'up',
  ArrowDown: 'down',
};

/** Attach input to the canvas and window. */
export function createInput(canvas) {
  const view = { scale: 1, x: 0, y: 0 };
  let pointer = { x: -1, y: -1, inside: false };
  const clicks = [];
  const keys = [];

  function toView(event) {
    const rect = canvas.getBoundingClientRect();
    const sx = canvas.width / rect.width;
    const sy = canvas.height / rect.height;
    const px = (event.clientX - rect.left) * sx;
    const py = (event.clientY - rect.top) * sy;
    return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
  }

  canvas.addEventListener('pointermove', (event) => {
    const p = toView(event);
    pointer = { ...p, inside: true };
  });
  canvas.addEventListener('pointerleave', () => {
    pointer = { ...pointer, inside: false };
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toView(event);
    pointer = { ...p, inside: true };
    clicks.push(p);
  });
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const name = KEY_NAMES[event.code];
    if (!name) return;
    keys.push(name);
    event.preventDefault();
  });

  return {
    /** The renderer's current scale and offset, needed to map the pointer back to the view. */
    setView(v) {
      view.scale = v.scale;
      view.x = v.x;
      view.y = v.y;
    },
    /** The pointer in view pixels (inside is false when it left the canvas). */
    pointer() {
      return pointer;
    },
    /** All clicks since the last call, as { x, y } in view pixels. */
    takeClicks() {
      const taken = clicks.slice();
      clicks.length = 0;
      return taken;
    },
    /** All key names since the last call. */
    takeKeys() {
      const taken = keys.slice();
      keys.length = 0;
      return taken;
    },
  };
}
