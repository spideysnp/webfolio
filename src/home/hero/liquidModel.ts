/**
 * The liquid-metal title's pure model: a round gap the pointer parts in the
 * letters (it opens under the pointer and flows shut when it leaves). Rates are
 * per 16.7 ms frame and scale with `dt`.
 */
export type Hole = { x: number; y: number; r: number };

/** Gap radius in px at vscale 1. */
export const HOLE_R = 34;

const FRAME_MS = 16.7;
const OPEN = 0.18;
const FOLLOW = 0.25;
const CLOSE = 0.22;
const SNAP = 0.3;

/** The fraction of the way covered in `dt` ms at `rate` per frame. */
const ease = (rate: number, dt: number) => 1 - (1 - rate) ** (dt / FRAME_MS);

export function stepHole(h: Hole, target: { x: number; y: number } | null, R: number, dt: number): Hole {
  if (!target) {
    const r = h.r - h.r * ease(CLOSE, dt);
    return { x: h.x, y: h.y, r: r < SNAP ? 0 : r };
  }
  // a closed gap opens where the pointer is instead of sliding over from where it last shut
  if (h.r === 0) return { x: target.x, y: target.y, r: R * ease(OPEN, dt) };
  const f = ease(FOLLOW, dt);
  return { x: h.x + (target.x - h.x) * f, y: h.y + (target.y - h.y) * f, r: h.r + (R - h.r) * ease(OPEN, dt) };
}

export const holeActive = (h: Hole): boolean => h.r > 0;

/**
 * The liquid's flow: a coarse grid of displacements under the letters. The pointer pushes
 * the metal along the way it moves (and a little out from under it), so dragging through
 * the letters smears and stretches them like water; where they stretch thin they neck and
 * pinch off into drops on their own. Every cell springs back to rest, a little under-damped,
 * so the metal sloshes back with a wobble and settles exactly where it was. Neighbouring
 * cells pull on each other, so the push spreads and stays smooth. Displacements are in px.
 */
export type Flow = {
  cols: number;
  rows: number;
  /** Cell size in px. */
  cell: number;
  /** Displacement (x, y) and velocity (x, y) per cell, interleaved: [dx, dy, vx, vy, …]. */
  s: Float32Array;
  /** Anything still moving. */
  active: boolean;
};

/** About this many cells across the title. */
const FLOW_COLS = 96;
/** How strongly the pointer's motion drags the metal, and how hard it pushes out from under it. */
const DRAG = 0.32;
const SPREAD = 0.045;
/** The pointer's reach, × R. */
const FLOW_REACH = 2.2;
/** Spring back to rest and damping, per 16.7 ms: under-damped, so it wobbles once or twice. */
const SPRING = 0.07;
const DAMP = 0.86;
/** How much each cell follows its neighbours, per 16.7 ms. */
const SMOOTH = 0.18;
/** Furthest the metal is ever pushed, × R. */
const MAX_PUSH = 1.6;

export function newFlow(w: number, h: number): Flow {
  const cell = Math.max(4, w / FLOW_COLS);
  const cols = Math.ceil(w / cell) + 1, rows = Math.ceil(h / cell) + 1;
  return { cols, rows, cell, s: new Float32Array(cols * rows * 4), active: false };
}

/** The displacement at a point (px), bilinear between cells. */
export function flowAt(f: Flow, x: number, y: number): { x: number; y: number } {
  const gx = Math.min(f.cols - 1.001, Math.max(0, x / f.cell)), gy = Math.min(f.rows - 1.001, Math.max(0, y / f.cell));
  const x0 = Math.floor(gx), y0 = Math.floor(gy), tx = gx - x0, ty = gy - y0;
  const at = (cx: number, cy: number, c: number) => f.s[(cy * f.cols + cx) * 4 + c];
  const lerp2 = (c: number) =>
    (at(x0, y0, c) * (1 - tx) + at(x0 + 1, y0, c) * tx) * (1 - ty) + (at(x0, y0 + 1, c) * (1 - tx) + at(x0 + 1, y0 + 1, c) * tx) * ty;
  return { x: lerp2(0), y: lerp2(1) };
}

/**
 * One step. `pointer` is null when nobody is touching the title; `move` is how far it moved
 * since the last step (px). Calm: everything at rest.
 */
export function stepFlow(f: Flow, pointer: { x: number; y: number } | null, move: { x: number; y: number }, R: number, dt: number, calm: boolean): void {
  if (calm) {
    if (f.active) f.s.fill(0);
    f.active = false;
    return;
  }
  if (!pointer && !f.active) return;
  const k = dt / FRAME_MS, s = f.s, { cols, rows, cell } = f;
  if (pointer) {
    const reach = R * FLOW_REACH;
    const c0 = Math.max(0, Math.floor((pointer.x - reach) / cell)), c1 = Math.min(cols - 1, Math.ceil((pointer.x + reach) / cell));
    const r0 = Math.max(0, Math.floor((pointer.y - reach) / cell)), r1 = Math.min(rows - 1, Math.ceil((pointer.y + reach) / cell));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const dx = c * cell - pointer.x, dy = r * cell - pointer.y, d = Math.hypot(dx, dy);
        if (d >= reach) continue;
        const fall = (1 - d / reach) ** 2, i = (r * cols + c) * 4;
        // dragged along with the pointer, and pushed a little out from under it
        s[i + 2] += (move.x * DRAG + (dx / (d || 1)) * R * SPREAD) * fall;
        s[i + 3] += (move.y * DRAG + (dy / (d || 1)) * R * SPREAD) * fall;
      }
    }
  }
  // neighbours pull on each other (a cheap blur of the velocities), so the push spreads smoothly
  const sm = 1 - (1 - SMOOTH) ** k;
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      const i = (r * cols + c) * 4;
      for (const o of [2, 3]) {
        const avg = (s[i + o - 4] + s[i + o + 4] + s[i + o - cols * 4] + s[i + o + cols * 4]) / 4;
        s[i + o] += (avg - s[i + o]) * sm;
      }
    }
  }
  const damp = DAMP ** k, max = R * MAX_PUSH;
  let moving = 0;
  for (let i = 0; i < s.length; i += 4) {
    s[i + 2] = (s[i + 2] - s[i] * SPRING * k) * damp;
    s[i + 3] = (s[i + 3] - s[i + 1] * SPRING * k) * damp;
    s[i] += s[i + 2] * k;
    s[i + 1] += s[i + 3] * k;
    const m = Math.hypot(s[i], s[i + 1]);
    if (m > max) {
      s[i] *= max / m;
      s[i + 1] *= max / m;
    }
    moving = Math.max(moving, m, Math.abs(s[i + 2]) + Math.abs(s[i + 3]));
  }
  f.active = moving > 0.05;
  if (!f.active) s.fill(0);
}
