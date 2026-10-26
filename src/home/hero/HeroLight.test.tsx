import { act, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { setCalm } from '../../engine/calm';
import { layout } from '../../engine/layout';
import { setShell } from '../../shell/shellState';
import HeroLight from './HeroLight';

let queue: FrameRequestCallback[] = [];
const frame = (t: number) =>
  act(() => {
    const q = queue;
    queue = [];
    for (const cb of q) cb(t);
  });
const cv = () => document.querySelector('canvas') as HTMLCanvasElement;
const mount = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <HeroLight />
    </MemoryRouter>,
  );
let draws = 0;
const grad = { addColorStop() {} };
const fakeCtx = new Proxy(
  {},
  {
    get: (_, p) => (p === 'drawImage' ? () => draws++ : p === 'createRadialGradient' || p === 'createLinearGradient' ? () => grad : () => {}),
    set: () => true,
  },
);

beforeEach(() => {
  queue = [];
  draws = 0;
  layout.vw = 1000;
  layout.vh = 700;
  layout.sy = 0;
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (queue.push(cb), queue.length));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never);
});
afterEach(() => {
  setCalm(false);
  setShell({ covered: false, menuCovering: false });
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('is a fixed, click-through, aria-hidden canvas that tolerates no 2d context', () => {
  mount();
  expect(cv()).toHaveAttribute('aria-hidden', 'true');
  expect(cv().style.pointerEvents).toBe('none');
  frame(0);
  frame(16);
});

it('the canvas hides past the hero', () => {
  mount();
  vi.spyOn(window, 'scrollY', 'get').mockReturnValue(1.1 * layout.vh);
  frame(0);
  expect(cv().style.display).toBe('none');
});

it('the canvas hides on other pages', () => {
  mount('/about');
  frame(0);
  expect(cv().style.display).toBe('none');
});

it('draws the sun at the top, redraws every other frame while only drifting, and not while hidden', () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => fakeCtx) as never);
  mount();
  frame(0);
  expect(draws).toBeGreaterThan(0);
  const first = draws;
  frame(16);
  frame(32);
  expect(draws).toBeGreaterThan(first);
  setShell({ covered: true });
  const n = draws;
  frame(48);
  frame(64);
  expect(draws).toBe(n);
});

it('calm draws once and then waits for the scroll to change', () => {
  setCalm(true);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => fakeCtx) as never);
  mount();
  frame(0);
  const n = draws;
  expect(n).toBeGreaterThan(0);
  frame(16);
  frame(32);
  expect(draws).toBe(n);
  vi.spyOn(window, 'scrollY', 'get').mockReturnValue(50);
  frame(48);
  expect(draws).toBeGreaterThan(n);
});
