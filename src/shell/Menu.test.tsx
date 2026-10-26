import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { setCalm } from '../engine/calm';
import { layout } from '../engine/layout';
import Menu from './Menu';
import Scrollbar from './Scrollbar';
import { CONTACT, PROJECTS } from './menuModel';
import { getShell, setShell } from './shellState';

function LocationProbe() {
  const navigate = useNavigate();
  return (
    <>
      <div data-testid="loc">{useLocation().pathname}</div>
      {/* A route change not made from the menu (browser Back, a link elsewhere). */}
      <button type="button" data-testid="elsewhere" onClick={() => navigate('/projects')} />
    </>
  );
}

/** Give jsdom a scrolled page: a window, a document height and a map bar height. */
function stubPage({ sy, docH, vh = 800, mapH = 600 }: { sy: number; docH: number; vh?: number; mapH?: number }) {
  vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(vh);
  vi.spyOn(window, 'scrollY', 'get').mockReturnValue(sy);
  vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(docH);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('mmap') ? mapH : 0;
  });
}

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Menu />
      <LocationProbe />
    </MemoryRouter>,
  );

const menuButton = () => document.getElementById('menuBtn') as HTMLButtonElement;
const panel = () => document.getElementById('menu') as HTMLElement;
const item = (title: string) =>
  [...panel().querySelectorAll<HTMLAnchorElement>('.mi')].find((a) => a.querySelector('.t')?.textContent === title)!;
const loc = () => screen.getByTestId('loc').textContent;

/** A Home section the layout store can measure (jsdom has no layout). */
function fakeSection(id: string, top: number, h: number) {
  const el = document.createElement('section');
  Object.defineProperty(el, 'offsetTop', { configurable: true, get: () => top });
  Object.defineProperty(el, 'offsetHeight', { configurable: true, get: () => h });
  return layout.register(id, el);
}

