// Drawing only: the battle state and the UI's transient selection in, pixels out. It owns the
// canvas scaling (a fixed 1280x720 logical view fitted to the window), and paints the board,
// terrain, overlays (movement, targets, path, hover), units with hp bars and status marks, the
// initiative strip, the side panel (unit sheet, abilities, preview, log), and the overlays for
// the intro, victory and defeat. It also reports where the panel's buttons are.

import { BOARD, FONT, FOOTER, PALETTE, PANEL, TILE, TOPBAR, VIEW } from './config.js';
import { ABILITIES } from './units.js';
import { distance, terrainAt } from './board.js';
import { PHASE, activeUnit, alive } from './battle.js';

/** Terrain colours and a one-letter glyph, drawn flat so the board stays readable. */
const TERRAIN = {
  plain: { fill: '#232b34', glyph: '' },
  forest: { fill: '#1f3526', glyph: '⌂' },
  hill: { fill: '#3a3324', glyph: '⌃' },
  ruins: { fill: '#332c3a', glyph: '▦' },
  water: { fill: '#1b2c44', glyph: '≈' },
  wall: { fill: '#0c0f14', glyph: '#' },
};

/** The panel's clickable rows, in panel-local y: three ability rows and the end-turn button. */
const ABILITY_TOP = 232;
const ABILITY_ROW = 46;
const END_TURN = { x: PANEL.x + 16, y: PANEL.y + PANEL.h - 52, w: PANEL.w - 32, h: 38 };

