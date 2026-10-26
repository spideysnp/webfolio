import { phaseStep, RIBBONS, ribbonEdges, ribbonOffset } from './ribbonModel';

it('has the four mockup ribbons', () => {
  expect(RIBBONS).toHaveLength(4);
  expect(RIBBONS[0]).toMatchObject({ x: 0.55, w: 0.19, c1: '110,240,160' });
});

it('ribbons scroll by at 0.3x and hold still from Say hi on', () => {
  expect(ribbonOffset('/', 5000, 4000)).toBeCloseTo(1200);
  expect(ribbonOffset('/', 100, 4000)).toBeCloseTo(30);
  expect(ribbonOffset('/contact', 500, 0)).toBeCloseTo(150);
  expect(ribbonOffset('/contact', 500, Infinity)).toBeCloseTo(150);
  expect(ribbonOffset('/', 500, Infinity)).toBeCloseTo(150);
});

it('phase: slow drift, scroll boost only from the user, none in Say hi', () => {
  expect(phaseStep(0, false, true)).toBeCloseTo(0.004);
  expect(phaseStep(50, false, true)).toBeCloseTo(0.004 + 50 * 0.0025);
  expect(phaseStep(-500, false, true)).toBeCloseTo(0.004 + 120 * 0.0025);
  expect(phaseStep(50, true, true)).toBeCloseTo(0.004);
  expect(phaseStep(50, false, false)).toBeCloseTo(0.004);
});

it('edges: N + 1 points per side, the ribbon twists (A and B swap sides)', () => {
  const { A, B } = ribbonEdges(RIBBONS[0], 0, 300, 700, 0, 0);
  expect(A).toHaveLength(65 * 2);
  expect(B).toHaveLength(65 * 2);
  expect(A[1]).toBe(-60);
  expect(A[A.length - 1]).toBeCloseTo(760);
  const signs = new Set<number>();
  for (let k = 0; k <= 64; k++) signs.add(Math.sign(B[k * 2] - A[k * 2]));
  expect(signs.has(1) && signs.has(-1)).toBe(true);
});
