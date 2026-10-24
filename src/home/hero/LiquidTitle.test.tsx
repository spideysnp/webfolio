import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { setCalm } from '../../engine/calm';
import { layout } from '../../engine/layout';
import { setShell } from '../../shell/shellState';
import { __resetForTests as resetChrome, bakeChrome } from './chrome';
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
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 50, top: 100, width: 1000, height: 260, right: 1050, bottom: 360, x: 50, y: 100, toJSON() {} } as DOMRect);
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
  const img = () => [fill().getAttribute('x'), fill().getAttribute('y')];
  const before = img();
  over();
  frames(30);
  expect(hole()).toBe(0);
  expect(img()).toEqual(before);
});

it('a still title does not rewrite the SVG every frame', () => {
  mount();
  frames(3);
  const spy = vi.spyOn(Element.prototype, 'setAttribute');
  frames(20, 100);
  expect(spy.mock.calls.length).toBeLessThanOrEqual(5);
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

describe('bakeChrome', () => {
  it('returns an empty string without canvas', () => {
    expect(bakeChrome()).toBe('');
  });

  it('paints once and returns a cached object URL', () => {
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (o, k: string) => (k in o ? o[k] : (o[k] = k.startsWith('create') ? () => ({ addColorStop: () => {} }) : () => {})),
      set: (o, k: string, v) => ((o[k] = v), true),
    });
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation((() => ctx) as never);
    const toDataURL = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,eA==');
    URL.createObjectURL = vi.fn(() => 'blob:chrome');
    expect(bakeChrome()).toBe('blob:chrome');
    expect(bakeChrome()).toBe('blob:chrome');
    expect(toDataURL).toHaveBeenCalledTimes(1);
  });
});
