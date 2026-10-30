import { bubScale, bubbleTransform, popImpulse, rescale, spawn, step, type BubbleState, type World } from './bubbleModel';
import { vscale } from '../../engine/math';

const W = 1000;
const H = 800;
const world = (over: Partial<World> = {}): World => ({ W, H, pointer: null, calm: false, t: 0, rand: () => 0.99, ...over });
const mk = (id: number, x: number, y: number, r: number, over: Partial<BubbleState> = {}): BubbleState => ({
  ...spawn(id, W, H, 1, true, () => 0.5),
  id, base: r, r, full: r, x, y, vx: 0, vy: 0, rise: 1, ...over,
});

describe('scales', () => {
  it('vscale clamps to 0.4–1.3 and bubScale to 0.5–1.15', () => {
    expect(vscale(1440, 900)).toBe(1);
    expect(vscale(200, 200)).toBe(0.4);
    expect(vscale(4000, 3000)).toBe(1.3);
    expect(bubScale(1440, 900)).toBe(1);
    expect(bubScale(200, 200)).toBe(0.5);
    expect(bubScale(4000, 3000)).toBe(1.15);
  });
});

describe('spawn', () => {
  it('puts initial bubbles anywhere in the hero and later ones just below it', () => {
    const a = spawn(1, W, H, 1, true, () => 0.5);
    expect(a.base).toBeCloseTo((34 + 0.5 ** 1.25 * 180) / 2);
    expect(a.y).toBeGreaterThanOrEqual(0);
    expect(a.y).toBeLessThanOrEqual(H);
    expect(a.x).toBeGreaterThanOrEqual(a.r);
    expect(a.x).toBeLessThanOrEqual(W - a.r);
    expect(a.rise).toBeCloseTo(0.6 + 0.5 * 0.7);
    expect(a.host).toBeNull();
    const b = spawn(2, W, H, 0.5, false, () => 0.5);
    expect(b.y).toBe(H + b.r);
    expect(b.r).toBeCloseTo(b.base * 0.5);
  });
});

