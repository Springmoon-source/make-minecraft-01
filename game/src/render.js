// Skyflip Quarry: everything you see. Sky, quarry, floating isle, miner, dust,
// HUD and the title/pause/end panels are all drawn with canvas shapes. No images,
// no font files, no network. The isle's underside is shaded and fringed per column
// so it reads as broken overhanging rock rather than a long flat ceiling.

import {
  AIR,
  BLOCKS,
  HOTBAR,
  TURF,
  SOIL,
  ROCK,
  COAL,
  GEM,
  GRIT,
  BARK,
  CANOPY,
  SKY_TURF,
  SKY_SOIL,
  SKY_ROCK,
  SKY_GEM,
} from './world.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const TAU = Math.PI * 2;

function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function mixHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const k = clamp(t, 0, 1);
  const r = Math.round(((pa >> 16) & 255) + (((pb >> 16) & 255) - ((pa >> 16) & 255)) * k);
  const g = Math.round(((pa >> 8) & 255) + (((pb >> 8) & 255) - ((pa >> 8) & 255)) * k);
  const bl = Math.round((pa & 255) + ((pb & 255) - (pa & 255)) * k);
  return `rgb(${r}, ${g}, ${bl})`;
}

function rgba(hex, a) {
  const p = parseInt(hex.slice(1), 16);
  return `rgba(${(p >> 16) & 255}, ${(p >> 8) & 255}, ${p & 255}, ${a})`;
}