let scrollTo: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.useFakeTimers();
  scrollTo = vi.fn();
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('opens with aria-expanded, moves focus in, traps Tab, Esc closes and returns focus', () => {
  renderAt('/');
  const btn = menuButton();
  expect(btn).toHaveAttribute('aria-expanded', 'false');
  expect(btn).toHaveAttribute('aria-controls', 'menu');
  expect(btn).toHaveAccessibleName('Open menu');
  expect(panel()).toHaveAttribute('aria-hidden', 'true');
  expect(panel()).toHaveAttribute('inert');

  fireEvent.click(btn);
  expect(btn).toHaveAttribute('aria-expanded', 'true');
  expect(btn).toHaveAccessibleName('Close menu');
  expect(panel()).toHaveAttribute('aria-hidden', 'false');
  expect(panel()).not.toHaveAttribute('inert');
  expect(getShell().menuOpen).toBe(true);
  expect(document.activeElement).toBe(item('Home'));
  // The row for where you are is marked.
  expect(item('Home')).toHaveClass('here');

  // The panes only count as covering once they have met.
  expect(getShell().menuCovering).toBe(false);
  act(() => vi.advanceTimersByTime(760));
  expect(getShell().menuCovering).toBe(true);

  // Tab cycles inside: last link → the close button → the first item, and back.
  const links = [...panel().querySelectorAll<HTMLElement>('a[href]')];
  const last = links[links.length - 1];
  expect(last).toHaveTextContent('LinkedIn ↗');
  last.focus();
  fireEvent.keyDown(last, { key: 'Tab' });
  expect(document.activeElement).toBe(btn);
  fireEvent.keyDown(btn, { key: 'Tab' });
  expect(document.activeElement).toBe(item('Home'));
  fireEvent.keyDown(item('Home'), { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(btn);
  fireEvent.keyDown(btn, { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(last);

  // The page underneath does not scroll while the menu is open.
  expect(fireEvent.wheel(panel(), { deltaY: 100 })).toBe(false);

  fireEvent.keyDown(window, { key: 'Escape' });
  expect(btn).toHaveAttribute('aria-expanded', 'false');
  expect(btn).toHaveAccessibleName('Open menu');
  expect(panel()).toHaveAttribute('aria-hidden', 'true');
  expect(panel()).toHaveAttribute('inert');
  expect(getShell().menuOpen).toBe(false);
  expect(getShell().menuCovering).toBe(false);
  expect(document.activeElement).toBe(btn);
});

it('footer: email, GitHub and LinkedIn, no résumé', () => {
  renderAt('/');
  const p = panel();
  expect(p.querySelector('a[href="mailto:cperez60@uh.edu"]')).toHaveTextContent('cperez60@uh.edu');
  expect(p.querySelector('a[href="https://github.com/spideysnp"]')).toHaveTextContent('GitHub ↗');
  expect(p.querySelector('a[href="https://www.linkedin.com/in/ciriloperez"]')).toHaveTextContent('LinkedIn ↗');
  expect(p).not.toHaveTextContent(/résumé/i);
  expect(p.querySelectorAll('.mseg[data-boxable]')).toHaveLength(7);
});

it('choosing Pipeline scrolls to layout.box("pipeline").top and closes', () => {
  fakeSection('pipeline', 2560, 3200);
  renderAt('/');
  fireEvent.click(menuButton());
  fireEvent.click(item('Pipeline'));
  expect(scrollTo).toHaveBeenCalledWith({ top: 2560, behavior: 'instant' });
  expect(loc()).toBe('/');
  expect(getShell().skipNextFlood).toBe(false);
  // The map glides first, then the menu closes.
  expect(getShell().menuOpen).toBe(true);
  act(() => vi.advanceTimersByTime(1000));
  expect(getShell().menuOpen).toBe(false);
  expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
});

it('choosing a Home section from another page goes to / without the flood, then scrolls', () => {
  fakeSection('about', 800, 1760);
  renderAt('/contact');
  fireEvent.click(menuButton());
  expect(item('Contact')).toHaveClass('here');
  fireEvent.click(item('About'));
  expect(loc()).toBe('/');
  expect(getShell().skipNextFlood).toBe(true);
  act(() => vi.advanceTimersByTime(1000));
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 800, behavior: 'instant' });
  expect(getShell().menuOpen).toBe(false);
});

it('choosing Contact navigates without starting the flood', () => {
  renderAt('/');
  fireEvent.click(menuButton());
  expect(getShell().skipNextFlood).toBe(false);
  fireEvent.click(item('Contact'));
  expect(loc()).toBe('/contact');
  expect(getShell().skipNextFlood).toBe(true);
  act(() => vi.advanceTimersByTime(1000));
  expect(getShell().menuOpen).toBe(false);
});

it('in calm mode it opens and closes without the staged delays', () => {
  setCalm(true);
  fakeSection('about', 800, 1760);
  renderAt('/');
  fireEvent.click(menuButton());
  // No waiting for the panes and no flight: covering at once, the map already shown.
  expect(getShell().menuCovering).toBe(true);
  expect(panel().querySelector('.mmapcol')).toHaveClass('show');
  expect(document.getElementById('mapFly')).toBeNull();
  fireEvent.click(item('About'));
  expect(scrollTo).toHaveBeenCalledWith({ top: 800, behavior: 'instant' });
  // Closed at once: no glide, no 60 ms pause.
  expect(getShell().menuOpen).toBe(false);
  expect(getShell().menuCovering).toBe(false);
  expect(panel().querySelector('.mmapcol')).not.toHaveClass('show');
  expect(document.activeElement).toBe(menuButton());
});

it('a page item glides the map to the new page at its top, not the old page\'s scroll', () => {
  stubPage({ sy: 5888, docH: 8160 }); // Home, 80% down
  renderAt('/');
  fireEvent.click(menuButton());
  const read = panel().querySelector('.mread')!;
  expect(read.textContent).toBe('80% READ');
  fireEvent.click(item('Contact'));
  expect(read.textContent).toBe('0% READ');
  act(() => vi.advanceTimersByTime(1000));
  expect(getShell().menuOpen).toBe(false);
  const segs = panel().querySelectorAll<HTMLElement>('.mmap .mseg');
  const you = panel().querySelector<HTMLElement>('.mmap .you')!;
  expect(parseFloat(you.style.top)).toBeCloseTo(Math.max(15, parseFloat(segs[CONTACT].style.top)));
  expect(read.textContent).toBe('0% READ');
});

it('unmounting mid-glide leaves nothing running', () => {
  stubPage({ sy: 0, docH: 8160 });
  fakeSection('pipeline', 2560, 3200);
  const view = renderAt('/');
  fireEvent.click(menuButton());
  fireEvent.click(item('Pipeline'));
  act(() => vi.advanceTimersByTime(100)); // the glide is under way
  view.unmount();
  expect(getShell().menuOpen).toBe(false);
  // If the glide or its close were still pending, they would close this "menu" again.
  setShell({ menuOpen: true });
  act(() => vi.advanceTimersByTime(2000));
  expect(getShell().menuOpen).toBe(true);
});

it('redraws the map while open when the window resizes', () => {
  let mapH = 600;
  stubPage({ sy: 0, docH: 8160 });
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('mmap') ? mapH : 0;
  });
  renderAt('/');
  fireEvent.click(menuButton());
  const last = () => panel().querySelectorAll<HTMLElement>('.mmap .mseg')[CONTACT];
  expect(parseFloat(last().style.top) + parseFloat(last().style.height)).toBeCloseTo(600);
  mapH = 400;
  fireEvent(window, new Event('resize'));
  act(() => vi.advanceTimersByTime(300));
  expect(parseFloat(last().style.top) + parseFloat(last().style.height)).toBeCloseTo(400);
});

