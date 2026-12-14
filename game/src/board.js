// The board: a grid of tiles, each with its terrain, and the pure queries the battle needs over
// it: whether a tile can be stood on or seen over, how many turns a step costs, a shortest path
// that respects a unit's remaining movement, and the line a missile travels. No drawing, no DOM.

/** Terrain kinds. `cost` is a step's turn cost (Infinity: never entered); `cover` lowers the
 *  hit chance of a shot into the tile; `height` is one hill's advantage over flat ground. */
export const TERRAIN = {
  plain: { name: 'Plain', cost: 1, cover: 0, height: 0, blocksSight: false },
  forest: { name: 'Forest', cost: 2, cover: 15, height: 0, blocksSight: false },
  hill: { name: 'Hill', cost: 2, cover: 0, height: 1, blocksSight: false },
  ruins: { name: 'Ruins', cost: 2, cover: 25, height: 0, blocksSight: false },
  water: { name: 'Water', cost: Infinity, cover: 0, height: 0, blocksSight: false },
  wall: { name: 'Wall', cost: Infinity, cover: 0, height: 0, blocksSight: true },
};

/** A board of `cols` x `rows` tiles with a terrain name per tile, from rows of one-letter codes.
 *  Codes: . plain, f forest, h hill, r ruins, w water, # wall. */
export function createBoard(cols, rows, codes) {
  const tiles = [];
  for (let y = 0; y < rows; y += 1) {
    const row = codes[y] ?? '';
    for (let x = 0; x < cols; x += 1) {
      const code = row[x] ?? '.';
      const kind = code === 'f' ? 'forest' : code === 'h' ? 'hill' : code === 'r' ? 'ruins' : code === 'w' ? 'water' : code === '#' ? 'wall' : 'plain';
      tiles.push({ x, y, kind });
    }
  }
  return { cols, rows, tiles };
}

export function inBoard(board, x, y) {
  return x >= 0 && y >= 0 && x < board.cols && y < board.rows;
}

export function tileAt(board, x, y) {
  return inBoard(board, x, y) ? board.tiles[y * board.cols + x] : null;
}

export function terrainAt(board, x, y) {
  const tile = tileAt(board, x, y);
  return tile === null ? TERRAIN.wall : TERRAIN[tile.kind];
}

/** A tile a unit can stand on: inside the board, not water or wall. */
export function passable(board, x, y) {
  return inBoard(board, x, y) && Number.isFinite(terrainAt(board, x, y).cost);
}

/** The four orthogonal neighbours of a tile that are inside the board. */
export function neighbors(board, x, y) {
  const out = [];
  if (x > 0) out.push([x - 1, y]);
  if (x < board.cols - 1) out.push([x + 1, y]);
  if (y > 0) out.push([x, y - 1]);
  if (y < board.rows - 1) out.push([x, y + 1]);
  return out;
}

/** Chebyshev distance: a unit may move and attack in the 8 directions of a square grid. */
export function distance(ax, ay, bx, by) {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

/** A tile's step cost from its terrain. */
export function stepCost(board, x, y) {
  return terrainAt(board, x, y).cost;
}

/**
 * Every tile reachable from (sx, sy) with `budget` turns of movement, as a Map from "x,y" to
 * { x, y, cost, from } (from is the previous key, or null at the start). Dijkstra over the small
 * board, with `occupied(x, y)` refusing tiles other units stand on (the start is always allowed).
 * The board is tiny (126 tiles), so a linear-scan frontier is plenty and keeps it allocation-light.
 */
export function reachable(board, sx, sy, budget, occupied) {
  const out = new Map();
  const startKey = `${sx},${sy}`;
  out.set(startKey, { x: sx, y: sy, cost: 0, from: null });
  const frontier = [startKey];
  while (frontier.length > 0) {
    let bestIndex = 0;
    for (let i = 1; i < frontier.length; i += 1) {
      if (out.get(frontier[i]).cost < out.get(frontier[bestIndex]).cost) bestIndex = i;
    }
    const key = frontier[bestIndex];
    frontier.splice(bestIndex, 1);
    const node = out.get(key);
    for (const [nx, ny] of neighbors(board, node.x, node.y)) {
      if (!passable(board, nx, ny)) continue;
      const nKey = `${nx},${ny}`;
      if (occupied(nx, ny)) continue;
      const cost = node.cost + stepCost(board, nx, ny);
      if (cost > budget) continue;
      const seen = out.get(nKey);
      if (seen !== undefined && seen.cost <= cost) continue;
      out.set(nKey, { x: nx, y: ny, cost, from: key });
      frontier.push(nKey);
    }
  }
  return out;
}

/** The path from the start to a reachable tile's key, as [[x, y], ...] including both ends. */
export function pathTo(reached, key) {
  const path = [];
  let at = key;
  while (at !== null && at !== undefined) {
    const node = reached.get(at);
    path.push([node.x, node.y]);
    at = node.from;
  }
  return path.reverse();
}

/**
 * The tiles a line from (ax, ay) to (bx, by) passes over after leaving a and before reaching b,
 * as [x, y] pairs: a walked supercover line, so a diag onal step cannot slip between two walls.
 * Used for sight and for missiles; the endpoints are left out.
 */
export function lineTiles(ax, ay, bx, by) {
  const out = [];
  let x = ax;
  let y = ay;
  const dx = Math.abs(bx - ax);
  const dy = Math.abs(by - ay);
  const sx = bx > ax ? 1 : -1;
  const sy = by > ay ? 1 : -1;
  let err = dx - dy;
  while (x !== bx || y !== by) {
    const e2 = 2 * err;
    if (e2 > -dy && e2 < dx) {
      // Diagonal step: the two side tiles are passed too, so a wall beside the corner still blocks.
      const sideX = x + sx;
      const sideY = y;
      const sideX2 = x;
      const sideY2 = y + sy;
      if (x + sx !== bx || y !== by) out.push([sideX, sideY]);
      if (x !== bx || y + sy !== by) out.push([sideX2, sideY2]);
      err += dx - dy;
      x += sx;
      y += sy;
    } else if (e2 > -dy) {
      err -= dy;
      x += sx;
    } else {
      err += dx;
      y += sy;
    }
    if (x !== bx || y !== by) out.push([x, y]);
  }
  return out;
}

/** Whether b can be seen from a: every tile between is not sight-blocking. */
export function lineOfSight(board, ax, ay, bx, by) {
  for (const [x, y] of lineTiles(ax, ay, bx, by)) {
    if (terrainAt(board, x, y).blocksSight) return false;
  }
  return true;
}

/** A short name for a tile's terrain, for the HUD. */
export function terrainLabel(board, x, y) {
  return terrainAt(board, x, y).name;
}