function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = 1;
    this.w = 1;
    this.h = 1;
    this.zoom = 26;
    this.viewX = 60;
    this.viewY = 40;
    this.time = 0;
    this.stars = Array.from({ length: 110 }, (_, i) => ({
      x: hash2(i, 3),
      y: hash2(i, 5) * 0.62,
      s: 0.5 + hash2(i, 9) * 1.7,
      tw: hash2(i, 12) * TAU,
    }));
    this.clouds = Array.from({ length: 11 }, (_, i) => ({
      x: hash2(i, 21) * 2600,
      y: 30 + hash2(i, 31) * 260,
      s: 0.55 + hash2(i, 41) * 1.4,
      drift: 3 + hash2(i, 51) * 8,
    }));
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.dpr = dpr;
    this.w = Math.max(320, window.innerWidth);
    this.h = Math.max(240, window.innerHeight);
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.canvas.style.width = `${this.w}px`;
    this.canvas.style.height = `${this.h}px`;
    this.zoom = Math.max(15, Math.min(this.w / 52, this.h / 30));
  }

  screenToTile(sx, sy) {
    return {
      x: this.viewX + (sx - this.w / 2) / this.zoom,
      y: this.viewY + (sy - this.h / 2) / this.zoom,
    };
  }

  tileToScreen(tx, ty) {
    return {
      x: (tx - this.viewX) * this.zoom + this.w / 2,
      y: (ty - this.viewY) * this.zoom + this.h / 2,
    };
  }

  viewOf(game) {
    const world = game.world;
    const viewW = this.w / this.zoom;
    const viewH = this.h / this.zoom;
    let x = game.camera.x;
    let y = game.camera.y;
    x = viewW >= world.w ? world.w / 2 : clamp(x, viewW / 2, world.w - viewW / 2);
    y = viewH >= world.h ? world.h / 2 : clamp(y, viewH / 2, world.h - viewH / 2);
    return { x, y };
  }

  draw(game) {
    const ctx = this.ctx;
    this.time = game.time;
    game.buttons = [];
    const view = this.viewOf(game);
    this.viewX = view.x;
    this.viewY = view.y;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, this.w, this.h);

    this.drawSky(game);
    this.drawClouds(game);

    const shake = game.shake > 0 ? game.shake * game.shake * 18 : 0;
    ctx.save();
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

    this.drawHills(game);
    this.drawTiles(game);
    this.drawHangings(game);
    this.drawGemGlows(game);
    this.drawParticles(game);
    this.drawPlayer(game);
    if (game.state === 'play') this.drawAim(game);
    ctx.restore();

    this.drawTint(game);
    this.drawVignette();
    this.drawHUD(game);
    this.drawToast(game);
    this.drawOverlay(game);
    this.drawFlash(game);
  }

  // ---------------- sky and distance ----------------

  drawSky(game) {
    const ctx = this.ctx;
    const d = game.state === 'title' ? 0.1 : game.dayFrac;
    const top = mixHex('#4b9edf', '#151033', Math.pow(d, 0.7));
    const mid = mixHex('#a9def8', '#79406f', d);
    const low = mixHex('#f0fbff', '#ff9a5c', Math.min(1, d * 1.15));
    const grad = ctx.createLinearGradient(0, 0, 0, this.h);
    grad.addColorStop(0, top);
    grad.addColorStop(0.55, mid);
    grad.addColorStop(1, low);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.w, this.h);

    if (d > 0.5) {
      const a = (d - 0.5) / 0.5;
      for (const st of this.stars) {
        ctx.globalAlpha = a * (0.45 + 0.45 * Math.sin(game.time * 1.6 + st.tw)) * 0.85;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(st.x * this.w, st.y * this.h, st.s, st.s);
      }
      ctx.globalAlpha = 1;
    }

    // One sun for the whole six-minute day: high at the start, sinking as it ends.
    const sx = this.w * (0.22 + d * 0.56);
    const sy = this.h * (0.14 + d * d * 0.42 + d * 0.16);
    const r = Math.min(this.w, this.h) * 0.043;
    const glow = ctx.createRadialGradient(sx, sy, r * 0.3, sx, sy, r * 5.5);
    glow.addColorStop(0, 'rgba(255, 238, 176, 0.6)');
    glow.addColorStop(0.45, 'rgba(255, 192, 112, 0.18)');
    glow.addColorStop(1, 'rgba(255, 165, 90, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - r * 5.5, sy - r * 5.5, r * 11, r * 11);
    ctx.fillStyle = mixHex('#fff6c0', '#ff7448', d);
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, TAU);
    ctx.fill();
  }

  drawClouds(game) {
    const ctx = this.ctx;
    const d = game.state === 'title' ? 0.1 : game.dayFrac;
    ctx.fillStyle = `rgba(255, 255, 255, ${0.5 * (1 - d * 0.65)})`;
    const span = 2400;
    for (const c of this.clouds) {
      let x = ((c.x - this.viewX * 2.4 - game.time * c.drift) % span + span) % span;
      x = (x / span) * (this.w + 700) - 350;
      const y = c.y - this.viewY * 1.8;
      if (y < -120 || y > this.h * 0.8) continue;
      const s = (c.s * Math.min(this.w, this.h)) / 850;
      ctx.beginPath();
      ctx.ellipse(x, y, 118 * s, 32 * s, 0, 0, TAU);
      ctx.ellipse(x + 74 * s, y - 15 * s, 70 * s, 29 * s, 0, 0, TAU);
      ctx.ellipse(x - 82 * s, y + 7 * s, 62 * s, 23 * s, 0, 0, TAU);
      ctx.fill();
    }
  }

  drawHills(game) {
    const ctx = this.ctx;
    const d = game.state === 'title' ? 0.1 : game.dayFrac;
    const baseY = this.h * 0.8;
    const layers = [
      { color: mixHex('#b3d8c1', '#6b4c86', d), alpha: 0.42, amp: 52, freq: 0.0021, par: 0.3, lift: -10 },
      { color: mixHex('#7cb294', '#4b356a', d), alpha: 0.55, amp: 70, freq: 0.0013, par: 0.17, lift: 34 },
    ];
    for (const layer of layers) {
      ctx.globalAlpha = layer.alpha;
      ctx.fillStyle = layer.color;
      ctx.beginPath();
      ctx.moveTo(-20, this.h + 20);
      const offset = -this.viewX * this.zoom * layer.par;
      for (let x = -20; x <= this.w + 20; x += 14) {
        const wx = x - offset;
        const y =
          baseY +
          layer.lift +
          Math.sin(wx * layer.freq) * layer.amp +
          Math.sin(wx * layer.freq * 2.7 + 1.3) * layer.amp * 0.35;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(this.w + 20, this.h + 20);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ---------------- the quarry and the isle ----------------

  drawTiles(game) {
    const world = game.world;
    const zoom = this.zoom;
    const x0 = Math.max(0, Math.floor(this.viewX - this.w / 2 / zoom) - 1);
    const x1 = Math.min(world.w - 1, Math.ceil(this.viewX + this.w / 2 / zoom) + 1);
    const y0 = Math.max(0, Math.floor(this.viewY - this.h / 2 / zoom) - 1);
    const y1 = Math.min(world.h - 1, Math.ceil(this.viewY + this.h / 2 / zoom) + 1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const id = world.get(x, y);
        if (id === AIR) continue;
        const p = this.tileToScreen(x, y);
        this.drawBlock(id, p.x, p.y, zoom, x, y, world);
      }
    }
  }

  drawBlock(id, sx, sy, s, tx, ty, world) {
    const ctx = this.ctx;
    const b = BLOCKS[id];
    if (!b) return;
    const r = hash2(tx, ty);
    const r2 = hash2(tx + 37, ty - 91);
    const r3 = hash2(tx * 3 + 7, ty * 5 + 11);
    const aboveAir = !world || world.get(tx, ty - 1) === AIR;
    const belowAir = !world || world.get(tx, ty + 1) === AIR;
    // Detail only survives within two tiles of open air; the deep mass is a
    // flat fill with a slow colour drift, which keeps large digs fast and stops
    // the deep rock from turning into a grid of specks.
    const buried =
      !!world &&
      world.get(tx - 1, ty) !== AIR &&
      world.get(tx + 1, ty) !== AIR &&
      world.get(tx, ty - 1) !== AIR &&
      world.get(tx, ty + 1) !== AIR &&
      world.get(tx, ty - 2) !== AIR &&
      world.get(tx, ty + 2) !== AIR &&
      world.get(tx - 2, ty) !== AIR &&
      world.get(tx + 2, ty) !== AIR;

    const coarse = hash2(tx >> 1, ty >> 1);
    const tinted = mixHex(
      b.base,
      coarse > 0.5 ? b.shine : b.shade,
      buried ? Math.abs(coarse - 0.5) * 0.08 : Math.abs(r - 0.5) * 0.16,
    );
    ctx.fillStyle = tinted;
    ctx.fillRect(sx - 0.3, sy - 0.3, s + 0.7, s + 0.7);
    if (buried) {
      if (hash2(tx >> 2, ty >> 2) > 0.9) {
        ctx.fillStyle = rgba(b.shade, 0.3);
        const w = s * (0.3 + r * 0.5);
        ctx.fillRect(sx + s * (0.15 + r2 * 0.4), sy + s * (0.3 + r * 0.3), w, Math.max(1, s * 0.08));
      }
      return;
    }

    switch (id) {
      case TURF:
        this.drawTurf(sx, sy, s, tx, ty, b, aboveAir);
        break;
      case SOIL:
        this.drawSoil(sx, sy, s, tx, ty, b);
        break;
      case GRIT:
        this.drawGrit(sx, sy, s, tx, ty, b);
        break;
      case BARK:
        this.drawBark(sx, sy, s, tx, ty, b);
        break;
      case CANOPY:
        this.drawCanopy(sx, sy, s, tx, ty, b);
        break;
      case GEM:
      case SKY_GEM:
        this.drawGemBlock(id, sx, sy, s, tx, ty, b, r);
        break;
      case COAL:
        this.drawCoal(sx, sy, s, tx, ty, b);
        break;
      case SKY_TURF:
        this.drawSkyMoss(sx, sy, s, tx, ty, b, aboveAir);
        break;
      case SKY_SOIL:
        this.drawSkySoil(sx, sy, s, tx, ty, b);
        break;
      default:
        this.drawSlate(sx, sy, s, tx, ty, b, r, r2, r3);
        break;
    }

    // Contact shading is drawn only on exposed faces, so it describes the shape
    // of the rock instead of banding every tile the same way.
    if (aboveAir) {
      ctx.fillStyle = rgba(b.shine, 0.16);
      ctx.fillRect(sx, sy, s, Math.max(1, s * 0.07));
    }
    if (belowAir && this.isRocky(id)) {
      const shadow = ctx.createLinearGradient(0, sy + s * 0.55, 0, sy + s);
      shadow.addColorStop(0, 'rgba(0, 0, 0, 0)');
      shadow.addColorStop(1, rgba(b.shade, 0.42));
      ctx.fillStyle = shadow;
      ctx.fillRect(sx, sy + s * 0.55, s, s * 0.45);
      this.drawUnderside(sx, sy, s, tx, ty, b);
    }
  }

  isRocky(id) {
    return id === ROCK || id === COAL || id === SKY_ROCK || id === SKY_SOIL || id === SKY_TURF || id === GEM || id === SKY_GEM;
  }

  /** Ragged tassels of stone that hang from exposed undersides, sparsely. */
  drawUnderside(sx, sy, s, tx, ty, b) {
    const ctx = this.ctx;
    const seed = hash2(tx * 3 + 1, ty * 5 + 7);
    // Most of the face stays smooth rock; only some columns dribble downward.
    if (seed < 0.44) return;
    const count = seed > 0.88 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const h = hash2(tx * 13 + i, ty * 7 + 3);
      const bx = sx + s * (0.08 + hash2(tx + i * 5, ty + 2) * 0.62);
      const bw = s * (0.16 + h * 0.3);
      const bh = s * (0.08 + h * h * 0.72);
      ctx.fillStyle = rgba(h > 0.6 ? b.shade : b.base, 0.94);
      ctx.beginPath();
      ctx.moveTo(bx, sy + s - 0.4);
      ctx.lineTo(bx + bw, sy + s - 0.4);
      ctx.lineTo(bx + bw * (0.3 + h * 0.25), sy + s + bh);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawMottle(sx, sy, s, tx, ty, colors, count, maxR) {
    const ctx = this.ctx;
    for (let i = 0; i < count; i++) {
      const hx = hash2(tx * 7 + i * 3, ty * 5 + i);
      const hy = hash2(tx * 5 + i, ty * 11 + i * 7);
      const hr = hash2(tx + i * 13, ty + i * 17);
      ctx.fillStyle = colors[(hash2(tx + i, ty + i * 5) * colors.length) | 0];
      const rx = s * (0.05 + hr * maxR);
      const ry = rx * (0.55 + hash2(tx + i * 2, ty + 4) * 0.7);
      ctx.beginPath();
      ctx.ellipse(sx + s * (0.12 + hx * 0.76), sy + s * (0.12 + hy * 0.76), rx, ry, hr * TAU, 0, TAU);
      ctx.fill();
    }
  }

  drawTurf(sx, sy, s, tx, ty, b, aboveAir) {
    const ctx = this.ctx;
    ctx.fillStyle = mixHex('#7d4f34', '#6b4229', hash2(tx, ty) * 0.7);
    ctx.fillRect(sx, sy, s + 0.4, s + 0.4);
    this.drawMottle(sx, sy + s * 0.2, s, tx, ty + 40, [rgba(b.shade, 0.55), rgba(b.shine, 0.3)], 3, 0.09);
    const depth = s * (0.17 + hash2(tx, ty + 2) * 0.1);
    ctx.fillStyle = b.base;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + s, sy);
    ctx.lineTo(sx + s, sy + depth);
    for (let i = 4; i >= 0; i--) {
      const x = sx + (s * i) / 4;
      const y = sy + depth + (hash2(tx * 5 + i, ty) - 0.35) * s * 0.16;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgba(b.shine, 0.7);
    ctx.fillRect(sx, sy, s, Math.max(1, s * 0.08));
    if (aboveAir) {
      ctx.fillStyle = b.base;
      for (let i = 0; i < 3; i++) {
        const bx = sx + s * (0.12 + hash2(tx + i * 9, ty + 3) * 0.76);
        const bh = s * (0.06 + hash2(tx + i, ty + 8) * 0.15);
        const lean = (hash2(tx + i * 4, ty + 1) - 0.5) * s * 0.12;
        ctx.beginPath();
        ctx.moveTo(bx, sy + 0.5);
        ctx.lineTo(bx + s * 0.05, sy + 0.5);
        ctx.lineTo(bx + lean, sy - bh);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  drawSoil(sx, sy, s, tx, ty, b) {
    this.drawMottle(sx, sy, s, tx, ty, [b.shade, b.shine, rgba('#3a2416', 0.3)], 5, 0.11);
  }

  drawGrit(sx, sy, s, tx, ty, b) {
    const ctx = this.ctx;
    this.drawMottle(sx, sy, s, tx, ty, [rgba(b.base, 0.8), rgba(b.shine, 0.5)], 3, 0.07);
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i % 2 ? rgba(b.shade, 0.55) : rgba(b.shine, 0.6);
      const px = sx + hash2(tx * 9 + i, ty + 5) * s;
      const py = sy + hash2(tx + 3, ty * 7 + i) * s;
      const d = Math.max(1, s * (0.03 + hash2(tx + i, ty + i) * 0.05));
      ctx.fillRect(px, py, d, d);
    }
  }

  drawBark(sx, sy, s, tx, ty, b) {
    const ctx = this.ctx;
    ctx.strokeStyle = rgba(b.shade, 0.85);
    ctx.lineWidth = Math.max(1, s * 0.05);
    for (let i = 0; i < 2; i++) {
      const gx = sx + s * (0.26 + i * 0.36 + (hash2(tx + i, ty) - 0.5) * 0.12);
      ctx.beginPath();
      ctx.moveTo(gx, sy + s * 0.08);
      ctx.lineTo(gx + (hash2(tx, ty + i) - 0.5) * s * 0.16, sy + s * 0.94);
      ctx.stroke();
    }
    this.drawMottle(sx, sy, s, tx, ty, [rgba(b.shine, 0.28)], 2, 0.06);
  }

  drawCanopy(sx, sy, s, tx, ty, b) {
    const ctx = this.ctx;
    const base = mixHex(b.base, b.shade, hash2(tx, ty) * 0.5);
    ctx.fillStyle = base;
    ctx.fillRect(sx, sy, s + 0.4, s + 0.4);
    for (let i = 0; i < 4; i++) {
      const cx = sx + s * (0.18 + hash2(tx + i * 7, ty + i) * 0.64);
      const cy = sy + s * (0.18 + hash2(tx + i, ty + i * 5) * 0.64);
      const rad = s * (0.12 + hash2(tx + i * 3, ty + 2) * 0.13);
      ctx.fillStyle = i % 2 ? rgba(b.shade, 0.7) : rgba(b.shine, 0.55);
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, TAU);
      ctx.fill();
    }
    if (hash2(tx, ty + 9) > 0.6) {
      ctx.fillStyle = rgba(b.shade, 0.5);
      ctx.fillRect(sx + s * 0.3, sy + s * 0.75, s * 0.4, s * 0.08);
    }
  }

  drawSlate(sx, sy, s, tx, ty, b, r, r2, r3) {
    const ctx = this.ctx;
    // Two broad, soft mineral patches rather than a scatter of pixels: at this
    // zoom a hundred tiny specks per tile reads as television noise.
    this.drawMottle(sx, sy, s, tx, ty, [rgba(b.shade, 0.38), rgba(b.shine, 0.28)], 1, 0.24);
    ctx.fillStyle = rgba(b.shade, 0.34);
    const fx = sx + s * (0.12 + r * 0.36);
    const fy = sy + s * (0.3 + r2 * 0.34);
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + s * (0.2 + r2 * 0.2), fy - s * 0.12);
    ctx.lineTo(fx + s * (0.3 + r * 0.16), fy + s * 0.16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(b.shade, 0.55);
    ctx.lineWidth = Math.max(1, s * 0.03);
    const ax = sx + s * (0.2 + hash2(tx + 5, ty + 2) * 0.48);
    const ay = sy + s * (0.18 + hash2(tx + 1, ty + 6) * 0.5);
    const len = s * (0.15 + r * 0.24);
    const ang = -0.9 + r2 * 1.8;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax + Math.cos(ang) * len, ay + Math.sin(ang) * len * 0.75);
    ctx.stroke();
    if (r3 > 0.82) {
      ctx.fillStyle = rgba(b.shine, 0.45);
      ctx.fillRect(sx + s * 0.2, sy + s * 0.2, s * 0.2, Math.max(1, s * 0.04));
    }
    if (b.base === BLOCKS[SKY_ROCK].base) {
      ctx.fillStyle = rgba('#a9bce6', 0.32);
      ctx.beginPath();
      ctx.arc(sx + s * (0.24 + r * 0.5), sy + s * (0.3 + r2 * 0.4), s * 0.035, 0, TAU);
      ctx.fill();
    }
  }

  drawCoal(sx, sy, s, tx, ty, b) {
    const ctx = this.ctx;
    this.drawMottle(sx, sy, s, tx, ty, [rgba(b.shine, 0.4)], 2, 0.1);
    for (let i = 0; i < 3; i++) {
      const cx = sx + s * (0.16 + hash2(tx + i * 7, ty) * 0.68);
      const cy = sy + s * (0.16 + hash2(tx, ty + i * 11) * 0.68);
      const rad = s * (0.07 + hash2(tx + i, ty + i) * 0.09);
      ctx.fillStyle = i % 2 ? '#20262e' : '#2c333d';
      ctx.beginPath();
      ctx.ellipse(cx, cy, rad, rad * 1.25, hash2(tx, ty + i) * TAU, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(sx + s * (0.2 + hash2(tx, ty) * 0.4), sy + s * 0.2, s * 0.1, s * 0.05);
  }

  drawGemBlock(id, sx, sy, s, tx, ty, b, r) {
    const ctx = this.ctx;
    this.drawMottle(sx, sy, s, tx, ty, [rgba(b.shade, 0.55), rgba(b.shine, 0.35)], 3, 0.12);
    const glowColor = id === GEM ? '#7ff0e0' : '#d9b4ff';
    const pulse = 0.6 + 0.4 * Math.sin(this.time * 3 + tx * 1.9);
    const cx = sx + s * 0.5;
    const cy = sy + s * (0.44 + Math.sin(this.time * 1.7 + ty) * 0.03);
    const rad = s * 0.3;
    ctx.fillStyle = rgba(glowColor, 0.22 + 0.3 * pulse);
    ctx.beginPath();
    ctx.arc(cx, cy, rad * 1.8, 0, TAU);
    ctx.fill();
    ctx.fillStyle = b.shine;
    ctx.globalAlpha = 0.6 + 0.4 * pulse;
    ctx.beginPath();
    ctx.moveTo(cx, cy - rad);
    ctx.lineTo(cx + rad * 0.72, cy - rad * 0.1);
    ctx.lineTo(cx, cy + rad);
    ctx.lineTo(cx - rad * 0.72, cy - rad * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.85 * pulse;
    ctx.beginPath();
    ctx.moveTo(cx, cy - rad * 0.62);
    ctx.lineTo(cx + rad * 0.2, cy - rad * 0.08);
    ctx.lineTo(cx, cy + rad * 0.24);
    ctx.lineTo(cx - rad * 0.2, cy - rad * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    if (r > 0.6) {
      ctx.fillStyle = rgba(glowColor, 0.85);
      ctx.fillRect(sx + s * 0.16, sy + s * 0.12, s * 0.08, s * 0.08);
    }
  }

  drawSkyMoss(sx, sy, s, tx, ty, b, aboveAir) {
    const ctx = this.ctx;
    ctx.fillStyle = mixHex('#6a5a8c', '#574a78', hash2(tx, ty) * 0.6);
    ctx.fillRect(sx, sy, s + 0.4, s + 0.4);
    this.drawMottle(sx, sy + s * 0.18, s, tx, ty + 21, [rgba(b.shade, 0.5)], 3, 0.1);
    const depth = s * (0.2 + hash2(tx + 2, ty) * 0.1);
    ctx.fillStyle = b.base;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + s, sy);
    ctx.lineTo(sx + s, sy + depth);
    for (let i = 4; i >= 0; i--) {
      ctx.lineTo(sx + (s * i) / 4, sy + depth + (hash2(tx * 3 + i, ty + 1) - 0.4) * s * 0.15);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgba(b.shine, 0.55);
    ctx.fillRect(sx, sy, s, Math.max(1, s * 0.07));
    // Loose moss strands dangle from the isle's lower face.
    ctx.strokeStyle = rgba(b.shade, 0.8);
    ctx.lineWidth = Math.max(1, s * 0.035);
    for (let i = 0; i < 2; i++) {
      const bx = sx + s * (0.2 + hash2(tx + i * 6, ty) * 0.6);
      const bh = s * (0.25 + hash2(tx + i, ty + 3) * 0.6);
      ctx.beginPath();
      ctx.moveTo(bx, sy + s * 0.92);
      ctx.lineTo(bx + (hash2(tx, ty + i) - 0.5) * s * 0.2, sy + s + bh);
      ctx.stroke();
    }
  }

  drawSkySoil(sx, sy, s, tx, ty, b) {
    const ctx = this.ctx;
    this.drawMottle(sx, sy, s, tx, ty, [rgba(b.shade, 0.6), rgba(b.shine, 0.4), rgba('#4a3d66', 0.4)], 5, 0.11);
    if (hash2(tx, ty + 4) > 0.75) {
      ctx.fillStyle = rgba('#c9a6ff', 0.5);
      ctx.beginPath();
      ctx.arc(sx + s * 0.64, sy + s * 0.4, s * 0.045, 0, TAU);
      ctx.fill();
    }
  }

  /** Vines and the odd stalactite under the isle, on a sparse per-column hash. */
  drawHangings(game) {
    const world = game.world;
    const zoom = this.zoom;
    const isle = world.island;
    const x0 = Math.max(isle.left, Math.floor(this.viewX - this.w / 2 / zoom) - 3);
    const x1 = Math.min(isle.right, Math.ceil(this.viewX + this.w / 2 / zoom) + 3);
    const ctx = this.ctx;
    for (let x = x0; x <= x1; x++) {
      const bottom = world.islandBottom(x);
      if (bottom <= 0) continue;
      const h = hash2(x, 77);
      if (h > 0.84) {
        // A stone drip: two tapering segments below the last solid row.
        const p = this.tileToScreen(x + 0.5, bottom + 1);
        const len = zoom * (0.7 + hash2(x, 91) * 1.6);
        const wid = zoom * 0.32;
        ctx.fillStyle = 'rgba(60, 69, 96, 0.92)';
        ctx.beginPath();
        ctx.moveTo(p.x - wid, p.y);
        ctx.lineTo(p.x + wid, p.y);
        ctx.lineTo(p.x + wid * 0.2, p.y + len);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(104, 120, 158, 0.6)';
        ctx.fillRect(p.x - wid * 0.6, p.y, wid * 0.5, len * 0.5);
      } else if (h > 0.64) {
        // A hanging vine with a few leaves.
        const p = this.tileToScreen(x + 0.5, bottom + 1);
        const len = zoom * (1.4 + hash2(x, 31) * 4.2);
        ctx.strokeStyle = 'rgba(58, 130, 104, 0.85)';
        ctx.lineWidth = Math.max(1.2, zoom * 0.07);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.quadraticCurveTo(p.x + (hash2(x, 5) - 0.5) * zoom * 0.7, p.y + len * 0.55, p.x + (hash2(x, 9) - 0.5) * zoom * 0.5, p.y + len);
        ctx.stroke();
        ctx.fillStyle = 'rgba(93, 189, 143, 0.85)';
        for (let i = 0; i < 3; i++) {
          const t = 0.3 + i * 0.24;
          const lx = p.x + (hash2(x + i, 3) - 0.5) * zoom * 0.5;
          const ly = p.y + len * t;
          ctx.beginPath();
          ctx.ellipse(lx, ly, zoom * 0.13, zoom * 0.07, hash2(x + i, 4) * TAU, 0, TAU);
          ctx.fill();
        }
      }
    }
  }

  drawGemGlows(game) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const gem of game.world.gems) {
      if (gem.taken) continue;
      const p = this.tileToScreen(gem.x + 0.5, gem.y + 0.5);
      if (p.x < -160 || p.x > this.w + 160 || p.y < -160 || p.y > this.h + 160) continue;
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 2.4 + gem.id);
      const rad = this.zoom * (2.4 + 0.4 * pulse);
      const color = gem.kind === 'deep' ? '127, 240, 224' : '205, 171, 255';
      const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad);
      grad.addColorStop(0, `rgba(${color}, ${0.5 * pulse})`);
      grad.addColorStop(0.45, `rgba(${color}, ${0.15 * pulse})`);
      grad.addColorStop(1, `rgba(${color}, 0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(p.x - rad, p.y - rad, rad * 2, rad * 2);
    }
    ctx.restore();
  }

  drawParticles(game) {
    const ctx = this.ctx;
    for (const p of game.particles) {
      const pos = this.tileToScreen(p.x, p.y);
      const a = clamp(p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      const size = Math.max(1.5, p.size * this.zoom * (0.5 + a * 0.5));
      ctx.fillRect(pos.x - size / 2, pos.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  drawAim(game) {
    const ctx = this.ctx;
    const tile = this.screenToTile(game.input.mouse.x, game.input.mouse.y);
    const tx = Math.floor(tile.x);
    const ty = Math.floor(tile.y);
    if (tx < 0 || tx >= game.world.w || ty < 0 || ty >= game.world.h) return;
    const dx = tx + 0.5 - game.player.cx;
    const dy = ty + 0.5 - game.player.cy;
    const inReach = dx * dx + dy * dy <= 5.6 * 5.6;
    const p = this.tileToScreen(tx, ty);
    const s = this.zoom;
    if (inReach) {
      ctx.fillStyle = 'rgba(255, 244, 190, 0.12)';
      ctx.fillRect(p.x, p.y, s, s);
    }
    ctx.strokeStyle = inReach ? 'rgba(255, 244, 190, 0.95)' : 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x + 1, p.y + 1, s - 2, s - 2);
  }

  // ---------------- the miner ----------------

  drawPlayer(game) {
    const p = game.player;
    const ctx = this.ctx;
    const pos = this.tileToScreen(p.cx, p.cy);
    const s = this.zoom;
    const H = p.h * s;
    const moving = Math.abs(p.vx) > 0.6 && p.grounded;

    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.scale(p.facing >= 0 ? 1 : -1, p.fall < 0 ? -1 : 1);

    const swing = moving ? Math.sin(p.walkClock * 4.4) * 0.42 : Math.sin(game.time * 1.8) * 0.05;
    const bob = moving ? Math.abs(Math.sin(p.walkClock * 4.4)) * s * 0.06 : Math.sin(game.time * 2) * s * 0.03;
    ctx.translate(0, -bob);

    // backpack
    ctx.fillStyle = '#7a4b2a';
    roundRect(ctx, -H * 0.4, -H * 0.3, H * 0.22, H * 0.44, H * 0.07);
    ctx.fill();
    ctx.fillStyle = '#9a6b42';
    roundRect(ctx, -H * 0.38, -H * 0.26, H * 0.1, H * 0.16, H * 0.04);
    ctx.fill();

    // legs
    const legW = H * 0.17;
    const legH = H * 0.42;
    for (const side of [-1, 1]) {
      const lift = (side === 1 ? swing : -swing) * H * 0.16;
      ctx.save();
      ctx.translate(side * H * 0.12 + lift * 0.25, H * 0.08);
      ctx.rotate(lift * 0.12 * side);
      ctx.fillStyle = '#33405c';
      roundRect(ctx, -legW / 2, 0, legW, legH, legW * 0.35);
      ctx.fill();
      ctx.fillStyle = '#20283a';
      roundRect(ctx, -legW * 0.62, legH - H * 0.1, legW * 1.24, H * 0.12, H * 0.04);
      ctx.fill();
      ctx.restore();
    }

    // torso
    ctx.fillStyle = '#2e8b83';
    roundRect(ctx, -H * 0.28, -H * 0.34, H * 0.56, H * 0.52, H * 0.1);
    ctx.fill();
    ctx.fillStyle = '#1f6a66';
    ctx.fillRect(-H * 0.28, -H * 0.02, H * 0.56, H * 0.07);
    ctx.fillStyle = '#f2c14e';
    ctx.fillRect(-H * 0.06, -H * 0.32, H * 0.12, H * 0.08);

    // arm, hand and pickaxe
    const armSwing = -swing * 0.8;
    ctx.save();
    ctx.translate(H * 0.24, -H * 0.22);
    ctx.rotate(0.2 + armSwing);
    ctx.fillStyle = '#2e8b83';
    roundRect(ctx, -H * 0.07, 0, H * 0.15, H * 0.32, H * 0.06);
    ctx.fill();
    ctx.fillStyle = '#f0c39a';
    ctx.beginPath();
    ctx.arc(0, H * 0.34, H * 0.075, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#8a5a3b';
    ctx.lineWidth = Math.max(2, H * 0.05);
    ctx.beginPath();
    ctx.moveTo(0, H * 0.32);
    ctx.lineTo(H * 0.1, -H * 0.05);
    ctx.stroke();
    ctx.strokeStyle = '#c9d2dc';
    ctx.lineWidth = Math.max(2, H * 0.055);
    ctx.beginPath();
    ctx.moveTo(-H * 0.13, -H * 0.08);
    ctx.quadraticCurveTo(H * 0.1, -H * 0.16, H * 0.24, -H * 0.02);
    ctx.stroke();
    ctx.restore();

    // head, eye and helmet lamp
    const headY = -H * 0.46;
    ctx.fillStyle = '#f0c39a';
    ctx.beginPath();
    ctx.arc(0, headY, H * 0.15, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#22303f';
    ctx.beginPath();
    ctx.arc(H * 0.05, headY - H * 0.005, Math.max(1.2, H * 0.022), 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f2a33c';
    ctx.beginPath();
    ctx.arc(0, headY - H * 0.02, H * 0.17, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = '#d9862a';
    roundRect(ctx, -H * 0.19, headY - H * 0.045, H * 0.38, H * 0.05, H * 0.02);
    ctx.fill();
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.arc(H * 0.13, headY - H * 0.1, H * 0.04, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = '#fff6c4';
    ctx.beginPath();
    ctx.arc(H * 0.13, headY - H * 0.12, H * 0.12, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;

    if (game.invuln > 0 && Math.floor(game.invuln * 12) % 2 === 0) {
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = '#ffffff';
      roundRect(ctx, -H * 0.34, -H * 0.62, H * 0.7, H * 1.1, H * 0.16);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  // ---------------- light and weather ----------------

  drawTint(game) {
    const d = game.state === 'title' ? 0 : game.dayFrac;
    if (d <= 0) return;
    const ctx = this.ctx;
    ctx.fillStyle = `rgba(48, 26, 82, ${0.3 * d * d})`;
    ctx.fillRect(0, 0, this.w, this.h);
    const warm = Math.max(0, Math.sin(Math.PI * Math.min(1, d * 1.08))) * 0.11;
    if (warm > 0.004) {
      ctx.fillStyle = `rgba(255, 136, 70, ${warm})`;
      ctx.fillRect(0, 0, this.w, this.h);
    }
  }

  drawVignette() {
    const ctx = this.ctx;
    const grad = ctx.createRadialGradient(
      this.w / 2,
      this.h / 2,
      Math.min(this.w, this.h) * 0.38,
      this.w / 2,
      this.h / 2,
      Math.max(this.w, this.h) * 0.78,
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.26)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.w, this.h);
  }

  drawFlash(game) {
    if (game.flash <= 0) return;
    const ctx = this.ctx;
    ctx.fillStyle = `rgba(255, 240, 220, ${game.flash * 0.45})`;
    ctx.fillRect(0, 0, this.w, this.h);
  }

  // ---------------- HUD ----------------

  drawHUD(game) {
    if (game.state === 'title') return;
    const ctx = this.ctx;
    const pad = 20;
    ctx.textBaseline = 'middle';

    // hearts, gems and mined count
    const panelW = 232;
    const panelH = 96;
    this.card(pad, pad, panelW, panelH, 16);
    for (let i = 0; i < 3; i++) this.drawHeart(pad + 24 + i * 33, pad + 28, 13, i < game.hearts);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.font = `700 10px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('HEARTS', pad + 138, pad + 28);

    const gx = pad + 30;
    const gy = pad + 66;
    this.diamond(gx, gy, 10, '#7ff0e0');
    ctx.fillStyle = '#eaf6ff';
    ctx.font = `800 21px ${FONT}`;
    ctx.fillText(`${game.gems}`, pad + 50, gy + 1);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText(`/ 6`, pad + 68, gy + 3);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.font = `700 9px ${FONT}`;
    ctx.fillText('MINED', pad + 112, gy - 10);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.font = `800 14px ${FONT}`;
    ctx.fillText(`${game.mined}`, pad + 112, gy + 8);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.font = `700 9px ${FONT}`;
    ctx.fillText('SCORE', pad + 168, gy - 10);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = `800 14px ${FONT}`;
    ctx.fillText(`${game.score}`, pad + 168, gy + 8);

    // the sun clock
    const tw = 164;
    const tx = this.w - pad - tw;
    const low = game.timeLeft <= 45;
    const urgent = low && Math.floor(game.time * 3) % 2 === 0;
    this.card(tx, pad, tw, 62, 16, urgent ? 'rgba(255, 110, 110, 0.85)' : 'rgba(255, 255, 255, 0.12)');
    const cx = tx + 32;
    const cy = pad + 31;
    const sunGrad = ctx.createLinearGradient(cx - 12, cy - 12, cx + 12, cy + 12);
    sunGrad.addColorStop(0, '#ffe9a4');
    sunGrad.addColorStop(1, '#ff9d4d');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 220, 140, 0.85)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + game.time * 0.3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14);
      ctx.lineTo(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18);
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = low ? '#ffb3a6' : '#eaf6ff';
    ctx.font = `800 27px ${FONT}`;
    ctx.fillText(formatTime(game.timeLeft), tx + 57, cy + 1);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.font = `700 9px ${FONT}`;
    ctx.fillText('SUN LEFT', tx + 59, cy + 20);

    // gravity arrow, always showing the current down direction
    const gw = 176;
    const gxp = this.w / 2 - gw / 2;
    this.card(gxp, pad, gw, 50, 25, game.gravityDir < 0 ? 'rgba(127, 240, 224, 0.65)' : 'rgba(255, 255, 255, 0.12)');
    const bob = Math.sin(game.time * 3) * 2 * game.gravityDir;
    const ax = gxp + 33;
    const ay = pad + 25 + bob;
    ctx.fillStyle = game.gravityDir < 0 ? '#7ff0e0' : '#ffd166';
    ctx.beginPath();
    if (game.gravityDir > 0) {
      ctx.moveTo(ax - 10, ay - 8);
      ctx.lineTo(ax + 10, ay - 8);
      ctx.lineTo(ax, ay + 9);
    } else {
      ctx.moveTo(ax - 10, ay + 8);
      ctx.lineTo(ax + 10, ay + 8);
      ctx.lineTo(ax, ay - 9);
    }
    ctx.closePath();
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.font = `700 9px ${FONT}`;
    ctx.fillText('GRAVITY', gxp + 56, pad + 17);
    ctx.fillStyle = '#eaf6ff';
    ctx.font = `800 15px ${FONT}`;
    ctx.fillText(game.gravityDir > 0 ? 'FALLING DOWN' : 'FALLING UP', gxp + 56, pad + 34);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.font = `700 10px ${FONT}`;
    ctx.fillText('G', gxp + gw - 22, pad + 34);

    // hotbar
    const slot = 52;
    const gap = 8;
    const total = 6 * slot + 5 * gap;
    const hx = this.w / 2 - total / 2;
    const hy = this.h - pad - slot;
    this.card(hx - 10, hy - 10, total + 20, slot + 20, 18);
    for (let i = 0; i < 6; i++) {
      const x = hx + i * (slot + gap);
      const selected = i === game.selected;
      ctx.fillStyle = selected ? 'rgba(255, 209, 102, 0.2)' : 'rgba(255, 255, 255, 0.06)';
      roundRect(ctx, x, hy, slot, slot, 10);
      ctx.fill();
      ctx.strokeStyle = selected ? '#ffd166' : 'rgba(255, 255, 255, 0.13)';
      ctx.lineWidth = selected ? 2.5 : 1;
      ctx.stroke();
      ctx.save();
      roundRect(ctx, x + 3, hy + 3, slot - 6, slot - 6, 8);
      ctx.clip();
      this.drawBlock(HOTBAR[i], x + 4, hy + 6, slot - 8, 31 + i * 5, 77, null);
      ctx.restore();
      ctx.fillStyle = selected ? '#1a1a1a' : 'rgba(255, 255, 255, 0.5)';
      ctx.font = `800 10px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(`${i + 1}`, x + 6, hy + 12);
    }

    const name = BLOCKS[HOTBAR[game.selected]].name.toUpperCase();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.font = `700 10px ${FONT}`;
    ctx.fillText(`${name}   ·   LEFT BREAK   ·   RIGHT PLACE   ·   WHEEL / 1-6 SELECT`, this.w / 2, hy - 24);
  }

  card(x, y, w, h, r, stroke = 'rgba(255, 255, 255, 0.1)') {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(9, 14, 26, 0.58)';
    roundRect(ctx, x, y, w, h, r);
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  diamond(x, y, r, color) {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r * 0.8, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r * 0.8, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.moveTo(x, y - r * 0.5);
    ctx.lineTo(x + r * 0.25, y - r * 0.05);
    ctx.lineTo(x, y + r * 0.3);
    ctx.lineTo(x - r * 0.25, y - r * 0.05);
    ctx.closePath();
    ctx.fill();
  }

  drawHeart(x, y, r, full) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(x, y + r * 0.9);
    ctx.bezierCurveTo(x - r * 1.5, y - r * 0.2, x - r * 0.7, y - r * 1.25, x, y - r * 0.42);
    ctx.bezierCurveTo(x + r * 0.7, y - r * 1.25, x + r * 1.5, y - r * 0.2, x, y + r * 0.9);
    if (full) {
      const grad = ctx.createLinearGradient(x, y - r, x, y + r);
      grad.addColorStop(0, '#ff8095');
      grad.addColorStop(1, '#e5385a');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.beginPath();
      ctx.arc(x - r * 0.42, y - r * 0.42, r * 0.2, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }

  drawToast(game) {
    if (game.toast.life <= 0 || game.state === 'title') return;
    const ctx = this.ctx;
    ctx.globalAlpha = Math.min(1, game.toast.life * 2);
    ctx.textAlign = 'center';
    ctx.font = `800 14px ${FONT}`;
    const tw = ctx.measureText(game.toast.text).width + 40;
    const y = this.h - 122;
    ctx.fillStyle = 'rgba(8, 12, 24, 0.74)';
    roundRect(ctx, this.w / 2 - tw / 2, y - 18, tw, 36, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 233, 168, 0.25)';
    ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(game.toast.text, this.w / 2, y + 1);
    ctx.globalAlpha = 1;
  }

  // ---------------- title, pause and endings ----------------

  drawOverlay(game) {
    if (game.state === 'play') return;
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(6, 9, 18, 0.55)';
    ctx.fillRect(0, 0, this.w, this.h);
    if (game.state === 'title') this.drawTitle(game);
    else if (game.state === 'paused') this.drawPause(game);
    else this.drawEnd(game);
  }

  drawTitle(game) {
    const ctx = this.ctx;
    const w = Math.min(760, this.w - 40);
    const h = Math.min(520, this.h - 40);
    const x = this.w / 2 - w / 2;
    const y = this.h / 2 - h / 2;
    this.panel(x, y, w, h);

    ctx.textAlign = 'center';
    const grad = ctx.createLinearGradient(0, y + 40, 0, y + 110);
    grad.addColorStop(0, '#fff3c4');
    grad.addColorStop(0.55, '#ffd166');
    grad.addColorStop(1, '#ffab3d');
    ctx.fillStyle = grad;
    ctx.font = `900 ${Math.min(58, w / 13)}px ${FONT}`;
    ctx.fillText('SKYFLIP QUARRY', this.w / 2, y + 78);
    ctx.fillStyle = '#8ef0d8';
    ctx.font = `800 11px ${FONT}`;
    ctx.fillText('D I G   ·   F L I P   ·   B U I L D   ·   F A L L   U P', this.w / 2, y + 108);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.74)';
    ctx.font = `500 13px ${FONT}`;
    ctx.fillText('Six star-gems hide in this quarry: three buried deep below, three above in the floating isle.', this.w / 2, y + 142);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.fillText('Flip gravity with G to walk its underside, and gather all six before the six-minute sun sets.', this.w / 2, y + 162);

    ctx.textAlign = 'left';
    const left = x + 52;
    const top = y + 200;
    const controls = [
      ['A / D  or  ← →', 'walk'],
      ['W / ↑ / Space', 'jump'],
      ['Left click', 'break a block'],
      ['Right click', 'place a block'],
      ['1 – 6  or  wheel', 'choose a block'],
      ['G', 'flip gravity'],
      ['P / Esc', 'pause'],
      ['R  ·  M', 'restart  ·  mute'],
    ];
    for (let i = 0; i < controls.length; i++) {
      const col = i < 4 ? 0 : 1;
      const row = i % 4;
      const cx = left + col * (w / 2 - 24);
      const cy = top + row * 27;
      ctx.fillStyle = '#ffe9a8';
      ctx.font = `700 12px ${FONT}`;
      ctx.fillText(controls[i][0], cx, cy);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.font = `500 12px ${FONT}`;
      ctx.fillText(controls[i][1], cx + 158, cy);
    }

    // a row of six gem pips, three deep and three sky
    for (let i = 0; i < 6; i++) {
      this.diamond(this.w / 2 - 65 + i * 26, y + 336, 7, i < 3 ? '#7ff0e0' : '#d9b4ff');
    }

    this.button(game, 'confirm', this.w / 2 - 132, y + 372, 264, 54, 'START DIGGING');
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.font = `700 9px ${FONT}`;
    ctx.fillText('PRESS ENTER OR CLICK TO PLAY   ·   EVERY BLOCK, ART AND SOUND IS MADE IN CODE', this.w / 2, y + h - 26);
  }

  drawPause(game) {
    const ctx = this.ctx;
    const w = Math.min(460, this.w - 40);
    const h = 304;
    const x = this.w / 2 - w / 2;
    const y = this.h / 2 - h / 2;
    this.panel(x, y, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9a8';
    ctx.font = `900 38px ${FONT}`;
    ctx.fillText('PAUSED', this.w / 2, y + 64);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.font = `500 13px ${FONT}`;
    ctx.fillText('The sun holds still while you catch your breath.', this.w / 2, y + 98);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText(
      `${game.gems} of 6 star-gems   ·   ${game.mined} blocks mined   ·   ${formatTime(game.timeLeft)} left`,
      this.w / 2,
      y + 128,
    );
    this.button(game, 'pause', this.w / 2 - 112, y + 158, 224, 50, 'RESUME');
    this.button(game, 'restart', this.w / 2 - 112, y + 220, 224, 44, 'RESTART', true);
  }

  drawEnd(game) {
    const ctx = this.ctx;
    const win = game.state === 'win';
    const w = Math.min(540, this.w - 40);
    const h = 388;
    const x = this.w / 2 - w / 2;
    const y = this.h / 2 - h / 2;
    this.panel(x, y, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = win ? '#8ef0d8' : '#ff9a9a';
    ctx.font = `800 11px ${FONT}`;
    ctx.fillText(win ? 'THE QUARRY IS YOURS' : 'THE LIGHT RUNS OUT', this.w / 2, y + 44);
    ctx.fillStyle = win ? '#ffe9a8' : '#ffd9d9';
    ctx.font = `900 36px ${FONT}`;
    ctx.fillText(game.resultTitle || (win ? 'ALL SIX STAR-GEMS!' : 'OUT OF HEARTS'), this.w / 2, y + 90);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.font = `500 13px ${FONT}`;
    ctx.fillText(
      win ? 'You mined the deep and the sky, and the sun was still up.' : 'The quarry keeps its gems this time.',
      this.w / 2,
      y + 120,
    );

    const stats = [
      ['STAR-GEMS', `${game.gems} / 6`],
      ['BLOCKS MINED', `${game.mined}`],
      ['TIME LEFT', formatTime(game.timeLeft)],
      ['FINAL SCORE', `${game.score}`],
    ];
    for (let i = 0; i < stats.length; i++) {
      const cx = x + w / 2 + (i % 2 === 0 ? -w * 0.24 : w * 0.24);
      const cy = y + 164 + Math.floor(i / 2) * 52;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.font = `700 9px ${FONT}`;
      ctx.fillText(stats[i][0], cx, cy);
      ctx.fillStyle = '#eaf6ff';
      ctx.font = `800 19px ${FONT}`;
      ctx.fillText(stats[i][1], cx, cy + 22);
    }

    this.button(game, 'restart', this.w / 2 - 124, y + 288, 248, 52, 'DIG AGAIN');
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.font = `700 9px ${FONT}`;
    ctx.fillText('PRESS R OR ENTER TO RESTART', this.w / 2, y + h - 20);
  }

  panel(x, y, w, h) {
    const ctx = this.ctx;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 42;
    ctx.shadowOffsetY = 16;
    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, 'rgba(15, 22, 38, 0.95)');
    grad.addColorStop(1, 'rgba(9, 13, 25, 0.95)');
    ctx.fillStyle = grad;
    roundRect(ctx, x, y, w, h, 24);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.13)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, x, y, w, h, 24);
    ctx.stroke();
  }

  button(game, id, x, y, w, h, label, ghost = false) {
    const ctx = this.ctx;
    const m = game.input.mouse;
    const hover = m.x >= x && m.x <= x + w && m.y >= y && m.y <= y + h;
    ctx.save();
    if (!ghost) {
      const grad = ctx.createLinearGradient(0, y, 0, y + h);
      grad.addColorStop(0, hover ? '#ffe9a0' : '#ffd977');
      grad.addColorStop(1, hover ? '#ffbf55' : '#f0a537');
      ctx.fillStyle = grad;
      ctx.shadowColor = 'rgba(240, 165, 55, 0.42)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 7;
    } else {
      ctx.fillStyle = hover ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.06)';
    }
    roundRect(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.restore();
    if (ghost) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 1.5;
      roundRect(ctx, x, y, w, h, 14);
      ctx.stroke();
    }
    ctx.fillStyle = ghost ? 'rgba(255, 255, 255, 0.78)' : '#20160a';
    ctx.font = `800 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    game.buttons.push({ id, x, y, w, h });
  }
}
