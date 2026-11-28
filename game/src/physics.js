// Skyflip Quarry: the world's physical rules. A body is swept through the block
// grid one axis at a time, and loose grit falls in whichever direction gravity
// points, so flipping the world makes sand climb as readily as it drops.

import { AIR, GRIT } from './world.js';

const SKIN = 0.0001;

function tilesBetween(lo, hi) {
  return [Math.floor(lo + 0.002), Math.floor(hi - 0.002)];
}

function rowHasSolid(world, left, width, row) {
  const [a, b] = tilesBetween(left, left + width);
  for (let tx = a; tx <= b; tx++) if (world.isSolid(tx, row)) return true;
  return false;
}

function columnHasSolid(world, top, height, col) {
  const [a, b] = tilesBetween(top, top + height);
  for (let ty = a; ty <= b; ty++) if (world.isSolid(col, ty)) return true;
  return false;
}

/**
 * Move {x, y, vx, vy, w, h} through the world and stop it on solid blocks.
 * `fall` is the direction gravity currently pulls (1 down, -1 up); a ceiling
 * contact while gravity pulls upward counts as standing on the ground.
 * Returns { grounded, knocked }.
 */
export function moveBody(world, body, dt, fall = 1) {
  const fastest = Math.max(Math.abs(body.vx), Math.abs(body.vy));
  const steps = Math.max(1, Math.min(16, Math.ceil((fastest * dt) / 0.16)));
  const slice = dt / steps;
  let grounded = false;
  let knocked = false;

  for (let i = 0; i < steps; i++) {
    body.y += body.vy * slice;
    if (body.vy > 0) {
      const row = Math.floor(body.y + body.h - SKIN);
      if (rowHasSolid(world, body.x, body.w, row)) {
        body.y = row - body.h;
        body.vy = 0;
        grounded = true;
      }
    } else if (body.vy < 0) {
      const row = Math.floor(body.y + SKIN);
      if (rowHasSolid(world, body.x, body.w, row)) {
        body.y = row + 1;
        body.vy = 0;
        knocked = true;
        if (fall < 0) grounded = true;
      }
    }

    body.x += body.vx * slice;
    if (body.vx > 0) {
      const col = Math.floor(body.x + body.w - SKIN);
      if (columnHasSolid(world, body.y, body.h, col)) {
        body.x = col - body.w;
        body.vx = 0;
        knocked = true;
      }
    } else if (body.vx < 0) {
      const col = Math.floor(body.x + SKIN);
      if (columnHasSolid(world, body.y, body.h, col)) {
        body.x = col + 1;
        body.vx = 0;
        knocked = true;
      }
    }
  }

  return { grounded, knocked };
}

/** True when a rectangle of the world contains any solid block. */
export function regionSolid(world, x, y, w, h) {
  const [x0, x1] = tilesBetween(x, x + w);
  const [y0, y1] = tilesBetween(y, y + h);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (world.isSolid(tx, ty)) return true;
    }
  }
  return false;
}

/**
 * Loose grit drops one cell per tick toward gravity and settles on anything
 * solid. Scanning from the far side of the world keeps a falling column from
 * teleporting more than a cell per tick.
 */
export class SandSim {
  constructor() {
    this.credit = 0;
    this.tick = 0.085;
    this.onSlide = null;
  }

  update(world, dt, fall) {
    this.credit += dt;
    let rounds = 0;
    while (this.credit >= this.tick && rounds++ < 6) {
      this.credit -= this.tick;
      this.step(world, fall);
    }
  }

  step(world, fall) {
    const start = fall > 0 ? world.h - 2 : 1;
    const end = fall > 0 ? 0 : world.h - 2;
    for (let y = start; fall > 0 ? y >= end : y <= end; y += fall > 0 ? -1 : 1) {
      for (let x = 0; x < world.w; x++) {
        if (world.get(x, y) !== GRIT) continue;
        const next = y + fall;
        if (world.get(x, next) !== AIR) continue;
        world.set(x, next, GRIT);
        world.set(x, y, AIR);
        if (this.onSlide) this.onSlide(x, next, fall);
      }
    }
  }
}
