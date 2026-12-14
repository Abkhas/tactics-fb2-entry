// The game's flow: which screen is up (title, atlas, camp, battle, ledger, help), what is
// selected, which order is chosen, where the pointer is, and what a click or a key does on each
// screen. It owns the state and calls the engine (battle.js, ai.js, campaign.js) and the painter
// (render.js); it holds no rules and draws nothing itself.

import { AI_AFTER_MOVE, AI_THINK, AP, LAYOUT, VIEW } from './config.js';
import { createBattle, endTurn, moveTiles, moveUnit, nextTurn, previewAbility, targetTiles, tickFloating, useAbility, isAreaAbility, ledgerRows, activeUnitOf } from './battle.js';
import { enemyStep } from './ai.js';
import { MISSIONS, PARTY_SPOTS, CHAPTERS } from './missions.js';
import { ABILITIES, ALL_CLASSES, BOSSES, CLASSES, ENEMY_CLASSES, abilityOf } from './units.js';
import { clearMission, clearedCount, loadProgress, missionStatus, partyFor, saveProgress } from './campaign.js';
import { drawAtlas, drawBattleScreen, drawHelp, drawLedger, drawTitle, boardGeometry, tileAtPoint, atlasNodeWidth } from './render.js';

/** The screens. */
export const SCREEN = {
  TITLE: 'title',
  ATLAS: 'atlas',
  CAMP: 'camp',
  BATTLE: 'battle',
  LEDGER: 'ledger',
  HELP: 'help',
};

/** The class order shown in the camp draft. */
const DRAFT_CLASSES = Object.values(CLASSES);