it('a route change not made from the menu closes it', () => {
  renderAt('/');
  fireEvent.click(menuButton());
  expect(getShell().menuOpen).toBe(true);
  fireEvent.click(screen.getByTestId('elsewhere'));
  expect(loc()).toBe('/projects');
  expect(getShell().menuOpen).toBe(false);
  expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
  expect(panel().querySelector('.mmapcol')).not.toHaveClass('show');
});

it('while open, scroll keys do not scroll the page underneath', () => {
  renderAt('/');
  for (const key of [' ', 'PageDown', 'PageUp', 'Home', 'End', 'ArrowDown', 'ArrowUp']) {
    expect(fireEvent.keyDown(document.body, { key })).toBe(true); // closed: untouched
  }
  fireEvent.click(menuButton());
  for (const key of [' ', 'PageDown', 'PageUp', 'Home', 'End', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight']) {
    expect(fireEvent.keyDown(item('About'), { key })).toBe(false);
  }
  // Space on the close button still presses it.
  expect(fireEvent.keyDown(menuButton(), { key: ' ' })).toBe(true);
});

it('rows are named Home, Systems, About, Pipeline, Say hi, Projects, Contact with no numbers', () => {
  renderAt('/');
  fireEvent.click(menuButton());
  const names = ['Home', 'Systems', 'About', 'Pipeline', 'Say hi', 'Projects', 'Contact'];
  const dialog = screen.getByRole('dialog', { name: 'Menu' });
  const rows = [...dialog.querySelectorAll<HTMLAnchorElement>('.mi')];
  expect(rows).toHaveLength(7);
  rows.forEach((row, i) => {
    expect(row).toHaveAccessibleName(names[i]);
    expect(within(dialog).getByRole('link', { name: names[i] })).toBe(row);
    expect(row.querySelector('.n')).toBeNull();
    expect(row.querySelector('.t')).toHaveClass('font-wide');
  });
  expect(within(dialog).queryByText(/^0[1-6]$/)).toBeNull();
  // The small line beside each title stays readable, as the row's description.
  expect(rows[0]).toHaveAccessibleDescription('the top');
  // Focus order is unchanged: the first row first, Tab to the next.
  expect(document.activeElement).toBe(rows[0]);
});

it('the head reads "Menu"', () => {
  renderAt('/');
  const head = panel().querySelector('.mhead')!;
  expect(head.textContent).not.toMatch(/\(06\)/);
  expect(head.children[0].textContent).toBe('Menu');
  expect(head.children[1].textContent).toBe('Esc to close');
});

it('the preview label is the plain section name', () => {
  renderAt('/');
  fireEvent.click(menuButton());
  const small = () => panel().querySelector('.mprev small')!.textContent;
  expect(small()).toBe('Home');
  fireEvent.pointerEnter(item('About'));
  expect(small()).toBe('About');
  fireEvent.pointerEnter(item('Say hi'));
  expect(small()).toBe('Say hi');
});

it('the seam backing appears once the panes have closed and stays until they part on close', () => {
  renderAt('/');
  const fill = () => panel().querySelector('.mfill')!;
  expect(fill()).not.toHaveClass('show');
  fireEvent.click(menuButton());
  act(() => vi.advanceTimersByTime(690));
  expect(fill()).not.toHaveClass('show');
  expect(panel()).not.toHaveClass('filled');
  act(() => vi.advanceTimersByTime(10));
  expect(fill()).toHaveClass('show');
  expect(panel()).toHaveClass('filled');
  fireEvent.keyDown(window, { key: 'Escape' });
  // Kept while the rows slide out; dropped when the panes start parting (their 0.45 s delay).
  act(() => vi.advanceTimersByTime(440));
  expect(fill()).toHaveClass('show');
  expect(panel()).toHaveClass('filled');
  act(() => vi.advanceTimersByTime(10));
  expect(fill()).not.toHaveClass('show');
  expect(panel()).not.toHaveClass('filled');
  // A quick reopen-and-close never leaves it showing.
  fireEvent.click(menuButton());
  act(() => vi.advanceTimersByTime(300));
  fireEvent.keyDown(window, { key: 'Escape' });
  act(() => vi.advanceTimersByTime(1000));
  expect(fill()).not.toHaveClass('show');
});

it('calm: the backing shows at once', () => {
  setCalm(true);
  renderAt('/');
  fireEvent.click(menuButton());
  expect(panel().querySelector('.mfill')).toHaveClass('show');
  expect(panel()).toHaveClass('filled');
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(panel().querySelector('.mfill')).not.toHaveClass('show');
});

/** A fake WAAPI (jsdom has none), so the flight and the reveal run; nothing ever finishes. */
function stubAnimate() {
  const calls: { el: Element; keyframes: unknown }[] = [];
  const fake = (el: Element, keyframes: unknown) => {
    calls.push({ el, keyframes });
    return {
      play() {},
      pause() {},
      cancel() {},
      finish() {},
      commitStyles() {},
      onfinish: null,
      currentTime: 0,
      playbackRate: 1,
      playState: 'running',
      startTime: 0,
      effect: { getComputedTiming: () => ({ duration: 0 }), updateTiming() {} },
      finished: new Promise(() => {}),
    };
  };
  Element.prototype.animate = function (this: Element, k: unknown) {
    return fake(this, k) as unknown as Animation;
  } as typeof Element.prototype.animate;
  return calls;
}

/** The menu with the real scrollbar beside it, on a page 8160 tall in an 800 window. */
function renderWithBar(path: string) {
  vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(800);
  vi.spyOn(window, 'scrollY', 'get').mockReturnValue(0);
  vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(8160);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('mmap') ? 600 : this.id === 'sbar' ? 726 : 0;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.id === 'sbar' ? 728 : 0;
  });
  layout.measure();
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Scrollbar />
      <Menu />
      <LocationProbe />
    </MemoryRouter>,
  );
}

