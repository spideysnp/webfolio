/**
 * Pure geometry for the HUD's graphic widgets. Randomness is seeded (mulberry32),
 * so a widget draws the same shape on every render, in every test.
 */

/** mulberry32: a small, fast, seeded 0..1 generator. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** The 0..1 progress of a stage that runs from `a` to `b` of the overall t. */
export const stage = (t: number, a: number, b: number): number => clamp01((t - a) / (b - a));

/** Cubic ease-out. */
export const ease = (t: number): number => 1 - (1 - clamp01(t)) ** 3;

/* ------------------------------------------------------------------ rings */

export const AQUA = '#5fd8ff';
export const SKY = '#2a8fe6';
export const LIME = '#8fe04a';
const RING_COLOURS = [AQUA, SKY, LIME] as const;

export type Arc = {
  /** centre-line radius, in units of the core's radius (0..1) */
  r: number;
  /** start angle, radians (0 = 3 o'clock, clockwise) */
  start: number;
  /** angular length, radians */
  sweep: number;
  /** stroke width, in core-radius units */
  width: number;
  colour: string;
  alpha: number;
  /** a ring of tick marks along it */
  ticks: boolean;
};

/**
 * `n` concentric arcs from the core outwards: aqua / sky / lime in turn at alpha 0.5–0.9,
 * sweeps between ~60% and a full turn, ticks on the 2nd and the 2nd-to-last. Every arc
 * (with its width) stays inside the unit circle and clear of the bubble at the centre.
 */
export function ringArcs(n: number, seed: number): Arc[] {
  const rand = rng(seed);
  const inner = 0.3;
  const outer = 0.94;
  const step = n > 1 ? (outer - inner) / (n - 1) : 0;
  return Array.from({ length: n }, (_, i) => {
    const width = 0.018 + rand() * 0.04;
    const r = inner + step * i + (rand() - 0.5) * step * 0.3;
    const full = rand() < 0.3;
    return {
      r: Math.min(r, 1 - width / 2 - 0.02),
      start: rand() * Math.PI * 2,
      sweep: full ? Math.PI * 2 : Math.PI * 2 * (0.6 + rand() * 0.35),
      width,
      colour: RING_COLOURS[i % RING_COLOURS.length],
      alpha: Math.round((0.5 + rand() * 0.4) * 100) / 100,
      ticks: i === 1 || i === n - 2,
    };
  });
}

/* ------------------------------------------------------------------ land mask */

/**
 * A coarse equirectangular land mask: 18 rows of 10° from 90°N, 36 columns of 10° from 180°W.
 * `#` is land. Enough to read as continents on a 250 px globe and a thumbnail world map.
 */
export const LAND_MASK: readonly string[] = [
  '............####....................',
  '.....###########...#....########....',
  '.########..#.##...##################',
  '..##.####.##.....##################.',
  '.....#######.....################...',
  '......#####......################...',
  '.......###......########.######.....',
  '.........##.....#######..#.##.#.....',
  '..........####...######.....##......',
  '..........#####....####.....#####...',
  '...........####....#####.......###..',
  '...........###.....###.......#####..',
  '...........##.......#........####...',
  '...........#......................#.',
  '...........#........................',
  '...........##.......................',
  '####################################',
  '####################################',
];
export const MASK_COLS = 36;
export const MASK_ROWS = 18;

/** Is (lon, lat) in degrees on land? */
export function isLand(lon: number, lat: number): boolean {
  const col = Math.min(MASK_COLS - 1, Math.max(0, Math.floor(((((lon + 180) % 360) + 360) % 360) / 10)));
  const row = Math.min(MASK_ROWS - 1, Math.max(0, Math.floor((90 - lat) / 10)));
  return LAND_MASK[row][col] === '#';
}

/* ------------------------------------------------------------------ globe */

export type GlobePoint = { x: number; y: number; z: number; lon: number; lat: number; land: boolean };

/**
 * `n` points spread evenly over the unit sphere (a Fibonacci lattice with a little seeded jitter).
 * y is up, z towards the viewer at lon 0; `land` comes from LAND_MASK.
 */
export function globePoints(n: number, seed: number): GlobePoint[] {
  const rand = rng(seed);
  const golden = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: n }, (_, i) => {
    const y = Math.max(-1, Math.min(1, 1 - ((i + 0.5) / n) * 2 + (rand() - 0.5) * (1 / n)));
    const rad = Math.sqrt(1 - y * y);
    const th = golden * i + (rand() - 0.5) * 0.02;
    const x = Math.cos(th) * rad;
    const z = Math.sin(th) * rad;
    const lat = (Math.asin(y) * 180) / Math.PI;
    const lon = (Math.atan2(x, z) * 180) / Math.PI;
    return { x, y, z, lon, lat, land: isLand(lon, lat) };
  });
}

/* ------------------------------------------------------------------ bars */

