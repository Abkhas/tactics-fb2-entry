// The campaign's progress: which mission is next, which ones are won, and the best party carry
// over. It keeps a small record in the browser's localStorage (guarded, since storage can be off)
// and hands the UI the mission to play. No drawing.

import { SAVE_KEY } from './config.js';
import { MISSIONS } from './missions.js';

/** A fresh campaign: at the first mission, nothing won. */
export function newProgress() {
  return { stage: 0, cleared: [] };
}

/** Read the saved progress, or a fresh one when there is none or it cannot be read. */
export function loadProgress() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (raw === null) return newProgress();
    const parsed = JSON.parse(raw);
    if (typeof parsed.stage !== 'number' || !Array.isArray(parsed.cleared)) return newProgress();
    return { stage: Math.max(0, Math.min(MISSIONS.length - 1, parsed.stage)), cleared: parsed.cleared.filter((id) => typeof id === 'string') };
  } catch {
    return newProgress();
  }
}

/** Write the progress (best effort: a private window just does not keep it). */
export function saveProgress(progress) {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(progress));
  } catch {
    // Storage off: the run still plays, it just does not persist.
  }
}

/** The mission the campaign is on, and whether it is the last one. */
export function currentMission(progress) {
  const index = Math.max(0, Math.min(MISSIONS.length - 1, progress.stage));
  return { mission: MISSIONS[index], index, isLast: index === MISSIONS.length - 1 };
}

/** Record a won mission: mark it cleared and move to the next, capped at the last. */
export function clearMission(progress, mission) {
  const cleared = progress.cleared.includes(mission.id) ? progress.cleared : [...progress.cleared, mission.id];
  const stage = Math.min(MISSIONS.length - 1, MISSIONS.findIndex((m) => m.id === mission.id) + 1);
  const next = { stage, cleared };
  saveProgress(next);
  return next;
}