describe('the scrollbar to map morph', () => {
  let saved: typeof Element.prototype.animate;
  beforeEach(() => {
    saved = Element.prototype.animate;
  });
  afterEach(() => {
    Element.prototype.animate = saved;
  });

  it('on a project page the menu flies the scrollbar into the map', () => {
    const calls = stubAnimate();
    renderWithBar('/projects/game-stats-api');
    expect(screen.getByTestId('sbar')).not.toHaveAttribute('hidden');
    fireEvent.click(menuButton());
    const fly = document.getElementById('mapFly');
    expect(fly).not.toBeNull();
    // The whole track flies with the knob, and the green grows from nothing at the track's top.
    expect(fly!.querySelector('.mtrack')).not.toBeNull();
    expect(fly!.querySelector('.you')).not.toBeNull();
    expect(parseFloat(fly!.querySelector<HTMLElement>('.mgreen')!.style.height)).toBe(0);
    // On a project page the whole bar is the Projects region.
    const segs = fly!.querySelectorAll<HTMLElement>('.mseg');
    expect(segs).toHaveLength(7);
    expect(parseFloat(segs[PROJECTS].style.height)).toBeCloseTo(700);
    expect(segs[PROJECTS].style.opacity).toBe('1');
    [0, 1, 2, 3, 4, CONTACT].forEach((i) => expect(parseFloat(segs[i].style.height)).toBe(0));
    // No top-down reveal.
    expect(calls.some((c) => JSON.stringify(c.keyframes).includes('inset('))).toBe(false);
  });

  it('on the projects grid it reveals the map top-down', () => {
    const calls = stubAnimate();
    renderWithBar('/projects');
    expect(screen.getByTestId('sbar')).toHaveAttribute('hidden');
    fireEvent.click(menuButton());
    expect(document.getElementById('mapFly')).toBeNull();
    expect(panel().querySelector('.mmapcol')).toHaveClass('show');
    const track = panel().querySelector('.mmap .mtrack')!;
    expect(calls.some((c) => c.el === track && JSON.stringify(c.keyframes).includes('inset('))).toBe(true);
  });

  it('on Contact the whole bar is the Contact region', () => {
    stubAnimate();
    renderWithBar('/contact');
    fireEvent.click(menuButton());
    const segs = document.getElementById('mapFly')!.querySelectorAll<HTMLElement>('.mseg');
    expect(parseFloat(segs[CONTACT].style.height)).toBeCloseTo(700);
    [0, 1, 2, 3, 4, PROJECTS].forEach((i) => expect(parseFloat(segs[i].style.height)).toBe(0));
  });
});