describe('step', () => {
  it('a free bubble rises toward its rise speed', () => {
    const s = mk(1, 500, 400, 20, { rise: 1 });
    const t = new Set<string>();
    for (let i = 0; i < 200; i++) {
      s.y = 400;
      step([s], world({ t: i * 16 }), t);
    }
    expect(s.vy).toBeGreaterThan(-1.05);
    expect(s.vy).toBeLessThan(-0.95);
  });

  it('the pointer pushes a nearby bubble away', () => {
    const s = mk(1, 500, 400, 20);
    step([s], world({ pointer: { x: 480, y: 400 } }), new Set());
    expect(s.vx).toBeGreaterThan(0);
  });

  it('two overlapping bubbles squash and ease apart, never jumping', () => {
    const a = mk(1, 500, 400, 30);
    const b = mk(2, 520, 400, 30); // 40 px of overlap
    const touching = new Set<string>();
    let prev = { ax: a.x, bx: b.x };
    step([a, b], world(), touching);
    expect(a.sq).toBeGreaterThan(0);
    expect(b.sq).toBeGreaterThan(0);
    for (let i = 0; i < 60; i++) {
      // no frame moves either by more than the push step plus its own motion (a few px)
      expect(Math.abs(a.x - prev.ax)).toBeLessThan(6);
      expect(Math.abs(b.x - prev.bx)).toBeLessThan(6);
      prev = { ax: a.x, bx: b.x };
      step([a, b], world(), touching);
    }
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThanOrEqual(59.9);
  });

  it('a small bubble meeting a big one can stick and ride along', () => {
    const big = mk(1, 500, 400, 60);
    const small = mk(2, 550, 400, 10);
    step([big, small], world({ rand: () => 0.1 }), new Set());
    expect(small.host).toBe(big);
    big.vx = 1;
    big.vy = 0;
    const x0 = big.x;
    let prevD = Math.hypot(small.x - big.x, small.y - big.y);
    for (let i = 0; i < 30; i++) {
      step([big, small], world({ rand: () => 0.1, t: i * 16 }), new Set());
      // it settles onto the surface a little each frame, never snapping
      const d = Math.hypot(small.x - big.x, small.y - big.y);
      expect(Math.abs(d - prevD)).toBeLessThan(3);
      prevD = d;
    }
    expect(small.host).toBe(big);
    expect(big.x).toBeGreaterThan(x0 + 5);
    // riding along on the host's surface
    expect(Math.hypot(small.x - big.x, small.y - big.y)).toBeCloseTo(small.relT, 0);
  });

  it('never more than 2 riders on one bubble', () => {
    const big = mk(1, 500, 400, 80);
    const smalls = [2, 3, 4, 5].map((id, i) => mk(id, 500 + 85 * Math.cos(i * 1.5), 400 + 85 * Math.sin(i * 1.5), 8));
    step([big, ...smalls], world({ rand: () => 0.1 }), new Set());
    expect(smalls.filter((s) => s.host === big).length).toBeLessThanOrEqual(2);
    expect(smalls.filter((s) => s.host === big).length).toBe(2);
  });

  it('a bubble leaving the top comes back at the bottom', () => {
    const s = mk(1, 500, -60, 20);
    step([s], world({ rand: () => 0.5 }), new Set());
    expect(s.y).toBe(H + 20);
    expect(s.vx).toBe(0);
    expect(s.vy).toBe(0);
  });

  it('calm moves nothing and sticks nothing', () => {
    const big = mk(1, 500, 400, 60);
    const small = mk(2, 550, 400, 10);
    const before = [big.x, big.y, small.x, small.y];
    step([big, small], world({ calm: true, rand: () => 0.1 }), new Set());
    expect([big.x, big.y, small.x, small.y]).toEqual(before);
    expect(small.host).toBeNull();
  });

  it('a rider slips off when its time is up', () => {
    const big = mk(1, 500, 400, 60);
    const small = mk(2, 560, 400, 10, { host: big, until: 100, relA: 0, relD: 62, drift: 0 });
    step([big, small], world({ t: 200 }), new Set());
    expect(small.host).toBeNull();
  });
});

describe('rescale', () => {
  it('resizes every bubble and pulls it back inside', () => {
    const s = mk(1, 990, 400, 40, { base: 40 });
    const far = mk(2, 100, 5000, 40, { base: 40 });
    rescale([s, far], 0.5, W, H);
    expect(s.r).toBe(20);
    expect(s.full).toBe(20);
    expect(s.x).toBeLessThanOrEqual(W - 20);
    expect(far.y).toBe(H + 20);
  });
});

describe('popImpulse', () => {
  it('pushes neighbours within 4r away and sets wob', () => {
    const p = mk(1, 500, 400, 20);
    const near = mk(2, 540, 400, 10);
    const far = mk(3, 700, 400, 10);
    popImpulse([p, near, far], p);
    expect(near.vx).toBeGreaterThan(0);
    expect(near.wob).toBe(1);
    expect(far.vx).toBe(0);
    expect(p.vx).toBe(0);
  });
});

describe('bubbleTransform', () => {
  it('writes the mockup translate/rotate/scale/rotate string', () => {
    const s = mk(1, 100, 100, 20, { sq: 0.2, ang: 0, wob: 0, ph: 0 });
    expect(bubbleTransform(s, 0, true)).toBe('translate(80px, 80px) rotate(0deg) scale(0.91, 1.05) rotate(0deg)');
  });
});

describe('bubbleTransform in calm', () => {
  it('ignores wobble and breathing, so a nudged bubble stays still', () => {
    const s = mk(1, 100, 100, 20, { wob: 1, ph: 1 });
    const a = bubbleTransform(s, 0, true);
    expect(bubbleTransform(s, 1234, true)).toBe(a);
    expect(a).toBe('translate(80px, 80px) rotate(0deg) scale(1, 1) rotate(0deg)');
  });
});
