import { __resetForTests, canvasDPR, sizeCanvas, sprite } from './canvas';

const setDPR = (v: number) =>
  Object.defineProperty(window, 'devicePixelRatio', { value: v, configurable: true, writable: true });

let getContext: ReturnType<typeof vi.fn>;

beforeEach(() => {
  __resetForTests();
  getContext = vi.fn(() => ({ setTransform: vi.fn() }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    getContext as unknown as HTMLCanvasElement['getContext'],
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  setDPR(1);
});

describe('canvasDPR', () => {
  it('caps the canvas DPR at 1.5', () => {
    setDPR(3);
    expect(canvasDPR()).toBe(1.5);
  });

  it('falls back to 1 when devicePixelRatio is missing, and re-reads it on every call', () => {
    setDPR(0);
    expect(canvasDPR()).toBe(1);
    setDPR(1.25);
    expect(canvasDPR()).toBe(1.25);
  });
});

describe('sizeCanvas', () => {
  it('sizes the backing store by the DPR', () => {
    setDPR(2);
    const cv = document.createElement('canvas');
    const g = sizeCanvas(cv, 100, 50);
    expect(cv.width).toBe(150);
    expect(cv.height).toBe(75);
    expect(cv.style.width).toBe('100px');
    expect(cv.style.height).toBe('50px');
    expect(g.setTransform).toHaveBeenCalledWith(1.5, 0, 0, 1.5, 0, 0);
  });

  it('rounds fractional backing-store sizes', () => {
    setDPR(1.5);
    const cv = document.createElement('canvas');
    sizeCanvas(cv, 33, 11);
    expect(cv.width).toBe(50); // 49.5 → 50
    expect(cv.height).toBe(17); // 16.5 → 17
  });
});

describe('sprite', () => {
  it('paints a sprite only once per key', () => {
    const paint = vi.fn();
    const a = sprite('k', 32, paint);
    const b = sprite('k', 32, paint);
    expect(paint).toHaveBeenCalledTimes(1);
    expect(paint).toHaveBeenCalledWith(expect.anything(), 32);
    expect(a).toBe(b);
    expect(a.width).toBe(32);
    expect(a.height).toBe(32);
  });

  it('paints a separate sprite for each key', () => {
    const paint = vi.fn();
    expect(sprite('a', 16, paint)).not.toBe(sprite('b', 16, paint));
    expect(paint).toHaveBeenCalledTimes(2);
  });
});
