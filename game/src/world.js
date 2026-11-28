// Skyflip Quarry: the seeded voxel world. One flat grid of block ids holds the
// rolling quarry floor, its seams and trees, plus a floating isle overhead whose
// underside is deliberately lumpy so it reads as a ceiling of hanging rock rather
// than a flat slab. Six star-gems are set in it: three deep, three in the isle.

export const AIR = 0;
export const TURF = 1;
export const SOIL = 2;
export const ROCK = 3;
export const COAL = 4;
export const GEM = 5;
export const GRIT = 6;
export const BARK = 7;
export const CANOPY = 8;
export const SKY_TURF = 9;
export const SKY_SOIL = 10;
export const SKY_ROCK = 11;
export const SKY_GEM = 12;

// base, shade and highlight colours are read only by the renderer.
export const BLOCKS = [
  { id: AIR, name: 'air', solid: false },
  { id: TURF, name: 'turf', solid: true, base: '#58ad4b', shade: '#3c8a37', shine: '#82dc6d' },
  { id: SOIL, name: 'loam', solid: true, base: '#8b5a3c', shade: '#6b4229', shine: '#a67550' },
  { id: ROCK, name: 'slate', solid: true, base: '#7c8694', shade: '#5c6675', shine: '#9ba5b2' },
  { id: COAL, name: 'coal', solid: true, base: '#6f7886', shade: '#262b33', shine: '#8d97a4' },
  { id: GEM, name: 'star-gem', solid: true, base: '#4d7b8b', shade: '#2a4b5c', shine: '#83f2e1' },
  { id: GRIT, name: 'grit', solid: true, base: '#e2c883', shade: '#c1a45e', shine: '#f6e4aa' },
  { id: BARK, name: 'bark', solid: true, base: '#7d5230', shade: '#5a3920', shine: '#9c6d43' },
  { id: CANOPY, name: 'canopy', solid: true, base: '#2f8c4c', shade: '#216a38', shine: '#49b16b' },
  { id: SKY_TURF, name: 'sky moss', solid: true, base: '#4fcaa2', shade: '#2f9179', shine: '#8bf0d0' },
  { id: SKY_SOIL, name: 'mauve loam', solid: true, base: '#7a679e', shade: '#5a4a7c', shine: '#9d8bc4' },
  { id: SKY_ROCK, name: 'sky slate', solid: true, base: '#6f7ea6', shade: '#54618a', shine: '#98a9d3' },
  { id: SKY_GEM, name: 'sky-gem', solid: true, base: '#6c5f91', shade: '#493d6c', shine: '#cdabff' },
];

export const isGem = (id) => id === GEM || id === SKY_GEM;

// The six blocks the player can put back down, in hotbar order.
export const HOTBAR = [TURF, SOIL, ROCK, BARK, CANOPY, GRIT];

const WIDTH = 200;
const HEIGHT = 120;
const SURFACE = 52;
const SPAWN_X = 66;

export class World {
  constructor(seed = 1) {
    this.seed = (seed >>> 0) || 1;
    this.w = WIDTH;
    this.h = HEIGHT;
    this.blocks = new Uint8Array(this.w * this.h);
    this.surface = new Int16Array(this.w);
    this.gems = [];
    this.island = { cx: 100, half: 52, top: 20, left: 0, right: 0, bottom: new Int16Array(this.w).fill(-1) };
    this.generate();
  }

