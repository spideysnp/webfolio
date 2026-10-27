import { createMetalCPU, makeGap } from './metalCPU';

it('returns null without a 2D context', () => {
  expect(createMetalCPU(document.createElement('canvas'), 'CIRILO', 'sans-serif')).toBeNull();
});

/** metalGL's gap() as written in the shader, with atan2 and sin. */
const sstep = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const reference = (dx: number, dy: number, r: number, t: number) => {
  const a = Math.atan2(dy, dx);
  const wob = 1 + 0.06 * Math.sin(a * 3 + t * 2.3) + 0.04 * Math.sin(a * 5 - t * 3.1);
  return 1.25 * (1 - sstep(0.55, 1.35, Math.hypot(dx, dy) / (r * wob)));
};

it('makeGap matches the shader gap without trig per pixel, everywhere around it', () => {
  for (const t of [0, 0.37, 2.9, 14.2]) {
    const gap = makeGap(100, 80, 34, t);
    for (let y = 20; y <= 140; y += 3) {
      for (let x = 30; x <= 170; x += 3) expect(gap(x, y)).toBeCloseTo(reference(x - 100, y - 80, 34, t), 9);
    }
    expect(gap(100, 80)).toBeCloseTo(reference(0, 0, 34, t), 9);
  }
});

it('makeGap is 0 for a closed gap and beyond the widest wobble', () => {
  expect(makeGap(0, 0, 0, 1)(0, 0)).toBe(0);
  expect(makeGap(0, 0, 34, 1)(34 * 1.35 * 1.1 + 0.01, 0)).toBe(0);
});