/** Create the UI: state, plus one `update(dt)` and one `draw(ctx)` per frame. */
export function createUi(seed = 7) {
  const progress = loadProgress();
  const state = {
    screen: SCREEN.TITLE,
    seed,
    missionIndex: Math.min(progress.current, MISSIONS.length - 1),
    mission: MISSIONS[Math.min(progress.current, MISSIONS.length - 1)],
    battle: null,
    camp: null,
    ledger: null,
    toast: null,
    toastT: 0,
    time: 0,
    progress,
    chapterName: CHAPTERS[MISSIONS[Math.min(progress.current, MISSIONS.length - 1)].chapter - 1],
    chapterNames: CHAPTERS,
    // Ten counts, each one measured from the data: nothing here is a label without a number.
    counts: (() => {
      const playerSkills = new Set(Object.values(CLASSES).flatMap((c) => c.abilities));
      const bossSkills = new Set(Object.values(BOSSES).flatMap((c) => c.abilities));
      return {
        classes: Object.keys(CLASSES).length,
        skills: Object.values(CLASSES).reduce((n, c) => n + c.abilities.length, 0),
        bossSkills: bossSkills.size,
        telegraphOrders: new Set(Object.values(BOSSES).flatMap((c) => c.telegraphs ?? [])).size,
        bosses: Object.values(ALL_CLASSES).filter((c) => c.boss).length,
        maps: MISSIONS.length,
        kinds: new Set(Object.values(ABILITIES).map((a) => a.kind)).size,
        sharedSkills: [...playerSkills].filter((id) => bossSkills.has(id)).length,
        chapters: CHAPTERS.length,
        warBands: Object.keys(ENEMY_CLASSES).length,
      };
    })(),
    classes: DRAFT_CLASSES,
    missions: MISSIONS,
    nodes: {},
    deco: null,
  };
  // The footer counts are the real data: 56 skills across the 14 classes.
  state.counts.skills = Object.values(CLASSES).reduce((n, c) => n + c.abilities.length, 0);

  const ui = {
    screen: state.screen,
    selectedId: null,
    orderId: null,
    preview: null,
    highlights: {},
    hoverTile: null,
    hoverButton: null,
    pointer: { x: -1, y: -1, inside: false },
    board: null,
    aiWait: 0,
    aiSteps: 0,
    buttons: [],
  };

  // A decorative battle for the title: the first mission's board, no owner.
  const decoMission = MISSIONS[0];
  state.deco = createBattle(decoMission, decoMission.party.map((p) => p.classId), 3);
  state.deco.phase = 'demo';

  function refreshNodes() {
    state.nodes = {};
    MISSIONS.forEach((m, i) => {
      state.nodes[m.id] = { status: missionStatus(progress, i) };
    });
  }
  refreshNodes();

  function toast(msg, seconds = 2.2) {
    state.toast = msg;
    state.toastT = seconds;
  }

  function openAtlas() {
    state.screen = SCREEN.ATLAS;
    state.camp = null;
    refreshNodes();
  }

  function openCamp(index) {
    const mission = MISSIONS[index];
    state.missionIndex = index;
    state.mission = mission;
    state.chapterName = CHAPTERS[mission.chapter - 1];
    const chosen = partyFor(progress, mission);
    state.camp = {
      mission,
      classes: DRAFT_CLASSES,
      chosen,
      hoverClass: null,
      hoverMarch: false,
      enemyNames: Object.fromEntries(
        [...new Set(mission.enemies.map((e) => e.classId))].map((id) => [id, ALL_CLASSES[id]?.name ?? id]),
      ),
    };
    state.screen = SCREEN.CAMP;
  }

  function startBattle() {
    const mission = state.camp.mission;
    progress.party = [...state.camp.chosen];
    saveProgress(progress);
    state.battle = createBattle(mission, state.camp.chosen, seed + state.missionIndex * 13);
    state.ledger = null;
    state.screen = SCREEN.BATTLE;
    ui.selectedId = null;
    ui.orderId = null;
    ui.preview = null;
    ui.highlights = {};
    ui.aiWait = 0;
    selectActive();
  }

  /** Select the active player unit, if it is the player's turn. */
  function selectActive() {
    const b = state.battle;
    if (!b || b.phase !== 'player') return;
    const u = activeUnitOf(b);
    if (u && u.side === 'player') {
      ui.selectedId = u.id;
      ui.orderId = null;
      ui.preview = null;
      ui.highlights = {};
    }
  }

  function finishBattle() {
    const b = state.battle;
    if (!b || b.phase !== 'over' || state.ledger) return;
    const won = b.outcome === 'won';
    if (won) clearMission(progress, state.missionIndex, b.ledger);
    saveProgress(progress);
    refreshNodes();
    state.ledger = {
      mission: state.mission,
      won,
      rows: ledgerRows(b),
      hasNext: state.missionIndex + 1 < MISSIONS.length,
    };
    state.screen = SCREEN.LEDGER;
  }

  // -------------------------------------------------------------------------------------------
  // clicks on the three interactive screens
  // -------------------------------------------------------------------------------------------

  function inside(b, x, y) {
    return b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  }

  function clickAtlas(x, y) {
    const sheet = { x: 24, y: LAYOUT.top.h + 12, w: state.camp ? 840 : 1232, h: 560 };
    if (!inside(sheet, x, y)) return;
    // Rows: 42 px each from the sheet's top; node boxes are sized like drawAtlas sizes them.
    const row = Math.floor((y - sheet.y - 74) / 42);
    if (row < 0 || row > 9) return;
    const chapter = row + 1;
    const inChapter = MISSIONS.filter((m) => m.chapter === chapter);
    const nodeW = atlasNodeWidth(sheet.w, inChapter.length);
    for (let i = 0; i < inChapter.length; i += 1) {
      const nx = sheet.x + 300 + i * (nodeW + 8);
      if (x >= nx && x <= nx + nodeW) {
        const index = MISSIONS.indexOf(inChapter[i]);
        const status = missionStatus(progress, index);
        if (status === 'locked') {
          toast('Clear the map before this one.');
          return;
        }
        openCamp(index);
        return;
      }
    }
  }

  function clickCamp(x, y) {
    const camp = state.camp;
    const boxes = camp?.boxes;
    if (!boxes) return;
    // The party slots: click a filled one to remove it.
    for (const b of boxes.party) {
      if (!inside(b, x, y)) continue;
      if (camp.chosen[b.index]) camp.chosen.splice(b.index, 1);
      return;
    }
    // The class roster: toggle a class in or out of the party.
    for (const b of boxes.roster) {
      if (!inside(b, x, y)) continue;
      const at = camp.chosen.indexOf(b.id);
      if (at >= 0) camp.chosen.splice(at, 1);
      else if (camp.chosen.length < camp.mission.slots) camp.chosen.push(b.id);
      else toast('The party is full: remove one first.');
      return;
    }
    // The march button.
    if (inside(boxes.march, x, y) && camp.chosen.length === camp.mission.slots) startBattle();
  }

  function clickLedger(x, y) {
    const bx = 240 + 800 / 2 - 130;
    const by = 62 + 596 - 60;
    if (!inside({ x: bx, y: by, w: 260, h: 40 }, x, y)) return;
    if (state.ledger.won) {
      if (state.ledger.hasNext) openCamp(state.missionIndex + 1);
      else openAtlas();
    } else {
      openCamp(state.missionIndex);
    }
  }

  function clickTitle(x, y) {
    if (inside({ x: VIEW.width / 2 - 130, y: 285, w: 260, h: 46 }, x, y)) {
      if (progress.current === 0 && clearedCount(progress) === 0) openCamp(0);
      else openAtlas();
    }
  }

  function clickHelp(x, y) {
    if (inside({ x: 210 + 860 / 2 - 70, y: 48 + 624 - 60, w: 140, h: 38 }, x, y)) state.screen = SCREEN.ATLAS;
  }

  // -------------------------------------------------------------------------------------------
  // clicks and keys on the battle board
  // -------------------------------------------------------------------------------------------

  function boardArea() {
    return { x: LAYOUT.board.x, y: LAYOUT.board.y + 40, w: LAYOUT.board.w, h: LAYOUT.board.h - 60 };
  }

  function clickBattle(x, y) {
    const b = state.battle;
    if (!b || b.phase !== 'player') return;
    const active = activeUnitOf(b);
    if (!active) return;
    const board = boardGeometry(b, boardArea());
    const tile = tileAtPoint(board, b, x, y);
    if (!tile) return;
    const unitHere = b.units.find((u) => !u.dead && u.x === tile.x && u.y === tile.y);
    // With an order chosen, a tile in its target set resolves it.
    if (ui.orderId) {
      const ability = abilityOf(ui.orderId);
      const area = isAreaAbility(ability);
      const targets = targetTiles(b, active, ability);
      if (area && ability.target === 'enemy') {
        useAbility(b, active, ui.orderId, tile.x, tile.y);
        afterAction();
        return;
      }
      if (targets.has(`${tile.x},${tile.y}`)) {
        useAbility(b, active, ui.orderId, tile.x, tile.y);
        afterAction();
        return;
      }
      if (ability.range === 0) {
        useAbility(b, active, ui.orderId, null, null);
        afterAction();
        return;
      }
      ui.orderId = null;
      ui.preview = null;
      refreshHighlights();
      return;
    }
    // No order: a click on your own unit selects it; a click on a move tile moves it.
    if (unitHere && unitHere.side === 'player') {
      ui.selectedId = unitHere.id;
      ui.preview = null;
      refreshHighlights();
      return;
    }
    if (ui.selectedId === active.id && moveTiles(b, active).has(`${tile.x},${tile.y}`)) {
      moveUnit(b, active, tile.x, tile.y);
      afterAction();
    }
  }

  function afterAction() {
    const b = state.battle;
    ui.orderId = null;
    ui.preview = null;
    if (!b || b.phase === 'over') {
      finishBattle();
      return;
    }
    if (activeUnitOf(b)?.id !== ui.selectedId || b.phase !== 'player') {
      ui.selectedId = null;
    }
    refreshHighlights();
  }

  function refreshHighlights() {
    const b = state.battle;
    const hl = { move: new Set(), attack: new Set(), danger: new Set(), heal: new Set(), path: new Set(), hover: ui.hoverTile };
    ui.highlights = hl;
    if (!b || b.phase !== 'player') return;
    const active = activeUnitOf(b);
    if (!active || active.side !== 'player') return;
    if (ui.orderId) {
      const ability = abilityOf(ui.orderId);
      if (ability.target === 'enemy') {
        for (const key of targetTiles(b, active, ability)) hl.attack.add(key);
        if (isAreaAbility(ability)) {
          for (const u of b.units) {
            if (!u.dead && u.side !== active.side && Math.max(Math.abs(u.x - active.x), Math.abs(u.y - active.y)) <= ability.range) hl.danger.add(`${u.x},${u.y}`);
          }
        }
      } else if (ability.target === 'ally') {
        for (const key of targetTiles(b, active, ability)) hl.heal.add(key);
        if (isAreaAbility(ability)) hl.heal.add(`${active.x},${active.y}`);
      }
      if (ui.hoverTile) {
        const p = ability.target === 'enemy' ? previewAbility(b, active, ui.orderId, ui.hoverTile.x, ui.hoverTile.y) : null;
        ui.preview = p;
        const target = p ? b.units.find((u) => u.id === p.targetId) : null;
        if (target) hl.path.add(`${target.x},${target.y}`);
      }
    } else if (!active.hasMoved) {
      hl.move = moveTiles(b, active);
    }
  }

  function chooseOrder(index) {
    const b = state.battle;
    const active = activeUnitOf(b);
    if (!b || !active || b.phase !== 'player') return;
    const id = active.abilities[index];
    if (!id) return;
    const ability = abilityOf(id);
    if (active.ap < ability.cost) {
      toast(`Not enough AP for ${ability.name}.`);
      return;
    }
    if (ability.range === 0 && ability.target === 'self') {
      useAbility(b, active, id, null, null);
      afterAction();
      return;
    }
    ui.orderId = ui.orderId === id ? null : id;
    ui.preview = null;
    refreshHighlights();
  }

  // -------------------------------------------------------------------------------------------
  // the frame
  // -------------------------------------------------------------------------------------------

  function update(dt) {
    state.time += dt;
    if (state.toastT > 0) {
      state.toastT -= dt;
      if (state.toastT <= 0) state.toast = null;
    }
    const b = state.battle;
    if (b) tickFloating(b, dt);
    if (state.screen !== SCREEN.BATTLE || !b) return;
    if (b.phase === 'over') {
      finishBattle();
      return;
    }
    if (b.phase === 'enemy') {
      ui.aiWait -= dt;
      if (ui.aiWait <= 0) {
        const before = b.activeId;
        const result = enemyStep(b);
        ui.aiSteps += 1;
        ui.aiWait = result.kind === 'move' ? AI_AFTER_MOVE : AI_THINK;
        // After a unit's turn ends, the next one may be yours: select it.
        if (b.activeId !== before && b.phase === 'player') {
          selectActive();
          refreshHighlights();
        }
        if (b.phase === 'over') finishBattle();
        if (ui.aiSteps > 60) {
          // A safety valve: never let the AI loop hold the frame.
          nextTurn(b);
          ui.aiSteps = 0;
        }
      }
    }
  }

  function draw(ctx) {
    const base = { ...state, battle: state.battle };
    switch (state.screen) {
      case SCREEN.TITLE:
        drawTitle(ctx, { ...base, progressCleared: clearedCount(progress) });
        break;
      case SCREEN.ATLAS:
        drawAtlas(ctx, { ...base, nodes: state.nodes, mission: null });
        break;
      case SCREEN.CAMP:
        drawAtlas(ctx, { ...base, nodes: state.nodes, camp: state.camp });
        break;
      case SCREEN.BATTLE:
        drawBattleScreen(ctx, base, ui);
        break;
      case SCREEN.LEDGER:
        drawLedger(ctx, { ...base, ledger: state.ledger });
        break;
      case SCREEN.HELP:
        drawHelp(ctx, base);
        break;
      default:
        drawTitle(ctx, base);
    }
  }

  /** Handle one frame's input: clicks and keys. */
  function handleInput(input) {
    const pointer = input.pointer();
    ui.pointer = pointer;
    if (state.screen === SCREEN.BATTLE && state.battle) {
      const board = boardGeometry(state.battle, boardArea());
      ui.board = board;
      const tile = pointer.inside ? tileAtPoint(board, state.battle, pointer.x, pointer.y) : null;
      if (tile?.x !== ui.hoverTile?.x || tile?.y !== ui.hoverTile?.y) {
        ui.hoverTile = tile;
        refreshHighlights();
      }
    }
    for (const click of input.takeClicks()) {
      const x = click.x;
      const y = click.y;
      if (state.screen === SCREEN.TITLE) clickTitle(x, y);
      else if (state.screen === SCREEN.ATLAS) clickAtlas(x, y);
      else if (state.screen === SCREEN.CAMP) clickCamp(x, y);
      else if (state.screen === SCREEN.BATTLE) clickBattle(x, y);
      else if (state.screen === SCREEN.LEDGER) clickLedger(x, y);
      else if (state.screen === SCREEN.HELP) clickHelp(x, y);
    }
    for (const key of input.takeKeys()) {
      if (state.screen === SCREEN.TITLE) {
        if (key === 'enter') {
          if (progress.current === 0 && clearedCount(progress) === 0) openCamp(0);
          else openAtlas();
        } else if (key === 'c') openAtlas();
        else if (key === 'h') state.screen = SCREEN.HELP;
      } else if (state.screen === SCREEN.ATLAS) {
        if (key === 'enter') openCamp(state.missionIndex);
        else if (key === 'escape') state.screen = SCREEN.TITLE;
      } else if (state.screen === SCREEN.CAMP) {
        if (key === 'enter' && state.camp.chosen.length === state.camp.mission.slots) startBattle();
        else if (key === 'escape') openAtlas();
      } else if (state.screen === SCREEN.BATTLE) {
        if (key === 'escape') {
          if (ui.orderId) {
            ui.orderId = null;
            ui.preview = null;
            refreshHighlights();
          } else openAtlas();
        } else if (key === 't') {
          endTurn(state.battle);
          afterAction();
        } else if (key === 'm') {
          openAtlas();
        } else if (key >= '1' && key <= '5') {
          chooseOrder(Number(key) - 1);
        }
      } else if (state.screen === SCREEN.LEDGER) {
        if (key === 'enter') {
          if (state.ledger.won) {
            if (state.ledger.hasNext) openCamp(state.missionIndex + 1);
            else openAtlas();
          } else openCamp(state.missionIndex);
        }
      } else if (state.screen === SCREEN.HELP) {
        if (key === 'escape' || key === 'enter') state.screen = SCREEN.ATLAS;
      }
    }
  }

  return { update, draw, handleInput, state, ui };
}
