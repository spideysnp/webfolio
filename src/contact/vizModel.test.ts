import { bassOf, idleLevels, shouldSpawn, SPOKES, spokeLevel } from './vizModel';

it('has 64 spokes', () => expect(SPOKES).toBe(64));

describe('idleLevels', () => {
  it('is flat at 40 in calm', () => {
    const out = new Uint8Array(128);
    idleLevels(1234, true, out);
    expect(out.every((v) => v === 40)).toBe(true);
  });
  it('shimmers around 46 before play', () => {
    const out = new Uint8Array(128);
    idleLevels(0, false, out);
    expect(out[0]).toBe(46);
    expect(out[1]).toBe(Math.floor(46 + 30 * Math.sin(0.35)));
  });
});

it('bassOf averages bins 1 to 6 over 255', () => {
  const f = new Uint8Array(128);
  for (let i = 1; i <= 6; i++) f[i] = 255;
  f[0] = f[7] = 255;
  expect(bassOf(f)).toBe(1);
  f[1] = 0;
  expect(bassOf(f)).toBeCloseTo(5 / 6);
});

it('spokeLevel reads bin floor(i * 1.6) + 1', () => {
  const f = new Uint8Array(128);
  f[17] = 51;
  expect(spokeLevel(f, 10)).toBeCloseTo(0.2);
});

describe('shouldSpawn', () => {
  it('spawns on a strong, rising beat while playing', () => expect(shouldSpawn(0.6, 0.5, 0, true, false)).toBe(true));
  it.each([
    ['calm', [0.6, 0.5, 0, true, true]],
    ['not playing', [0.6, 0.5, 0, false, false]],
    ['quiet', [0.55, 0.4, 0, true, false]],
    ['not rising enough', [0.6, 0.56, 0, true, false]],
    ['60 bubbles already', [0.6, 0.5, 60, true, false]],
  ] as const)('not when %s', (_, [b, l, n, p, c]) => expect(shouldSpawn(b, l, n, p, c)).toBe(false));
});
