import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { layout } from '../../engine/layout';
import Home from '../../pages/Home';
import { setShell } from '../../shell/shellState';
import { __resetForTests as resetChrome } from './chrome';
import { __resetForTests as resetFilm } from './film';

let queue: FrameRequestCallback[] = [];
const frame = (t: number) =>
  act(() => {
    const q = queue;
    queue = [];
    for (const cb of q) cb(t);
  });
let now = 0;
const tick = () => frame((now += 17));

const mount = () =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <Home />
    </MemoryRouter>,
  );
const hero = () => document.getElementById('hero') as HTMLElement;
const title = () => hero().querySelector('.h-title') as HTMLElement;
const transforms = () => [...document.querySelectorAll<HTMLElement>('#bubbleZone .rb')].map((b) => b.style.transform);
const scrollTo = (y: number) => vi.stubGlobal('scrollY', y); // the loop copies window.scrollY into layout.sy each frame

beforeEach(() => {
  queue = [];
  now = 0;
  resetFilm();
  resetChrome();
  vi.stubGlobal('innerWidth', 1440);
  vi.stubGlobal('innerHeight', 900);
  scrollTo(0);
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (queue.push(cb), queue.length));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never);
  // every section is one window tall and the layout store measures them at the top of the page
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(900);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1440);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(900);
  // the title's letters sit 400 px down the page
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 170, top: 400, width: 1100, height: 286, right: 1270, bottom: 686, x: 170, y: 400, toJSON() {} } as DOMRect);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.documentElement.style.removeProperty('--filmImg');
});

it('Home still registers #hero and has one h1 named CIRILO', () => {
  mount();
  const h1s = screen.getAllByRole('heading', { level: 1 });
  expect(h1s).toHaveLength(1);
  expect(h1s[0]).toHaveAccessibleName('CIRILO');
  expect(h1s[0]).toHaveAttribute('id', 'hero-title');
  expect(hero()).toHaveAttribute('aria-labelledby', 'hero-title');
  expect(layout.box('hero').h).toBe(900);
  // background, light, bubbles, then the title on top
  const kids = [...hero().children];
  expect(kids.map((k) => k.id || k.className || k.tagName)).toEqual(['heroBg', 'CANVAS', 'bubbleZone', 'h-title']);
});

it('no hero frame work while the menu covers the page or the hero is out of view', () => {
  mount();
  tick();
  let before = transforms();
  tick();
  expect(transforms()).not.toEqual(before); // sanity: bubbles drift while the hero is on screen

  setShell({ covered: true });
  tick();
  before = transforms();
  const opacity = title().style.opacity;
  tick();
  tick();
  expect(transforms()).toEqual(before);
  expect(title().style.opacity).toBe(opacity);

  setShell({ covered: false });
  scrollTo(1000); // past the hero (0–900)
  tick();
  before = transforms();
  const left = title().style.opacity;
  tick();
  tick();
  expect(transforms()).toEqual(before);
  expect(title().style.opacity).toBe(left);
});

it('#hero gets .off when scrolled away and loses it on return', () => {
  mount();
  tick();
  expect(hero()).not.toHaveClass('off');
  scrollTo(1000);
  tick();
  expect(hero()).toHaveClass('off');
  scrollTo(0);
  tick();
  expect(hero()).not.toHaveClass('off');
});

it('the title fades out near the top of the screen', () => {
  mount();
  tick();
  expect(title().style.opacity).toBe('1'); // (400 − 0 − 70) / 198 > 1
  scrollTo(231); // (400 − 231 − 70) / (900 × 0.22) = 0.5
  tick();
  expect(Number(title().style.opacity)).toBeCloseTo(0.5, 5);
  // written only when it changes: a stray value survives a frame with the same scroll
  title().style.opacity = '0.42';
  tick();
  expect(title().style.opacity).toBe('0.42');
  scrollTo(330);
  tick();
  expect(title().style.opacity).toBe('0');
});
