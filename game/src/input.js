// Skyflip Quarry: keyboard and mouse. This file only collects what the player is
// doing (held keys, one-shot presses, pointer position and wheel) and hands named
// actions to the game; it knows nothing about blocks, gravity or the world.

const KEY_ACTIONS = {
  KeyG: 'flip',
  KeyR: 'restart',
  KeyP: 'pause',
  Escape: 'pause',
  KeyM: 'mute',
  Enter: 'confirm',
  Space: 'confirm',
  Digit1: 'slot1',
  Digit2: 'slot2',
  Digit3: 'slot3',
  Digit4: 'slot4',
  Digit5: 'slot5',
  Digit6: 'slot6',
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set();
    this.mouse = { x: 0, y: 0, left: false, right: false };
    this.jumpPressed = false;
    this.wheelDelta = 0;
    this.onAction = null;
    this.onPointer = null;

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code);
      if (e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'Space') this.jumpPressed = true;
      const action = KEY_ACTIONS[e.code];
      if (action && this.onAction) this.onAction(action);
    });

    window.addEventListener('keyup', (e) => {
      this.down.delete(e.code);
    });

    // A lost focus should not leave the player running forever.
    window.addEventListener('blur', () => {
      this.down.clear();
      this.mouse.left = false;
      this.mouse.right = false;
    });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointermove', (e) => this.#track(e));
    canvas.addEventListener('pointerdown', (e) => {
      this.#track(e);
      if (e.button === 0) this.mouse.left = true;
      if (e.button === 2) this.mouse.right = true;
      if (this.onPointer) this.onPointer({ type: 'down', x: this.mouse.x, y: this.mouse.y, button: e.button });
    });
    window.addEventListener('pointerup', (e) => {
      if (e.button === 0) this.mouse.left = false;
      if (e.button === 2) this.mouse.right = false;
    });
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.wheelDelta += Math.sign(e.deltaY);
      },
      { passive: false },
    );
  }

  #track(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.mouse.x = e.clientX - rect.left;
    this.mouse.y = e.clientY - rect.top;
  }

  get left() {
    return this.down.has('KeyA') || this.down.has('ArrowLeft');
  }

  get right() {
    return this.down.has('KeyD') || this.down.has('ArrowRight');
  }

  get jumpHeld() {
    return this.down.has('KeyW') || this.down.has('ArrowUp') || this.down.has('Space');
  }

  pollJump() {
    const pressed = this.jumpPressed;
    this.jumpPressed = false;
    return pressed;
  }

  pollWheel() {
    const d = this.wheelDelta;
    this.wheelDelta = 0;
    return d;
  }
}
