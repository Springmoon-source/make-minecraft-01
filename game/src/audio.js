// Skyflip Quarry: every sound is a couple of oscillator bleeps made on the spot,
// so the game ships no audio files and asks the network for nothing. The audio
// context is only created after the player's first click or key, as browsers ask.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  #bleep(freq, dur, type, gain, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  breakBlock() {
    this.#bleep(150, 0.11, 'square', 0.08, 82);
    this.#bleep(68, 0.09, 'triangle', 0.06, 38, 0.02);
  }

  place() {
    this.#bleep(330, 0.07, 'triangle', 0.07, 440);
  }

  pickup() {
    this.#bleep(660, 0.1, 'sine', 0.1);
    this.#bleep(880, 0.1, 'sine', 0.09, null, 0.08);
    this.#bleep(1320, 0.16, 'sine', 0.08, null, 0.16);
  }

  flip() {
    this.#bleep(170, 0.34, 'sine', 0.1, 640);
    this.#bleep(88, 0.3, 'triangle', 0.05, 300);
  }

  hurt() {
    this.#bleep(240, 0.3, 'sawtooth', 0.09, 68);
  }

  win() {
    [523, 659, 784, 1046].forEach((f, i) => this.#bleep(f, 0.22, 'sine', 0.09, null, i * 0.12));
  }

  lose() {
    [330, 262, 196, 147].forEach((f, i) => this.#bleep(f, 0.3, 'triangle', 0.09, null, i * 0.14));
  }
}
