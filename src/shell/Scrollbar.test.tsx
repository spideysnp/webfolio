import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { setCalm } from '../engine/calm';
import { layout } from '../engine/layout';
import Scrollbar from './Scrollbar';
import { cancelGlide, glideTarget } from './scroll';

let frames: FrameRequestCallback[] = [];
let docH = 8000;
let scrollTo: ReturnType<typeof vi.fn>;
const flush = () =>
  act(() => {
    const run = frames;
    frames = [];
    for (const f of run) f(performance.now());
  });
const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Scrollbar />
    </MemoryRouter>,
  );

const thumbOf = (bar: HTMLElement) => bar.querySelector<HTMLElement>('#sthumb')!;
const scrolledTo = (y: number) => {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
  layout.measure();
};

beforeEach(() => {
  frames = [];
  cancelGlide();
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(800);
  docH = 8000;
  vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockImplementation(() => docH);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(726); // 700 of track above the 26px arrow cap
  scrollTo = vi.fn();
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
});
afterEach(() => {
  setCalm(false);
  cancelGlide();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('is hidden on /projects and when the page does not scroll', () => {
  const home = renderAt('/');
  flush();
  const bar = screen.getByTestId('sbar');
  expect(bar).not.toHaveAttribute('hidden');
  expect(bar).not.toHaveAttribute('role');
  expect(bar).toHaveAttribute('data-cursor', 'scroll');
  const sb = screen.getByRole('scrollbar');
  expect(bar).toContainElement(sb);
  expect(sb).toHaveAttribute('aria-controls', 'page');
  expect(sb).toHaveAttribute('aria-orientation', 'vertical');
  expect(sb).toHaveAttribute('aria-valuemin', '0');
  expect(sb).toHaveAttribute('aria-valuemax', '100');
  expect(sb).toHaveAttribute('aria-valuenow', '0');
  expect(thumbOf(bar).style.height).toBe('70px');

  docH = 800; // the page shrinks to the window
  layout.measure();
  flush();
  expect(bar).toHaveAttribute('hidden');
  home.unmount();

  docH = 8000;
  layout.measure();
  const grid = renderAt('/projects');
  flush();
  expect(screen.getByTestId('sbar')).toHaveAttribute('hidden');
  grid.unmount();

  renderAt('/projects/');
  flush();
  expect(screen.getByTestId('sbar')).toHaveAttribute('hidden');
});

it('adds held while the pointer is down and removes it on pointerup', () => {
  renderAt('/');
  flush();
  const bar = screen.getByTestId('sbar');
  fireEvent.pointerDown(bar, { clientY: 100 });
  expect(bar).toHaveClass('held');
  fireEvent.pointerUp(window);
  expect(bar).not.toHaveClass('held');
});

// docH 8000, vh 800, track 700: knob 70px, so 630px of travel maps to 7200px of scroll.
it('dragging the knob maps pixels to scroll, clamped', () => {
  renderAt('/');
  flush();
  const thumb = thumbOf(screen.getByTestId('sbar'));
  fireEvent.pointerDown(thumb, { button: 0, clientY: 100, pointerId: 1 });
  fireEvent.pointerMove(thumb, { clientY: 163, pointerId: 1 });
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 720, behavior: 'instant' });
  fireEvent.pointerMove(thumb, { clientY: 2000, pointerId: 1 });
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 7200, behavior: 'instant' });
  expect(glideTarget()).toBeNull(); // the knob press is not a track click
});

it('clicking the track glides to centre that point, clamped; other buttons do nothing', () => {
  renderAt('/');
  flush();
  const bar = screen.getByTestId('sbar');
  vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue({ top: 12, height: 700 } as DOMRect);
  fireEvent.pointerDown(bar, { button: 2, clientY: 362 });
  expect(glideTarget()).toBeNull();
  expect(bar).not.toHaveClass('held');
  fireEvent.pointerDown(bar, { button: 0, clientY: 362 }); // halfway: 3600 - 800/2
  expect(glideTarget()).toBe(3200);
  fireEvent.pointerUp(window);
  fireEvent.pointerDown(bar, { button: 0, clientY: 12 }); // top: -400 clamps to 0
  expect(glideTarget()).toBe(0);
});

it('has no green fill', () => {
  renderAt('/');
  flush();
  expect(screen.getByTestId('sbar').querySelector('#sfill')).toBeNull();
});

it('down arrow glides by 0.6 vh, clamped at the bottom', () => {
  scrolledTo(7000);
  renderAt('/');
  flush();
  const down = screen.getByRole('button', { name: 'Scroll down' });
  expect(down).toHaveAttribute('data-cursor', 'scroll');
  fireEvent.click(down);
  expect(glideTarget()).toBe(7200); // 7000 + 480 clamps to docH - vh
  cancelGlide();
  scrolledTo(1000);
  fireEvent.click(screen.getByRole('button', { name: 'Scroll up' }));
  expect(glideTarget()).toBe(520);
  scrolledTo(0);
});

it('arrows jump instantly in calm mode', () => {
  setCalm(true);
  scrolledTo(1000);
  renderAt('/');
  flush();
  fireEvent.click(screen.getByRole('button', { name: 'Scroll down' }));
  expect(glideTarget()).toBeNull();
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 1480, behavior: 'instant' });
  fireEvent.click(screen.getByRole('button', { name: 'Scroll up' }));
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 520, behavior: 'instant' });
  scrolledTo(0);
});

it('arrows are hidden with the bar on a page that does not scroll', () => {
  docH = 800;
  layout.measure();
  renderAt('/');
  flush();
  expect(screen.getByTestId('sbar')).toHaveAttribute('hidden');
  expect(screen.getByRole('button', { name: 'Scroll down', hidden: true })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Scroll down' })).toBeNull(); // inside the hidden bar
  expect(screen.queryByRole('button', { name: 'Scroll up' })).toBeNull();
  docH = 8000;
  layout.measure();
});

it('keeps the arrow buttons out of the scrollbar role so they are announced', () => {
  renderAt('/');
  flush();
  const sb = screen.getByRole('scrollbar');
  expect(sb).toContainElement(thumbOf(screen.getByTestId('sbar')));
  for (const name of ['Scroll up', 'Scroll down']) {
    const btn = screen.getByRole('button', { name });
    expect(sb).not.toContainElement(btn);
    expect(btn.closest('[role="scrollbar"]')).toBeNull();
  }
});

it('maps a track click from the inner edge of the bar border', () => {
  renderAt('/');
  flush();
  const bar = screen.getByTestId('sbar');
  vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue({ top: 11, height: 728 } as DOMRect);
  vi.spyOn(bar, 'clientTop', 'get').mockReturnValue(1);
  fireEvent.pointerDown(bar, { button: 0, clientY: 362 }); // 350 of 700 in: 3600 - 800/2
  expect(glideTarget()).toBe(3200);
});
