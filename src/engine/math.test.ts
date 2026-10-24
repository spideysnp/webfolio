import { clamp, ease, lerp, seg, smooth, vscale } from './math';

describe('math', () => {
  it('clamps, lerps, segments, eases and smooths', () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(lerp(0, 10, 0.25)).toBe(2.5);
    expect(seg(0.5, 0.4, 0.6)).toBeCloseTo(0.5);
    expect(ease(0.5)).toBe(0.5);
    expect(smooth(0, 1, 0.5)).toBe(0.5);
  });
});

describe('vscale', () => {
  it('is 1 on a 1440 x 900 window and clamps to 0.4–1.3', () => {
    expect(vscale(1440, 900)).toBe(1);
    expect(vscale(200, 200)).toBe(0.4);
    expect(vscale(4000, 3000)).toBe(1.3);
  });
});
