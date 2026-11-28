import { act, render, screen } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { MemoryRouter, useNavigate, type NavigateFunction } from 'react-router-dom';
import { AppRoutes } from '../App';
import { setCalm } from '../engine/calm';
import { sfxPlay } from '../engine/sfx';
import { getShell, setShell } from './shellState';
import { paintFlood } from './wipe';

// the fake 2D context below is only for the flood; the hero title's CPU renderer needs a real one
vi.mock('../home/hero/metalCPU', () => ({ createMetalCPU: () => null }));
vi.mock('../engine/sfx', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../engine/sfx')>()),
  sfxPlay: vi.fn(),
}));
vi.mock('./wipe', async (importOriginal) => {
  const real = await importOriginal<typeof import('./wipe')>();
  return { ...real, paintFlood: vi.fn(real.paintFlood) };
});

// A frame queue we drive by hand: frame(t) runs whatever is waiting with timestamp t.
let queue: FrameRequestCallback[] = [];
const frame = (t: number) =>
  act(() => {
    const q = queue;
    queue = [];
    for (const cb of q) cb(t);
  });

let nav: NavigateFunction;
function Grab() {
  const navigate = useNavigate();
  useLayoutEffect(() => {
    nav = navigate;
  });
  return null;
}
const go = (to: string | number) => act(() => void (typeof to === 'number' ? nav(to) : nav(to)));

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Grab />
      <AppRoutes />
    </MemoryRouter>,
  );
}

const onHome = () => document.querySelector('section#hero') !== null;
const onContact = () => screen.queryByRole('heading', { level: 1, name: "Let's talk." }) !== null;
const onProjects = () => screen.queryByRole('heading', { level: 1, name: 'Projects' }) !== null;
const canvas = () => document.querySelector<HTMLCanvasElement>('canvas[data-flood]');

beforeEach(() => {
  queue = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (queue.push(cb), queue.length));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  // jsdom has no 2D context: any method is a no-op, gradients take colour stops.
  const grad = () => ({ addColorStop: () => {} });
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (o, k: string) => (k in o ? o[k] : (o[k] = k.startsWith('create') ? grad : () => {})),
    set: (o, k: string, v) => ((o[k] = v), true),
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ctx) as never);
  vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(800);
  vi.mocked(sfxPlay).mockClear();
  vi.mocked(paintFlood).mockReset(); // back to the real painter, calls cleared
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('swaps the page only once the flood covers the screen', () => {
  renderAt('/');
  go('/contact');
  expect(canvas()?.style.display).toBe('block');
  frame(1000); // first frame: the flood's clock starts here
  frame(1400);
  expect(onHome()).toBe(true);
  expect(onContact()).toBe(false);
  expect(getShell().covered).toBe(false);
  frame(1403);
  expect(onContact()).toBe(true);
  expect(onHome()).toBe(false);
  expect(getShell().covered).toBe(true);
  frame(1800); // the water has risen past the top of the band: the page shows through again
  expect(getShell().covered).toBe(false);
  frame(2131);
  expect(canvas()?.style.display).toBe('none');
  expect(onContact()).toBe(true);
});

it('flags the flood from its start to its end, so the old page can go quiet at once', () => {
  renderAt('/');
  expect(getShell().flooding).toBe(false);
  go('/contact');
  expect(getShell().flooding).toBe(true);
  frame(1000);
  frame(2131);
  expect(getShell().flooding).toBe(false);
});

it('a second navigation during a flood ends on the last page, overlay cleared', () => {
  renderAt('/');
  go('/contact');
  frame(0);
  frame(200);
  go('/projects'); // retargets the running flood
  go(-1); // browser Back mid-flood: back to /contact
  go('/projects');
  expect(onHome()).toBe(true);
  frame(403);
  expect(onProjects()).toBe(true);
  frame(450);
  go('/contact'); // after the swap, still covered: swaps at once behind the water
  expect(onContact()).toBe(true);
  for (let t = 500; t <= 1200; t += 50) frame(t);
  expect(onContact()).toBe(true);
  expect(getShell().covered).toBe(false);
  expect(canvas()?.style.display).toBe('none');
  expect(sfxPlay).toHaveBeenCalledTimes(1);
});

it('first load, calm mode, and menu navigation swap without a flood', () => {
  renderAt('/contact');
  expect(onContact()).toBe(true);
  expect(canvas()?.style.display).not.toBe('block');
  setCalm(true);
  go('/');
  expect(onHome()).toBe(true);
  setCalm(false);
  setShell({ skipNextFlood: true });
  go('/projects');
  expect(onProjects()).toBe(true);
  expect(getShell().skipNextFlood).toBe(false);
  expect(sfxPlay).not.toHaveBeenCalled();
  expect(canvas()?.style.display).not.toBe('block');
  go('/contact'); // the flag was used up: this one floods
  expect(onProjects()).toBe(true);
  expect(sfxPlay).toHaveBeenCalledTimes(1);
});

it('/projects ↔ /projects/:slug does not flood', () => {
  renderAt('/projects');
  go('/projects/game-stats-api');
  expect(screen.getByRole('heading', { level: 1, name: 'Game Stats API' })).toBeInTheDocument();
  go('/projects');
  expect(onProjects()).toBe(true);
  expect(sfxPlay).not.toHaveBeenCalled();
});

it('plays the transition sound once per flood, cut at 2.3 s', () => {
  renderAt('/');
  go('/contact');
  expect(sfxPlay).toHaveBeenCalledTimes(1);
  expect(sfxPlay).toHaveBeenCalledWith('bubble-sound-transition.mp3', 2.3, 0.03);
  for (let t = 0; t <= 1200; t += 50) frame(t);
  go('/');
  expect(sfxPlay).toHaveBeenCalledTimes(2);
});

it('a drawing error does not freeze navigation: the page still swaps and the overlay clears', () => {
  const err = vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.mocked(paintFlood).mockImplementation(() => {
    throw new Error('no canvas today');
  });
  renderAt('/');
  go('/contact');
  for (let t = 0; t <= 1200; t += 50) frame(t);
  expect(onContact()).toBe(true);
  expect(getShell().covered).toBe(false);
  expect(canvas()?.style.display).toBe('none');
  expect(err).toHaveBeenCalled();
});

it('calm turned on mid-flood swaps on the next frame and ends the flood without painting again', () => {
  renderAt('/');
  go('/contact');
  frame(0);
  frame(100);
  const painted = vi.mocked(paintFlood).mock.calls.length;
  expect(painted).toBeGreaterThan(0);
  setCalm(true);
  frame(150);
  expect(onContact()).toBe(true);
  expect(getShell().covered).toBe(false);
  expect(canvas()?.style.display).toBe('none');
  frame(200);
  expect(vi.mocked(paintFlood).mock.calls.length).toBe(painted);
});

it('unmounting mid-flood hides the overlay, clears covered, and updates nothing afterwards', () => {
  const err = vi.spyOn(console, 'error');
  const { unmount } = renderAt('/');
  go('/contact');
  frame(0);
  frame(450);
  expect(getShell().covered).toBe(true);
  const cv = canvas();
  const painted = vi.mocked(paintFlood).mock.calls.length;
  unmount();
  expect(cv?.style.display).toBe('none');
  expect(getShell().covered).toBe(false);
  for (let t = 500; t <= 1200; t += 50) frame(t);
  expect(vi.mocked(paintFlood).mock.calls.length).toBe(painted);
  expect(getShell().covered).toBe(false);
  expect(err).not.toHaveBeenCalled();
});
