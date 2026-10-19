import { __resetForTests, enterProgressOf, inViewOf, onResize, pinProgressOf } from './layout';

describe('layout pure cores', () => {
  it('pinProgressOf', () => {
    expect(pinProgressOf({ top: 1000, h: 3000 }, 2000, 800)).toBeCloseTo(1000 / 2200);
    expect(pinProgressOf({ top: 0, h: 800 }, 50, 800)).toBe(0); // not taller than the window
    expect(pinProgressOf({ top: 0, h: 3000 }, 50, 0)).toBe(0); // zero-size window: finite, not NaN
  });
  it('enterProgressOf', () => {
    expect(enterProgressOf({ top: 900, h: 500 }, 500, 800)).toBe(0.5);
    expect(enterProgressOf({ top: 900, h: 500 }, 500, 0)).toBe(0);
  });
  it('inViewOf', () => {
    expect(inViewOf({ top: 0, h: 0 }, 0, 800)).toBe(false);
    expect(inViewOf({ top: 2000, h: 500 }, 0, 800, 1300)).toBe(true);
  });
});

describe('onResize', () => {
  let frames: FrameRequestCallback[] = [];
  beforeEach(() => {
    vi.useFakeTimers();
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    __resetForTests();
  });
  afterEach(() => {
    __resetForTests();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('calls live on the next frame, then full 200 ms after resizing stops', () => {
    const calls: boolean[] = [];
    const off = onResize((live) => calls.push(live));
    window.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('resize'));
    expect(frames).toHaveLength(1); // one live frame per burst of events
    frames.shift()!(0);
    expect(calls).toEqual([true]);
    vi.advanceTimersByTime(199);
    expect(calls).toEqual([true]);
    vi.advanceTimersByTime(1);
    expect(calls).toEqual([true, false]);
    off();
    window.dispatchEvent(new Event('resize'));
    frames.shift()?.(0);
    vi.advanceTimersByTime(200);
    expect(calls).toEqual([true, false]);
  });
});
