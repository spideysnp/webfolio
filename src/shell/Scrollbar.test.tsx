import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { layout } from '../engine/layout';
import Scrollbar from './Scrollbar';

let frames: FrameRequestCallback[] = [];
let docH = 8000;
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
  renderAt('/projects');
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
