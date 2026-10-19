/** Pure scalar helpers shared by every animated section. */

export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Progress of `p` through the window [a, b], clamped to 0..1. A degenerate window (a === b) is a step. */
export const seg = (p: number, a: number, b: number): number =>
  b === a ? (p >= b ? 1 : 0) : clamp((p - a) / (b - a), 0, 1);

/** Cubic ease-in-out. */
export const ease = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

/** Smoothstep of `x` between edges `a` and `b`. */
export const smooth = (a: number, b: number, x: number): number => {
  const t = seg(x, a, b);
  return t * t * (3 - 2 * t);
};
