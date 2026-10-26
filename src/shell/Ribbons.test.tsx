import { act, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { setCalm } from '../engine/calm';
import { layout } from '../engine/layout';
import Ribbons from './Ribbons';
import { setShell } from './shellState';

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
      <Ribbons />
    </MemoryRouter>,
  );
let clears = 0;
const grad = { addColorStop() {} };
const fakeCtx = new Proxy(
  {},
  {
    get: (_, p) => (p === 'clearRect' ? () => clears++ : p === 'createLinearGradient' ? () => grad : () => {}),
    set: () => true,
  },
);

beforeEach(() => {
  queue = [];
  clears = 0;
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

it('is an aria-hidden #spiral canvas that tolerates no 2d context', () => {
  mount();
  expect(cv().id).toBe('spiral');
  expect(cv()).toHaveAttribute('aria-hidden', 'true');
  frame(0);
  frame(16);
});

it('draws every frame while drifting, and not while hidden', () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => fakeCtx) as never);
  mount();
  frame(0);
  frame(16);
  expect(clears).toBe(2);
  setShell({ covered: true });
  frame(32);
  expect(clears).toBe(2);
});

it('calm: drawn once', () => {
  setCalm(true);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => fakeCtx) as never);
  mount();
  for (let i = 0; i < 5; i++) frame(i * 16);
  expect(clears).toBe(1);
});

it('skips the redraw when phase and offset are unchanged', () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => fakeCtx) as never);
  mount();
  frame(0);
  expect(clears).toBe(1);
});
