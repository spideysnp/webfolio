import { readFileSync } from 'node:fs';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { setCalm } from '../engine/calm';
import Home from './Home';

// the hero schedules idle work of its own (the bubbles' film, the title); these tests are about the HUD
vi.mock('../home/hero/Hero', () => ({ default: () => null }));

type IOCallback = (entries: Partial<IntersectionObserverEntry>[]) => void;
let observers: { cb: IOCallback; margin?: string; els: Element[] }[] = [];
let idle: (() => void)[] = [];

const mount = () =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <Home />
    </MemoryRouter>,
  );
const hud = () => document.getElementById('hud') as HTMLElement;

beforeEach(() => {
  observers = [];
  idle = [];
  setCalm(true);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never);
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      entry: { cb: IOCallback; margin?: string; els: Element[] };
      constructor(cb: IOCallback, opts?: IntersectionObserverInit) {
        this.entry = { cb, margin: opts?.rootMargin, els: [] };
        observers.push(this.entry);
      }
      observe(el: Element) {
        this.entry.els.push(el);
      }
      disconnect() {
        this.entry.els = [];
      }
      unobserve() {}
      takeRecords() {
        return [];
      }
    },
  );
  vi.stubGlobal('requestIdleCallback', (cb: () => void) => (idle.push(cb), idle.length));
  vi.stubGlobal('cancelIdleCallback', () => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Home: the HUD is code-split', () => {
  it('imports the HUD lazily, never statically', () => {
    const src = readFileSync('src/pages/Home.tsx', 'utf8');
    expect(src).toMatch(/lazy\(/);
    expect(src).not.toMatch(/^import[^;]*home\/hud\/Hud'/m);
  });

  it('#hud and its Systems heading exist before the chunk loads, with a one-window placeholder', () => {
    mount();
    expect(hud()).not.toBeNull();
    const h2 = screen.getByRole('heading', { level: 2, name: 'Systems' });
    expect(h2.id).toBe('hud-title');
    expect(h2).toHaveClass('sr-only');
    expect(hud().querySelector('.hud-frame')).toBeNull();
    expect(hud().querySelector('.hud-placeholder')).not.toBeNull();
  });

  it('below 1024 px the placeholder holds the single column\'s measured height', () => {
    const css = readFileSync('src/styles/index.css', 'utf8');
    expect(css).toMatch(/@media \(max-width: 1023\.98px\) \{\s*\.hud-placeholder \{\s*min-height: 3800px;/);
  });

  it('prefetches the chunk once the browser is idle after the first paint', () => {
    mount();
    expect(idle).toHaveLength(1);
  });

  it('mounts the HUD only when the section is within one screen of view', async () => {
    mount();
    const io = observers.find((o) => o.els.includes(hud()));
    expect(io?.margin).toBe('100% 0px');
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(hud().querySelector('.hud-frame')).toBeNull();
    await act(async () => io!.cb([{ isIntersecting: true, target: hud() }]));
    await screen.findByRole('region', { name: 'LOOKUP_DATA' });
    expect(hud().querySelector('.hud-placeholder')).toBeNull();
    // once mounted it stays: the observer is done
    expect(io!.els).toHaveLength(0);
  });
});
