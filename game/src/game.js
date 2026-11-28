// Skyflip Quarry: the game itself. It owns one run (sun clock, hearts, gems,
// mined count), turns the player's actions into changes in the world and asks
// render.js to draw the lot. Gravity is a single sign this file flips.

import {
  World,
  AIR,
  BLOCKS,
  HOTBAR,
  isGem,
  TURF,
  SOIL,
  ROCK,
  BARK,
  CANOPY,
  GRIT,
} from './world.js';
import { Player } from './player.js';
import { SandSim } from './physics.js';
import { Renderer } from './render.js';
import { Sfx } from './audio.js';
import { Input } from './input.js';

export const TOTAL_TIME = 360;
export const MAX_HEARTS = 3;
export const GEM_TOTAL = 6;
const REACH = 5.6;

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.sfx = new Sfx();
    this.input = new Input(canvas);
    this.sand = new SandSim();
    this.sand.onSlide = (x, y, dir) => {
      if (Math.random() < 0.05) this.spawnDust(x, y, dir);
    };

    this.seed = 11;
    this.state = 'title';
    this.time = 0;
    this.frames = 0;
    this.particles = [];
    this.buttons = [];
    this.toast = { text: '', life: 0 };
    this.camera = { x: 60, y: 40 };
    this.shake = 0;
    this.flash = 0;
    this.timeLeft = TOTAL_TIME;
    this.gems = 0;
    this.hearts = MAX_HEARTS;
    this.mined = 0;
    this.selected = 0;
    this.gravityDir = 1;
    this.invuln = 0;
    this.mineCooldown = 0;
    this.placeCooldown = 0;
    this.resultTitle = '';
    this.started = false;

    this.newWorld(this.seed);
    this.input.onAction = (action) => this.action(action);
    this.input.onPointer = (e) => this.pointer(e);
  }

  newWorld(seed) {
    this.seed = seed >>> 0 || 11;
    this.world = new World(this.seed);
    this.player = new Player(this.world);
    this.player.fall = this.gravityDir;
    this.camera =
      this.state === 'title'
        ? { x: this.world.island.cx, y: 37 }
        : { x: this.player.cx, y: this.player.cy - 3 };
    this.particles = [];
  }

  startRun() {
    this.timeLeft = TOTAL_TIME;
    this.gems = 0;
    this.hearts = MAX_HEARTS;
    this.mined = 0;
    this.selected = 0;
    this.gravityDir = 1;
    this.shake = 0;
    this.flash = 0;
    this.invuln = 1;
    this.mineCooldown = 0;
    this.placeCooldown = 0;
    this.particles = [];
    this.toast = { text: '', life: 0 };
    this.resultTitle = '';
    this.player.reset(this.world, 1);
    this.camera = { x: this.player.cx, y: this.player.cy - 3 };
    this.state = 'play';
    this.started = true;
    this.input.pollJump();
    this.input.pollWheel();
  }

  // ---------- actions and pointer ----------

  action(action) {
    this.sfx.unlock();
    if (action === 'mute') {
      this.sfx.toggleMute();
      this.toast = { text: this.sfx.muted ? 'SOUND OFF' : 'SOUND ON', life: 1.4 };
      return;
    }
    if (this.state === 'title') {
      if (action === 'confirm' || action === 'restart') this.startRun();
      return;
    }
    if (this.state === 'win' || this.state === 'lose') {
      if (action === 'confirm' || action === 'restart') this.startRun();
      return;
    }
    if (this.state === 'paused') {
      if (action === 'pause' || action === 'confirm') this.state = 'play';
      else if (action === 'restart') this.startRun();
      return;
    }
    if (action === 'pause') {
      this.state = 'paused';
      return;
    }
    if (action === 'restart') {
      this.startRun();
      return;
    }
    if (this.state !== 'play') return;
    if (action === 'flip') this.flipGravity();
    else if (action.startsWith('slot')) this.selected = Number(action.slice(4)) - 1;
  }

  pointer(e) {
    this.sfx.unlock();
    if (e.type !== 'down') return;
    for (const b of this.buttons) {
      if (e.x >= b.x && e.x <= b.x + b.w && e.y >= b.y && e.y <= b.y + b.h) {
        this.action(b.id);
        return;
      }
    }
  }

  flipGravity() {
    this.gravityDir *= -1;
    this.player.fall = this.gravityDir;
    this.player.vy *= -0.25;
    this.player.vx *= 0.6;
    this.player.grounded = false;
    this.player.coyote = 0;
    this.shake = Math.max(this.shake, 0.2);
    this.flash = Math.max(this.flash, 0.18);
    this.sfx.flip();
    this.toast = { text: this.gravityDir < 0 ? 'GRAVITY FLIPPED: FALL UP' : 'GRAVITY FLIPPED: FALL DOWN', life: 1.8 };
    for (let i = 0; i < 16; i++) {
      this.spawnParticle(
        this.player.cx + (Math.random() - 0.5) * 1.4,
        this.player.cy + (Math.random() - 0.5) * 1.8,
        (Math.random() - 0.5) * 5,
        -this.gravityDir * (1 + Math.random() * 4),
        i % 3 === 0 ? '#ffe9a8' : '#cfd8e6',
        0.5 + Math.random() * 0.4,
        0.12 + Math.random() * 0.1,
      );
    }
  }

  // ---------- loop ----------

  update(dt) {
    this.time += dt;
    this.frames++;
    if (this.toast.life > 0) this.toast.life -= dt;
    this.shake = Math.max(0, this.shake - dt);
    this.flash = Math.max(0, this.flash - dt * 2.2);

    if (this.state === 'play') this.updatePlay(dt);
    else if (this.state !== 'title') this.updateCamera(dt);

    this.updateParticles(dt);
  }

  updatePlay(dt) {
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.endRun('lose', 'THE SUN WENT DOWN');
      return;
    }

    if (this.invuln > 0) this.invuln -= dt;

    const wheel = this.input.pollWheel();
    if (wheel) this.selected = (this.selected + (wheel > 0 ? 1 : -1) + HOTBAR.length) % HOTBAR.length;

    this.player.gravityDir = this.gravityDir;
    this.player.update(
      dt,
      {
        left: this.input.left,
        right: this.input.right,
        jump: this.input.pollJump(),
        jumpHeld: this.input.jumpHeld,
      },
      this.world,
    );
    this.player.fall = this.gravityDir;

    this.sand.update(this.world, dt, this.gravityDir);

    this.mineCooldown = Math.max(0, this.mineCooldown - dt);
    this.placeCooldown = Math.max(0, this.placeCooldown - dt);
    if (this.input.mouse.left && this.mineCooldown === 0) {
      this.tryMine();
      this.mineCooldown = 0.13;
    }
    if (this.input.mouse.right && this.placeCooldown === 0) {
      this.tryPlace();
      this.placeCooldown = 0.14;
    }

    if (this.invuln <= 0) this.checkVoid();
    this.updateCamera(dt);
  }

  updateCamera(dt) {
    const k = 1 - Math.exp(-7 * dt);
    const p = this.player;
    const tx = Math.max(0.1, Math.min(this.world.w - 0.1, p.cx));
    const ty = Math.max(0.1, Math.min(this.world.h - 0.1, p.cy + this.gravityDir * 1.1));
    this.camera.x += (tx - this.camera.x) * k;
    this.camera.y += (ty - this.camera.y) * k;
  }

  updateParticles(dt) {
    const g = this.gravityDir * 20;
    for (const p of this.particles) {
      p.life -= dt;
      p.vy += g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 0.9 * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  // ---------- the world under the cursor ----------

  aimTile() {
    const tile = this.renderer.screenToTile(this.input.mouse.x, this.input.mouse.y);
    const tx = Math.floor(tile.x);
    const ty = Math.floor(tile.y);
    const dx = tx + 0.5 - this.player.cx;
    const dy = ty + 0.5 - this.player.cy;
    return { tx, ty, inReach: dx * dx + dy * dy <= REACH * REACH };
  }

  tryMine() {
    const { tx, ty, inReach } = this.aimTile();
    if (!inReach) return;
    if (tx < 0 || tx >= this.world.w || ty < 0 || ty >= this.world.h) return;
    const id = this.world.get(tx, ty);
    if (id === AIR) return;
    this.breakBlock(tx, ty, id);
  }

  breakBlock(tx, ty, id) {
    this.world.set(tx, ty, AIR);
    this.mined++;
    this.spawnBreak(tx, ty, id);
    this.sfx.breakBlock();
    if (isGem(id)) {
      const gem = this.world.gems.find((g) => g.x === tx && g.y === ty);
      if (gem && !gem.taken) {
        gem.taken = true;
        this.gems++;
        this.sfx.pickup();
        this.shake = Math.max(this.shake, 0.18);
        this.toast = { text: `STAR-GEM ${this.gems} OF ${GEM_TOTAL}`, life: 2.2 };
        if (this.gems >= GEM_TOTAL) this.endRun('win', 'ALL SIX STAR-GEMS!');
      }
    }
  }

  tryPlace() {
    const { tx, ty, inReach } = this.aimTile();
    if (!inReach) return;
    if (tx < 0 || tx >= this.world.w || ty < 0 || ty >= this.world.h) return;
    if (this.world.get(tx, ty) !== AIR) return;
    const p = this.player;
    // Never wall the miner inside the block they are placing.
    if (tx + 1 > p.x && tx < p.x + p.w && ty + 1 > p.y && ty < p.y + p.h) return;
    const id = HOTBAR[this.selected];
    this.world.set(tx, ty, id);
    this.sfx.place();
    const block = BLOCKS[id];
    for (let i = 0; i < 5; i++) {
      this.spawnParticle(
        tx + 0.15 + Math.random() * 0.7,
        ty + 0.15 + Math.random() * 0.7,
        (Math.random() - 0.5) * 1.6,
        -Math.random() * 1.4,
        i === 0 ? block.shine : block.shade,
        0.3,
        0.08,
      );
    }
  }

  // ---------- damage and endings ----------

  checkVoid() {
    const p = this.player;
    const fellDown = p.y > this.world.h + 0.6;
    const fellUp = p.y + p.h < -1.6;
    if (!fellDown && !fellUp) return;
    this.hearts--;
    this.shake = 0.75;
    this.flash = 0.5;
    this.sfx.hurt();
    this.particles = [];
    if (this.hearts <= 0) {
      this.endRun('lose', 'OUT OF HEARTS');
      return;
    }
    this.gravityDir = 1;
    p.reset(this.world, 1);
    this.camera = { x: p.cx, y: p.cy - 3 };
    this.invuln = 1.4;
    this.toast = { text: 'THE VOID TOOK A HEART', life: 2.4 };
  }

  endRun(result, title) {
    this.state = result;
    this.resultTitle = title;
    this.player.vx = 0;
    this.player.vy = 0;
    if (result === 'win') this.sfx.win();
    else this.sfx.lose();
  }

  get score() {
    return this.gems + this.mined;
  }

  get dayFrac() {
    return Math.min(1, Math.max(0, 1 - this.timeLeft / TOTAL_TIME));
  }

  // ---------- particles ----------

  spawnParticle(x, y, vx, vy, color, life, size) {
    if (this.particles.length > 320) this.particles.shift();
    this.particles.push({ x, y, vx, vy, color, life, maxLife: life, size });
  }

  spawnBreak(tx, ty, id) {
    const block = BLOCKS[id] || BLOCKS[ROCK];
    const colors = [block.base, block.shade, block.shine, '#ffffff'];
    const count = isGem(id) ? 20 : 12;
    for (let i = 0; i < count; i++) {
      this.spawnParticle(
        tx + 0.2 + Math.random() * 0.6,
        ty + 0.2 + Math.random() * 0.6,
        (Math.random() - 0.5) * 7,
        (Math.random() - 0.5) * 7 - this.gravityDir * 1.5,
        colors[(Math.random() * colors.length) | 0],
        0.45 + Math.random() * 0.5,
        0.07 + Math.random() * 0.16,
      );
    }
  }

  spawnDust(x, y, dir) {
    this.spawnParticle(
      x + Math.random(),
      y + 0.5,
      (Math.random() - 0.5) * 1.2,
      -dir * Math.random() * 1.5,
      '#e3c983',
      0.5,
      0.08,
    );
  }

  // ---------- staged scenes, reached with ?shot= ----------

  stage(name, seed = 11) {
    this.newWorld(seed);
    this.startRun();

    if (name === 'start') {
      this.state = 'title';
      // Frame the gap between the quarry floor and the isle overhead.
      this.camera = { x: 100, y: 37 };
      this.player.reset(this.world, 1);
      this.player.grounded = true;
      return;
    }

    if (name === 'flip') {
      // Stand the miner on the island's underside and open a small niche in it.
      const x = 64;
      const bottom = this.world.islandBottom(x);
      for (let dx = -2; dx <= 2; dx++) {
        const id = this.world.get(x + dx, bottom);
        if (id !== AIR) this.breakBlock(x + dx, bottom, id);
      }
      this.world.set(x + 1, bottom, BARK);
      this.world.set(x + 2, bottom, GRIT);
      this.gravityDir = -1;
      this.player.fall = -1;
      this.player.gravityDir = -1;
      this.player.x = x + 6 + 0.13;
      this.player.y = this.world.islandBottom(x + 6) + 1;
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.grounded = true;
      this.timeLeft = 246;
      this.mined = 21;
      this.gems = 2;
      const deep = this.world.gems.find((g) => g.kind === 'deep');
      if (deep) deep.taken = true;
      const sky = this.world.gems.filter((g) => g.kind === 'sky');
      if (sky[0]) sky[0].taken = true;
      // Frame the isle's left tip so it reads as a floating mass, not a ceiling.
      this.camera = { x: 56, y: 30 };
      this.toast = { text: 'GRAVITY FLIPPED: WALKING THE CEILING', life: 3 };
      for (let i = 0; i < 14; i++) {
        this.spawnParticle(
          x + 1 + Math.random() * 5,
          bottom + 1 + Math.random() * 1.5,
          (Math.random() - 0.5) * 2,
          -Math.random() * 2,
          i % 2 ? '#8ea0c9' : '#c9a6ff',
          1.5,
          0.09,
        );
      }
      return;
    }

    if (name === 'build') {
      // A freshly placed tree-bark hut with a leaf roof, beside a mined-out pit.
      const sx = Math.round(this.player.cx) + 3;
      let ground = this.world.topAt(sx);
      for (let x = sx - 1; x <= sx + 6; x++) ground = Math.min(ground, this.world.topAt(x));
      for (let x = sx - 3; x <= sx + 8; x++) {
        // Fill any dip up to one flat pad, then clear the air and trees above it.
        const top = this.world.topAt(x);
        for (let y = ground; y < top; y++) this.world.set(x, y, SOIL);
        for (let y = ground - 8; y <= ground - 1; y++) this.world.set(x, y, AIR);
      }
      for (const x of [sx, sx + 5]) {
        for (let y = ground - 3; y <= ground - 1; y++) this.world.set(x, y, BARK);
      }
      for (let x = sx - 1; x <= sx + 6; x++) this.world.set(x, ground - 4, CANOPY);
      for (let x = sx + 1; x <= sx + 4; x++) this.world.set(x, ground - 1, ROCK);
      this.world.set(sx + 2, ground - 1, TURF);
      // A short path of placed stone, then a pit the pick has just opened.
      this.world.set(sx + 6, ground - 1, ROCK);
      this.world.set(sx + 7, ground - 1, ROCK);
      for (let x = sx + 8; x <= sx + 11; x++) {
        for (let y = ground; y <= ground + 2; y++) this.world.set(x, y, AIR);
      }
      this.world.set(sx + 11, ground - 1, ROCK);
      this.world.set(sx + 12, ground - 1, ROCK);
      this.player.x = sx - 2.4;
      this.player.y = ground - this.player.h;
      this.player.facing = 1;
      this.player.grounded = true;
      this.timeLeft = 286;
      this.mined = 26;
      this.gems = 3;
      const deep = this.world.gems.filter((g) => g.kind === 'deep');
      if (deep[0]) deep[0].taken = true;
      this.camera = { x: sx + 3, y: ground - 3 };
      this.toast = { text: 'STAR-GEM 3 OF 6', life: 2.6 };
      this.breakBlock(sx + 8, ground, ROCK);
      this.breakBlock(sx + 9, ground + 1, SOIL);
      for (let i = 0; i < 26; i++) {
        this.spawnParticle(
          sx + 7.4 + Math.random() * 3.6,
          ground - 0.6 + Math.random() * 2.2,
          (Math.random() - 0.5) * 4,
          (Math.random() - 0.5) * 4,
          i % 3 === 0 ? '#d3dbe5' : i % 2 ? '#9ba5b2' : '#5c6675',
          2.2,
          0.18,
        );
      }
      return;
    }

    // Plain play shot: surface, trees, HUD and the isle overhead.
    const px = 100;
    this.player.x = px + 0.13;
    this.player.y = this.world.topAt(px) - this.player.h;
    this.player.grounded = true;
    this.player.facing = 1;
    this.timeLeft = 318;
    this.mined = 8;
    this.gems = 0;
    // Include both the quarry floor and the isle overhead in the frame.
    this.camera = { x: px, y: this.world.topAt(px) - 12 };
    this.toast = { text: 'FIND SIX STAR-GEMS BEFORE THE SUN SETS', life: 4 };
    for (let i = 0; i < 12; i++) {
      this.spawnParticle(
        px + 9 + Math.random() * 4,
        this.world.topAt(px + 9) - 1 + Math.random(),
        (Math.random() - 0.5) * 3,
        -Math.random() * 3,
        '#e3c983',
        1.5,
        0.1,
      );
    }
  }
}
