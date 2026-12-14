// Campaign progress: which of the 24 missions are cleared, the best ledger per mission, the
// current mission index, and the saved party draft. Progress is kept in this browser's
// localStorage under SAVE_KEY (when storage is available), so closing the tab does not lose it.
// Nothing here draws or reads input: ui.js asks, campaign.js answers and saves.

import { SAVE_KEY } from './config.js';
import { MISSIONS } from './missions.js';

/** A fresh, empty progress record. */
export function newProgress() {
  return {
    cleared: {}, // mission id -> true
    best: {}, // mission id -> { rounds, kills, dmgDealt, dmgTaken }
    current: 0, // index of the mission to play next
    party: null, // the last drafted party (class ids), or null for the mission default
  };
}

/** Read progress from storage, or a fresh record when there is none (or storage is blocked). */
export function loadProgress() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return newProgress();
    const parsed = JSON.parse(raw);
    return { ...newProgress(), ...parsed };
  } catch {
    return newProgress();
  }
}

/** Write progress to storage; quietly does nothing when storage is unavailable. */
export function saveProgress(progress) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(progress));
  } catch {
    // A private window with storage off: the run still plays, it just is not remembered.
  }
}

/** A mission's status for the atlas: cleared, current, or locked (behind an uncleared one). */
export function missionStatus(progress, index) {
  const m = MISSIONS[index];
  if (!m) return 'locked';
  if (progress.cleared[m.id]) return 'cleared';
  if (index === progress.current) return 'current';
  return 'locked';
}

/** Mark a mission cleared, keep the better ledger, and unlock the next one. */
export function clearMission(progress, index, ledger) {
  const m = MISSIONS[index];
  if (!m) return progress;
  progress.cleared[m.id] = true;
  const prev = progress.best[m.id];
  if (!prev || ledger.rounds < prev.rounds || (ledger.rounds === prev.rounds && ledger.dmgDealt > prev.dmgDealt)) {
    progress.best[m.id] = {
      rounds: ledger.rounds,
      kills: ledger.kills,
      dmgDealt: ledger.dmgDealt,
      dmgTaken: ledger.dmgTaken,
    };
  }
  if (progress.current <= index && index + 1 < MISSIONS.length) progress.current = index + 1;
  return progress;
}

/** How many missions are cleared. */
export function clearedCount(progress) {
  return MISSIONS.filter((m) => progress.cleared[m.id]).length;
}

/** The default party of a mission, or the saved draft if it fits the mission's slots. */
export function partyFor(progress, mission) {
  if (progress.party && progress.party.length === mission.slots) return [...progress.party];
  return mission.party.map((p) => p.classId);
}
