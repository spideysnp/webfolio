import { describe, expect, it } from 'vitest';
import { RINGS, TOWERS } from './sceneModel';

describe('sceneModel', () => {
  it('towers stay inside the scene and read left to right', () => {
    expect(TOWERS).toHaveLength(12);
    TOWERS.forEach((t, i) => {
      expect(t.x).toBeGreaterThanOrEqual(0);
      expect(t.x + t.w).toBeLessThanOrEqual(1.02);
      expect(t.w).toBeGreaterThanOrEqual(0.03);
      expect(t.w).toBeLessThanOrEqual(0.11);
      expect(t.h).toBeGreaterThanOrEqual(0.08);
      expect(t.h).toBeLessThanOrEqual(0.38);
      if (i > 0) expect(t.x).toBeGreaterThan(TOWERS[i - 1].x);
    });
  });
  it('has four rings', () => {
    expect(RINGS).toHaveLength(4);
  });
});
