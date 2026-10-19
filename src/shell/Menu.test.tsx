import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { setCalm } from '../engine/calm';
import { layout } from '../engine/layout';
import Menu from './Menu';
import { getShell } from './shellState';

function LocationProbe() {
  return <div data-testid="loc">{useLocation().pathname}</div>;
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
  expect(p.querySelectorAll('.mseg[data-boxable]')).toHaveLength(6);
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
