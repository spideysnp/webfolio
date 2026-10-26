import { flowAt, HOLE_R, holeActive, newFlow, stepFlow, stepHole, type Hole } from './liquidModel';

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

it('opens at 0.18 and closes at 0.22 per 16.7 ms, snapping below 0.3', () => {
  expect(stepHole({ x: 0, y: 0, r: 10 }, { x: 0, y: 0 }, 20, F).r).toBeCloseTo(10 + 10 * 0.18);
  expect(stepHole({ x: 0, y: 0, r: 10 }, null, 20, F).r).toBeCloseTo(10 * 0.78);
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

describe('flow', () => {
  const R = 34, F = 16.7;
  const at = (f: ReturnType<typeof newFlow>, x: number, y: number) => flowAt(f, x, y);

  it('dragging the pointer pushes the metal along the way it moves', () => {
    const f = newFlow(1000, 260);
    for (let i = 0; i < 10; i++) stepFlow(f, { x: 400 + i * 6, y: 130 }, { x: 6, y: 0 }, R, F, false);
    expect(f.active).toBe(true);
    expect(at(f, 440, 130).x).toBeGreaterThan(5);
    // far from the pointer nothing moved
    expect(at(f, 900, 30)).toEqual({ x: 0, y: 0 });
  });

  it('a still pointer pushes the metal out from under it', () => {
    const f = newFlow(1000, 260);
    for (let i = 0; i < 10; i++) stepFlow(f, { x: 500, y: 130 }, { x: 0, y: 0 }, R, F, false);
    expect(at(f, 530, 130).x).toBeGreaterThan(0);
    expect(at(f, 470, 130).x).toBeLessThan(0);
  });

  it('when the pointer leaves it sloshes back past rest, then settles exactly at rest', () => {
    const f = newFlow(1000, 260);
    for (let i = 0; i < 10; i++) stepFlow(f, { x: 400 + i * 6, y: 130 }, { x: 6, y: 0 }, R, F, false);
    let min = Infinity;
    for (let i = 0; i < 40; i++) {
      stepFlow(f, null, { x: 0, y: 0 }, R, F, false);
      min = Math.min(min, at(f, 440, 130).x);
    }
    expect(min).toBeLessThan(0); // the wobble: it swings back past where it started
    for (let i = 0; i < 400; i++) stepFlow(f, null, { x: 0, y: 0 }, R, F, false);
    expect(f.active).toBe(false);
    expect(f.s.every((v) => v === 0)).toBe(true);
  });

  it('never pushes the metal further than 2.4 R', () => {
    const f = newFlow(1000, 260);
    for (let i = 0; i < 200; i++) stepFlow(f, { x: 500, y: 130 }, { x: 40, y: 0 }, R, F, false);
    for (let i = 0; i < f.s.length; i += 4) expect(Math.hypot(f.s[i], f.s[i + 1])).toBeLessThanOrEqual(R * 2.4 + 1e-3);
  });

  it('calm: at rest at once', () => {
    const f = newFlow(1000, 260);
    stepFlow(f, { x: 500, y: 130 }, { x: 10, y: 0 }, R, F, false);
    stepFlow(f, null, { x: 0, y: 0 }, R, F, true);
    expect(f.active).toBe(false);
    expect(f.s.every((v) => v === 0)).toBe(true);
  });
});
