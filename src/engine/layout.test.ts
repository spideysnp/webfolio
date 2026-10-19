import {
  __resetForTests,
  enterProgressOf,
  inViewOf,
  layout,
  onLayoutChange,
  onResize,
  pinProgressOf,
  register,
} from './layout';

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

// Manual rAF queue whose cancel really removes the callback.
let frames = new Map<number, FrameRequestCallback>();
let nextId = 0;
const runFrames = () => {
  const due = [...frames.values()];
  frames = new Map();
  for (const f of due) f(0);
};

beforeEach(() => {
  vi.useFakeTimers();
  frames = new Map();
  nextId = 0;
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    frames.set(++nextId, cb);
    return nextId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  __resetForTests();
});
afterEach(() => {
  __resetForTests();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('layout store', () => {
  it('exposes its methods on the layout object', () => {
    for (const k of ['measure', 'register', 'box', 'pinProgress', 'enterProgress', 'inView', 'onResize', 'onLayoutChange'] as const)
      expect(typeof layout[k]).toBe('function');
  });

  it('measures the viewport on the first register, before any resize', () => {
    const el = document.createElement('section');
    document.body.append(el);
    layout.register('hero', el);
    expect(layout.vh).toBe(window.innerHeight);
    expect(layout.vw).toBe(window.innerWidth);
    expect(Number.isFinite(layout.pinProgress('hero'))).toBe(true);
    expect(Number.isFinite(layout.enterProgress('hero'))).toBe(true);
    expect(typeof layout.inView('hero')).toBe('boolean');
  });

  it('re-measures when the body changes size without a window resize', () => {
    let observed: ResizeObserverCallback | undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: ResizeObserverCallback) {
          observed = cb;
        }
        observe() {}
        disconnect() {}
      },
    );
    __resetForTests();
    const calls: boolean[] = [];
    onResize((live) => calls.push(live));
    register('hero', document.createElement('section'));
    layout.vh = 0;
    observed!([], {} as ResizeObserver);
    expect(layout.vh).toBe(window.innerHeight);
    expect(calls).toEqual([]); // resize callbacks are for window resizes only
  });
});

describe('onResize', () => {
  it('calls live on the next frame, then full 200 ms after resizing stops', () => {
    const calls: boolean[] = [];
    const off = onResize((live) => calls.push(live));
    window.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('resize'));
    expect(frames.size).toBe(1); // one live frame per burst of events
    runFrames();
    expect(calls).toEqual([true]);
    vi.advanceTimersByTime(199);
    expect(calls).toEqual([true]);
    vi.advanceTimersByTime(1);
    expect(calls).toEqual([true, false]);
    off();
    window.dispatchEvent(new Event('resize'));
    runFrames();
    vi.advanceTimersByTime(200);
    expect(calls).toEqual([true, false]);
  });

  it('never delivers live after the settle call', () => {
    const calls: boolean[] = [];
    onResize((live) => calls.push(live));
    window.dispatchEvent(new Event('resize'));
    vi.advanceTimersByTime(200); // frame never ran (e.g. background tab)
    runFrames();
    expect(calls).toEqual([false]);
  });
});

describe('onLayoutChange', () => {
  it('onLayoutChange fires once on the next frame after the body observer re-measures', () => {
    let observed: ResizeObserverCallback | undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: ResizeObserverCallback) {
          observed = cb;
        }
        observe() {}
        disconnect() {}
      },
    );
    __resetForTests();
    const cb = vi.fn();
    const off = onLayoutChange(cb);
    register('hero', document.createElement('section'));
    observed!([], {} as ResizeObserver);
    observed!([], {} as ResizeObserver);
    expect(cb).not.toHaveBeenCalled(); // not synchronously
    runFrames();
    expect(cb).toHaveBeenCalledTimes(1); // two re-measures in one frame → one call
    runFrames();
    expect(cb).toHaveBeenCalledTimes(1);
    off();
    observed!([], {} as ResizeObserver);
    runFrames();
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('onLayoutChange fires after the resize settle', () => {
    const cb = vi.fn();
    onLayoutChange(cb);
    window.dispatchEvent(new Event('resize'));
    runFrames(); // live resize frame only
    expect(cb).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    runFrames();
    expect(cb).toHaveBeenCalledTimes(1);
  });
});
