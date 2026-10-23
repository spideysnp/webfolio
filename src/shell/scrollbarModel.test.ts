import { arrowStep, thumbGeometry } from './scrollbarModel';

it('is null when the page does not scroll or there is no track', () => {
  expect(thumbGeometry(800, 800, 0, 700)).toBeNull(); // page doesn't scroll
  expect(thumbGeometry(801, 800, 0, 700)).toBeNull();
  expect(thumbGeometry(8000, 800, 0, 0)).toBeNull();
});

it('sizes the knob to the window share and fills to its middle', () => {
  expect(thumbGeometry(8000, 800, 0, 700)).toEqual({ h: 70, y: 0, fill: 34 });
  expect(thumbGeometry(8000, 800, 7200, 700)).toEqual({ h: 70, y: 630, fill: 664 });
});

it('keeps a minimum knob of 44px', () => {
  expect(thumbGeometry(80000, 800, 0, 700)!.h).toBe(44); // minimum knob
});

it('steps the arrows by 0.6 of the window', () => {
  expect(arrowStep(800)).toBe(480);
});

it('sizes the knob in the track left above the arrow cap', () => {
  expect(thumbGeometry(8000, 800, 0, 674)).toEqual({ h: 67.4, y: 0, fill: 32.7 }); // track 700 - 26 cap
});
