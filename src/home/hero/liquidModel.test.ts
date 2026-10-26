import { HOLE_R, holeActive, reflectOffset, stepHole, type Hole } from './liquidModel';

const F = 16.7;

it('the hole opens to R under the pointer and flows shut when it leaves', () => {
  expect(HOLE_R).toBe(34);
  let h: Hole = { x: 0, y: 0, r: 0 };
  expect(holeActive(h)).toBe(false);
  for (let i = 0; i < 30; i++) h = stepHole(h, { x: 400, y: 120 }, 34, F);
  expect(h.r).toBeCloseTo(34, 0);
  expect(holeActive(h)).toBe(true);
  const at = { x: h.x, y: h.y };
  for (let i = 0; i < 60; i++) h = stepHole(h, null, 34, F);
  expect(h.r).toBe(0);
  expect(holeActive(h)).toBe(false);
  expect({ x: h.x, y: h.y }).toEqual(at); // x/y stay put while it closes
});

it('opens at 0.18 and closes at 0.12 per 16.7 ms, snapping below 0.3', () => {
  expect(stepHole({ x: 0, y: 0, r: 10 }, { x: 0, y: 0 }, 20, F).r).toBeCloseTo(10 + 10 * 0.18);
  expect(stepHole({ x: 0, y: 0, r: 10 }, null, 20, F).r).toBeCloseTo(10 * 0.88);
  expect(stepHole({ x: 0, y: 0, r: 0.33 }, null, 20, F).r).toBe(0);
  // two 16.7 ms steps equal one 33.3 ms step
  const two = stepHole(stepHole({ x: 0, y: 0, r: 10 }, null, 20, F), null, 20, F).r;
  expect(stepHole({ x: 0, y: 0, r: 10 }, null, 20, 2 * F).r).toBeCloseTo(two);
});

it('the hole follows the pointer smoothly', () => {
  const h = stepHole({ x: 100, y: 50, r: 30 }, { x: 200, y: 150 }, 34, F);
  expect(h.x).toBeCloseTo(125);
  expect(h.y).toBeCloseTo(75);
});

it('a closed hole opens where the pointer is rather than sliding over', () => {
  const h = stepHole({ x: 100, y: 50, r: 0 }, { x: 600, y: 150 }, 34, F);
  expect(h.x).toBe(600);
  expect(h.y).toBe(150);
});

it('reflection slides with the pointer, still in calm', () => {
  expect(reflectOffset(1, -1, 1, 0, false)).toEqual({ dx: 0.03, dy: -0.02 });
  const t = 4000 * (Math.PI / 2);
  const o = reflectOffset(0, 0.5, 1, t, false);
  expect(o.dx).toBeCloseTo(0.01);
  expect(o.dy).toBeCloseTo(0.01);
  expect(reflectOffset(1, 1, 1, t, true)).toEqual({ dx: 0, dy: 0 });
});

it('the drift scales with live and is gone at rest', () => {
  const t = 4000 * (Math.PI / 2);
  expect(reflectOffset(0, 0, 0.5, t, false).dx).toBeCloseTo(0.005);
  // nobody near the title: no drift at any time, so nothing to rewrite
  for (const tt of [0, 1234, t, 99999]) expect(reflectOffset(0, 0, 0, tt, false)).toEqual({ dx: 0, dy: 0 });
});
