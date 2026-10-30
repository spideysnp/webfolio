import { act, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { setCalm } from '../engine/calm';
import CalmBadge from './CalmBadge';
import { __resetForTests, getShell, pageHidden, setShell, subscribeShell, useShell } from './shellState';

beforeEach(() => __resetForTests());

describe('shellState', () => {
  it('starts with every flag off', () => {
    expect(getShell()).toEqual({ menuOpen: false, covered: false, menuCovering: false, skipNextFlood: false, flooding: false });
  });

  it('notifies subscribers only when a value changes', () => {
    const cb = vi.fn();
    const off = subscribeShell(cb);
    const before = getShell();
    setShell({ menuOpen: false });
    expect(cb).not.toHaveBeenCalled();
    expect(getShell()).toBe(before); // unchanged snapshot keeps its identity
    setShell({ menuOpen: true });
    expect(cb).toHaveBeenCalledTimes(1);
    expect(getShell().menuOpen).toBe(true);
    expect(getShell()).not.toBe(before);
    setShell({ menuOpen: true, covered: false });
    expect(cb).toHaveBeenCalledTimes(1);
    off();
    setShell({ covered: true });
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('pageHidden is true while covered or while the menu covers', () => {
    expect(pageHidden()).toBe(false);
    setShell({ covered: true });
    expect(pageHidden()).toBe(true);
    setShell({ covered: false, menuCovering: true });
    expect(pageHidden()).toBe(true);
    setShell({ menuCovering: false, menuOpen: true });
    expect(pageHidden()).toBe(false);
  });

  it('useShell re-renders on change', () => {
    function Probe() {
      return createElement('span', null, useShell().menuOpen ? 'open' : 'closed');
    }
    render(createElement(Probe));
    expect(screen.getByText('closed')).toBeInTheDocument();
    act(() => setShell({ menuOpen: true }));
    expect(screen.getByText('open')).toBeInTheDocument();
  });
});

describe('CalmBadge', () => {
  it('CalmBadge shows only in calm mode', () => {
    render(createElement(CalmBadge));
    const text = 'Calm mode: reduced motion · press M to switch';
    expect(screen.queryByText(text)).not.toBeInTheDocument();
    act(() => setCalm(true));
    expect(screen.getByText(text)).toBeInTheDocument();
    act(() => setCalm(false));
    expect(screen.queryByText(text)).not.toBeInTheDocument();
  });
});
