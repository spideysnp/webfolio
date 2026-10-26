/**
 * The liquid-metal title's pure model: a round gap the pointer parts in the
 * letters (it opens under the pointer and flows shut when it leaves), and the
 * chrome reflection's slide. Rates are per 16.7 ms frame and scale with `dt`.
 */
export type Hole = { x: number; y: number; r: number };

/** Gap radius in px at vscale 1. */
export const HOLE_R = 34;

const FRAME_MS = 16.7;
const OPEN = 0.18;
const FOLLOW = 0.25;
const CLOSE = 0.12;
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
 * `px`/`py`: the pointer across the title, −1 to 1. `live`: 0 to 1, how much of the slow
 * drift to add; it is 1 only while the pointer is near the title or the gap is open, so a
 * title nobody is touching rests at { 0, 0 }. Returns the slide as fractions of the reflection's box.
 */
export function reflectOffset(px: number, py: number, live: number, t: number, calm: boolean): { dx: number; dy: number } {
  if (calm) return { dx: 0, dy: 0 };
  return { dx: 0.03 * px + 0.01 * live * Math.sin(t / 4000), dy: 0.02 * py };
}
