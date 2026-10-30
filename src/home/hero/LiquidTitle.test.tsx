import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { setCalm } from '../../engine/calm';
import { layout } from '../../engine/layout';
import { setShell } from '../../shell/shellState';
import LiquidTitle from './LiquidTitle';
import { createMetalCPU } from './metalCPU';
import { createMetal, type MetalFrame } from './metalGL';

vi.mock('./metalGL', () => ({ createMetal: vi.fn() }));
vi.mock('./metalCPU', () => ({ createMetalCPU: vi.fn(() => null) }));
// the WebGL warm-up and the idle wait, done at once (a sync thenable, a sync idle callback)
vi.mock('./glWarmup', () => ({ warmWebGL: () => ({ then: (f: () => void) => f() }) }));

let queue: FrameRequestCallback[] = [];
const frame = (t: number) =>
  act(() => {
    const q = queue;
    queue = [];
    for (const cb of q) cb(t);
  });
const frames = (n: number, from = 0) => {
  for (let i = 1; i <= n; i++) frame(from + i * 17);
};
const mount = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <LiquidTitle name="CIRILO" subtitle="DATA ENGINEERING" />
    </MemoryRouter>,
  );
const rect = (left: number, top: number) => ({ left, top, width: 1000, height: 260, right: left + 1000, bottom: top + 260, x: left, y: top, toJSON() {} }) as DOMRect;

/** A fake renderer recording every draw. */
let draws: MetalFrame[] = [];
let resizes: [number, number][] = [];
const metal = () => ({
  resize: (w: number, h: number) => void resizes.push([w, h]),
  // record what was drawn (the flow as a flag: the grid is big)
  draw: (f: MetalFrame) => void draws.push({ ...structuredClone({ ...f, flow: null }), flow: f.flow?.active ? f.flow : null }),
  dispose: vi.fn(),
});
const last = () => draws[draws.length - 1];
// the canvas spans 1000 × 260 px from (50, 100), so client (550, 230) is canvas (500, 130)
const over = (pointerType = 'mouse') => fireEvent.pointerMove(window, { clientX: 550, clientY: 230, pointerType });

beforeEach(() => {
  queue = [];
  draws = [];
  resizes = [];
  vi.mocked(createMetal).mockImplementation(metal);
  vi.mocked(createMetalCPU).mockImplementation(() => null);
  vi.stubGlobal('innerWidth', 1440); // layout re-measures the window on mount
  vi.stubGlobal('innerHeight', 900);
  layout.sy = 0;
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (queue.push(cb), queue.length));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('requestIdleCallback', (cb: () => void) => (cb(), 1));
  vi.stubGlobal('cancelIdleCallback', () => {});
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(rect(50, 100));
  vi.spyOn(layout, 'inView').mockReturnValue(true);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('renders an h1 named CIRILO with the metal canvas hidden from screen readers, and the subtitle under it', () => {
  mount();
  const h1 = screen.getByRole('heading', { level: 1, name: 'CIRILO' });
  expect(h1).toHaveAttribute('id', 'hero-title');
  expect(h1.querySelector('canvas')).toHaveAttribute('aria-hidden', 'true');
  expect(screen.getByText('DATA ENGINEERING').tagName).toBe('P');
  expect(h1.compareDocumentPosition(screen.getByText('DATA ENGINEERING')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(resizes[0]).toEqual([1000, 260]);
});

it('without WebGL2 the CPU renderer draws the same title', () => {
  vi.mocked(createMetal).mockReturnValue(null);
  vi.mocked(createMetalCPU).mockImplementation(metal);
  mount();
  expect(document.querySelector('.h-title canvas')).not.toBeNull();
  frames(3);
  expect(draws).toHaveLength(1);
});

it('with no canvas at all the name shows as plain text', () => {
  vi.mocked(createMetal).mockReturnValue(null);
  mount();
  expect(document.querySelector('.h-title canvas')).toBeNull();
  expect(document.querySelector('.lt-plain')).toHaveTextContent('CIRILO');
  expect(screen.getByRole('heading', { level: 1, name: 'CIRILO' })).toBeInTheDocument();
});

it('draws once at rest, then nothing while idle', () => {
  mount();
  frames(5);
  expect(draws).toHaveLength(1);
  expect(last().hole.r).toBe(0);
  frames(360, 200); // ~6 s with no pointer
  expect(draws).toHaveLength(1);
});

it('draws again when a sliced bake lands, so the title ends sharp with no pointer about', () => {
  let events: { ready?: () => void } = {};
  vi.mocked(createMetal).mockImplementation((_cv, _name, _font, ev) => {
    events = ev ?? {};
    return metal();
  });
  mount();
  frames(5);
  expect(draws).toHaveLength(1);
  // the bake finishes a few frames later (a resize or the web font arriving)
  act(() => events.ready?.());
  frames(5, 200);
  expect(draws).toHaveLength(2);
  expect(last().hole.r).toBe(0);
  expect(last().flow).toBeNull();
});

it('a GPU program that fails to link later leaves the plain text title', () => {
  let events: { lost?: () => void } = {};
  vi.mocked(createMetal).mockImplementation((_cv, _name, _font, ev) => {
    events = ev ?? {};
    return metal();
  });
  const previewDispose = vi.fn();
  vi.mocked(createMetalCPU).mockImplementation(() => ({ ...metal(), dispose: previewDispose }));
  mount();
  act(() => events.lost?.());
  // the preview's slices stop with it
  expect(previewDispose).toHaveBeenCalled();
  expect(document.querySelector('.h-title canvas')).toBeNull();
  expect(document.querySelector('.lt-plain')).toHaveTextContent('CIRILO');
});

it('a soft preview at a third of the size shows until the real title has drawn, then goes', () => {
  let events: { ready?: () => void } = {};
  vi.mocked(createMetal).mockImplementation((_cv, _name, _font, ev) => {
    events = ev ?? {};
    return metal();
  });
  const previewDispose = vi.fn();
  vi.mocked(createMetalCPU).mockImplementation(() => ({ ...metal(), dispose: previewDispose }));
  mount();
  const pv = document.querySelector<HTMLCanvasElement>('.h-title .lt-preview')!;
  expect(pv).toHaveAttribute('aria-hidden', 'true');
  // the preview is baked first, small; the real renderer at full size
  expect(resizes[0][0]).toBeCloseTo(1000 / 3, 5);
  expect(resizes[0][1]).toBeCloseTo(260 / 3, 5);
  expect(resizes[1]).toEqual([1000, 260]);
  frames(5);
  expect(pv.style.display).toBe('');
  act(() => events.ready?.());
  frames(2, 200);
  expect(pv.style.display).toBe('none');
  expect(previewDispose).toHaveBeenCalled();
});

it('a preview baked with the fallback face (slow font) is baked again when the font arrives', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const waiting: (() => void)[] = [];
  const arrive = () => waiting.forEach((r) => r());
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { check: () => false, load: () => new Promise<void>((r) => waiting.push(r)) },
  });
  try {
    vi.mocked(createMetalCPU).mockImplementation(metal);
    mount();
    const small = () => resizes.filter(([w]) => Math.abs(w - 1000 / 3) < 1e-6).length;
    expect(small()).toBe(0);
    act(() => void vi.advanceTimersByTime(1000)); // the font is slow: bake with the fallback face
    expect(small()).toBe(1);
    await act(async () => arrive());
    expect(small()).toBe(2);
  } finally {
    delete (document as { fonts?: unknown }).fonts;
    vi.useRealTimers();
  }
});

