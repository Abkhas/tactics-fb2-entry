// The isometric view: a diamond grid seen from the south-east. A tile (x, y) sits at screen
// position (x - y, x + y) scaled by half a tile, so the board is a rhombus of diamonds. Terrain is
// drawn as a raised prism (a terraced top plus two side faces), sorted back to front by x + y.
// This is the board's geometry only: drawing of units and HUD lives in render.js.

import { ISO } from './config.js';

/** The top-face center of tile (x, y), before the board's origin offset. */
export function isoCenter(x, y) {
  return { x: (x - y) * ISO.halfW, y: (x + y) * ISO.halfH };
}

/** The four corners of a tile's top diamond, clockwise from the north corner. */
export function isoDiamond(cx, cy) {
  return [
    { x: cx, y: cy - ISO.halfH },
    { x: cx + ISO.halfW, y: cy },
    { x: cx, y: cy + ISO.halfH },
    { x: cx - ISO.halfW, y: cy },
  ];
}

/** Height in pixels of a terrain code's top face above the floor. */
export function terrainHeight(code) {
  if (code === 'h') return 14;
  if (code === 'f') return 6;
  if (code === 'r') return 10;
  if (code === '#') return 34;
  return 0;
}

/** The full extent of a cols x rows board in view pixels ({ width, height, top, bottom }). */
export function boardExtent(cols, rows) {
  return {
    width: (cols + rows) * ISO.halfW,
    height: (cols + rows) * ISO.halfH,
  };
}

/**
 * Tile under a point given in board-local pixels (the board's origin already subtracted).
 * Inverts the diamond projection: u = x / halfW, v = y / halfH, then x = (u + v) / 2.
 */
export function tileAt(px, py) {
  const u = px / ISO.halfW;
  const v = py / ISO.halfH;
  return { x: Math.floor((u + v) / 2), y: Math.floor((v - u) / 2) };
}

/** Draw order: painters' algorithm, far tiles first. */
export function depthKey(x, y) {
  return x + y;
}
