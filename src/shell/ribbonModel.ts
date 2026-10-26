/** Aurora ribbons: translucent green, teal and sky-blue light flowing down the right of every page. */
import { clamp } from '../engine/math';

export type Ribbon = {
  /** centre across the strip, as a fraction of its width */
  x: number;
  /** half width, as a fraction of the strip */
  w: number;
  /** how it snakes (f1, f2) and how often it twists (f3) */
  f1: number;
  f2: number;
  f3: number;
  /** drift speeds */
  s1: number;
  s2: number;
  s3: number;
  /** top and bottom colours, as 'r,g,b' */
  c1: string;
  c2: string;
};

export const RIBBONS: Ribbon[] = [
  { x: 0.55, w: 0.19, f1: 0.0036, f2: 0.0071, f3: 0.0024, s1: 1.0, s2: 0.7, s3: 0.8, c1: '110,240,160', c2: '80,210,255' },
  { x: 0.5, w: 0.12, f1: 0.0031, f2: 0.0063, f3: 0.0021, s1: 0.8, s2: 1.1, s3: 0.6, c1: '80,205,255', c2: '150,190,255' },
  { x: 0.6, w: 0.075, f1: 0.0042, f2: 0.0083, f3: 0.0029, s1: 1.25, s2: 0.6, s3: 1.0, c1: '170,255,120', c2: '110,240,200' },
  { x: 0.45, w: 0.04, f1: 0.0039, f2: 0.0077, f3: 0.0033, s1: 0.9, s2: 1.3, s3: 0.9, c1: '210,245,255', c2: '150,230,255' },
];

/** Edge points as flat [x0, y0, x1, y1, ...]. The signed half width makes the ribbon twist through itself. */
export function ribbonEdges(
  rb: Ribbon,
  i: number,
  W: number,
  H: number,
  ph: number,
  off: number,
  N = 64,
): { A: number[]; B: number[] } {
  const A: number[] = [];
  const B: number[] = [];
  for (let k = 0; k <= N; k++) {
    const y = -60 + (k / N) * (H + 120);
    const yy = y + off;
    const cx = W * (rb.x + 0.22 * Math.sin(yy * rb.f1 + ph * rb.s1 + i * 1.7) + 0.05 * Math.sin(yy * rb.f2 - ph * rb.s2 + i));
    const w = W * rb.w * Math.sin(yy * rb.f3 + ph * rb.s3 + i * 2.1);
    A.push(cx - w, y);
    B.push(cx + w, y);
  }
  return { A, B };
}

/** They scroll by at 0.3x, but on Home hold still once Say hi is reached. */
export const ribbonOffset = (page: string, sy: number, talkTop: number): number =>
  (page === '/' ? Math.min(sy, talkTop) : sy) * 0.3;

/** Slow drift, plus a boost while the user scrolls (not a glide, not in Say hi). */
export const phaseStep = (dy: number, inTalk: boolean, byUser: boolean): number =>
  0.004 + (inTalk || !byUser ? 0 : Math.abs(clamp(dy, -120, 120)) * 0.0025);
