import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { setCalm } from '../../engine/calm';
import { layout } from '../../engine/layout';
import { setShell } from '../../shell/shellState';
import { __resetForTests as resetChrome, bakeChrome, chromeUrl } from './chrome';
import LiquidTitle from './LiquidTitle';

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
const svg = () => document.querySelector('.h-title svg') as SVGSVGElement;
const hole = () => Number(svg().querySelector('circle')!.getAttribute('r'));
const fill = () => svg().querySelector('[data-chrome]') as SVGElement;
const img = () => [fill().getAttribute('x'), fill().getAttribute('y')];
const rect = (left: number, top: number) => ({ left, top, width: 1000, height: 260, right: left + 1000, bottom: top + 260, x: left, y: top, toJSON() {} }) as DOMRect;
/** A 2D context where any method is a no-op and gradients take colour stops. */
const fakeContext = () => {
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (o, k: string) => (k in o ? o[k] : (o[k] = k.startsWith('create') ? () => ({ addColorStop: () => {} }) : () => {})),
    set: (o, k: string, v) => ((o[k] = v), true),
  });
  vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation((() => ctx) as never);
};
// the SVG spans 1000 × 260 px from (50, 100), so client (550, 230) is viewBox (500, 130)
const over = (pointerType = 'mouse') => fireEvent.pointerMove(window, { clientX: 550, clientY: 230, pointerType });

beforeEach(() => {
  queue = [];
  resetChrome();
  vi.stubGlobal('innerWidth', 1440); // layout re-measures the window on mount
  vi.stubGlobal('innerHeight', 900);
  layout.sy = 0;
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (queue.push(cb), queue.length));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(rect(50, 100));
  vi.spyOn(layout, 'inView').mockReturnValue(true);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('renders an h1 named CIRILO and the subtitle under it', () => {
  mount();
  const h1 = screen.getByRole('heading', { level: 1, name: 'CIRILO' });
  expect(h1).toHaveAttribute('id', 'hero-title');
  expect(svg()).toHaveAttribute('aria-hidden', 'true');
  expect(svg()).toHaveAttribute('viewBox', '0 0 1000 260');
  expect(screen.getByText('DATA ENGINEERING').tagName).toBe('P');
  expect(h1.compareDocumentPosition(screen.getByText('DATA ENGINEERING')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  // no canvas in jsdom: the gradient fallback fills the letters
  expect(fill().tagName).toBe('rect');
  expect(fill().getAttribute('fill')).toMatch(/^url\(#/);
});

it('the gap opens under the pointer and a touch pointerup closes it', () => {
  mount();
  over('touch');
  frames(30);
  expect(hole()).toBeCloseTo(34, 0);
  expect(Number(svg().querySelector('circle')!.getAttribute('cx'))).toBeCloseTo(500, 0);
  fireEvent.pointerUp(window, { pointerType: 'touch' });
  frames(60, 600);
  expect(hole()).toBe(0);
});

it('the gap closes when the pointer is more than R outside the title', () => {
  mount();
  over();
  frames(30);
  fireEvent.pointerMove(window, { clientX: 550, clientY: 100 + 260 + 40, pointerType: 'mouse' });
  frames(60, 600);
  expect(hole()).toBe(0);
});

it('calm: no gap opens and the reflection stays still', () => {
  setCalm(true);
  mount();
  const before = img();
  over();
  frames(30);
  expect(hole()).toBe(0);
  expect(img()).toEqual(before);
});

it('an idle title makes no SVG writes and no layout reads for seconds', () => {
  mount();
  const writes = vi.spyOn(Element.prototype, 'setAttribute');
  const reads = vi.mocked(Element.prototype.getBoundingClientRect);
  reads.mockClear();
  frames(360); // ~6 s of frames with no pointer
  expect(writes).not.toHaveBeenCalled();
  expect(reads).not.toHaveBeenCalled();
});

it('the reflection slides while the pointer is near the title', () => {
  mount();
  const rest = img();
  fireEvent.pointerMove(window, { clientX: 1040, clientY: 340, pointerType: 'mouse' }); // near the bottom-right corner
  frames(30);
  expect(img()).not.toEqual(rest);
  expect(Number(fill().getAttribute('x'))).toBeGreaterThan(Number(rest[0]));
});

it('a pointer far from the title leaves the reflection still', () => {
  mount();
  const rest = img();
  fireEvent.pointerMove(window, { clientX: 550, clientY: 100 + 260 + 200, pointerType: 'mouse' });
  frames(60);
  expect(img()).toEqual(rest);
});

it('when the pointer leaves, the reflection eases back to rest and then stops writing', () => {
  mount();
  const rest = img();
  over();
  frames(60);
  fireEvent.pointerMove(window, { clientX: 550, clientY: 100 + 260 + 200, pointerType: 'mouse' });
  frames(240, 2000);
  expect(img()).toEqual(rest);
  expect(hole()).toBe(0);
  const writes = vi.spyOn(Element.prototype, 'setAttribute');
  frames(240, 8000);
  expect(writes).not.toHaveBeenCalled();
});

it('the gap follows the title as it moves without a resize (the bob)', () => {
  mount();
  over();
  frames(30);
  expect(Number(svg().querySelector('circle')!.getAttribute('cx'))).toBeCloseTo(500, 0);
  // the title bobs/re-wraps 100 px right and 12 px down: no resize or layout change fires
  vi.mocked(Element.prototype.getBoundingClientRect).mockReturnValue(rect(150, 112));
  frames(60, 600);
  const circle = svg().querySelector('circle')!;
  expect(Number(circle.getAttribute('cx'))).toBeCloseTo(400, 0);
  expect(Number(circle.getAttribute('cy'))).toBeCloseTo(118, 0);
});

it('does no work while pageHidden() or out of view', () => {
  mount();
  over();
  setShell({ covered: true });
  frames(10);
  expect(hole()).toBe(0);
  setShell({ covered: false });
  vi.mocked(layout.inView).mockReturnValue(false);
  frames(10, 300);
  expect(hole()).toBe(0);
});

it('does no work off the home page', () => {
  mount('/about');
  over();
  frames(10);
  expect(hole()).toBe(0);
});

it('renders the gradient first, then swaps in the baked reflection', async () => {
  fakeContext();
  const toBlob = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(((cb: BlobCallback) => cb(new Blob(['x']))) as never);
  URL.createObjectURL = vi.fn(() => 'blob:chrome');
  mount();
  expect(toBlob).toHaveBeenCalledTimes(1);
  await act(async () => {});
  expect(fill().tagName).toBe('image');
  expect(fill().getAttribute('href')).toBe('blob:chrome');
  // the frame task drives the new element
  over();
  frames(30);
  expect(Number(fill().getAttribute('x'))).not.toBe(-50);
});

describe('bakeChrome', () => {
  it('resolves to an empty string without canvas', async () => {
    await expect(bakeChrome()).resolves.toBe('');
    expect(chromeUrl()).toBe('');
  });

  it('paints and encodes once, then shares the cached object URL', async () => {
    fakeContext();
    const toBlob = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(((cb: BlobCallback) => cb(new Blob(['x']))) as never);
    URL.createObjectURL = vi.fn(() => 'blob:chrome');
    expect(chromeUrl()).toBe('');
    await expect(bakeChrome()).resolves.toBe('blob:chrome');
    await expect(bakeChrome()).resolves.toBe('blob:chrome');
    expect(chromeUrl()).toBe('blob:chrome');
    expect(toBlob).toHaveBeenCalledTimes(1);
  });
});