export type Rect = { x: number; y: number; w: number; h: number };

/** One bar per value (0..1) in a `w × h` box, bottom-aligned, `gap` apart; heights scale with `t`. */
export function barRects(values: readonly number[], w: number, h: number, gap: number, t = 1): Rect[] {
  const n = values.length;
  if (n === 0) return [];
  const bw = Math.max(0, (w - gap * (n - 1)) / n);
  const k = clamp01(t);
  return values.map((v, i) => {
    const bh = clamp01(v) * h * k;
    return { x: i * (bw + gap), y: h - bh, w: bw, h: bh };
  });
}

/** Segments of a bar `w` wide, one per share (normalised to the total), `gap` apart. */
export function segmentRects(shares: readonly number[], w: number, gap: number): { x: number; w: number }[] {
  const total = shares.reduce((s, v) => s + v, 0) || 1;
  const usable = w - gap * Math.max(0, shares.length - 1);
  const widths = shares.map((v) => (v / total) * usable);
  return widths.map((sw, i) => ({ x: widths.slice(0, i).reduce((s, v) => s + v + gap, 0), w: sw }));
}

/** SLIDERS: where each track starts and how long it is, in the widget's viewBox units. */
export const SLIDER_TRACK = { x0: 6, len: 108 } as const;

/* ------------------------------------------------------------------ wave */

/** The value at fractional index `i` of a looping series (linear between samples). */
export function sampleLoop(values: readonly number[], i: number): number {
  const n = values.length;
  if (n === 0) return 0;
  const f = ((i % n) + n) % n;
  const a = Math.floor(f);
  const b = (a + 1) % n;
  return values[a] + (values[b] - values[a]) * (f - a);
}

/**
 * One [x, y] per value across a `w × h` box (value 1 at the top), read `phase` samples
 * further along the looping series, so a growing phase scrolls it to the left.
 */
export function wavePath(values: readonly number[], w: number, h: number, phase = 0): [number, number][] {
  const n = values.length;
  const dx = n > 1 ? w / (n - 1) : 0;
  return values.map((_, i) => [i * dx, h - clamp01(sampleLoop(values, i + phase)) * h]);
}

/** An SVG path `d` through the points. */
export const pathD = (pts: readonly [number, number][]): string =>
  pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');

/* ------------------------------------------------------------------ scatter */

export type ScatterPoint = { x: number; y: number; size: number; alpha: number; phase: number };

/** `n` points on a noisy ring around (0, 0), radius about 0.72 of the unit box, in a seeded order. */
export function scatterPoints(n: number, seed: number): ScatterPoint[] {
  const rand = rng(seed);
  return Array.from({ length: n }, () => {
    const a = rand() * Math.PI * 2;
    // a sum of two uniforms: most points near the ring, a few strays
    const r = 0.72 + (rand() + rand() - 1) * 0.16;
    return {
      x: Math.cos(a) * r,
      y: Math.sin(a) * r,
      size: 0.6 + rand() * 0.8,
      alpha: 0.45 + rand() * 0.55,
      phase: rand() * Math.PI * 2,
    };
  });
}

/* ------------------------------------------------------------------ network */

export type NetNode = { name: string; ip: string; x: number; y: number };
export type Link = { from: number; to: number; x1: number; y1: number; x2: number; y2: number; len: number };

/**
 * The reference's diagram: every node links to the hub, the lowest node on screen
 * (largest y). Coordinates stay in the nodes' own units.
 */
export function networkLinks(nodes: readonly NetNode[]): Link[] {
  if (nodes.length < 2) return [];
  let hub = 0;
  nodes.forEach((n, i) => {
    if (n.y > nodes[hub].y) hub = i;
  });
  const h = nodes[hub];
  return nodes.flatMap((n, i) =>
    i === hub ? [] : [{ from: i, to: hub, x1: n.x, y1: n.y, x2: h.x, y2: h.y, len: Math.hypot(h.x - n.x, h.y - n.y) }],
  );
}

/* ------------------------------------------------------------------ svg arcs */

/** An SVG arc path of radius r from angle a0 sweeping `sweep` radians (clockwise), centred on (0, 0). */
export function arcD(r: number, a0: number, sweep: number): string {
  // a full turn would end on its start point, and SVG drops an arc whose ends coincide
  const s = Math.min(sweep, Math.PI * 2 - 0.01);
  const f = (v: number) => v.toFixed(3);
  const x0 = Math.cos(a0) * r;
  const y0 = Math.sin(a0) * r;
  const x1 = Math.cos(a0 + s) * r;
  const y1 = Math.sin(a0 + s) * r;
  const large = s > Math.PI ? 1 : 0;
  return `M${f(x0)} ${f(y0)} A${f(r)} ${f(r)} 0 ${large} 1 ${f(x1)} ${f(y1)}`;
}