  get(x, y) {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h) return AIR;
    return this.blocks[y * this.w + x];
  }

  set(x, y, id) {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h) return;
    this.blocks[y * this.w + x] = id;
  }

  // The quarry's left and right walls are solid; the sky above and the void below are open.
  isSolid(x, y) {
    if (x < 0 || x >= this.w) return true;
    if (y < 0 || y >= this.h) return false;
    return this.blocks[y * this.w + x] !== AIR;
  }

  topAt(x) {
    if (x < 0 || x >= this.w) return this.h;
    return this.surface[x];
  }

  // Lowest solid row of the isle in this column, or -1 outside it.
  islandBottom(x) {
    if (x < 0 || x >= this.w) return -1;
    return this.island.bottom[x];
  }

  generate() {
    const rng = mulberry32(this.seed ^ 0x51ed2701);
    this.carveGround(rng);
    this.scatterOre(rng);
    this.buryDeepGems(rng);
    this.raiseSkyIsland(rng);
    this.plantTrees(rng);
    this.findGems();

    const h = this.surface[SPAWN_X];
    this.spawn = { x: SPAWN_X + 0.14, y: h - 1.72 };
    this.surfaceRow = h;
  }

  // ---- the quarry floor: rolling turf over loam over slate, with grit drifts ----

  carveGround(rng) {
    const roll = valueNoise(mulberry32(this.seed + 11));
    const grain = valueNoise(mulberry32(this.seed + 29));

    for (let x = 0; x < this.w; x++) {
      let h = SURFACE - 4 - Math.round(roll(x * 0.042) * 7 + grain(x * 0.15 + 13) * 2);
      // A flat shelf at the spawn so the first jump is a fair one.
      const flat = Math.max(0, 1 - Math.abs(x - SPAWN_X) / 13);
      h = Math.round(h * (1 - flat) + (SURFACE - 2) * flat);
      h = Math.max(SURFACE - 13, Math.min(SURFACE + 5, h));
      this.surface[x] = h;
      for (let y = h; y < this.h; y++) {
        let id = ROCK;
        if (y === h) id = TURF;
        else if (y <= h + 3) id = SOIL;
        this.set(x, y, id);
      }
    }

    // Two grit drifts: loose sand the player can watch slide when it loses support.
    for (let patch = 0; patch < 2; patch++) {
      const cx = 14 + Math.floor(rng() * (this.w - 28));
      const half = 4 + Math.floor(rng() * 5);
      for (let x = cx - half; x <= cx + half; x++) {
        if (x < 1 || x >= this.w - 1) continue;
        const top = this.surface[x];
        const deep = 2 + Math.floor(rng() * 2);
        for (let y = top; y < top + deep; y++) {
          if (this.get(x, y) !== AIR) this.set(x, y, GRIT);
        }
      }
    }
  }

  // Short random walks through the slate leave coal seams to find while digging.
  scatterOre(rng) {
    for (let seam = 0; seam < 120; seam++) {
      let x = 2 + Math.floor(rng() * (this.w - 4));
      let y = this.surface[x] + 6 + Math.floor(rng() * (this.h - this.surface[x] - 9));
      const run = 2 + Math.floor(rng() * 4);
      for (let i = 0; i < run; i++) {
        if (this.get(x, y) === ROCK) this.set(x, y, COAL);
        x += Math.floor(rng() * 3) - 1;
        y += Math.floor(rng() * 3) - 1;
      }
    }
  }

  buryDeepGems(rng) {
    for (const x of [34, 100, 166]) {
      const y = this.h - 5 - Math.floor(rng() * 5);
      this.set(x, y, GEM);
      // A short coal vein points the way from above.
      if (this.get(x + 1, y - 2) === ROCK) this.set(x + 1, y - 2, COAL);
      if (this.get(x - 1, y - 3) === ROCK) this.set(x - 1, y - 3, COAL);
    }
  }

  // ---- the sky isle: a mossy dome overhead with a broken, hanging underside ----

  raiseSkyIsland(rng) {
    const { cx, half } = this.island;
    const crest = valueNoise(mulberry32(this.seed + 71));
    const belly = valueNoise(mulberry32(this.seed + 97));
    const teeth = valueNoise(mulberry32(this.seed + 131));
    const spikes = valueNoise(mulberry32(this.seed + 173));
    const ragged = valueNoise(mulberry32(this.seed + 251));
    const knobs = valueNoise(mulberry32(this.seed + 293));
    const bays = valueNoise(mulberry32(this.seed + 337));
    const bottom = new Int16Array(this.w).fill(-1);
    let left = this.w;
    let right = 0;
    let topMost = this.h;

    for (let x = cx - half; x <= cx + half; x++) {
      if (x < 0 || x >= this.w) continue;
      const dx = (x - cx) / half;
      const dome = Math.sqrt(Math.max(0, 1 - dx * dx));
      const top = Math.round(16 - dome * 6 + crest(x * 0.12) * 2.4);
      // The lower face is built from three octaves, so it swells and pinches per
      // column instead of following one smooth curve: this is what makes the
      // ceiling read as rock rather than a straight slab.
      const lump = belly(x * 0.075) * belly(x * 0.075) * 8;
      const tooth = teeth(x * 0.29 + 7) * 3.5;
      let thickness = 4 + dome * 6 + lump + tooth;
      // Broad ragged swells keep neighbouring columns from sharing a bottom row,
      // so the ceiling edge never settles into one long horizontal line.
      if (ragged(x * 0.058 + 5) > 0.58) thickness += 2 + ragged(x * 0.14) * 6;
      // A few deeper hanging spurs, at irregular intervals.
      if (spikes(x * 0.17 + 2) > 0.72) thickness += 3 + spikes(x * 0.4) * 4;
      // Very local nubs: a column or two of extra rock between longer spurs.
      if (knobs(x * 0.55 + 9) > 0.78) thickness += 1 + knobs(x * 0.9) * 3;
      // Deep shallow bays bite up into the isle, so its lower face has real
      // recesses and ledges rather than a single long silhouette.
      if (bays(x * 0.085 + 4) > 0.68) thickness = Math.max(5, thickness - 6 - bays(x * 0.22) * 4);
      // Keep the slab isle-shaped instead of letting the middle swell into a
      // wall: the underside is a broken roof, not the inside of a mountain.
      thickness = Math.min(14, thickness);
      const low = top + Math.max(4, Math.round(thickness));

      for (let y = top; y <= low && y < this.h; y++) {
        let id = SKY_ROCK;
        if (y === top) id = SKY_TURF;
        else if (y <= top + 2) id = SKY_SOIL;
        this.set(x, y, id);
      }
      bottom[x] = low;
      left = Math.min(left, x);
      right = Math.max(right, x);
      topMost = Math.min(topMost, top);
    }

    this.island = { cx, half, top: topMost, left, right, bottom };

    // Three sky-gems tucked just inside the underside, each in reach of a short
    // dig upward once the player is walking on the ceiling.
    for (const gx of [cx - 38, cx + 2, cx + 38]) {
      const floor = bottom[gx];
      if (floor < 0) continue;
      const gy = floor - 1 - Math.floor(rng() * 2);
      if (this.get(gx, gy) === SKY_ROCK) this.set(gx, gy, SKY_GEM);
    }

    // A little shoulder of dirt at each edge keeps the silhouette from ending
    // in a clean vertical cut.
    for (const ex of [left, right]) {
      const lip = bottom[ex] + 1 + Math.floor(rng() * 2);
      for (let x = ex - 1; x <= ex + 1; x++) {
        if (this.get(x, lip) === AIR) this.set(x, lip, SKY_ROCK);
      }
    }

    // A handful of broken-off boulders drift just under the isle, clear of the
    // main mass. They break the ceiling line and give the eye something to read
    // the height against.
    for (let i = 0; i < 7; i++) {
      const bx = left + 8 + Math.floor(rng() * Math.max(1, right - left - 16));
      const floor = this.island.bottom[bx];
      if (floor < 0) continue;
      const by = floor + 3 + Math.floor(rng() * 5);
      const bw = 1 + Math.floor(rng() * 2);
      for (let dx = 0; dx < bw; dx++) {
        if (this.get(bx + dx, by) === AIR) this.set(bx + dx, by, SKY_ROCK);
      }
      if (rng() > 0.45 && this.get(bx, by + 1) === AIR) this.set(bx, by + 1, SKY_SOIL);
    }
  }

  plantTrees(rng) {
    let x = 8;
    while (x < this.w - 8) {
      const top = this.surface[x];
      const nearSpawn = Math.abs(x - SPAWN_X) < 7;
      if (!nearSpawn && this.get(x, top) === TURF) {
        this.growTree(x, top - 1, 4 + Math.floor(rng() * 3), rng);
      }
      x += 9 + Math.floor(rng() * 13);
    }

    // A pair of smaller trees ride the isle's crest.
    for (const tx of [this.island.cx - 24, this.island.cx + 30]) {
      let y = 0;
      while (y < this.h && this.get(tx, y) === AIR) y++;
      if (this.get(tx, y) === SKY_TURF && this.island.bottom[tx] > 0) {
        this.growTree(tx, y - 1, 2 + Math.floor(rng() * 2), rng);
      }
    }
  }

  growTree(x, baseY, height, rng) {
    for (let i = 1; i <= height; i++) this.set(x, baseY - i + 1, BARK);
    const crownY = baseY - height + 1;
    const r = 2 + Math.floor(rng() * 1.6);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r + r * 0.6) continue;
        if (this.get(x + dx, crownY + dy) === AIR) this.set(x + dx, crownY + dy, CANOPY);
      }
    }
  }

  findGems() {
    this.gems = [];
    let id = 0;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const block = this.get(x, y);
        if (!isGem(block)) continue;
        this.gems.push({ id: id++, x, y, kind: block === GEM ? 'deep' : 'sky', taken: false });
      }
    }
  }
}

// ---- deterministic noise helpers ----

export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth 1D value noise in [0, 1].
function valueNoise(rng) {
  const rows = new Float32Array(512);
  for (let i = 0; i < rows.length; i++) rows[i] = rng();
  return function (x) {
    const i = Math.floor(x);
    const f = x - i;
    const a = rows[((i % 512) + 512) % 512];
    const b = rows[(((i + 1) % 512) + 512) % 512];
    const t = f * f * (3 - 2 * f);
    return a * (1 - t) + b * t;
  };
}
