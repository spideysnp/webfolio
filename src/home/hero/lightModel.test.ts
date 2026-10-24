import { leakValues, makeOrbs, sunRadius } from './lightModel';

it('leak: still at the top, peaks ~60% down, gone by 1.02', () => {
  expect(leakValues(0, false)).toEqual({ grow: 0, out: 1, k: 0 });
  expect(leakValues(0.62, false).k).toBeGreaterThan(0.9);
  expect(leakValues(1.02, false).out).toBe(0);
  expect(leakValues(1.05, false).out).toBe(0);
});

it('calm: the sun never grows', () => {
  expect(leakValues(0.6, true).grow).toBe(0);
  expect(leakValues(0.6, true).k).toBe(0);
});

it('sunRadius is 0.34 W at rest and 1.94 W fully grown', () => {
  expect(sunRadius(1000, 0)).toBeCloseTo(340);
  expect(sunRadius(1000, 1)).toBeCloseTo(1940);
});

it('makeOrbs makes 16 sun orbs and 10 line ghosts', () => {
  const orbs = makeOrbs(1000, () => 0.5);
  expect(orbs.filter((o) => o.kind === 'sun')).toHaveLength(16);
  expect(orbs.filter((o) => o.kind === 'line')).toHaveLength(10);
  const sun = orbs.find((o) => o.kind === 'sun')!;
  expect(sun.col).toBe('255,250,225');
  expect(sun.dist).toBeCloseTo(1000 * (0.02 + 0.5 ** 0.8 * 0.16));
});
