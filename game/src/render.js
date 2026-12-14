// Everything the player sees, drawn on one canvas: the isometric board and its terraced
// terrain, the drawn unit tokens, the HUD (top bar, turn rail, order panel, telegraph, footer),
// and the screens (title, campaign atlas with the camp draft, the battle, the victory ledger and
// the defeat sheet). Nothing here changes the game state: the renderer reads a state and paints
// it. ui.js decides what is drawn and handles clicks; battle.js and campaign.js own the data.

import { AP, FIRE, FONT, ISO, LAYOUT, MORALE, PALETTE, VIEW } from './config.js';
import { abilityOf } from './units.js';

// ---------------------------------------------------------------------------------------------
// small canvas helpers
// ---------------------------------------------------------------------------------------------

/** Set the font from drawing options ({ size, weight, family }). */
function setFont(ctx, o = {}) {
  const size = o.size ?? 14;
  const weight = o.weight ?? 400;
  const family = o.family ?? FONT.body;
  ctx.font = `${weight} ${size}px ${family}`;
}

/** Draw one line of text. */
export function text(ctx, str, x, y, o = {}) {
  ctx.save();
  setFont(ctx, o);
  ctx.fillStyle = o.color ?? PALETTE.ink;
  ctx.textAlign = o.align ?? 'left';
  ctx.textBaseline = o.baseline ?? 'alphabetic';
  if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
  ctx.fillText(String(str), x, y);
  ctx.restore();
}

/** The width of a string in the given font options. */
export function measure(ctx, str, o = {}) {
  ctx.save();
  setFont(ctx, o);
  const w = ctx.measureText(String(str)).width;
  ctx.restore();
  return w;
}

