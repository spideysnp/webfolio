import { newFlow, stepFlow, stepHole, type Hole } from './liquidModel';
import { createMetalCPU, makeGap } from './metalCPU';

// a synthetic letter field (one round blob) instead of baking text, which jsdom can't
vi.mock('./metalGL', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./metalGL')>()),
  // eslint-disable-next-line require-yield
  *bakeFieldSteps(_name: string, _font: string, W: number, H: number) {
    const f = new Float32Array(W * H * 2);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const d = Math.hypot(x - W / 2, y - H / 2) / (H * 0.4);
        f[(y * W + x) * 2] = Math.max(0, Math.min(1, 1.5 - d));
        f[(y * W + x) * 2 + 1] = Math.max(0, Math.min(1, 1.3 - d));
      }
    return f;
  },
}));

/** A 2D context that keeps what was put on the canvas. */
function fakeCanvas(W: number, H: number) {
  const shown = new Uint8ClampedArray(W * H * 4);
  const ctx = {
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (img: ImageData, dx: number, dy: number, sx = 0, sy = 0, sw = img.width, sh = img.height) => {
      for (let y = sy; y < sy + sh; y++)
        for (let x = sx; x < sx + sw; x++)
          for (let c = 0; c < 4; c++) shown[((y + dy) * W + x + dx) * 4 + c] = img.data[(y * img.width + x) * 4 + c];
    },
  };
  const cv = document.createElement('canvas');
  vi.spyOn(cv, 'getContext').mockReturnValue(ctx as never);
  return { cv, shown };
}
const settle = () => new Promise((r) => setTimeout(r, 0));
async function baked(W: number, H: number) {
  const { cv, shown } = fakeCanvas(W, H);
  let ready = false;
  const r = createMetalCPU(cv, 'O', 'sans-serif', { ready: () => (ready = true) })!;
  r.resize(W, H);
  for (let i = 0; i < 200 && !ready; i++) await settle();
  expect(ready).toBe(true);
  return { r, shown };
}

describe('the CPU title', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows the rest image once baked', async () => {
    const { shown } = await baked(80, 40);
    // the blob is metal in the middle and clear in the corner
    expect(shown[(20 * 80 + 40) * 4 + 3]).toBeGreaterThan(200);
    expect(shown[3]).toBe(0);
  });

  it('a stir changes the picture, and once it settles it is exactly the rest image again', async () => {
    const W = 80, H = 40;
    const { r, shown } = await baked(W, H);
    const before = shown.slice();
    const flow = newFlow(W, H);
    let hole: Hole = { x: 0, y: 0, r: 0 };
    let changed = false;
    for (let i = 0; i < 20; i++) {
      const p = { x: 20 + i * 2, y: 20 };
      hole = stepHole(hole, p, 8, 16.7);
      stepFlow(flow, p, { x: 2, y: 0 }, 8, 16.7, false);
      r.draw({ hole, flow, tilt: { x: 0, y: 0 }, t: i / 60 });
      if (shown.some((v, k) => v !== before[k])) changed = true;
    }
    expect(changed).toBe(true);
    for (let i = 0; i < 600 && (hole.r > 0 || flow.active); i++) {
      hole = stepHole(hole, null, 8, 16.7);
      stepFlow(flow, null, { x: 0, y: 0 }, 8, 16.7, false);
      r.draw({ hole, flow, tilt: { x: 0, y: 0 }, t: 1 + i / 60 });
    }
    r.draw({ hole, flow, tilt: { x: 0, y: 0 }, t: 20 });
    expect(Array.from(shown)).toEqual(Array.from(before));
  });
});

it('returns null without a 2D context', () => {
  expect(createMetalCPU(document.createElement('canvas'), 'CIRILO', 'sans-serif')).toBeNull();
});

/** metalGL's gap() as written in the shader, with atan2 and sin. */
const sstep = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const reference = (dx: number, dy: number, r: number, t: number) => {
  const a = Math.atan2(dy, dx);
  const wob = 1 + 0.06 * Math.sin(a * 3 + t * 2.3) + 0.04 * Math.sin(a * 5 - t * 3.1);
  return 1.25 * (1 - sstep(0.55, 1.35, Math.hypot(dx, dy) / (r * wob)));
};

it('makeGap matches the shader gap without trig per pixel, everywhere around it', () => {
  for (const t of [0, 0.37, 2.9, 14.2]) {
    const gap = makeGap(100, 80, 34, t);
    for (let y = 20; y <= 140; y += 3) {
      for (let x = 30; x <= 170; x += 3) expect(gap(x, y)).toBeCloseTo(reference(x - 100, y - 80, 34, t), 9);
    }
    expect(gap(100, 80)).toBeCloseTo(reference(0, 0, 34, t), 9);
  }
});

it('makeGap is 0 for a closed gap and beyond the widest wobble', () => {
  expect(makeGap(0, 0, 0, 1)(0, 0)).toBe(0);
  expect(makeGap(0, 0, 34, 1)(34 * 1.35 * 1.1 + 0.01, 0)).toBe(0);
});
