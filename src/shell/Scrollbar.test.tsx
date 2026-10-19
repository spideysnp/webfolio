import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { layout } from '../engine/layout';
import Scrollbar from './Scrollbar';
import { glideTarget } from './scroll';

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

beforeEach(() => {
  frames = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(800);
  docH = 8000;
  vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockImplementation(() => docH);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(700);
  scrollTo = vi.fn();
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('is hidden on /projects and when the page does not scroll', () => {
  const home = renderAt('/');
  flush();
  const bar = screen.getByTestId('sbar');
  expect(bar).not.toHaveAttribute('hidden');
  expect(bar).toHaveAttribute('role', 'scrollbar');
  expect(bar).toHaveAttribute('data-cursor', 'scroll');
  expect(bar).toHaveAttribute('aria-valuenow', '0');
  expect((bar.lastElementChild as HTMLElement).style.height).toBe('70px');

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
  const thumb = screen.getByTestId('sbar').lastElementChild as HTMLElement;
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
