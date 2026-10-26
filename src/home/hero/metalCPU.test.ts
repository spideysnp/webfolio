import { createMetalCPU } from './metalCPU';

it('returns null without a 2D context', () => {
  expect(createMetalCPU(document.createElement('canvas'), 'CIRILO', 'sans-serif')).toBeNull();
});