export const SCREEN = { TITLE: 'title', BATTLE: 'battle', RESULT: 'result' };

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight, family) {
    const key = `${size}|${weight ?? 400}|${family ?? FONT.body}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ?? 400} ${size}px ${family ?? FONT.body}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function panelBox(x, y, w, h, fill, edge) {
    context.fillStyle = edge;
    context.fillRect(x, y, w, h);
    context.fillStyle = fill;
    context.fillRect(x + 1, y + 1, w - 2, h - 2);
  }

  /** The tile rectangle in logical pixels. */
  function tileRect(x, y) {
    return { x: BOARD.x + x * TILE, y: BOARD.y + y * TILE, w: TILE, h: TILE };
  }

  function drawBackdrop() {
    const gradient = context.createRadialGradient(VIEW.width / 2, VIEW.height / 2, 120, VIEW.width / 2, VIEW.height / 2, 900);
    gradient.addColorStop(0, PALETTE.backdropGlow);
    gradient.addColorStop(1, PALETTE.backdrop);
    context.fillStyle = gradient;
    context.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  function drawBoard(battle) {
    for (const tile of battle.board.tiles) {
      const rect = tileRect(tile.x, tile.y);
      const look = TERRAIN[tile.kind] ?? TERRAIN.plain;
      context.fillStyle = look.fill;
      context.fillRect(rect.x, rect.y, rect.w, rect.h);
      // A light texture: dithered dots for plain, strokes for the rest, cheap and flat.
      if (tile.kind === 'plain') {
        context.fillStyle = 'rgba(255,255,255,0.02)';
        context.fillRect(rect.x + 8, rect.y + 8, 4, 4);
        context.fillRect(rect.x + rect.w - 14, rect.y + rect.h - 14, 4, 4);
      } else if (look.glyph !== '') {
        text(look.glyph, rect.x + rect.w / 2, rect.y + rect.h / 2 + 8, 22, 'rgba(255,255,255,0.10)', 'center');
      }
      context.strokeStyle = (tile.x + tile.y) % 2 === 0 ? PALETTE.grid : PALETTE.gridStrong;
      context.lineWidth = 1;
      context.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);
    }
  }

  /** A filled overlay on one tile, with an edge when `edge` is set. */
  function tileOverlay(x, y, fill, edge) {
    const rect = tileRect(x, y);
    context.fillStyle = fill;
    context.fillRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2);
    if (edge !== null) {
      context.strokeStyle = edge;
      context.lineWidth = 1.5;
      context.strokeRect(rect.x + 2.5, rect.y + 2.5, rect.w - 5, rect.h - 5);
    }
  }

  /** The overlays the UI asked for: reachable tiles, target tiles, the hovered path, the cursor. */
  function drawOverlays(ui) {
    if (ui.moveTiles !== null) {
      for (const key of ui.moveTiles) {
        const [x, y] = key.split(',').map(Number);
        tileOverlay(x, y, PALETTE.move, PALETTE.moveEdge);
      }
    }
    if (ui.targetTiles !== null) {
      for (const key of ui.targetTiles) {
        const [x, y] = key.split(',').map(Number);
        tileOverlay(x, y, PALETTE.attack, PALETTE.attackEdge);
      }
    }
    if (ui.path !== null) {
      context.fillStyle = PALETTE.path;
      for (const [x, y] of ui.path) {
        const rect = tileRect(x, y);
        context.beginPath();
        context.arc(rect.x + rect.w / 2, rect.y + rect.h / 2, 4, 0, Math.PI * 2);
        context.fill();
      }
    }
    if (ui.cursor !== null) {
      const rect = tileRect(ui.cursor.x, ui.cursor.y);
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 2;
      context.strokeRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2);
    }
  }

  /** One unit: a class-coloured disc with its initial, an hp bar, and its status marks. */
  function drawUnit(unit, isActive) {
    const rect = tileRect(unit.x, unit.y);
    const cx = rect.x + rect.w / 2;
    const cy = rect.y + rect.h / 2;
    const player = unit.side === 'player';
    const radius = 18;
    context.beginPath();
    context.arc(cx, cy - 2, radius, 0, Math.PI * 2);
    context.fillStyle = player ? PALETTE.playerDeep : PALETTE.enemyDeep;
    context.fill();
    context.lineWidth = isActive ? 3 : 1.5;
    context.strokeStyle = isActive ? PALETTE.gold : player ? PALETTE.player : PALETTE.enemy;
    context.stroke();
    text(unit.name[0], cx, cy + 6, 20, player ? PALETTE.player : PALETTE.enemy, 'center', 700);
    // The hp bar under the disc.
    const barW = rect.w - 14;
    const ratio = unit.hp / unit.maxHp;
    context.fillStyle = PALETTE.hpBack;
    context.fillRect(rect.x + 7, rect.y + rect.h - 10, barW, 5);
    context.fillStyle = ratio > 0.6 ? PALETTE.hp : ratio > 0.3 ? PALETTE.hpMid : PALETTE.hpLow;
    context.fillRect(rect.x + 7, rect.y + rect.h - 10, Math.max(1, barW * ratio), 5);
    // Status marks, small dots in a row above the disc.
    const marks = [];
    if (unit.guarding) marks.push(PALETTE.shield);
    if (unit.marked > 0) marks.push(PALETTE.mark);
    if (unit.burnTurns > 0) marks.push(PALETTE.burn);
    if (unit.rallyTurns > 0) marks.push(PALETTE.gold);
    for (let i = 0; i < marks.length; i += 1) {
      context.beginPath();
      context.arc(rect.x + 10 + i * 9, rect.y + 8, 3.5, 0, Math.PI * 2);
      context.fillStyle = marks[i];
      context.fill();
    }
  }

  function drawInitiative(battle) {
    text('INITIATIVE', BOARD.x, TOPBAR.h - 56, 12, PALETTE.faint, 'left', 700);
    const order = battle.order;
    const start = Math.max(0, order.findIndex((id) => id === battle.activeId));
    // The active unit, then the coming ones around the order, as small class discs.
    const shown = [];
    for (let i = 0; i < order.length; i += 1) {
      const unit = battle.units.find((u) => u.id === order[(start + i) % order.length]);
      if (unit !== undefined && unit.hp > 0) shown.push(unit);
    }
    for (let i = 0; i < shown.length && i < 12; i += 1) {
      const unit = shown[i];
      const x = BOARD.x + 16 + i * 44;
      const y = TOPBAR.h - 28;
      context.beginPath();
      context.arc(x, y, 16, 0, Math.PI * 2);
      context.fillStyle = unit.side === 'player' ? PALETTE.playerDeep : PALETTE.enemyDeep;
      context.fill();
      context.lineWidth = i === 0 ? 3 : 1;
      context.strokeStyle = i === 0 ? PALETTE.gold : unit.side === 'player' ? PALETTE.player : PALETTE.enemy;
      context.stroke();
      text(unit.name[0], x, y + 6, 16, unit.side === 'player' ? PALETTE.player : PALETTE.enemy, 'center', 700);
    }
    text(`Round ${battle.round}  ·  ${battle.mission.name}`, VIEW.width - 20, TOPBAR.h - 56, 14, PALETTE.muted, 'right', 600);
    if (battle.mission.goal === 'hold') text(`Hold ${battle.mission.turns} rounds`, VIEW.width - 20, TOPBAR.h - 28, 16, PALETTE.gold, 'right', 600);
  }

  /** The right-hand panel: active unit sheet, its abilities, the preview line and the log. */
  function drawPanel(battle, ui) {
    panelBox(PANEL.x, PANEL.y, PANEL.w, PANEL.h, PALETTE.panel, PALETTE.panelEdge);
    const x = PANEL.x + 16;
    const unit = activeUnit(battle);
    if (unit === null) return;
    const player = unit.side === 'player';
    text(unit.name, x, PANEL.y + 30, 22, PALETTE.text, 'left', 700, FONT.title);
    text(`${unit.hp}/${unit.maxHp} hp  ·  armor ${unit.armor}  ·  move ${unit.move}`, x, PANEL.y + 54, 13, PALETTE.muted);
    text(player ? 'Your turn' : 'Enemy turn', PANEL.x + PANEL.w - 16, PANEL.y + 30, 13, player ? PALETTE.player : PALETTE.enemy, 'right', 700);
    // Status line.
    const statuses = [];
    if (unit.guarding) statuses.push('guarding');
    if (unit.marked > 0) statuses.push('marked');
    if (unit.burnTurns > 0) statuses.push(`burning ${unit.burnTurns}`);
    if (unit.rallyTurns > 0) statuses.push(`rallied +${unit.rally}`);
    text(statuses.length > 0 ? statuses.join(' · ') : 'ready', x, PANEL.y + 74, 12, PALETTE.faint);
    context.strokeStyle = PALETTE.panelEdge;
    context.beginPath();
    context.moveTo(x, PANEL.y + 86);
    context.lineTo(PANEL.x + PANEL.w - 16, PANEL.y + 86);
    context.stroke();

    // The abilities as rows; the selected one is boxed, unusable ones dimmed.
    text('ABILITIES', x, ABILITY_TOP - 10, 11, PALETTE.faint, 'left', 700);
    for (let i = 0; i < unit.abilities.length; i += 1) {
      const id = unit.abilities[i];
      const ability = ABILITIES[id];
      const rowY = PANEL.y + ABILITY_TOP + i * ABILITY_ROW;
      const selected = ui.abilityId === id;
      const usable = player && !unit.acted;
      if (selected) panelBox(x - 6, rowY - 20, PANEL.w - 20, ABILITY_ROW - 6, PALETTE.panelInk, PALETTE.gold);
      text(`${i + 1}  ${ability.name}`, x, rowY, 15, usable ? PALETTE.text : PALETTE.faint, 'left', 600);
      text(ability.range > 0 ? `range ${ability.range}` : '', PANEL.x + PANEL.w - 16, rowY, 12, PALETTE.faint, 'right');
      text(ability.description, x + 18, rowY + 16, 11, PALETTE.muted);
    }

    // The combat preview, when a target is hovered with an ability selected.
    let previewY = PANEL.y + ABILITY_TOP + 3 * ABILITY_ROW + 10;
    if (ui.preview !== null) {
      const p = ui.preview;
      panelBox(x - 6, previewY - 16, PANEL.w - 20, 74, PALETTE.panelInk, PALETTE.panelEdge);
      text(`Hit ${p.hit}%  ·  crit ${p.crit}%  ·  damage ${p.damage}`, x, previewY + 2, 14, PALETTE.text, 'left', 600);
      if (p.counter > 0) text(`Counter ${p.counter}% for ${p.counterDamage}`, x, previewY + 22, 12, PALETTE.hpLow);
      text(p.note ?? '', x, previewY + 40, 11, PALETTE.muted);
      previewY += 82;
    }

    // The log: the last lines that fit.
    const logTop = previewY + 6;
    const logBottom = END_TURN.y - 14;
    text('LOG', x, logTop, 11, PALETTE.faint, 'left', 700);
    const lines = battle.log.slice(-Math.max(1, Math.floor((logBottom - logTop - 12) / 15)));
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const color = line.tone === 'good' ? PALETTE.hp : line.tone === 'bad' ? PALETTE.hpLow : line.tone === 'miss' ? PALETTE.miss : line.tone === 'burn' ? PALETTE.burn : PALETTE.muted;
      text(line.text, x, logTop + 18 + i * 15, 11.5, color);
    }

    // The end-turn button.
    const canEnd = player && !battle.phase.includes('won') && !battle.phase.includes('lost');
    panelBox(END_TURN.x, END_TURN.y, END_TURN.w, END_TURN.h, canEnd ? '#243040' : PALETTE.panelInk, canEnd ? PALETTE.gold : PALETTE.panelEdge);
    text('End turn  [T]', END_TURN.x + END_TURN.w / 2, END_TURN.y + 24, 15, canEnd ? PALETTE.text : PALETTE.faint, 'center', 700);
  }

  function drawFooter(battle, ui) {
    const y = FOOTER.y + 26;
    text(ui.hint ?? 'Click a tile to move. 1-3 pick an ability. T ends the turn. H shows help.', 24, y, 14, PALETTE.muted);
    const unit = activeUnit(battle);
    if (ui.cursor !== null && battle.board !== undefined) {
      const terrain = terrainAt(battle.board, ui.cursor.x, ui.cursor.y);
      const there = alive(battle).find((u) => u.x === ui.cursor.x && u.y === ui.cursor.y);
      const label = there ? `${there.name} (${there.side}) ${there.hp}/${there.maxHp}` : terrain.name;
      text(label, VIEW.width - 24, y, 14, PALETTE.text, 'right', 600);
    } else if (unit !== null) {
      text(unit.acted ? 'No action left: end the turn' : unit.moved ? 'Moved: act or end the turn' : 'Select a tile or an ability', VIEW.width - 24, y, 14, PALETTE.faint, 'right');
    }
  }

  function drawIntro(battle) {
    context.fillStyle = 'rgba(8, 10, 14, 0.82)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    const w = 720;
    const h = 300;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2;
    panelBox(x, y, w, h, PALETTE.panel, PALETTE.goldDim);
    text(battle.mission.name, x + w / 2, y + 52, 34, PALETTE.text, 'center', 700, FONT.title);
    text(battle.mission.brief, x + w / 2, y + 86, 15, PALETTE.muted, 'center');
    for (let i = 0; i < battle.mission.intro.length; i += 1) {
      text(battle.mission.intro[i], x + w / 2, y + 130 + i * 24, 15, PALETTE.text, 'center');
    }
    text('Press Space or click to begin', x + w / 2, y + h - 44, 16, PALETTE.gold, 'center', 600);
  }

  function drawResult(battle) {
    context.fillStyle = 'rgba(8, 10, 14, 0.82)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    const w = 640;
    const h = 260;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2;
    const won = battle.result !== null && battle.result.won;
    panelBox(x, y, w, h, PALETTE.panel, won ? PALETTE.goldDim : PALETTE.enemyDeep);
    text(won ? 'Victory' : 'Defeat', x + w / 2, y + 62, 40, won ? PALETTE.gold : PALETTE.enemy, 'center', 700, FONT.title);
    text(battle.result === null ? '' : battle.result.text, x + w / 2, y + 108, 15, PALETTE.text, 'center');
    text(won ? 'Press Space or click for the next mission' : 'Press Space or click to retry', x + w / 2, y + h - 48, 16, PALETTE.gold, 'center', 600);
  }

  function drawTitle() {
    text('EMBERWATCH TACTICS', VIEW.width / 2, 300, 54, PALETTE.text, 'center', 700, FONT.title);
    text('A turn-based tactics campaign for Emberwatch', VIEW.width / 2, 344, 17, PALETTE.muted, 'center');
    text('Press Space or click to take command', VIEW.width / 2, 470, 18, PALETTE.gold, 'center', 600);
    text('Play with keyboard and mouse: click to select, 1-3 for abilities, T to end the turn, H for help.', VIEW.width / 2, 520, 13, PALETTE.faint, 'center');
  }

  /** Paint one frame. `ui` is the UI's transient state (screen, selection, overlays, hints). */
  function draw(ui, battle) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawBackdrop();
    if (ui.screen === SCREEN.TITLE) {
      drawTitle();
      return;
    }
    drawBoard(battle);
    drawOverlays(ui);
    for (const unit of battle.units) {
      if (unit.hp > 0) drawUnit(unit, unit.id === battle.activeId);
    }
    drawInitiative(battle);
    drawPanel(battle, ui);
    drawFooter(battle, ui);
    if (battle.phase === PHASE.INTRO) drawIntro(battle);
    else if (battle.phase === PHASE.WON || battle.phase === PHASE.LOST) drawResult(battle);
  }

  /** The ability row and end-turn button rectangles in logical pixels, for hit testing. */
  function layout(unit) {
    const rows = [];
    if (unit !== null) {
      for (let i = 0; i < unit.abilities.length; i += 1) {
        rows.push({ id: unit.abilities[i], x: PANEL.x + 10, y: PANEL.y + ABILITY_TOP + i * ABILITY_ROW - 20, w: PANEL.w - 28, h: ABILITY_ROW - 6 });
      }
    }
    return { rows, endTurn: END_TURN };
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, layout, view, SCREEN };
}
