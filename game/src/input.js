// Keyboard and pointer input for a tactics board: the pointer's tile under the mouse, clicks,
// and the one-shot keys (confirm, cancel, end turn, the ability hotkeys 1-3, the menu keys).
// Held keys and one-shot presses are kept apart: presses are queued as flags and taken once by
// the UI loop, so a press between two frames is never lost and never counted twice.
// It reads the canvas and the window only.

import { BOARD, TILE } from './config.js';

export const KEY = {
  CONFIRM: 1,
  CANCEL: 2,
  END_TURN: 4,
  MENU: 8,
  HELP: 16,
  RESTART: 32,
};
export const ABILITY_KEYS = 64; // + the ability index (1, 2, 3)

/**
 * Attach input to the canvas. `view` is the current scale and offset of the logical view in the
 * window ({ scale, x, y }, set by the renderer), so the pointer maps back to a tile.
 */
export function createInput(canvas, view) {
  let mx = -1;
  let my = -1;
  let inBoard = false;
  let keys = 0;
  let clicked = null;
  let hovered = null;

  function toBoard(event) {
    const rect = canvas.getBoundingClientRect();
    const lx = ((event.clientX - rect.left) * (canvas.width / rect.width) - view.x) / view.scale;
    const ly = ((event.clientY - rect.top) * (canvas.height / rect.height) - view.y) / view.scale;
    const x = Math.floor((lx - BOARD.x) / TILE);
    const y = Math.floor((ly - BOARD.y) / TILE);
    return { x, y, inBoard: x >= 0 && y >= 0 && x < BOARD.cols && y < BOARD.rows, lx, ly };
  }

  canvas.addEventListener('pointermove', (event) => {
    const spot = toBoard(event);
    inBoard = spot.inBoard;
    hovered = inBoard ? { x: spot.x, y: spot.y } : null;
    mx = spot.lx;
    my = spot.ly;
  });
  canvas.addEventListener('pointerleave', () => {
    inBoard = false;
    hovered = null;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const spot = toBoard(event);
    clicked = { x: spot.x, y: spot.y, inBoard: spot.inBoard, lx: spot.lx, ly: spot.ly };
  });
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (event.code === 'Enter' || event.code === 'Space') keys |= KEY.CONFIRM;
    else if (event.code === 'Escape' || event.code === 'Backspace') keys |= KEY.CANCEL;
    else if (event.code === 'KeyT') keys |= KEY.END_TURN;
    else if (event.code === 'KeyM') keys |= KEY.MENU;
    else if (event.code === 'KeyH') keys |= KEY.HELP;
    else if (event.code === 'KeyR') keys |= KEY.RESTART;
    else if (event.code === 'Digit1') keys |= ABILITY_KEYS + 1;
    else if (event.code === 'Digit2') keys |= ABILITY_KEYS + 2;
    else if (event.code === 'Digit3') keys |= ABILITY_KEYS + 3;
    else return;
    event.preventDefault();
  });

  return {
    /** The tile under the pointer, or null. */
    hovered() {
      return hovered;
    },
    /** Where the pointer is in logical view pixels (for panel buttons), -1 when off canvas. */
    pointer() {
      return { x: mx, y: my, inBoard };
    },
    /** The clicks since the last call, as { x, y, inBoard, lx, ly } or null. */
    takeClick() {
      const taken = clicked;
      clicked = null;
      return taken;
    },
    /** The one-shot keys since the last call, as KEY flags (plus ABILITY_KEYS+i for hotkeys). */
    takeKeys() {
      const taken = keys;
      keys = 0;
      return taken;
    },
  };
}