it('the gap opens under the pointer and a touch pointerup closes it', () => {
  mount();
  over('touch');
  frames(30);
  expect(last().hole.r).toBeCloseTo(34, 0);
  expect(last().hole.x).toBeCloseTo(500, 0);
  expect(last().hole.y).toBeCloseTo(130, 0);
  fireEvent.pointerUp(window, { pointerType: 'touch' });
  frames(60, 600);
  expect(last().hole.r).toBe(0);
});

it('the gap closes when the pointer is more than R outside the title, then drawing stops', () => {
  mount();
  over();
  frames(30);
  fireEvent.pointerMove(window, { clientX: 550, clientY: 100 + 260 + 40, pointerType: 'mouse' });
  frames(120, 600);
  expect(last().hole.r).toBe(0);
  expect(last().tilt).toEqual({ x: 0, y: 0 });
  const n = draws.length;
  frames(120, 3000);
  expect(draws).toHaveLength(n);
});

it('the reflection tilts toward the pointer near the title', () => {
  mount();
  fireEvent.pointerMove(window, { clientX: 1040, clientY: 340, pointerType: 'mouse' }); // near the bottom-right corner
  frames(30);
  expect(last().tilt.x).toBeGreaterThan(0.5);
  expect(last().tilt.y).toBeGreaterThan(0.5);
});

it('calm: no gap and no tilt', () => {
  setCalm(true);
  mount();
  over();
  frames(30);
  expect(draws.every((d) => d.hole.r === 0 && d.tilt.x === 0 && d.tilt.y === 0)).toBe(true);
});

it('the gap follows the title as it moves without a resize (the bob)', () => {
  mount();
  over();
  frames(30);
  vi.mocked(Element.prototype.getBoundingClientRect).mockReturnValue(rect(150, 112));
  frames(60, 600);
  expect(last().hole.x).toBeCloseTo(400, 0);
  expect(last().hole.y).toBeCloseTo(118, 0);
});

it('does no work while pageHidden(), out of view, or off the home page', () => {
  mount();
  over();
  setShell({ covered: true });
  frames(10);
  expect(draws).toHaveLength(0);
  setShell({ covered: false });
  vi.mocked(layout.inView).mockReturnValue(false);
  frames(10, 300);
  expect(draws).toHaveLength(0);
});

it('does no work off the home page', () => {
  mount('/about');
  over();
  frames(10);
  expect(draws).toHaveLength(0);
});

it('releases the renderer on unmount', () => {
  const r = metal();
  vi.mocked(createMetal).mockReturnValue(r);
  const view = mount();
  view.unmount();
  expect(r.dispose).toHaveBeenCalled();
});

it('dragging through the title stirs the liquid, which settles and stops drawing after the pointer leaves', () => {
  mount();
  for (let i = 0; i < 20; i++) {
    fireEvent.pointerMove(window, { clientX: 400 + i * 8, clientY: 230, pointerType: 'mouse' });
    frame(i * 17);
  }
  expect(last().flow).not.toBeNull();
  fireEvent.pointerMove(window, { clientX: 550, clientY: 100 + 260 + 200, pointerType: 'mouse' });
  frames(600, 1000);
  expect(last().flow).toBeNull();
  expect(last().hole.r).toBe(0);
  const n = draws.length;
  frames(60, 20000);
  expect(draws).toHaveLength(n);
});

it('calm: the liquid never moves', () => {
  setCalm(true);
  mount();
  for (let i = 0; i < 10; i++) {
    fireEvent.pointerMove(window, { clientX: 400 + i * 8, clientY: 230, pointerType: 'mouse' });
    frame(i * 17);
  }
  expect(draws.every((d) => d.flow === null)).toBe(true);
});
