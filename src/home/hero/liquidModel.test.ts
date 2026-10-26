import { HOLE_R, holeActive, MAX_DROPS, newDrops, stepDrops, stepHole, type Hole } from './liquidModel';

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

describe('droplets', () => {
  const R = 34, F = 16.7;
  const open: Hole = { x: 100, y: 100, r: R };
  const shut: Hole = { x: 100, y: 100, r: 0 };
  const everywhere = () => 1;
  let seed = 1;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  beforeEach(() => {
    seed = 1;
  });

  it('bud off the gap only where there is metal', () => {
    const bare = newDrops();
    stepDrops(bare, { x: 100, y: 100 }, open, R, F, () => 0, rand);
    expect(bare.drops).toHaveLength(0);
    const st = newDrops();
    stepDrops(st, { x: 100, y: 100 }, open, R, F, everywhere, rand);
    expect(st.drops.length).toBeGreaterThan(0);
    for (const d of st.drops) expect(Math.hypot(d.x - 100, d.y - 100)).toBeLessThan(R * 1.2);
  });

  it('spread out away from the pointer while it stays', () => {
    const st = newDrops();
    stepDrops(st, { x: 100, y: 100 }, open, R, F, everywhere, rand);
    const before = st.drops.map((d) => Math.hypot(d.x - 100, d.y - 100));
    for (let i = 0; i < 40; i++) stepDrops(st, { x: 100, y: 100 }, open, R, F, everywhere, rand);
    st.drops.forEach((d, i) => expect(Math.hypot(d.x - 100, d.y - 100)).toBeGreaterThan(before[i] + R * 0.5));
  });

  it('never more than MAX_DROPS, however far the pointer travels', () => {
    const st = newDrops();
    for (let i = 0; i < 400; i++) stepDrops(st, { x: 100 + i * 5, y: 100 }, { x: 100 + i * 5, y: 100, r: R }, R, F, everywhere, rand);
    expect(st.drops.length).toBeLessThanOrEqual(MAX_DROPS);
  });

  it('flow back and are gone once the pointer leaves and the gap shuts', () => {
    const st = newDrops();
    for (let i = 0; i < 30; i++) stepDrops(st, { x: 100 + i * 4, y: 100 }, { x: 100 + i * 4, y: 100, r: R }, R, F, everywhere, rand);
    expect(st.drops.length).toBeGreaterThan(4);
    for (let i = 0; i < 30; i++) stepDrops(st, null, open, R, F, everywhere, rand);
    // on their way home, closer than they were pushed
    for (const d of st.drops) expect(Math.hypot(d.x - d.hx, d.y - d.hy)).toBeLessThan(R * 2);
    for (let i = 0; i < 240; i++) stepDrops(st, null, shut, R, F, everywhere, rand);
    expect(st.drops).toHaveLength(0);
  });
});
