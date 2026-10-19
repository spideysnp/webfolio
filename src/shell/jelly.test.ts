import { hoverTarget, PILL_SPRING, pillScale, pillStretch, squishAt, SQUISH_START } from './jelly';

it('stretch grows with speed and is capped', () => {
  expect(pillStretch(0)).toBe(0);
  expect(pillStretch(420)).toBeCloseTo(0.1);
  expect(pillStretch(-2100)).toBe(0.18); // capped
});

it('scale is the width over the 100 px element, squashed by stretch and squish', () => {
  expect(pillScale(100, 0, 0)).toEqual({ sx: 1, sy: 1 });
  const { sx, sy } = pillScale(60, 0.1, 0.45);
  expect(sx).toBeCloseTo(0.6 * 1.1 * (1 - 0.45 * 0.12));
  expect(sy).toBeCloseTo((1 - 0.1 * 0.45) * (1 - 0.45 * 0.2));
});

it('the hover bubble takes the nearest link width and stays inside the links', () => {
  expect(hoverTarget(5, [{ left: 0, width: 60 }, { left: 64, width: 80 }])).toEqual({ x: 0, w: 60 });
  expect(hoverTarget(500, [{ left: 0, width: 60 }, { left: 64, width: 80 }])).toEqual({ x: 64, w: 80 });
  expect(hoverTarget(100, [{ left: 0, width: 60 }, { left: 64, width: 80 }])).toEqual({ x: 60, w: 80 });
});

it('squish decays like ×0.93 per 60 fps frame', () => {
  expect(squishAt(0)).toBe(SQUISH_START);
  expect(squishAt(1 / 60)).toBeCloseTo(SQUISH_START * 0.93, 3);
  expect(squishAt(10 / 60)).toBeCloseTo(SQUISH_START * 0.93 ** 10, 3);
});

it('the spring is the exact conversion of the mockup per-frame spring', () => {
  expect(PILL_SPRING).toEqual({ stiffness: 123.5, damping: 18.06, mass: 1 });
});
