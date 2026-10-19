import { clamp, ease, lerp, seg, smooth } from './math';

describe('math', () => {
  it('clamps, lerps, segments, eases and smooths', () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(lerp(0, 10, 0.25)).toBe(2.5);
    expect(seg(0.5, 0.4, 0.6)).toBeCloseTo(0.5);
    expect(ease(0.5)).toBe(0.5);
    expect(smooth(0, 1, 0.5)).toBe(0.5);
  });
});
