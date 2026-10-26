/** The hero's sun, bokeh and light leak: the scroll curve, the sun's size, and the orb field. */
import { smooth } from '../../engine/math';

export type Orb = {
  kind: 'sun' | 'line';
  col: string;
  r: number;
  a: number;
  ph: number;
  /** sun orbs: angle round the sun, distance from it, spin per frame */
  ang: number;
  dist: number;
  spin: number;
  /** line ghosts: position along the sun-to-centre line, sideways offset */
  t: number;
  off: number;
};

export const ORB_COLS = ['255,250,225', '200,240,255', '210,255,190', '255,225,240', '255,240,190', '220,210,255'];

/** `s = scrollY / viewport height`. Still at the top, swells to a leak ~60% down, gone by 1.02. */
export function leakValues(s: number, calm: boolean): { grow: number; out: number; k: number } {
  const grow = calm ? 0 : smooth(0, 0.62, s);
  const out = 1 - smooth(0.72, 1.02, s);
  return { grow, out, k: grow * out };
}

export const sunRadius = (W: number, grow: number): number => W * (0.34 + 1.6 * grow ** 1.3);

/** A soft cluster of out-of-focus light hugging the sun, and lens ghosts strung along the line through the frame. */
export function makeOrbs(W: number, rand: () => number = Math.random): Orb[] {
  const orbs: Orb[] = [];
  const base = { ang: 0, dist: 0, spin: 0, t: 0, off: 0 };
  for (let i = 0; i < 16; i++) {
    orbs.push({
      ...base,
      kind: 'sun',
      ang: rand() * 6.283,
      dist: W * (0.02 + rand() ** 0.8 * 0.16),
      spin: (rand() - 0.5) * 0.0004,
      r: 8 + rand() ** 1.6 * 46,
      col: ORB_COLS[i % ORB_COLS.length],
      a: 0.08 + rand() * 0.2,
      ph: rand() * 6,
    });
  }
  for (let i = 0; i < 10; i++) {
    orbs.push({
      ...base,
      kind: 'line',
      t: 0.25 + i * 0.17 + rand() * 0.06,
      off: (rand() - 0.5) * 26,
      r: 14 + rand() * 70,
      col: ORB_COLS[(i * 2) % ORB_COLS.length],
      a: 0.05 + rand() * 0.1,
      ph: rand() * 6,
    });
  }
  return orbs;
}