it('markers: a name and line per stop, toned by the knob, the next one flagged, click goes there', () => {
  stubPage({ sy: 0, docH: 800 });
  renderAt('/projects');
  fireEvent.click(menuButton());
  const marks = [...panel().querySelectorAll<HTMLElement>('.mmap .mmark')];
  const labs = marks.map((m) => m.querySelector<HTMLElement>('.mlab')!);
  expect(labs.map((l) => l.textContent)).toEqual(['Home', 'Systems', 'About', 'Pipeline', 'Say hi', 'Projects', 'Contact']);
  labs.forEach((l) => expect(l).toHaveClass('font-heavy'));
  marks.forEach((m) => expect(m.querySelector('.mline')).not.toBeNull());
  expect(marks.map((m) => m.dataset.tone)).toEqual(['above', 'above', 'above', 'above', 'above', 'cur', 'below']);
  // On Projects, Contact is next.
  expect(marks.map((m) => 'next' in m.dataset)).toEqual([false, false, false, false, false, false, true]);
  // Each marker spans its region.
  const segs = panel().querySelectorAll<HTMLElement>('.mmap .mseg');
  marks.forEach((m, i) => {
    expect(m.style.top).toBe(segs[i].style.top);
    expect(m.style.height).toBe(segs[i].style.height);
  });
  // The regions' cursor labels are the section names; the markers say where they go.
  expect([...segs].map((s) => s.dataset.cursor)).toEqual(['home', 'systems', 'about', 'pipeline', 'say hi', 'projects', 'contact']);
  expect(marks[CONTACT].dataset.cursor).toBe('go to contact');
  // Clicking a marker goes there like its row.
  fireEvent.click(marks[CONTACT]);
  act(() => vi.advanceTimersByTime(1500));
  expect(getShell().menuOpen).toBe(false);
});

it('calm: the green fill and knob are drawn in their end state', () => {
  setCalm(true);
  stubPage({ sy: 0, docH: 800 });
  renderAt('/projects');
  fireEvent.click(menuButton());
  expect(document.getElementById('mapFly')).toBeNull();
  const you = panel().querySelector<HTMLElement>('.mmap .you')!;
  const prog = panel().querySelector<HTMLElement>('.mmap .mtrack .mgreen')!;
  const segs = panel().querySelectorAll<HTMLElement>('.mmap .mseg');
  const mid = parseFloat(segs[PROJECTS].style.top) + parseFloat(segs[PROJECTS].style.height) / 2;
  expect(parseFloat(you.style.top)).toBeCloseTo(mid);
  expect(parseFloat(prog.style.height)).toBeCloseTo(mid);
  // Choosing Contact lands the knob and the line together at once.
  fireEvent.click(item('Contact'));
  expect(getShell().menuOpen).toBe(false);
  expect(parseFloat(prog.style.height)).toBeCloseTo(parseFloat(you.style.top));
});

it('the green fill glides with the knob when an item is chosen', () => {
  stubPage({ sy: 5888, docH: 8160 });
  renderAt('/');
  fireEvent.click(menuButton());
  const you = panel().querySelector<HTMLElement>('.mmap .you')!;
  const prog = panel().querySelector<HTMLElement>('.mmap .mtrack .mgreen')!;
  expect(parseFloat(prog.style.height)).toBeCloseTo(parseFloat(you.style.top));
  const start = parseFloat(you.style.top);
  fireEvent.click(item('Contact'));
  act(() => vi.advanceTimersByTime(400)); // mid-glide
  const mid = parseFloat(you.style.top);
  expect(parseFloat(prog.style.height)).toBeCloseTo(mid);
  act(() => vi.advanceTimersByTime(1000));
  expect(getShell().menuOpen).toBe(false);
  const end = parseFloat(you.style.top);
  expect(parseFloat(prog.style.height)).toBeCloseTo(end);
  // At 400 ms the knob was on its way: strictly between where it started and where it landed.
  expect(Math.abs(end - start)).toBeGreaterThan(1);
  expect(mid).toBeGreaterThan(Math.min(start, end));
  expect(mid).toBeLessThan(Math.max(start, end));
});
