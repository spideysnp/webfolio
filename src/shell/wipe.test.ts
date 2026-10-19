import { bubbleX, bubbleY, floodFrame, makeFlood, wipeBubble } from './wipe';

describe('makeFlood', () => {
  it('makes 340 bubbles sorted small to big, from the mockup recipe', () => {
    const bubs = makeFlood(1000, 800, () => 0.5);
    expect(bubs).toHaveLength(340);
    const r = 5 + 0.5 ** 2.2 * 140;
    expect(bubs[0]).toMatchObject({ r, x: 500, y0: 800 + r + 600, sp: 0.85 + 0.25, sway: 6.5, wob: 0.05, wf: 130, ph: 3 });
    expect(new Set(bubs.map((b) => b.v))).toEqual(new Set([0, 1, 2, 3, 4, 5]));
    let n = 0;
    const seq = () => [0.9, 0.1][n++ % 2];
    const mixed = makeFlood(1000, 800, seq);
    for (let i = 1; i < mixed.length; i++) expect(mixed[i].r).toBeGreaterThanOrEqual(mixed[i - 1].r);
  });
});

describe('floodFrame', () => {
  it('covers once the water top is a tenth of the screen above the top, done after TOTAL + 80', () => {
    expect(floodFrame(0, 800)).toMatchObject({ covered: false, done: false });
    expect(floodFrame(402, 800).covered).toBe(false); // covered once 1.15 <= 3k, i.e. e >= 402.5 ms
    expect(floodFrame(403, 800).covered).toBe(true);
    expect(floodFrame(1130, 800).done).toBe(false);
    expect(floodFrame(1131, 800).done).toBe(true);
    expect(floodFrame(0, 800).top).toBeCloseTo(840);
    expect(floodFrame(5000, 800).k).toBe(1);
  });
});

describe('bubble motion', () => {
  it('rises with k and sways with time', () => {
    const b = makeFlood(1000, 800, () => 0.5)[0];
    expect(bubbleY(b, 0, 800)).toBe(b.y0);
    expect(bubbleY(b, 1, 800)).toBeCloseTo(b.y0 - 800 * 3.1 * b.sp);
    expect(bubbleX(b, 0)).toBeCloseTo(b.x + Math.sin(b.ph) * b.sway);
  });
});

describe('wipeBubble', () => {
  it('paints each of the six variants once, as a cached 160 px sprite', () => {
    const grad = () => ({ addColorStop: vi.fn() });
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (o, k: string) => (k in o ? o[k] : (o[k] = k.startsWith('create') ? vi.fn(grad) : vi.fn())),
      set: (o, k: string, v) => ((o[k] = v), true),
    });
    const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ctx) as never);
    const a = wipeBubble(2);
    expect(a.width).toBe(160);
    expect(wipeBubble(2)).toBe(a);
    expect(wipeBubble(3)).not.toBe(a);
    spy.mockRestore();
  });
});
