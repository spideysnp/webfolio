import { act, fireEvent, render } from '@testing-library/react';
import { setCalm } from '../engine/calm';
import { setShell } from './shellState';
import Cursor from './Cursor';

let frames: FrameRequestCallback[] = [];
let now = 0;
// One 60 Hz frame per flush.
const flush = () =>
  act(() => {
    const run = frames;
    frames = [];
    now += 16.7;
    for (const f of run) f(now);
  });

const stubPointer = (fine: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: fine && query === '(hover: hover) and (pointer: fine)',
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

// A link at 100..200 × 100..120; elementFromPoint returns it only for points inside it.
function mountLink() {
  const link = document.createElement('a');
  link.href = '#';
  link.dataset.cursor = 'open';
  link.textContent = 'x';
  document.body.appendChild(link);
  const r = { left: 100, top: 100, width: 100, height: 20, right: 200, bottom: 120, x: 100, y: 100 } as DOMRect;
  vi.spyOn(link, 'getBoundingClientRect').mockReturnValue(r);
  const outside = document.createElement('div');
  document.body.appendChild(outside);
  document.elementFromPoint = ((x: number, y: number) =>
    x >= 100 && x <= 200 && y >= 100 && y <= 120 ? link : outside) as typeof document.elementFromPoint;
  return { link, outside };
}

beforeEach(() => {
  frames = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
  vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  // @ts-expect-error -- jsdom has none; tests install their own
  delete document.elementFromPoint;
});

it('renders nothing and keeps the native cursor on a touch device', () => {
  stubPointer(false);
  const { container } = render(<Cursor />);
  expect(container.querySelector('.cur-box')).toBeNull();
  expect(document.documentElement).not.toHaveClass('has-cursor');
});

it('renders the brackets, dot and tag on a fine pointer and hides in calm mode', () => {
  stubPointer(true);
  const { container, unmount } = render(<Cursor />);
  expect(container.querySelectorAll('.cur-box i')).toHaveLength(4);
  expect(container.querySelector('.cur-dot')).not.toBeNull();
  expect(container.querySelector('.cur-tag')).not.toBeNull();
  expect(document.documentElement).toHaveClass('has-cursor');
  act(() => setCalm(true));
  expect(container.querySelector('.cur-box')).toBeNull();
  expect(document.documentElement).not.toHaveClass('has-cursor');
  act(() => setCalm(false));
  expect(document.documentElement).toHaveClass('has-cursor');
  unmount();
  expect(document.documentElement).not.toHaveClass('has-cursor');
  expect(document.documentElement).not.toHaveClass('cur-off');
});

it('frames the locked target, labels it, and goes ink while the menu is open', () => {
  stubPointer(true);
  const { container } = render(<Cursor />);
  const { outside } = mountLink();
  expect(document.documentElement).toHaveClass('cur-off');
  fireEvent.pointerMove(outside, { clientX: 150, clientY: 134, pointerType: 'mouse' });
  expect(document.documentElement).not.toHaveClass('cur-off');
  const tag = container.querySelector('.cur-tag') as HTMLElement;
  expect(tag).toHaveClass('show');
  expect(tag.textContent).toMatch(/^open 0\.\d\d$/);
  for (let i = 0; i < 80; i++) flush();
  const box = container.querySelector('.cur-box') as HTMLElement;
  // 100×20 link + 8 px pad each side, centred on (150, 110).
  expect(parseFloat(box.style.width)).toBeCloseTo(116, 0);
  expect(parseFloat(box.style.height)).toBeCloseTo(36, 0);
  expect(box.style.transform).toMatch(/^translate\(92(\.\d)?px, 92(\.\d)?px\)$/);
  // Values are rounded to 0.1 px, so a settled frame writes nothing.
  expect(box.style.width).toMatch(/^\d+(\.\d)?px$/);
  const settled = vi.spyOn(box.style, 'transform', 'set');
  flush();
  expect(settled).not.toHaveBeenCalled();

  const root = container.firstElementChild as HTMLElement;
  expect(root).not.toHaveClass('menu-open');
  act(() => setShell({ menuOpen: true }));
  expect(root).toHaveClass('menu-open');

  fireEvent.pointerOut(document, { relatedTarget: null });
  expect(document.documentElement).toHaveClass('cur-off');
  // Hidden: the pointer may move away, but nothing is written.
  const before = box.style.transform;
  fireEvent.pointerMove(outside, { clientX: 400, clientY: 400, pointerType: 'pen' });
  for (let i = 0; i < 5; i++) flush();
  expect(box.style.transform).toBe(before);
});

it('only mouse pointers drive lock-on; touch or pen hides the cursor and stops forwarding', () => {
  stubPointer(true);
  const { container } = render(<Cursor />);
  const { link, outside } = mountLink();
  const tag = container.querySelector('.cur-tag') as HTMLElement;
  fireEvent.pointerMove(outside, { clientX: 150, clientY: 134, pointerType: 'touch' });
  expect(document.documentElement).toHaveClass('cur-off');
  expect(tag).not.toHaveClass('show');

  fireEvent.pointerMove(outside, { clientX: 150, clientY: 134, pointerType: 'mouse' });
  expect(document.documentElement).not.toHaveClass('cur-off');
  expect(tag).toHaveClass('show');
  fireEvent.pointerDown(outside, { clientX: 150, clientY: 134, pointerType: 'touch' });
  expect(document.documentElement).toHaveClass('cur-off');

  // Scripted (untrusted) clicks are never forwarded; the trusted path is unit-tested in forwardTarget.
  const spy = vi.fn((e: Event) => e.preventDefault());
  const missed = vi.fn();
  link.addEventListener('click', spy);
  outside.addEventListener('click', missed);
  fireEvent.pointerMove(outside, { clientX: 150, clientY: 134, pointerType: 'mouse' });
  fireEvent.click(outside, { clientX: 150, clientY: 134, detail: 1 });
  expect(spy).not.toHaveBeenCalled();
  expect(missed).toHaveBeenCalledTimes(1);
});
