import { act, render } from '@testing-library/react';
import { setCalm } from '../../engine/calm';
import { layout } from '../../engine/layout';
import { popSfx } from '../../engine/sfx';
import { setShell } from '../../shell/shellState';
import { __resetForTests as resetFilm, bakeFilm } from './film';
import HeroBubbles from './HeroBubbles';

vi.mock('../../engine/sfx', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../engine/sfx')>()),
  popSfx: vi.fn(),
}));

let queue: FrameRequestCallback[] = [];
const frame = (t: number) =>
  act(() => {
    const q = queue;
    queue = [];
    for (const cb of q) cb(t);
  });

const zone = () => document.getElementById('bubbleZone') as HTMLElement;
const bubbles = () => [...zone().querySelectorAll<HTMLElement>('.rb')];
const transforms = () => bubbles().map((b) => b.style.transform);
const pop = (b: HTMLElement) => act(() => void b.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 5, clientY: 5 })));

beforeEach(() => {
  queue = [];
  resetFilm();
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (queue.push(cb), queue.length));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(700);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never);
  vi.spyOn(layout, 'inView').mockReturnValue(true);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.documentElement.style.removeProperty('--filmImg');
});

it('renders 36 bubbles labelled pop, hidden from screen readers', () => {
  render(<HeroBubbles />);
  expect(zone()).toHaveAttribute('aria-hidden', 'true');
  expect(bubbles()).toHaveLength(36);
  expect(bubbles().every((b) => b.dataset.cursor === 'pop')).toBe(true);
  expect(bubbles()[0].style.transform).toContain('translate(');
});

it('pointerdown pops a bubble with sound and respawns one 1.4 s later', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  render(<HeroBubbles />);
  pop(bubbles()[0]);
  expect(popSfx).toHaveBeenCalledTimes(1);
  expect(bubbles()[0]).toHaveClass('popping');
  expect(zone().querySelector('.mist')).not.toBeNull();
  frame(0);
  frame(200); // the tear finishes and the element goes
  expect(bubbles()).toHaveLength(35);
  act(() => void vi.advanceTimersByTime(1400));
  expect(bubbles()).toHaveLength(36);
  expect(zone().querySelector('.mist')).toBeNull();
});

it('throws droplets that fade out', () => {
  render(<HeroBubbles />);
  pop(bubbles()[0]);
  expect(zone().querySelectorAll('.drop').length).toBeGreaterThanOrEqual(14);
  for (let i = 0; i < 80; i++) frame(i * 17);
  expect(zone().querySelectorAll('.drop')).toHaveLength(0);
});

it('fast pops never take the count above 36', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  render(<HeroBubbles />);
  for (let i = 0; i < 10; i++) pop(bubbles().find((b) => !b.classList.contains('popping'))!);
  frame(0);
  frame(300);
  expect(bubbles()).toHaveLength(26);
  act(() => void vi.advanceTimersByTime(1400));
  expect(bubbles()).toHaveLength(36);
});

it('unmounting cancels pending respawns', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const { unmount } = render(<HeroBubbles />);
  const z = zone();
  pop(bubbles()[0]);
  unmount();
  expect(() => vi.advanceTimersByTime(2000)).not.toThrow();
  expect(z.children).toHaveLength(0);
});

it('calm: bubbles are placed once and do not move between frames', () => {
  setCalm(true);
  render(<HeroBubbles />);
  const first = transforms();
  expect(first[0]).toContain('translate(');
  for (let i = 1; i <= 5; i++) frame(i * 17);
  expect(transforms()).toEqual(first);
});

it('calm: a resize re-places the bubbles inside the new size', () => {
  setCalm(true);
  vi.stubGlobal('innerWidth', 1440);
  vi.stubGlobal('innerHeight', 900);
  render(<HeroBubbles />);
  const first = transforms();
  const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(320);
  vi.stubGlobal('innerWidth', 360);
  vi.stubGlobal('innerHeight', 700);
  act(() => void window.dispatchEvent(new Event('resize')));
  frame(17); // the layout store's live resize frame
  expect(width).toHaveBeenCalled();
  expect(transforms()).not.toEqual(first);
  for (const b of bubbles()) {
    const x = Number(/translate\((-?[\d.]+)px/.exec(b.style.transform)![1]);
    expect(x).toBeGreaterThanOrEqual(-0.01);
    expect(x + parseFloat(b.style.width)).toBeLessThanOrEqual(320.01);
  }
});

it('moves between frames when not calm', () => {
  render(<HeroBubbles />);
  const first = transforms();
  frame(17);
  frame(34);
  expect(transforms()).not.toEqual(first);
});

it('does no work while pageHidden()', () => {
  render(<HeroBubbles />);
  frame(17);
  const before = transforms();
  setShell({ covered: true });
  frame(34);
  frame(51);
  expect(transforms()).toEqual(before);
});

it('does no work while the hero is out of view', () => {
  render(<HeroBubbles />);
  frame(17);
  const before = transforms();
  vi.mocked(layout.inView).mockReturnValue(false);
  frame(34);
  expect(transforms()).toEqual(before);
});

describe('bakeFilm', () => {
  it('does nothing without a canvas context', () => {
    bakeFilm();
    expect(document.documentElement.style.getPropertyValue('--filmImg')).toBe('');
  });

  it('paints once and sets --filmImg from the blob', () => {
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (o, k: string) => (k in o ? o[k] : (o[k] = k.startsWith('create') ? () => ({ addColorStop: () => {} }) : () => {})),
      set: (o, k: string, v) => ((o[k] = v), true),
    });
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation((() => ctx) as never);
    const toBlob = vi.fn((cb: BlobCallback) => cb(new Blob(['x'])));
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(toBlob as never);
    URL.createObjectURL = vi.fn(() => 'blob:film');
    bakeFilm();
    bakeFilm();
    expect(toBlob).toHaveBeenCalledTimes(1);
    expect(document.documentElement.style.getPropertyValue('--filmImg')).toBe('url(blob:film)');
  });
});