/** A filled rectangle, rounded when `radius` is given. */
export function rect(ctx, x, y, w, h, fill, radius = 0) {
  ctx.save();
  ctx.fillStyle = fill;
  if (radius > 0) {
    roundRectPath(ctx, x, y, w, h, radius);
    ctx.fill();
  } else {
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** A filled and/or stroked polygon from [{x, y}] points. */
export function polygon(ctx, points, fill, stroke, lineWidth = 1) {
  ctx.save();
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}

/** A straight line. */
export function line(ctx, x1, y1, x2, y2, color, width = 1) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

/** A circle, filled and/or stroked. */
export function circle(ctx, cx, cy, r, fill, stroke, lineWidth = 1) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}

/** An ellipse, filled. */
export function ellipse(ctx, cx, cy, rx, ry, fill) {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

/** A bar: a rounded track with a fractional fill coloured by `color`. */
export function bar(ctx, x, y, w, h, frac, color, back = PALETTE.hpBack) {
  rect(ctx, x, y, w, h, back, h / 2);
  const f = Math.max(0, Math.min(1, frac));
  if (f > 0) rect(ctx, x, y, Math.max(h, w * f), h, color, h / 2);
}

/** The hp bar colour for a health fraction. */
export function hpColor(frac) {
  if (frac > 0.6) return PALETTE.hp;
  if (frac > 0.3) return PALETTE.hpMid;
  return PALETTE.hpLow;
}

/** Wrap a string to a width, drawing it; returns the number of lines drawn. */
export function wrapText(ctx, str, x, y, maxWidth, lineHeight, o = {}) {
  const words = String(str).split(' ');
  let row = '';
  let lines = 0;
  for (const word of words) {
    const tryRow = row.length === 0 ? word : `${row} ${word}`;
    if (measure(ctx, tryRow, o) > maxWidth && row.length > 0) {
      text(ctx, row, x, y + lines * lineHeight, o);
      lines += 1;
      row = word;
    } else {
      row = tryRow;
    }
  }
  if (row.length > 0) {
    text(ctx, row, x, y + lines * lineHeight, o);
    lines += 1;
  }
  return lines;
}

/** A paper card: soft shadow, warm fill, thin edge. */
export function paper(ctx, x, y, w, h, o = {}) {
  ctx.save();
  ctx.shadowColor = 'rgba(80, 60, 30, 0.16)';
  ctx.shadowBlur = o.shadowBlur ?? 10;
  ctx.shadowOffsetY = o.shadowY ?? 3;
  roundRectPath(ctx, x, y, w, h, o.radius ?? 12);
  ctx.fillStyle = o.fill ?? PALETTE.paper;
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRectPath(ctx, x, y, w, h, o.radius ?? 12);
  ctx.strokeStyle = o.edge ?? PALETTE.paperEdge;
  ctx.lineWidth = o.lineWidth ?? 1.5;
  ctx.stroke();
  ctx.restore();
}

/** A small label chip: a pill with text. Returns its width. */
export function chip(ctx, label, x, y, o = {}) {
  const size = o.size ?? 10;
  const pad = o.pad ?? 6;
  const w = measure(ctx, label, { size, weight: o.weight ?? 700 }) + pad * 2;
  const h = size + 8;
  rect(ctx, x, y, w, h, o.fill ?? PALETTE.paperShade, h / 2);
  if (o.edge) {
    ctx.save();
    roundRectPath(ctx, x, y, w, h, h / 2);
    ctx.strokeStyle = o.edge;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
  text(ctx, label, x + pad, y + h / 2 + size * 0.36, { size, weight: o.weight ?? 700, color: o.color ?? PALETTE.muted });
  return w;
}

/** A button. `hot` brightens it, `primary` fills it gold, `disabled` fades it. */
export function button(ctx, label, x, y, w, h, o = {}) {
  const radius = o.radius ?? 8;
  const disabled = o.disabled === true;
  const primary = o.primary === true;
  const hot = o.hot === true && !disabled;
  ctx.save();
  if (!disabled) {
    ctx.shadowColor = 'rgba(80, 60, 30, 0.18)';
    ctx.shadowBlur = hot ? 8 : 3;
    ctx.shadowOffsetY = 2;
  }
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.fillStyle = disabled
    ? PALETTE.paperDeep
    : primary
      ? hot
        ? PALETTE.gold
        : PALETTE.goldDeep
      : hot
        ? PALETTE.paperShade
        : PALETTE.paper;
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.strokeStyle = primary ? PALETTE.goldDeep : hot ? PALETTE.gold : PALETTE.paperEdge;
  ctx.lineWidth = hot ? 2 : 1.5;
  ctx.stroke();
  ctx.restore();
  text(ctx, label, x + w / 2, y + h / 2, {
    size: o.size ?? 13,
    weight: 700,
    align: 'center',
    baseline: 'middle',
    color: disabled ? PALETTE.faint : primary ? PALETTE.paper : PALETTE.ink,
  });
}

/** A stat readout: a small label above a value. Returns the width used. */
export function stat(ctx, label, value, x, y, o = {}) {
  const labelSize = o.labelSize ?? 9;
  const valueSize = o.valueSize ?? 14;
  text(ctx, label, x, y, { size: labelSize, weight: 700, color: PALETTE.muted });
  text(ctx, value, x, y + valueSize + 4, { size: valueSize, weight: 700, color: o.color ?? PALETTE.ink });
  return Math.max(measure(ctx, label, { size: labelSize, weight: 700 }), measure(ctx, value, { size: valueSize, weight: 700 }));
}

/** A section heading: small caps with a rule under it. */
export function heading(ctx, label, x, y, w, o = {}) {
  text(ctx, label, x, y, { size: o.size ?? 10, weight: 800, color: o.color ?? PALETTE.muted });
  line(ctx, x, y + 6, x + w, y + 6, o.rule ?? PALETTE.paperEdge, 1);
}

/** The full-canvas background: a warm sky with a low sun. */
export function backdrop(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  g.addColorStop(0, PALETTE.skyTop);
  g.addColorStop(1, PALETTE.skyBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const sun = ctx.createRadialGradient(300, 120, 10, 300, 120, 260);
  sun.addColorStop(0, PALETTE.sun);
  sun.addColorStop(1, 'rgba(255, 240, 196, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

// ---------------------------------------------------------------------------------------------
// board geometry
// ---------------------------------------------------------------------------------------------

/** Where a board of cols x rows sits inside an area: the rhombus' bounding box. */
export function boardGeometry(battle, area) {
  const w = (battle.cols + battle.rows) * ISO.halfW;
  const h = (battle.cols + battle.rows) * ISO.halfH;
  return { x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h };
}

/** The top-face center of tile (x, y) on the board. */
export function tileCenter(board, battle, x, y) {
  return {
    x: board.x + (x - y + battle.rows) * ISO.halfW,
    y: board.y + (x + y + 1) * ISO.halfH,
  };
}

/** The tile under a view point, or null when the point is off the board. */
export function tileAtPoint(board, battle, px, py) {
  const u = (px - board.x) / ISO.halfW - battle.rows;
  const v = (py - board.y) / ISO.halfH - 1;
  const x = Math.round((u + v) / 2);
  const y = Math.round((v - u) / 2);
  if (x < 0 || y < 0 || x >= battle.cols || y >= battle.rows) return null;
  return { x, y };
}

/** The four corners of a tile's diamond at a height offset. */
function diamondAt(cx, cy, lift = 0) {
  return [
    { x: cx, y: cy - ISO.halfH - lift },
    { x: cx + ISO.halfW, y: cy - lift },
    { x: cx, y: cy + ISO.halfH - lift },
    { x: cx - ISO.halfW, y: cy - lift },
  ];
}

/** The terrain of a board: code, top colour, two wall colours, and a lift in pixels. */
const TERRAIN = {
  '.': { top: '#cfe3a8', left: '#aac57f', right: '#9bb970', lift: 0 },
  f: { top: '#bcd99c', left: '#94b87a', right: '#86aa6e', lift: 6 },
  h: { top: '#e3d6a3', left: '#c2af7a', right: '#b3a16e', lift: 14 },
  r: { top: '#ded5c4', left: '#b9ac93', right: '#a99c84', lift: 10 },
  w: { top: '#9fd3e8', left: '#6ea9c9', right: '#5f9abc', lift: 0 },
  '#': { top: '#cdbb9c', left: '#a18d6e', right: '#907d60', lift: 34 },
};

/** The ember line on one tile: a warm stain on the top face and a few small flames. */
function drawEmberTile(ctx, cx, cy, lift) {
  const top = diamondAt(cx, cy, lift);
  polygon(ctx, top, 'rgba(217, 102, 47, 0.28)', 'rgba(160, 50, 20, 0.8)', 1.6);
  for (const [dx, dy, r] of [[-11, 1, 3], [0, 4, 4], [11, 0, 2.8]]) {
    const fx = cx + dx;
    const fy = cy - lift + dy;
    polygon(ctx, [{ x: fx - r, y: fy }, { x: fx, y: fy - r * 2.3 }, { x: fx + r, y: fy }], '#f6b93b');
    polygon(ctx, [{ x: fx - r * 0.5, y: fy }, { x: fx, y: fy - r * 1.2 }, { x: fx + r * 0.5, y: fy }], '#e05a1f');
  }
}

/** One terrain tile, raised by its own height: walls down to the base, then the top face. */
function drawTerrain(ctx, code, cx, cy) {
  const t = TERRAIN[code] ?? TERRAIN['.'];
  const lift = t.lift;
  const top = diamondAt(cx, cy, lift);
  if (lift > 0) {
    // The two faces that face the viewer (south-west and south-east).
    polygon(ctx, [top[3], top[2], { x: top[2].x, y: top[2].y + lift }, { x: top[3].x, y: top[3].y + lift }], t.left);
    polygon(ctx, [top[2], top[1], { x: top[1].x, y: top[1].y + lift }, { x: top[2].x, y: top[2].y + lift }], t.right);
  }
  polygon(ctx, top, t.top, 'rgba(90, 80, 50, 0.10)', 1);
  if (code === 'f') {
    // A canopy: three overlapping blobs with a lit top, sitting on the tile.
    const bx = cx;
    const by = cy - lift - 10;
    circle(ctx, bx - 9, by + 6, 8, '#4e7d4a');
    circle(ctx, bx + 9, by + 6, 8, '#4e7d4a');
    circle(ctx, bx, by - 1, 10, '#5c8f54');
    circle(ctx, bx - 2, by - 4, 6, '#76a967');
  } else if (code === 'r') {
    // A broken pillar on the ruins tile.
    const px = cx - 6;
    const py = cy - lift - 2;
    rect(ctx, px, py - 12, 12, 14, '#c3b69e');
    rect(ctx, px, py - 12, 5, 14, '#d8cdb8');
    polygon(ctx, [{ x: px, y: py - 12 }, { x: px + 12, y: py - 12 }, { x: px + 9, y: py - 16 }, { x: px + 3, y: py - 15 }], '#b3a58c');
  } else if (code === '#') {
    // A capped wall pillar.
    const px = cx;
    const py = cy - lift;
    polygon(ctx, [{ x: px - 12, y: py - 4 }, { x: px, y: py + 2 }, { x: px + 12, y: py - 4 }, { x: px, y: py - 10 }], '#ddceb0');
    rect(ctx, px - 4, py - 22, 8, 18, '#b9a785');
  } else if (code === 'w') {
    // Two ripples.
    line(ctx, cx - 12, cy - 2, cx - 2, cy - 2, 'rgba(255,255,255,0.55)', 1.5);
    line(ctx, cx + 3, cy + 4, cx + 13, cy + 4, 'rgba(255,255,255,0.45)', 1.5);
  } else if (code === 'h') {
    // A darker ridge on the hill.
    line(ctx, cx - 8, cy - lift + 2, cx + 6, cy - lift - 4, 'rgba(120, 100, 60, 0.35)', 1.5);
  }
}

/** Highlight overlays: { move: Set, attack: Set, danger: Set, path: [{x,y}], hover, order }. */
function cellKey(x, y) {
  return `${x},${y}`;
}

/** Draw one highlighted tile's top face. */
function drawHighlightTile(ctx, cx, cy, lift, fill, edge) {
  const top = diamondAt(cx, cy, lift);
  polygon(ctx, top, fill, edge, 1.6);
}

/**
 * The whole board: the ground shadow, every tile back to front, the highlights, the path, and
 * the units sorted into the same painter order so a unit behind a wall is hidden by it.
 */
export function drawBoard(ctx, battle, board, view = {}) {
  const hl = view.highlights ?? {};
  // A soft shadow under the whole rhombus.
  const corners = [
    tileCenter(board, battle, 0, 0),
    tileCenter(board, battle, battle.cols - 1, 0),
    tileCenter(board, battle, battle.cols - 1, battle.rows - 1),
    tileCenter(board, battle, 0, battle.rows - 1),
  ];
  polygon(ctx, corners.map((p) => ({ x: p.x, y: p.y + 10 })), 'rgba(70, 60, 30, 0.12)');

  const unitsAt = new Map();
  for (const u of battle.units) {
    if (u.dead) continue;
    const key = cellKey(u.x, u.y);
    if (!unitsAt.has(key)) unitsAt.set(key, []);
    unitsAt.get(key).push(u);
  }

  for (let depth = 0; depth <= battle.cols + battle.rows - 2; depth += 1) {
    for (let x = 0; x < battle.cols; x += 1) {
      const y = depth - x;
      if (y < 0 || y >= battle.rows) continue;
      const code = battle.terrain[y][x];
      const c = tileCenter(board, battle, x, y);
      const lift = TERRAIN[code]?.lift ?? 0;
      // Highlights lie on the ground under the tile's elevation.
      const key = cellKey(x, y);
      if (hl.move?.has(key)) drawHighlightTile(ctx, c.x, c.y, lift, PALETTE.move, PALETTE.moveEdge);
      if (hl.attack?.has(key)) drawHighlightTile(ctx, c.x, c.y, lift, PALETTE.attack, PALETTE.attackEdge);
      if (hl.heal?.has(key)) drawHighlightTile(ctx, c.x, c.y, lift, PALETTE.heal, PALETTE.healEdge);
      if (hl.danger?.has(key)) drawHighlightTile(ctx, c.x, c.y, lift, PALETTE.danger, PALETTE.dangerEdge);
      drawTerrain(ctx, code, c.x, c.y);
      if (battle.fire && x === battle.fire.col) drawEmberTile(ctx, c.x, c.y, lift);
      if (hl.path?.has(key)) {
        circle(ctx, c.x, c.y - lift, 3.4, PALETTE.path);
      }
      for (const u of unitsAt.get(key) ?? []) drawUnitAt(ctx, u, c, lift, view);
    }
  }
  // The hovered tile gets a bright outline on top of everything.
  if (hl.hover) {
    const c = tileCenter(board, battle, hl.hover.x, hl.hover.y);
    const code = battle.terrain[hl.hover.y][hl.hover.x];
    const top = diamondAt(c.x, c.y, TERRAIN[code]?.lift ?? 0);
    polygon(ctx, top, null, '#ffffff', 2.2);
    polygon(ctx, top, null, PALETTE.gold, 1.2);
  }
}

// ---------------------------------------------------------------------------------------------
// units
// ---------------------------------------------------------------------------------------------

/** The colours of a unit's side: main, light, deep, and the rim. */
function sidePalette(unit) {
  if (unit.boss) return { main: PALETTE.boss, light: PALETTE.bossLight, deep: '#4c1858', rim: '#f0d8f8' };
  if (unit.side === 'player') return { main: PALETTE.player, light: PALETTE.playerLight, deep: PALETTE.playerDeep, rim: '#e8fffb' };
  return { main: PALETTE.enemy, light: PALETTE.enemyLight, deep: PALETTE.enemyDeep, rim: '#ffeef0' };
}

/** The weapon silhouette of a class: blade, bow, staff, shield or daggers. */
const WEAPON = {
  warden: 'shield',
  sentinel: 'shield',
  ironclad: 'shield',
  ranger: 'bow',
  archer: 'bow',
  falconer: 'bow',
  emberwright: 'staff',
  hexer: 'staff',
  thornsinger: 'staff',
  sunpriest: 'staff',
  shadecaller: 'staff',
  brute: 'blade',
  duelist: 'blade',
  windblade: 'blade',
};

/** Draw a unit token standing on a tile: shadow, body, head, weapon, hp bar and statuses. */
export function drawUnitAt(ctx, unit, center, lift = 0, view = {}) {
  const pal = sidePalette(unit);
  const s = unit.boss ? 1.7 : 1.3;
  const cx = center.x;
  const feet = center.y - lift + 6 * s;
  const bodyH = 24 * s;
  const headR = 6.5 * s;
  const headY = feet - bodyH - headR;
  const selected = view.selectedId === unit.id;
  const active = view.activeId === unit.id;
  const targeted = view.targetId === unit.id;

  // Ground ring: active (gold), selected (white), targeted (red).
  if (active || selected || targeted) {
    const ring = targeted ? PALETTE.attackEdge : selected ? '#ffffff' : PALETTE.gold;
    ellipse(ctx, cx, feet + 2, 17 * s, 8 * s, 'rgba(0,0,0,0.10)');
    ctx.save();
    ctx.strokeStyle = ring;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, feet + 2, 16 * s, 7.5 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else {
    ellipse(ctx, cx, feet + 2, 13 * s, 5.5 * s, 'rgba(40, 30, 20, 0.22)');
  }

  // Legs and body: a cloak trapezoid with a lit left side.
  rect(ctx, cx - 5 * s, feet - 9 * s, 4 * s, 9 * s, pal.deep);
  rect(ctx, cx + 1 * s, feet - 9 * s, 4 * s, 9 * s, pal.deep);
  polygon(
    ctx,
    [
      { x: cx - 10 * s, y: feet - 6 * s },
      { x: cx + 10 * s, y: feet - 6 * s },
      { x: cx + 6.5 * s, y: feet - bodyH },
      { x: cx - 6.5 * s, y: feet - bodyH },
    ],
    pal.main,
  );
  polygon(
    ctx,
    [
      { x: cx - 10 * s, y: feet - 6 * s },
      { x: cx - 2 * s, y: feet - 6 * s },
      { x: cx - 1.5 * s, y: feet - bodyH },
      { x: cx - 6.5 * s, y: feet - bodyH },
    ],
    pal.light,
  );
  // Belt.
  rect(ctx, cx - 7 * s, feet - 15 * s, 14 * s, 2.5 * s, pal.deep);

  // Head: a hooded circle with a face notch.
  circle(ctx, cx, headY, headR, pal.deep);
  circle(ctx, cx, headY + 0.5 * s, headR * 0.72, '#f0d6b2');
  rect(ctx, cx - headR * 0.8, headY - headR * 0.9, headR * 1.6, headR * 0.75, pal.deep);

  // Boss crown.
  if (unit.boss) {
    const cy = headY - headR - 1;
    polygon(
      ctx,
      [
        { x: cx - 8, y: cy },
        { x: cx - 8, y: cy - 7 },
        { x: cx - 3, y: cy - 3 },
        { x: cx, y: cy - 9 },
        { x: cx + 3, y: cy - 3 },
        { x: cx + 8, y: cy - 7 },
        { x: cx + 8, y: cy },
      ],
      PALETTE.goldLight,
      PALETTE.goldDeep,
      1,
    );
  }

  // Weapon by class.
  const weapon = WEAPON[unit.classId] ?? 'blade';
  const wx = cx + 11 * s;
  const wy = feet - 14 * s;
  if (weapon === 'blade') {
    line(ctx, wx, wy + 6 * s, wx + 7 * s, wy - 14 * s, '#e8e2d4', 2.4);
    line(ctx, wx, wy + 6 * s, wx + 7 * s, wy - 14 * s, '#b6ac98', 0.8);
    line(ctx, wx - 2 * s, wy + 4 * s, wx + 4 * s, wy + 7 * s, PALETTE.goldDeep, 2);
  } else if (weapon === 'bow') {
    ctx.save();
    ctx.strokeStyle = '#8a6a3c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(wx + 2 * s, wy, 11 * s, -Math.PI / 2.2, Math.PI / 2.2);
    ctx.stroke();
    ctx.strokeStyle = '#e8e2d4';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(wx + 2 * s + Math.cos(-Math.PI / 2.2) * 11 * s, wy + Math.sin(-Math.PI / 2.2) * 11 * s);
    ctx.lineTo(wx + 2 * s + Math.cos(Math.PI / 2.2) * 11 * s, wy + Math.sin(Math.PI / 2.2) * 11 * s);
    ctx.stroke();
    ctx.restore();
  } else if (weapon === 'staff') {
    line(ctx, wx - 2 * s, wy + 8 * s, wx + 2 * s, wy - 16 * s, '#8a6a3c', 2);
    circle(ctx, wx + 2.4 * s, wy - 17 * s, 3.6 * s, unit.side === 'player' ? PALETTE.goldLight : pal.light, PALETTE.goldDeep);
  } else if (weapon === 'shield') {
    polygon(
      ctx,
      [
        { x: wx - 4 * s, y: wy - 8 * s },
        { x: wx + 4 * s, y: wy - 5 * s },
        { x: wx + 3 * s, y: wy + 6 * s },
        { x: wx - 1 * s, y: wy + 10 * s },
        { x: wx - 5 * s, y: wy + 4 * s },
      ],
      pal.light,
      pal.deep,
      1.2,
    );
    line(ctx, wx - 3 * s, wy - 4 * s, wx + 2 * s, wy + 6 * s, pal.deep, 1);
  }

  // Hp bar above the head.
  const bw = 27 * s;
  const by = headY - headR - (unit.boss ? 16 : 9);
  bar(ctx, cx - bw / 2, by, bw, 4, unit.hp / unit.maxHp, hpColor(unit.hp / unit.maxHp));
  if (unit.statuses?.shield) {
    ctx.save();
    ctx.fillStyle = PALETTE.shield;
    ctx.fillRect(cx - bw / 2 - 5, by, 3, 4);
    ctx.restore();
  }
  // Status pips: one small diamond each, left to right.
  const pips = statusPips(unit);
  pips.forEach((pip, i) => {
    const px = cx - (pips.length * 7) / 2 + i * 7 + 3.5;
    polygon(ctx, [{ x: px, y: by - 7 }, { x: px + 3, y: by - 4 }, { x: px, y: by - 1 }, { x: px - 3, y: by - 4 }], pip);
  });
  // Telegraph marker: a red eye above a boss that has an intent.
  if (unit.boss && unit.intent) {
    const ty = headY - headR - 26;
    polygon(ctx, [{ x: cx, y: ty - 5 }, { x: cx + 7, y: ty }, { x: cx, y: ty + 5 }, { x: cx - 7, y: ty }], PALETTE.enemyLight, PALETTE.enemyDeep, 1);
    circle(ctx, cx, ty, 2.2, PALETTE.enemyDeep);
  }
}

/** The status colours of a unit, one pip each. */
export function statusPips(unit) {
  const s = unit.statuses ?? {};
  const pips = [];
  if (s.burn) pips.push(PALETTE.burn);
  if (s.mark) pips.push(PALETTE.mark);
  if (s.shield) pips.push(PALETTE.shield);
  if (s.rally) pips.push(PALETTE.gold);
  if (s.evade) pips.push(PALETTE.playerLight);
  if (s.snare) pips.push('#7a5a3a');
  if (s.wither) pips.push('#6d4a7a');
  return pips;
}

/** The status chips of a unit as [label, colour] pairs. */
export function statusLabels(unit) {
  const s = unit.statuses ?? {};
  const out = [];
  if (s.burn) out.push([`Burn ${s.burn.turns}`, PALETTE.burn]);
  if (s.mark) out.push([`Marked ${s.mark.turns}`, PALETTE.mark]);
  if (s.shield) out.push([`Shield ${s.shield.amount}`, PALETTE.shield]);
  if (s.rally) out.push([`Rally +${s.rally.amount}`, PALETTE.gold]);
  if (s.evade) out.push([`Evade +${s.evade.amount}`, PALETTE.player]);
  if (s.snare) out.push([`Snared ${s.snare.turns}`, '#7a5a3a']);
  if (s.wither) out.push([`Withered -${s.wither.amount}`, '#6d4a7a']);
  if (s.braced) out.push(['Braced', PALETTE.shield]);
  return out;
}

// ---------------------------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------------------------

/** The top bar: the game's name, the mission, and where in the campaign it sits. */
export function drawTopBar(ctx, state) {
  const r = LAYOUT.top;
  rect(ctx, r.x, r.y, r.w, r.h, 'rgba(251, 245, 232, 0.86)');
  line(ctx, 0, r.h - 1, r.w, r.h - 1, PALETTE.paperEdge, 1.5);
  const mark = { size: 22, weight: 800, family: FONT.title, color: PALETTE.ink };
  text(ctx, 'EMBERWATCH', 20, 38, mark);
  text(ctx, 'TACTICS', 20 + measure(ctx, 'EMBERWATCH', mark) + 7, 38, { ...mark, weight: 400, color: PALETTE.goldDeep });
  const mission = state.mission;
  if (mission) {
    text(ctx, `CHAPTER ${mission.chapter} · ${state.chapterName ?? ''}`, VIEW.width / 2, 25, {
      size: 10,
      weight: 800,
      align: 'center',
      color: PALETTE.muted,
    });
    text(ctx, mission.name, VIEW.width / 2, 45, { size: 18, weight: 700, align: 'center', family: FONT.title });
  }
  const right = state.battle ? `Round ${state.battle.round} · AP ${activeAp(state.battle)}` : 'Emberwatch';
  text(ctx, right, VIEW.width - 20, 38, { size: 12, weight: 700, align: 'right', color: PALETTE.muted });
}

/** "ap/max" of the active unit, or a dash. */
function activeAp(battle) {
  const u = battle.units.find((x) => x.id === battle.activeId);
  return u ? `${u.ap}/${u.maxAp}` : '–';
}

/** The turn rail: this round's order, one entry per unit that has not acted. */
export function drawRail(ctx, state) {
  const r = LAYOUT.rail;
  paper(ctx, r.x, r.y, r.w, r.h, { radius: 10, fill: 'rgba(251, 245, 232, 0.9)' });
  text(ctx, 'TURN ORDER', r.x + 12, r.y + 22, { size: 10, weight: 800, color: PALETTE.muted });
  line(ctx, r.x + 12, r.y + 28, r.x + r.w - 12, r.y + 28, PALETTE.paperEdge, 1);
  const battle = state.battle;
  if (!battle) return;
  const order = battle.turnOrder ?? [];
  let y = r.y + 38;
  for (const entry of order) {
    const u = entry;
    if (u.dead) continue;
    if (y > r.y + r.h - 104) {
      text(ctx, '…', r.x + 12, y + 8, { size: 12, color: PALETTE.faint });
      break;
    }
    const active = u.id === battle.activeId;
    if (active) rect(ctx, r.x + 6, y - 2, r.w - 12, 30, 'rgba(200, 145, 47, 0.16)', 6);
    const pal = sidePalette(u);
    circle(ctx, r.x + 18, y + 11, 6, pal.main);
    circle(ctx, r.x + 18, y + 11, 2.2, pal.light);
    text(ctx, u.name, r.x + 30, y + 10, { size: 10.5, weight: active ? 800 : 600, color: active ? PALETTE.ink : PALETTE.muted });
    bar(ctx, r.x + 30, y + 15, r.w - 44, 3, u.hp / u.maxHp, hpColor(u.hp / u.maxHp));
    y += 32;
  }

  // The ember line and both sides' morale, pinned to the bottom of the rail.
  const by = r.y + r.h - 86;
  line(ctx, r.x + 12, by - 8, r.x + r.w - 12, by - 8, PALETTE.paperEdge, 1);
  text(ctx, 'EMBER LINE', r.x + 12, by + 6, { size: 9, weight: 800, color: PALETTE.muted });
  text(ctx, `COL ${(battle.fire?.col ?? 0) + 1}`, r.x + r.w - 12, by + 6, { size: 9, weight: 800, align: 'right', color: PALETTE.burn });
  const morale = battle.morale ?? { player: MORALE.start, enemy: MORALE.start };
  for (const [side, label] of [['player', 'YOU'], ['enemy', 'FOE']]) {
    const m = Math.round(morale[side]);
    const my = by + 22 + (side === 'enemy' ? 26 : 0);
    text(ctx, label, r.x + 12, my + 9, { size: 9, weight: 800, color: PALETTE.muted });
    bar(ctx, r.x + 40, my + 3, r.w - 68, 7, m / 100, m >= MORALE.high ? PALETTE.hp : m <= MORALE.shaken ? PALETTE.hpLow : PALETTE.hpMid);
    text(ctx, String(m), r.x + r.w - 12, my + 10, { size: 9, weight: 800, align: 'right', color: PALETTE.ink });
  }
}

/** The right-hand panel: the selected unit, its orders with prices, and the strike preview. */
export function drawPanel(ctx, state, ui) {
  const r = LAYOUT.panel;
  paper(ctx, r.x, r.y, r.w, r.h, { radius: 10, fill: 'rgba(251, 245, 232, 0.94)' });
  const battle = state.battle;
  const unit = battle?.units.find((u) => u.id === ui.selectedId) ?? null;
  const pad = 16;
  const x = r.x + pad;
  const w = r.w - pad * 2;
  let y = r.y + 16;

  if (!unit) {
    text(ctx, 'No unit selected.', x, y + 16, { size: 13, color: PALETTE.muted });
    text(ctx, 'Click one of yours on the board.', x, y + 36, { size: 13, color: PALETTE.faint });
    return;
  }
  // Header: token, name, role, hp.
  const pal = sidePalette(unit);
  circle(ctx, x + 20, y + 20, 18, pal.main);
  circle(ctx, x + 20, y + 20, 12, pal.light);
  text(ctx, unit.name, x + 48, y + 14, { size: 17, weight: 800, family: FONT.title });
  const cls = unit.className ?? '';
  text(ctx, `${cls}${unit.boss ? ' · BOSS' : ''}`, x + 48, y + 32, { size: 11, weight: 700, color: unit.boss ? PALETTE.boss : PALETTE.muted });
  y += 44;
  bar(ctx, x, y, w, 10, unit.hp / unit.maxHp, hpColor(unit.hp / unit.maxHp));
  text(ctx, `${unit.hp} / ${unit.maxHp}`, x + w, y + 8, { size: 10, weight: 800, align: 'right', color: PALETTE.ink });
  y += 20;
  // Stats row.
  const stats = [
    ['ATK', unit.atk],
    ['ARM', unit.armor],
    ['MOV', unit.move],
    ['INIT', unit.init],
    ['AP', `${unit.ap}/${unit.maxAp}`],
  ];
  let sx = x;
  for (const [label, value] of stats) {
    sx += stat(ctx, label, value, sx, y) + 20;
  }
  y += 42;
  // Statuses.
  const labels = statusLabels(unit);
  if (labels.length > 0) {
    let cx = x;
    for (const [label, color] of labels) {
      const cw = measure(ctx, label, { size: 10, weight: 700 }) + 12;
      if (cx + cw > x + w) break;
      chip(ctx, label, cx, y - 10, { fill: color, color: '#fff', size: 10 });
      cx += cw + 5;
    }
    y += 22;
  }
  // Orders.
  heading(ctx, 'ORDERS', x, y, w);
  y += 14;
  const orders = unit.abilities.map((id) => abilityOf(id)).filter(Boolean);
  orders.forEach((ab, i) => {
    const rowH = 38;
    const chosen = ui.orderId === ab.id;
    const usable = canPay(unit, ab) && (battle.activeId === unit.id || !unit.side);
    if (chosen) rect(ctx, r.x + 8, y - 8, r.w - 16, rowH, 'rgba(200, 145, 47, 0.20)', 7);
    rect(ctx, x, y - 2, 18, 18, chosen ? PALETTE.gold : PALETTE.paperShade, 4);
    text(ctx, String(i + 1), x + 9, y + 9, { size: 11, weight: 800, align: 'center', baseline: 'middle', color: chosen ? '#fff' : PALETTE.muted });
    text(ctx, ab.name, x + 26, y + 10, { size: 13, weight: 700, color: usable ? PALETTE.ink : PALETTE.faint });
    const price = `${ab.cost} AP`;
    const pw = measure(ctx, price, { size: 10, weight: 800 }) + 12;
    rect(ctx, x + w - pw, y - 3, pw, 16, usable ? PALETTE.goldLight : PALETTE.paperDeep, 8);
    text(ctx, price, x + w - pw / 2, y + 8, { size: 10, weight: 800, align: 'center', color: usable ? PALETTE.goldDeep : PALETTE.faint });
    text(ctx, ab.description, x + 26, y + 24, { size: 9.5, color: PALETTE.muted });
    y += rowH;
  });

  // The strike preview: the headline HIT with its breakdown, then DMG and KILL.
  y += 4;
  heading(ctx, 'STRIKE', x, y, w);
  y += 16;
  const preview = ui.preview;
  if (!preview) {
    text(ctx, 'Choose an order, then a target.', x, y + 8, { size: 12, color: PALETTE.faint });
    drawField(ctx, battle, x, y + 30, w, r.y + r.h - 16);
    return;
  }
  const target = battle.units.find((u) => u.id === preview.targetId);
  text(ctx, `→ ${target ? target.name : 'target'}`, x, y, { size: 12, weight: 800, color: PALETTE.muted });
  if (preview.combo) {
    const label = `COMBO · ${preview.combo.toUpperCase()}`;
    const cw = measure(ctx, label, { size: 9, weight: 700 }) + 12;
    chip(ctx, label, x + w - cw, y - 11, { fill: PALETTE.mark, color: '#fff', size: 9 });
  }
  y += 34;
  const big = Math.round(preview.hit);
  text(ctx, `${big}%`, x, y + 18, { size: 30, weight: 800, family: FONT.title, color: hitColor(preview.hit) });
  text(ctx, 'HIT', x + measure(ctx, `${big}%`, { size: 30, weight: 800, family: FONT.title }) + 6, y + 18, { size: 10, weight: 800, color: PALETTE.muted });
  if (preview.kind === 'attack') {
    text(ctx, `DMG ${preview.dmgMin}–${preview.dmgMax}`, x + w, y + 4, { size: 13, weight: 800, align: 'right', color: PALETTE.ink });
    text(ctx, `KILL ${Math.round(preview.kill)}%`, x + w, y + 20, { size: 13, weight: 800, align: 'right', color: preview.kill >= 50 ? PALETTE.kill : PALETTE.muted });
  } else {
    text(ctx, preview.label ?? '', x + w, y + 10, { size: 12, weight: 800, align: 'right', color: PALETTE.hit });
  }
  y += 36;
  for (const term of preview.terms) {
    if (term.value === 0) continue;
    text(ctx, term.label, x, y, { size: 10.5, color: PALETTE.muted });
    text(ctx, `${term.value > 0 ? '+' : ''}${term.value}`, x + w, y, { size: 10.5, weight: 800, align: 'right', color: term.value > 0 ? PALETTE.hit : PALETTE.kill });
    y += 15;
  }
  line(ctx, x, y - 4, x + w, y - 4, PALETTE.paperEdge, 1);
  text(ctx, `Base ${preview.base}`, x, y + 8, { size: 10.5, color: PALETTE.muted });
  text(ctx, `= ${big}%`, x + w, y + 8, { size: 10.5, weight: 800, align: 'right', color: hitColor(preview.hit) });
  drawField(ctx, battle, x, y + 30, w, r.y + r.h - 16);
}

/** The living units, small, anchored to the bottom of the panel: who is still on the field. */
function drawField(ctx, battle, x, y, w, bottom) {
  const living = battle.units.filter((u) => !u.dead);
  const rowH = 17;
  const top = bottom - 20 - living.length * rowH;
  if (top < y + 10) return;
  line(ctx, x, top - 12, x + w, top - 12, PALETTE.paperEdge, 1);
  text(ctx, 'ON THE FIELD', x, top - 2, { size: 9.5, weight: 800, color: PALETTE.muted });
  let ly = top + 14;
  for (const u of living) {
    const pal = sidePalette(u);
    circle(ctx, x + 4, ly - 3, 3.5, pal.main);
    text(ctx, u.name, x + 13, ly, { size: 10, weight: u.id === battle.activeId ? 800 : 600, color: PALETTE.ink });
    bar(ctx, x + w - 110, ly - 7, 66, 5, u.hp / u.maxHp, hpColor(u.hp / u.maxHp));
    text(ctx, `${u.hp}`, x + w, ly, { size: 9.5, weight: 800, align: 'right', color: PALETTE.muted });
    ly += rowH;
  }
}

function hitColor(hit) {
  if (hit >= 85) return PALETTE.hit;
  if (hit >= 60) return PALETTE.goldDeep;
  return PALETTE.kill;
}

function canPay(unit, ability) {
  if (unit.ap < ability.cost) return false;
  if (unit.side === 'enemy') return true;
  return true;
}

/** The telegraph plaque over the board: what the boss will do next and to whom. */
export function drawTelegraph(ctx, battle, board) {
  const boss = battle.units.find((u) => u.boss && !u.dead && u.intent);
  if (!boss) return;
  const ability = abilityOf(boss.intent.abilityId);
  const target = battle.units.find((u) => u.id === boss.intent.targetId);
  if (!ability) return;
  const w = 330;
  const x = board.x + board.w / 2 - w / 2;
  const y = board.y - 54;
  rect(ctx, x, y, w, 38, 'rgba(74, 22, 90, 0.92)', 8);
  polygon(ctx, [{ x: x + 18, y: y + 11 }, { x: x + 26, y: y + 19 }, { x: x + 18, y: y + 27 }, { x: x + 10, y: y + 19 }], PALETTE.bossLight);
  circle(ctx, x + 18, y + 19, 3, '#4a165a');
  text(ctx, 'TELEGRAPH', x + 36, y + 14, { size: 9, weight: 800, color: PALETTE.bossLight });
  text(ctx, `${boss.name}: ${ability.name}`, x + 36, y + 28, { size: 13, weight: 800, color: '#fff' });
  text(ctx, target ? `→ ${target.name}` : '→ the party', x + w - 10, y + 28, { size: 11, weight: 700, align: 'right', color: PALETTE.goldLight });
  // The ember line is part of every plan: say where it will be next round.
  if (battle.fire && battle.fire.col > FIRE.minCol) {
    const next = battle.fire.col - 1;
    const onTile = battle.units.filter((u) => !u.dead && u.x === next);
    const who = onTile.map((u) => u.name).join(', ');
    const label = who ? `EMBER → COL ${next + 1}: ${who}` : `EMBER → COL ${next + 1}`;
    text(ctx, label, x + w, y + 50, { size: 9.5, weight: 800, align: 'right', color: PALETTE.burn });
  }
}

/** The latest battle event under the board: what the ember and the orders just did. */
export function drawBattleLog(ctx, battle, board) {
  const line = battle.log?.at(-1);
  if (!line) return;
  const w = 330;
  const x = board.x + board.w / 2 - w / 2;
  const y = board.y + board.h - 36;
  rect(ctx, x, y, w, 22, 'rgba(251, 245, 232, 0.82)', 6);
  text(ctx, line.length > 46 ? `${line.slice(0, 45)}…` : line, x + 10, y + 15, { size: 10.5, weight: 600, color: PALETTE.ink });
}

/** The footer: ten real content counts, and where you are. */
export function drawFooter(ctx, state) {
  const r = LAYOUT.footer;
  rect(ctx, 0, r.y, VIEW.width, r.h, 'rgba(43, 37, 33, 0.92)');
  const c = state.counts ?? { classes: 14, skills: 56, bossSkills: 36, telegraphOrders: 28, bosses: 10, maps: 24, kinds: 20, sharedSkills: 24, chapters: 10, warBands: 4 };
  const counts = [
    `${c.classes} CLASSES`,
    `${c.skills} SKILLS`,
    `${c.bossSkills} BOSS SKILLS`,
    `${c.telegraphOrders} TELEGRAPH ORDERS`,
    `${c.bosses} BOSSES`,
    `${c.maps} MAPS`,
    `${c.kinds} SKILL KINDS`,
    `${c.sharedSkills} SHARED SKILLS`,
    `${c.chapters} CHAPTERS`,
    `${c.warBands} WAR BANDS`,
  ].join(' · ');
  text(ctx, counts, 20, r.y + 26, {
    size: 10.5,
    weight: 800,
    color: PALETTE.goldLight,
  });
  const tip = state.tip ?? '1–4 orders · Enter choose · T end turn · Esc back · M menu';
  text(ctx, tip, 20, r.y + 46, { size: 10.5, color: 'rgba(251, 245, 232, 0.65)' });
  if (state.mission) {
    const progress = `CHAPTER ${state.mission.chapter}/10 · MAP ${state.missionIndex + 1}/${c.maps}`;
    text(ctx, progress, VIEW.width - 20, r.y + 26, { size: 11, weight: 800, align: 'right', color: PALETTE.goldLight });
  }
  if (state.seed !== undefined) {
    text(ctx, `SEED ${state.seed}`, VIEW.width - 20, r.y + 46, { size: 10.5, align: 'right', color: 'rgba(251, 245, 232, 0.65)' });
  }
}

/** Floating combat text ({ text, x, y, color, t } in tile space). */
export function drawFloating(ctx, battle, board) {
  for (const f of battle.floating ?? []) {
    if (f.t <= 0) continue;
    const c = tileCenter(board, battle, f.x, f.y);
    const rise = (1 - f.t) * 26;
    text(ctx, f.text, c.x, c.y - 40 - rise, {
      size: f.size ?? 15,
      weight: 800,
      align: 'center',
      color: f.color,
      alpha: Math.min(1, f.t * 2),
    });
  }
}

/** The battle screen: the board surrounded by the HUD. */
export function drawBattleScreen(ctx, state, ui) {
  backdrop(ctx);
  drawTopBar(ctx, state);
  drawRail(ctx, state);
  const area = { x: LAYOUT.board.x, y: LAYOUT.board.y + 40, w: LAYOUT.board.w, h: LAYOUT.board.h - 60 };
  const board = boardGeometry(state.battle, area);
  drawBoard(ctx, state.battle, board, {
    selectedId: ui.selectedId,
    activeId: state.battle.activeId,
    targetId: ui.preview?.targetId,
    highlights: ui.highlights,
  });
  drawTelegraph(ctx, state.battle, board);
  drawFloating(ctx, state.battle, board);
  drawBattleLog(ctx, state.battle, board);
  drawPanel(ctx, state, ui);
  drawFooter(ctx, state);
  if (state.battle.phase === 'enemy') {
    const x = LAYOUT.board.x + LAYOUT.board.w / 2;
    text(ctx, 'The enemy is moving…', x, LAYOUT.board.y + 26, { size: 12, weight: 700, align: 'center', color: PALETTE.enemy });
  }
  if (state.toast) {
    const w = measure(ctx, state.toast, { size: 13, weight: 800 }) + 28;
    const x = LAYOUT.board.x + LAYOUT.board.w / 2 - w / 2;
    const y = LAYOUT.board.y + LAYOUT.board.h - 34;
    rect(ctx, x, y, w, 26, 'rgba(43, 37, 33, 0.9)', 6);
    text(ctx, state.toast, x + w / 2, y + 17, { size: 13, weight: 800, align: 'center', color: PALETTE.goldLight });
  }
}

// ---------------------------------------------------------------------------------------------
// screens
// ---------------------------------------------------------------------------------------------

/** The title screen: the name, the promise, the roster strip, and how to start. */
export function drawTitle(ctx, state) {
  backdrop(ctx);
  // A decorative board behind the title.
  const deco = state.deco;
  if (deco) {
    ctx.save();
    ctx.globalAlpha = 0.5;
    const area = { x: 80, y: 240, w: 1120, h: 420 };
    const board = boardGeometry(deco, area);
    drawBoard(ctx, deco, board, {});
    ctx.restore();
  }
  rect(ctx, 0, 0, VIEW.width, 210, 'rgba(251, 245, 232, 0.82)');
  line(ctx, 0, 210, VIEW.width, 210, PALETTE.paperEdge, 1.5);
  text(ctx, 'EMBERWATCH', VIEW.width / 2, 92, { size: 62, weight: 800, align: 'center', family: FONT.title });
  text(ctx, 'TACTICS', VIEW.width / 2, 134, { size: 26, weight: 400, align: 'center', family: FONT.title, color: PALETTE.goldDeep });
  text(ctx, 'A turn-based tactics campaign on a sunlit terrace', VIEW.width / 2, 166, { size: 14, align: 'center', color: PALETTE.muted });
  text(ctx, '14 classes · 56 skills · 24 maps · 10 bosses', VIEW.width / 2, 188, { size: 11, weight: 800, align: 'center', color: PALETTE.goldDeep });

  // The roster strip: one token per class.
  const classes = state.classes ?? [];
  const n = classes.length || 1;
  const spacing = Math.min(70, 1000 / n);
  const startX = VIEW.width / 2 - ((n - 1) * spacing) / 2;
  classes.forEach((cls, i) => {
    const cx = startX + i * spacing;
    circle(ctx, cx, 236, 13, PALETTE.paper, PALETTE.paperEdge, 1.5);
    circle(ctx, cx, 236, 8, i % 2 === 0 ? PALETTE.player : PALETTE.enemy);
    circle(ctx, cx, 233, 4, '#f0d6b2');
  });

  button(ctx, 'Press Enter to March', VIEW.width / 2 - 130, 285, 260, 46, { primary: true, hot: true, size: 15 });
  text(ctx, 'Enter: begin · C: continue · H: how to play', VIEW.width / 2, 356, { size: 12, align: 'center', color: PALETTE.muted });
  if (state.progressCleared > 0) {
    text(ctx, `${state.progressCleared} of 24 maps cleared`, VIEW.width / 2, 378, { size: 12, weight: 700, align: 'center', color: PALETTE.goldDeep });
  }
  drawFooter(ctx, state);
}

/** The width of one mission node in the atlas: drawn and clicked with the same number. */
export function atlasNodeWidth(sheetW, count) {
  const gap = 8;
  return Math.min(148, Math.floor((sheetW - 300 - 24 - gap * (count - 1)) / count));
}

/** The campaign atlas: 10 chapter rows with their mission nodes. */
export function drawAtlas(ctx, state) {
  backdrop(ctx);
  drawTopBar(ctx, { ...state, mission: null });
  const sheet = { x: 24, y: LAYOUT.top.h + 12, w: state.camp ? 840 : 1232, h: 560 };
  paper(ctx, sheet.x, sheet.y, sheet.w, sheet.h, { radius: 14 });
  text(ctx, 'THE LONG ROAD TO EMBERWATCH', sheet.x + 24, sheet.y + 34, { size: 18, weight: 800, family: FONT.title });
  text(ctx, '24 maps · 10 chapters · one boss at the end of each', sheet.x + 24, sheet.y + 54, { size: 11, color: PALETTE.muted });

  const missions = state.missions ?? [];
  const rowH = 42;
  let y = sheet.y + 74;
  for (let chapter = 1; chapter <= 10; chapter += 1) {
    const inChapter = missions.filter((m) => m.chapter === chapter);
    text(ctx, `${chapter}`, sheet.x + 40, y + 18, { size: 16, weight: 800, align: 'right', family: FONT.title, color: PALETTE.goldDeep });
    text(ctx, truncate(ctx, state.chapterNames?.[chapter - 1] ?? '', 240, { size: 12, weight: 700 }), sheet.x + 50, y + 18, { size: 12, weight: 700, color: PALETTE.ink });
    let nx = sheet.x + 300;
    const gap = 8;
    const nodeW = atlasNodeWidth(sheet.w, inChapter.length);
    for (const m of inChapter) {

      const node = state.nodes?.[m.id] ?? { status: 'locked' };
      const cleared = node.status === 'cleared';
      const current = node.status === 'current';
      const fill = cleared ? PALETTE.player : current ? PALETTE.gold : PALETTE.paperDeep;
      const edge = cleared ? PALETTE.playerDeep : current ? PALETTE.goldDeep : PALETTE.paperEdge;
      rect(ctx, nx, y + 2, nodeW, 28, fill, 6);
      ctx.save();
      roundRectPath(ctx, nx, y + 2, nodeW, 28, 6);
      ctx.strokeStyle = edge;
      ctx.lineWidth = current ? 2.4 : 1;
      ctx.stroke();
      ctx.restore();
      text(ctx, m.boss ? '◆ ' : '', nx + 8, y + 21, { size: 10, weight: 800, color: cleared || current ? '#fff' : PALETTE.faint });
      text(ctx, truncate(ctx, m.name, nodeW - (m.boss ? 26 : 16), { size: 10.5, weight: 700 }), nx + (m.boss ? 18 : 8), y + 21, {
        size: 10.5,
        weight: 700,
        color: cleared || current ? '#fff' : PALETTE.faint,
      });
      nx += nodeW + gap;
    }
    y += rowH;
    if (chapter < 10) line(ctx, sheet.x + 24, y - 6, sheet.x + sheet.w - 24, y - 6, 'rgba(217, 201, 166, 0.55)', 1);
  }
  if (state.camp) drawCamp(ctx, state);
  drawFooter(ctx, state);
}

function truncate(ctx, str, width, o) {
  if (measure(ctx, str, o) <= width) return str;
  let cut = str;
  while (cut.length > 1 && measure(ctx, `${cut}…`, o) > width) cut = cut.slice(0, -1);
  return `${cut}…`;
}

/** The camp draft panel: the chosen party, the class roster, the intel, and the march button. */
export function drawCamp(ctx, state) {
  const camp = state.camp;
  const x = 876;
  const y = LAYOUT.top.h + 12;
  const w = 380;
  const h = 560;
  paper(ctx, x, y, w, h, { radius: 14 });
  const pad = 18;
  const ix = x + pad;
  const iw = w - pad * 2;
  text(ctx, 'CAMP', ix, y + 30, { size: 10, weight: 800, color: PALETTE.muted });
  text(ctx, camp.mission.name, ix, y + 52, { size: 18, weight: 800, family: FONT.title });
  text(ctx, `Chapter ${camp.mission.chapter} · ${state.chapterNames?.[camp.mission.chapter - 1] ?? ''}`, ix, y + 70, { size: 10.5, weight: 700, color: PALETTE.goldDeep });
  // The click targets are recorded as they are drawn, so a click always lands where the eye sees.
  const boxes = { party: [], roster: [], march: { x: ix, y: y + h - 56, w: iw, h: 38 } };
  let ly = y + 88;
  ly += wrapText(ctx, camp.mission.brief, ix, ly, iw, 14, { size: 11.5, color: PALETTE.muted }) * 14;

  // The party slots.
  ly += 12;
  heading(ctx, `YOUR PARTY · ${camp.chosen.length}/${camp.mission.slots}`, ix, ly, iw);
  ly += 14;
  for (let i = 0; i < camp.mission.slots; i += 1) {
    const id = camp.chosen[i];
    const cls = id ? camp.classes.find((c) => c.id === id) : null;
    rect(ctx, ix, ly, iw, 28, cls ? 'rgba(31, 127, 140, 0.12)' : PALETTE.paperShade, 6);
    text(ctx, `${i + 1}`, ix + 9, ly + 19, { size: 11, weight: 800, color: PALETTE.muted });
    text(ctx, cls ? cls.name : 'empty slot', ix + 26, ly + 19, { size: 12, weight: 700, color: cls ? PALETTE.ink : PALETTE.faint });
    if (cls) text(ctx, cls.role, ix + iw - 9, ly + 19, { size: 10, weight: 700, align: 'right', color: PALETTE.muted });
    boxes.party.push({ index: i, x: ix, y: ly, w: iw, h: 28 });
    ly += 32;
  }

  // The class roster.
  ly += 10;
  heading(ctx, 'DRAFT FROM 14 CLASSES', ix, ly, iw);
  ly += 12;
  const colW = (iw - 8) / 2;
  camp.classes.forEach((cls, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const cx = ix + col * (colW + 8);
    const cy = ly + row * 27;
    boxes.roster.push({ id: cls.id, x: cx, y: cy, w: colW, h: 23 });
    const chosen = camp.chosen.includes(cls.id);
    const hovered = camp.hoverClass === cls.id;
    if (chosen) rect(ctx, cx, cy, colW, 23, PALETTE.player, 5);
    else if (hovered) rect(ctx, cx, cy, colW, 23, PALETTE.paperShade, 5);
    else rect(ctx, cx, cy, colW, 23, 'rgba(240, 230, 209, 0.5)', 5);
    text(ctx, cls.name, cx + 8, cy + 16, { size: 11, weight: 700, color: chosen ? '#fff' : PALETTE.ink });
    text(ctx, String(cls.hp), cx + colW - 8, cy + 16, { size: 9, weight: 800, align: 'right', color: chosen ? PALETTE.playerLight : PALETTE.muted });
  });
  ly += Math.ceil(camp.classes.length / 2) * 27 + 8;

  // Enemy intel.
  heading(ctx, 'INTEL', ix, ly, iw);
  ly += 14;
  const counts = new Map();
  for (const e of camp.mission.enemies) counts.set(e.classId, (counts.get(e.classId) ?? 0) + 1);
  const intel = [...counts.entries()].map(([id, n]) => `${camp.enemyNames?.[id] ?? id} ×${n}`).join(' · ');
  ly += wrapText(ctx, intel, ix, ly + 4, iw, 14, { size: 11, color: PALETTE.muted }) * 14;

  button(ctx, 'To Battle', ix, y + h - 56, iw, 38, {
    primary: camp.chosen.length === camp.mission.slots,
    hot: camp.hoverMarch === true,
    disabled: camp.chosen.length !== camp.mission.slots,
  });
  camp.boxes = boxes;
}

/** The victory ledger: the exact numbers of the battle just fought. */
export function drawLedger(ctx, state) {
  backdrop(ctx);
  const ledger = state.ledger;
  const x = 240;
  const y = 62;
  const w = 800;
  const h = 596;
  paper(ctx, x, y, w, h, { radius: 16 });
  // A double rule and a seal.
  line(ctx, x + 30, y + 92, x + w - 30, y + 92, PALETTE.goldDeep, 2);
  line(ctx, x + 30, y + 96, x + w - 30, y + 96, PALETTE.goldDeep, 1);
  circle(ctx, x + w - 74, y + 60, 26, PALETTE.goldLight, PALETTE.goldDeep, 2);
  circle(ctx, x + w - 74, y + 60, 18, null, PALETTE.goldDeep, 1);
  text(ctx, ledger.won ? 'VICTORY' : 'DEFEAT', x + w / 2, y + 52, { size: 30, weight: 800, align: 'center', family: FONT.title, color: ledger.won ? PALETTE.ink : PALETTE.kill });
  text(ctx, ledger.mission.name, x + w / 2, y + 78, { size: 14, align: 'center', color: PALETTE.muted });
  text(ctx, `Chapter ${ledger.mission.chapter} · ${state.chapterNames?.[ledger.mission.chapter - 1] ?? ''}`, x + w / 2, y + 118, { size: 11, weight: 700, align: 'center', color: PALETTE.goldDeep });

  const rows = ledger.rows;
  const rowH = Math.min(32, Math.floor((h - 260) / Math.max(rows.length, 1)));
  let ry = y + 144;
  rows.forEach(([label, value], i) => {
    if (i % 2 === 0) rect(ctx, x + 40, ry - 18, w - 80, rowH - 4, 'rgba(240, 230, 209, 0.45)', 5);
    text(ctx, label, x + 56, ry, { size: 13, weight: 700, color: PALETTE.ink });
    text(ctx, value, x + w - 56, ry, { size: 13, weight: 800, align: 'right', color: PALETTE.ink });
    ry += rowH;
  });

  ry += 16;
  line(ctx, x + 40, ry - 18, x + w - 40, ry - 18, PALETTE.paperEdge, 1);
  wrapText(ctx, ledger.mission.reward, x + 56, ry, w - 120, 18, { size: 12, color: PALETTE.muted, family: FONT.title });

  if (ledger.won) {
    button(ctx, ledger.hasNext ? 'Continue the Campaign' : 'Return to the Atlas', x + w / 2 - 130, y + h - 60, 260, 40, { primary: true, hot: true });
  } else {
    button(ctx, 'Try Again', x + w / 2 - 130, y + h - 60, 260, 40, { primary: true, hot: true });
  }
  drawFooter(ctx, state);
}

/** The help sheet: the rules in one page. */
export function drawHelp(ctx, state) {
  backdrop(ctx);
  const x = 210;
  const y = 48;
  const w = 860;
  const h = 624;
  paper(ctx, x, y, w, h, { radius: 16 });
  text(ctx, 'HOW TO PLAY', x + 36, y + 46, { size: 24, weight: 800, family: FONT.title });
  text(ctx, 'A turn-based tactics campaign: 24 maps, 10 chapters, one boss at the end of each.', x + 36, y + 70, { size: 12, color: PALETTE.muted });
  const lines = [
    ['Each turn you get 2 action points (a boss gets 3).', 'Moving costs 1 AP, once a turn. Each order has its own AP price in the panel.'],
    ['The board is read like a map.', 'Diamonds are tiles. Forests and ruins lower hit chance; hills raise it for the attacker. Water and walls cannot be crossed.'],
    ['HIT is not a guess.', 'The panel shows the exact number and every term that made it: base, cover, marks, flanks. DMG is the damage range, KILL the chance the target falls.'],
    ['The boss tells you first.', 'A boss telegraphs its next order above the board. Read it and step out of the way.'],
    ['The ember line advances.', 'Every round the burning front sweeps one column toward the party. Stand on it and you take ember damage and catch fire, on either side.'],
    ['Morale moves the odds.', 'Land hits and kills to raise your side\u2019s morale; misses and losses lower it. High morale adds to HIT, low morale takes it away.'],
    ['Combos pay.', 'A marked or burning target takes +10 HIT and +4 damage from any order. A flanked shot never reads below 90.'],
    ['Terrain is drawn, not written.', 'Each tile is a terraced prism lifted by its own height, sorted back to front, and every unit is a drawn token with a weapon for its trade.'],
    ['14 classes, 56 skills.', 'Each class brings four skills to the battle. Draft any of them at the camp before a mission.'],
  ];
  let ly = y + 108;
  for (const [head, body] of lines) {
    circle(ctx, x + 44, ly - 4, 3.5, PALETTE.gold);
    text(ctx, head, x + 58, ly, { size: 14, weight: 800 });
    ly += 18;
    ly += wrapText(ctx, body, x + 58, ly + 2, w - 120, 16, { size: 12, color: PALETTE.muted }) * 16;
    ly += 14;
  }
  button(ctx, 'Back', x + w / 2 - 70, y + h - 72, 140, 38, { primary: true, hot: true });
  drawFooter(ctx, state);
}
