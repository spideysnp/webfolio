import { blurField, blurFieldSteps } from './metalGL';

it('blurField keeps the total and spreads a point smoothly both ways', () => {
  const W = 41, H = 41;
  const src = new Float32Array(W * H);
  src[20 * W + 20] = 1;
  const out = blurField(src, W, H, 4);
  const sum = out.reduce((a, b) => a + b, 0);
  expect(sum).toBeCloseTo(1, 3);
  const at = (x: number, y: number) => out[y * W + x];
  // peaked in the middle, falling off evenly in every direction
  expect(at(20, 20)).toBeGreaterThan(at(23, 20));
  expect(at(23, 20)).toBeGreaterThan(at(27, 20));
  expect(at(23, 20)).toBeCloseTo(at(20, 23), 6);
  expect(at(17, 20)).toBeCloseTo(at(23, 20), 6);
});

it('blurField leaves a flat image flat', () => {
  const out = blurField(new Float32Array(30 * 10).fill(0.7), 30, 10, 3);
  for (const v of out) expect(v).toBeCloseTo(0.7, 5);
});

it('blurFieldSteps yields after each of its six passes and ends with the same blur', () => {
  const W = 30, H = 20;
  const src = new Float32Array(W * H).map((_, i) => (i * 7919) % 13 / 13);
  const job = blurFieldSteps(src, W, H, 2);
  let yields = 0;
  let r = job.next();
  while (!r.done) {
    yields++;
    r = job.next();
  }
  expect(yields).toBe(6);
  expect([...r.value]).toEqual([...blurField(src, W, H, 2)]);
});
