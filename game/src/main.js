// Boot and the one loop: input is read every frame, the UI advances the battle in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is there.
// ?seed=N fixes the battles' rolls. ?shot=title|battle|preview|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot. This file only wires the modules together; the rules live in battle.js.

import { STEP } from './config.js';
import { createRenderer, SCREEN } from './render.js';
import { createUI } from './ui.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const game = createUI(renderer);

function announce(message) {
  status.textContent = message;
}

function runShot(name) {
  stageShot(name, game.ui, renderer);
  // Painted synchronously so a screenshot taken right after load already has the frame.
  game.draw();
  game.draw();
  window.__shotReady = true;
}

function runGame() {
  let accumulator = 0;
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    while (accumulator >= STEP) {
      game.update(STEP);
      accumulator -= STEP;
    }
    game.draw();
  }
  announce('Emberwatch Tactics. Press Space or click to take command.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

export { SCREEN };
