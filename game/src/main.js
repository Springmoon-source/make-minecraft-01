// Skyflip Quarry: boot. Reads ?seed= and ?shot= so a screenshot scene can be
// staged in the page, then drives the game at the browser's frame rate.

import { Game } from './game.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 11;
const shot = params.get('shot');

const game = new Game(canvas);
game.newWorld(seed);
if (shot) game.stage(shot, seed);

// The screenshot harness waits for this flag, so it is only set once a few
// real frames have been drawn.
window.__game = game;
let frames = 0;

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  game.update(dt);
  game.renderer.draw(game);
  frames++;
  if (shot && frames === 12) window.__shotReady = true;
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
