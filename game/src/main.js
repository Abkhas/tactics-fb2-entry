// The entry point: size the canvas, run the frame loop, and hand each frame to the UI.
// The canvas keeps a fixed 1280x720 logical view and is scaled to the window (letterboxed), so
// every screen lays out the same at any size. `?shot=` and `?seed=` stage a scene for the
// screenshots; nothing else here knows about the game.

import { VIEW } from './config.js';
import { createInput } from './input.js';
import { createUi } from './ui.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? 7) || 7;
const game = createUi(seed);

let scale = 1;
let offsetX = 0;
let offsetY = 0;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
  offsetX = (canvas.width - VIEW.width * scale) / 2;
  offsetY = (canvas.height - VIEW.height * scale) / 2;
}
resize();
window.addEventListener('resize', resize);

const input = createInput(canvas);
input.setView({ scale, x: offsetX, y: offsetY });

// Stage a screenshot scene (?shot=battle|preview|campaign|victory) before the first frame.
const shot = params.get('shot');
if (shot) stageShot(game, shot, seed);

const status = document.getElementById('status');

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.handleInput(input);
  game.update(dt);
  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.rect(0, 0, VIEW.width, VIEW.height);
  ctx.clip();
  game.draw(ctx);
  ctx.restore();
  const active = game.state.battle?.units.find((u) => u.id === game.state.battle.activeId);
  if (status && active) {
    status.textContent = `${game.state.screen}: ${active.name}'s turn, ${active.hp} of ${active.maxHp} health.`;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
