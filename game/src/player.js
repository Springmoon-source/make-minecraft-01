// Skyflip Quarry: the player. Running, jumping and falling in whichever direction
// gravity currently points, with a small coyote window so a jump at a ledge still
// counts and a tiny squash-stretch driver for the renderer.

import { moveBody } from './physics.js';

const BODY_W = 0.74;
const BODY_H = 1.72;
const RUN_ACCEL = 82;
const AIR_ACCEL = 56;
const MAX_RUN = 8.4;
const GROUND_DRAG = 66;
const PULL = 42;
const JUMP_SPEED = 13.4;
const TERMINAL = 32;

export class Player {
  constructor(world) {
    this.w = BODY_W;
    this.h = BODY_H;
    this.reset(world);
  }

  reset(world, fall = 1) {
    this.x = world.spawn.x;
    this.y = world.spawn.y;
    this.vx = 0;
    this.vy = 0;
    this.fall = fall;
    this.grounded = false;
    this.coyote = 0;
    this.facing = 1;
    this.walkClock = 0;
    this.justJumped = false;
  }

  /** controls: { left, right, jump, jumpHeld } — jump is the one-shot press. */
  update(dt, controls, world) {
    const step = (controls.right ? 1 : 0) - (controls.left ? 1 : 0);
    const accel = this.grounded ? RUN_ACCEL : AIR_ACCEL;

    if (step !== 0) {
      this.vx += step * accel * dt;
      this.facing = step;
      this.vx = Math.max(-MAX_RUN, Math.min(MAX_RUN, this.vx));
    } else if (this.grounded) {
      const drag = GROUND_DRAG * dt;
      this.vx = Math.abs(this.vx) <= drag ? 0 : this.vx - Math.sign(this.vx) * drag;
    }

    this.justJumped = false;
    if (controls.jump && (this.grounded || this.coyote > 0)) {
      this.vy = -JUMP_SPEED * this.fall;
      this.grounded = false;
      this.coyote = 0;
      this.justJumped = true;
    }

    this.vy += PULL * this.fall * dt;
    this.vy = Math.max(-TERMINAL, Math.min(TERMINAL, this.vy));

    const hit = moveBody(world, this, dt, this.fall);
    this.grounded = hit.grounded;
    this.coyote = this.grounded ? 0.09 : Math.max(0, this.coyote - dt);

    const pace = this.grounded && Math.abs(this.vx) > 0.4 ? 2.4 + Math.abs(this.vx) * 0.8 : 1.1;
    this.walkClock += dt * pace;
  }

  get cx() {
    return this.x + this.w / 2;
  }

  get cy() {
    return this.y + this.h / 2;
  }

  get feet() {
    return this.fall > 0 ? this.y + this.h : this.y;
  }
}
